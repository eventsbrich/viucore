#!/usr/bin/env bash
# ViuCore – Installation (Raspberry Pi / Linux: Debian, Ubuntu, Raspberry Pi OS; arm64 oder amd64)
#
#   bash install.sh               interaktiv / interactive
#   bash install.sh --yes         ohne Rückfragen / no questions (installs Docker if needed)
#   bash install.sh --dir /opt/viucore --port 8090
#   bash install.sh --update      neueste Version / update to the latest version
#   bash install.sh --lang en     Sprache / language: de | en (Standard: Systemsprache / default: system language)
#
# Erzeugt von apps/web/scripts/make-install.mjs (ViuCore 0.123.1) – nicht von Hand ändern.
set -euo pipefail

DIR="${HOME}/viucore"; PORT=8080; YES=0; UPDATE=0; SPRACHE=""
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
case "${SPRACHE:-${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}}" in de*|DE*) SPRACHE=de ;; *) SPRACHE=en ;; esac
t() { if [ "$SPRACHE" = de ]; then printf '%s' "$1"; else printf '%s' "$2"; fi; }

B=$(tput bold 2>/dev/null || true); N=$(tput sgr0 2>/dev/null || true)
say() { echo "${B}▸ $*${N}"; }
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
  echo "${N}"
  echo "   ${B}$(t 'Wand-Display für Home Assistant' 'Wall display for Home Assistant')${N}  ·  Beta  ·  $(t 'Installation' 'Installation')"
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
  echo 'IyBWaXVDb3JlIHN0YXJ0ZW46ICBkb2NrZXIgY29tcG9zZSB1cCAtZCAgIOKGkiAgaHR0cDovLzxyZWNobmVyPjo4MDgwCiMgVXBkYXRlczogVmVyd2FsdHVuZyDihpIgVXBkYXRlcyAoZGVyIEhlbGZlciB1bnRlbiBzcGllbHQgc2llIHBlciBLbGljayBlaW4pIG9kZXIgdm9uIEhhbmQ6CiMgICBkb2NrZXIgY29tcG9zZSBwdWxsICYmIGRvY2tlciBjb21wb3NlIHVwIC1kCnNlcnZpY2VzOgogIHZpdWNvcmU6CiAgICBpbWFnZTogZ2hjci5pby9ldmVudHNicmljaC92aXVjb3JlOmxhdGVzdAogICAgY29udGFpbmVyX25hbWU6IHZpdWNvcmUKICAgIHJlc3RhcnQ6IHVubGVzcy1zdG9wcGVkCiAgICBwb3J0czoKICAgICAgLSAiODA4MDo4MDgwIgogICAgICAjIEhUVFBTIGltIEhlaW1uZXR6IChWZXJ3YWx0dW5nIOKGkiBIVFRQUykg4oCTIGzDpHVmdCBlcnN0LCB3ZW5uIGRvcnQgZWluZ2VzY2hhbHRldAogICAgICAtICI4NDQzOjg0NDMiCiAgICAgICMgRmVybnp1Z3JpZmYgw7xiZXIgV2lyZUd1YXJkIChWZXJ3YWx0dW5nIOKGkiBGZXJuenVncmlmZik7IGltIFJvdXRlciBVRFAgNTE4MjAgYXVmIGRpZXNlbiBSZWNobmVyIHdlaXRlcmxlaXRlbgogICAgICAtICI1MTgyMDo1MTgyMC91ZHAiCiAgICAjIEjDpHJ0dW5nIChNNCk6IFZpdUNvcmUgc2VsYnN0IGzDpHVmdCBhbHMgQmVudXR6ZXIg4oCebm9kZeKAnCBvaG5lIFNvbmRlcnJlY2h0ZTsgZGllIFJlY2h0ZSB1bnRlbiBicmF1Y2h0IG51ciBkZXIKICAgICMgU3RhcnQgKERhdGVub3JkbmVyIMO8YmVyZ2ViZW4sIEJlbnV0emVyIHdlY2hzZWxuKSB1bmQgZGVyIFdpcmVHdWFyZC1IZWxmZXIgKE5FVF9BRE1JTiwgTkVUX1JBVykuCiAgICAjIFNjaHJlaWJnZXNjaMO8dHp0ZXMgRGF0ZWlzeXN0ZW0g4oCTIGdlc2NocmllYmVuIHdpcmQgbnVyIGluIC9kYXRhIHVuZCAvdG1wLgogICAgc2VjdXJpdHlfb3B0OgogICAgICAtIG5vLW5ldy1wcml2aWxlZ2VzOnRydWUKICAgIGNhcF9kcm9wOgogICAgICAtIEFMTAogICAgY2FwX2FkZDoKICAgICAgLSBDSE9XTgogICAgICAtIERBQ19PVkVSUklERQogICAgICAtIEZPV05FUgogICAgICAtIFNFVFVJRAogICAgICAtIFNFVEdJRAogICAgICAtIE5FVF9BRE1JTgogICAgICAtIE5FVF9SQVcKICAgIHJlYWRfb25seTogdHJ1ZQogICAgdG1wZnM6CiAgICAgIC0gL3RtcAogICAgc3lzY3RsczoKICAgICAgLSBuZXQuaXB2NC5pcF9mb3J3YXJkPTEKICAgIHZvbHVtZXM6CiAgICAgIC0gLi9kYXRhOi9kYXRhCiAgICAgICMgSGFyZHdhcmUtw5xiZXJ3YWNodW5nIChWZXJ3YWx0dW5nIOKGkiBTeXN0ZW0pOiBOZXR6d2VyayBkZXMgZ2FuemVuIEdlcsOkdHMgc3RhdHQgbnVyIGRlcyBDb250YWluZXJzCiAgICAgIC0gL3Byb2M6L2hvc3QvcHJvYzpybwogICAgZW52aXJvbm1lbnQ6CiAgICAgIFRaOiBFdXJvcGUvQmVybGluCiAgICAgICMgT3B0aW9uYWwgc3RhdHQgTG9naW4gaW0gQXNzaXN0ZW50ZW4gKFRva2VuIHdpcmQgbmllIGdlc3BlaWNoZXJ0KToKICAgICAgIyBWSVVDT1JFX0hBX1VSTDogaHR0cDovL2hvbWVhc3Npc3RhbnQubG9jYWw6ODEyMwogICAgICAjIFZJVUNPUkVfSEFfVE9LRU46IDxMb25nLUxpdmVkLVRva2VuPgoKICAjIFVwZGF0ZS1IZWxmZXI6IGhhdCBadWdyaWZmIGF1ZiBEb2NrZXIsIGlzdCBhYmVyIHZvbiBhdcOfZW4gbmljaHQgZXJyZWljaGJhci4KICAjIFZpdUNvcmUgbGVndCBudXIgZWluZW4gQXVmdHJhZyAoVmVyc2lvbnNudW1tZXIpIGluIGRhdGEvdXBkYXRlIGFiOyBkZXIgSGVsZmVyIGzDpGR0IGRhcyBJbWFnZSwKICAjIHN0YXJ0ZXQgVml1Q29yZSBuZXUgdW5kIGtlaHJ0IHp1ciBhbHRlbiBWZXJzaW9uIHp1csO8Y2ssIGZhbGxzIGRpZSBuZXVlIG5pY2h0IHNhdWJlciBzdGFydGV0LgogIHVwZGF0ZXI6CiAgICBpbWFnZTogZG9ja2VyOjI5LWNsaQogICAgY29udGFpbmVyX25hbWU6IHZpdWNvcmUtdXBkYXRlcgogICAgcmVzdGFydDogdW5sZXNzLXN0b3BwZWQKICAgIGVudHJ5cG9pbnQ6IFsic2giLCAiL3VwZGF0ZXIuc2giXQogICAgY29uZmlnczoKICAgICAgLSBzb3VyY2U6IHVwZGF0ZXIKICAgICAgICB0YXJnZXQ6IC91cGRhdGVyLnNoCiAgICAjIEjDpHJ0dW5nIChNNSk6IGtlaW5lIFJlY2h0ZS1FcndlaXRlcnVuZywgbnVyIFNjaHJlaWJyZWNodGUgZsO8ciBkZW4gZ2VtZWluc2FtZW4gT3JkbmVyIGRhdGEvdXBkYXRlCiAgICBzZWN1cml0eV9vcHQ6CiAgICAgIC0gbm8tbmV3LXByaXZpbGVnZXM6dHJ1ZQogICAgY2FwX2Ryb3A6CiAgICAgIC0gQUxMCiAgICBjYXBfYWRkOgogICAgICAtIERBQ19PVkVSUklERQogICAgICAtIEZPV05FUgogICAgdm9sdW1lczoKICAgICAgLSAvdmFyL3J1bi9kb2NrZXIuc29jazovdmFyL3J1bi9kb2NrZXIuc29jawogICAgICAtIC4vZGF0YS91cGRhdGU6L3VwZGF0ZQogICAgICAtIC46L2NvbXBvc2U6cm8KICAgIGVudmlyb25tZW50OgogICAgICBUWjogRXVyb3BlL0JlcmxpbgogICAgICBWSVVDT1JFX0NPTlRBSU5FUjogdml1Y29yZQogICAgICAjIEVybGF1YnRlIFVwZGF0ZS1RdWVsbGVuIGF1w59lciBkZW0gb2ZmaXppZWxsZW4gSW1hZ2UgdW5kIGRlbSBnZXJhZGUgbGF1ZmVuZGVuIChMZWVyemVpY2hlbi1nZXRyZW5udCksCiAgICAgICMgei4gQi4gZWluIGVpZ2VuZXIgU3BpZWdlbDogcmVnaXN0cnkuZXhhbXBsZS5kZS92aXVjb3JlLiBBbGxlcyBhbmRlcmUgbGVobnQgZGVyIEhlbGZlciBhYi4KICAgICAgVklVQ09SRV9VUERBVEVfUVVFTExFTjogIiIKCiAgIyAtLS0tLS0tLS0tIE9wdGlvbmFsOiBBdXRvbWF0aW9uZW4gKFZlcndhbHR1bmcg4oaSIEF1dG9tYXRpb25lbikgLS0tLS0tLS0tLQogICMgTm9kZS1SRUQgKEFwYWNoZS0yLjApOiAgIGRvY2tlciBjb21wb3NlIC0tcHJvZmlsZSBub2RlcmVkIHVwIC1kICAg4oaSIGh0dHA6Ly88cmVjaG5lcj46MTg4MAogICMgICBPaG5lIE5PREVSRURfUEFTU1dPUkRfSEFTSCBpc3QgZGVyIEVkaXRvciBudXIgbGVzYmFyIChzaWVoZSBkb2NrZXIvbm9kZXJlZC9zZXR0aW5ncy5qcykuCiAgbm9kZXJlZDoKICAgIGltYWdlOiBub2RlcmVkL25vZGUtcmVkOiR7Tk9ERVJFRF9WRVJTSU9OOi00LjEuMTgtMjJ9CiAgICBjb250YWluZXJfbmFtZTogdml1Y29yZS1ub2RlcmVkCiAgICBwcm9maWxlczogW25vZGVyZWRdCiAgICByZXN0YXJ0OiB1bmxlc3Mtc3RvcHBlZAogICAgcG9ydHM6CiAgICAgIC0gIjE4ODA6MTg4MCIKICAgIHZvbHVtZXM6CiAgICAgIC0gLi9kYXRhLW5vZGVyZWQ6L2RhdGEKICAgICAgLSAuL2RvY2tlci9ub2RlcmVkL3NldHRpbmdzLmpzOi9kYXRhL3NldHRpbmdzLmpzOnJvCiAgICBlbnZpcm9ubWVudDoKICAgICAgVFo6IEV1cm9wZS9CZXJsaW4KICAgICAgTk9ERVJFRF9VU0VSOiAke05PREVSRURfVVNFUjotYWRtaW59CiAgICAgIE5PREVSRURfUEFTU1dPUkRfSEFTSDogJHtOT0RFUkVEX1BBU1NXT1JEX0hBU0g6LX0KICAgICAgTk9ERV9SRURfQ1JFREVOVElBTF9TRUNSRVQ6ICR7Tk9ERV9SRURfQ1JFREVOVElBTF9TRUNSRVQ6LX0KCiAgIyBuOG4gQ29tbXVuaXR5IEVkaXRpb24gKFN1c3RhaW5hYmxlIFVzZSBMaWNlbnNlIOKAkyBrb3N0ZW5sb3MgZsO8ciBlaWdlbmUvaW50ZXJuZSBOdXR6dW5nOyBuaWNodCBUZWlsIHZvbiBWaXVDb3JlLAogICMgZGFzIG9mZml6aWVsbGUgSW1hZ2Ugd2lyZCBlcnN0IGJlaW0gU3RhcnQgZ2VsYWRlbik6ICAgZG9ja2VyIGNvbXBvc2UgLS1wcm9maWxlIG44biB1cCAtZCAgIOKGkiBodHRwOi8vPHJlY2huZXI+OjU2NzgKICAjICAgQmVpbSBlcnN0ZW4gQXVmcnVmIHNvZm9ydCBkYXMgQmVzaXR6ZXItS29udG8gYW5sZWdlbi4KICBuOG46CiAgICBpbWFnZTogbjhuaW8vbjhuOiR7TjhOX1ZFUlNJT046LXN0YWJsZX0KICAgIGNvbnRhaW5lcl9uYW1lOiB2aXVjb3JlLW44bgogICAgcHJvZmlsZXM6IFtuOG5dCiAgICByZXN0YXJ0OiB1bmxlc3Mtc3RvcHBlZAogICAgcG9ydHM6CiAgICAgIC0gIjU2Nzg6NTY3OCIKICAgIHZvbHVtZXM6CiAgICAgIC0gLi9kYXRhLW44bjovaG9tZS9ub2RlLy5uOG4KICAgIGVudmlyb25tZW50OgogICAgICBUWjogRXVyb3BlL0JlcmxpbgogICAgICBHRU5FUklDX1RJTUVaT05FOiBFdXJvcGUvQmVybGluCiAgICAgIE44Tl9IT1NUOiAke044Tl9IT1NUOi1sb2NhbGhvc3R9CiAgICAgIE44Tl9QT1JUOiA1Njc4CiAgICAgIE44Tl9QUk9UT0NPTDogaHR0cAogICAgICBXRUJIT09LX1VSTDogJHtOOE5fV0VCSE9PS19VUkw6LX0KICAgICAgIyBadWdyaWZmIGltIEhlaW1uZXR6IMO8YmVyIGh0dHAgKG9obmUgVExTKQogICAgICBOOE5fU0VDVVJFX0NPT0tJRTogImZhbHNlIgogICAgICBOOE5fRElBR05PU1RJQ1NfRU5BQkxFRDogImZhbHNlIgogICAgICBOOE5fVkVSU0lPTl9OT1RJRklDQVRJT05TX0VOQUJMRUQ6ICJ0cnVlIgogICAgICBOOE5fUlVOTkVSU19FTkFCTEVEOiAidHJ1ZSIKICAgICAgTjhOX0VORk9SQ0VfU0VUVElOR1NfRklMRV9QRVJNSVNTSU9OUzogInRydWUiCgpjb25maWdzOgogIHVwZGF0ZXI6CiAgICBjb250ZW50OiB8CiAgICAgIEQ9L3VwZGF0ZTsgQz0kJHtWSVVDT1JFX0NPTlRBSU5FUjotdml1Y29yZX07IFY9IiIKICAgICAgbWtkaXIgLXAgJCRECiAgICAgIGxvZygpIHsgZWNobyAiJCQoZGF0ZSAnKyVGICVUJykgJCQqIiA+PiAkJEQvbG9nLnR4dDsgZWNobyAiJCQqIjsgfQogICAgICBzdCgpIHsgcHJpbnRmICd7InN0YXRlIjoiJXMiLCJ0ZXh0IjoiJXMiLCJ2ZXJzaW9uIjoiJXMiLCJhdCI6JXN9XG4nICIkJDEiICIkJDIiICIkJFYiICIkJChkYXRlICslcykiID4gJCREL3N0YXR1cy50bXAgJiYgbXYgJCREL3N0YXR1cy50bXAgJCREL3N0YXR1cy5qc29uOyBsb2cgIiQkMTogJCQyIjsgfQogICAgICBsYmwoKSB7IGRvY2tlciBpbnNwZWN0IC1mICJ7e2luZGV4IC5Db25maWcuTGFiZWxzIFwiJCQxXCJ9fSIgJCRDOyB9CiAgICAgIGhlYWx0aCgpIHsgZG9ja2VyIGluc3BlY3QgLWYgJ3t7aWYgLlN0YXRlLkhlYWx0aH19e3suU3RhdGUuSGVhbHRoLlN0YXR1c319e3tlbHNlfX17ey5TdGF0ZS5TdGF0dXN9fXt7ZW5kfX0nICQkQyAyPi9kZXYvbnVsbDsgfQogICAgICBjb21wb3NlKCkgeyBkb2NrZXIgY29tcG9zZSAtcCAiJCRQIiAtLXByb2plY3QtZGlyZWN0b3J5ICIkJFdEIiAkJEZJTEVTICIkJEAiID4+ICQkRC9sb2cudHh0IDI+JjE7IH0KICAgICAgcm9sbGJhY2soKSB7CiAgICAgICAgc3QgbMOkdWZ0ICIkJDEg4oCTIGtlaHJlIHp1ciB2b3JoZXJpZ2VuIFZlcnNpb24genVyw7xjayDigKYiCiAgICAgICAgZG9ja2VyIHRhZyB2aXVjb3JlLXZvcmhlcjpsYXRlc3QgIiQkSU1HIgogICAgICAgIGlmIGNvbXBvc2UgdXAgLWQgLS1uby1kZXBzIC0tcHVsbCBuZXZlciAiJCRTVkMiOyB0aGVuIHN0IHp1csO8Y2sgIiQkMSDigJMgZGllIHZvcmhlcmlnZSBWZXJzaW9uIGzDpHVmdCB3aWVkZXIuIjsgZWxzZSBzdCBmZWhsZXIgIiQkMSDigJMgWnVyw7xja3dlY2hzZWxuIGZlaGxnZXNjaGxhZ2VuLCBiaXR0ZSB2b24gSGFuZCBwcsO8ZmVuLiI7IGZpCiAgICAgIH0KICAgICAgdXBkYXRlKCkgewogICAgICAgIElNRz0kJChkb2NrZXIgaW5zcGVjdCAtZiAne3suQ29uZmlnLkltYWdlfX0nICQkQykgfHwgeyBzdCBmZWhsZXIgIkNvbnRhaW5lciAkJEMgbmljaHQgZ2VmdW5kZW4iOyByZXR1cm47IH0KICAgICAgICBPTEQ9JCQoZG9ja2VyIGluc3BlY3QgLWYgJ3t7LkltYWdlfX0nICQkQyk7IFJFUE89JCR7U1JDOi0kJHtJTUclOip9fQogICAgICAgICMgTnVyIGJla2FubnRlIFF1ZWxsZW46IG9mZml6aWVsbGVzIEltYWdlLCBkYXMgbGF1ZmVuZGUgSW1hZ2Ugb2RlciBhdXNkcsO8Y2tsaWNoIGVybGF1YnRlIChWSVVDT1JFX1VQREFURV9RVUVMTEVOKQogICAgICAgIGNhc2UgIiBnaGNyLmlvL2V2ZW50c2JyaWNoL3ZpdWNvcmUgJCR7SU1HJToqfSAkJHtWSVVDT1JFX1VQREFURV9RVUVMTEVOOi19ICIgaW4KICAgICAgICAgICoiICQkUkVQTyAiKikgOzsKICAgICAgICAgICopIHN0IGZlaGxlciAiVXBkYXRlLVF1ZWxsZSAkJFJFUE8gaXN0IG5pY2h0IGVybGF1YnQgKFZJVUNPUkVfVVBEQVRFX1FVRUxMRU4gaW4gY29tcG9zZS55YW1sKSI7IHJldHVybiA7OwogICAgICAgIGVzYWMKICAgICAgICBQPSQkKGxibCBjb20uZG9ja2VyLmNvbXBvc2UucHJvamVjdCk7IFdEPSQkKGxibCBjb20uZG9ja2VyLmNvbXBvc2UucHJvamVjdC53b3JraW5nX2Rpcik7IFNWQz0kJChsYmwgY29tLmRvY2tlci5jb21wb3NlLnNlcnZpY2UpCiAgICAgICAgWyAtbiAiJCRQIiBdIHx8IHsgc3QgZmVobGVyICJWaXVDb3JlIGzDpHVmdCBuaWNodCDDvGJlciBEb2NrZXIgQ29tcG9zZSDigJMgYml0dGUgdm9uIEhhbmQgYWt0dWFsaXNpZXJlbiI7IHJldHVybjsgfQogICAgICAgIEZJTEVTPSIiOyBmb3IgZiBpbiAkJChsYmwgY29tLmRvY2tlci5jb21wb3NlLnByb2plY3QuY29uZmlnX2ZpbGVzIHwgdHIgLCAnICcpOyBkbyBGSUxFUz0iJCRGSUxFUyAtZiAvY29tcG9zZS8kJHtmIyQkV0QvfSI7IGRvbmUKICAgICAgICBbIC1mIC9jb21wb3NlLy5lbnYgXSAmJiBGSUxFUz0iJCRGSUxFUyAtLWVudi1maWxlIC9jb21wb3NlLy5lbnYiCiAgICAgICAgc3QgbMOkdWZ0ICJMYWRlIFZpdUNvcmUgJCRWIGhlcnVudGVyIOKApiIKICAgICAgICBUPS90bXAvZG9ja2VybG9naW47IG1rZGlyIC1wICQkVAogICAgICAgIGlmIFsgLWYgJCREL2F1dGggXTsgdGhlbgogICAgICAgICAgSD0kJChzZWQgLW4gMXAgJCREL2F1dGgpOyBVPSQkKHNlZCAtbiAycCAkJEQvYXV0aCkKICAgICAgICAgIHNlZCAtbiAzcCAkJEQvYXV0aCB8IERPQ0tFUl9DT05GSUc9JCRUIGRvY2tlciBsb2dpbiAiJCRIIiAtdSAiJCRVIiAtLXBhc3N3b3JkLXN0ZGluID4+ICQkRC9sb2cudHh0IDI+JjEgfHwgeyBybSAtZiAkJEQvYXV0aCAkJFQvY29uZmlnLmpzb247IHN0IGZlaGxlciAiQW5tZWxkdW5nIGFuICQkSCBhYmdlbGVobnQg4oCTIFRva2VuIHByw7xmZW4iOyByZXR1cm47IH0KICAgICAgICAgIHJtIC1mICQkRC9hdXRoCiAgICAgICAgZmkKICAgICAgICBET0NLRVJfQ09ORklHPSQkVCBkb2NrZXIgcHVsbCAtcSAiJCRSRVBPOiQkViIgPj4gJCREL2xvZy50eHQgMj4mMSB8fCB7IHJtIC1mICQkVC9jb25maWcuanNvbjsgc3QgZmVobGVyICJEb3dubG9hZCB2b24gJCRSRVBPOiQkViBmZWhsZ2VzY2hsYWdlbiI7IHJldHVybjsgfQogICAgICAgIHJtIC1mICQkVC9jb25maWcuanNvbgogICAgICAgIGRvY2tlciB0YWcgIiQkT0xEIiB2aXVjb3JlLXZvcmhlcjpsYXRlc3QgJiYgZG9ja2VyIHRhZyAiJCRSRVBPOiQkViIgIiQkSU1HIgogICAgICAgIHN0IGzDpHVmdCAiU3RhcnRlIFZpdUNvcmUgJCRWIOKApiIKICAgICAgICBjb21wb3NlIHVwIC1kIC0tbm8tZGVwcyAtLXB1bGwgbmV2ZXIgIiQkU1ZDIiB8fCB7IHJvbGxiYWNrICJOZXVzdGFydCBmZWhsZ2VzY2hsYWdlbiI7IHJldHVybjsgfQogICAgICAgIGk9MDsgd2hpbGUgWyAkJGkgLWx0IDM2IF07IGRvIHNsZWVwIDU7IGk9JCQoKGkrMSkpOyBoPSQkKGhlYWx0aCkKICAgICAgICAgIFsgIiQkaCIgPSBoZWFsdGh5IF0gJiYgeyBzdCBmZXJ0aWcgIlZpdUNvcmUgJCRWIGzDpHVmdC4iOyByZXR1cm47IH0KICAgICAgICAgIFsgIiQkaCIgPSB1bmhlYWx0aHkgXSAmJiBicmVhawogICAgICAgIGRvbmUKICAgICAgICByb2xsYmFjayAiVml1Q29yZSAkJFYgaXN0IG5pY2h0IHNhdWJlciBnZXN0YXJ0ZXQiCiAgICAgIH0KICAgICAgbG9nICJVcGRhdGUtSGVsZmVyIGdlc3RhcnRldCIKICAgICAgd2hpbGUgOjsgZG8KICAgICAgICBkYXRlICslcyA+ICQkRC9oZWxwZXIuYWxpdmUKICAgICAgICBpZiBbIC1mICQkRC9yZXF1ZXN0IF07IHRoZW4KICAgICAgICAgIHJlYWQgLXIgViBTUkMgPCAkJEQvcmVxdWVzdDsgcm0gLWYgJCREL3JlcXVlc3QKICAgICAgICAgIGVjaG8gIiQkU1JDIiB8IGdyZXAgLUVxICdeKFthLXowLTkuLV0rKDpbMC05XSspPygvW2EtejAtOS5fLV0rKSspPyQkJyB8fCBTUkM9Ii0iCiAgICAgICAgICBpZiBbICIkJFNSQyIgIT0gIi0iIF0gJiYgZWNobyAiJCRWIiB8IGdyZXAgLUVxICdeWzAtOV0rXC5bMC05XStcLlswLTldKygtWzAtOUEtWmEtei5dKyk/JCQnOyB0aGVuIHVwZGF0ZTsgZWxzZSBWPSIiOyBybSAtZiAkJEQvYXV0aDsgc3QgZmVobGVyICJVbmfDvGx0aWdlciBBdWZ0cmFnIjsgZmkKICAgICAgICAgIHRhaWwgLW4gMzAwICQkRC9sb2cudHh0ID4gJCREL2xvZy50bXAgJiYgbXYgJCREL2xvZy50bXAgJCREL2xvZy50eHQKICAgICAgICBmaQogICAgICAgIHNsZWVwIDUKICAgICAgZG9uZQo=' | base64 -d > "$DIR/compose.yaml"
  [ "$PORT" = 8080 ] || sed -i "s/\"8080:8080\"/\"$PORT:8080\"/" "$DIR/compose.yaml"
fi
cd "$DIR"
# Ältere Installationen: HTTPS-Port (seit 0.77) in compose.yaml nachtragen
if ! grep -q ':8443"' compose.yaml; then
  sed -i 's/^\( *\)- "\([0-9]*\):8080"$/&\n\1- "8443:8443"/' compose.yaml && say "$(t 'HTTPS-Port 8443 in compose.yaml ergänzt' 'Added HTTPS port 8443 to compose.yaml')"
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
# `hostname -I` gibt es nicht überall (z. B. Alpine) – nichts davon darf zum Abbruch führen.
IP=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)
[ -n "$IP" ] || IP=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -Ev '^(172\.(1[7-9]|2[0-9]|3[01])\.|127\.|$)' | head -1 || true)
# Läuft das Skript selbst in einem Container, kennt es Adresse und Port des Rechners nicht
IM_CONTAINER=0; [ -f /.dockerenv ] || [ -f /run/.containerenv ] && IM_CONTAINER=1 && IP=""
echo
farbe 121; echo "  ✓ $(t 'ViuCore läuft.' 'ViuCore is running.')${N}"
echo
if [ "$UPDATE" = 1 ]; then
  echo "  $(t 'Aktualisiert. Weiter wie gewohnt unter' 'Updated. Continue as usual at')  http://${IP:-<$(t 'rechner' 'computer')>}:$PORT"
else
  echo "  $(t 'Jetzt im Browser öffnen:  ' 'Now open in your browser:') ${B}http://${IP:-<$(t 'IP-des-Rechners' 'IP-of-this-computer')>}:$PORT${N}"
  [ "$IM_CONTAINER" = 1 ] && echo "  $(t '(Installiert in einem Container – Adresse und weitergeleiteten Port des Gastgebers verwenden.)' '(Installed inside a container – use the address and forwarded port of the host.)')"
  echo "  $(t 'Der Einrichtungs-Assistent führt dich durch Konto, Home Assistant, Räume und Tablets.' 'The setup assistant guides you through account, Home Assistant, rooms and tablets.')"
  # Einrichtungscode (legt ViuCore beim ersten Start an) – groß anzeigen, wird beim ersten Konto abgefragt
  i=0; while [ ! -s "$DIR/data/einrichtungscode.txt" ] && [ $i -lt 20 ]; do sleep 1; i=$((i+1)); done
  CODE=$(tr -d ' \r\n' < "$DIR/data/einrichtungscode.txt" 2>/dev/null || true)
  echo
  if [ -n "$CODE" ]; then
    LABEL=$(t 'Einrichtungscode:' 'Setup code:      ')
    farbe 141; echo "  ╭────────────────────────────────────────╮"
    echo "  │  ${N}$LABEL  ${B}$(echo "$CODE" | cut -c1-4)-$(echo "$CODE" | cut -c5-8)${N}$(farbe 141)          │"
    echo "  ╰────────────────────────────────────────╯${N}"
    echo "  $(t 'Den Code fragt der Assistent beim Anlegen des ersten Kontos ab.' 'The assistant asks for this code when you create the first account.')"
  else
    echo "  $(t 'Einrichtungscode steht gleich im Protokoll:' 'The setup code will appear in the log:')  $DOCKER logs viucore 2>&1 | grep -i code"
  fi
fi
echo
echo "  $(t 'Daten liegen in:          ' 'Data is stored in:        ') $DIR/data"
echo "  $(t 'Updates später:           ' 'Updates later:            ') $(t 'Verwaltung → Updates' 'Administration → Updates') ($(t 'oder' 'or'): bash install.sh --update)"
echo
