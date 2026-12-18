// Farbmodus der ViuCore-Oberfläche (Verwaltung, Anmeldung): 'auto' folgt dem System. Gespeichert als Cookie,
// damit der Server gleich richtig ausliefert (kein Aufblitzen).
export type VcTheme = 'light' | 'dark' | 'auto';
let value = $state<VcTheme>('auto');
let ready = false;
export const vcTheme = {
	get value() {
		return value;
	},
	init(v: VcTheme) {
		// Server: jede Anfrage bringt ihren eigenen Cookie-Wert mit
		if (typeof window === 'undefined') {
			value = v;
			return;
		}
		if (ready) return;
		ready = true;
		value = v;
	},
	set(v: VcTheme) {
		value = v;
		document.cookie = `vc_theme=${v};path=/;max-age=31536000;samesite=lax`;
	}
};
