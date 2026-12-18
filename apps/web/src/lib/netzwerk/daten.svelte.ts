// Gemeinsamer Abruf von /api/netzwerk für alle Netzwerk-Widgets einer Seite (ein Abruf alle 15 s, egal wie viele Widgets)
import type { NetAnsicht, NetModell } from './typen.ts';

export type NetDaten = NetModell & { ansicht: NetAnsicht };
export const netz = $state<{ d: NetDaten | null; fehler: string }>({ d: null, fehler: '' });

let nutzer = 0;
let iv: ReturnType<typeof setInterval> | undefined;
async function laden() {
	try {
		const r = await fetch('/api/netzwerk');
		if (!r.ok) throw new Error();
		netz.d = (await r.json()) as NetDaten;
		netz.fehler = netz.d.fehler;
	} catch {
		netz.fehler = 'Netzwerkdaten nicht erreichbar';
	}
}
/** In onMount aufrufen; gibt die Abmeldung zurück */
export function netzAbo(): () => void {
	if (++nutzer === 1) {
		laden();
		iv = setInterval(laden, 15_000);
	}
	return () => {
		if (--nutzer === 0) clearInterval(iv);
	};
}
