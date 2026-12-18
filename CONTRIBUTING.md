# Mitmachen bei ViuCore

Danke für dein Interesse! ViuCore ist freie Software unter der [GNU AGPL-3.0-or-later](LICENSE).

## Fehler und Wünsche

- **Als Nutzer:** bitte im [Installations-Repository](https://github.com/eventsbrich/viucore-install/issues) oder in ViuCore unter *Verwaltung → Feedback & Wünsche*.
- **Sicherheitslücken** nie öffentlich – siehe [SECURITY.md](SECURITY.md).

## Code beitragen

1. Repository forken, Zweig anlegen.
2. Entwickeln:
   ```bash
   cd apps/web
   npm install
   npm run dev     # http://localhost:5173
   npm run check   # Typprüfung – muss ohne Fehler laufen
   ```
3. Pull-Request mit kurzer Beschreibung stellen. Workflows für Pull-Requests von neuen Mitwirkenden starten erst nach Freigabe.

### Regeln

- **Oberfläche auf Deutsch**, englische Texte in `apps/web/src/lib/i18n/`.
- **Keine Geheimnisse** im Code: keine Token, Passwörter, Schlüssel, echten IP-Adressen oder persönlichen Daten.
- **Abhängigkeiten** sparsam und AGPL-verträglich (MIT, Apache-2.0, BSD, ISC, MPL-2.0 …).
- **Sicherheit vor Komfort:** Schlösser, Tore und Alarmanlagen schaltet ViuCore nicht ungefragt.
- Beiträge stehen unter derselben Lizenz wie ViuCore (AGPL-3.0-or-later).

---

## Contributing (English)

Bugs and wishes: [viucore-install issues](https://github.com/eventsbrich/viucore-install/issues). Security issues: see [SECURITY.md](SECURITY.md), never in public. Pull requests are welcome – run `npm run check` in `apps/web` first. Contributions are licensed under AGPL-3.0-or-later.
