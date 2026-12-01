import { useEffect, useState } from 'react';
import { istTouch } from '../../app/zwischenablage';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten, type TicketLage } from '../../daten/hooks';
import { nummerAusText, passtMuster, ticketZeit } from '../../logik/tickets';
import { formatDauer } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { Ziffernblock } from '../../ui/Ziffernblock';

export function NeuesTicketBlatt({
  g,
  lage,
  zwischenablage,
  onSchliessen,
  onStarten,
}: {
  g: Grunddaten;
  lage: TicketLage;
  /** Inhalt der Zwischenablage, gelesen beim Tipp auf „+ Ticket“. */
  zwischenablage: Promise<string | null> | null;
  onSchliessen: () => void;
  onStarten: (nummer: string, kategorieId: string | null, stichwort: string) => void;
}) {
  const jetzt = useUhr();
  const [nummer, setNummer] = useState('');
  const [kategorieId, setKategorieId] = useState<string | null>(lage.letzteKategorieId ?? null);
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

  const gueltig = n.length > 0 && passtMuster(n, muster);
  const laeuftSchon = lage.laufendesTicket?.nummer === n;
  const kategorien = g.kategorien.filter((k) => !k.archiviert || k.id === kategorieId);

  const starten = () => {
    if (gueltig && !laeuftSchon) onStarten(n, kategorieId, stichwort);
  };

  return (
    <Blatt titel="Neues Ticket" onSchliessen={onSchliessen}>
      <div className="stapel">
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
              ? `Bekanntes Ticket – wird fortgesetzt, bisher ${formatDauer(ticketZeit(bekannt.sitzungen, jetzt))}`
              : n.length > 0 && !gueltig
                ? 'Das sieht nicht wie eine Ticketnummer aus (Muster in den Einstellungen).'
                : ' '}
        </p>
        {touch && (
          <Ziffernblock onZiffer={(z) => setNummer((v) => v + z)} onLoeschen={() => setNummer((v) => v.slice(0, -1))} />
        )}

        {kategorien.length > 0 && (
          <div>
            <p className="abschnitt-titel">Kategorie</p>
            <div className="chips" role="group" aria-label="Kategorie">
              {kategorien.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className="chip"
                  aria-pressed={kategorieId === k.id}
                  onClick={() => setKategorieId(kategorieId === k.id ? null : k.id)}
                >
                  {k.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {mitStichwort ? (
          <label className="feld">
            <span>Stichwort</span>
            <input
              className="eingabe"
              value={stichwort}
              onChange={(e) => setStichwort(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && starten()}
              maxLength={60}
              placeholder="z. B. Druckeinrichtung"
              autoFocus
            />
          </label>
        ) : (
          <button type="button" className="textknopf links" onClick={() => setMitStichwort(true)}>
            + Stichwort hinzufügen
          </button>
        )}

        <button type="button" className="knopf knopf-haupt" disabled={!gueltig || laeuftSchon} onClick={starten}>
          <span className="punkt" aria-hidden="true" />
          Ticket starten
        </button>
      </div>
    </Blatt>
  );
}
