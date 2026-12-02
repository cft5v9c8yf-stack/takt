import { geheZu, href } from '../../app/route';
import { db } from '../../daten/db';
import { useLive, type Grunddaten } from '../../daten/hooks';
import type { Abschnitt, Ticket } from '../../logik/typen';
import { baueAblauf } from '../../logik/verlauf';
import { formatDauer, formatUhrzeit, plusTage, zeitpunkt } from '../../logik/zeit';

/**
 * Der Ablauf von heute, kompakt unter der Uhr (wie bei Clockodo und Toggl):
 * neueste Einträge zuerst; ein Tipp öffnet den Tag im Verlauf zum Korrigieren.
 */
export function HeuteListe({ g, datum, abschnitte, jetzt }: { g: Grunddaten; datum: string; abschnitte: Abschnitt[]; jetzt: number }) {
  const daten = useLive(async () => {
    const sitzungen = await db.sitzungen
      .where('start')
      .between(new Date(zeitpunkt(datum)).toISOString(), new Date(zeitpunkt(plusTage(datum, 1))).toISOString(), true, false)
      .toArray();
    const tickets = await db.tickets.bulkGet([...new Set(sitzungen.map((s) => s.ticketId))]);
    return { sitzungen, tickets: new Map(tickets.filter((t): t is Ticket => !!t).map((t) => [t.id, t])) };
  }, [datum, abschnitte.length]);
  if (!daten) return null;
  const eintraege = baueAblauf(abschnitte, daten.sitzungen, daten.tickets, g.kategorien, jetzt).reverse();
  if (eintraege.length <= 1) return null;
  const sichtbar = eintraege.slice(0, 5);
  return (
    <section className="heute-liste" aria-labelledby="heute-titel">
      <div className="karte-kopf">
        <h2 id="heute-titel" className="abschnitt-titel">
          Heute
        </h2>
        <a className="textknopf klein-link" href={href({ seite: 'verlauf', datum })}>
          Alles ansehen
        </a>
      </div>
      <ul className="ablauf-liste">
        {sichtbar.map((e) => (
          <li key={e.art === 'abschnitt' ? e.abschnitt.id : e.sitzung.id}>
            <button
              type="button"
              className={`ablauf-zeile ablauf-${e.art === 'abschnitt' ? e.abschnitt.art : e.intern ? 'intern' : 'ticket'}`}
              onClick={() => geheZu({ seite: 'verlauf', datum })}
            >
              <span className="zahl ablauf-zeit">{formatUhrzeit(e.start)}</span>
              <span className="ablauf-punkt" aria-hidden="true" />
              <span className="ablauf-titel">{e.titel}</span>
              <span className="zahl ablauf-dauer">{e.laeuft ? `läuft · ${formatDauer(e.dauerMs)}` : formatDauer(e.dauerMs)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
