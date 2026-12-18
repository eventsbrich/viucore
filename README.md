# ViuCore

**Lebendige Dashboards für Home Assistant** – selbst gehostet, mit Einrichtungsassistent, Widget-Baukasten und Seiten für Wandtablet und Handy.

Statt eines Kachelrasters zeigt ViuCore einen Himmel, der mit Uhrzeit und Wetter lebt, leuchtende Lichter und nur das, was gerade wichtig ist.

> Status: in Entwicklung (0.x) – läuft im Alltag auf einem Raspberry Pi 5 mit Fire-HD-10-Wandtablets.

## Installation

Ausführliche Schritt-für-Schritt-Anleitung (Pi vorbereiten, Tablet, Updates, Fernzugriff, Fehlerbehebung): **[docs/INSTALLATION.md](docs/INSTALLATION.md)**

Sicherheitslücke gefunden? Bitte nach **[SECURITY.md](SECURITY.md)** melden (events@brich.me).

Sicherheit (ISO/IEC 27001, NIS-2, Maßnahmenplan): **[docs/SICHERHEIT.md](docs/SICHERHEIT.md)** – in der Verwaltung unter **Sicherheit** mit Live-Prüfungen und Prüfdatum je Control.

Voraussetzung: Raspberry Pi 4/5 mit 64-bit-System oder ein Linux-Rechner/NAS (arm64 oder amd64), Home Assistant im selben Netz.

**1. Programm installieren** – das Skript prüft das System, installiert bei Bedarf Docker, legt `~/viucore` an und startet ViuCore samt Update-Helfer:

```bash
curl -fsSL https://github.com/eventsbrich/viucore/releases/latest/download/install.sh -o install.sh
bash install.sh                 # Optionen: --yes  --dir /opt/viucore  --port 8090
```

**2. Einrichten im Browser** – `http://<rechner>:8080` öffnen, der Assistent führt in sechs Schritten durch:

1. **Konto** – Admin-Zugang und Begrüßung
2. **Home Assistant** – Adresse (wird meist gefunden), dann normale HA-Anmeldung (OAuth, kein Token kopieren)
3. **Seiten** – Startseite aus den gefundenen Geräten, auf Wunsch je Raum eine Seite
4. **Aussehen** – hell/dunkel/automatisch und Akzentfarbe für die Dashboards
5. **Tablet** – App „ViuCore Display“ von `http://<rechner>:8080/app` laden, 4-stelligen Code unter Verwaltung → Tablets eingeben
6. **Fertig** – weiter in die Verwaltung

**3. Updates** – Verwaltung → Updates (ein Klick, mit automatischem Zurückwechseln, falls die neue Version nicht startet) oder `bash install.sh --update`.

Daten liegen in `~/viucore/data` (SQLite, Fotos). Sicherung: Verwaltung → Sicherung (auch Synology, OneDrive, Google Drive).

### Ohne Assistent (Token aus der Umgebung)

In `compose.yaml` `VIUCORE_HA_URL` und `VIUCORE_HA_TOKEN` setzen. Der Token wird nur aus der Umgebung gelesen und nie gespeichert.

### Aus dem Quellcode bauen

```bash
git clone https://github.com/eventsbrich/viucore.git && cd viucore
docker compose -f compose.yaml -f compose.build.yaml up -d --build viucore
```

### Neue Version freigeben

Version in `apps/web/package.json` erhöhen, `node apps/web/scripts/make-install.mjs` ausführen, committen, dann auf GitHub ein Release `vX.Y.Z` veröffentlichen und `install.sh` anhängen. Der Workflow „Release“ baut das Image für arm64 und amd64 inkl. neuester Tablet-App und legt es als `ghcr.io/eventsbrich/viucore:X.Y.Z` und `:latest` ab.

## Entwicklung

```bash
cd apps/web
npm install
npm run dev        # http://localhost:5173
npm run check      # Typprüfung
```

Aufbau:

| Pfad | Inhalt |
|---|---|
| `apps/web/src/lib/server/` | SQLite-Speicher, Anmeldung, Home-Assistant-Client (WebSocket, OAuth) |
| `apps/web/src/lib/widgets/` | Widget-Baukasten: Komponenten + `registry.ts` (Einstellungen je Widget) |
| `apps/web/src/routes/setup` | Einrichtungsassistent |
| `apps/web/src/routes/p/[slug]` | Seitenansicht (feste Bühne, aufs Display eingepasst) |
| `apps/web/src/routes/api/` | Live-Stream (SSE), Dienstaufrufe, Wettervorhersage |

Technik: SvelteKit, Svelte 5, Tailwind 4, `node:sqlite` (keine nativen Abhängigkeiten), Home Assistant über WebSocket mit Live-Updates per Server-Sent Events.

## Lizenz

ViuCore ist freie Software und kostenlos: **GNU Affero General Public License v3.0 oder später** (AGPL-3.0-or-later), siehe [LICENSE](LICENSE) und die deutsche Kurzfassung [LIZENZ.md](LIZENZ.md). Wer eine veränderte Fassung weitergibt oder über das Netzwerk anbietet, muss deren Quelltext ebenfalls offenlegen. Spenden sind freiwillig und gern gesehen.

Copyright © 2026 Dennis Brich

## Automationen: Node-RED und n8n (optional)

ViuCore lässt sich von Flows steuern (Nachricht auf Tablets, Seite wechseln, neu laden, Bildschirm) und startet Flows per Knopf (Widget „Flow starten“). Einrichtung unter **Verwaltung → Automationen** (API-Token, Webhooks, Beispiel-Flows zum Importieren).

Beide Werkzeuge laufen auf Wunsch als eigene Container neben ViuCore:

```sh
docker compose --profile nodered up -d   # Node-RED → Port 1880
docker compose --profile n8n up -d       # n8n      → Port 5678
```

- **Node-RED** (Apache-2.0): Ohne Passwort ist der Editor nur lesbar. Passwort-Hash erzeugen mit
  `docker run --rm -it nodered/node-red:4.1.18-22 npx node-red admin hash-pw` und in `.env` eintragen:
  `NODERED_PASSWORD_HASH='$2b$08$…'` (einfache Anführungszeichen), danach den Befehl oben erneut ausführen.
- **n8n** (Community Edition, Sustainable Use License – kostenlos für eigene, interne und private Zwecke): ist nicht Teil von ViuCore; das offizielle Image wird erst beim Start geladen. Beim ersten Aufruf sofort das Besitzer-Konto anlegen. In `.env` sinnvoll: `N8N_HOST=<ip>` und `N8N_WEBHOOK_URL=http://<ip>:5678/`.
