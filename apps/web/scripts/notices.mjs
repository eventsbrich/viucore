#!/usr/bin/env node
// Erzeugt THIRD_PARTY_NOTICES.md (Repository-Wurzel) aus den Bausteinen, die in ViuCore ausgeliefert werden.
// Aufruf in apps/web:  node scripts/notices.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
// Laufzeit-Abhängigkeiten (landen im Image) + Pakete, die in den Browser-/Server-Code gebündelt werden
const BUNDLED = ['svelte', '@sveltejs/kit', '@sveltejs/adapter-node', 'tailwindcss', '@tailwindcss/forms'];
const PKGS = [...new Set([...Object.keys(pkg.dependencies ?? {}), ...BUNDLED])].sort();

const MIT = (holder) => `MIT License

Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

// Nicht als npm-Paket enthalten, aber eingebaut
const EXTRA = [
	{ name: 'Tabler Icons', version: '3.31.0', license: 'MIT', url: 'https://github.com/tabler/tabler-icons', note: 'Symbolpfade in src/lib/icons/sets.generated.ts und static/symbole.svg (Galerie, aus 3.63.0)', text: MIT('2020-2025 Paweł Kuna') },
	{ name: 'Phosphor Icons', version: '2.1.1', license: 'MIT', url: 'https://github.com/phosphor-icons/core', note: 'Symbolpfade in src/lib/icons/sets.generated.ts', text: MIT('2023 Phosphor Icons') },
	{ name: 'Google Fonts (weitere Schriften)', version: '–', license: 'SIL Open Font License 1.1 (je Schrift)', url: 'https://fonts.google.com', note: 'werden nur auf Wunsch in der Verwaltung geladen und dann lokal ausgeliefert; es gilt die Lizenz der jeweiligen Schrift', text: '' }
];

// Bestandteile des Docker-Images außerhalb des Node-Codes
const IMAGE = [
	{ name: 'Debian GNU/Linux 12 „bookworm“ (Grundsystem, über node:22-bookworm-slim)', license: 'verschiedene freie Lizenzen, u. a. GPL-2.0/GPL-3.0/LGPL', url: 'https://www.debian.org/legal/licenses/' },
	{ name: 'Node.js 22', license: 'MIT u. a.', url: 'https://github.com/nodejs/node/blob/main/LICENSE' },
	{ name: 'wireguard-tools', license: 'GPL-2.0', url: 'https://sources.debian.org/src/wireguard-tools/' },
	{ name: 'iproute2', license: 'GPL-2.0', url: 'https://sources.debian.org/src/iproute2/' },
	{ name: 'iptables', license: 'GPL-2.0', url: 'https://sources.debian.org/src/iptables/' }
];

// Optional, eigene Container – werden nicht mit ViuCore ausgeliefert, sondern auf Wunsch aus den offiziellen Quellen geladen
const OPTIONAL = [
	{ name: 'Node-RED', license: 'Apache-2.0', url: 'https://github.com/node-red/node-red/blob/master/LICENSE' },
	{ name: 'n8n', license: 'Sustainable Use License (eingeschränkt für gewerbliche Nutzung)', url: 'https://github.com/n8n-io/n8n/blob/master/LICENSE.md' }
];

const licenseText = (dir) => {
	const f = readdirSync(dir).find((n) => /^(licen[cs]e|copying|ofl)(\.|$)/i.test(n));
	return f ? readFileSync(join(dir, f), 'utf8').trim() : '';
};

const rows = [];
const texts = [];
for (const p of PKGS) {
	const dir = join('node_modules', p);
	if (!existsSync(dir)) {
		console.warn('fehlt in node_modules:', p);
		continue;
	}
	const j = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
	rows.push(`| ${p} | ${j.version} | ${j.license} |`);
	texts.push(`## ${p} ${j.version}\n\n\`\`\`\n${licenseText(dir) || j.license}\n\`\`\``);
}
for (const e of EXTRA) {
	rows.push(`| ${e.name} | ${e.version} | ${e.license} |`);
	texts.push(`## ${e.name}\n\n${e.url} – ${e.note}${e.text ? `\n\n\`\`\`\n${e.text}\n\`\`\`` : ''}`);
}

const md = `# Fremdlizenzen

ViuCore selbst ist freie Software unter der GNU AGPL-3.0-or-later (siehe LICENSE und LIZENZ.md). Es enthält die folgenden Bausteine Dritter unter deren eigenen Lizenzen.
Diese Datei wird mit \`node scripts/notices.mjs\` erzeugt.

| Baustein | Version | Lizenz |
|---|---|---|
${rows.join('\n')}

## Docker-Image

Das Docker-Image enthält zusätzlich diese Programme in unveränderter Form aus den offiziellen Paketquellen:

| Bestandteil | Lizenz | Quelle / Lizenztext |
|---|---|---|
${IMAGE.map((e) => `| ${e.name} | ${e.license} | ${e.url} |`).join('\n')}

Die Lizenztexte der Debian-Pakete liegen im Image unter \`/usr/share/doc/<paket>/copyright\`.
Den vollständigen Quelltext der GPL-Programme erhältst du über die genannten Debian-Quellen
oder auf Anfrage beim Hersteller von ViuCore (Kontakt siehe SECURITY.md) – mindestens drei Jahre ab Auslieferung der jeweiligen Version.

## Optionale Zusatzdienste

Diese Dienste sind **nicht** Teil von ViuCore. Sie laufen in eigenen Containern und werden nur auf deinen Wunsch
aus den offiziellen Quellen der Hersteller geladen. Es gelten allein deren Lizenzen:

| Dienst | Lizenz | Lizenztext |
|---|---|---|
${OPTIONAL.map((e) => `| ${e.name} | ${e.license} | ${e.url} |`).join('\n')}

# Lizenztexte

${texts.join('\n\n')}
`;
writeFileSync(join('..', '..', 'THIRD_PARTY_NOTICES.md'), md);
console.log(`THIRD_PARTY_NOTICES.md geschrieben (${rows.length} Bausteine)`);
