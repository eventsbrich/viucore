// Sicherheitsbericht als Markdown – für docs/SICHERHEIT.md (Skript) und den Download in der Verwaltung.
// Nur relative Importe, damit Node die Datei auch ohne Vite lesen kann.
import { BETREIBER_CHECKLISTE, CONTROLS, EINORDNUNG, MASSNAHMEN, SCHUTZGUETER, STAND, STATUS, VERBINDUNGEN, VERSION, type Control } from './sicherheit.ts';

export interface BerichtExtras {
	/** Prüfvermerke aus der Verwaltung (überschreiben das dokumentierte Datum) */
	vermerke?: Record<string, { am: string; von: string; notiz?: string }>;
	version?: string;
	komponenten?: { name: string; version: string; neueste: string | null; hinweise: unknown[] }[];
	komponentenAm?: string | null;
}

const datum = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const zelle = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');

export function geprueftAm(c: Control, v?: BerichtExtras['vermerke']): { am: string; von: string } {
	const x = v?.[c.id];
	// Vermerk aus der Verwaltung gilt, wenn er nicht älter ist als die dokumentierte Prüfung (Ortszeit)
	return x && Date.parse(x.am) >= new Date(c.geprueft + 'T00:00:00').getTime() ? { am: x.am, von: x.von } : { am: c.geprueft, von: 'Hersteller' };
}

export function sicherheitsBericht(x: BerichtExtras = {}): string {
	const z: string[] = [];
	const zaehl = (norm: Control['norm']) => {
		const l = CONTROLS.filter((c) => c.norm === norm);
		return (Object.keys(STATUS) as (keyof typeof STATUS)[]).map((s) => `${l.filter((c) => c.status === s).length} ${STATUS[s].label}`).join(' · ');
	};
	const tabelle = (norm: Control['norm']) => {
		z.push('| Control | Thema | Status | Umsetzung in ViuCore | Nachweis | Betreiber | Maßnahmen | Geprüft am |', '|---|---|---|---|---|---|---|---|');
		for (const c of CONTROLS.filter((c) => c.norm === norm)) {
			const g = geprueftAm(c, x.vermerke);
			z.push(`| ${c.id} | ${zelle(c.titel)} | ${STATUS[c.status].label} | ${zelle(c.umsetzung)} | ${zelle(c.nachweis)} | ${zelle(c.betreiber ?? '–')} | ${c.massnahmen?.join(', ') ?? '–'} | ${datum(g.am)} (${zelle(g.von)}) |`);
		}
	};

	z.push('# ViuCore – Informationssicherheit (ISO/IEC 27001 und NIS-2)', '');
	z.push(`Stand der Bewertung: ${datum(STAND)} · bewertete Version: ${VERSION}${x.version && x.version !== VERSION ? ` · installiert: ${x.version}` : ''}`, '');
	z.push('Diese Datei wird aus `apps/web/src/lib/sicherheit.ts` erzeugt (`node scripts/sicherheit-doc.mjs`). In der Verwaltung unter **Sicherheit** stehen dieselben Inhalte mit Live-Prüfungen; dort lässt sich jede Control neu als geprüft markieren.', '');
	z.push('## 1. Einordnung', '');
	for (const p of EINORDNUNG) z.push(p, '');
	z.push('## 2. Schutzgüter', '', '| Schutzgut | Schutzbedarf | Schutz in ViuCore |', '|---|---|---|');
	for (const [a, b, c] of SCHUTZGUETER) z.push(`| ${a} | ${b} | ${c} |`);
	z.push('', '## 3. Verbindungen nach außen', '', '| Ziel | Wann | Zweck |', '|---|---|---|');
	for (const [a, b, c] of VERBINDUNGEN) z.push(`| ${a} | ${b} | ${c} |`);
	z.push('', `## 4. ISO/IEC 27001:2022 – Anhang A`, '', `Übersicht: ${zaehl('ISO 27001')}`, '');
	tabelle('ISO 27001');
	z.push('', '## 5. NIS-2 – Risikomanagement (Art. 21) und Meldepflichten (Art. 23)', '', `Übersicht: ${zaehl('NIS-2')}`, '');
	tabelle('NIS-2');
	z.push('', '## 6. Maßnahmenplan', '', '| Nr. | Maßnahme | Risiko | Vorgehen | Priorität | Status |', '|---|---|---|---|---|---|');
	for (const m of [...MASSNAHMEN].sort((a, b) => (a.status === b.status ? 0 : a.status === 'offen' ? -1 : 1)))
		z.push(`| ${m.id} | ${zelle(m.titel)} | ${zelle(m.risiko)} | ${zelle(m.vorgehen)} | ${m.prio} | ${m.status === 'erledigt' ? `erledigt (${m.version})` : 'offen'} |`);
	z.push('', '## 7. Checkliste für Betreiber', '');
	for (const p of BETREIBER_CHECKLISTE) z.push(`- ${p}`);
	if (x.komponenten?.length) {
		z.push('', `## 8. Komponenten${x.komponentenAm ? ` (geprüft ${datum(x.komponentenAm)})` : ''}`, '', '| Baustein | eingebaut | neueste | Sicherheitshinweise |', '|---|---|---|---|');
		for (const k of x.komponenten) z.push(`| ${k.name} | ${k.version} | ${k.neueste ?? '?'} | ${k.hinweise.length || '–'} |`);
	}
	z.push('');
	return z.join('\n');
}
