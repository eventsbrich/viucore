// Blickrichtung der Hintergrund-Hauszeichnung (Linien-Modus) – der Bleistift-Horizont im Himmel dreht damit mit.
// Bewusst ohne Svelte-Reaktivität: wird bis zu 30× pro Sekunde gesetzt und direkt als CSS-Verschiebung angewendet.
type Listener = (yaw: number) => void;
const subs = new Set<Listener>();
let yaw = 0;

export const bgView = {
	/** Drehwinkel der Kamera um das Haus (Bogenmaß, 0 = Startansicht) */
	emit(v: number) {
		if (v === yaw) return;
		yaw = v;
		for (const s of subs) s(v);
	},
	on(fn: Listener) {
		subs.add(fn);
		fn(yaw);
		return () => {
			subs.delete(fn);
		};
	}
};
