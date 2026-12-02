# Stundenbuch

Das Stundenbuch ist eine schlanke Zeiterfassung für den Arbeitstag als Support Agent. Die App ist mein Arbeitszeitnachweis: Sie erfasst Arbeitszeit, Pausen und die Zeit an Tickets, rechnet Soll, Saldo und Überstundenkonto und druckt einen monatlichen Stundennachweis zum Unterschreiben. Sie läuft vollständig offline auf dem iPhone (als Web-App auf dem Home-Bildschirm) und im Browser am PC. Es gibt kein Konto, keine Cloud und kein Tracking; gespeichert werden nur Zeiten und Ticketnummern, keine Kundendaten.

**Veröffentlicht:** https://cft5v9c8yf-stack.github.io/takt/ (die Adresse folgt dem Namen des Repositorys; nach einer Umbenennung in „stundenbuch“ lautet sie …/stundenbuch/)

## Bedienung in fünf Sätzen

1. Morgens tippst du auf „Arbeit beginnen“, zur Pause auf „Pause“, danach auf „Weiter“ und abends auf „Feierabend“.
2. Ein Ticket startest du mit „+ Ticket“, der Nummer und „Ticket starten“, interne Leistung (Besprechung, Schulung, Dokumentation) mit „+ Interne Leistung“; die Zeit läuft mit, ruht von selbst in der Pause, und ruhende Tickets setzt du mit einem Tipp fort.
3. „Jetzt“ zeigt dir, wann dein Soll erreicht ist, und erinnert an die Pflichtpause.
4. Im „Verlauf“ korrigierst du Zeiten, trägst vergangene Tage und vergessene Pausen nach und setzt Urlaub, krank oder Gleitzeit-Abbau; jede Korrektur steht im Änderungsprotokoll.
5. Die „Auswertung“ zeigt Tag, Woche, Monat und Jahr mit Saldo, Überstundenkonto und wofür die Zeit verwendet wurde; den Stundennachweis eines Monats druckst du aus der Monatsansicht oder den Einstellungen.

## Backup

Alle Daten liegen nur auf dem Gerät, in der Datenbank des Browsers. iPhone und PC haben jeweils ihre eigenen Daten, und auf dem iPhone speichern Safari und die App auf dem Home-Bildschirm getrennt: Trag deshalb nur in der installierten App ein. Sichere deshalb regelmäßig unter **Einstellungen → Daten → Backup sichern** eine JSON-Datei (z. B. in iCloud Drive oder OneDrive); das Stundenbuch erinnert freitags daran. Ein Import ersetzt nach Vorschau und Bestätigung alle Daten auf dem Gerät.

Die Daten hängen an der Adresse der App. Zieht die App einmal um, gehen die Daten über Backup und Import mit.

## Technik

React, Vite und TypeScript; Speicherung in IndexedDB über Dexie; PWA über `vite-plugin-pwa`; Tests mit Vitest. Die gesamte Rechenlogik liegt als reine Funktionen in `src/logik/`. Jeder Push auf `main` wird über GitHub Actions getestet, gebaut und auf GitHub Pages veröffentlicht.
