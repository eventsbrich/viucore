// Glutwerk im Browser: ein gemeinsamer Abruf und eine gemeinsame Uhr für alle Glutwerk-Widgets der Seite
import { LEER, mitZeit, simuliere, type Glutwerk } from './glutwerk.ts';

class Stand {
	plan = $state<Glutwerk>(LEER);
	jetzt = $state(Date.now());
	geladen = $state(false);
	fehler = $state(false);
	/** Testlauf aus der Verwaltung: ganzer Plan im Zeitraffer mit erfundenen Temperaturen */
	test = $state<{ seit: number; dauer: number } | null>(null);
	private kurven = $derived.by(() => {
		if (!this.test) return null;
		const liste = mitZeit(this.plan);
		return { a: simuliere(liste, 'a'), b: simuliere(liste, 'b') };
	});
	private nutzer = 0;
	private uhren: ReturnType<typeof setInterval>[] = [];

	/** Erfundener Verlauf bis jetzt; null = kein Testlauf, dann gelten die echten Werte */
	testVerlauf = (ort: 'a' | 'b') => this.kurven?.[ort].filter((p) => p.t <= this.jetzt) ?? null;

	private ticken = () => {
		if (this.test) {
			const anteil = (Date.now() - this.test.seit) / this.test.dauer;
			const liste = mitZeit(this.plan);
			if (anteil < 1 && liste.length) {
				this.jetzt = liste[0].t + anteil * (liste.at(-1)!.t - liste[0].t);
				return;
			}
			this.test = null;
			void this.laden();
		}
		// ohne Testlauf genügt es, wenn die Uhr alle zehn Sekunden weiterspringt
		if (Math.abs(Date.now() - this.jetzt) >= 10_000) this.jetzt = Date.now();
	};
	private laden = async () => {
		try {
			const r = await fetch('/api/glutwerk');
			this.fehler = !r.ok;
			if (r.ok) {
				const { test, ...plan } = (await r.json()) as Glutwerk & { test?: { vergangen: number; dauer: number } };
				// nur bei Änderungen übernehmen, sonst zeichnen alle Widgets bei jedem Abruf neu
				if (JSON.stringify(plan) !== JSON.stringify(this.plan)) this.plan = plan;
				if (!test) this.test = null;
				else if (!this.test || Math.abs(Date.now() - test.vergangen - this.test.seit) > 3000) this.test = { seit: Date.now() - test.vergangen, dauer: test.dauer };
				this.geladen = true;
				this.ticken();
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
			this.uhren = [setInterval(this.laden, 10_000), setInterval(this.ticken, 1000)];
		}
		return () => {
			if (--this.nutzer === 0) this.uhren.forEach(clearInterval);
		};
	};
}
export const glut = new Stand();
