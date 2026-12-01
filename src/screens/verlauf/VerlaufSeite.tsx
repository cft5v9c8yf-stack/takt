import { useMemo, useRef, useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { geheZu, href } from '../../app/route';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten } from '../../daten/hooks';
import { uebersichtFuer } from '../../logik/konto';
import { sollPrognose } from '../../logik/prognose';
import { TYP_TEXT, type TagesUebersicht } from '../../logik/tag';
import { ORT_TEXT, type Sitzung, type Ticket } from '../../logik/typen';
import { baueAblauf, type AblaufEintrag } from '../../logik/verlauf';
import {
  formatDauer,
  formatSaldo,
  formatUhrzeit,
  kickerDatum,
  plusTage,
  tageZwischen,
  wochentagKurz,
  wochentagName,
  zeitpunkt,
} from '../../logik/zeit';
import { IconPfeilLinks, IconPfeilRechts } from '../../ui/Icons';
import { Kennwerte, saldoKlasse } from '../../ui/Kennwerte';
import { BearbeitenBlatt } from './BearbeitenBlatt';
import { NachtragenBlatt, type NachtragArt } from './NachtragenBlatt';
import { Zeitleiste } from './Zeitleiste';

export function VerlaufSeite({ g, datum: gewaehlt }: { g: Grunddaten; datum?: string }) {
  const jetzt = useUhr();
  const { heute, roh, kontext } = useRechnung(g, jetzt);
  const datum = gewaehlt && gewaehlt <= heute ? gewaehlt : heute;
  const [bearbeiten, setBearbeiten] = useState<AblaufEintrag | null>(null);
  const [nachtragen, setNachtragen] = useState<{ datum: string; art: NachtragArt } | null>(null);
  const [anzahlTage, setAnzahlTage] = useState(21);

  // Ticketzeiten, die an diesem Tag begonnen haben, mit ihren Tickets.
  const tagesTickets = useLive(async () => {
    const von = new Date(zeitpunkt(datum)).toISOString();
    const bis = new Date(zeitpunkt(plusTage(datum, 1))).toISOString();
    const sitzungen = await db.sitzungen.where('start').between(von, bis, true, false).toArray();
    const tickets = await db.tickets.bulkGet([...new Set(sitzungen.map((s) => s.ticketId))]);
    return { sitzungen, tickets: new Map(tickets.filter((t): t is Ticket => !!t).map((t) => [t.id, t])) };
  }, [datum]);

  const tag = uebersichtFuer(datum, roh, kontext);
  const abschnitte = roh.abschnitteNachTag.get(datum) ?? [];
  const sitzungen: Sitzung[] = tagesTickets?.sitzungen ?? [];
  const ablauf = baueAblauf(abschnitte, sitzungen, tagesTickets?.tickets ?? new Map(), g.kategorien, jetzt);
  const prognose = sollPrognose(abschnitte, tag.sollMs, g.einst.pausenregeln, jetzt);
  const sollUm = prognose.art === 'erreicht' ? prognose.seit : prognose.art === 'offen' && datum === heute ? prognose.um : null;

  const letzteTage = useMemo(
    () => tageZwischen(plusTage(heute, -(anzahlTage - 1)), heute).reverse(),
    [heute, anzahlTage],
  );

  const ueberschrift = datum === heute ? 'Heute' : datum === plusTage(heute, -1) ? 'Gestern' : wochentagName(datum);

  return (
    <>
      <div className="tag-kopf">
        <a className="icon-knopf" href={href({ seite: 'verlauf', datum: plusTage(datum, -1) })} aria-label="Vorheriger Tag">
          <IconPfeilLinks />
        </a>
        <div className="tag-kopf-mitte">
          <p className="kicker">{kickerDatum(datum)}</p>
          <h1 className="ueberschrift">{ueberschrift}</h1>
        </div>
        {datum < heute ? (
          <a className="icon-knopf" href={href({ seite: 'verlauf', datum: plusTage(datum, 1) })} aria-label="Nächster Tag">
            <IconPfeilRechts />
          </a>
        ) : (
          <span className="icon-knopf" aria-hidden="true" />
        )}
      </div>

      <p className="tag-art neben">{tagArt(tag, heute, g.einst.kontoStart)}</p>

      <Kennwerte
        werte={[
          { titel: 'Netto', wert: formatDauer(tag.nettoMs) },
          { titel: 'Pause', wert: formatDauer(tag.pauseMs) },
          { titel: 'Tickets', wert: String(tagesTickets?.tickets.size ?? 0) },
          ...(tag.zaehlt
            ? [{ titel: 'Saldo', wert: formatSaldo(tag.saldoMs), klasse: tag.ohneEintrag ? '' : saldoKlasse(tag.saldoMs) }]
            : []),
        ]}
      />

      {abschnitte.length > 0 && (
        <Zeitleiste datum={datum} abschnitte={abschnitte} sitzungen={sitzungen} jetzt={jetzt} sollUm={sollUm} istHeute={datum === heute} />
      )}

      <section className="ablauf" aria-labelledby="ablauf-titel">
        <h2 id="ablauf-titel" className="abschnitt-titel">
          Ablauf
        </h2>
        {ablauf.length === 0 ? (
          <p className="neben">
            {tag.ohneEintrag
              ? 'Für diesen Tag hast du noch nichts eingetragen.'
              : datum === heute
                ? 'Heute ist noch nichts gestempelt.'
                : 'An diesem Tag ist nichts gestempelt.'}
          </p>
        ) : (
          <ul className="ablauf-liste">
            {ablauf.map((e) => (
              <li key={e.art === 'abschnitt' ? e.abschnitt.id : e.sitzung.id}>
                <button
                  type="button"
                  className={`ablauf-zeile ablauf-${e.art === 'abschnitt' ? e.abschnitt.art : 'ticket'}`}
                  onClick={() => setBearbeiten(e)}
                >
                  <span className="zahl ablauf-zeit">{formatUhrzeit(e.start)}</span>
                  <span className="ablauf-punkt" aria-hidden="true" />
                  <span className="ablauf-titel">{e.titel}</span>
                  <span className="zahl ablauf-dauer">{e.laeuft ? `läuft · ${formatDauer(e.dauerMs)}` : formatDauer(e.dauerMs)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="knopf-reihe verlauf-knoepfe">
          <button type="button" className="knopf" onClick={() => setNachtragen({ datum, art: 'arbeitszeit' })}>
            Tag nachtragen
          </button>
          <button type="button" className="knopf" onClick={() => setNachtragen({ datum, art: 'tagestyp' })}>
            Urlaub, krank …
          </button>
        </div>
        {abschnitte.some((a) => a.art === 'arbeit') && (
          <button type="button" className="textknopf pause-nachtragen" onClick={() => setNachtragen({ datum, art: 'pause' })}>
            Pause vergessen? Hier nachtragen
          </button>
        )}
      </section>

      <section className="letzte-tage" aria-labelledby="letzte-titel">
        <h2 id="letzte-titel" className="abschnitt-titel">
          Letzte Tage
        </h2>
        <p className="neben klein nur-touch">Nach links wischen, um Urlaub, krank oder Gleitzeit einzutragen.</p>
        <ul className="tage-liste">
          {letzteTage.map((d) => (
            <TagZeile
              key={d}
              art={(t) => tagArt(t, heute, g.einst.kontoStart)}
              t={uebersichtFuer(d, roh, kontext)}
              aktiv={d === datum}
              onWischen={() => setNachtragen({ datum: d, art: 'tagestyp' })}
            />
          ))}
        </ul>
        <button type="button" className="textknopf" onClick={() => setAnzahlTage(anzahlTage + 28)}>
          Weitere Tage zeigen
        </button>
      </section>

      {bearbeiten && (
        <BearbeitenBlatt g={g} eintrag={bearbeiten} sitzungenDesTages={sitzungen} onSchliessen={() => setBearbeiten(null)} />
      )}
      {nachtragen && (
        <NachtragenBlatt g={g} datum={nachtragen.datum} art={nachtragen.art} onSchliessen={() => setNachtragen(null)} />
      )}
    </>
  );
}

function tagArt(t: TagesUebersicht, heute: string, kontoStart: string): string {
  if (t.ohneEintrag) return 'Ohne Eintrag';
  // Vor dem ersten Eintrag gab es das Stundenbuch noch nicht: dort steht nichts.
  if (t.typ === 'arbeit' && !t.gestempelt && t.datum < kontoStart && t.datum < heute) return '';
  const teile: string[] = [];
  if (t.typ === 'feiertag' && t.feiertagName) teile.push(t.feiertagName);
  else if (t.typ !== 'arbeit') teile.push(TYP_TEXT[t.typ][0]!.toUpperCase() + TYP_TEXT[t.typ].slice(1));
  if (t.gestempelt && t.ort) teile.push(ORT_TEXT[t.ort]);
  if (t.typ === 'arbeit' && !t.gestempelt) teile.push('Arbeitstag');
  return teile.join(' · ');
}

/** Eine Zeile der letzten Tage. Tippen öffnet den Tag, nach links wischen setzt den Tagestyp. */
function TagZeile({
  t,
  aktiv,
  art,
  onWischen,
}: {
  t: TagesUebersicht;
  aktiv: boolean;
  art: (t: TagesUebersicht) => string;
  onWischen: () => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const wischt = useRef(false);
  const frei = (t.typ === 'frei' || t.typ === 'feiertag') && !t.gestempelt;

  return (
    <li className="tag-zeile-huelle">
      <span className="tag-zeile-aktion" aria-hidden="true">
        Tagestyp
      </span>
      <a
        href={href({ seite: 'verlauf', datum: t.datum })}
        className={`tag-zeile${aktiv ? ' aktiv' : ''}${frei ? ' frei' : ''}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onClick={(e) => {
          if (wischt.current) {
            e.preventDefault();
            wischt.current = false;
          } else {
            e.preventDefault();
            geheZu({ seite: 'verlauf', datum: t.datum });
          }
        }}
        onTouchStart={(e) => {
          const p = e.touches[0]!;
          start.current = { x: p.clientX, y: p.clientY };
        }}
        onTouchMove={(e) => {
          if (!start.current) return;
          const p = e.touches[0]!;
          const x = p.clientX - start.current.x;
          if (Math.abs(p.clientY - start.current.y) > Math.abs(x)) return;
          if (x < -8) wischt.current = true;
          setDx(Math.max(-96, Math.min(0, x)));
        }}
        onTouchEnd={() => {
          if (dx < -60) onWischen();
          setDx(0);
          start.current = null;
        }}
      >
        <span className="tag-zeile-datum">
          <span className="zahl">{wochentagKurz(t.datum)}</span> <span className="zahl">{t.datum.slice(8, 10)}.{t.datum.slice(5, 7)}.</span>
        </span>
        <span className="tag-zeile-art">{art(t)}</span>
        <span className="zahl tag-zeile-netto">{t.gestempelt ? formatDauer(t.nettoMs) : ''}</span>
        <span className={`zahl tag-zeile-saldo ${t.ohneEintrag || !t.zaehlt ? 'neben' : saldoKlasse(t.saldoMs)}`}>
          {t.zaehlt && t.saldoMs !== 0 ? formatSaldo(t.saldoMs) : ''}
        </span>
      </a>
    </li>
  );
}
