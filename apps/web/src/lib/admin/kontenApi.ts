// Aufrufe an /api/admin/konten (zentrale Microsoft-/Google-Konten)
export type KontoArt = 'microsoft' | 'google';
export type Ordner = { id: string; name: string };

export async function kontenApi<T = Record<string, unknown>>(body: { tun: string; konto: KontoArt; parent?: string; name?: string }): Promise<T> {
	const r = await fetch('/api/admin/konten', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
	const j = (await r.json().catch(() => ({}))) as T & { error?: string };
	if (!r.ok || j.error) throw new Error(j.error ?? `Fehler ${r.status}`);
	return j;
}
