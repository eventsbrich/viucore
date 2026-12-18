#!/bin/sh
# WireGuard-Helfer für ViuCore. Läuft als root im Container (Rest von ViuCore ohne Root-Rechte).
# Liest data/wireguard/interface.env + wg0.conf und setzt sie mit `wg setconf` um.
# Sicherheit: Werte werden streng geprüft, nichts aus den Dateien wird als Befehl ausgeführt;
# `wg setconf` kennt keine PostUp/PreUp-Befehle (das wäre wg-quick).
D="${VIUCORE_DATA:-/data}/wireguard"
mkdir -p "$D"
chown node:node "$D" 2>/dev/null
last=""

say() { echo "$1" > "$D/agent.state"; chown node:node "$D/agent.state" 2>/dev/null; }

while true; do
	if [ -f "$D/interface.env" ] && [ -f "$D/wg0.conf" ]; then
		sum=$(cat "$D/interface.env" "$D/wg0.conf" | md5sum)
		if [ "$sum" != "$last" ]; then
			last="$sum"
			ENABLED=$(sed -n 's/^ENABLED=\([01]\)$/\1/p' "$D/interface.env")
			ADDRESS=$(sed -n 's#^ADDRESS=\(10\.[0-9]\{1,3\}\.[0-9]\{1,3\}\.1/24\)$#\1#p' "$D/interface.env")
			MODE=$(sed -n 's/^MODE=\(viucore\|heimnetz\)$/\1/p' "$D/interface.env")
			NET="${ADDRESS%.1/24}.0/24"
			if [ "$ENABLED" = "1" ] && [ -n "$ADDRESS" ]; then
				if ! ip link show wg0 >/dev/null 2>&1 && ! ip link add wg0 type wireguard 2>/dev/null; then
					say "WireGuard fehlt im Kernel oder dem Container fehlt NET_ADMIN"
				elif wg setconf wg0 "$D/wg0.conf" 2>/dev/null; then
					ip address replace "$ADDRESS" dev wg0
					ip link set wg0 up
					if [ "$MODE" = "heimnetz" ]; then
						iptables -t nat -C POSTROUTING -s "$NET" -o eth0 -j MASQUERADE 2>/dev/null || iptables -t nat -A POSTROUTING -s "$NET" -o eth0 -j MASQUERADE
					else
						iptables -t nat -D POSTROUTING -s "$NET" -o eth0 -j MASQUERADE 2>/dev/null
					fi
					say ok
				else
					say "Konfiguration abgelehnt"
				fi
			else
				ip link del wg0 2>/dev/null
				[ -n "$ADDRESS" ] && iptables -t nat -D POSTROUTING -s "$NET" -o eth0 -j MASQUERADE 2>/dev/null
				say aus
			fi
		fi
		# Zustand der Gegenstellen – ohne die erste Zeile von `dump`, die den privaten Schlüssel enthält
		if ip link show wg0 >/dev/null 2>&1; then
			wg show wg0 dump 2>/dev/null | tail -n +2 > "$D/status.tmp" && mv "$D/status.tmp" "$D/status.txt"
		else
			: > "$D/status.txt"
		fi
		chown node:node "$D/status.txt" 2>/dev/null
	fi
	date +%s > "$D/agent.alive"
	chown node:node "$D/agent.alive" 2>/dev/null
	sleep 5
done
