// Einkaufszettel im Browser: arbeitet immer mit der Kopie auf dem Gerät und gleicht ab, sobald ViuCore erreichbar ist.
// In der Android-App liegt die Kopie in der App selbst (Brücke), damit die Offline-Seite sie zeigen kann.
import { abgleich, pruefeItems, type EinkaufItem } from './einkauf.ts';

type Bruecke = { einkauf?(): string; einkaufMerken?(json: string): void };
const KEY = 'viucore-einkauf';
const app = () => (window as unknown as { ViuCoreApp?: Bruecke }).ViuCoreApp;

class Zettel {
	items = $state.raw<EinkaufItem[]>([]);
	offline = $state(false);
	gesperrt = $state(false);
	private nutzer = 0;
	private uhr: ReturnType<typeof setInterval> | undefined;
	private laeuft = false;

	private lesen(): EinkaufItem[] {
		try {
			const a = app();
			// Aufruf direkt am Objekt: Methoden der App-Brücke lassen sich nicht ablösen
			return pruefeItems(JSON.parse((a?.einkauf ? a.einkauf() : localStorage.getItem(KEY)) || '[]'));
		} catch {
			return [];
		}
	}
	private merken(items: EinkaufItem[]) {
		this.items = items;
		try {
			const s = JSON.stringify(items);
			const a = app();
			if (a?.einkaufMerken) a.einkaufMerken(s);
			else localStorage.setItem(KEY, s);
		} catch {}
	}
	sync = async () => {
		if (this.laeuft) return;
		this.laeuft = true;
		try {
			const r = await fetch('/api/einkauf', { signal: AbortSignal.timeout(8000) });
			this.gesperrt = r.status === 401 || r.status === 403;
			this.offline = !r.ok && !this.gesperrt;
			if (!r.ok) return;
			const server = (await r.json()) as EinkaufItem[];
			this.merken(abgleich(server, this.items));
			const alt = new Map(server.map((i) => [i.id, i.ts]));
			const neu = this.items.filter((i) => (alt.get(i.id) ?? -1) < i.ts);
			if (!neu.length) return;
			const p = await fetch('/api/einkauf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(neu), signal: AbortSignal.timeout(8000) });
			if (p.ok) this.merken(abgleich((await p.json()) as EinkaufItem[], this.items));
			else if (p.status === 403) this.merken(server); // „Nur anzeigen“: Änderungen gelten hier nicht
		} catch {
			this.offline = true;
		} finally {
			this.laeuft = false;
		}
	};
	private aendern(items: EinkaufItem[]) {
		this.merken(items);
		void this.sync();
	}
	setzen = (id: string, teil: Partial<Pick<EinkaufItem, 'ok' | 'weg'>>) => this.aendern(this.items.map((i) => (i.id === id ? { ...i, ...teil, ts: Date.now() } : i)));
	erledigtesWeg = () => this.aendern(this.items.map((i) => (i.ok && !i.weg ? { ...i, weg: true, ts: Date.now() } : i)));
	neu = (text: string) => {
		const t = text.replace(/\s+/g, ' ').trim().slice(0, 160);
		// crypto.randomUUID gibt es nur über HTTPS
		if (t) this.aendern([...this.items, { id: 'g-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), text: t, ok: false, weg: false, ts: Date.now() }]);
	};
	/** in onMount benutzen; Rückgabe räumt auf */
	start = () => {
		if (this.nutzer++ === 0) {
			this.items = this.lesen();
			void this.sync();
			this.uhr = setInterval(() => document.visibilityState === 'visible' && void this.sync(), 20_000);
		}
		return () => {
			if (--this.nutzer === 0) clearInterval(this.uhr);
		};
	};
}
export const zettel = new Zettel();
