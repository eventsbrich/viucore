// Glutwerk im Browser: ein gemeinsamer Abruf und eine gemeinsame Uhr für alle Glutwerk-Widgets der Seite
import { LEER, type Glutwerk } from './glutwerk.ts';

class Stand {
	plan = $state<Glutwerk>(LEER);
	jetzt = $state(Date.now());
	geladen = $state(false);
	fehler = $state(false);
	private nutzer = 0;
	private uhren: ReturnType<typeof setInterval>[] = [];

	private laden = async () => {
		try {
			const r = await fetch('/api/glutwerk');
			this.fehler = !r.ok;
			if (r.ok) {
				this.plan = await r.json();
				this.geladen = true;
			}
		} catch {
			this.fehler = true;
		}
	};
	/** in onMount benutzen; Rückgabe räumt auf */
	start = () => {
		if (this.nutzer++ === 0) {
			this.jetzt = Date.now();
			void this.laden();
			this.uhren = [setInterval(this.laden, 60_000), setInterval(() => (this.jetzt = Date.now()), 10_000)];
		}
		return () => {
			if (--this.nutzer === 0) this.uhren.forEach(clearInterval);
		};
	};
}
export const glut = new Stand();
