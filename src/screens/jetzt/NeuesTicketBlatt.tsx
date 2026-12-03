import { useEffect, useState } from 'react';
import { istTouch } from '../../app/zwischenablage';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten, type TicketLage } from '../../daten/hooks';
import { leseDauer } from '../../logik/eintragen';
import { kategorienFuer, leistungsartenSortiert, umbruchName } from '../../logik/taetigkeit';
import { nummerAusText, passtMuster, ticketZeit } from '../../logik/tickets';
import type { TaetigkeitArt } from '../../logik/typen';
import { formatDauer } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { ZeitFeld } from '../../ui/Felder';
import { Ziffernblock } from '../../ui/Ziffernblock';

/**
 * Neue Tätigkeit starten: ein Ticket mit Nummer oder eine interne Leistung
 * (Besprechung, Schulung …) ohne Nummer.
 */
export function NeuesTicketBlatt({
  g,
  lage,
  zwischenablage,
  start = 'ticket',
  onSchliessen,
  onStarten,
  onEintragen,
}: {
  g: Grunddaten;
  lage: TicketLage;
  /** Inhalt der Zwischenablage, gelesen beim Tipp auf „+ Ticket“. */
  zwischenablage: Promise<string | null> | null;
  start?: TaetigkeitArt;
  onSchliessen: () => void;
  onStarten: (art: TaetigkeitArt, nummer: string, kategorieId: string | null, stichwort: string) => void;
  /** Interne Leistung mit fester Dauer eintragen; gibt einen Satz zurück, wenn es nicht geht. */
  onEintragen: (
    kategorieId: string | null,
    stichwort: string,
    zeit: { minuten: number } | { von: string; bis: string },
  ) => Promise<string | null>;
}) {
  const jetzt = useUhr();
  const [art, setArt] = useState<TaetigkeitArt>(start);
  const [nummer, setNummer] = useState('');
  const [kategorieId, setKategorieId] = useState<string | null>(lage.letzteKategorieId ?? null);
  const [leistungsartId, setLeistungsartId] = useState<string | null>(
    kategorienFuer(g.kategorien, 'intern').find((k) => k.id === lage.letzteLeistungsartId && !k.archiviert)?.id ??
      kategorienFuer(g.kategorien, 'intern').find((k) => !k.archiviert)?.id ??
      null,
  );
  const [stichwort, setStichwort] = useState('');
  const [mitStichwort, setMitStichwort] = useState(false);
  const [vorschlag, setVorschlag] = useState<string | null>(null);
  const [touch] = useState(istTouch);
  // Interne Leistung: jetzt starten oder eine Dauer eintragen.
  const [wie, setWie] = useState<'starten' | 'dauer' | 'zeit'>('starten');
  const [dauerRoh, setDauerRoh] = useState('');
  const [von, setVon] = useState('');
  const [bis, setBis] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const muster = g.einst.ticketMuster;

  useEffect(() => {
    let aktiv = true;
    zwischenablage?.then((text) => {
      const n = text ? nummerAusText(text, muster) : null;
      if (aktiv && n) setVorschlag(n);
    });
    return () => {
      aktiv = false;
    };
  }, [zwischenablage, muster]);

  const n = nummer.trim();
  const bekannt = useLive(async () => {
    if (!n) return null;
    const t = await db.tickets.where('nummer').equals(n).first();
    if (!t) return null;
    const sitzungen = await db.sitzungen.where('ticketId').equals(t.id).toArray();
    return { ticket: t, sitzungen };
  }, [n]);

  // Bei einem bekannten Ticket dessen Kategorie und Stichwort vorschlagen.
  useEffect(() => {
    if (!bekannt) return;
    setKategorieId(bekannt.ticket.kategorieId ?? null);
    if (bekannt.ticket.stichwort) {
      setStichwort(bekannt.ticket.stichwort);
      setMitStichwort(true);
    }
  }, [bekannt?.ticket.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const intern = art === 'intern';
  const gueltig = intern || (n.length > 0 && passtMuster(n, muster));
  const laeuftSchon = !intern && lage.laufendesTicket?.nummer === n;
  const auswahl = intern ? leistungsartId : kategorieId;
  const kategorien = (intern ? leistungsartenSortiert(g.kategorien) : kategorienFuer(g.kategorien, art)).filter(
    (k) => !k.archiviert || k.id === auswahl,
  );

  const eintragen = intern && wie === 'dauer';
  const vonBis = intern && wie === 'zeit';
  const minuten = leseDauer(dauerRoh);

  const starten = async () => {
    if (eintragen) {
      if (minuten === null) return;
      setFehler(await onEintragen(auswahl, stichwort, { minuten }));
      return;
    }
    if (vonBis) {
      if (!von || !bis) return;
      setFehler(await onEintragen(auswahl, stichwort, { von, bis }));
      return;
    }
    if (gueltig && !laeuftSchon) onStarten(art, n, auswahl, stichwort);
  };

  return (
    <Blatt titel={intern ? 'Interne Leistung' : 'Neues Ticket'} onSchliessen={onSchliessen}>
      <div className="stapel">
        <div className="umschalter" role="group" aria-label="Was erfassen">
          <button type="button" aria-pressed={!intern} onClick={() => setArt('ticket')}>
            Ticket
          </button>
          <button type="button" aria-pressed={intern} onClick={() => setArt('intern')}>
            Interne Leistung
          </button>
        </div>

        {!intern && (
          <>
            {vorschlag && vorschlag !== n && (
              <button type="button" className="vorschlag" onClick={() => setNummer(vorschlag)}>
                Aus Zwischenablage: <span className="zahl">{vorschlag}</span> übernehmen
              </button>
            )}
            <label className="nummer-feld">
              <span className="visuell-versteckt">Ticketnummer</span>
              <input
                className="nummer-eingabe zahl"
                value={nummer}
                onChange={(e) => setNummer(e.target.value.replace(/\s/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && starten()}
                inputMode={touch ? 'none' : 'numeric'}
                autoComplete="off"
                autoFocus={!touch}
                placeholder="Nummer"
                aria-invalid={n.length > 0 && !gueltig}
              />
            </label>
            <p className="nummer-hinweis neben" aria-live="polite">
              {laeuftSchon
                ? 'Dieses Ticket läuft gerade.'
                : bekannt
                  ? `Das Ticket gibt es schon. Es geht bei ${formatDauer(ticketZeit(bekannt.sitzungen, jetzt))} weiter.`
                  : n.length > 0 && !gueltig
                    ? 'Das ist keine gültige Ticketnummer.'
                    : ' '}
            </p>
            {touch && (
              <Ziffernblock onZiffer={(z) => setNummer((v) => v + z)} onLoeschen={() => setNummer((v) => v.slice(0, -1))} />
            )}
          </>
        )}

        {kategorien.length > 0 && (
          <div>
            <p className="abschnitt-titel">{intern ? 'Was machst du?' : 'Kategorie'}</p>
            <div className={intern ? 'wahl-raster' : 'chips'} role="group" aria-label={intern ? 'Art der Leistung' : 'Kategorie'}>
              {kategorien.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={intern ? 'wahl' : 'chip'}
                  aria-pressed={auswahl === k.id}
                  onClick={() =>
                    intern ? setLeistungsartId(k.id) : setKategorieId(kategorieId === k.id ? null : k.id)
                  }
                >
                  {intern ? umbruchName(k.name) : k.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {mitStichwort || intern ? (
          <label className="feld">
            <span>{intern ? 'Stichwort, wenn du magst' : 'Stichwort'}</span>
            <input
              className="eingabe"
              value={stichwort}
              onChange={(e) => setStichwort(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && starten()}
              maxLength={60}
              placeholder={intern ? 'z. B. Teamrunde' : 'z. B. Druckeinrichtung'}
              autoFocus={mitStichwort && !intern}
            />
          </label>
        ) : (
          <button type="button" className="textknopf links" onClick={() => setMitStichwort(true)}>
            + Stichwort hinzufügen
          </button>
        )}

        {intern && (
          <div className="umschalter" role="group" aria-label="Starten oder eintragen">
            {(
              [
                ['starten', 'Starten'],
                ['dauer', 'Dauer'],
                ['zeit', 'Von – bis'],
              ] as const
            ).map(([w, text]) => (
              <button
                key={w}
                type="button"
                aria-pressed={wie === w}
                onClick={() => {
                  setWie(w);
                  setFehler(null);
                }}
              >
                {text}
              </button>
            ))}
          </div>
        )}

        {eintragen && (
          <div className="dauer-eintragen">
            <label className="feld">
              <span>Wie lange?</span>
              <input
                className="eingabe zahl"
                inputMode="decimal"
                autoComplete="off"
                value={dauerRoh}
                onChange={(e) => {
                  setDauerRoh(e.target.value);
                  setFehler(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && starten()}
                placeholder="Minuten, z. B. 30 oder 1:15"
                aria-invalid={dauerRoh.trim() !== '' && minuten === null}
              />
            </label>
            <div className="chips umbrechend" role="group" aria-label="Schnell wählen">
              {[15, 30, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  className="chip"
                  aria-pressed={minuten === m}
                  onClick={() => {
                    setDauerRoh(String(m));
                    setFehler(null);
                  }}
                >
                  {m < 60 ? `${m} Min.` : '1 Std.'}
                </button>
              ))}
            </div>
            <p className="neben klein">Die Zeit endet jetzt oder vor dem Ticket, das gerade läuft.</p>
          </div>
        )}
        {vonBis && (
          <div className="zeitpaar">
            <label className="feld">
              <span>Von</span>
              <ZeitFeld className="eingabe zeit-gross" value={von} onChange={(v) => (setVon(v), setFehler(null))} />
            </label>
            <label className="feld">
              <span>Bis</span>
              <ZeitFeld className="eingabe zeit-gross" value={bis} onChange={(v) => (setBis(v), setFehler(null))} />
            </label>
          </div>
        )}
        {fehler && <p className="fehler">{fehler}</p>}

        {vonBis ? (
          <button type="button" className="knopf knopf-haupt" disabled={!von || !bis} onClick={starten}>
            <span className="punkt punkt-intern" aria-hidden="true" />
            {von && bis ? `${uhr(von)} bis ${uhr(bis)} eintragen` : 'Zeit eintragen'}
          </button>
        ) : eintragen ? (
          <button type="button" className="knopf knopf-haupt" disabled={minuten === null} onClick={starten}>
            <span className="punkt punkt-intern" aria-hidden="true" />
            {minuten === null ? 'Dauer eintragen' : `${dauerText(minuten)} eintragen`}
          </button>
        ) : (
          <button type="button" className="knopf knopf-haupt" disabled={!gueltig || laeuftSchon} onClick={starten}>
            <span className={intern ? 'punkt punkt-intern' : 'punkt'} aria-hidden="true" />
            {intern ? 'Interne Leistung starten' : 'Ticket starten'}
          </button>
        )}
      </div>
    </Blatt>
  );
}

/** „30 Minuten“, „1 Stunde“, „1 Stunde 15 Minuten“ */
function dauerText(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const stunden = h === 0 ? '' : h === 1 ? '1 Stunde' : `${h} Stunden`;
  const minuten = m === 0 ? '' : m === 1 ? '1 Minute' : `${m} Minuten`;
  return [stunden, minuten].filter(Boolean).join(' ');
}

/** „08:15“ → „8:15“ */
export const uhr = (hhmm: string) => hhmm.replace(/^0(?=\d:)/, '');
