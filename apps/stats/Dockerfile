# ViuCore-Statistik – ein einzelnes Node-Skript ohne Abhängigkeiten (node:sqlite)
FROM node:24-alpine
WORKDIR /app
COPY server.mjs app.js app.css ./
COPY vendor ./vendor
ENV NODE_ENV=production PORT=3000 STATS_DATA=/data NODE_NO_WARNINGS=1
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.mjs"]
