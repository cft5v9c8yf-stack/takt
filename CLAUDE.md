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
- **Halbe Tage am 24.12. und 31.12.** (Andreas, 02.12.2026): Diamant schenkt dort einen halben Tag, das Soll ist halb (`einstellungen.halbeFreieTage`, abschaltbar). Urlaub an diesen Tagen zählt einen halben Urlaubstag. Sonst gibt es „½ Urlaub“ (`Tag.halb`): halbes Soll, ein halber Urlaubstag.
- **Leistungen auf volle 5 Minuten aufgerundet** (Andreas, 02.12.2026): je Leistung und Tag erst zusammengezählt, dann aufgerundet (12 + 9 → 25; über zwei Tage jeder Tag für sich). Gilt für alles Gebuchte (Verlauf „Gebucht“, Auswertung, „Typisch“); Arbeitszeit, Pausen und die laufende Stoppuhr bleiben minutengenau. Logik `aufrunden`/`gebuchtJeTicket` in `src/logik/tickets.ts`. Den Auftrag v2 als Ganzes hat Andreas verworfen; das Verteilen kam später in eigener Form.
- **Interne Leistung starten oder eintragen** (Andreas, 02./03.12.2026): Umschalter „Starten · Dauer · Von – bis“ im Blatt. Von – bis gilt für heute und wird wie eine bearbeitete Ticketzeit geprüft (in einer Arbeitszeit, ohne Überschneidung). Korrigieren und Löschen über einen Tipp auf den Eintrag im Ablauf (Hinweis steht über der Liste). Eine eingetragene Dauer („30“, „1:15“, „1,5“; Logik `src/logik/eintragen.ts`) liegt so spät wie möglich in der heutigen Arbeitszeit, vor einem laufenden Ticket und ohne Überschneidung; sie steht als Nachtrag im Protokoll (`leistungEintragen`).
- **Offene Zeit verteilen** (Andreas, 03.12.2026): Offen ist Netto minus alles Gebuchte (aufgerundet), nie unter 0. Nach dem Feierabend zeigt „Jetzt“ ab 5 Minuten offen eine Karte, das Blatt öffnet sich nicht von selbst (vier Tipps bleiben). Im Verlauf steht „Noch nicht zugeordnet“ unter „Gebucht“, auch für vergangene Tage. Das Blatt (`VerteilenBlatt`) verteilt in 5-Minuten-Schritten, mit „Rest hierhin“ und „+ Andere Leistung oder Ticket“. Keine eigene Tabelle: die Zeit wird als Ticketzeiten in die Lücken der Arbeitszeit gelegt, früheste zuerst (`src/logik/verteilen.ts`), und steht im Protokoll.
- **Arten interner Leistung** wie bei Diamant (`LEISTUNGSARTEN` in `src/logik/standard.ts`); die alten Vorgaben Besprechung, Schulung, Dokumentation wurden beim Start einmalig archiviert.
- **Monatskalender:** Ein Tipp auf einen Tag öffnet ein Blatt (Urlaub, ½ Urlaub, krank, Gleitzeit mit einem Tipp, „Mehrere Tage eintragen“, „Tag ansehen“); der Kalender bleibt stehen und reicht ein Jahr voraus. Die gewählte Ansicht der Auswertung bleibt, solange die App offen ist.
- **iPhone-Grenzen:** `navigator.vibrate` gibt es auf iOS nicht; die Zwischenablage fragt iOS jedes Mal mit einer „Einsetzen“-Blase ab. `window.print()` tut in der Home-Bildschirm-App nichts: Der Stundennachweis wird deshalb selbst als PDF geschrieben (`src/logik/pdf.ts`, ohne Bibliothek, Standardschriften in WinAnsi) und über das Teilen-Blatt weitergegeben.
- **Blätter halten den Fokus:** `Blatt` setzt den Fokus nur beim Öffnen. Die Seiten dahinter rechnen jede Sekunde neu (`useUhr`); ein Effekt, der an `onSchliessen` hängt, schloss sonst jede Sekunde Tastatur und Auswahlräder.
- **Statusleiste:** Eine deckende Fläche in Papierfarbe liegt fest unter der Statusleiste (`.app::before`), damit oben nichts halb durchscheint. Auf dem Nachweis gibt es keine Leiste unten.

## Design

Henoch-Design nach `docs/auftrag.md` Abschnitt 3, angeglichen an Henoch und Henoch Streiter (Andreas, 02.12.2026): `sheet` hell weiß, Textlinks in Gold (`--link`), `accent` dunkel #d8d0c0, die Leiste unten (Verlauf · Jetzt in der Mitte · Auswertung) als schwebende Glaskapsel mit Goldring am aktiven Reiter und 34-px-Symbolen (Strich 1,7, ein goldener Akzent); sie tritt beim Tippen zur Seite. Das Motiv auf „Jetzt“ geht über die ganze Breite und verliert sich nach oben, unten und zu den Rändern. **Uhrzeit und Datum werden getippt** (`src/ui/Felder.tsx`, Logik `src/logik/eingabe.ts`), nicht über die Auswahlräder von iOS: „1630“ wird 16:30, „2412“ der 24.12. Die Punkte setzt immer die App (nur Ziffern zählen); ein Datum zählt erst, wenn es mit vierstelligem Jahr getippt ist oder das Feld verlassen wird, sonst springt das Blatt beim Tippen. Farben nur über die Tokens in `src/stil/tokens.css`. `muted` ist hell #5f6672 statt #636a76, damit Nebentext auch auf `sheet` 4,5:1 erreicht;  `sun` ist nie Textfarbe. `src/stil/kontrast.test.ts` prüft alle Textpaare. App-Symbole: `npm run icons` (Playwright).

## Arbeitsweise

- In Phase 1 wird direkt auf `main` gearbeitet; jeder Push wird über `.github/workflows/pages.yml` getestet und veröffentlicht.
- **Dezembertest** (`scripts/e2e/dezembertest.cjs`): Urlaub im Monatskalender, halbe Tage, Rückweg zum Kalender, Nachweis; mit `AXE_JS=<Pfad zu axe.min.js>` auch Barrierefreiheit des Blatts.
- **Vor jedem Push:** `npx vitest run` und `npm run build` (prüft auch die Typen). Schlägt etwas fehl, wird nicht gepusht.
- **Monatstest** (`scripts/e2e/monatstest.cjs`): spielt den November 2026 in der App durch (Tickets, interne Leistung, Pausen, Urlaub, krank, Gleitzeit, vergessener Feierabend, Korrekturen) und vergleicht Verlauf, Auswertung, Konto und Nachweis mit eigener Rechnung. Nach größeren Änderungen laufen lassen (`npm run build && npx vite preview --port 4173`, dann `node scripts/e2e/monatstest.cjs`).
- Commit-Nachrichten auf Deutsch. Jede sichtbare Änderung hebt die Version in `package.json` und `package-lock.json`.
- Code: Fachbegriffe deutsch wie im Datenmodell (`abschnitte`, `sitzungen`, `tagessollMin`), Kommentare deutsch.
- Keine schweren UI-Bibliotheken. Icons als Inline-SVG (Strich 1,6).

## Stand (02.12.2026, früh)

- **Version 0.21.0:** Offene Zeit verteilen. **0.20.1:** Uhrzeit tippen: der Doppelpunkt wird beim Weitertippen neu gesetzt (1210 → 12:10). **0.20.0:** Interne Leistung auch von – bis eintragen, Hinweis zum Korrigieren im Ablauf. **0.19.1:** „Gebucht“ steht im Verlauf über dem Ablauf; ein laufendes Ticket zählt beim Runden nur ganze Minuten. **0.19.0:** Interne Leistung auch mit Dauer eintragen. **0.18.1:** Arten interner Leistung als Kacheln in zwei Spalten, nach dem Alphabet. **0.18.0:** Leistungen auf 5 Minuten aufgerundet, Arten interner Leistung von Diamant. **Davor 0.17.x.** Jetzt in der Mitte der Leiste (0.17.2). Datum tippen repariert (0.17.1). Stundennachweis als PDF, Tastatur bleibt offen (0.17.0). Design wie Henoch und Streiter, Zeiten tippen (0.16.0). Halbe Tage und Urlaub im Kalender (0.15.0). Davor Phase 1 und über Nacht auf Andreas' Wünsche hin erweitert: Bibelvers des Tages vor Arbeitsbeginn statt Prognose (acht Verse, Luther 1912, in der Action Wort für Wort geprüft); **interne Leistung** neben Tickets (`Ticket.art = 'intern'`, Arten als `Kategorie.bereich = 'intern'`: Besprechung, Schulung, Dokumentation); **Arbeitsort nachträglich umschalten** (Verlauf und Karte „Arbeitstag“); **Auswertung Tag · Woche · Monat · Jahr** mit „Wofür“ (Tickets, interne Leistung, Sonstiges); Verlauf als Wochenkarten und Ablauf mit Zeitlinie; „Heute“ kompakt auf Jetzt; Urlaub, krank, Gleitzeit auch im Voraus; Ticket-Kennzahlen je Zeitraum (Erstlösung, Ø je Kategorie, längste); Stundennachweis auch als CSV für Excel; Tastenkürzel am PC (Leertaste, T, I, F, Esc); „Typisch“-Zeile am Ticket (Median der letzten 50 der Kategorie, ab fünf).
- Orientiert an führenden Apps (Toggl: Einträge nach Tagen mit Summen, Timer mit Liste; Clockodo: nur Tage mit Soll, Zeiten der letzten Tage neben der Stoppuhr; clockin/Personio: ein Tipp zum Stempeln, Abwesenheiten, Zeitkonten). Gestaltung modern und minimalistisch im Henoch-Design.
- **Geprüft:** 112 Unit-Tests, Dezembertest, Monatstest (`scripts/e2e/monatstest.cjs`, November 2026, alle Werte stimmen), Bürotag, Randfälle, PC (1366/1920), ein Jahr Testdaten (schnell), axe WCAG 2 AA hell und dunkel auf allen Seiten ohne Befund.
- **Veröffentlicht** unter https://cft5v9c8yf-stack.github.io/takt/ (Repository „takt“, öffentlich, Pages über Actions; die Action baut für `/<Name des Repositorys>/`). Netzfreigaben für github.io und die Seiten der Vergleichs-Apps sind in Andreas' Standard-Umgebung eingetragen.
- **Offen: Umbenennen des Repositorys in „stundenbuch“** – nur vor echter Nutzung sinnvoll (iOS trennt den Speicher der Home-Bildschirm-App je Adresse). Sonst bleibt `/takt/`; in der App heißt sie trotzdem „Stundenbuch“.
- **Phase 2** (Auftrag Abschnitt 8): erledigt sind Auswertung Monat und Tickets (als Karten je Zeitraum), „Typisch“-Linie, CSV-Export und Tastenkürzel; offen sind Aktions-Adressen (`?aktion=…`), Freitags-Fazit und Erinnerungen.
