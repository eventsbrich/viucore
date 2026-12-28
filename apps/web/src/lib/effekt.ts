// Auffallen mit Ruhepause: Blinken oder durchziehender Farbverlauf (Gerätestatus „fertig“, Ereignisse)

/** Effekt mit Pause, nur über opacity bzw. transform (flüssig auf Tablets). Läuft weiter, solange sich die Werte nicht ändern. */
export type EffektArt = 'blinken' | 'verlauf' | '';
export type Effekt = { art: EffektArt; dauer: number; pause: number; /** Verlauf: Zahl der Wellen im Element, verschoben wird um genau eine */ wellen?: number; /** Verlauf von oben nach unten */ hoch?: boolean };
export function effekt(node: HTMLElement, start: Effekt) {
	let lauf: Animation | undefined;
	let alt = '';
	const update = (e: Effekt) => {
		const neu = JSON.stringify(e);
		if (neu === alt) return;
		alt = neu;
		lauf?.cancel();
		lauf = undefined;
		if (!e.art) return;
		const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const dauer = Math.max(ruhig ? 3 : 1, Math.min(20, Number(e.dauer) || 3));
		const pause = Math.max(0, Math.min(60, Number(e.pause) || 0));
		const gesamt = dauer + pause;
		const easing = 'ease-in-out';
		const schub = (p: number) => `translate${e.hoch ? 'Y' : 'X'}(${p}%)`;
		const bilder: Keyframe[] =
			e.art === 'blinken'
				? [{ opacity: 1, offset: 0, easing }, { opacity: 0.2, offset: dauer / 2 / gesamt, easing }, { opacity: 1, offset: dauer / gesamt }, { opacity: 1, offset: 1 }]
				: // genau eine Musterlänge weiter: Anfang und Ende sehen gleich aus, kein Sprung
					[{ transform: schub(-100 / (e.wellen ?? 2)), offset: 0, easing: pause ? easing : 'linear' }, { transform: schub(0), offset: dauer / gesamt }, { transform: schub(0), offset: 1 }];
		lauf = node.animate(bilder, { duration: gesamt * 1000, iterations: Infinity });
	};
	update(start);
	return { update, destroy: () => lauf?.cancel() };
}
