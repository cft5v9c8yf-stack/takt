import type { Abschnitt, Sitzung } from '../../logik/typen';
import { zeitleistenBereich } from '../../logik/verlauf';
import { formatUhrzeit } from '../../logik/zeit';

/**
 * Tages-Zeitleiste: Arbeit in accent, Tickets in sun darübergelegt, Pausen als Lücke mit
 * Rand, „jetzt“ in rubric, gestrichelt die Soll-Uhrzeit.
 */
export function Zeitleiste({
  datum,
  abschnitte,
  sitzungen,
  intern,
  jetzt,
  sollUm,
  istHeute,
}: {
  datum: string;
  abschnitte: Abschnitt[];
  sitzungen: Sitzung[];
  /** IDs der Tickets, die interne Leistung sind (eigene Farbe). */
  intern: Set<string>;
  jetzt: number;
  sollUm: number | null;
  istHeute: boolean;
}) {
  const ende = (e: { ende: string | null }) => (e.ende ? Date.parse(e.ende) : jetzt);
  const zeiten = [
    ...abschnitte.flatMap((a) => [Date.parse(a.start), ende(a)]),
    ...(sollUm ? [sollUm] : []),
    ...(istHeute ? [jetzt] : []),
  ];
  const { von, bis } = zeitleistenBereich(datum, zeiten);
  const spanne = bis - von;
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - von) / spanne) * 100))}%`;
  const breite = (s: number, e: number) => `${Math.max(0.4, ((Math.min(e, bis) - Math.max(s, von)) / spanne) * 100)}%`;

  const stunden: number[] = [];
  const ersteStunde = Math.ceil(von / 3_600_000) * 3_600_000;
  const schritt = spanne > 12 * 3_600_000 ? 3 : 2;
  for (let t = ersteStunde; t <= bis; t += 3_600_000) {
    if (new Date(t).getHours() % schritt === 0) stunden.push(t);
  }

  return (
    <figure className="zeitleiste" aria-label="Zeitleiste des Tages">
      <div className="zl-balken">
        {abschnitte.map((a) =>
          a.art === 'arbeit' ? (
            <span key={a.id} className="zl-arbeit" style={{ left: pos(Date.parse(a.start)), width: breite(Date.parse(a.start), ende(a)) }} />
          ) : (
            <span key={a.id} className="zl-pause" style={{ left: pos(Date.parse(a.start)), width: breite(Date.parse(a.start), ende(a)) }} />
          ),
        )}
        {sitzungen.map((s) => (
          <span key={s.id} className={intern.has(s.ticketId) ? 'zl-ticket zl-intern' : 'zl-ticket'} style={{ left: pos(Date.parse(s.start)), width: breite(Date.parse(s.start), ende(s)) }} />
        ))}
        {sollUm !== null && <span className="zl-soll" style={{ left: pos(sollUm) }} />}
        {istHeute && <span className="zl-jetzt" style={{ left: pos(jetzt) }} />}
      </div>
      <div className="zl-achse" aria-hidden="true">
        {stunden.map((t) => (
          <span key={t} style={{ left: pos(t) }} className="zahl">
            {formatUhrzeit(t).replace(':00', '')}
          </span>
        ))}
      </div>
      <figcaption className="zl-legende">
        <span>
          <i className="lg-arbeit" /> Arbeit
        </span>
        <span>
          <i className="lg-ticket" /> Ticket
        </span>
        {sitzungen.some((s) => intern.has(s.ticketId)) && (
          <span>
            <i className="lg-intern" /> Intern
          </span>
        )}
        <span>
          <i className="lg-pause" /> Pause
        </span>
        {sollUm !== null && (
          <span>
            <i className="lg-soll" /> Soll {formatUhrzeit(sollUm)}
          </span>
        )}
        {istHeute && (
          <span>
            <i className="lg-jetzt" /> jetzt
          </span>
        )}
      </figcaption>
    </figure>
  );
}
