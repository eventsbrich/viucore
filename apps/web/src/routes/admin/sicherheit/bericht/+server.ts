// Sicherheitsbericht mit den aktuellen Prüfvermerken und Komponenten als Markdown-Download
import type { RequestHandler } from './$types';
import { sicherheitsBericht } from '#lib/sicherheitBericht.ts';
import { vermerke } from '#lib/server/sicherheit.ts';
import { letztePruefung } from '#lib/server/komponenten.ts';
import { viucoreVersion } from '#lib/server/version.ts';

export const GET: RequestHandler = () => {
	const p = letztePruefung();
	const md = sicherheitsBericht({ vermerke: vermerke(), version: viucoreVersion(), komponenten: p.komponenten, komponentenAm: p.am });
	const tag = new Date().toLocaleDateString('sv-SE');
	return new Response(md, {
		headers: { 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': `attachment; filename="ViuCore-Sicherheit-${tag}.md"` }
	});
};
