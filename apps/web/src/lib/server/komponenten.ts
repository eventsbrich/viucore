// Komponenten-Prüfung: Welche Bausteine (three.js, Svelte, Node.js …) stecken in dieser ViuCore-Version,
// gibt es neuere Versionen, und sind für die eingebauten Versionen Schwachstellen bekannt?
// Quellen: registry.npmjs.org (neueste Version + Sicherheitshinweise), nodejs.org (Node-Versionen).
// Es werden nur Paketnamen und Versionsnummern übertragen – keine Daten aus deinem Zuhause.
import manifest from './komponenten.generated.json';
import { getSetting, setSetting } from './db.ts';
import { log } from './log.ts';
import { IS_DEV } from './instanz.ts';

export type Art = 'laufzeit' | 'gebündelt' | 'werkzeug' | 'plattform';
export type Stufe = 'aktuell' | 'patch' | 'minor' | 'major' | 'unbekannt';

export interface Hinweis {
	titel: string;
	schwere: 'low' | 'moderate' | 'high' | 'critical';
	url: string;
	betroffen: string;
	paket: string;
	version: string;
}
export interface Komponente {
	name: string;
	version: string;
	art: Art;
	lizenz: string;
	neueste: string | null;
	stufe: Stufe;
	hinweise: Hinweis[];
}
export interface Pruefung {
	am: string | null;
	fehler: string | null;
	komponenten: Komponente[];
	/** Schwachstellen in indirekten Paketen (nicht direkt eingebunden, aber im Image) */
	indirekt: Hinweis[];
	quelle: 'automatisch' | 'manuell' | null;
}

const KEY = 'komponenten_pruefung';
const TAG = 864e5;

const teile = (v: string) => v.replace(/^v/, '').split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
export function stufe(ist: string, neu: string | null): Stufe {
	if (!neu) return 'unbekannt';
	const [a, b] = [teile(ist), teile(neu)];
	if (b[0] > a[0]) return 'major';
	if (b[0] === a[0] && b[1] > a[1]) return 'minor';
	if (b[0] === a[0] && b[1] === a[1] && b[2] > a[2]) return 'patch';
	return 'aktuell';
}

async function holen(url: string, init?: RequestInit): Promise<unknown> {
	const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), headers: { accept: 'application/json', ...(init?.headers ?? {}) } });
	if (!r.ok) throw new Error(`${new URL(url).host} antwortet ${r.status}`);
	return r.json();
}
const npmName = (n: string) => encodeURIComponent(n).replace(/^%40/, '@');

async function neuesteNpm(name: string): Promise<string | null> {
	try {
		return ((await holen(`https://registry.npmjs.org/${npmName(name)}/latest`)) as { version?: string }).version ?? null;
	} catch {
		return null;
	}
}

/** Node.js: neueste Version derselben Hauptlinie (z. B. 22.x) und ob seitdem Sicherheitsupdates erschienen sind */
async function nodeStand(ist: string): Promise<{ neueste: string | null; sicherheit: string[] }> {
	try {
		const liste = (await holen('https://nodejs.org/dist/index.json')) as { version: string; security: boolean }[];
		const linie = liste.filter((x) => x.version.startsWith(`v${teile(ist)[0]}.`));
		const neuer = linie.filter((x) => stufe(ist, x.version) !== 'aktuell');
		return { neueste: linie[0]?.version.slice(1) ?? null, sicherheit: neuer.filter((x) => x.security).map((x) => x.version.slice(1)) };
	} catch {
		return { neueste: null, sicherheit: [] };
	}
}

async function schwachstellen(pakete: Record<string, string[]>): Promise<Hinweis[]> {
	const j = (await holen('https://registry.npmjs.org/-/npm/v1/security/advisories/bulk', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(pakete)
	})) as Record<string, { title: string; severity: Hinweis['schwere']; url: string; vulnerable_versions: string }[]>;
	const out: Hinweis[] = [];
	for (const [paket, liste] of Object.entries(j))
		for (const a of liste) out.push({ titel: a.title, schwere: a.severity, url: a.url, betroffen: a.vulnerable_versions, paket, version: pakete[paket]?.join(', ') ?? '' });
	return out;
}

let laeuft: Promise<Pruefung> | null = null;

export function pruefeKomponenten(quelle: Pruefung['quelle'] = 'manuell'): Promise<Pruefung> {
	laeuft ??= (async () => {
		const nodeIst = process.versions.node;
		const direkt = manifest.direkt as { name: string; version: string; art: Art; lizenz: string }[];
		try {
			const [neueste, hinweise, node] = await Promise.all([
				Promise.all(direkt.map((d) => neuesteNpm(d.name))),
				schwachstellen(manifest.imImage as Record<string, string[]>),
				nodeStand(nodeIst)
			]);
			const komponenten: Komponente[] = direkt.map((d, i) => ({
				...d,
				neueste: neueste[i],
				stufe: stufe(d.version, neueste[i]),
				hinweise: hinweise.filter((h) => h.paket === d.name)
			}));
			komponenten.unshift({
				name: 'Node.js',
				version: nodeIst,
				art: 'plattform',
				lizenz: 'MIT',
				neueste: node.neueste,
				stufe: stufe(nodeIst, node.neueste),
				// mehrere Sicherheitsreleases seit der eingebauten Version → ein Hinweis mit Verweis auf das neueste
				hinweise: node.sicherheit.length
					? [
							{
								titel: `${node.sicherheit.length} Sicherheitsupdate${node.sicherheit.length === 1 ? '' : 's'} seit ${nodeIst} (${node.sicherheit.slice().reverse().join(', ')}) – Image mit aktuellem Node neu bauen`,
								schwere: 'high',
								url: `https://nodejs.org/en/blog/release/v${node.sicherheit[0]}`,
								betroffen: `< ${node.sicherheit[0]}`,
								paket: 'Node.js',
								version: nodeIst
							}
						]
					: []
			});
			const namen = new Set(direkt.map((d) => d.name));
			const p: Pruefung = { am: new Date().toISOString(), fehler: null, komponenten, indirekt: hinweise.filter((h) => !namen.has(h.paket)), quelle };
			setSetting(KEY, p);
			const n = komponenten.reduce((s, k) => s + k.hinweise.length, 0) + p.indirekt.length;
			log.info('sicherheit', `Komponenten geprüft: ${komponenten.filter((k) => k.stufe !== 'aktuell' && k.stufe !== 'unbekannt').length} mit neuerer Version, ${n} Sicherheitshinweise`);
			return p;
		} catch (e) {
			const alt = letztePruefung();
			const p: Pruefung = { ...alt, fehler: (e as Error).message, quelle };
			setSetting(KEY, p);
			log.warn('sicherheit', `Komponenten-Prüfung fehlgeschlagen: ${(e as Error).message}`);
			return p;
		}
	})().finally(() => (laeuft = null));
	return laeuft;
}

export const letztePruefung = (): Pruefung => getSetting<Pruefung>(KEY, { am: null, fehler: null, komponenten: [], indirekt: [], quelle: null });

/** Täglich einmal (nicht in der Test-Instanz) */
export function pruefeWennFaellig() {
	if (IS_DEV) return;
	const am = letztePruefung().am;
	if (!am || Date.now() - Date.parse(am) > TAG) void pruefeKomponenten('automatisch');
}

/** Für Warnungen und die Sicherheitsseite */
export function komponentenLage() {
	const p = letztePruefung();
	const hinweise = [...p.komponenten.flatMap((k) => k.hinweise), ...p.indirekt];
	return {
		am: p.am,
		updates: p.komponenten.filter((k) => k.stufe === 'patch' || k.stufe === 'minor' || k.stufe === 'major').length,
		hinweise: hinweise.length,
		kritisch: hinweise.filter((h) => h.schwere === 'high' || h.schwere === 'critical').length
	};
}

export const bauInfo = () => ({ erzeugt: manifest.erzeugt, basisImage: manifest.basisImage, debianPakete: manifest.debianPakete as string[] });
