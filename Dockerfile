# syntax=docker/dockerfile:1
# ViuCore – ein Image für Raspberry Pi (arm64) und PC/NAS (amd64)

# Bauen ist plattformunabhängig (reines JavaScript) → einmal auf der Bau-Maschine, nicht unter Emulation
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
WORKDIR /app
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci
COPY apps/web/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
# Version aus dem Release-Tag (GitHub Actions); lokal gebaut gilt package.json
ARG VIUCORE_VERSION=
ENV VIUCORE_VERSION=$VIUCORE_VERSION \
    NODE_ENV=production \
    PORT=8080 \
    VIUCORE_DATA=/data \
    BODY_SIZE_LIMIT=16M \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning
WORKDIR /app
# WireGuard für den Fernzugriff (wird nur genutzt, wenn in der Verwaltung eingeschaltet).
# Sicherheitsupdates der Debian-Pakete mitnehmen; npm, corepack und yarn aus dem Basis-Image entfernen –
# ViuCore braucht zur Laufzeit nur Node selbst (weniger Angriffsfläche, M9/Trivy).
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends wireguard-tools iproute2 iptables \
 && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=build /app/build ./build
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server.js ./server.js
COPY --from=build /app/node_modules ./node_modules
COPY LICENSE LIZENZ.md THIRD_PARTY_NOTICES.md SECURITY.md DATENSCHUTZ.md ./
# Tablet-App (APK aus GitHub Actions), falls beim Bauen vorhanden
COPY --from=build /app/app-dist ./app-dist
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --chmod=755 docker/wg-agent.sh /usr/local/bin/wg-agent.sh
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080 8443
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
