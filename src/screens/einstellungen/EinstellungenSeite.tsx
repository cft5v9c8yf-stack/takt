import { useRef, useState, type ReactNode } from 'react';
import { backupSichern } from '../../app/backup';
import { href } from '../../app/route';
import { useStempel } from '../../app/Stempel';
import { ersetzeAlleDaten, initialisiere, speichereEinstellungen } from '../../daten/aktionen';
import { db, neueId } from '../../daten/db';
import type { Grunddaten } from '../../daten/hooks';
import { pruefeBackup, type Backup, type Vorschau } from '../../logik/backup';
import { aktuelleRegel, dauerFeld, gueltigesMuster, leseDauer, setzeSollRegel } from '../../logik/einstellungen';
import { passtMuster } from '../../logik/tickets';
import { kategorienFuer } from '../../logik/taetigkeit';
import { STANDARD_HALBE_TAGE } from '../../logik/standard';
import type { Darstellung, Einstellungen, Kategorie, Ort } from '../../logik/typen';
import {
  datumVon,
  formatUhrzeit,
  kurzesDatum,
  monatTitel,
  monatVon,
  plusMonate,
  plusTage,
  wochentagKurzNr,
  wochentageText,
  wochentagNameNr,
} from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { IconZurueck } from '../../ui/Icons';

const speichere = (teil: Partial<Einstellungen>) => speichereEinstellungen(teil).catch((e) => console.error(e));

function Abschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section className="einst-abschnitt">
      <h2 className="abschnitt-titel">{titel}</h2>
      <div className="karte stapel">{children}</div>
    </section>
  );
}

export function EinstellungenSeite({ g }: { g: Grunddaten }) {
  const e = g.einst;
  const heute = datumVon(Date.now());
  return (
    <>
      <div className="seite-kopf">
        <a className="textknopf links" href={href({ seite: 'jetzt' })}>
          <IconZurueck groesse={20} /> Jetzt
        </a>
      </div>
      <h1 className="ueberschrift">Einstellungen</h1>

      <Abschnitt titel="Du">
        <label className="feld">
          <span>Dein Name für die Begrüßung und den Stundennachweis</span>
          <input className="eingabe" value={e.name} onChange={(x) => speichere({ name: x.target.value })} autoComplete="name" />
        </label>
      </Abschnitt>

      <Arbeitszeit e={e} heute={heute} />
      <Arbeitsort e={e} heute={heute} />
      <Pausen e={e} />
      <Konto e={e} />
      <Kategorien kategorien={g.kategorien} bereich="ticket" />
      <Kategorien kategorien={g.kategorien} bereich="intern" />
      <Muster e={e} />

      <Abschnitt titel="Darstellung">
        <div className="umschalter" role="group" aria-label="Darstellung">
          {(
            [
              ['system', 'wie das Gerät'],
              ['hell', 'hell'],
              ['dunkel', 'dunkel'],
            ] as [Darstellung, string][]
          ).map(([d, text]) => (
            <button key={d} type="button" aria-pressed={e.darstellung === d} onClick={() => speichere({ darstellung: d })}>
              {text}
            </button>
          ))}
        </div>
      </Abschnitt>

      <Daten e={e} heute={heute} />

      <section className="einst-abschnitt ueber">
        <h2 className="abschnitt-titel">Über das Stundenbuch</h2>
        <blockquote className="leitvers">
          <p>„Alles, was ihr tut, das tut von Herzen als dem HERRN und nicht den Menschen“</p>
          <cite>Kolosser 3,23</cite>
        </blockquote>
        <p className="neben klein">
          Version {__APP_VERSION__}. Alle Daten liegen nur auf diesem Gerät. Es gibt kein Konto, keine Cloud und kein Tracking.
        </p>
      </section>
    </>
  );
}

// ------------------------------------------------------------------ Arbeitszeit

function Arbeitszeit({ e, heute }: { e: Einstellungen; heute: string }) {
  const regel = aktuelleRegel(e.sollRegeln, heute);
  const [soll, setSoll] = useState(dauerFeld(regel.tagessollMin));
  const [tage, setTage] = useState<number[]>(regel.arbeitstage);
  const [ab, setAb] = useState(heute);
  const [fehler, setFehler] = useState<string | null>(null);
  const { melden } = useStempel();
  const sollMin = leseDauer(soll);
  const geaendert = sollMin !== regel.tagessollMin || [...tage].sort().join() !== [...regel.arbeitstage].sort().join();
  // Die übrigen Regeln: frühere und schon geplante.
  const frueher = e.sollRegeln.filter((r) => r.ab !== regel.ab).sort((a, b) => b.ab.localeCompare(a.ab));

  const speichern = async () => {
    if (sollMin === null || sollMin <= 0 || sollMin > 24 * 60) return setFehler('Gib das Tagessoll als Stunden:Minuten ein, z. B. 8:00.');
    if (tage.length === 0) return setFehler('Wähle mindestens einen Arbeitstag.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ab)) return setFehler('Wähle, ab welchem Tag die neue Arbeitszeit gilt.');
    await speichere({ sollRegeln: setzeSollRegel(e.sollRegeln, { ab, tagessollMin: sollMin, arbeitstage: [...tage].sort() }) });
    setFehler(null);
    melden(`Neue Arbeitszeit gilt ab ${kurzesDatum(ab)}.`);
  };

  return (
    <Abschnitt titel="Arbeitszeit">
      <label className="feld">
        <span>Tagessoll in Stunden:Minuten</span>
        <input className="eingabe zahl kurz" inputMode="numeric" value={soll} onChange={(x) => setSoll(x.target.value)} />
      </label>
      <div>
        <p className="feld-titel">Arbeitstage</p>
        <div className="chips umbrechend" role="group" aria-label="Arbeitstage">
          {[1, 2, 3, 4, 5, 6, 7].map((w) => (
            <button
              key={w}
              type="button"
              className="chip"
              aria-pressed={tage.includes(w)}
              onClick={() => setTage(tage.includes(w) ? tage.filter((x) => x !== w) : [...tage, w])}
              aria-label={wochentagNameNr(w)}
            >
              {wochentagKurzNr(w)}
            </button>
          ))}
        </div>
      </div>
      {geaendert && (
        <>
          <label className="feld">
            <span>Ab wann gilt das?</span>
            <input className="eingabe" type="date" value={ab} onChange={(x) => setAb(x.target.value)} />
          </label>
          <p className="neben klein">Tage davor rechnen weiter mit der bisherigen Arbeitszeit. So ändern sich alte Salden nicht.</p>
          {fehler && <p className="fehler">{fehler}</p>}
          <button type="button" className="knopf knopf-haupt" onClick={speichern}>
            Neue Arbeitszeit speichern
          </button>
        </>
      )}
      {frueher.length > 0 && (
        <ul className="regel-liste neben klein">
          {frueher.map((r) => {
            // Bis zum Tag vor der nächsten Regel; künftige Regeln heißen „ab …“.
            const naechste = [...e.sollRegeln].sort((x, y) => x.ab.localeCompare(y.ab)).find((x) => x.ab > r.ab);
            const zeitraum =
              r.ab > heute
                ? `Ab ${kurzesDatum(r.ab)} (geplant)`
                : r.ab === '2000-01-01'
                  ? `Bis ${kurzesDatum(plusTage(naechste!.ab, -1))}`
                  : `${kurzesDatum(r.ab)} bis ${kurzesDatum(plusTage(naechste!.ab, -1))}`;
            return (
              <li key={r.ab}>
                {zeitraum}: {dauerFeld(r.tagessollMin)} h an {wochentageText(r.arbeitstage)}
              </li>
            );
          })}
        </ul>
      )}
      <label className="haken">
        <input
          type="checkbox"
          checked={(e.halbeFreieTage ?? STANDARD_HALBE_TAGE).length > 0}
          onChange={(x) => speichere({ halbeFreieTage: x.target.checked ? [...STANDARD_HALBE_TAGE] : [] })}
        />
        <span>Heiligabend und Silvester sind halbe Arbeitstage. Urlaub zählt dort nur einen halben Tag.</span>
      </label>
    </Abschnitt>
  );
}

function Arbeitsort({ e, heute }: { e: Einstellungen; heute: string }) {
  const tage = aktuelleRegel(e.sollRegeln, heute).arbeitstage;
  return (
    <Abschnitt titel="Arbeitsort">
      <p className="neben klein">So ist der Arbeitsort morgens vorausgewählt. Du kannst ihn jeden Tag umschalten.</p>
      {tage.map((w) => (
        <div key={w} className="ort-zeile">
          <span>{wochentagNameNr(w)}</span>
          <div className="umschalter" role="group" aria-label={`Arbeitsort am ${wochentagNameNr(w)}`}>
            {(['homeoffice', 'buero'] as Ort[]).map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={(e.ortJeWochentag[w] ?? 'homeoffice') === o}
                onClick={() => speichere({ ortJeWochentag: { ...e.ortJeWochentag, [w]: o } })}
              >
                {o === 'homeoffice' ? 'Homeoffice' : 'Büro'}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Abschnitt>
  );
}

// ------------------------------------------------------------------ Pausen

function DauerFeld({ label, min, onSpeichern, erlaubtNegativ }: { label: string; min: number; onSpeichern: (m: number) => void; erlaubtNegativ?: boolean }) {
  const [text, setText] = useState(dauerFeld(min));
  const wert = leseDauer(text);
  const ok = wert !== null && (erlaubtNegativ || wert >= 0);
  return (
    <label className="feld">
      <span>{label}</span>
      <input
        className="eingabe zahl kurz"
        inputMode="text"
        value={text}
        aria-invalid={!ok}
        onChange={(x) => setText(x.target.value)}
        onBlur={() => (ok ? onSpeichern(wert!) : setText(dauerFeld(min)))}
      />
    </label>
  );
}

function Pausen({ e }: { e: Einstellungen }) {
  const regeln = [...e.pausenregeln].sort((a, b) => a.abMin - b.abMin);
  return (
    <Abschnitt titel="Pausen und Höchstarbeitszeit">
      <p className="neben klein">Nach dem Arbeitszeitgesetz. Pausen unter 15 Minuten zählen nicht zur Pflichtpause.</p>
      {regeln.map((r, i) => (
        <div key={i} className="zeitpaar">
          <DauerFeld
            label="Nach mehr als"
            min={r.abMin}
            onSpeichern={(m) => speichere({ pausenregeln: regeln.map((x, j) => (j === i ? { ...x, abMin: m } : x)) })}
          />
          <DauerFeld
            label="Pflichtpause"
            min={r.pauseMin}
            onSpeichern={(m) => speichere({ pausenregeln: regeln.map((x, j) => (j === i ? { ...x, pauseMin: m } : x)) })}
          />
        </div>
      ))}
      <DauerFeld label="Höchstarbeitszeit am Tag" min={e.hoechstMin} onSpeichern={(m) => speichere({ hoechstMin: m })} />
    </Abschnitt>
  );
}

function Konto({ e }: { e: Einstellungen }) {
  return (
    <Abschnitt titel="Überstundenkonto">
      <label className="feld">
        <span>Das Konto beginnt am</span>
        <input
          className="eingabe"
          type="date"
          value={e.kontoStart}
          onChange={(x) => x.target.value && speichere({ kontoStart: x.target.value })}
        />
      </label>
      <DauerFeld
        label="Stand am Anfang, z. B. +12:30 oder -2:00"
        min={e.kontoStartsaldoMin}
        erlaubtNegativ
        onSpeichern={(m) => speichere({ kontoStartsaldoMin: m })}
      />
      <p className="neben klein">Ab diesem Tag zählt jeder Arbeitstag. Tage ohne Eintrag zählen mit vollem Soll.</p>
    </Abschnitt>
  );
}

// ------------------------------------------------------------------ Kategorien

function Kategorien({ kategorien: alle, bereich }: { kategorien: Kategorie[]; bereich: 'ticket' | 'intern' }) {
  const [neu, setNeu] = useState('');
  const kategorien = kategorienFuer(alle, bereich);
  const aktive = kategorien.filter((k) => !k.archiviert).sort((a, b) => a.reihenfolge - b.reihenfolge);
  const archiv = kategorien.filter((k) => k.archiviert);

  const verschieben = async (i: number, richtung: -1 | 1) => {
    const a = aktive[i]!;
    const b = aktive[i + richtung];
    if (!b) return;
    await db.kategorien.bulkPut([
      { ...a, reihenfolge: b.reihenfolge },
      { ...b, reihenfolge: a.reihenfolge },
    ]);
  };
  const anlegen = async () => {
    const name = neu.trim();
    if (!name) return;
    const max = Math.max(-1, ...kategorien.map((k) => k.reihenfolge));
    await db.kategorien.put({
      id: neueId(),
      name,
      reihenfolge: max + 1,
      archiviert: false,
      ...(bereich === 'intern' ? { bereich: 'intern' as const } : {}),
    });
    setNeu('');
  };

  return (
    <Abschnitt titel={bereich === 'intern' ? 'Arten interner Leistung' : 'Kategorien für Tickets'}>
      <ul className="kategorie-liste">
        {aktive.map((k, i) => (
          <li key={k.id}>
            <input
              className="eingabe"
              defaultValue={k.name}
              aria-label="Name der Kategorie"
              onBlur={(x) => x.target.value.trim() && x.target.value.trim() !== k.name && db.kategorien.put({ ...k, name: x.target.value.trim() })}
            />
            <button type="button" className="icon-knopf" disabled={i === 0} onClick={() => verschieben(i, -1)} aria-label={`${k.name} nach oben`}>
              ↑
            </button>
            <button
              type="button"
              className="icon-knopf"
              disabled={i === aktive.length - 1}
              onClick={() => verschieben(i, 1)}
              aria-label={`${k.name} nach unten`}
            >
              ↓
            </button>
            <button type="button" className="textknopf gedaempft" onClick={() => db.kategorien.put({ ...k, archiviert: true })}>
              Archivieren
            </button>
          </li>
        ))}
      </ul>
      <div className="neu-zeile">
        <input
          className="eingabe"
          value={neu}
          placeholder={bereich === 'intern' ? 'Neue Art, z. B. Einarbeitung' : 'Neue Kategorie'}
          onChange={(x) => setNeu(x.target.value)}
          onKeyDown={(x) => x.key === 'Enter' && anlegen()}
        />
        <button type="button" className="knopf knopf-klein" onClick={anlegen} disabled={!neu.trim()}>
          Anlegen
        </button>
      </div>
      {archiv.length > 0 && (
        <div>
          <p className="feld-titel">Archiviert</p>
          <div className="chips umbrechend">
            {archiv.map((k) => (
              <button
                key={k.id}
                type="button"
                className="chip"
                onClick={() => db.kategorien.put({ ...k, archiviert: false })}
                aria-label={`${k.name} wiederherstellen`}
              >
                {k.name} zurückholen
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="neben klein">Archivierte Kategorien bleiben an alten Tickets stehen, werden aber nicht mehr angeboten.</p>
    </Abschnitt>
  );
}

function Muster({ e }: { e: Einstellungen }) {
  const [muster, setMuster] = useState(e.ticketMuster);
  const [probe, setProbe] = useState('48227');
  const ok = gueltigesMuster(muster);
  return (
    <Abschnitt titel="Ticketnummern">
      <label className="feld">
        <span>Muster als regulärer Ausdruck. Voreingestellt sind 4 bis 8 Ziffern.</span>
        <input
          className="eingabe zahl"
          value={muster}
          spellCheck={false}
          autoCapitalize="off"
          aria-invalid={!ok}
          onChange={(x) => setMuster(x.target.value)}
          onBlur={() => (ok ? speichere({ ticketMuster: muster }) : setMuster(e.ticketMuster))}
        />
      </label>
      {!ok && <p className="fehler">Das Muster ist ungültig und wird nicht gespeichert.</p>}
      <label className="feld">
        <span>Ausprobieren</span>
        <input className="eingabe zahl" value={probe} onChange={(x) => setProbe(x.target.value)} />
      </label>
      <p className="neben klein">{ok && passtMuster(probe.trim(), muster) ? 'Passt. Das wird als Ticketnummer erkannt.' : 'Das wäre keine Ticketnummer.'}</p>
      <button type="button" className="textknopf links" onClick={() => { setMuster('^\\d{4,8}$'); speichere({ ticketMuster: '^\\d{4,8}$' }); }}>
        Auf Standard zurücksetzen
      </button>
    </Abschnitt>
  );
}

// ------------------------------------------------------------------ Daten

function Daten({ e, heute }: { e: Einstellungen; heute: string }) {
  const { melden } = useStempel();
  const datei = useRef<HTMLInputElement>(null);
  const [import_, setImport] = useState<{ backup: Backup; vorschau: Vorschau } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [monat, setMonat] = useState(() => monatVon(plusTage(heute, -10)));

  const letztes = e.letztesBackup
    ? `${kurzesDatum(datumVon(Date.parse(e.letztesBackup)))}, ${formatUhrzeit(Date.parse(e.letztesBackup))} Uhr`
    : 'noch nie';

  const lesen = async (f: File | undefined) => {
    setFehler(null);
    if (!f) return;
    try {
      const r = pruefeBackup(JSON.parse(await f.text()));
      if (!r.ok) return setFehler(r.fehler);
      setImport({ backup: r.backup, vorschau: r.vorschau });
    } catch {
      setFehler('Die Datei lässt sich nicht lesen. Ist es eine JSON-Sicherung?');
    } finally {
      if (datei.current) datei.current.value = '';
    }
  };

  const monate = Array.from({ length: 13 }, (_, i) => plusMonate(monatVon(heute), -i));

  return (
    <Abschnitt titel="Daten">
      <p>
        Letztes Backup: <strong>{letztes}</strong>
      </p>
      <button
        type="button"
        className="knopf knopf-haupt"
        onClick={async () => {
          try {
            if (await backupSichern()) melden('Backup gesichert.');
          } catch (x) {
            console.error(x);
            melden('Das Backup ließ sich nicht sichern.');
          }
        }}
      >
        Backup sichern
      </button>
      <button type="button" className="knopf" onClick={() => datei.current?.click()}>
        Backup einspielen …
      </button>
      <input ref={datei} type="file" accept="application/json,.json" hidden onChange={(x) => lesen(x.target.files?.[0])} />
      {fehler && <p className="fehler">{fehler}</p>}
      <label className="haken">
        <input type="checkbox" checked={e.erinnerungen.backup} onChange={(x) => speichere({ erinnerungen: { ...e.erinnerungen, backup: x.target.checked } })} />
        <span>Freitags an das Backup erinnern</span>
      </label>

      <div className="trenner" />
      <div className="nachweis-wahl">
        <label className="feld">
          <span>Stundennachweis</span>
          <select className="eingabe" value={monat} onChange={(x) => setMonat(x.target.value)}>
            {monate.map((m) => (
              <option key={m} value={m}>
                {monatTitel(m)}
              </option>
            ))}
          </select>
        </label>
        <a className="knopf" href={href({ seite: 'nachweis', monat })}>
          Ansehen und drucken
        </a>
      </div>
      <a className="textknopf links" href={href({ seite: 'protokoll' })}>
        Änderungsprotokoll ansehen
      </a>

      {import_ && (
        <Blatt titel="Backup einspielen" onSchliessen={() => setImport(null)}>
          <div className="stapel">
            <p>
              Diese Sicherung ist vom {kurzesDatum(datumVon(Date.parse(import_.vorschau.exportiertAm)))}. Sie enthält{' '}
              {import_.vorschau.tage} Tage
              {import_.vorschau.vonDatum ? ` (${kurzesDatum(import_.vorschau.vonDatum)} bis ${kurzesDatum(import_.vorschau.bisDatum!)})` : ''},{' '}
              {import_.vorschau.abschnitte} Zeitabschnitte, {import_.vorschau.tickets} Tickets und{' '}
              {import_.vorschau.aenderungen === 1 ? 'einen Eintrag' : `${import_.vorschau.aenderungen} Einträge`} im
              Änderungsprotokoll.
            </p>
            <p className="hinweis">
              Alles, was jetzt auf diesem Gerät gespeichert ist, wird durch die Sicherung ersetzt. Sichere vorher dein aktuelles
              Backup, wenn du es noch brauchst.
            </p>
            <button
              type="button"
              className="knopf knopf-warnung"
              onClick={async () => {
                try {
                  await ersetzeAlleDaten(import_.backup.daten);
                  // Ältere Sicherungen kennen noch keine interne Leistung: gleich ergänzen.
                  await initialisiere();
                  setImport(null);
                  melden('Backup eingespielt. Alle Daten stammen jetzt aus der Sicherung.');
                } catch (x) {
                  console.error(x);
                  setFehler('Das Einspielen ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.');
                  setImport(null);
                }
              }}
            >
              Alle Daten ersetzen
            </button>
          </div>
        </Blatt>
      )}
    </Abschnitt>
  );
}
