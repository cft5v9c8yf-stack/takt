import { useState } from 'react';
import { useStempel } from '../../app/Stempel';
import { korrigiere } from '../../daten/aktionen';
import { db } from '../../daten/db';
import type { Grunddaten } from '../../daten/hooks';
import { istIntern, kategorienFuer, leistungsartenSortiert, taetigkeitName, umbruchName } from '../../logik/taetigkeit';
import type { Ticket } from '../../logik/typen';
import { Blatt } from '../../ui/Blatt';

/** Das laufende Ticket ändern: Nummer, Kategorie oder Art, Stichwort. Die Änderung steht im Protokoll. */
export function TicketAendernBlatt({ g, ticket, onSchliessen }: { g: Grunddaten; ticket: Ticket; onSchliessen: () => void }) {
  const { melden } = useStempel();
  const intern = istIntern(ticket);
  const [nummer, setNummer] = useState(ticket.nummer);
  const [kategorieId, setKategorieId] = useState<string | null>(ticket.kategorieId ?? null);
  const [stichwort, setStichwort] = useState(ticket.stichwort ?? '');
  const [fehler, setFehler] = useState<string | null>(null);

  const speichern = async () => {
    const n = intern ? ticket.nummer : nummer.trim();
    if (!n) return setFehler('Bitte gib eine Ticketnummer ein.');
    if (n !== ticket.nummer) {
      const andere = await db.tickets.where('nummer').equals(n).first();
      if (andere && andere.id !== ticket.id) return setFehler(`Die Nummer ${n} gehört schon zu einem anderen Ticket.`);
    }
    const neu: Ticket = { ...ticket, nummer: n };
    if (kategorieId) neu.kategorieId = kategorieId;
    else delete neu.kategorieId;
    if (stichwort.trim()) neu.stichwort = stichwort.trim();
    else delete neu.stichwort;
    try {
      await korrigiere([{ objekt: 'Ticket', alt: ticket, neu }]);
      melden(`${taetigkeitName(neu, g.kategorien)} geändert.`);
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  const auswahl = (intern ? leistungsartenSortiert(g.kategorien) : kategorienFuer(g.kategorien, 'ticket')).filter(
    (k) => !k.archiviert || k.id === kategorieId,
  );

  return (
    <Blatt titel={intern ? 'Leistung ändern' : 'Ticket ändern'} onSchliessen={onSchliessen}>
      <div className="stapel">
        {!intern && (
          <label className="feld">
            <span>Ticketnummer</span>
            <input
              className="eingabe zahl zeit-gross"
              inputMode="numeric"
              autoComplete="off"
              value={nummer}
              onChange={(e) => {
                setNummer(e.target.value.replace(/\s/g, ''));
                setFehler(null);
              }}
            />
          </label>
        )}
        <div>
          <p className="abschnitt-titel">{intern ? 'Art der Leistung' : 'Kategorie'}</p>
          <div className={intern ? 'wahl-raster' : 'chips umbrechend'} role="group" aria-label={intern ? 'Art der Leistung' : 'Kategorie'}>
            {auswahl.map((k) => (
              <button
                key={k.id}
                type="button"
                className={intern ? 'wahl' : 'chip'}
                aria-pressed={kategorieId === k.id}
                onClick={() => setKategorieId(intern ? k.id : kategorieId === k.id ? null : k.id)}
              >
                {intern ? umbruchName(k.name) : k.name}
              </button>
            ))}
          </div>
        </div>
        <label className="feld">
          <span>Stichwort</span>
          <input className="eingabe" value={stichwort} maxLength={60} onChange={(e) => setStichwort(e.target.value)} />
        </label>
        {fehler && (
          <p className="fehler" role="alert">
            {fehler}
          </p>
        )}
        <button type="button" className="knopf knopf-haupt" onClick={speichern}>
          Änderung speichern
        </button>
        <p className="neben klein">Die Zeit am Ticket bleibt, wie sie ist. Zeiten änderst du im Verlauf.</p>
      </div>
    </Blatt>
  );
}
