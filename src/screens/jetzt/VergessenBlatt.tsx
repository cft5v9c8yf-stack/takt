import { useState } from 'react';
import { useStempel } from '../../app/Stempel';
import { feierabendNachtragen } from '../../daten/aktionen';
import type { Grunddaten, TicketLage } from '../../daten/hooks';
import { uebersichtFuer, rohdaten } from '../../logik/konto';
import type { Abschnitt } from '../../logik/typen';
import { datumVon, formatUhrzeit, plusTage, uhrzeitFeld, wochentagName, zeitpunkt, kickerDatum } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { taetigkeitName } from '../../logik/taetigkeit';
import { ZeitFeld } from '../../ui/Felder';

/**
 * Vergessen auszustempeln (7.6): Ein Abschnitt eines früheren Tages ist noch offen.
 * Vorschlag für den Feierabend: die Uhrzeit, zu der das Soll erreicht war.
 */
export function VergessenBlatt({
  g,
  offen,
  ticketLage,
  onNochAmArbeiten,
}: {
  g: Grunddaten;
  offen: Abschnitt;
  ticketLage: TicketLage;
  onNochAmArbeiten: () => void;
}) {
  const { melden } = useStempel();
  const jetzt = Date.now();
  const beginn = Date.parse(offen.start);
  const wann = offen.datum === plusTage(datumVon(jetzt), -1) ? 'gestern' : `am ${wochentagName(offen.datum)}`;

  const vorschlag = (() => {
    const roh = rohdaten(g.tage, g.abschnitte.filter((a) => a.id !== offen.id));
    const tag = uebersichtFuer(offen.datum, roh, { einst: g.einst, jetzt, heute: datumVon(jetzt) });
    const rest = Math.max(60_000, tag.sollMs - tag.nettoMs);
    return Math.min(beginn + rest, zeitpunkt(offen.datum, '23:59'));
  })();
  const [uhrzeit, setUhrzeit] = useState(uhrzeitFeld(vorschlag));
  const [fehler, setFehler] = useState<string | null>(null);

  const speichern = async (ende: number) => {
    try {
      await feierabendNachtragen(ende);
      melden(`Feierabend für ${kickerDatum(offen.datum)} nachgetragen.`);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Das ließ sich nicht speichern.');
    }
  };

  if (offen.art === 'pause') {
    return (
      <Blatt titel="Feierabend nachtragen">
        <div className="stapel">
          <p>
            {wann[0]!.toUpperCase() + wann.slice(1)} bist du um {formatUhrzeit(beginn)} in die Pause gegangen und hast
            danach nicht mehr ausgestempelt. Dein Feierabend wird deshalb auf {formatUhrzeit(beginn)} gesetzt. Hast du
            nach der Pause noch gearbeitet, trag das im Verlauf nach.
          </p>
          {fehler && <p className="fehler">{fehler}</p>}
          <button type="button" className="knopf knopf-haupt" onClick={() => speichern(beginn)}>
            Feierabend um {formatUhrzeit(beginn)} eintragen
          </button>
        </div>
      </Blatt>
    );
  }

  return (
    <Blatt titel="Feierabend nachtragen">
      <div className="stapel">
        <p>
          Du hast {wann} um {formatUhrzeit(beginn)} angefangen
          {ticketLage.laufendesTicket ? ` (zuletzt an ${taetigkeitName(ticketLage.laufendesTicket, g.kategorien)})` : ''} und nicht
          ausgestempelt. Wann hattest du Feierabend?
        </p>
        <label className="feld">
          <span>Feierabend {kickerDatum(offen.datum)}</span>
          <ZeitFeld
            className="eingabe zeit-gross"
            value={uhrzeit}
            onChange={(v) => {
              setUhrzeit(v);
              setFehler(null);
            }}
          />
        </label>
        <p className="neben klein">Vorgeschlagen ist die Uhrzeit, zu der du dein Soll erreicht hattest.</p>
        {fehler && <p className="fehler">{fehler}</p>}
        <button
          type="button"
          className="knopf knopf-haupt"
          disabled={!uhrzeit}
          onClick={() => speichern(zeitpunkt(offen.datum, uhrzeit))}
        >
          Feierabend eintragen
        </button>
        <button type="button" className="textknopf" onClick={onNochAmArbeiten}>
          Ich arbeite noch (über Mitternacht)
        </button>
      </div>
    </Blatt>
  );
}
