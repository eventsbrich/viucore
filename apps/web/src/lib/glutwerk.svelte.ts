// Glutwerk im Browser: ein gemeinsamer Abruf und eine gemeinsame Uhr für alle Glutwerk-Widgets der Seite
import { t as tr } from './i18n.svelte.ts';
import { LEER, abschnitte, mitZeit, simuliere, type Glutwerk } from './glutwerk.ts';

/** Erfundene Kerntemperatur: steigt erst schnell, dann langsam aufs Ziel */
const testKern = (ziel: number, anteil: number) => 8 + ((ziel || 74) - 8) * anteil ** 0.6;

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

	private anteil(ort: 'a' | 'b', t: number) {
		const a = abschnitte(mitZeit(this.plan), ort);
		return a.length ? Math.min(1, Math.max(0, (t - a[0].von) / (a.at(-1)!.bis - a[0].von))) : 0;
	}
	/** Erfundene Kernkurve bis jetzt; null = kein Testlauf */
	testKernkurve = (ort: 'a' | 'b', ziel: number) => this.testVerlauf(ort)?.map((p) => ({ t: p.t, v: testKern(ziel, this.anteil(ort, p.t)) })) ?? null;

	/** Kernfühler einer Kammer; im Testlauf steigt die Temperatur bis zum Ende der Kammer aufs Ziel */
	kern = (ort: 'a' | 'b') => {
		const hier = (this.plan.fuehler ?? []).filter((f) => f.ort === ort);
		if (!this.test) return hier;
		const anteil = this.anteil(ort, this.jetzt);
		const kammer = this.testVerlauf(ort)?.at(-1)?.v ?? null;
		return hier.map((f) => ({ ...f, garIst: f.garraum && kammer != null ? Math.round(kammer) : null, ist: Math.round(testKern(f.ziel, anteil)), ...(f.akku && { akkuIst: Math.round(90 - 40 * anteil), akkuMin: Math.round(600 - 300 * anteil) }) }));
	};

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
		// gerade gesetzter Sollwert gilt sofort, auch wenn die Uhr des Tablets etwas nachgeht
		const gesetzt = this.plan.manuell ? (this.plan.schritte.at(-2)?.t ?? 0) : 0;
		if (this.jetzt < gesetzt) {
			this.jetzt = Math.max(Date.now(), gesetzt);
			return;
		}
		// ohne Testlauf genügt es, wenn die Uhr alle zehn Sekunden weiterspringt
		if (Math.abs(Date.now() - this.jetzt) >= 10_000 && Date.now() >= gesetzt) this.jetzt = Date.now();
	};
	/** Name in den Widgets: im manuellen Modus ruht der Zeitplan */
	get name() {
		return this.plan.manuell ? tr('Manueller Modus') : this.plan.name;
	}
	/** Sollwert setzen oder manuellen Modus beenden; liefert eine Fehlermeldung oder '' */
	sende = async (b: { ort: 'a' | 'b'; soll: number | 'aus' } | { ende: true } | { wo: string; spanne: number } | { fuehler: string; ziel: number }): Promise<string> => {
		try {
			const r = await fetch('/api/glutwerk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
			if (!r.ok) return String(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? 'Das hat nicht geklappt.');
			await this.laden();
			return '';
		} catch {
			return 'Keine Verbindung zu ViuCore.';
		}
	};
	aktualisiere = () => this.laden();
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
