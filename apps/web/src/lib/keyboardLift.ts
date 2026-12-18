// Bildschirmtastatur auf Tablets (Fully, Tablet-App): die Seite wird nicht kleiner, die Tastatur legt sich
// einfach unten darüber. Bekommt ein Textfeld den Fokus und läge es unter der Tastatur, schieben wir die
// ganze Seite so weit nach oben, dass das Feld knapp über der Tastatur steht. Gilt für alle Widgets.

const EDITABLE = /^(text|search|email|number|tel|url|password)$/;
const isEditable = (el: Element | null): el is HTMLElement =>
	!!el &&
	((el instanceof HTMLInputElement && EDITABLE.test(el.type || 'text')) || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable === true);

/** Oberkante der Tastatur (CSS-Pixel). Meldet der Browser sie nicht, schätzen wir sie (Fire HD 10: etwa die halbe Höhe). */
function keyboardTop(): number {
	const vv = window.visualViewport;
	const h = window.innerHeight;
	if (vv && vv.height < h - 80) return vv.offsetTop + vv.height;
	return h * (window.innerWidth > h ? 0.47 : 0.6);
}

export function installKeyboardLift(getTarget: () => HTMLElement | null = () => document.querySelector<HTMLElement>('[data-kb-lift]')): () => void {
	// nur auf Touch-Geräten – am PC gibt es keine Bildschirmtastatur
	if (!window.matchMedia?.('(pointer: coarse)').matches) return () => {};
	let shift = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const apply = (px: number) => {
		shift = px;
		const target = getTarget();
		if (!target) return;
		target.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)';
		target.style.transform = px ? `translateY(${-px}px)` : '';
	};
	const place = () => {
		const el = document.activeElement;
		if (!isEditable(el)) return;
		// möglichst den ganzen Eingabekasten (Feld + Speichern) zeigen: größten Vorfahren nehmen, der noch über die Tastatur passt
		const room = keyboardTop() - 22;
		let box: HTMLElement = el;
		for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
			const h = p.getBoundingClientRect().height;
			if (h > room) break;
			box = p;
		}
		const r = box.getBoundingClientRect();
		// Lage ohne die bisherige Verschiebung
		const bottom = r.bottom + shift;
		const top = r.top + shift;
		const need = bottom - (keyboardTop() - 14);
		apply(need > 0 ? Math.max(0, Math.min(need, top - 8)) : 0);
	};
	const onFocusIn = (e: FocusEvent) => {
		if (!isEditable(e.target as Element)) return;
		clearTimeout(timer);
		// Tastatur fährt erst hoch – kurz warten, dann ausrichten (und nach dem Hochfahren noch einmal)
		timer = setTimeout(() => {
			place();
			timer = setTimeout(place, 350);
		}, 120);
	};
	const onFocusOut = () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (!isEditable(document.activeElement)) apply(0);
		}, 80);
	};
	const onResize = () => shift && place();
	window.addEventListener('focusin', onFocusIn);
	window.addEventListener('focusout', onFocusOut);
	window.visualViewport?.addEventListener('resize', onResize);
	return () => {
		clearTimeout(timer);
		window.removeEventListener('focusin', onFocusIn);
		window.removeEventListener('focusout', onFocusOut);
		window.visualViewport?.removeEventListener('resize', onResize);
		apply(0);
	};
}
