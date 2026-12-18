// Heller oder dunkler Modus für Seiten und Tablets – „Automatisch“ wechselt nach Uhrzeit (prüft jede Minute)
import { ui } from './ui-current';
import type { Theme } from './ui';

export const isDaytime = (d = new Date()) => {
	const h = d.getHours() + d.getMinutes() / 60;
	return h >= 7.5 && h < 18.5;
};

/** Im Komponenten-Setup aufrufen; `override` z. B. für die Vorschau im Design */
export function useTheme(override?: () => Theme | undefined) {
	let now = $state(new Date());
	$effect(() => {
		const t = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(t);
	});
	return {
		get light() {
			const pref = override?.() ?? ui().theme;
			return pref === 'hell' || (pref === 'auto' && isDaytime(now));
		}
	};
}
