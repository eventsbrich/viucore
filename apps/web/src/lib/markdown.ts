// Kleiner, sicherer Markdown-Umwandler für Änderungslisten (GitHub-Release-Texte):
// Überschriften, Aufzählungen, **fett**, `code`, Links (nur https) – alles andere wird als Text ausgegeben.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s: string): string {
	return esc(s)
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
		.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

export function markdown(src: string): string {
	const out: string[] = [];
	let list = false;
	const close = () => {
		if (list) out.push('</ul>');
		list = false;
	};
	for (const raw of src.replace(/\r/g, '').split('\n')) {
		const line = raw.trimEnd();
		if (/full changelog|^<!--/i.test(line)) continue; // Links auf das (private) Repo weglassen
		const h = /^(#{1,4})\s+(.*)$/.exec(line);
		const li = /^\s*[-*]\s+(.*)$/.exec(line);
		if (h) {
			close();
			out.push(`<h4>${inline(h[2])}</h4>`);
		} else if (li) {
			if (!list) out.push('<ul>');
			list = true;
			out.push(`<li>${inline(li[1])}</li>`);
		} else if (!line.trim()) {
			close();
		} else {
			close();
			out.push(`<p>${inline(line)}</p>`);
		}
	}
	close();
	return out.join('');
}
