import { useMemo, useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { useStempel } from '../../app/Stempel';
import { korrigiere, type Korrektur } from '../../daten/aktionen';
import { db, neueId } from '../../daten/db';
import { useTagesLeistungen, type Grunddaten } from '../../daten/hooks';
import { uebersichtFuer } from '../../logik/konto';
import { istIntern, leistungsartenSortiert, taetigkeitName, umbruchName } from '../../logik/taetigkeit';
import { passtMuster } from '../../logik/tickets';
import type { Sitzung, Ticket } from '../../logik/typen';
import { freieMinuten, fuelleLuecken, genauJeTicket, luecken, wirkung } from '../../logik/verteilen';
import { formatDauer, MIN } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';

const SCHRITT = 5;

/** Eine Zeile im Blatt: eine Leistung des Tages oder eine, die hier dazukommt. */
interface Zeile {
  id: string;
  name: string;
  intern: boolean;
  /** Neu hinzugefügt: wird beim Speichern angelegt, wenn es sie noch nicht gibt. */
  neu?: { nummer?: string; kategorieId?: string };
}

/**
 * Offene Zeit am Ende des Tages verteilen: in 5-Minuten-Schritten auf die Leistungen des Tages
 * oder auf eine weitere. Die Zeit kommt als eigene Ticketzeiten in die Lücken der Arbeitszeit
 * und steht als Nachtrag im Änderungsprotokoll.
 */
export function VerteilenBlatt({
  g,
  datum,
  onSchliessen,
  onFeierabend,
}: {
  g: Grunddaten;
  datum: string;
  onSchliessen: () => void;
  /** Die offene Zeit war keine Arbeit: zum Blatt „Feierabend ändern“. */
  onFeierabend?: () => void;
}) {
  const { melden } = useStempel();
  // Die Rechnung steht beim Öffnen fest; sonst liefe die offene Zeit eines laufenden Tages weg.
  const [stand] = useState(() => Date.now());
  const { roh, kontext } = useRechnung(g, stand);
  const daten = useTagesLeistungen(datum);
  const [dazu, setDazu] = useState<Map<string, number>>(new Map());
  const [neue, setNeue] = useState<Zeile[]>([]);
  const [andere, setAndere] = useState<'zu' | 'ticket' | 'intern'>('zu');
  const [nummer, setNummer] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);

  const tag = uebersichtFuer(datum, roh, kontext);
  const abschnitte = roh.abschnitteNachTag.get(datum) ?? [];
  const sitzungen = daten?.sitzungen ?? [];
  const genau = useMemo(() => genauJeTicket(sitzungen, stand), [sitzungen, stand]);
  const frei = useMemo(() => luecken(abschnitte, sitzungen, stand), [abschnitte, sitzungen, stand]);
  if (!daten) return null;

  const vorher = wirkung(tag.nettoMs, genau, new Map());
  const nachher = wirkung(tag.nettoMs, genau, dazu);
  const verteilt = [...dazu.values()].reduce((a, b) => a + b, 0);
  const freiRest = freieMinuten(frei) - verteilt;

  const zeilen: Zeile[] = [
    ...[...daten.tickets.values()]
      .sort((a, b) => (genau.get(b.id) ?? 0) - (genau.get(a.id) ?? 0))
      .map((t) => ({ id: t.id, name: taetigkeitName(t, g.kategorien), intern: istIntern(t) })),
    ...neue,
  ];

  const setze = (id: string, minuten: number) => {
    setFehler(null);
    setDazu((alt) => {
      const m = new Map(alt);
      if (minuten > 0) m.set(id, minuten);
      else m.delete(id);
      return m;
    });
  };
  const plus = (id: string) => setze(id, (dazu.get(id) ?? 0) + Math.min(SCHRITT, freiRest));
  const minus = (id: string) => setze(id, Math.max(0, (dazu.get(id) ?? 0) - SCHRITT));
  const rest = (id: string) => setze(id, (dazu.get(id) ?? 0) + Math.min(Math.ceil(nachher.offenMs / MIN), freiRest));

  const neueZeile = (z: Zeile) => {
    if (zeilen.some((x) => x.id === z.id)) return setAndere('zu');
    setNeue((alt) => [...alt, z]);
    setAndere('zu');
    setNummer('');
  };
  const ticketHinzu = async () => {
    const n = nummer.trim();
    if (!passtMuster(n, g.einst.ticketMuster)) return setFehler('Das ist keine gültige Ticketnummer.');
    const bekannt = await db.tickets.where('nummer').equals(n).first();
    neueZeile(bekannt ? { id: bekannt.id, name: `Ticket ${n}`, intern: false, neu: {} } : { id: `neu-${n}`, name: `Ticket ${n}`, intern: false, neu: { nummer: n } });
  };

  const speichern = async () => {
    const anteile = [...dazu].map(([ticketId, minuten]) => ({ ticketId, minuten }));
    const stuecke = fuelleLuecken(frei, anteile);
    if (!stuecke) return setFehler('So viel freie Arbeitszeit gibt es an diesem Tag nicht.');
    const korrekturen: Korrektur[] = [];
    const ids = new Map<string, string>();
    for (const z of neue) {
      if (!dazu.get(z.id) || !z.neu) continue;
      if (!z.neu.nummer && !z.neu.kategorieId) continue; // bestehendes Ticket
      const t: Ticket = {
        id: neueId(),
        nummer: z.neu.nummer ?? `intern-${neueId()}`,
        ...(z.intern ? { art: 'intern' as const } : {}),
        ...(z.neu.kategorieId ? { kategorieId: z.neu.kategorieId } : {}),
        status: 'abgeschlossen',
        ergebnis: null,
        erstelltAm: new Date(stand).toISOString(),
      };
      ids.set(z.id, t.id);
      korrekturen.push({ objekt: 'Ticket', neu: t });
    }
    for (const s of stuecke) {
      const neu: Sitzung = { id: neueId(), ticketId: ids.get(s.ticketId) ?? s.ticketId, start: new Date(s.von).toISOString(), ende: new Date(s.bis).toISOString() };
      korrekturen.push({ objekt: 'Sitzung', neu });
    }
    try {
      await korrigiere(korrekturen);
      melden(`${formatDauer(verteilt * MIN)} verteilt.`);
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  const anteil = vorher.offenMs > 0 ? Math.min(1, (vorher.offenMs - nachher.offenMs) / vorher.offenMs) : 1;

  return (
    <Blatt titel="Offene Zeit verteilen" onSchliessen={onSchliessen}>
      <div className="stapel verteilen">
        <div>
          <div className="verteilen-rest">
            <span className="neben">Noch offen</span>
            <span className="verteilen-wert zahl">{formatDauer(nachher.offenMs)}</span>
          </div>
          <div className="offen-balken" aria-hidden="true">
            <span className="ob-verteilt" style={{ flexGrow: anteil }} />
            <span className="schraffur" style={{ flexGrow: 1 - anteil }} />
          </div>
          <p className="neben klein">
            {verteilt > 0
              ? `${formatDauer(verteilt * MIN)} von ${formatDauer(vorher.offenMs)} verteilt.`
              : `${formatDauer(vorher.offenMs)} sind an diesem Tag keiner Leistung zugeordnet.`}
          </p>
        </div>

        <ul className="verteilen-liste">
          {zeilen.map((z) => {
            const m = dazu.get(z.id) ?? 0;
            const gebucht = vorher.wird.get(z.id) ?? 0;
            const wird = nachher.wird.get(z.id) ?? 0;
            return (
              <li key={z.id}>
                <div className="vl-name">
                  <span className={`punkt-klein ${z.intern ? 'pk-intern' : 'pk-ticket'}`} aria-hidden="true" />
                  {z.name}
                </div>
                <div className="vl-schritte" role="group" aria-label={`Minuten für ${z.name}`}>
                  <button type="button" onClick={() => minus(z.id)} disabled={m === 0} aria-label="5 Minuten weniger">
                    −
                  </button>
                  <span className={`zahl vl-plus${m === 0 ? ' neben' : ''}`}>{m === 0 ? '0:00' : `+${formatDauer(m * MIN)}`}</span>
                  <button type="button" onClick={() => plus(z.id)} disabled={freiRest <= 0} aria-label="5 Minuten mehr">
                    +
                  </button>
                </div>
                <div className="neben klein vl-unter">
                  {gebucht > 0 ? `gebucht ${formatDauer(gebucht)}` : 'neu'}
                  {m > 0 && ` · wird ${formatDauer(wird)}`}
                  {nachher.offenMs > 0 && freiRest > 0 && (
                    <>
                      {' · '}
                      <button type="button" className="textknopf klein-link" onClick={() => rest(z.id)}>
                        Rest hierhin
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {andere === 'zu' ? (
          <button type="button" className="textknopf links" onClick={() => setAndere('ticket')}>
            + Andere Leistung oder Ticket
          </button>
        ) : (
          <div className="stapel verteilen-andere">
            <div className="umschalter" role="group" aria-label="Was hinzufügen">
              <button type="button" aria-pressed={andere === 'ticket'} onClick={() => setAndere('ticket')}>
                Ticket
              </button>
              <button type="button" aria-pressed={andere === 'intern'} onClick={() => setAndere('intern')}>
                Interne Leistung
              </button>
            </div>
            {andere === 'ticket' ? (
              <div className="zeile-eingabe">
                <input
                  className="eingabe zahl"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Ticketnummer"
                  value={nummer}
                  onChange={(e) => {
                    setNummer(e.target.value.replace(/\s/g, ''));
                    setFehler(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && ticketHinzu()}
                />
                <button type="button" className="knopf" disabled={!nummer.trim()} onClick={ticketHinzu}>
                  Hinzufügen
                </button>
              </div>
            ) : (
              <div className="wahl-raster" role="group" aria-label="Art der Leistung">
                {leistungsartenSortiert(g.kategorien)
                  .filter((k) => !k.archiviert)
                  .map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      className="wahl"
                      onClick={() => neueZeile({ id: `neu-${k.id}`, name: k.name, intern: true, neu: { kategorieId: k.id } })}
                    >
                      {umbruchName(k.name)}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        <p className="neben klein">
          Jeder Tipp auf + oder − ändert um 5 Minuten. Die Zeit kommt in die Lücken deiner Arbeitszeit, im Ablauf steht sie danach
          als eigener Eintrag.
        </p>
        {fehler && <p className="fehler">{fehler}</p>}
        <button type="button" className="knopf knopf-haupt" disabled={verteilt === 0} onClick={speichern}>
          {verteilt === 0 ? 'Zeit verteilen' : `${formatDauer(verteilt * MIN)} verteilen`}
        </button>
        {onFeierabend && (
          <button type="button" className="textknopf" onClick={onFeierabend}>
            War das keine Arbeit? Feierabend ändern
          </button>
        )}
      </div>
    </Blatt>
  );
}
