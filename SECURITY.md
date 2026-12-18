# Sicherheitslücken melden

Du hast eine Schwachstelle in ViuCore gefunden? Danke, dass du sie verantwortungsvoll meldest.

## Kontakt

- **E-Mail:** events@brich.me – Betreff „ViuCore Sicherheit“
- **Hersteller:** Dennis Brich, Auf dem Bruch 54, 45475 Mülheim an der Ruhr
- Sprachen: Deutsch, Englisch

Bitte **keine** öffentlichen Beiträge (Foren, Social Media, öffentliche Issues), bevor die Lücke behoben ist.

## Was in die Meldung gehört

- betroffene ViuCore-Version (Verwaltung → System) und Art der Installation (Raspberry Pi, NAS, PC)
- Beschreibung und Schritte zum Nachvollziehen, ggf. Beispielanfragen oder Screenshots
- eingeschätzte Auswirkung (z. B. Zugriff ohne Anmeldung, Schalten fremder Geräte, Datenabfluss)
- ob die Lücke bereits ausgenutzt wird oder anderen bekannt ist

Bitte keine echten Zugangsdaten, Token oder personenbezogenen Daten Dritter mitschicken.

## Ablauf

| Schritt | Zeitrahmen |
|---|---|
| Eingangsbestätigung | innerhalb von 3 Werktagen |
| Erste Bewertung (Schweregrad, betroffene Versionen) | innerhalb von 10 Werktagen |
| Behebung kritischer und hoher Lücken | in der Regel innerhalb von 30 Tagen |
| Veröffentlichung | gemeinsam abgestimmt, spätestens 90 Tage nach Meldung |

Die Behebung erscheint als ViuCore-Update mit Hinweis in der Änderungsliste. Auf Wunsch nennen wir dich dort als Finder.

## Aktiv ausgenutzte Schwachstellen (Cyber Resilience Act)

Wird eine Lücke in ViuCore nachweislich aktiv ausgenutzt, meldet der Hersteller sie nach Art. 14 CRA über die zentrale Meldeplattform an das zuständige CSIRT (in Deutschland das BSI) und an die ENISA:

1. **Frühwarnung** innerhalb von 24 Stunden nach Kenntnis
2. **Meldung** mit Details und ergriffenen Maßnahmen innerhalb von 72 Stunden
3. **Abschlussbericht** spätestens 14 Tage nach Verfügbarkeit einer Korrektur

Betroffene Nutzer werden zusätzlich über die Update-Anzeige in der Verwaltung und die Änderungsliste informiert.

## Geltungsbereich

- ViuCore-Server (Docker-Image `ghcr.io/eventsbrich/viucore`), Verwaltung, Dashboards, Schnittstellen
- Tablet-App „ViuCore Display“
- Installationsskript `install.sh`

Nicht im Geltungsbereich: Home Assistant selbst, Node-RED, n8n und andere Dienste Dritter – bitte direkt an deren Hersteller melden. Ebenfalls nicht: Angriffe, die vollen Zugriff auf den Server oder den Datenordner bereits voraussetzen, sowie Denial-of-Service durch Überlast.

## Sichere Häfen

Wer im guten Glauben nach diesen Regeln testet und meldet, nur eigene Installationen verwendet und keine Daten Dritter abruft, verändert oder löscht, muss vom Hersteller keine rechtlichen Schritte befürchten.

Mehr zur Sicherheit von ViuCore: docs/SICHERHEIT.md bzw. in der Verwaltung unter **Sicherheit**.
