# CLAUDE.md – Regeln für das „Stundenbuch“

Das Stundenbuch (Arbeitstitel „Takt“) ist Andreas' Zeiterfassung als Support Agent bei der Diamant Software. Die App ist sein einziger Arbeitszeitnachweis. Der vollständige Auftrag steht in `docs/auftrag.md`; dieses Dokument hält fest, was darüber hinaus entschieden ist. Das Stundenbuch ist eine eigene App: Die Regeln von Henoch (Repository `tagzeiten`) gelten hier nicht, nur sein Design.

## Grundsätze

- **Daten dürfen nie verloren gehen.** Den Namen der Datenbank (`'stundenbuch'` in `src/daten/db.ts`) und das Backup-Format (`'stundenbuch'` in `src/logik/backup.ts`) nie umbenennen. Schemaänderungen nur als neue Dexie-Version mit Migration.
- **Jede Korrektur ist nachvollziehbar.** Jede Bearbeitung, jedes Löschen und jedes Nachtragen über die Oberfläche schreibt einen Eintrag in `aenderungen` (alter und neuer Wert). Normales Stempeln und „Rückgängig“ direkt nach dem Stempeln schreiben keinen.
- **Nie gespeicherte Summen.** Netto, Saldo, Konto und Statistiken werden immer aus den Rohdaten berechnet.
- **Rechenlogik nur in `src/logik/`** als reine Funktionen mit Tests. Die Oberfläche rechnet nicht selbst.
- **Datenschutz:** kein Konto, keine Cloud, kein Tracking, keine Drittanbieter-Skripte. Nur Ticketnummern, keine Kundendaten.
- Oberfläche vollständig deutsch, Anrede „du“, ohne Emojis. Knöpfe sagen, was passiert.
- **Texte flüssig, sprechend und direkt** (Andreas, 01.12.2026): so, wie man es jemandem sagt. Ganze, einfache Sätze („Fängst du jetzt an, hast du um 16:00 Feierabend.“), keine Behörden- oder Technikersprache, keine Klammerkonstruktionen, „Minuten“ statt „min“ in Sätzen.

## Entscheidungen (mit Andreas abgestimmt, 01.12.2026)

- **Stempelzeiten auf volle Minuten gerundet.** So geht der Nachweis immer auf: Ende − Beginn − Pause = Netto.
- **Soll mit Gültigkeitsdatum** (`einstellungen.sollRegeln`): Ändert sich Tagessoll oder Arbeitstage, gilt die neue Regel ab einem Datum; vergangene Salden bleiben unverändert.
- **Ein vergangener Arbeitstag ohne Eintrag** (kein Stempel, kein Tagestyp) zählt mit −Soll und ist im Verlauf als „ohne Eintrag“ markiert. Urlaub, krank usw. pflegt Andreas selbst. Gezählt wird ab dem Start des Überstundenkontos.
- **Pausen unter 15 Minuten** werden von der Arbeitszeit abgezogen, zählen aber nicht zur Pflichtpause (ArbZG § 4).
- **Feiertage NRW** haben immer Soll 0; wer an einem Feiertag arbeitet, macht Überstunden.
- **Feierabend ohne Rückfrage** (ein normaler Tag hat vier Tipps); Schutz vor Fehltipps: Textlink und Leiste „Rückgängig“.
- **Feierabend aus der Pause** gilt ab Beginn der Pause; die angefangene Pause wird verworfen, ein Ticket ruht.
- **Wochensaldo** zählt die Tage bis gestern und heute erst nach Feierabend. Das Wochensoll zählt Feiertage, Urlaub und krank heraus.
- **Import ersetzt alle Daten** nach Vorschau und Bestätigung (Export und Import ergeben exakt dieselben Daten).
- **Vergangene Tage nachtragen:** beliebiges Datum, Beginn/Ende/Pausen/Ort oder Tagestyp; Urlaub und krank auch für einen Zeitraum. Vor dem Kontostart fragt die App, ob das Konto früher beginnen soll.
- **iPhone-Grenzen:** `navigator.vibrate` gibt es auf iOS nicht; die Zwischenablage fragt iOS jedes Mal mit einer „Einsetzen“-Blase ab.

## Design

Henoch-Design nach `docs/auftrag.md` Abschnitt 3. Farben nur über die Tokens in `src/stil/tokens.css`. `muted` ist hell #5f6672 statt #636a76, damit Nebentext auch auf `sheet` 4,5:1 erreicht; `accent` dunkel ist #8fb3d9. `sun` ist nie Textfarbe. `src/stil/kontrast.test.ts` prüft alle Textpaare. App-Symbole: `npm run icons` (Playwright).

## Arbeitsweise

- In Phase 1 wird direkt auf `main` gearbeitet; jeder Push wird über `.github/workflows/pages.yml` getestet und veröffentlicht.
- **Vor jedem Push:** `npx vitest run` und `npm run build` (prüft auch die Typen). Schlägt etwas fehl, wird nicht gepusht.
- **Monatstest** (`scripts/e2e/monatstest.cjs`): spielt den November 2026 in der App durch (Tickets, interne Leistung, Pausen, Urlaub, krank, Gleitzeit, vergessener Feierabend, Korrekturen) und vergleicht Verlauf, Auswertung, Konto und Nachweis mit eigener Rechnung. Nach größeren Änderungen laufen lassen (`npm run build && npx vite preview --port 4173`, dann `node scripts/e2e/monatstest.cjs`).
- Commit-Nachrichten auf Deutsch. Jede sichtbare Änderung hebt die Version in `package.json` und `package-lock.json`.
- Code: Fachbegriffe deutsch wie im Datenmodell (`abschnitte`, `sitzungen`, `tagessollMin`), Kommentare deutsch.
- Keine schweren UI-Bibliotheken. Icons als Inline-SVG (Strich 1,6).

## Stand (Nacht zum 02.12.2026)

- **Phase 1 umgesetzt**, danach über Nacht aus Andreas' Rolle getestet und verbessert (bis 0.8.7): vergessene Pause nachtragen (teilt Arbeit und Ticketzeit), Kontostart erst mit dem ersten Eintrag, ruhende Tickets der letzten 14 Tage und „Weitermachen mit“ vor Arbeitsbeginn, ruhige Bilanz nach Feierabend, Abendhinweis auf leeren Tag, Hinweis zum Home-Bildschirm in Safari (iPhone), Fokus im Ticketfeld am PC, über Mitternacht weiter der angefangene Tag, schnelle Ticketlage auch nach Jahren (Lasttest mit einem Jahr Daten).
- **Veröffentlicht** unter https://cft5v9c8yf-stack.github.io/takt/ (Repository öffentlich, Pages über Actions). Die Action baut für `/<Name des Repositorys>/`.
- **Offen: Umbenennen des Repositorys in „stundenbuch“.** Nur sinnvoll, bevor Andreas die App auf dem iPhone installiert und echte Zeiten einträgt: Pages leitet nach einer Umbenennung nicht weiter, und die Home-Bildschirm-App müsste neu angelegt werden (iOS trennt deren Speicher). Sonst bleibt die Adresse `/takt/`; der Name in der App ist trotzdem „Stundenbuch“. Nach einer Umbenennung: `add_repo` für `stundenbuch`, Remote umstellen, README anpassen.
- Von hier aus ist github.io nicht erreichbar (Proxy); ob die Seite steht, zeigt der grüne Schritt „deploy“ der Action.
- **Phase 2** steht in `docs/auftrag.md` Abschnitt 8. Das Datenmodell trägt sie ohne Umbau.
