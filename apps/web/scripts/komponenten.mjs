#!/usr/bin/env node
// Erzeugt src/lib/server/komponenten.generated.json: alle Bausteine, die ViuCore nutzt, mit genau der eingebauten Version.
// Läuft automatisch vor jedem Bau (npm run build). Grundlage für Verwaltung → Sicherheit → Komponenten.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const pk = lock.packages ?? {};

const installiert = (name) => {
	const f = join('node_modules', name, 'package.json');
	if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
	const l = pk['node_modules/' + name];
	return l ? { version: l.version, license: l.license } : null;
};

// Was davon wo landet
const GEBUENDELT = new Set(['svelte', '@sveltejs/kit', 'tailwindcss', '@tailwindcss/forms', '@sveltejs/adapter-node']);
const art = (name) => (pkg.dependencies?.[name] ? 'laufzeit' : GEBUENDELT.has(name) ? 'gebündelt' : 'werkzeug');

const direkt = [];
for (const [name, bereich] of [...Object.entries(pkg.dependencies ?? {}), ...Object.entries(pkg.devDependencies ?? {})]) {
	const j = installiert(name);
	if (!j) continue;
	direkt.push({ name, version: j.version, bereich, lizenz: typeof j.license === 'string' ? j.license : '', art: art(name) });
}
direkt.sort((a, b) => a.name.localeCompare(b.name));

// Alle Pakete im ausgelieferten Image (Laufzeit, inkl. indirekter) – für die Schwachstellenprüfung
const imImage = {};
for (const [pfad, p] of Object.entries(pk)) {
	if (!pfad || p.dev || !p.version) continue;
	const name = pfad.slice(pfad.lastIndexOf('node_modules/') + 13);
	(imImage[name] ??= []).includes(p.version) || imImage[name].push(p.version);
}
// Gebündelte Pakete stecken im Browser-/Server-Code, auch wenn sie im Lockfile als dev markiert sind
for (const d of direkt) if (d.art === 'gebündelt') (imImage[d.name] ??= []).includes(d.version) || imImage[d.name].push(d.version);

// Bestandteile des Docker-Images außerhalb von npm
// Im Docker-Bau fehlt das Dockerfile (nur apps/web wird kopiert) → Werte aus der eingecheckten Datei übernehmen
const ZIEL = join('src', 'lib', 'server', 'komponenten.generated.json');
const vorher = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
const dockerfile = existsSync('../../Dockerfile') ? readFileSync('../../Dockerfile', 'utf8') : '';
const basis = /^FROM\s+(node:[^\s]+)\s*$/m.exec(dockerfile)?.[1] ?? vorher.basisImage ?? 'node:22-bookworm-slim';
const apt = /apt-get install[^\n]*?--no-install-recommends\s+([^&\n\\]+)/.exec(dockerfile)?.[1].trim().split(/\s+/) ?? vorher.debianPakete ?? [];

const out = {
	erzeugt: new Date().toISOString(),
	viucore: pkg.version,
	basisImage: basis,
	nodeLinie: Number(/node:(\d+)/.exec(basis)?.[1] ?? 22),
	debianPakete: apt,
	direkt,
	imImage
};
writeFileSync(ZIEL, JSON.stringify(out, null, '\t') + '\n');
console.log(`komponenten.generated.json: ${direkt.length} direkte Bausteine, ${Object.keys(imImage).length} Pakete im Image`);
