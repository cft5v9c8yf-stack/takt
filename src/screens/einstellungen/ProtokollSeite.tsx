import { href } from '../../app/route';
import { db } from '../../daten/db';
import { useLive, type Grunddaten } from '../../daten/hooks';
import { aenderungText, objektText } from '../../logik/protokoll';
import type { Abschnitt, Aenderung, Sitzung, Ticket } from '../../logik/typen';
import { datumVon, formatUhrzeit, kurzesDatum } from '../../logik/zeit';
import { IconZurueck } from '../../ui/Icons';

/** Das Änderungsprotokoll: jede Korrektur mit altem und neuem Wert, neueste oben. */
export function ProtokollSeite({ g }: { g: Grunddaten }) {
  const daten = useLive(async () => {
    const aenderungen = await db.aenderungen.orderBy('zeitpunkt').reverse().toArray();
    const [tickets, abschnitte, sitzungen] = await Promise.all([db.tickets.toArray(), db.abschnitte.toArray(), db.sitzungen.toArray()]);
    // Gelöschte Einträge stehen nur noch im Protokoll; von dort holen, damit sie benannt bleiben.
    const tMap = new Map(tickets.map((t) => [t.id, t]));
    const aMap = new Map(abschnitte.map((a) => [a.id, a]));
    const sMap = new Map(sitzungen.map((x) => [x.id, x]));
    for (const e of aenderungen) {
      const o = (e.alt ?? e.neu) as { id?: string } | null;
      if (!o || (e.feld !== 'gelöscht' && e.feld !== 'angelegt')) continue;
      if (e.objekt === 'Ticket' && !tMap.has(e.objektId)) tMap.set(e.objektId, o as Ticket);
      if (e.objekt === 'Abschnitt' && !aMap.has(e.objektId)) aMap.set(e.objektId, o as Abschnitt);
      if (e.objekt === 'Sitzung' && !sMap.has(e.objektId)) sMap.set(e.objektId, o as Sitzung);
    }
    return { aenderungen, tickets: tMap, abschnitte: aMap, sitzungen: sMap };
  }, []);
  if (!daten) return null;
  const k = { tickets: daten.tickets, kategorien: g.kategorien, abschnitte: daten.abschnitte, sitzungen: daten.sitzungen };

  // Was im selben Augenblick gespeichert wurde, gehört zu einer Korrektur.
  const gruppen: { zeitpunkt: string; eintraege: Aenderung[] }[] = [];
  for (const a of daten.aenderungen) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.zeitpunkt === a.zeitpunkt) letzte.eintraege.push(a);
    else gruppen.push({ zeitpunkt: a.zeitpunkt, eintraege: [a] });
  }

  return (
    <>
      <div className="seite-kopf">
        <a className="textknopf links" href={href({ seite: 'einstellungen' })}>
          <IconZurueck groesse={20} /> Einstellungen
        </a>
      </div>
      <h1 className="ueberschrift">Änderungsprotokoll</h1>
      <p className="neben">
        Hier steht jede Korrektur, die du nachträglich gemacht hast: was vorher galt und was jetzt gilt. Normales Stempeln steht
        nicht hier.
      </p>
      {gruppen.length === 0 ? (
        <p className="neben">Bisher hast du nichts korrigiert.</p>
      ) : (
        <ol className="protokoll">
          {gruppen.map((gr) => {
            const ms = Date.parse(gr.zeitpunkt);
            return (
              <li key={gr.zeitpunkt + gr.eintraege[0]!.id}>
                <p className="kicker">
                  {kurzesDatum(datumVon(ms))} · {formatUhrzeit(ms)} Uhr
                </p>
                <ul>
                  {gr.eintraege.map((a) => (
                    <li key={a.id}>
                      <strong>{objektText(a, k)}</strong> {aenderungText(a, k)}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
