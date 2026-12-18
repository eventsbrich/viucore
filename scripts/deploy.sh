#!/usr/bin/env bash
# ViuCore vom PC auf den Pi spielen (Git Bash / Linux / macOS). Ziel:
#   scripts/deploy.sh dev            → Test-Instanz ~/viucore-dev, http://<pi>:8090 (eigener Datenordner)
#   scripts/deploy.sh dev --daten    → vorher frische Kopie der echten Daten in die Test-Instanz holen
#   scripts/deploy.sh prod           → echte Instanz ~/viucore, http://<pi>:8080
# SSH-Ziel: Variable VIUCORE_PI (Standard „pi“ aus ~/.ssh/config).
set -euo pipefail
cd "$(dirname "$0")/.."
ZIEL="${1:-}"
DATEN="${2:-}"
PI="${VIUCORE_PI:-pi}"
SSH="ssh"; command -v ssh >/dev/null || SSH="/c/Windows/System32/OpenSSH/ssh.exe"
[ -x /c/Windows/System32/OpenSSH/ssh.exe ] && SSH="/c/Windows/System32/OpenSSH/ssh.exe"

pack() { tar czf - --exclude=node_modules --exclude='./apps/web/data*' --exclude=.svelte-kit --exclude=build --exclude=.git --exclude=marketing --exclude=./viucore .; }

case "$ZIEL" in
dev)
	echo "▸ Test-Instanz (Port 8090) …"
	pack | $SSH "$PI" "mkdir -p ~/viucore-dev/data && cd ~/viucore-dev && tar xzf -"
	if [ "$DATEN" = "--daten" ]; then
		echo "▸ Frische Kopie der echten Daten …"
		# Datenbank konsistent aus der laufenden Instanz ziehen (VACUUM INTO), übrige Dateien kopieren (ohne Sicherungen/Update)
		$SSH "$PI" 'set -e
			docker exec viucore node --no-warnings -e "const {DatabaseSync}=require(\"node:sqlite\");const fs=require(\"fs\");fs.rmSync(\"/data/dev-kopie.db\",{force:true});new DatabaseSync(\"/data/viucore.db\").exec(\"VACUUM INTO \x27/data/dev-kopie.db\x27\")"
			cd ~/viucore-dev && docker compose -f compose.dev.yaml down >/dev/null 2>&1 || true
			sudo rm -rf ~/viucore-dev/data && mkdir -p ~/viucore-dev/data
			sudo rsync -a --exclude backups --exclude update --exclude "viucore.db*" --exclude dev-kopie.db ~/viucore/data/ ~/viucore-dev/data/
			sudo mv ~/viucore/data/dev-kopie.db ~/viucore-dev/data/viucore.db
			echo "  Kopie: $(du -sh ~/viucore-dev/data | cut -f1)"'
	fi
	$SSH "$PI" "cd ~/viucore-dev && docker pull -q node:22-bookworm-slim >/dev/null 2>&1; docker compose -f compose.dev.yaml up -d --build viucore-dev >/dev/null 2>&1; sleep 10; curl -s localhost:8090/api/health; echo"
	echo "✓ Test-Instanz: http://192.168.50.11:8090"
	;;
prod)
	echo "▸ Echte Instanz (Port 8080) …"
	pack | $SSH "$PI" "cd ~/viucore && tar xzf - && docker pull -q node:22-bookworm-slim >/dev/null 2>&1; docker compose -f compose.yaml -f compose.build.yaml up -d --build viucore >/dev/null 2>&1; sleep 10; curl -s localhost:8080/api/health; echo"
	echo "✓ Echte Instanz: http://192.168.50.11:8080"
	;;
*)
	sed -n '2,6p' "$0"
	exit 1
	;;
esac
