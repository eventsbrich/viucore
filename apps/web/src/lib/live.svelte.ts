// Live-Zustände im Browser: Server-Sent Events von /api/stream + Dienstaufrufe
import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import type { HaState } from '#lib/types.ts';
import { pinAbfrage } from '#lib/pinDialog.svelte.ts';

export class Live {
	states = new SvelteMap<string, HaState>();
	connection = $state<'verbinde' | 'live' | 'getrennt'>('verbinde');
	haStatus = $state('');
	private es: EventSource | null = null;

	private ids: string[];

	constructor(initial: HaState[], ids: string[]) {
		this.ids = ids;
		for (const s of initial) this.states.set(s.entity_id, s);
	}

	start() {
		this.stop();
		const es = new EventSource('/api/stream?e=' + encodeURIComponent(this.ids.join(',')));
		this.es = es;
		es.addEventListener('snapshot', (e) => {
			for (const s of JSON.parse((e as MessageEvent).data) as HaState[]) this.states.set(s.entity_id, s);
		});
		es.addEventListener('state', (e) => {
			const s = JSON.parse((e as MessageEvent).data) as HaState;
			this.states.set(s.entity_id, s);
		});
		es.addEventListener('status', (e) => {
			this.haStatus = JSON.parse((e as MessageEvent).data).ha;
		});
		es.onopen = () => (this.connection = 'live');
		es.onerror = () => (this.connection = 'getrennt'); // EventSource verbindet selbst neu
	}

	stop() {
		this.es?.close();
		this.es = null;
	}

	/** Andere Entitäten beobachten (z. B. im Editor nach Änderungen) – verbindet nur neu, wenn sich etwas ändert */
	watch(ids: string[]) {
		const a = [...ids].sort().join(',');
		const b = [...this.ids].sort().join(',');
		if (a === b) return;
		this.ids = ids;
		if (this.es) this.start();
	}

	get(id: string | undefined) {
		return id ? this.states.get(id) : undefined;
	}

	/** Dienst aufrufen; optional sofort lokal anzeigen (wird vom echten Zustand überschrieben) */
	async call(domain: string, service: string, target: Record<string, unknown>, data: Record<string, unknown> = {}, optimistic?: { id: string; state: string }) {
		const vorher = optimistic ? this.states.get(optimistic.id) : undefined;
		if (optimistic && vorher) this.states.set(optimistic.id, { ...vorher, state: optimistic.state });
		const zurueck = () => {
			if (optimistic && vorher) this.states.set(optimistic.id, vorher);
		};
		const senden = (pin?: string) =>
			fetch('/api/call', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ domain, service, target, data, ...(pin ? { pin } : {}) })
			});
		let r = await senden();
		// Geschütztes Gerät (Schloss, Tor, Alarm …): PIN abfragen, bei falscher PIN erneut
		let hinweis = '';
		while ((r.status === 403 || r.status === 429) && (r.headers.get('content-type') ?? '').includes('json')) {
			const j = (await r.json().catch(() => ({}))) as { pin?: boolean; fehler?: string; message?: string };
			if (!j.pin) {
				zurueck();
				throw new Error(j.fehler ?? j.message ?? 'Nicht erlaubt');
			}
			if (r.status === 429 || hinweis) hinweis = j.fehler ?? '';
			const pin = await pinAbfrage.frage(hinweis);
			if (!pin) {
				zurueck();
				throw new Error('Abgebrochen');
			}
			hinweis = 'PIN falsch – bitte erneut eingeben';
			r = await senden(pin);
		}
		if (!r.ok) {
			zurueck();
			throw new Error(await r.text());
		}
	}
}

const KEY = Symbol('live');
export const provideLive = (l: Live) => setContext(KEY, l);
export const useLive = () => getContext<Live>(KEY);
