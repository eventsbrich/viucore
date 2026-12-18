// Hilfen für die Verbindung zu Home Assistant (Assistent und Verwaltung)

/** Antwortet unter der Adresse ein Home Assistant? (prüft manifest.json) */
export async function isHa(base: string): Promise<boolean> {
	try {
		const r = await fetch(base + '/manifest.json', { signal: AbortSignal.timeout(2500) });
		if (!r.ok) return false;
		const j = (await r.json()) as { name?: string };
		return /home assistant/i.test(j.name ?? '');
	} catch {
		return false;
	}
}

/** „192.168.178.130:8123“ → „http://192.168.178.130:8123“ (nur Ursprung) */
export function normalizeUrl(raw: string): string | null {
	let u = raw.trim();
	if (!u) return null;
	if (!/^https?:\/\//.test(u)) u = 'http://' + u;
	try {
		return new URL(u).origin;
	} catch {
		return null;
	}
}
