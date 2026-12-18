#!/bin/sh
# Datenordner dem Benutzer "node" geben (Bind-Mounts legt Docker als root an), dann ohne root-Rechte starten
set -e
if [ "$(id -u)" = "0" ]; then
	# update/ teilt sich ViuCore mit dem Update-Helfer – vorher anlegen, sonst gehört es root
	mkdir -p "$VIUCORE_DATA/update"
	chown -R node:node "$VIUCORE_DATA"
	# WireGuard-Helfer (root) im Hintergrund – nur mit NET_ADMIN sinnvoll, sonst meldet er es in der Verwaltung
	if command -v wg >/dev/null 2>&1; then /usr/local/bin/wg-agent.sh & fi
	exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
