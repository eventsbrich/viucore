// Feedback und Wünsche: öffentliche GitHub-Issues im Installer-Repo – ohne Token.
// Lesen über die öffentliche GitHub-API (60 Abrufe/Stunde je Adresse → 10 Minuten zwischengespeichert).
// Schreiben macht der Browser: vorausgefülltes Issue auf GitHub (eigenes GitHub-Konto) oder eine E-Mail.

export const FEEDBACK_REPO = 'eventsbrich/viucore-install';
export const FEEDBACK_MAIL = 'events@brich.me';

export const FEEDBACK_KINDS = {
	fehler: { label: 'Fehler', color: 'd73a4a', desc: 'Etwas funktioniert nicht' },
	wunsch: { label: 'Wunsch', color: 'ffb878', desc: 'Idee für eine neue Funktion' },
	lob: { label: 'Lob', color: '8ff0c4', desc: 'Was gut gefällt' }
} as const;
export type FeedbackKind = keyof typeof FEEDBACK_KINDS;

export interface Wish {
	number: number;
	title: string;
	url: string;
	state: 'open' | 'closed';
	votes: number;
	created: string;
	comments: number;
}

let listCache: { at: number; items: Wish[] } | null = null;

/**
 * Wünsche: Label „wunsch“ oder Titel „[Wunsch] …“ (Labels setzen dürfen auf GitHub nur Mitwirkende),
 * offene mit den meisten 👍 zuerst; 10 Minuten zwischengespeichert.
 */
export async function listWishes(): Promise<Wish[]> {
	if (listCache && Date.now() - listCache.at < 600_000) return listCache.items;
	const r = await fetch(`https://api.github.com/repos/${FEEDBACK_REPO}/issues?state=all&per_page=100&sort=created&direction=desc`, {
		headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ViuCore' },
		signal: AbortSignal.timeout(15_000)
	});
	if (r.status === 403 || r.status === 429) {
		if (listCache) return listCache.items;
		throw new Error('GitHub hat gerade zu viele Abrufe gezählt – bitte in einigen Minuten erneut öffnen.');
	}
	if (!r.ok) throw new Error(`GitHub meldet Fehler ${r.status}.`);
	const raw = (await r.json()) as {
		number: number;
		title: string;
		html_url: string;
		state: 'open' | 'closed';
		created_at: string;
		comments: number;
		labels?: { name?: string }[];
		reactions?: { '+1'?: number };
		pull_request?: unknown;
	}[];
	const items = raw
		.filter((i) => !i.pull_request && (i.labels?.some((l) => l.name === 'wunsch') || /^\[wunsch\]/i.test(i.title)))
		.map((i) => ({
			number: i.number,
			title: i.title.replace(/^\[wunsch\]\s*/i, ''),
			url: i.html_url,
			state: i.state,
			votes: i.reactions?.['+1'] ?? 0,
			created: i.created_at,
			comments: i.comments
		}))
		.sort((a, b) => Number(a.state === 'closed') - Number(b.state === 'closed') || b.votes - a.votes);
	listCache = { at: Date.now(), items };
	return items;
}
