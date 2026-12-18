# ViuCore – Sicherheitsrichtlinie des Herstellers

Stand: 28.11.2026 · gilt für Entwicklung, Bau und Auslieferung von ViuCore · Verantwortlich: Dennis Brich

Diese Richtlinie legt fest, wie der Hersteller mit Schlüsseln, Freigaben und Sicherheitsvorfällen umgeht (ISO/IEC 27001 A.5.1, A.5.24, A.8.25; NIS-2 Art. 21; Cyber Resilience Act). Sie wird mindestens jährlich und nach jedem Sicherheitsvorfall überprüft.

## 1. Geltungsbereich und Werte

| Wert | Ort | Schutz |
|---|---|---|
| Quelltext | GitHub-Repository eventsbrich/viucore (öffentlich, AGPL-3.0) | Schreibzugriff nur Hersteller, Zwei-Faktor-Anmeldung bei GitHub; fremde Änderungen nur per Pull-Request |
| Docker-Images | ghcr.io/eventsbrich/viucore | Bau ausschließlich über den Release-Workflow, SBOM und Digest am Release |
| Android-Signaturschlüssel (Keystore „walldeck“) | lokal `~/.walldeck/` und als GitHub-Secret | nie im Repository; Verlust = keine App-Updates mehr möglich → zwei getrennte Sicherungen |
| GitHub-Zugänge (Token) | Passwort-Manager des Herstellers | nur nötige Rechte (z. B. `read:packages`), mit Ablaufdatum |
| Testdaten | `apps/web/data-dev` | nur Fantasiedaten, nie echte Zugangsdaten |

## 2. Entwicklung und Freigabe

1. Jede Änderung wird erst in der Test-Instanz (Port 8090, eigene Daten, keine Mails/Zeitpläne) geprüft, dann in die eigene Produktivinstanz übernommen.
2. Vor jeder Freigabe müssen grün sein: Typprüfung, Workflow „Sicherheit“ (npm audit, Zugriffstest, Trivy-Scan).
3. Neue Abhängigkeiten nur nach Prüfung von Lizenz, Pflege und bekannten Lücken; externe GitHub-Aktionen auf Commit-SHA festlegen.
4. Releases tragen eine Änderungsliste, SBOM und Image-Digest. Sicherheitsrelevante Änderungen werden in der Änderungsliste als solche gekennzeichnet.
5. Geheimnisse gehören nie in den Code, in Commits, Screenshots oder Marketingmaterial (IP-Adressen, Rechnernamen, WLAN-Passwörter maskieren).

## 3. Schwachstellen und Vorfälle

1. Meldungen kommen über events@brich.me (SECURITY.md, security.txt). Eingangsbestätigung binnen 3 Werktagen, Bewertung binnen 10 Werktagen.
2. Bewertung nach CVSS; kritische und hohe Lücken werden in der Regel binnen 30 Tagen behoben und als Update ausgeliefert.
3. **Aktiv ausgenutzte Schwachstelle (CRA Art. 14):** Frühwarnung an BSI/ENISA über die zentrale Meldeplattform binnen 24 Stunden, Meldung binnen 72 Stunden, Abschlussbericht binnen 14 Tagen nach Verfügbarkeit der Korrektur. Betroffene Nutzer über die Update-Anzeige und die Änderungsliste informieren.
4. Ablauf bei Verdacht auf Kompromittierung eines Schlüssels:
   - GitHub-Token: sofort widerrufen, Protokolle prüfen, neue Token mit minimalen Rechten.
   - Android-Keystore: Google-/Geräte-Update-Weg prüfen; Nutzer informieren, dass App neu installiert werden muss.
5. Jeder Vorfall wird mit Zeitpunkt, Ursache, Maßnahmen und Lehren dokumentiert.

## 4. Betrieb der eigenen Instanzen

- Pi (Produktiv- und Testinstanz) nur im Heimnetz erreichbar, SSH nur mit Schlüssel und nur aus dem Heimnetz.
- Updates des Betriebssystems und von Docker monatlich; Sicherungen täglich (verschlüsselt) und außer Haus.
- Zwei-Faktor-Anmeldung für alle Admin-Konten (ViuCore, GitHub, Home Assistant).

## 5. Überprüfung

- Mindestens jährlich: diese Richtlinie, die Bewertung unter Verwaltung → Sicherheit (alle Controls „geprüft am“ aktualisieren), Zugriffsrechte bei GitHub und ghcr.io.
- Nach jedem Vorfall und vor größeren Änderungen der Architektur.

| Datum | Änderung | Durch |
|---|---|---|
| 28.11.2026 | Erste Fassung | Dennis Brich |
