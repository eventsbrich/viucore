// Erzeugt install.sh im Projektordner: Installationsskript für Raspberry Pi / Linux mit eingebetteter compose.yaml.
// Zweisprachig (Deutsch/Englisch): --lang de|en, sonst nach der Systemsprache (LANG).
// Aufruf (aus apps/web): node scripts/make-install.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const compose = readFileSync(join(root, 'compose.yaml'));
const version = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8')).version;

const sh = `#!/usr/bin/env bash
# ViuCore – Installation (Raspberry Pi / Linux: Debian, Ubuntu, Raspberry Pi OS; arm64 oder amd64)
#
#   bash install.sh               interaktiv / interactive
#   bash install.sh --yes         ohne Rückfragen / no questions (installs Docker if needed)
#   bash install.sh --dir /opt/viucore --port 8090
#   bash install.sh --update      neueste Version / update to the latest version
#   bash install.sh --lang en     Sprache / language: de | en (Standard: Systemsprache / default: system language)
#
# Erzeugt von apps/web/scripts/make-install.mjs (ViuCore ${version}) – nicht von Hand ändern.
set -euo pipefail

DIR="\${HOME}/viucore"; PORT=8080; YES=0; UPDATE=0; SPRACHE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --yes|-y) YES=1; shift ;;
    --update) UPDATE=1; shift ;;
    --lang) SPRACHE="$2"; shift 2 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unbekannte Option / unknown option: $1"; exit 1 ;;
  esac
done
# Sprache: --lang, sonst Systemsprache (de… → Deutsch, alles andere → Englisch)
case "\${SPRACHE:-\${LC_ALL:-\${LC_MESSAGES:-\${LANG:-}}}}" in de*|DE*) SPRACHE=de ;; *) SPRACHE=en ;; esac
t() { if [ "$SPRACHE" = de ]; then printf '%s' "$1"; else printf '%s' "$2"; fi; }

B=$(tput bold 2>/dev/null || true); N=$(tput sgr0 2>/dev/null || true)
say() { echo "\${B}▸ $*\${N}"; }
ask() { [ "$YES" = 1 ] && return 0; read -r -p "$1 $(t '[J/n]' '[Y/n]') " a; [ -z "$a" ] || [ "$a" = j ] || [ "$a" = J ] || [ "$a" = y ] || [ "$a" = Y ]; }
die() { echo "✗ $*" >&2; exit 1; }
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

# ViuCore-Schriftzug im Verlauf Minze → Violett (ohne Farben, wenn das Terminal keine kann)
farbe() { [ "$(tput colors 2>/dev/null || echo 0)" -ge 256 ] && tput setaf "$1" 2>/dev/null || true; }
banner() {
  echo
  farbe 122; echo "   ██╗   ██╗██╗██╗   ██╗ ██████╗ ██████╗ ██████╗ ███████╗"
  farbe 121; echo "   ██║   ██║██║██║   ██║██╔════╝██╔═══██╗██╔══██╗██╔════╝"
  farbe 115; echo "   ██║   ██║██║██║   ██║██║     ██║   ██║██████╔╝█████╗  "
  farbe 111; echo "   ╚██╗ ██╔╝██║██║   ██║██║     ██║   ██║██╔══██╗██╔══╝  "
  farbe 105; echo "    ╚████╔╝ ██║╚██████╔╝╚██████╗╚██████╔╝██║  ██║███████╗"
  farbe 141; echo "     ╚═══╝  ╚═╝ ╚═════╝  ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚══════╝"
  echo "\${N}"
  echo "   \${B}$(t 'Wand-Display für Home Assistant' 'Wall display for Home Assistant')\${N}  ·  Beta  ·  $(t 'Installation' 'Installation')"
  echo
}
banner

# ---------- Voraussetzungen ----------
[ "$(uname -s)" = Linux ] || die "$(t 'Dieses Skript ist für Linux (z. B. Raspberry Pi OS).' 'This script is for Linux (e.g. Raspberry Pi OS).')"
case "$(uname -m)" in aarch64|arm64|x86_64|amd64) ;; *) die "$(t "Nicht unterstützte Plattform $(uname -m) – nötig ist arm64 (Raspberry Pi 4/5 mit 64-bit-System) oder amd64." "Unsupported platform $(uname -m) – arm64 (Raspberry Pi 4/5 with a 64-bit system) or amd64 is required.")" ;; esac
command -v curl >/dev/null || { say "$(t 'Installiere curl …' 'Installing curl …')"; $SUDO apt-get update -qq && $SUDO apt-get install -y -qq curl; }

if ! command -v docker >/dev/null; then
  ask "$(t 'Docker ist nicht installiert. Jetzt installieren (offizielles Skript von get.docker.com)?' 'Docker is not installed. Install it now (official script from get.docker.com)?')" || die "$(t 'Ohne Docker geht es nicht.' 'Docker is required.')"
  say "$(t 'Installiere Docker …' 'Installing Docker …')"
  curl -fsSL https://get.docker.com | $SUDO sh
  [ -n "$SUDO" ] && $SUDO usermod -aG docker "$USER" || true
fi
DOCKER="docker"; docker info >/dev/null 2>&1 || DOCKER="$SUDO docker"
$DOCKER compose version >/dev/null 2>&1 || die "$(t 'Docker Compose fehlt – bitte Docker aktualisieren (Paket docker-compose-plugin).' 'Docker Compose is missing – please update Docker (package docker-compose-plugin).')"

# ---------- Ordner und Port ----------
if [ "$UPDATE" = 1 ]; then
  [ -f "$DIR/compose.yaml" ] || die "$(t "Keine Installation in $DIR gefunden (Option --dir?)." "No installation found in $DIR (option --dir?).")"
else
  if [ -f "$DIR/compose.yaml" ]; then
    ask "$(t "In $DIR ist ViuCore schon installiert. Nur auf die neueste Version bringen?" "ViuCore is already installed in $DIR. Just update to the latest version?")" && UPDATE=1 || die "$(t 'Abgebrochen.' 'Cancelled.')"
  fi
fi
if [ "$UPDATE" = 0 ]; then
  if command -v ss >/dev/null && ss -ltn "( sport = :$PORT )" | grep -q LISTEN; then
    die "$(t "Port $PORT ist schon belegt – mit --port einen anderen wählen, z. B. --port 8090." "Port $PORT is already in use – choose another one with --port, e.g. --port 8090.")"
  fi
  say "$(t "Lege $DIR an …" "Creating $DIR …")"
  mkdir -p "$DIR/data"
  echo '${compose.toString('base64')}' | base64 -d > "$DIR/compose.yaml"
  [ "$PORT" = 8080 ] || sed -i "s/\\"8080:8080\\"/\\"$PORT:8080\\"/" "$DIR/compose.yaml"
fi
cd "$DIR"
# Ältere Installationen: HTTPS-Port (seit 0.77) in compose.yaml nachtragen
if ! grep -q ':8443"' compose.yaml; then
  sed -i 's/^\\( *\\)- "\\([0-9]*\\):8080"$/&\\n\\1- "8443:8443"/' compose.yaml && say "$(t 'HTTPS-Port 8443 in compose.yaml ergänzt' 'Added HTTPS port 8443 to compose.yaml')"
fi

# ---------- Starten ----------
say "$(t 'Lade ViuCore herunter (kann ein paar Minuten dauern) …' 'Downloading ViuCore (this can take a few minutes) …')"
if ! $DOCKER compose pull viucore updater; then
  echo
  t 'Das Programm konnte nicht geladen werden. Bitte die Internetverbindung prüfen und das Skript erneut starten.' 'The program could not be downloaded. Please check the internet connection and run the script again.'; echo
  exit 1
fi
$DOCKER compose up -d viucore updater

say "$(t 'Warte, bis ViuCore bereit ist …' 'Waiting for ViuCore to be ready …')"
for i in $(seq 1 60); do
  curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1 || die "$(t "ViuCore antwortet nicht – Protokoll ansehen: cd $DIR && $DOCKER compose logs viucore" "ViuCore does not respond – see the log: cd $DIR && $DOCKER compose logs viucore")"

# IP-Adresse für den Hinweis: die Adresse, über die der Rechner ins Netz geht (nicht die von Docker, 172.17.x).
# \`hostname -I\` gibt es nicht überall (z. B. Alpine) – nichts davon darf zum Abbruch führen.
IP=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)
[ -n "$IP" ] || IP=$(hostname -I 2>/dev/null | tr ' ' '\\n' | grep -Ev '^(172\\.(1[7-9]|2[0-9]|3[01])\\.|127\\.|$)' | head -1 || true)
# Läuft das Skript selbst in einem Container, kennt es Adresse und Port des Rechners nicht
IM_CONTAINER=0; [ -f /.dockerenv ] || [ -f /run/.containerenv ] && IM_CONTAINER=1 && IP=""
echo
farbe 121; echo "  ✓ $(t 'ViuCore läuft.' 'ViuCore is running.')\${N}"
echo
if [ "$UPDATE" = 1 ]; then
  echo "  $(t 'Aktualisiert. Weiter wie gewohnt unter' 'Updated. Continue as usual at')  http://\${IP:-<$(t 'rechner' 'computer')>}:$PORT"
else
  echo "  $(t 'Jetzt im Browser öffnen:  ' 'Now open in your browser:') \${B}http://\${IP:-<$(t 'IP-des-Rechners' 'IP-of-this-computer')>}:$PORT\${N}"
  [ "$IM_CONTAINER" = 1 ] && echo "  $(t '(Installiert in einem Container – Adresse und weitergeleiteten Port des Gastgebers verwenden.)' '(Installed inside a container – use the address and forwarded port of the host.)')"
  echo "  $(t 'Der Einrichtungs-Assistent führt dich durch Konto, Home Assistant, Räume und Tablets.' 'The setup assistant guides you through account, Home Assistant, rooms and tablets.')"
  # Einrichtungscode (legt ViuCore beim ersten Start an) – groß anzeigen, wird beim ersten Konto abgefragt
  i=0; while [ ! -s "$DIR/data/einrichtungscode.txt" ] && [ $i -lt 20 ]; do sleep 1; i=$((i+1)); done
  CODE=$(tr -d ' \\r\\n' < "$DIR/data/einrichtungscode.txt" 2>/dev/null || true)
  echo
  if [ -n "$CODE" ]; then
    LABEL=$(t 'Einrichtungscode:' 'Setup code:      ')
    farbe 141; echo "  ╭────────────────────────────────────────╮"
    echo "  │  \${N}$LABEL  \${B}$(echo "$CODE" | cut -c1-4)-$(echo "$CODE" | cut -c5-8)\${N}$(farbe 141)          │"
    echo "  ╰────────────────────────────────────────╯\${N}"
    echo "  $(t 'Den Code fragt der Assistent beim Anlegen des ersten Kontos ab.' 'The assistant asks for this code when you create the first account.')"
  else
    echo "  $(t 'Einrichtungscode steht gleich im Protokoll:' 'The setup code will appear in the log:')  $DOCKER logs viucore 2>&1 | grep -i code"
  fi
fi
echo
echo "  $(t 'Daten liegen in:          ' 'Data is stored in:        ') $DIR/data"
echo "  $(t 'Updates später:           ' 'Updates later:            ') $(t 'Verwaltung → Updates' 'Administration → Updates') ($(t 'oder' 'or'): bash install.sh --update)"
echo
`;
writeFileSync(join(root, 'install.sh'), sh.replace(/\r\n/g, '\n'));
console.log('install.sh geschrieben (' + Math.round(sh.length / 1024) + ' KB, compose.yaml eingebettet)');
