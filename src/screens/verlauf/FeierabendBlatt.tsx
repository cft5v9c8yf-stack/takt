import { useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { useStempel } from '../../app/Stempel';
import { korrigiere, umkehren, type Korrektur } from '../../daten/aktionen';
import { useTagesLeistungen, type Grunddaten } from '../../daten/hooks';
import { bisherigesEnde, planeFeierabend, vorschlagFeierabend } from '../../logik/feierabend';
import { rohdaten, uebersichtFuer } from '../../logik/konto';
import { taetigkeitName } from '../../logik/taetigkeit';
import type { Abschnitt, Ticket } from '../../logik/typen';
import { offeneZeit } from '../../logik/verteilen';
import { formatDauer, formatUhrzeit, uhrzeitFeld, zeitpunkt } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { ZeitFeld } from '../../ui/Felder';
import { sitzungLoeschen } from './BearbeitenBlatt';

/**
 * Feierabend ändern: ein Feld, eine Uhrzeit. Die Arbeitszeit endet dort, Ticketzeiten gehen mit.
 * Für den vergessenen Feierabend und für offene Zeit, die keine Arbeit war.
 */
export function FeierabendBlatt({ g, datum, onSchliessen }: { g: Grunddaten; datum: string; onSchliessen: () => void }) {
  const { melden } = useStempel();
  const [stand] = useState(() => Date.now());
  const { roh, kontext } = useRechnung(g, stand);
  const daten = useTagesLeistungen(datum);
  const abschnitte = roh.abschnitteNachTag.get(datum) ?? [];
  const bisher = bisherigesEnde(abschnitte);
  const [uhrzeit, setUhrzeit] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  if (!daten) return null;
  const feld = uhrzeit ?? uhrzeitFeld(vorschlagFeierabend(abschnitte, daten.sitzungen, stand));
  const fertig = /^\d{1,2}:\d{2}$/.test(feld);
  const plan = fertig ? planeFeierabend(abschnitte, daten.sitzungen, daten.tickets, zeitpunkt(datum, feld), stand) : null;

  // Vorschau: Arbeitszeit und offene Zeit nach der Änderung.
  let danach: { nettoMs: number; offenMs: number } | null = null;
  if (plan && typeof plan !== 'string') {
    const weg = new Map(plan.abschnitte.map((x) => [x.alt.id, x.neu]));
    const neueAbschnitte = g.abschnitte.flatMap((a) => (weg.has(a.id) ? (weg.get(a.id) ? [weg.get(a.id) as Abschnitt] : []) : [a]));
    const s = new Map(plan.sitzungen.map((x) => [x.alt.id, x.neu]));
    const neueSitzungen = daten.sitzungen.flatMap((x) => (s.has(x.id) ? (s.get(x.id) ? [s.get(x.id)!] : []) : [x]));
    const tag = uebersichtFuer(datum, rohdaten(g.tage, neueAbschnitte), kontext);
    danach = { nettoMs: tag.nettoMs, offenMs: offeneZeit(tag.nettoMs, neueSitzungen, stand) };
  }

  const speichern = async () => {
    if (!plan) return setFehler('Bitte gib eine Uhrzeit ein.');
    if (typeof plan === 'string') return setFehler(plan);
    try {
      const k: Korrektur[] = [];
      for (const x of plan.abschnitte) k.push({ objekt: 'Abschnitt', alt: x.alt, neu: x.neu });
      const geloeschteTickets = new Set<string>();
      for (const x of plan.sitzungen) {
        if (x.neu) k.push({ objekt: 'Sitzung', alt: x.alt, neu: x.neu });
        else {
          const teil = await sitzungLoeschen(x.alt);
          for (const t of teil) if (t.objekt === 'Ticket' && t.alt) geloeschteTickets.add((t.alt as Ticket).id);
          k.push(...teil);
        }
      }
      for (const x of plan.tickets) if (!geloeschteTickets.has(x.alt.id)) k.push({ objekt: 'Ticket', alt: x.alt, neu: x.neu });
      await korrigiere(k);
      melden(`Feierabend auf ${formatUhrzeit(plan.ende)} gesetzt.`, () => korrigiere(umkehren(k)));
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  const folgen = plan && typeof plan !== 'string' ? plan : null;
  const name = (ticketId: string) => {
    const t = daten.tickets.get(ticketId);
    return t ? taetigkeitName(t, g.kategorien) : 'Ticket';
  };
  const gekuerzt = folgen?.sitzungen.filter((x) => x.neu) ?? [];
  const entfallen = folgen?.sitzungen.filter((x) => !x.neu) ?? [];

  return (
    <Blatt titel="Feierabend ändern" onSchliessen={onSchliessen}>
      <div className="stapel">
        <p className="neben">
          {bisher === null
            ? 'Deine Arbeit läuft noch. Wann hattest du Feierabend?'
            : `Bisher steht dein Feierabend auf ${formatUhrzeit(bisher!)}. Wann hattest du wirklich Feierabend?`}
        </p>
        <label className="feld">
          <span>Feierabend um</span>
          <ZeitFeld
            className="eingabe zeit-gross"
            value={feld}
            onChange={(v) => {
              setUhrzeit(v);
              setFehler(null);
            }}
          />
        </label>
        {danach && (
          <div className="feierabend-danach">
            <div>
              <span className="neben">Arbeitszeit</span>
              <span className="zahl">{formatDauer(danach.nettoMs)}</span>
            </div>
            <div>
              <span className="neben">Noch nicht zugeordnet</span>
              <span className="zahl">{formatDauer(danach.offenMs)}</span>
            </div>
          </div>
        )}
        {(gekuerzt.length > 0 || entfallen.length > 0) && (
          <div className="bearbeiten-folgen" role="status">
            <p>Die Ticketzeiten gehen mit:</p>
            <ul>
              {gekuerzt.map((x) => (
                <li key={x.alt.id}>
                  {name(x.alt.ticketId)} endet dann um {formatUhrzeit(Date.parse(x.neu!.ende!))}.
                </li>
              ))}
              {entfallen.map((x) => (
                <li key={x.alt.id}>
                  {name(x.alt.ticketId)} um {formatUhrzeit(Date.parse(x.alt.start))} fällt weg.
                </li>
              ))}
            </ul>
          </div>
        )}
        {(fehler || typeof plan === 'string') && (
          <p className="fehler" role="alert">
            {fehler ?? (plan as string)}
          </p>
        )}
        <button type="button" className="knopf knopf-haupt" onClick={speichern} disabled={!folgen}>
          {folgen ? `Feierabend auf ${formatUhrzeit(folgen.ende)} setzen` : 'Feierabend setzen'}
        </button>
      </div>
    </Blatt>
  );
}
