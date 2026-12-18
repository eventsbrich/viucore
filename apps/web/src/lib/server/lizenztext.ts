// Lizenzvertrag und Fremdlizenzen für die öffentliche Seite /lizenz.
// Im Image liegen LICENSE, LIZENZ.md und THIRD_PARTY_NOTICES.md in /app (Arbeitsverzeichnis), lokal in der Repository-Wurzel.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cache = new Map<string, string>();

function lies(name: string): string {
	if (cache.has(name)) return cache.get(name)!;
	const pfad = [join(process.cwd(), name), join(process.cwd(), '..', '..', name)].find((p) => existsSync(p));
	const text = pfad ? readFileSync(pfad, 'utf8') : '';
	cache.set(name, text);
	return text;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) =>
	esc(s)
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
		.replace(/(https:\/\/[^\s|)<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
		.replace(/(^|[\s(])([\w.+-]+@[\w-]+\.[a-z]{2,})(?=[\s).,;]|$)/gi, '$1<a href="mailto:$2">$2</a>');

// Kleiner Markdown-Umwandler für genau diese beiden Dateien: Überschriften, Listen, Tabellen, Codeblöcke, Absätze
export function mdZuHtml(src: string): string {
	const out: string[] = [];
	let liste: 'ul' | 'ol' | null = null;
	let tabelle = false;
	let code: string[] | null = null;
	const zu = () => {
		if (liste) out.push(`</${liste}>`);
		if (tabelle) out.push('</tbody></table></div>');
		liste = null;
		tabelle = false;
	};
	for (const roh of src.replace(/\r/g, '').split('\n')) {
		if (code) {
			if (roh.startsWith('```')) {
				out.push(`<pre>${esc(code.join('\n'))}</pre>`);
				code = null;
			} else code.push(roh);
			continue;
		}
		const z = roh.trimEnd();
		if (z.startsWith('```')) {
			zu();
			code = [];
			continue;
		}
		const h = /^(#{1,4})\s+(.*)$/.exec(z);
		const ul = /^\s*[-*]\s+(.*)$/.exec(z);
		const ol = /^\s*\d+\.\s+(.*)$/.exec(z);
		if (h) {
			zu();
			const n = Math.min(4, h[1].length + 1);
			out.push(`<h${n}>${inline(h[2])}</h${n}>`);
		} else if (z.startsWith('|')) {
			const zellen = z.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
			if (zellen.every((c) => /^-+$/.test(c))) continue;
			if (!tabelle) {
				zu();
				tabelle = true;
				out.push(`<div class="tw"><table><thead><tr>${zellen.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>`);
			} else out.push(`<tr>${zellen.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`);
		} else if (ul || ol) {
			const art = ul ? 'ul' : 'ol';
			if (liste !== art) {
				zu();
				liste = art;
				out.push(`<${art}>`);
			}
			out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
		} else if (!z.trim()) {
			zu();
		} else {
			zu();
			out.push(`<p>${inline(z)}</p>`);
		}
	}
	if (code) out.push(`<pre>${esc(code.join('\n'))}</pre>`);
	zu();
	return out.join('\n');
}

// Lizenz: deutsche Kurzfassung (LIZENZ.md) und vollständiger AGPL-Text (LICENSE, unverändert als Text)
export const lizenzHtml = () => mdZuHtml(lies('LIZENZ.md'));
export const agplText = () => lies('LICENSE');
export const fremdHtml = () => mdZuHtml(lies('THIRD_PARTY_NOTICES.md'));
export const meldenHtml = () => mdZuHtml(lies('SECURITY.md'));
export const datenschutzHtml = () => mdZuHtml(lies('DATENSCHUTZ.md'));

/** Kontakt für Sicherheitsmeldungen (security.txt) */
export const SICHERHEIT_KONTAKT = 'events@brich.me';
