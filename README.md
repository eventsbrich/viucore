<p align="right"><b>Deutsch</b> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="docs/bilder/banner.svg" alt="ViuCore – Wand-Display für Home Assistant" width="100%">
</p>

<p align="center">
  <a href="https://www.paypal.me/DennisBrich"><img src="https://img.shields.io/badge/Mit_PayPal_spenden-ffc439?style=for-the-badge&logo=paypal&logoColor=111111&labelColor=ffc439" alt="Mit PayPal spenden"></a><br>
  <sub>ViuCore ist kostenlos – wenn es dir gefällt, freue ich mich über eine Spende.</sub>
</p>

<p align="center">
  <b>Tablets an der Wand, die zeigen, was zu Hause los ist</b> – Energie, Wetter, Geräte, Kameras –<br>
  und mit einem Tipp Licht, Rollos und mehr schalten. Läuft bei dir zu Hause, ohne Cloud.<br>
  <b>Freie Software (AGPL-3.0), kostenlos, ohne Abo.</b>
</p>

<p align="center">
  <a href="#2-installieren"><b>Installieren</b></a> ·
  <a href="#3-der-einrichtungs-assistent"><b>Einrichtung</b></a> ·
  <a href="#4-tablet-an-die-wand"><b>Tablet</b></a> ·
  <a href="#8-hilfe-bei-problemen"><b>Hilfe</b></a> ·
  <a href="#11-für-entwickler"><b>Entwickler</b></a> ·
  <a href="https://github.com/eventsbrich/viucore-install/issues"><b>Feedback</b></a>
</p>

> [!NOTE]
> **ViuCore ist eine Beta-Version.** Funktionen können sich noch ändern, Fehler sind möglich – bitte regelmäßig sichern (Verwaltung → Sicherung) und Probleme oder Wünsche [hier melden](https://github.com/eventsbrich/viucore-install/issues).

---

## Funktionen

<p align="center"><img src="docs/bilder/funktionen/de-demo-home.png" alt="Startseite mit Uhr, Wetter, Saugroboter, Licht, Wallbox, Müllkachel und Autos" width="100%"></p>

| | |
|---|---|
| ⚡ **Energie** | Animierter Energiefluss mit PV, Hausakku, Netz und Wallbox, Tageswerte und Wallbox-Modi. Mit zweitem Zähler für die Wärmepumpe (Messkonzept 8) siehst du, wie viel WP-Strom aus PV und wie viel aus dem Netz kommt. |
| 👆 **Jeder Wert antippbar** | Verlauf von 1 Stunde bis 1 Jahr, Min, Max, Durchschnitt, Tagessummen und Tabelle. |
| 🌐 **Netzwerk (UniFi)** | Router, Switches, Access Points und alle Geräte live – als Baum, Rack, Kacheln oder in 3D über die Etagen. Firewall und VLANs in sechs Ansichten. ViuCore liest nur mit. |
| 🧩 **Über 50 Widgets** | Licht, Rollos, Saugroboter, Mähroboter, Szenen, Timer, Messuhren, Kameras, Wetter, Müll, Familienkalender, Fotorahmen und mehr. |

<table><tr><td width="50%"><img src="docs/bilder/funktionen/de-demo-energie.png" alt="Energiefluss" width="100%"><br><sub>Energiefluss mit PV, Akku, Netz und Wallbox</sub></td><td width="50%"><img src="docs/bilder/funktionen/de-detail-verbrauch.png" alt="Verlauf" width="100%"><br><sub>Antippen öffnet den Verlauf</sub></td></tr></table>
<table><tr><td width="50%"><img src="docs/bilder/funktionen/de-netz-etagen.png" alt="Netzwerk in 3D" width="100%"><br><sub>Netzwerk in 3D über die Etagen (Beispielnetz)</sub></td><td width="50%"><img src="docs/bilder/funktionen/de-netz-firewall.png" alt="Firewall" width="100%"><br><sub>Firewall und VLANs (Beispielnetz)</sub></td></tr></table>
<table><tr><td width="50%"><img src="docs/bilder/funktionen/de-netz-rack.png" alt="Switch-Ports" width="100%"><br><sub>Switch-Ports und WLAN-Kanäle (Beispielnetz)</sub></td><td width="50%"><img src="docs/bilder/funktionen/de-demo-grill.png" alt="Grill-Seite" width="100%"><br><sub>Eigene Seiten, z. B. für den Grill</sub></td></tr></table>

<sub>Die Netzwerk-Bilder zeigen ein Beispielnetz, die übrigen Bilder zum Teil Beispielwerte.</sub>

---

## Inhalt

1. [Was du brauchst](#1-was-du-brauchst)
2. [Installieren](#2-installieren)
3. [Der Einrichtungs-Assistent](#3-der-einrichtungs-assistent)
4. [Tablet an die Wand](#4-tablet-an-die-wand)
5. [Handy-App mit Widgets](#5-handy-app-mit-widgets)
6. [Updates](#6-updates)
7. [Sichere Verbindung (HTTPS)](#7-sichere-verbindung-https)
8. [Hilfe bei Problemen](#8-hilfe-bei-problemen)
9. [Deinstallieren](#9-deinstallieren)
10. [Lizenz, Feedback und Unterstützung](#10-lizenz-feedback-und-unterstützung)
11. [Für Entwickler](#11-für-entwickler)

---

## 1. Was du brauchst

ViuCore läuft auf einem kleinen Rechner in deinem Heimnetz – zum Beispiel einem Raspberry Pi. Die Tablets an der Wand und dein Handy verbinden sich damit. **Voraussetzung ist ein laufendes Home Assistant im selben Netz.**

### Rechner für ViuCore

| | Mindestens | Empfohlen |
|---|---|---|
| **Rechner** | Raspberry Pi 4 mit 2 GB RAM | Raspberry Pi 5 mit 4 GB (8 GB, wenn weitere Dienste darauf laufen) |
| **Speicher** | microSD, 16 GB, Klasse A2 · 2 GB frei | SSD (USB oder NVMe) · 8 GB frei |
| **System** | 64-Bit-Linux: Raspberry Pi OS, Debian 12, Ubuntu 22.04+ | Raspberry Pi OS Lite (64-Bit) |
| **Netz** | WLAN | Netzwerkkabel, feste IP-Adresse im Router |
| **Strom** | Original-Netzteil | Original-Netzteil (Pi 5: 27 W), gern an einer USV |

> [!TIP]
> ViuCore selbst braucht im Betrieb nur etwa **150 MB RAM** und kaum Rechenleistung. Es läuft problemlos neben ioBroker, Node-RED oder anderen Diensten auf demselben Rechner. Ein normaler Linux-PC (amd64) geht genauso.

### Wandtablet und Handy

| | Mindestens | Empfohlen |
|---|---|---|
| **Wandtablet** | ab Android 7 bzw. Fire OS 7, 2 GB RAM | Amazon Fire HD 10 (ab 2021) oder Android-Tablet ab Android 11, 3 GB RAM |
| **Handy** | Android 7 – Seiten, Wischen, Widgets | aktuelles Android-Handy |
| **Verwaltung** | PC, Laptop oder Tablet mit aktuellem Browser (Chrome, Edge, Firefox, Safari) | |

Tablets und Handys müssen im **Heimnetz** sein, nicht im Gast-WLAN.

### Was in Home Assistant nötig ist

ViuCore zeigt, was Home Assistant kennt. Viele Widgets brauchen deshalb nur die passende Integration, die du ohnehin für dein Gerät nutzt. **Eingebaut** = direkt in Home Assistant unter *Einstellungen → Geräte & Dienste*, **HACS** = über den Community-Store, **Add-on** = Home-Assistant-Add-on oder eigener Dienst.

| Funktion | Braucht in Home Assistant | Woher |
|---|---|---|
| Uhr, Text, Countdown, Gäste-WLAN, Webseite, Menü, Familien-Board, Essensplan | nichts | – |
| Wetter, Vorhersage | eine Wetter-Integration, z. B. Met.no (Standard), OpenWeatherMap, DWD | Eingebaut |
| Sonne & Mond, Haus 3D | Sonne (`sun`, Standard) | Eingebaut |
| Licht, Schalter, Szenen, Rollos, Thermostate, Lüfter, Auswahl | die Integration deiner Geräte, z. B. Homematic, Zigbee, Shelly, Hue | Eingebaut oder HACS |
| Saugroboter, Rasenmäher | Integration des Herstellers, z. B. Ecovacs, Roborock, Landroid Cloud | Eingebaut oder HACS |
| Timer | Helfer „Timer“ | Eingebaut |
| Musik / Medien | jeder Mediaplayer, z. B. Sonos, Spotify, Cast | Eingebaut |
| Alexa | **Alexa Devices** oder **Alexa Media Player** (zeigt auch Titel, Cover, Wecker) | Eingebaut / HACS |
| Sprachassistent | Home Assistant Assist; für Claude als Agent die Integration **Anthropic** | Eingebaut |
| Flow starten | Node-RED oder n8n | Add-on |
| Schloss & Tor, Alarmanlage, Kamera | Integration des Schlosses, der Alarmanlage bzw. Kamera | Eingebaut oder HACS |
| Energiefluss, Akku, Anzeige, Verlauf, Wert, Werteliste | Sensoren für Leistung und Energie, z. B. Huawei Solar, SMA, Fronius, Shelly, Zählerauslesung | Eingebaut oder HACS |
| Messkonzept 8 | zwei Zähler (Haus und Wärmepumpe) mit Bezug und Einspeisung | Eingebaut oder HACS |
| Strompreis | aWATTar (DE/AT) ist in ViuCore eingebaut; sonst Tibber, Nord Pool oder EPEX Spot | – / Eingebaut / HACS |
| Fahrzeug | Integration des Herstellers, z. B. Tesla, FordPass, Kia/Hyundai | Eingebaut oder HACS |
| Termine, Familienkalender | Kalender, z. B. Google Kalender, CalDAV, Lokaler Kalender | Eingebaut |
| Müllabfuhr | Abfuhrkalender, z. B. **Waste Collection Schedule** oder ein ICS-Kalender | HACS / Eingebaut |
| Einkaufsliste / Aufgaben | eine To-do-Liste, z. B. Einkaufsliste, Bring!, Todoist | Eingebaut |
| Fenster & Türen, Raumklima, Hinweis | Kontakt- und Klimasensoren deiner Geräte | Eingebaut oder HACS |
| Wer ist da? | Personen mit der Home-Assistant-App am Handy | Eingebaut |
| Gerätestatus (Waschmaschine & Co.) | Leistungsmessung, z. B. smarte Steckdose | Eingebaut oder HACS |
| Server-Hardware | System Monitor (HA-Host), Synology DSM, FRITZ!Box Tools oder Glances | Eingebaut |
| Internet | Speedtest.net, FRITZ!Box Tools oder UniFi Network | Eingebaut |
| Netzwerkdiagramm, Switch-Ports, Access Points, Firewall & VLANs | nichts – ViuCore liest direkt mit einem UniFi-API-Schlüssel | – |
| Fotorahmen | nichts – eigene Fotos, Immich, Synology Photos, Google Fotos oder OneDrive direkt | – |

> [!TIP]
> Den Rest erkennt ViuCore selbst: Im Einrichtungs-Assistenten und beim Hinzufügen eines Widgets werden nur passende Entitäten angeboten.

---

## 2. Installieren

Melde dich am Rechner an (beim Raspberry Pi meist per SSH, z. B. `ssh pi@raspberrypi.local`) und gib diese zwei Befehle ein:

```bash
curl -fsSLO https://raw.githubusercontent.com/eventsbrich/viucore-install/main/install.sh
bash install.sh --lang de
```

Neue Installationen folgen dem Beta-Kanal. Die [Beta-Releases](https://github.com/eventsbrich/viucore-install/releases) bieten auch Installer für feste Versionen.

Bei vorhandenen Installationen aktualisiert das Skript das in `compose.yaml` eingetragene Image. Wenn du von `:latest` in den Beta-Kanal wechseln möchtest, ändere den ViuCore-Image-Tag dort auf `:beta` und führe `bash install.sh --update` aus.

Das Skript erledigt alles selbst und fragt nur nach, wenn es etwas installieren möchte:

| Schritt | Was passiert |
|---|---|
| **Prüfen** | Linux, 64-Bit (arm64 oder amd64), `curl` vorhanden |
| **Docker** | Fehlt Docker, fragt es nach und installiert es über das offizielle Skript von get.docker.com |
| **Ordner** | legt `~/viucore` mit `compose.yaml` und `data/` an |
| **Laden** | lädt ViuCore und den Update-Helfer – das dauert ein paar Minuten |
| **Starten** | startet beides und wartet, bis ViuCore antwortet |

Am Ende siehst du die **Adresse** für den Browser und den **Einrichtungscode**:

<p align="center"><img src="docs/bilder/01-installation.png" alt="Ausgabe des Installationsskripts mit Adresse und Einrichtungscode" width="720"></p>

> [!IMPORTANT]
> **Den Einrichtungscode brauchst du gleich im ersten Schritt.** Er verhindert, dass jemand anderes im Netz vor dir das Admin-Konto anlegt. Falls du ihn nicht mehr siehst: `docker logs viucore | grep Einrichtungscode` oder in der Datei `~/viucore/data/einrichtungscode.txt`.

**Weitere Optionen**

```bash
bash install.sh --yes                 # ohne Rückfragen
bash install.sh --port 8090           # anderer Port, falls 8080 belegt ist
bash install.sh --dir /opt/viucore    # anderer Ordner
bash install.sh --update              # vorhandene Installation aktualisieren
```

> [!NOTE]
> Wurde Docker gerade erst installiert, kann `docker` ohne `sudo` noch „permission denied“ melden. Dann einmal ab- und wieder anmelden und das Skript erneut starten.

---

## 3. Der Einrichtungs-Assistent

Öffne die angezeigte Adresse am PC im Browser, z. B. `http://192.168.1.20:8080`. Der Assistent führt dich in sechs Schritten durch alles – jeder Schritt lässt sich später in der Verwaltung ändern.

<table>
<tr>
<td width="50%" valign="top">

### Schritt 1 – Konto

- **Einrichtungscode** aus der Installation eingeben (Groß-/Kleinschreibung und Bindestrich egal)
- **Benutzername** und **Passwort** (mindestens 8 Zeichen) – das ist dein Admin-Zugang
- **Begrüßung**, z. B. „Familie Müller“ – erscheint auf den Startseiten

Danach **Konto anlegen**.

</td>
<td width="50%" valign="top"><img src="docs/bilder/02-konto.png" alt="Schritt 1: Konto anlegen"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Schritt 2 – Home Assistant verbinden

ViuCore sucht Home Assistant unter den üblichen Adressen und trägt sie vor. Sonst selbst eingeben – meist `http://homeassistant.local:8123` oder `http://<IP-von-HA>:8123`.

**Bei Home Assistant anmelden** führt zur normalen Anmeldeseite von Home Assistant. Dort mit einem HA-Benutzer anmelden – ViuCore bekommt damit einen eigenen Zugang, den du in Home Assistant unter *Profil → Sicherheit* jederzeit widerrufen kannst. **Es muss kein Token kopiert werden.**

</td>
<td width="50%" valign="top"><img src="docs/bilder/03-home-assistant.png" alt="Schritt 2: Home Assistant verbinden"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Schritt 3 – Seiten

ViuCore zeigt, was es in Home Assistant gefunden hat, und baut daraus eine erste **Startseite** mit lebendigem Himmel, Uhr, Wetter und Schaltern.

Aus den **Bereichen** in Home Assistant kann es zusätzlich **je Raum eine eigene Seite** anlegen – einfach die gewünschten Räume anhaken und **Seiten erstellen**.

</td>
<td width="50%" valign="top"><img src="docs/bilder/04-verbunden.png" alt="Schritt 3: Seiten aus den Räumen erstellen"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Schritt 4 – Aussehen

- **Dunkel**, **Hell** oder **Automatisch** (tagsüber hell, abends dunkel)
- **Akzentfarbe** für Knöpfe und Hervorhebungen

Lässt sich jederzeit unter *Verwaltung → Design* ändern.

</td>
<td width="50%" valign="top"><img src="docs/bilder/05-aussehen.png" alt="Schritt 4: Aussehen wählen"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Schritt 5 – Tablet

Zeigt, wie ein Wandtablet dazukommt – ausführlich in [Abschnitt 4](#4-tablet-an-die-wand). Das geht auch später, überspringen ist kein Problem.

</td>
<td width="50%" valign="top"><img src="docs/bilder/06-tablet.png" alt="Schritt 5: Tablet an die Wand"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Schritt 6 – Fertig

ViuCore ist eingerichtet. Gute nächste Schritte:

- **Seiten gestalten** – *Verwaltung → Seiten*, Widgets per Ziehen platzieren
- **Sicherung in die Cloud** – *Verwaltung → Sicherung* (Synology, OneDrive, Google Drive)
- **E-Mail-Hinweise** – *Verwaltung → E-Mail*, wenn ein Tablet ausfällt
- **Familie & Fotos** – Familien-Board, Fotorahmen als Bildschirmschoner

</td>
<td width="50%" valign="top"><img src="docs/bilder/07-fertig.png" alt="Schritt 6: Fertig"></td>
</tr>
</table>

---

## 4. Tablet an die Wand

1. **App laden:** Auf dem Tablet im Browser `http://<adresse-von-viucore>:8080/app` öffnen und die App **„ViuCore Display“** installieren (Android und Fire-Tablets). Ohne App geht es auch im Browser unter `http://<adresse-von-viucore>:8080/d`.
2. **Code ablesen:** Die App findet ViuCore im Heimnetz selbst und zeigt einen **4-stelligen Code**.
3. **Koppeln:** Am PC unter **Verwaltung → Tablets** den Code eingeben, einen Namen vergeben und eine Seite zuweisen – fertig.

> [!TIP]
> **Fire-Tablets:** Beim ersten Installieren fragt das Tablet, ob Apps aus unbekannten Quellen erlaubt sind – einmal für den Browser zulassen. Die App hält den Bildschirm an, startet nach einem Neustart von selbst und lädt den Akku schonend (z. B. 20–80 %), wenn das Ladegerät an einer schaltbaren Steckdose hängt.

---

## 5. Handy-App mit Widgets

Die App **„ViuCore Display“** läuft auch auf dem Handy. Dort zeigt sie die **Handy-Seiten** (unter *Verwaltung → Seiten* mit dem Filter „Handy“), lässt sich durch die Seiten **wischen** und bringt **Android-Widgets** für den Startbildschirm mit:

- **Schalter** – ein Gerät, Antippen schaltet
- **Wert** – z. B. Temperatur, Leistung oder Akku
- **Szenen-Leiste** – bis zu vier Knöpfe

Koppeln wie beim Tablet. Danach auf dem Startbildschirm lange tippen → *Widgets* → *ViuCore Display* und Geräte auswählen.

---

## 6. Updates

In ViuCore unter **Verwaltung → Updates** siehst du neue Versionen mit Änderungen und spielst sie **per Klick** ein. Startet eine neue Version nicht sauber, geht ViuCore automatisch auf die vorherige zurück.

Alternativ auf dem Rechner:

```bash
bash install.sh --update
```

Deine Seiten, Einstellungen und gekoppelten Tablets bleiben dabei erhalten.

---

## 7. Sichere Verbindung (HTTPS)

Unter **Verwaltung → HTTPS** schaltest du eine verschlüsselte Verbindung im Heimnetz ein (Port **8443**). ViuCore erstellt dafür eine eigene Zertifizierungsstelle. Die Tablet-App übernimmt sie automatisch; für PC-Browser zeigt ViuCore an, wie du das Zertifikat einmalig installierst.

---

## 8. Hilfe bei Problemen

| Problem | Lösung |
|---|---|
| `Port 8080 ist schon belegt` | `bash install.sh --port 8090`, dann `http://<rechner>:8090` |
| `docker: permission denied` | einmal ab- und wieder anmelden oder `sudo` davorsetzen |
| Einrichtungscode verloren | `docker logs viucore \| grep Einrichtungscode` oder `~/viucore/data/einrichtungscode.txt` |
| „Konto anlegen“ geht nicht weiter | Passwort mindestens 8 Zeichen, beide Eingaben gleich; Einrichtungscode prüfen |
| Home Assistant wird nicht gefunden | Adresse von Hand eingeben, z. B. `http://192.168.1.10:8123` – Port `8123` nicht vergessen |
| Tablet zeigt keinen Code | Tablet im selben Netz wie ViuCore (nicht im Gast-WLAN)? Sonst im Browser `http://<rechner>:8080/d` öffnen |
| ViuCore antwortet nicht | Protokoll ansehen: `cd ~/viucore && docker compose logs viucore` |

Nicht dabei? [Problem melden](https://github.com/eventsbrich/viucore-install/issues/new?title=%5BFehler%5D%20&labels=fehler) – oder in ViuCore unter *Verwaltung → Feedback & Wünsche*.

---

## 9. Deinstallieren

```bash
cd ~/viucore && docker compose down
rm -rf ~/viucore          # löscht auch alle Daten und Einstellungen!
```

Vorher am besten unter *Verwaltung → Sicherung* eine Sicherung herunterladen.

---

## 10. Lizenz, Feedback und Unterstützung

- **Lizenz:** ViuCore ist freie Software und kostenlos – **GNU Affero General Public License v3.0 oder später** (AGPL-3.0-or-later), siehe [LICENSE](LICENSE) und die deutsche Kurzfassung [LIZENZ.md](LIZENZ.md). Kein Lizenzschlüssel, keine Testphase, beliebig viele Tablets. Wer eine veränderte Fassung weitergibt oder über das Netzwerk anbietet, muss deren Quelltext ebenfalls offenlegen. Bausteine Dritter: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Feedback & Wünsche:** in ViuCore unter *Verwaltung → Feedback & Wünsche* oder direkt [hier auf GitHub](https://github.com/eventsbrich/viucore-install/issues). Für Wünsche mit 👍 abstimmen.
- **Sicherheitslücke gefunden?** Bitte nicht öffentlich, sondern per E-Mail an events@brich.me – Details in [SECURITY.md](SECURITY.md). Sicherheitskonzept (ISO/IEC 27001, NIS-2): [docs/SICHERHEIT.md](docs/SICHERHEIT.md).

---

## 11. Für Entwickler

Ausführliche Anleitung für Betrieb und Sonderfälle (Fernzugriff, HTTPS, Fehlerbehebung): **[docs/INSTALLATION.md](docs/INSTALLATION.md)**

### Lokal entwickeln

```bash
git clone https://github.com/eventsbrich/viucore.git && cd viucore/apps/web
npm install
npm run dev        # http://localhost:5173
npm run check      # Typprüfung
```

### Aus dem Quellcode bauen

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build viucore
```

Ohne Assistent: in `compose.yaml` `VIUCORE_HA_URL` und `VIUCORE_HA_TOKEN` setzen. Der Token wird nur aus der Umgebung gelesen und nie gespeichert.

### Aufbau

| Pfad | Inhalt |
|---|---|
| `apps/web/src/lib/server/` | SQLite-Speicher, Anmeldung, Home-Assistant-Client (WebSocket, OAuth) |
| `apps/web/src/lib/widgets/` | Widget-Baukasten: Komponenten + `registry.ts` (Einstellungen je Widget) |
| `apps/web/src/routes/setup` | Einrichtungsassistent |
| `apps/web/src/routes/p/[slug]` | Seitenansicht (feste Bühne, aufs Display eingepasst) |
| `apps/web/src/routes/api/` | Live-Stream (SSE), Dienstaufrufe, Wettervorhersage |
| `apps/android/` | Tablet- und Handy-App „ViuCore Display“ (Kotlin) |

Technik: SvelteKit, Svelte 5, Tailwind 4, `node:sqlite` (keine nativen Abhängigkeiten), Home Assistant über WebSocket mit Live-Updates per Server-Sent Events.

### Neue Version freigeben

Version in `apps/web/package.json` erhöhen, `node apps/web/scripts/make-install.mjs` ausführen, committen, dann auf GitHub ein Release `vX.Y.Z` veröffentlichen und `install.sh` anhängen. Der Workflow „Release“ baut das Image für arm64 und amd64 inkl. neuester Tablet-App und legt es als `ghcr.io/eventsbrich/viucore:X.Y.Z` ab.

### Automationen: Node-RED und n8n (optional)

ViuCore lässt sich von Flows steuern (Nachricht auf Tablets, Seite wechseln, neu laden, Bildschirm) und startet Flows per Knopf (Widget „Flow starten“). Einrichtung unter **Verwaltung → Automationen**. Beide Werkzeuge laufen auf Wunsch als eigene Container neben ViuCore:

```sh
docker compose --profile nodered up -d   # Node-RED → Port 1880
docker compose --profile n8n up -d       # n8n      → Port 5678
```

- **Node-RED** (Apache-2.0): Ohne Passwort ist der Editor nur lesbar. Passwort-Hash erzeugen mit `docker run --rm -it nodered/node-red:4.1.18-22 npx node-red admin hash-pw` und in `.env` als `NODERED_PASSWORD_HASH='$2b$08$…'` eintragen (einfache Anführungszeichen).
- **n8n** (Sustainable Use License – kostenlos für eigene, interne und private Zwecke): nicht Teil von ViuCore; das offizielle Image wird erst beim Start geladen. Beim ersten Aufruf sofort das Besitzer-Konto anlegen.

### Mitmachen

Fehler und Wünsche gern als [Issue](https://github.com/eventsbrich/viucore-install/issues), Änderungen als Pull-Request. Beiträge stehen unter derselben Lizenz (AGPL-3.0-or-later).

<p align="center"><sub>Copyright © 2026 Dennis Brich</sub></p>

