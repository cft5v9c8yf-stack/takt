# Auftrag: Zeiterfassungs-App „Takt“ (PWA) – erste Version

*Auftrag von Andreas, 01.12.2026, wortgetreu. Spätere Entscheidungen stehen in `CLAUDE.md`. Die App heißt seit dem 01.12.2026 „Stundenbuch“; „Takt“ war der Arbeitstitel.*

Du baust für mich, Andreas, eine minimalistische Zeiterfassungs-App für meine Arbeit als Support Agent bei der Diamant Software. Lies diesen Auftrag ganz, bevor du anfängst. Zeig mir dann zuerst deinen Umsetzungsplan (Dateistruktur, Schritte) und warte auf mein Okay. Danach setzt du Schritt für Schritt um und machst nach jedem Schritt einen Commit mit einer deutschen Commit-Nachricht.

## 1. Rahmen

- Ich arbeite nur mit dir (Claude Code) über GitHub, ohne lokale Installation von Git oder Node.js. Alles muss im Repository laufen und über GitHub Actions gebaut und auf GitHub Pages veröffentlicht werden.
- Ich nutze die App auf dem iPhone (als Web-App auf dem Home-Bildschirm) und am Windows-PC im Browser.
- 40-Stunden-Woche, Mo–Fr, **8 Stunden netto pro Tag** (Pausen kommen obendrauf).
- Bei Diamant gibt es **keine offizielle Zeiterfassung**. Die App ist mein einziger Arbeitszeitnachweis. Daten dürfen nie verloren gehen, und jede Korrektur muss nachvollziehbar sein.
- Alle Texte in der App sind deutsch und duzen mich.
- Datenschutz: keine Cloud, kein Konto, kein Tracking. Es werden nur Ticketnummern gespeichert, keine Kundendaten.

## 2. Technik

- React + Vite + TypeScript.
- Speicherung in IndexedDB über **Dexie** (mit Versionierung des Schemas für spätere Migrationen).
- PWA über `vite-plugin-pwa`: Manifest, Service Worker, vollständig offline nutzbar, installierbar auf dem iPhone.
- Schriften lokal einbinden (z. B. `@fontsource/literata` und `@fontsource/source-sans-3`), damit sie offline funktionieren.
- Deployment: GitHub Action, die bei jedem Push auf `main` baut und auf GitHub Pages veröffentlicht. `base` in der Vite-Konfiguration passend zum Repository-Namen setzen.
- Tests mit **Vitest** für die gesamte Rechenlogik (siehe Abschnitt 7).
- Keine schweren UI-Bibliotheken. Eigene, schlanke Komponenten. Icons als Inline-SVG mit Linien (stroke 1,6), keine Emojis.
- Rechenlogik strikt getrennt von der Oberfläche (`src/logik/…` als reine Funktionen), damit sie testbar ist.

## 3. Design (Henoch-Design)

Die App folgt der Gestaltung meiner App Henoch: ruhig, papierartig, viel Weißraum, Serifenschrift für Zahlen und Überschriften.

**Farben hell (Standard):**
| Token | Hex | Verwendung |
| --- | --- | --- |
| paper | #f6f4ef | Hintergrund |
| sheet | #ebe7df | Karten, Kacheln, Ziffernblock |
| ink | #1d2330 | Text, Hauptknopf |
| muted | #636a76 | Nebentexte, Beschriftungen |
| rule | #ddd8ce | Linien, Ränder, leere Balken |
| rubric | #8c2f2f | Soll-Linie, „jetzt“-Markierung, Warnungen |
| gold (Text) | #7f6200 | Kicker-Zeilen, positive Salden |
| sun | #c49c00 | Ticket-Zustand, Ticket-Balken |
| accent | #2e4057 | Arbeitszeit-Balken, Links |

**Farben dunkel** (folgt `prefers-color-scheme`, zusätzlich in den Einstellungen umschaltbar): paper #131a26, sheet #1b2432, ink #e8e3d8, muted #9aa2af, rule #2c3748, rubric #e07a6e, gold #e0b93a, sun #d9ae00. Für accent eine hellere Variante wählen, die auf #131a26 mindestens 4,5:1 Kontrast hat.

**Typografie:**
- Literata: Zeitanzeigen, Überschriften, große Kennzahlen. Immer `font-variant-numeric: tabular-nums`, damit Ziffern nicht springen.
- Source Sans 3: alles andere.
- Kicker-Zeilen (z. B. „DIENSTAG · 1. DEZEMBER“): Source Sans 3, 600, 12 px, Versalien, `letter-spacing: 0.18em`, Farbe gold.
- Abschnittsbeschriftungen („RUHEND“, „ABLAUF“): wie Kicker, aber in muted.

**Formen und Bedienung:**
- Radien: Knöpfe 14 px, Karten 16 px, Chips 20 px (Pillenform).
- Hauptknopf: 56 px hoch, Hintergrund ink, Text paper, 17 px, 600. Nebenknopf: 56 px, 1,5 px Rand in ink, transparent.
- Touch-Ziele mindestens 44 px. Keine Schatten, keine Verläufe (Ausnahme: Weg-Motiv).
- Zustandsfarben: Arbeit = accent, Ticket = sun, Pause = muted bzw. leerer Balken mit rule-Rand, Feierabend = muted.
- Kurze Vibration (`navigator.vibrate`, falls verfügbar) bei jeder Stempel-Aktion.
- Nach jeder Stempel-Aktion 5 Sekunden lang eine Leiste „Rückgängig“ unten einblenden.

**Henoch-Motiv:** Auf dem Startbildschirm vor Arbeitsbeginn steht das Henoch-Bild: eine Horizontlinie, darauf eine halbe Sonne (sun) mit drei konzentrischen Bogenringen (rule), darunter ein perspektivischer Weg, der zur Sonne führt. Als Inline-SVG umsetzen, Farben aus den Tokens.

## 4. Zustände und Bedienlogik

Die App kennt genau vier Zustände: **Feierabend**, **Arbeit**, **Ticket läuft**, **Pause**.

| Von | Aktion | Nach | Wirkung |
| --- | --- | --- | --- |
| Feierabend | Arbeit beginnen | Arbeit | Neuer Arbeitsabschnitt beginnt |
| Arbeit | Pause | Pause | Arbeitsabschnitt endet, Pausenabschnitt beginnt |
| Pause | Weiter | Arbeit bzw. Ticket | Pause endet; lief vorher ein Ticket, beginnt automatisch eine neue Sitzung dieses Tickets |
| Arbeit | Ticket starten | Ticket läuft | Neue Sitzung des Tickets beginnt |
| Ticket läuft | Ticket fertig + Ergebnis | Arbeit | Sitzung endet, Ticket wird abgeschlossen |
| Ticket läuft | Anderes Ticket starten | Ticket läuft | Altes Ticket ruht (Sitzung endet), neues startet |
| Ticket läuft | Pause | Pause | Sitzung endet, Ticket merkt sich „vor der Pause aktiv“ |
| Arbeit / Ticket | Feierabend | Feierabend | Alle offenen Abschnitte und Sitzungen enden; ein laufendes Ticket ruht, es wird nicht abgeschlossen |
| Feierabend | Ticket starten | Ticket läuft | Stempelt automatisch ein |

Regeln:
- Es läuft immer höchstens ein Ticket.
- Ticket-Zeit ist Teil der Arbeitszeit, nie zusätzlich. Arbeitszeit ohne Ticket zählt als „Sonstiges“.
- Wird eine bereits bekannte Ticketnummer eingegeben, wird das bestehende Ticket fortgesetzt (neue Sitzung, Status wieder „offen“), auch wenn es abgeschlossen war.
- Ergebnisse beim Beenden: „gelöst“, „weitergeleitet“, „wartet auf Kunde“.
- Alle Zeiten werden als Zeitstempel gespeichert. Laufende Anzeigen werden jede Sekunde aus den Zeitstempeln neu berechnet, nie hochgezählt. So stimmt alles, auch wenn die App geschlossen war oder das Handy schlief.
- Zustand beim Öffnen der App immer aus der Datenbank ableiten (offener Abschnitt / offene Sitzung).

## 5. Screens

Navigation: Leiste unten mit drei Reitern **Jetzt**, **Verlauf**, **Auswertung** (Icons: halbe Sonne über Horizont, drei Linien, Balken). Einstellungen über ein Zahnrad oben rechts auf „Jetzt“.

### 5.1 Jetzt – vor Arbeitsbeginn (Zustand Feierabend)
- Kicker mit Wochentag und Datum.
- Überschrift (Literata, 34 px): „Guten Morgen, Andreas.“ bzw. passend zur Tageszeit („Guten Tag“, „Guten Abend“). Name aus den Einstellungen.
- Satz: „Beginnst du jetzt, ist dein Soll mit 30 min Pause um 16:00 erreicht.“ (live berechnet).
- Henoch-Motiv.
- Umschalter Arbeitsort: Homeoffice | Büro. Vorbelegung pro Wochentag aus den Einstellungen (z. B. Donnerstag = Büro).
- Hauptknopf „Arbeit beginnen“.
- Zeile: „Diese Woche: 8:12 von 40:00 h · Saldo +0:12“.

### 5.2 Jetzt – während der Arbeit
- Kicker mit Datum, darunter Zustandspunkt + Zustand in Versalien („ARBEIT“, „TICKET LÄUFT“, „PAUSE“).
- Bei Ticket: Überschrift „Ticket 48213“, darunter „Kategorie · Stichwort“.
- Große Zeitanzeige (Literata, 72 px): bei Ticket die Zeit der laufenden Ticketsitzung inkl. früherer Sitzungen dieses Tickets, sonst die Netto-Arbeitszeit des Tages, in der Pause die laufende Pausendauer.
- **„Typisch“-Linie** (nur bei Ticket, wenn die Kategorie mindestens 5 abgeschlossene Tickets hat): schmaler Balken mit Markierung beim Median der Kategorie, Text „Typisch für Bedienung: 14 min“. Ist das Ticket länger, wird der Balken voll und der Text ergänzt „· heute länger“.
- Knöpfe je nach Zustand: Arbeit → „+ Ticket“ (Haupt) und „Pause“. Ticket → „Ticket fertig“ (Haupt) und „Pause“, darunter der Link „+ Anderes Ticket starten“. Pause → „Weiter“ (Haupt).
- Karte „ARBEITSTAG“: Netto „5:12 von 8:00 h“, Fortschrittsbalken (accent), „Soll erreicht um 16:11“, darunter drei Werte: Beginn, Pause, Woche (Saldo).
- Bereich „RUHEND“: Chips mit Ticketnummer und bisheriger Gesamtzeit; ein Tipp setzt das Ticket fort.
- Knopf „Feierabend“ als Textlink unten auf der Seite (bewusst weniger prominent als Pause, um Fehltipps zu vermeiden).
- Hinweisleiste in rubric, wenn die Pflichtpause fehlt (siehe 7.2).

### 5.3 Neues Ticket (Blatt von unten)
- Titel „Neues Ticket“, rechts „Abbrechen“.
- Vorschlag aus der Zwischenablage: Liest die App beim Öffnen (über `navigator.clipboard.readText`, nur nach Nutzeraktion und mit Fehlerbehandlung) eine Zeichenfolge, die wie eine Ticketnummer aussieht, erscheint ein Knopf mit gestricheltem sun-Rand: „Aus Zwischenablage: 48227 übernehmen“. Das Muster der Ticketnummer ist in den Einstellungen als regulärer Ausdruck hinterlegt (Standard: `^\d{4,8}$`).
- Eingabefeld für die Nummer (Literata, 44 px) mit eigenem Ziffernblock (3×4, Tasten in sheet, Löschtaste). Am PC zusätzlich normale Tastatureingabe.
- Unter der Nummer: Hinweis, wenn die Nummer schon existiert („Bekanntes Ticket – wird fortgesetzt, bisher 1:05“).
- Kategorie-Chips (eine wählbar, optional; die zuletzt genutzte vorausgewählt), horizontal scrollbar.
- Link „+ Stichwort hinzufügen“ öffnet ein einzeiliges Textfeld.
- Hauptknopf „Ticket starten“ mit sun-Punkt.

### 5.4 Ticket fertig (kleines Blatt)
- Drei große Ergebnis-Knöpfe: gelöst, weitergeleitet, wartet auf Kunde. Ein Tipp schließt das Blatt.

### 5.5 Verlauf
- Kopf mit Pfeilen für vorherigen/nächsten Tag und Datum als Kicker, Überschrift „Heute“ bzw. Wochentag.
- Drei Kennzahlen: Netto, Pause, Tickets.
- **Tages-Zeitleiste**: horizontaler Balken von 7:30 bis 16:30 (Bereich passt sich an, wenn früher begonnen oder später beendet wurde). Arbeit in accent, Tickets in sun darübergelegt, Pausen als Lücke mit rule-Rand, „jetzt“-Markierung in rubric, gestrichelte Linie bei der Soll-Uhrzeit. Legende darunter.
- Liste „ABLAUF“: Uhrzeit · Ereignis · Dauer (z. B. „7:45 · Ticket 48190 · Fehler · wartet · 1:05“).
- Tipp auf einen Eintrag: Bearbeiten-Blatt mit Zeitauswahl für Start und Ende, für Tickets auch Kategorie, Stichwort, Ergebnis. Löschen mit Bestätigung. Jede Änderung wird protokolliert (siehe 6).
- Knopf „Tag nachtragen“ und Wischgeste nach links auf einem Tag in der Tagesliste: Tagestyp setzen (Urlaub, krank, Gleitzeit-Abbau).
- Unter der Tagesansicht eine Liste der letzten Tage mit Netto und Saldo, neueste oben.

### 5.6 Auswertung
Oben Umschalter **Woche · Monat · Tickets**, darunter Pfeile zum Blättern und der Zeitraum als Kicker („KW 48 · 23.–27. NOVEMBER“).

**Woche**
- Gesamtstunden groß („40:30 von 40:00 h“), Saldo rechts in gold (negativ in rubric).
- Säulendiagramm Mo–Fr (Netto je Tag), Wert über jeder Säule, gestrichelte rubric-Linie bei 8:00 mit Beschriftung „Soll 8:00 h pro Tag“. Bürotage in sun, Homeoffice in accent; Urlaub/krank/Feiertag als hellgraue Säule mit Beschriftung.
- Karte „ÜBERSTUNDENKONTO“: laufender Gesamtsaldo seit Kontostart, Anzahl Arbeitstage.
- Drei Werte: Homeoffice-Tage, Bürotage, Ø Pause.

**Monat**
- Kalenderraster (Mo–So), jeder Tag als Feld mit Netto-Stunden; Hintergrund nach Saldo (über Soll: zartes gold, unter Soll: zartes rubric, frei: leer, Urlaub/krank/Feiertag: sheet mit Kürzel U/K/F).
- Darunter Summe, Soll, Saldo, Homeoffice-/Bürotage, Urlaubs- und Krankheitstage.

**Tickets**
- Vier Kacheln (2×2, sheet): Tickets gesamt + Ø pro Tag · Typisch (Median) + Ø · Erstlösung in % · Ticket-Anteil an der Arbeitszeit in % + Stunden.
- „Ø ZEIT JE KATEGORIE“: horizontale Balken, sortiert nach Ø-Zeit absteigend, mit Anzahl; längster Balken in sun, übrige in accent.
- „LÄNGSTE TICKETS“: Top 5 mit Nummer, Kategorie, Anzahl Sitzungen, Gesamtzeit.
- Optional unten: Verteilung nach Ergebnis (gelöst / weitergeleitet / wartet).

### 5.7 Einstellungen
- Name, Tagessoll (Standard 8:00), Arbeitstage (Standard Mo–Fr), Standard-Arbeitsort je Wochentag.
- Pausenregeln (Standard: 30 min ab 6 h, 45 min ab 9 h), Höchstarbeitszeit (Standard 10 h).
- Startdatum des Überstundenkontos, optional Startsaldo.
- Kategorien verwalten (anlegen, umbenennen, Reihenfolge, archivieren statt löschen).
- Muster für Ticketnummern.
- Erinnerungen einzeln an/aus (siehe 8).
- Darstellung: System / hell / dunkel.
- Daten: JSON-Backup exportieren, JSON importieren (mit Vorschau und Bestätigung), Änderungsprotokoll ansehen.

## 6. Datenmodell (Dexie)

```ts
Tag        { datum: string /* YYYY-MM-DD, PK */, typ: 'arbeit'|'urlaub'|'krank'|'feiertag'|'gleitzeit', ort: 'homeoffice'|'buero'|null, notiz?: string }
Abschnitt  { id: string, datum: string, art: 'arbeit'|'pause', start: string /* ISO */, ende: string|null }
Ticket     { id: string, nummer: string /* eindeutig */, stichwort?: string, kategorieId?: string, status: 'offen'|'ruht'|'abgeschlossen', ergebnis: 'geloest'|'weitergeleitet'|'wartet'|null, erstelltAm: string, vorPauseAktiv?: boolean }
Sitzung    { id: string, ticketId: string, start: string, ende: string|null }
Kategorie  { id: string, name: string, reihenfolge: number, archiviert: boolean }
Aenderung  { id: string, zeitpunkt: string, objekt: 'Tag'|'Abschnitt'|'Ticket'|'Sitzung', objektId: string, feld: string, alt: unknown, neu: unknown }
Einstellungen { id: 'standard', name: string, tagessollMin: number, arbeitstage: number[], ortJeWochentag: Record<number,'homeoffice'|'buero'>, pausenregeln: {abMin:number, pauseMin:number}[], hoechstMin: number, kontoStart: string, kontoStartsaldoMin: number, ticketMuster: string, erinnerungen: {...}, darstellung: 'system'|'hell'|'dunkel' }
```

- IDs mit `crypto.randomUUID()`.
- Summen, Salden und Statistiken werden **nie gespeichert**, sondern immer aus den Rohdaten berechnet.
- Jede Bearbeitung oder Löschung über die Oberfläche schreibt einen Eintrag in `Aenderung`. Normales Stempeln schreibt keinen.
- Einmal pro Woche (beim ersten Öffnen ab Freitag) dezent an ein JSON-Backup erinnern; Datum des letzten Backups in den Einstellungen anzeigen.
- `navigator.storage.persist()` beim ersten Start anfragen.

## 7. Rechenregeln

### 7.1 Grundwerte
- Netto eines Tages = Summe aller Arbeitsabschnitte (laufender Abschnitt bis jetzt).
- Pause eines Tages = Summe aller Pausenabschnitte.
- Soll eines Tages: Tagessoll an Arbeitstagen mit Typ „arbeit“ oder „gleitzeit“; 0 an freien Tagen, bei Urlaub, krank und Feiertag (diese gelten als erfüllt).
- Tagessaldo = Netto − Soll. Wochensaldo und Überstundenkonto = Summe der Tagessalden (+ Startsaldo).
- Zeiten immer als ganze Minuten anzeigen (H:MM), intern in Millisekunden rechnen.

### 7.2 Pflichtpause (Arbeitszeitgesetz)
- Nötige Pause bei Netto > 6 h: 30 min, bei Netto > 9 h: 45 min.
- Ist die nötige Pause für das erwartete Tagesende noch nicht genommen, zeigt „Jetzt“ ab 5:45 h Netto einen Hinweis: „Noch 30 min Pause nötig, bevor du 6 Stunden erreichst.“
- Warnung ab 9:45 h Netto: „Höchstarbeitszeit von 10 Stunden naht.“

### 7.3 Soll-Prognose
`sollErreichtUm = jetzt + max(0, Tagessoll − Netto) + fehlendePflichtpause`
- `fehlendePflichtpause = max(0, nötigePause(Tagessoll) − bisherigePause)`, solange keine Pause läuft.
- In der Pause: `jetzt + restliche Arbeitszeit + max(0, nötigePause − bisherigePause inkl. laufender)`.
- Ist das Soll erreicht: „Soll erreicht seit 16:04 · +0:12“.

### 7.4 Ticket-Kennzahlen
- Ticketzeit = Summe aller Sitzungen eines Tickets.
- Ø und Median je Zeitraum und Kategorie, nur über abgeschlossene Tickets.
- Erstlösung = Anteil der Tickets mit Ergebnis „gelöst“ und genau einer Sitzung.
- Ticket-Anteil = Summe der Sitzungszeiten im Zeitraum / Netto im Zeitraum.
- Wiederaufnahmen = Tickets mit mehr als einer Sitzung.

### 7.5 Feiertage NRW
In der App berechnen, ohne Internet: Neujahr, Karfreitag, Ostermontag, 1. Mai, Christi Himmelfahrt, Pfingstmontag, Fronleichnam, Tag der Deutschen Einheit, Allerheiligen, 1. und 2. Weihnachtstag. Ostersonntag über die Gaußsche Osterformel. Feiertage werden automatisch als Typ „feiertag“ behandelt, wenn an dem Tag nicht gestempelt wurde.

### 7.6 Sonderfälle
- **Vergessen auszustempeln:** Ist beim Öffnen noch ein Arbeitsabschnitt eines früheren Tages offen, erscheint zuerst ein Blatt: „Du warst gestern noch eingestempelt. Wann war Feierabend?“ mit Zeitauswahl (Vorschlag: Soll-Uhrzeit des Tages). Erst danach geht es normal weiter.
- Abschnitte über Mitternacht werden dem Tag ihres Beginns zugerechnet.
- Überlappende Abschnitte beim Bearbeiten verhindern (Fehlermeldung statt Speichern).
- Mehrere geöffnete Tabs: Änderungen über Dexie `liveQuery` überall sofort anzeigen.

**Tests (Vitest), mindestens:** Netto/Pause/Saldo eines Tages, Prognose mit und ohne genommene Pause, Pflichtpausen-Hinweis, Wochensaldo mit Urlaub und Feiertag, Feiertage NRW für 2026 und 2027, Median bei gerader und ungerader Anzahl, Erstlösungsquote, Abschnitt über Mitternacht.

## 8. Ausbaustufen

**Phase 1 (jetzt umsetzen, MVP):**
- Alle Zustände und Aktionen aus Abschnitt 4.
- Screens 5.1–5.5, Einstellungen (5.7) und aus 5.6 die Woche.
- Korrigieren, Nachtragen, Tagestypen, Änderungsprotokoll.
- **PDF-Stundennachweis**: eigene Druckansicht für einen Monat (DIN A4 hoch: Kopf mit Name, Monat; Tabelle Datum · Ort · Beginn · Ende · Pause · Netto · Soll · Saldo; Summen; Feld für Unterschrift), ausgelöst über `window.print()` mit Print-CSS.
- JSON-Backup und -Import, PWA, Offline, Dark Mode, Tests.

**Phase 2 (danach, nicht jetzt):**
- Auswertung Monat und Tickets komplett, CSV-Export für Excel.
- „Typisch“-Linie am Ticket-Timer.
- Aktions-Adressen für iOS-Kurzbefehle und Stream Deck: `?aktion=start`, `?aktion=pause`, `?aktion=weiter`, `?aktion=ende`, `?aktion=ticket&nr=48213&kategorie=Bedienung`. Aktion ausführen, kurz bestätigen, Parameter aus der URL entfernen.
- Tastaturkürzel am PC: Leertaste = Pause/Weiter, T = neues Ticket, F = Ticket fertig, Esc = Blatt schließen.
- Freitags-Fazit: beim letzten Ausstempeln der Woche eine Karte mit Wochenstunden, Saldo, Ticketanzahl, Median und längstem Ticket.
- Erinnerungen (Soll erreicht, Pflichtpause fehlt, um 9 Uhr noch nicht eingestempelt) über Notifications, soweit die PWA sie auf dem iPhone erlaubt; sonst als Hinweis in der App.

**Später:** Synchronisation zwischen iPhone und PC, Jahresübersicht.

Lege die Struktur in Phase 1 so an, dass Phase 2 ohne Umbau des Datenmodells möglich ist.

## 9. Abnahmekriterien für Phase 1

1. Ich kann auf dem iPhone die App zum Home-Bildschirm hinzufügen und sie startet ohne Internet.
2. Ein normaler Tag braucht genau vier Tipps: Arbeit beginnen, Pause, Weiter, Feierabend.
3. Ein Ticket starte ich mit „+ Ticket“, Nummer, „Ticket starten“; die Zeit läuft sichtbar und ruht automatisch in der Pause.
4. Schließe ich die App eine Stunde lang und öffne sie wieder, stimmen alle laufenden Zeiten.
5. Die Prognose „Soll erreicht um …“ stimmt bei 8 h netto und 30 min Pause auf die Minute.
6. Jede Korrektur erscheint im Änderungsprotokoll mit altem und neuem Wert.
7. Der PDF-Stundennachweis eines Monats passt auf DIN A4 und ist ohne Nacharbeit unterschreibbar.
8. Export und erneuter Import eines Backups ergibt exakt dieselben Daten.
9. Alle Tests laufen in der GitHub Action grün, bevor veröffentlicht wird.
10. Hell und dunkel sehen stimmig nach Henoch aus; alle Texte haben mindestens 4,5:1 Kontrast.

## 10. Arbeitsweise

- Zuerst Plan zeigen und auf mein Okay warten.
- Kleine, nachvollziehbare Commits mit deutschen Nachrichten.
- Nach jedem größeren Schritt kurz sagen, was ich auf der veröffentlichten Seite testen kann.
- Wenn etwas unklar ist oder eine Regel hier nicht reicht, frag mich, statt zu raten.
- Lege eine `README.md` an mit: Zweck der App, Bedienung in fünf Sätzen, Link zur veröffentlichten Seite, Hinweis zum Backup.

## Nachtrag (01.12.2026)

- „Ich möchte auch vergangene Tage eintragen“: Im Verlauf lassen sich beliebige vergangene Tage nachtragen (Beginn, Ende, Pausen, Ort oder Tagestyp).
