# ViuCore installieren – Schritt für Schritt

Diese Anleitung führt von einem leeren Raspberry Pi bis zum fertigen Wandtablet. Dauer: etwa 30–45 Minuten, davon das meiste Warten auf Downloads.

*Stand: ViuCore 0.88 (Beta)*

**Was am Ende läuft**

- **ViuCore** – der Server mit Verwaltung, Seiten-Editor und Dashboards (Port 8080)
- **Update-Helfer** – spielt neue Versionen per Klick ein und wechselt zurück, falls eine nicht startet
- **Tablet-App „ViuCore Display“** – zeigt die Seiten im Vollbild, schaltet nachts den Bildschirm aus

ViuCore liest und schaltet über Home Assistant. Es ersetzt Home Assistant nicht, sondern ist die Oberfläche dafür.

---

## Inhalt

1. [Was du brauchst](#1-was-du-brauchst)
2. [Raspberry Pi vorbereiten](#2-raspberry-pi-vorbereiten)
3. [Installationsskript holen](#3-installationsskript-holen)
4. [ViuCore installieren](#4-viucore-installieren)
5. [Einrichtungsassistent im Browser](#5-einrichtungsassistent-im-browser)
6. [Tablet einrichten](#6-tablet-einrichten)
7. [Erste Schritte danach](#7-erste-schritte-danach)
8. [Lizenz](#8-lizenz)
9. [Updates](#9-updates)
10. [Sicherung und Wiederherstellung](#10-sicherung-und-wiederherstellung)
11. [HTTPS im Heimnetz (empfohlen)](#11-https-im-heimnetz-empfohlen)
12. [Fernzugriff von unterwegs (optional)](#12-fernzugriff-von-unterwegs-optional)
13. [Node-RED und n8n (optional)](#13-node-red-und-n8n-optional)
14. [Ports, Ordner, Befehle](#14-ports-ordner-befehle)
15. [Fehlerbehebung](#15-fehlerbehebung)
16. [Deinstallieren](#16-deinstallieren)

---

## 1. Was du brauchst

| | Empfehlung | Mindestens |
|---|---|---|
| **Rechner** | Raspberry Pi 5 mit 4 oder 8 GB, SSD oder gute microSD (A2) | Raspberry Pi 4 mit 2 GB und 64-bit-System; oder jeder Linux-Rechner/NAS mit Docker (arm64 oder amd64) |
| **System** | Raspberry Pi OS Lite (64-bit), Debian 12 | Debian, Ubuntu oder Raspberry Pi OS, 64-bit |
| **Netz** | Kabel (LAN) | WLAN geht auch |
| **Home Assistant** | im selben Heimnetz, erreichbar z. B. unter `http://homeassistant.local:8123` | – |
| **Tablet** | Amazon Fire HD 10 oder ein Android-Tablet ab Android 7 | jedes Gerät mit aktuellem Browser |
| **PC/Handy** | zum Einrichten im Browser | – |

ViuCore läuft gut neben anderen Diensten (z. B. ioBroker, Node-RED). Es braucht nur Port **8080** (änderbar) und später für den Fernzugriff **51820/UDP** (derzeit deaktiviert).

> **Tipp:** Gib dem Rechner im Router eine **feste IP-Adresse** (FRITZ!Box: Heimnetz → Netzwerk → Gerät bearbeiten → „Diesem Netzwerkgerät immer die gleiche IPv4-Adresse zuweisen“). Die Tablets finden ViuCore zwar selbst, aber eine feste Adresse macht alles robuster.

---

## 2. Raspberry Pi vorbereiten

*Überspringen, wenn du schon einen laufenden Linux-Rechner hast.*

1. Am PC den **Raspberry Pi Imager** installieren (raspberrypi.com/software).
2. Gerät wählen (z. B. Raspberry Pi 5), Betriebssystem **Raspberry Pi OS (other) → Raspberry Pi OS Lite (64-bit)**, dann die SD-Karte bzw. SSD.
3. Bei „Einstellungen anpassen“:
   - **Hostname:** z. B. `viucore`
   - **Benutzer und Passwort** festlegen
   - **WLAN** nur eintragen, wenn kein Kabel genutzt wird
   - **Zeitzone:** Europe/Berlin, Tastatur: de
   - Reiter **Dienste:** **SSH aktivieren**
4. Schreiben, Karte in den Pi, Strom an. Nach 1–2 Minuten ist er im Netz.
5. Vom PC aus verbinden (Windows: PowerShell, Mac: Terminal):

   ```bash
   ssh <benutzer>@viucore.local
   ```

   Klappt der Name nicht, die IP-Adresse aus dem Router nehmen: `ssh <benutzer>@192.168.178.xx`.
6. System aktualisieren:

   ```bash
   sudo apt update && sudo apt full-upgrade -y && sudo reboot
   ```

---

## 3. Installationsskript holen

Das Installationsskript liegt öffentlich unter [github.com/eventsbrich/viucore-install](https://github.com/eventsbrich/viucore-install). Ein GitHub-Konto oder Token ist nicht nötig. Auf dem Pi (per SSH):

```bash
curl -fsSLO https://raw.githubusercontent.com/eventsbrich/viucore-install/main/install.sh
```

---

## 4. ViuCore installieren

Auf dem Pi (per SSH):

```bash
bash install.sh
```

Das Skript arbeitet diese Schritte ab und fragt nur, wenn es etwas installieren will:

| Schritt | Was passiert |
|---|---|
| Prüfen | Linux, 64-bit (arm64/amd64), `curl` vorhanden |
| Docker | Fehlt Docker, fragt es und installiert es über das offizielle Skript von get.docker.com; dein Benutzer kommt in die Gruppe `docker` |
| Ordner | legt `~/viucore` mit `compose.yaml` und `data/` an |
| Port | prüft, ob Port 8080 frei ist |
| Laden | lädt ViuCore und den Update-Helfer (einige Minuten) |
| Starten | startet beides und wartet, bis ViuCore antwortet |

**Wenn beim Laden „denied“ oder „unauthorized“ kommt:** Dann ist das Programm-Image gerade nicht öffentlich. Kurz warten bzw. beim Hersteller nachfragen und das Skript erneut starten.

> Wurde Docker gerade erst installiert, kann `docker` ohne `sudo` noch „permission denied“ melden. Dann einmal ab- und wieder anmelden (`exit`, neu per SSH) oder vorne `sudo` davorsetzen.

**Optionen**

```bash
bash install.sh --yes                 # ohne Rückfragen
bash install.sh --port 8090           # anderer Port, falls 8080 belegt ist
bash install.sh --dir /opt/viucore    # anderer Ordner
bash install.sh --update              # vorhandene Installation aktualisieren
```

Am Ende steht z. B.:

```
✓ ViuCore läuft.
  Jetzt im Browser öffnen:   http://192.168.178.131:8080
```

---

## 5. Einrichtungsassistent im Browser

Am PC die angezeigte Adresse öffnen, z. B. `http://192.168.178.131:8080`. Der Assistent erscheint automatisch und zeigt oben „Schritt x von 6“.

### Schritt 1 – Konto

- **Einrichtungscode:** Damit nicht irgendwer im Netz vor dir das Admin-Konto anlegt, fragt ViuCore einen Einmal-Code ab. Das Installationsskript zeigt ihn am Ende an. Sonst steht er im Log (`docker logs viucore | grep Einrichtungscode`) und in der Datei `~/viucore/data/einrichtungscode.txt`. Nach dem Anlegen des Kontos wird er gelöscht.
- **Benutzername** und **Passwort** (mindestens 8 Zeichen) für die Verwaltung. Das ist der Admin-Zugang, weitere Benutzer mit eingeschränkten Rollen gibt es später unter Verwaltung → Benutzer & Rollen.
- **Wie soll ViuCore euch begrüßen?** z. B. „Familie Müller“. Erscheint auf den Startseiten.
- **Lizenzbedingungen:** Das Häkchen „gelesen und akzeptiert“ ist Pflicht. Der Link öffnet den Lizenzvertrag in einem neuen Fenster; er ist jederzeit auch unter `http://<rechner>:8080/lizenz` zu finden. Mehr dazu in [Abschnitt 8](#8-lizenz).

### Schritt 2 – Home Assistant verbinden

- ViuCore sucht Home Assistant unter den üblichen Adressen und trägt sie vor. Sonst selbst eingeben, meist `http://homeassistant.local:8123` oder `http://<IP-von-HA>:8123`.
- **„Bei Home Assistant anmelden“** führt zur normalen Anmeldeseite von Home Assistant. Dort mit einem HA-Benutzer anmelden. ViuCore bekommt damit einen eigenen Zugang, den du in Home Assistant unter Profil → Sicherheit jederzeit widerrufen kannst. **Es muss kein Token kopiert werden.**
- Die Adresse muss sowohl vom Browser als auch vom ViuCore-Rechner aus erreichbar sein.

*Alternative ohne Anmeldung:* In `~/viucore/compose.yaml` unter `environment` die Zeilen `VIUCORE_HA_URL` und `VIUCORE_HA_TOKEN` (Long-Lived-Token aus HA → Profil → Sicherheit) aktivieren und `docker compose up -d` ausführen. Der Assistent überspringt Schritt 2 dann.

### Schritt 3 – Seiten

- ViuCore zeigt, was es gefunden hat: Lichter, Schalter, Rollos, Wetter.
- Daraus entsteht eine **Startseite** mit lebendigem Himmel, Uhr, Wetter und Schaltern.
- Darunter die **Bereiche aus Home Assistant** (Wohnzimmer, Küche …). Angehakte Räume bekommen je eine eigene Seite. Alles lässt sich später im Editor ändern oder löschen.

### Schritt 4 – Aussehen

- **Dunkel, Hell oder Automatisch** für die Dashboards auf den Tablets. Automatisch ist tagsüber (7:30–18:30) hell und abends dunkel.
- **Akzentfarbe**, Standard ist ViuCore-Violett.
- Später änderbar unter Verwaltung → Design (Schriften, Kacheln, Hintergründe).

### Schritt 5 – Tablet

Kurze Anleitung zum Koppeln, siehe [Abschnitt 6](#6-tablet-einrichten). Kann übersprungen werden.

### Schritt 6 – Fertig

„Zur Verwaltung“ öffnet die Verwaltung. Der Assistent erscheint danach nicht mehr.

---

## 6. Tablet einrichten

### Mit der App „ViuCore Display“ (empfohlen)

Die App kann mehr als der Browser: Bildschirm nachts wirklich aus und morgens an, Helligkeit vom PC aus steuern, Start nach Neustart, Vollbild ohne Leisten, Akkustand und App-Updates in der Verwaltung.

1. **Auf dem Tablet** den Browser öffnen und `http://<rechner>:8080/app` aufrufen, z. B. `http://192.168.178.131:8080/app`.
2. **„App herunterladen“** antippen.
3. **Installieren erlauben:**
   - Android: Beim ersten Mal fragt das System, ob der Browser Apps installieren darf → erlauben.
   - Fire-Tablet: **Einstellungen → Sicherheit & Datenschutz → „Apps aus unbekannten Quellen“** → für den Browser (Silk) erlauben.
4. App öffnen. Sie **sucht ViuCore im WLAN selbst** und zeigt einen **4-stelligen Code**.
5. **Am PC:** Verwaltung → **Tablets** → Code bestätigen, Namen vergeben (z. B. „Wohnzimmer“) und eine **Hauptseite** zuweisen.
6. Fertig. Das Tablet zeigt die Seite sofort, Änderungen im Editor kommen live an.

**Gut zu wissen**

- **Menü der App:** 3 Sekunden in die linke obere Ecke drücken (Server-Adresse ändern, neu laden, App-Info).
- **Seiten wechseln per Wischen:** links/rechts wischen öffnet ein Karussell mit Vorschau aller Seiten des Tablets – loslassen wechselt, Antippen einer Karte ebenso. Abschaltbar je Tablet unter Verwaltung → Tablets.
- In der Tablet-Verwaltung pro Tablet einstellbar: Nachtzeiten, Helligkeit, Bildschirmschoner (Fotorahmen), weitere Seiten, **Akku-Schonung** (lädt über eine HA-Steckdose nur zwischen z. B. 20 und 80 %).
- Fire-Tablets: In den Geräteoptionen „Bildschirm-Timeout“ auf das Maximum stellen. ViuCore hält den Bildschirm dann selbst wach.
- Neue App-Versionen: Verwaltung → Tablets → beim Tablet „Update auf …“, dann am Tablet „Installieren“ bestätigen.

### ViuCore-App auf dem Handy mit Widgets (ab App 1.0.9)

Dieselbe App wie auf den Tablets – auf dem Handy startet sie als normale App (kein Kiosk, Zurück-Taste wie gewohnt, kein Autostart).

1. Am Handy `https://<rechner>:8443/app` (oder `http://<rechner>:8080/app`) öffnen, App herunterladen und installieren, öffnen – sie zeigt einen Code.
2. Verwaltung → **Tablets**: Code bestätigen, Namen vergeben und als Hauptseite eine **Handy-Seite** wählen (weitere Handy-Seiten zum Wischen hinzufügen).
3. **Widgets:** Startbildschirm lange drücken → Widgets → ViuCore:
   - **Schalter** (1×1): Licht, Steckdose, Rollo, Szene – Antippen schaltet
   - **Wert** (2×1): Temperatur, Leistung, Akku … – Antippen öffnet die App
   - **Szenen-Leiste** (4×1): bis zu 4 Knöpfe
   Beim Hinzufügen wählst du das Gerät aus einer Liste – angeboten wird alles, was auf den Seiten dieses Handys vorkommt. PIN-geschützte Geräte (z. B. Tor) öffnen zum Schalten die App. Türschlösser zeigt das Widget nur an.

> **Türschlösser (z. B. Nuki) sind in ViuCore nur lesbar.** ViuCore zeigt verriegelt/entriegelt an, schließt aber nie auf oder ab – weder über Widgets, Tablets, Handy-Widgets, Regeln, Zeitpläne noch die KI-Schnittstelle. Bedient wird das Schloss in seiner eigenen App. Tipp: In Home Assistant unter Einstellungen → Sprachassistenten → Entitäten freigeben das Schloss **nicht** für Assist freigeben, sonst könnte es per Sprachbefehl geöffnet werden.
4. Aktualisiert werden die Widgets beim Schalten, beim Öffnen der App und sonst etwa alle 30 Minuten.

### Handy als App (z. B. Galaxy S26 Ultra)

1. Verwaltung → **Seiten** → „Handy-Versionen anlegen“: Zu jeder Tablet-Seite entsteht eine Handy-Seite (384×832, Galaxy S26 Ultra). Die Widgets stehen untereinander, kleine Schalter zu zweit; lange Seiten scrollen. Feinschliff wie gewohnt im Editor. Über die Filter oben (Alle · Tablet · Handy · Bildschirm) bleibt die Liste übersichtlich.
2. Am Handy in Chrome ViuCore öffnen (am besten über HTTPS, Abschnitt 11) und mit einem Benutzerkonto anmelden (Rolle „Bewohner“ reicht zum Schalten).
3. Chrome-Menü ⋮ → **„App installieren“** (bzw. „Zum Startbildschirm hinzufügen“). Die App startet direkt mit der ersten Handy-Seite; im Seitenmenü erscheinen nur Handy-Seiten.

Andere Handys: unter Verwaltung → Bildschirmgrößen eine eigene Größe anlegen (CSS-Pixel, z. B. aus einem gekoppelten Gerät) und beim Anlegen der Handy-Version wählen.

### Ohne App (Browser)

`http://<rechner>:8080/d` im Browser des Tablets öffnen. Es erscheint ebenfalls ein Code zum Koppeln. Für den Dauerbetrieb eignet sich auch ein Kiosk-Browser (z. B. Fully Kiosk) mit dieser Adresse als Startseite.

---

## 7. Erste Schritte danach

| Was | Wo |
|---|---|
| Seiten gestalten: Widgets ziehen, Größe ändern, Hintergrund wählen | Verwaltung → Seiten → Bearbeiten |
| Menü der Seiten (Leiste, Kacheln, Reihenfolge) | Verwaltung → Menüs |
| Haus in 3D (Grundriss, Etagen, WLAN-Ausleuchtung) | Verwaltung → Haus & Netzwerk |
| Familie: Personen, Termine, Essensplan | Verwaltung → Familie |
| Fotos für Fotorahmen und Bildschirmschoner (auch OneDrive/Google) | Verwaltung → Fotos |
| Popups und Hinweise (Türklingel, Garage …) | Verwaltung → Ereignisse |
| Waschmaschine & Co. mit Restzeit (Mess-Steckdose), dazu das Widget „Gerätestatus“ | Verwaltung → Wächter & Regeln |
| Regeln: wenn Tür offen, Schalter an, Bewegung oder Wert über/unter … auch mehrere zusammen („und außerdem“, z. B. Bewegung + Tür offen + Schalter an), dann schalten oder melden – auf Wunsch nach x Minuten wieder aus, nur bei Dunkelheit oder zu bestimmten Zeiten | Verwaltung → Wächter & Regeln → Regeln |
| Weitere Systeme überwachen (Home-Assistant-Host, Synology, FRITZ!Box, Glances) | Verwaltung → System → Weitere Systeme |
| PIN für Schlösser, Tore und Alarm (auf Tablets und im Browser) | Verwaltung → Sicherheit → PIN |
| Sicherheit: Live-Prüfungen, Komponenten mit Updates/Schwachstellen, Bewertung ISO 27001 / NIS-2 mit Prüfdatum je Control | Verwaltung → Sicherheit (Details: docs/SICHERHEIT.md) |
| Zeitpläne (Seiten, Helligkeit, Nachricht zu bestimmten Zeiten) | Verwaltung → Uhrwerk |
| E-Mail-Hinweis, wenn ein Tablet ausfällt | Verwaltung → E-Mail |

## 8. Lizenz

ViuCore ist freie Software und kostenlos (GNU AGPL-3.0-or-later): kein Lizenzschlüssel, keine Testphase, beliebig viele Tablets. Lizenztext und Fremdlizenzen stehen unter `http://<rechner>:8080/lizenz` und im Repository ([LICENSE](../LICENSE), [LIZENZ.md](../LIZENZ.md)). Spenden sind freiwillig – Verwaltung → Startseite → „ViuCore unterstützen“.

## 9. Updates

**Per Klick (empfohlen):** Verwaltung → **Updates** zeigt neue Versionen mit allen Änderungen. „Installieren“ sichert vorher automatisch, lädt die neue Version und startet sie. Startet sie nicht sauber, wechselt der Update-Helfer von selbst zur vorherigen Version zurück.

Updates laden das öffentliche Image, ein Zugang ist nicht nötig. *(Nur bei einer privaten Update-Quelle unter Verwaltung → Updates → **Update-Quelle** Benutzer und Token mit `read:packages` eintragen; der Token wird verschlüsselt gespeichert.)*

**Von Hand (per SSH):**

```bash
bash install.sh --update
# oder direkt:
cd ~/viucore && docker compose pull && docker compose up -d
```

---

## 10. Sicherung und Wiederherstellung

- **Automatisch:** Jeden Tag eine Sicherung von Seiten, Tablets, Benutzern und Einstellungen. Die letzten 14 bleiben auf dem Rechner.
- **In die Cloud:** Verwaltung → Sicherung → Synology, OneDrive oder Google Drive einrichten.
- **Von Hand:** Verwaltung → Sicherung → „Jetzt auf dem Gerät sichern“ oder „Sicherung herunterladen“.
- **Wiederherstellen:** Verwaltung → Sicherung → Sicherung wählen oder hochladen → „Wiederherstellen“. Der aktuelle Stand wird vorher als „Vor Wiederherstellung“ gesichert.
- **Verschlüsselung:** Gespeicherte Zugangsdaten und die Sicherungen auf dem Gerät sind mit dem Hauptschlüssel `~/viucore/data/geheim.key` verschlüsselt. Diese Datei gehört zu jeder Kopie des Datenordners – geht sie verloren, sind Zugangsdaten und lokale Sicherungen nicht mehr lesbar. Wer den Schlüssel getrennt halten will, setzt in `compose.yaml` unter `environment` `VIUCORE_SCHLUESSEL: <64 Hex-Zeichen>` (z. B. aus `openssl rand -hex 32`) – vor dem ersten Start oder mit dem Inhalt der bisherigen geheim.key.
- **Herunterladen:** Eine Sicherung mit Zugangsdaten wird mit dem Sicherungs-Passwort verschlüsselt (Datei `.viucore`), sofern eines gesetzt ist – sonst als lesbare JSON-Datei. Gut aufbewahren.
- **Umzug auf einen neuen Rechner:** dort ViuCore installieren, den Assistenten nur bis zum Konto durchlaufen, dann unter Verwaltung → Sicherung die heruntergeladene Datei hochladen und wiederherstellen. Alternativ den ganzen Ordner `~/viucore/data` kopieren, während ViuCore gestoppt ist.

---

## 11. HTTPS im Heimnetz (empfohlen)

Ohne HTTPS gehen Passwörter und Zwei-Faktor-Codes im WLAN unverschlüsselt über die Leitung, und Browser erlauben Mikrofon und Kamera (z. B. Sprachsteuerung im Browser) nur über HTTPS. ViuCore bringt dafür eine **eigene Zertifizierungsstelle (CA)** mit – ohne Domain, ohne Internet.

1. Verwaltung → **HTTPS** → „HTTPS einschalten“, unter **Adressen** die IP-Adresse und den Rechnernamen eintragen (z. B. `192.168.178.131` und `raspberrypi.local`) → Speichern. Nach wenigen Sekunden läuft ViuCore zusätzlich unter `https://<rechner>:8443`.
2. **CA-Zertifikat installieren** – auf jedem PC und Handy, mit dem du ViuCore im Browser öffnest: `http://<rechner>:8080/tls` aufrufen (auch ohne Anmeldung), „CA-Zertifikat herunterladen“ und der Anleitung für Windows, macOS, iPhone, Android oder Firefox folgen. Den angezeigten Fingerabdruck vergleichen.
3. `https://<rechner>:8443` öffnen – erscheint das Schloss ohne Warnung, passt alles.
4. Zurück in Verwaltung → HTTPS: **„Browser auf HTTPS umleiten“** einschalten. Anmeldung, Verwaltung und Seiten wechseln dann automatisch auf HTTPS.

**Gut zu wissen**

- Die **Tablet-App** (ab Version 1.0.8) wechselt von selbst auf HTTPS: Sie holt das CA-Zertifikat bei ViuCore ab, vertraut nur diesem und fällt bei Störungen auf HTTP zurück. Auf dem Tablet muss nichts installiert werden; im App-Menü (3 s Ecke oben links) steht „HTTPS“ oder „HTTP“. Tablets, die ViuCore im Browser oder in Fully Kiosk zeigen, werden nicht umgeleitet.
- Das Serverzertifikat gilt 397 Tage und wird automatisch erneuert. Die CA gilt 10 Jahre und steckt in Sicherungen mit Zugangsdaten – nach einem Umzug müssen die Geräte nichts neu installieren.
- Ändert sich die IP-Adresse, die neue Adresse unter HTTPS eintragen – deshalb lohnt sich eine feste IP im Router.
- **Ältere Installationen (vor 0.77):** In `~/viucore/compose.yaml` unter `ports` die Zeile `- "8443:8443"` ergänzen und `docker compose up -d` ausführen. `bash install.sh --update` erledigt das automatisch.

---

## 12. Fernzugriff von unterwegs (optional)

> **Derzeit deaktiviert:** Der Fernzugriff ist vorübergehend abgeschaltet und erscheint nicht in der Verwaltung, bis er fertig getestet ist. Die folgende Beschreibung gilt, sobald er wieder freigegeben ist.

ViuCore bringt einen eigenen **WireGuard**-Zugang mit: verschlüsselt, ohne Cloud.

1. Verwaltung → **Fernzugriff** → einschalten.
2. Im Router **UDP 51820** auf den ViuCore-Rechner weiterleiten (FRITZ!Box: Internet → Freigaben → Portfreigaben).
3. Pro Handy/Laptop ein Gerät anlegen und den **QR-Code** mit der WireGuard-App scannen.
4. Mit aktivem VPN ist ViuCore unterwegs unter seiner normalen Adresse erreichbar. „Nur ViuCore“ ist die sicherste Einstellung.

Hinter Starlink oder anderem CGNAT (keine öffentliche IPv4) funktioniert die Portweiterleitung nicht. Dann einen Dienst wie Tailscale nutzen.

---

## 13. Node-RED und n8n (optional)

Beide laufen auf Wunsch als eigene Container neben ViuCore und können ViuCore steuern (Nachricht auf Tablets, Seite wechseln …). Einrichtung unter Verwaltung → Automationen.

```bash
cd ~/viucore
docker compose --profile nodered up -d     # Node-RED → http://<rechner>:1880
docker compose --profile n8n up -d         # n8n     → http://<rechner>:5678
```

- **Node-RED:** Ohne gesetztes `NODERED_PASSWORD_HASH` ist der Editor nur lesbar. Werte gehören in eine `.env` im Ordner `~/viucore` (Hash erzeugen: `docker run --rm nodered/node-red npx node-red admin hash-pw`). Für gespeicherte Zugangsdaten zusätzlich `NODE_RED_CREDENTIAL_SECRET` setzen.
- **n8n:** Beim ersten Aufruf sofort das Besitzer-Konto anlegen.

---

## 14. Ports, Ordner, Befehle

| Port | Dienst |
|---|---|
| 8080/TCP | ViuCore (Verwaltung, Dashboards, Tablets) |
| 8443/TCP | ViuCore über HTTPS, nur wenn eingeschaltet |
| 51820/UDP | Fernzugriff (WireGuard), nur wenn genutzt |
| 1880/TCP | Node-RED (optional) |
| 5678/TCP | n8n (optional) |

| Ordner | Inhalt |
|---|---|
| `~/viucore/compose.yaml` | Startkonfiguration (Port, Umgebungsvariablen) |
| `~/viucore/data/` | Datenbank, Fotos, Sicherungen, Update-Protokoll – **das ist alles, was gesichert werden muss** |
| `~/viucore/data-nodered/`, `data-n8n/` | Daten der optionalen Automationswerkzeuge |

```bash
cd ~/viucore
docker compose ps                    # läuft alles?
docker compose logs -f viucore       # Protokoll live ansehen (Strg+C beendet)
docker compose restart viucore       # neu starten
docker compose down                  # stoppen
docker compose up -d                 # starten
curl -s localhost:8080/api/health    # Lebenszeichen, z. B. {"ok":true,"app":"viucore","ha":"verbunden"}
```

Das Protokoll gibt es auch in der Verwaltung unter **Protokoll**, Hardware-Werte (CPU, RAM, Platte, Temperatur) unter **System**. Dort lassen sich unter **Weitere Systeme** auch weitere Rechner aus Home Assistant (z. B. HA-Host per „System Monitor“, Synology, FRITZ!Box, Glances) hinzufügen.

---

## 15. Fehlerbehebung

| Problem | Lösung |
|---|---|
| `Port 8080 ist schon belegt` | `bash install.sh --port 8090`, dann `http://<rechner>:8090` |
| Beim Laden `denied` / `unauthorized` | Das Programm-Image ist gerade nicht öffentlich – später erneut versuchen oder beim Hersteller melden |
| `permission denied … docker.sock` | nach der Docker-Installation einmal ab- und anmelden oder `sudo` voranstellen |
| Browser warnt bei https://…:8443 | CA-Zertifikat auf diesem Gerät installieren (`/tls`); aufgerufene Adresse muss unter Verwaltung → HTTPS eingetragen sein; Firefox braucht den eigenen Import |
| https://…:8443 antwortet nicht | Verwaltung → HTTPS zeigt „läuft“? Bei älteren Installationen fehlt `- "8443:8443"` in compose.yaml |
| Zwei-Faktor: Code wird nicht angenommen | Uhrzeit von Handy und Rechner prüfen (`timedatectl`); sonst Wiederherstellungscode nutzen oder ein Admin setzt 2FA unter Benutzer & Rollen zurück |
| „Konto anlegen“ geht nicht weiter | Häkchen bei den Lizenzbedingungen setzen; Passwort mindestens 8 Zeichen, beide Eingaben gleich |
| `ViuCore antwortet nicht` | `docker compose logs viucore` ansehen; oft zu wenig Speicher (SD-Karte voll: `df -h`) |
| Home Assistant wird nicht gefunden | Adresse selbst eingeben (`http://<IP>:8123`); im Browser prüfen, ob HA dort erreichbar ist |
| HA-Anmeldung kehrt mit Fehler zurück | ViuCore über die IP statt über einen Namen öffnen, den der Pi nicht auflösen kann; Uhrzeit des Pi prüfen (`timedatectl`) |
| Tablet findet ViuCore nicht | Tablet und Rechner im selben WLAN/Netz? Gast-WLAN trennt Geräte. Sonst im App-Menü (3 s Ecke oben links) die Adresse von Hand eingeben |
| Tablet zeigt „nicht gekoppelt“ | Verwaltung → Tablets → Code bestätigen; ggf. alte Einträge löschen und neu koppeln |
| Fire-Tablet geht trotzdem aus | Bildschirm-Timeout auf Maximum; in der App Nachtzeiten prüfen; Akku-Schonung kann das Tablet bewusst entladen lassen |
| Update hängt | Verwaltung → Updates zeigt den Stand; Protokoll in `~/viucore/data/update/log.txt` |

---

## 16. Deinstallieren

```bash
cd ~/viucore
docker compose --profile nodered --profile n8n down   # alles stoppen und Container entfernen
cd ~ && rm -rf ~/viucore                              # Achtung: löscht auch alle Daten und Sicherungen
docker image prune -a                                 # nicht mehr benutzte Images entfernen (optional)
```

Vorher eine Sicherung herunterladen, falls du die Seiten später wieder brauchst. In Home Assistant unter Profil → Sicherheit den Zugang „ViuCore“ widerrufen.
