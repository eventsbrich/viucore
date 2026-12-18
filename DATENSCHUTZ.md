# Datenschutzhinweise ViuCore

Stand: 9. Dezember 2026

ViuCore läuft auf deinem eigenen Gerät (z. B. Raspberry Pi) in deinem Heimnetz. Alles, was du in ViuCore einrichtest – Seiten, Benutzer, Familienkalender, Fotos, Zustände aus Home Assistant –, bleibt dort. Der Hersteller hat darauf keinen Zugriff und erhält davon nichts.

Dieser Hinweis beschreibt die einzigen Daten, die ViuCore von sich aus an den Hersteller schickt: die **Versionsabfrage** und – nur mit deiner Einwilligung – die **anonyme Nutzungsstatistik**.

## Verantwortlicher

Dennis Brich, Auf dem Bruch 54, 45475 Mülheim an der Ruhr, E-Mail: events@brich.me
(derselbe Hersteller wie im Lizenzvertrag)

## 1. Versionsabfrage (alle Installationen)

**Was:** Einmal am Tag fragt ViuCore beim Statistikdienst des Herstellers (`stats.brich.me`) an. Übertragen werden nur:

- installierte ViuCore-Version (z. B. `0.103.0`)
- Update-Kanal (stabil oder Beta)
- Prozessor-Art des Servers (z. B. `arm64`)

Es wird **keine Kennung** mitgeschickt; einzelne Installationen lassen sich daher nicht auseinanderhalten. Gespeichert wird nur eine Zählung pro Tag und Version.

**Wozu:** um abschätzen zu können, wie viele Installationen welche Version nutzen – etwa um zu entscheiden, wie lange ältere Versionen unterstützt werden.

**Rechtsgrundlage:** berechtigtes Interesse des Herstellers (Art. 6 Abs. 1 lit. f DSGVO) an der Pflege und Weiterentwicklung der Software. Die Abfrage liest keine Informationen von deinen Geräten aus, die über die Angaben zur Software selbst hinausgehen.

**Abschalten:** Umgebungsvariable `VIUCORE_STATS_URL=aus` – dann sendet ViuCore weder die Versionsabfrage noch einen Nutzungsbericht.

## 2. Anonyme Nutzungsstatistik (nur mit Einwilligung)

ViuCore fragt bei der Einrichtung (und bei bestehenden Installationen einmalig in der Übersicht), ob du die Nutzungsstatistik teilen möchtest. **Ohne dein „Ja“ wird nichts davon gesendet.**

**Was:** Wenn du zustimmst, sendet ViuCore einmal am Tag:

- eine **zufällige Kennung** dieser Installation (beim Einschalten neu erzeugt, ohne Bezug zu dir, deinem Konto oder deiner Lizenz)
- ViuCore-Version, Update-Kanal, Prozessor-Art
- Art der Installation (Docker, Home-Assistant-Add-on, direkt) und Server-Hardware (z. B. „Raspberry Pi 5 Model B“)
- eingestellte Sprache (Deutsch/Englisch)
- Anzahl der gekoppelten Tablets und je Tablet: Gerätemodell (z. B. „Amazon KFTRWI“), Android-Version, Anzeige über App, Fully Kiosk oder Browser, Version der ViuCore-App, Bildschirmgröße

Nicht gesendet werden: Namen von Tablets, Seiten oder Personen, Inhalte, Zustände aus Home Assistant, Netzwerkadressen, Standortdaten.

Den genauen Inhalt siehst du jederzeit unter **Verwaltung → Updates → Anonyme Nutzungsstatistik → „Was wird gesendet?“**.

**Wozu:** um zu sehen, wie viele Installationen es gibt und auf welchen Tablets und Bildschirmgrößen ViuCore läuft – damit Darstellung, App und Leistung für diese Geräte verbessert werden können.

**Rechtsgrundlage:** deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO; für das Speichern der Kennung und das Auslesen der Geräteangaben § 25 Abs. 1 TDDDG).

**Widerruf:** jederzeit unter Verwaltung → Updates → „Ausschalten und Daten löschen“. ViuCore löscht dann die Kennung und bittet den Statistikdienst, den Eintrag sofort zu löschen. Die Rechtmäßigkeit der bis dahin erfolgten Übermittlung bleibt unberührt.

**Speicherdauer:** Für Verläufe (z. B. „wie haben sich die Tablet-Modelle über das Jahr entwickelt?“) wird je Installation und Tag der gemeldete Stand gespeichert. Beim Widerruf werden alle Einträge der Kennung sofort gelöscht, sonst automatisch: Tagesstände nach 400 Tagen, der letzte Stand, wenn eine Installation 400 Tage lang nichts mehr gemeldet hat. Tageszählungen der Versionsabfrage werden nach zwei Jahren gelöscht.

## 3. IP-Adressen und Betrieb des Statistikdienstes

Bei jeder Verbindung sieht der Statistikdienst technisch bedingt die IP-Adresse deines Anschlusses. Sie wird **nicht gespeichert** und nicht protokolliert. Nur zum Schutz vor Überlastung wird ein Hashwert der Adresse höchstens eine Stunde lang im Arbeitsspeicher gezählt und danach verworfen.

Der Statistikdienst läuft auf einem Server der Hetzner Online GmbH (Industriestr. 25, 91710 Gunzenhausen) in einem Rechenzentrum in Deutschland. Hetzner verarbeitet die Daten als Auftragsverarbeiter nach Art. 28 DSGVO. Eine Übermittlung in Länder außerhalb der EU findet nicht statt. Die Daten werden nicht weitergegeben, nicht verkauft und nicht für Werbung genutzt.

## 4. Weitere Verbindungen nach außen

Unabhängig von der Statistik verbindet sich ViuCore mit Diensten Dritter, wenn du sie nutzt oder einrichtest – zum Beispiel mit GitHub (`ghcr.io`) für die Update-Prüfung und das Laden neuer Versionen, mit `registry.npmjs.org` und `nodejs.org` für die Prüfung eingebauter Komponenten sowie mit eingerichteten Diensten wie Strompreis-Anbietern, Cloud-Sicherungen oder KI-Anbietern. Dabei erhalten diese Anbieter technisch bedingt deine IP-Adresse; es gelten deren Datenschutzhinweise. Die vollständige Liste steht in der Verwaltung unter **Sicherheit → Verbindungen nach außen**.

## 5. Deine Rechte

Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Widerspruch gegen die Versionsabfrage (Art. 21) sowie das Recht, eine Einwilligung jederzeit zu widerrufen (Art. 7 Abs. 3). Da die Statistik nur eine zufällige Kennung enthält, kann der Hersteller Daten einer Installation nur zuordnen, wenn du die Kennung nennst – du findest sie unter „Was wird gesendet?“.

Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei der für den Hersteller zuständigen Landesbeauftragten für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (www.ldi.nrw.de).
