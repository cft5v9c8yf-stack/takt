import { useEffect, useState } from 'react';
import { istTouch } from '../../app/zwischenablage';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten, type TicketLage } from '../../daten/hooks';
import { kategorienFuer, leistungsartenSortiert, umbruchName } from '../../logik/taetigkeit';
import { nummerAusText, passtMuster, ticketZeit } from '../../logik/tickets';
import type { TaetigkeitArt } from '../../logik/typen';
import { formatDauer } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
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
}: {
  g: Grunddaten;
  lage: TicketLage;
  /** Inhalt der Zwischenablage, gelesen beim Tipp auf „+ Ticket“. */
  zwischenablage: Promise<string | null> | null;
  start?: TaetigkeitArt;
  onSchliessen: () => void;
  onStarten: (art: TaetigkeitArt, nummer: string, kategorieId: string | null, stichwort: string) => void;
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

  const starten = () => {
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

        <button type="button" className="knopf knopf-haupt" disabled={!gueltig || laeuftSchon} onClick={starten}>
          <span className={intern ? 'punkt punkt-intern' : 'punkt'} aria-hidden="true" />
          {intern ? 'Interne Leistung starten' : 'Ticket starten'}
        </button>
      </div>
    </Blatt>
  );
}
