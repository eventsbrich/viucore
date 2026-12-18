// PIN-Abfrage für geschützte Geräte (M12): Live.call fragt hier nach, PinDialog.svelte (im Hauptlayout) zeigt das Tastenfeld.
type Anfrage = { hinweis: string; fertig: (pin: string | null) => void };

class PinAbfrage {
	offen = $state<Anfrage | null>(null);

	/** Zeigt das Tastenfeld; liefert die eingegebene PIN oder null bei Abbruch */
	frage(hinweis = ''): Promise<string | null> {
		this.offen?.fertig(null);
		return new Promise((fertig) => {
			this.offen = {
				hinweis,
				fertig: (pin) => {
					this.offen = null;
					fertig(pin);
				}
			};
		});
	}
}

export const pinAbfrage = new PinAbfrage();
