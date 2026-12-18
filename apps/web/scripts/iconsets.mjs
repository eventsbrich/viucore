// Erzeugt src/lib/icons/sets.generated.ts aus Phosphor (MIT) und Tabler (MIT) – nur die Symbole, die ViuCore nutzt.
// Aufruf: node scripts/iconsets.mjs <Ordner mit node_modules von @phosphor-icons/core und @tabler/icons>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const nm = process.argv[2];
if (!nm) throw new Error('Pfad zu node_modules angeben');

// ViuCore-Schlüssel → [Phosphor-Name, Tabler-Name]
const MAP = {
	licht: ['lightbulb', 'bulb'],
	garage: ['garage', 'building-warehouse'],
	tuer: ['door', 'door'],
	fenster: ['frame-corners', 'window'],
	muell: ['trash', 'trash'],
	waesche: ['washing-machine', 'wash-machine'],
	warnung: ['warning', 'alert-triangle'],
	sonne: ['sun', 'sun'],
	mond: ['moon', 'moon'],
	auto: ['car', 'car'],
	film: ['film-strip', 'movie'],
	power: ['power', 'power'],
	herz: ['heart', 'heart'],
	stern: ['star', 'star'],
	thermo: ['thermometer-simple', 'temperature'],
	blitz: ['lightning', 'bolt'],
	haus: ['house', 'home'],
	flamme: ['flame', 'flame'],
	wohnwagen: ['van', 'caravan'],
	blatt: ['leaf', 'leaf'],
	kamera: ['video-camera', 'video'],
	zahnrad: ['gear', 'settings'],
	raster: ['squares-four', 'layout-grid'],
	musik: ['music-notes', 'music'],
	wetter: ['cloud-sun', 'cloud']
};

const paths = (svg) =>
	[...svg.matchAll(/<path([^>]*)\/?>/g)]
		.map((m) => ({ d: /\sd="([^"]+)"/.exec(m[1])?.[1], o: Number(/opacity="([\d.]+)"/.exec(m[1])?.[1] ?? 1), none: /stroke="none"/.test(m[1]) }))
		.filter((p) => p.d && !p.none)
		.map((p) => (p.o < 1 ? { d: p.d, o: p.o } : { d: p.d }));

function phosphor(weight) {
	const icons = {};
	for (const [k, [name]] of Object.entries(MAP)) {
		const file = weight === 'regular' ? `${name}.svg` : `${name}-${weight}.svg`;
		icons[k] = paths(readFileSync(join(nm, '@phosphor-icons/core/assets', weight, file), 'utf8'));
	}
	return { viewBox: '0 0 256 256', fill: true, icons };
}
function tabler() {
	const icons = {};
	for (const [k, [, name]] of Object.entries(MAP)) icons[k] = paths(readFileSync(join(nm, '@tabler/icons/icons/outline', `${name}.svg`), 'utf8'));
	return { viewBox: '0 0 24 24', fill: false, icons };
}

const sets = { tabler: tabler(), phosphor: phosphor('regular'), gefuellt: phosphor('fill'), duoton: phosphor('duotone') };
const out =
	'// Automatisch erzeugt von scripts/iconsets.mjs – nicht von Hand ändern.\n' +
	'// Symbole: Phosphor Icons (MIT, phosphoricons.com) und Tabler Icons (MIT, tabler.io/icons).\n' +
	'export interface IconSetData {\n\tviewBox: string;\n\tfill: boolean;\n\ticons: Record<string, { d: string; o?: number }[]>;\n}\n' +
	`export const EXTRA_SETS: Record<string, IconSetData> = ${JSON.stringify(sets)};\n`;
mkdirSync('src/lib/icons', { recursive: true });
writeFileSync('src/lib/icons/sets.generated.ts', out);
console.log('geschrieben:', Object.keys(sets).join(', '), '·', Math.round(out.length / 1024), 'KB');
