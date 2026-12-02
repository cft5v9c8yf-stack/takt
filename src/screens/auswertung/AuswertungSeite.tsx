import { useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { href } from '../../app/route';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten } from '../../daten/hooks';
import { jahr, spanne, ticketStatistik, verteilung, type TicketStatistik, type Verteilung, type Zeitraum } from '../../logik/auswertung';
import { konto, summe, uebersichten, type Summe } from '../../logik/konto';
import { sollRegel, tagesArtText, type TagesUebersicht } from '../../logik/tag';
import type { Sitzung, Ticket } from '../../logik/typen';
import {
  formatDauer,
  formatSaldo,
  formatTage,
  kalenderwoche,
  kickerDatum,
  langesDatum,
  monatName,
  montagDerWoche,
  plusMonate,
  plusTage,
  STD,
  tageImMonat,
  tageZwischen,
  wochentag,
  wochentagKurz,
  wochentagName,
  zeitpunkt,
} from '../../logik/zeit';
import { IconPfeilLinks, IconPfeilRechts } from '../../ui/Icons';
import { Kennwerte, saldoKlasse } from '../../ui/Kennwerte';
import { NachtragenBlatt, type NachtragArt } from '../verlauf/NachtragenBlatt';
import { Zeitleiste } from '../verlauf/Zeitleiste';
import { KalenderTagBlatt } from './KalenderTagBlatt';

const ZEITRAEUME: [Zeitraum, string][] = [
  ['tag', 'Tag'],
  ['woche', 'Woche'],
  ['monat', 'Monat'],
  ['jahr', 'Jahr'],
];

/** Die zuletzt gewählte Ansicht bleibt, solange die App offen ist (auch nach einem Wechsel der Seite). */
let zuletzt: { art: Zeitraum; bezug: string; ausMonat: boolean } | null = null;

/** Auswertung für Tag, Woche, Monat und Jahr: Stunden, Saldo und wofür die Zeit verwendet wurde. */
export function AuswertungSeite({ g }: { g: Grunddaten }) {
  const jetzt = useUhr();
  const { heute, roh, kontext } = useRechnung(g, jetzt);
  const [art, setArtRoh] = useState<Zeitraum>(zuletzt?.art ?? 'woche');
  const [bezug, setBezugRoh] = useState(zuletzt?.bezug ?? heute);
  // Aus dem Kalender in einen Tag gesprungen: dann führt ein Link zurück zum Monat.
  const [ausMonat, setAusMonat] = useState(zuletzt?.ausMonat ?? false);
  const [kalenderTag, setKalenderTag] = useState<string | null>(null);
  const [nachtragen, setNachtragen] = useState<{ datum: string; art: NachtragArt } | null>(null);
  const merke = (a: Zeitraum, b: string, m: boolean) => (zuletzt = { art: a, bezug: b, ausMonat: m });
  const setArt = (a: Zeitraum) => {
    setArtRoh(a);
    setAusMonat(false);
    merke(a, bezug, false);
  };
  const setBezug = (b: string) => {
    setBezugRoh(b);
    merke(art, b, ausMonat);
  };
  const zeigeTag = (d: string) => {
    setArtRoh('tag');
    setBezugRoh(d);
    setAusMonat(true);
    merke('tag', d, true);
  };
  const zurueckZumMonat = () => {
    setArtRoh('monat');
    setAusMonat(false);
    merke('monat', bezug, false);
  };
  const { von, bis } = spanne(art, bezug);
  const tage = uebersichten(tageZwischen(von, bis), roh, kontext);
  const s = summe(tage);
  // Soll zählt erst ab dem Kontostart; bei Monat und Jahr nur bis heute, passend zum Saldo.
  const bisHeute = (art === 'monat' || art === 'jahr') && bis >= heute;
  const sollAnzeigeMs = tage
    .filter((t) => t.datum >= g.einst.kontoStart && (!bisHeute || t.datum <= heute))
    .reduce((x, t) => x + t.sollMs, 0);
  const k = konto(roh, { ...kontext, startsaldoMin: g.einst.kontoStartsaldoMin });

  // Ticketzeiten und interne Leistung im Zeitraum (nach dem Tag ihres Beginns).
  const taetigkeiten = useLive(async () => {
    const sitzungen = await db.sitzungen
      .where('start')
      .between(new Date(zeitpunkt(von)).toISOString(), new Date(zeitpunkt(plusTage(bis, 1))).toISOString(), true, false)
      .toArray();
    const tickets = await db.tickets.bulkGet([...new Set(sitzungen.map((x) => x.ticketId))]);
    return { sitzungen, tickets: new Map(tickets.filter((t): t is Ticket => !!t).map((t) => [t.id, t])) };
  }, [von, bis]);
  const v = taetigkeiten ? verteilung(taetigkeiten.sitzungen, taetigkeiten.tickets, g.kategorien, s.nettoMs, jetzt) : null;
  const ts = taetigkeiten ? ticketStatistik(taetigkeiten.sitzungen, taetigkeiten.tickets, g.kategorien, jetzt) : null;

  const blaettern = (richtung: -1 | 1) => {
    if (art === 'tag') setBezug(plusTage(bezug, richtung));
    if (art === 'woche') setBezug(plusTage(bezug, 7 * richtung));
    if (art === 'monat') setBezug(`${plusMonate(bezug.slice(0, 7), richtung)}-01`);
    if (art === 'jahr') setBezug(`${Number(bezug.slice(0, 4)) + richtung}-01-01`);
  };
  // Im Monat geht es bis zu einem Jahr voraus, damit du Urlaub planen kannst.
  const weiterMoeglich = art === 'monat' ? von.slice(0, 7) < plusMonate(heute.slice(0, 7), 12) : bis < heute;
  const { kicker, titel } = kopfText(art, von, heute);

  return (
    <>
      <div className="umschalter zeitraum-wahl" role="group" aria-label="Zeitraum">
        {ZEITRAEUME.map(([z, text]) => (
          <button
            key={z}
            type="button"
            aria-pressed={art === z}
            onClick={() => {
              setArtRoh(z);
              setBezugRoh(heute);
              setAusMonat(false);
              merke(z, heute, false);
            }}
          >
            {text}
          </button>
        ))}
      </div>

      <div className="tag-kopf">
        <button type="button" className="icon-knopf" onClick={() => blaettern(-1)} aria-label="Zurück">
          <IconPfeilLinks />
        </button>
        <div className="tag-kopf-mitte">
          <p className="kicker">{kicker}</p>
          <h1 className="ueberschrift">{titel}</h1>
        </div>
        {weiterMoeglich ? (
          <button type="button" className="icon-knopf" onClick={() => blaettern(1)} aria-label="Weiter">
            <IconPfeilRechts />
          </button>
        ) : (
          <span className="icon-knopf" aria-hidden="true" />
        )}
      </div>

      {art === 'tag' && ausMonat && (
        <button type="button" className="textknopf zurueck-monat" onClick={zurueckZumMonat}>
          Zurück zum Kalender {monatName(Number(bezug.slice(5, 7)))}
        </button>
      )}
      <div className="wochen-summe">
        <p className="wochen-gesamt">
          <span className="zahl gross">{formatDauer(s.nettoMs)}</span>
          {sollAnzeigeMs > 0 && (
            <span className="neben">
              {' '}
              von <span className="zahl">{formatDauer(sollAnzeigeMs)}</span> h{bisHeute ? ' bis heute' : ''}
            </span>
          )}
        </p>
        {tage.some((t) => t.zaehlt) && (
          <p className={`zahl saldo-marke ${saldoKlasse(s.saldoMs)}`} aria-label="Saldo">
            {formatSaldo(s.saldoMs)}
          </p>
        )}
      </div>

      {art === 'tag' && <TagGrafik datum={von} roh={roh} jetzt={jetzt} heute={heute} sitzungen={taetigkeiten} tag={tage[0]!} />}
      {art === 'woche' && <WochenGrafik tage={tage} heute={heute} sollProTagMs={sollRegel(von, g.einst.sollRegeln).tagessollMin * 60_000} />}
      {art === 'monat' && <MonatsKalender tage={tage} heute={heute} onTag={setKalenderTag} />}
      {art === 'jahr' && <JahresGrafik jahrZahl={Number(von.slice(0, 4))} roh={roh} kontext={kontext} heute={heute} onMonat={(m) => { setArt('monat'); setBezug(`${m}-01`); }} />}

      {v && <Wofuer v={v} />}
      {ts && ts.laengste.length > 0 && <TicketKarte st={ts} />}

      <Kennwerte werte={kennwerte(art, s)} />

      {art === 'monat' && (
        <a className="knopf nachweis-link" href={href({ seite: 'nachweis', monat: von.slice(0, 7) })}>
          Stundennachweis für {monatName(Number(von.slice(5, 7)))} ansehen
        </a>
      )}

      <section className="karte konto" aria-labelledby="konto-titel">
        <h2 id="konto-titel" className="abschnitt-titel">
          Überstundenkonto
        </h2>
        <p className={`zahl konto-saldo ${saldoKlasse(k.saldoMs)}`}>{formatSaldo(k.saldoMs)}</p>
        <p className="neben klein">
          seit {langesDatum(g.einst.kontoStart)} · {k.arbeitstage} {k.arbeitstage === 1 ? 'Arbeitstag' : 'Arbeitstage'}
        </p>
        {k.ohneEintrag.length > 0 && (
          <p className="konto-hinweis">
            {k.ohneEintrag.length === 1 ? 'Ein Arbeitstag hat' : `${k.ohneEintrag.length} Arbeitstage haben`} noch keinen
            Eintrag und {k.ohneEintrag.length === 1 ? 'zählt' : 'zählen'} mit vollem Soll.{' '}
            <a href={href({ seite: 'verlauf', datum: k.ohneEintrag[k.ohneEintrag.length - 1] })}>Im Verlauf ansehen</a>
          </p>
        )}
      </section>

      {kalenderTag && art === 'monat' && (
        <KalenderTagBlatt
          g={g}
          t={tage.find((t) => t.datum === kalenderTag)!}
          heute={heute}
          onSchliessen={() => setKalenderTag(null)}
          onAnsehen={() => {
            setKalenderTag(null);
            zeigeTag(kalenderTag);
          }}
          onNachtragen={(a) => {
            setKalenderTag(null);
            setNachtragen({ datum: kalenderTag, art: a });
          }}
        />
      )}
      {nachtragen && (
        <NachtragenBlatt g={g} datum={nachtragen.datum} art={nachtragen.art} onSchliessen={() => setNachtragen(null)} />
      )}
    </>
  );
}

function kopfText(art: Zeitraum, von: string, heute: string): { kicker: string; titel: string } {
  const jahrText = von.slice(0, 4);
  switch (art) {
    case 'tag':
      return {
        kicker: kickerDatum(von),
        titel: von === heute ? 'Heute' : von === plusTage(heute, -1) ? 'Gestern' : wochentagName(von),
      };
    case 'woche':
      return {
        kicker: wochenKicker(von),
        titel: von === montagDerWoche(heute) ? 'Diese Woche' : `Woche ${kalenderwoche(von)}`,
      };
    case 'monat':
      return { kicker: jahrText, titel: monatName(Number(von.slice(5, 7))) };
    case 'jahr':
      return { kicker: 'Jahr', titel: jahrText };
  }
}

function kennwerte(art: Zeitraum, s: Summe) {
  const tage = formatTage;
  const pause = { titel: 'Ø Pause', wert: s.pauseSchnittMs === null ? '–' : formatDauer(s.pauseSchnittMs) };
  if (art === 'tag') return [{ titel: 'Pause', wert: formatDauer(s.pauseMs) }];
  const basis = [
    { titel: 'Homeoffice', wert: tage(s.homeoffice) },
    { titel: 'Büro', wert: tage(s.buero) },
    pause,
  ];
  if (art === 'woche') return basis;
  return [...basis, { titel: 'Urlaub', wert: tage(s.urlaub) }, { titel: 'Krank', wert: tage(s.krank) }];
}

// ------------------------------------------------------------------ Wofür

/** Wofür die Arbeitszeit verwendet wurde: Tickets, interne Leistung, Sonstiges. */
function Wofuer({ v }: { v: Verteilung }) {
  if (v.nettoMs <= 0) return null;
  const teile = [
    { name: 'Tickets', ms: v.ticketMs, klasse: 'ticket' },
    { name: 'Interne Leistung', ms: v.internMs, klasse: 'intern' },
    { name: 'Sonstiges', ms: v.sonstigesMs, klasse: 'sonstiges' },
  ];
  // Einfach gerundet: gleiche Zeiten zeigen gleiche Prozente.
  const prozent = (i: number) => `${Math.round((teile[i]!.ms / v.nettoMs) * 100)} %`;
  return (
    <section className="karte wofuer" aria-labelledby="wofuer-titel">
      <h2 id="wofuer-titel" className="abschnitt-titel">
        Wofür
      </h2>
      <div className="wofuer-balken" aria-hidden="true">
        {teile.map((t) => t.ms > 0 && <span key={t.klasse} className={`wf-${t.klasse}`} style={{ flexGrow: t.ms }} />)}
      </div>
      <ul className="wofuer-liste">
        {teile.map((t, i) => (
          <li key={t.klasse}>
            <span className={`wf-punkt wf-${t.klasse}`} aria-hidden="true" />
            <span>{t.name}</span>
            <span className="zahl">{formatDauer(t.ms)}</span>
            <span className="neben zahl">{prozent(i)}</span>
          </li>
        ))}
      </ul>
      {v.internJeArt.length > 0 && (
        <ul className="wofuer-unterliste neben">
          {v.internJeArt.map((a) => (
            <li key={a.name}>
              <span>{a.name}</span>
              <span className="zahl">{formatDauer(a.ms)}</span>
            </li>
          ))}
        </ul>
      )}
      {v.tickets > 0 && (
        <p className="neben klein wofuer-tickets">
          {v.tickets === 1 ? 'Ein Ticket' : `${v.tickets} Tickets`}
          {v.ticketMedianMs !== null && v.tickets > 1 ? `, typisch ${formatDauer(v.ticketMedianMs)} je Ticket` : ''}.
        </p>
      )}
      {(v.ticketMs > 0 || v.internMs > 0) && (
        <p className="neben klein wofuer-tickets">
          Jede Leistung ist je Tag auf volle 5 Minuten aufgerundet.
          {v.ueberbuchtMs > 0 && ` Durch die Rundung ist ${formatDauer(v.ueberbuchtMs)} mehr gebucht als gearbeitet.`}
        </p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Tickets

/** Kennzahlen zu den Tickets: Erstlösung, Ø je Kategorie, die längsten Tickets. */
function TicketKarte({ st }: { st: TicketStatistik }) {
  const max = Math.max(...st.jeKategorie.map((k) => k.schnittMs));
  return (
    <section className="karte ticket-karte" aria-labelledby="tickets-titel">
      <h2 id="tickets-titel" className="abschnitt-titel">
        Tickets
      </h2>
      <div className="ticket-zahlen">
        <p>
          <span className="zahl gross">{st.abgeschlossen}</span>
          <span className="neben">abgeschlossen</span>
        </p>
        {st.erstloesung !== null && (
          <p>
            <span className="zahl gross">{Math.round(st.erstloesung * 100)} %</span>
            <span className="neben">beim ersten Anlauf gelöst</span>
          </p>
        )}
      </div>
      {st.jeKategorie.length > 0 && (
        <>
          <p className="feld-titel">Durchschnitt je Kategorie</p>
          <ul className="kat-balken">
            {st.jeKategorie.map((k, i) => (
              <li key={k.name}>
                <span className="kat-name">
                  {k.name} <span className="neben">· {k.anzahl}</span>
                </span>
                <span className="kat-spur" aria-hidden="true">
                  <span className={i === 0 ? 'laengster' : ''} style={{ width: `${(k.schnittMs / max) * 100}%` }} />
                </span>
                <span className="zahl">{formatDauer(k.schnittMs)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="feld-titel">Am längsten</p>
      <ul className="laengste">
        {st.laengste.map((t) => (
          <li key={t.nummer}>
            <span className="zahl">{t.nummer}</span>
            <span className="neben">
              {[t.kategorie, t.sitzungen > 1 ? `${t.sitzungen} Anläufe` : null].filter(Boolean).join(' · ')}
            </span>
            <span className="zahl">{formatDauer(t.ms)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ Grafiken

function TagGrafik({
  datum,
  roh,
  jetzt,
  heute,
  sitzungen,
  tag,
}: {
  datum: string;
  roh: ReturnType<typeof useRechnung>['roh'];
  jetzt: number;
  heute: string;
  sitzungen: { sitzungen: Sitzung[]; tickets: Map<string, Ticket> } | undefined;
  tag: TagesUebersicht;
}) {
  const abschnitte = roh.abschnitteNachTag.get(datum) ?? [];
  if (abschnitte.length === 0) {
    return <p className="neben leer-hinweis">{tag.ohneEintrag ? 'Für diesen Tag ist nichts eingetragen.' : 'An diesem Tag ist nichts gestempelt.'}</p>;
  }
  return (
    <Zeitleiste
      datum={datum}
      abschnitte={abschnitte}
      sitzungen={sitzungen?.sitzungen ?? []}
      intern={new Set([...(sitzungen?.tickets.values() ?? [])].filter((t) => t.art === 'intern').map((t) => t.id))}
      jetzt={jetzt}
      sollUm={null}
      istHeute={datum === heute}
    />
  );
}

function WochenGrafik({ tage, heute, sollProTagMs }: { tage: TagesUebersicht[]; heute: string; sollProTagMs: number }) {
  // Mo–Fr immer, Sa und So nur, wenn gearbeitet wurde.
  const saeulen = tage.filter((t, i) => i < 5 || t.gestempelt);
  const maxMs = Math.max(10 * STD, ...saeulen.map((t) => t.nettoMs));
  return (
    <figure className="saeulen" aria-label="Arbeitszeit je Tag">
      <div className="saeulen-flaeche">
        {sollProTagMs > 0 && (
          <div className="soll-linie" style={{ bottom: `${(sollProTagMs / maxMs) * 100}%` }}>
            <span>Soll {formatDauer(sollProTagMs)} h</span>
          </div>
        )}
        {saeulen.map((t) => (
          <Saeule key={t.datum} t={t} maxMs={maxMs} heute={heute} />
        ))}
      </div>
      <div className="saeulen-tage" aria-hidden="true">
        {saeulen.map((t) => (
          <span key={t.datum} className={t.datum === heute ? 'heute' : undefined}>
            {wochentagKurz(t.datum)}
          </span>
        ))}
      </div>
      <figcaption className="zl-legende">
        <span>
          <i className="lg-arbeit" /> Homeoffice
        </span>
        <span>
          <i className="lg-ticket" /> Büro
        </span>
        <span>
          <i className="lg-frei" /> Urlaub, krank, Feiertag
        </span>
      </figcaption>
    </figure>
  );
}

function Saeule({ t, maxMs, heute }: { t: TagesUebersicht; maxMs: number; heute: string }) {
  const frei = !t.gestempelt && (t.typ === 'urlaub' || t.typ === 'krank' || t.typ === 'feiertag' || t.typ === 'gleitzeit');
  const kuerzel = { urlaub: 'Urlaub', krank: 'krank', feiertag: 'Feiertag', gleitzeit: 'Gleitzeit' } as Record<string, string>;
  if (t.urlaubTage === 0.5 && !t.halbFrei) kuerzel.urlaub = '½ Urlaub';
  const hoehe = frei ? 0.35 : t.nettoMs / maxMs;
  const zukunft = t.datum > heute;
  return (
    <div className="saeule-spalte">
      <span className="saeule-wert zahl">{frei ? kuerzel[t.typ] : t.gestempelt ? formatDauer(t.nettoMs) : ''}</span>
      <div
        className={`saeule ${frei ? 'saeule-frei' : t.ort === 'buero' ? 'saeule-buero' : 'saeule-ho'}${zukunft ? ' zukunft' : ''}`}
        style={{ height: `${Math.max(frei || t.gestempelt ? 2 : 0, hoehe * 100)}%` }}
      />
    </div>
  );
}

/** Monat als Kalender (Mo–So): Netto je Tag, Farbe nach Saldo, Abwesenheiten mit Kürzel. */
function MonatsKalender({ tage, heute, onTag }: { tage: TagesUebersicht[]; heute: string; onTag: (d: string) => void }) {
  const leer = wochentag(tage[0]!.datum) - 1;
  const kuerzel: Record<string, string> = { urlaub: 'U', krank: 'K', feiertag: 'F', gleitzeit: 'G' };
  return (
    <figure className="kalender" aria-label="Kalender des Monats">
      <div className="kalender-kopf" aria-hidden="true">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="kalender-raster">
        {Array.from({ length: leer }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {tage.map((t) => {
          const abwesend = !t.gestempelt && kuerzel[t.typ];
          // Halber Urlaub zeigt „½ U“, ein geschenkter halber Tag „½“.
          const halb = t.typ === 'urlaub' && t.urlaubTage === 0.5 && !t.halbFrei;
          const wert = abwesend
            ? `${halb ? '½ ' : ''}${kuerzel[t.typ]}`
            : t.gestempelt
              ? formatDauer(t.nettoMs)
              : t.halbFrei && t.typ === 'arbeit'
                ? '½'
                : '';
          const klasse = abwesend
            ? 'k-abwesend'
            : t.ohneEintrag
              ? 'k-leer'
              : t.zaehlt && t.sollMs > 0 && Math.floor(t.saldoMs / 60000) < 0
                ? 'k-unter'
                : t.gestempelt && t.zaehlt
                  ? 'k-ueber'
                  : t.gestempelt
                    ? 'k-offen'
                    : 'k-frei';
          return (
            <button
              key={t.datum}
              type="button"
              className={`kalender-tag ${klasse}${t.datum === heute ? ' heute' : ''}`}
              onClick={() => onTag(t.datum)}
              aria-label={`${kickerDatum(t.datum)}: ${t.gestempelt ? `${formatDauer(t.nettoMs)} Stunden` : tagesArtText(t) || 'kein Eintrag'}`}
              aria-haspopup="dialog"
            >
              <span className="k-nr">{Number(t.datum.slice(8, 10))}</span>
              <span className="k-wert zahl">{wert}</span>
            </button>
          );
        })}
      </div>
      <figcaption className="zl-legende">
        <span>
          <i className="lg-ueber" /> Soll erreicht
        </span>
        <span>
          <i className="lg-unter" /> darunter
        </span>
        <span>U Urlaub · K krank · F Feiertag · G Gleitzeit · ½ halber Tag</span>
      </figcaption>
    </figure>
  );
}

/** Jahr: zwölf Monatssäulen mit Netto, Soll als Strich. */
function JahresGrafik({
  jahrZahl,
  roh,
  kontext,
  heute,
  onMonat,
}: {
  jahrZahl: number;
  roh: ReturnType<typeof useRechnung>['roh'];
  kontext: ReturnType<typeof useRechnung>['kontext'];
  heute: string;
  onMonat: (monat: string) => void;
}) {
  const j = jahr(jahrZahl, roh, kontext);
  const sollJeMonat = j.monate.map((m) =>
    uebersichten(tageImMonat(m.monat).filter((d) => d >= kontext.einst.kontoStart && d <= heute), roh, kontext).reduce(
      (x, t) => x + t.sollMs,
      0,
    ),
  );
  const maxMs = Math.max(40 * STD, ...j.monate.map((m) => m.summe.nettoMs), ...sollJeMonat);
  return (
    <figure className="saeulen jahr" aria-label="Arbeitszeit je Monat">
      <div className="saeulen-flaeche">
        {j.monate.map((m, i) => (
          <button key={m.monat} type="button" className="saeule-spalte" onClick={() => onMonat(m.monat)} aria-label={`${m.name}: ${formatDauer(m.summe.nettoMs)} Stunden`}>
            {sollJeMonat[i]! > 0 && <span className="soll-strich" style={{ bottom: `${(sollJeMonat[i]! / maxMs) * 100}%` }} />}
            <div
              className={`saeule saeule-ho${m.monat > heute.slice(0, 7) ? ' zukunft' : ''}`}
              style={{ height: `${(m.summe.nettoMs / maxMs) * 100}%` }}
            />
          </button>
        ))}
      </div>
      <div className="saeulen-tage" aria-hidden="true">
        {j.monate.map((m) => (
          <span key={m.monat} className={m.monat === heute.slice(0, 7) ? 'heute' : undefined}>
            {m.name.slice(0, 1)}
          </span>
        ))}
      </div>
      <figcaption className="zl-legende">
        <span>
          <i className="lg-arbeit" /> Netto
        </span>
        <span>
          <i className="lg-soll-strich" /> Soll
        </span>
      </figcaption>
    </figure>
  );
}

function wochenKicker(montag: string): string {
  const freitag = plusTage(montag, 4);
  const [, m1, t1] = montag.split('-').map(Number);
  const [, m2, t2] = freitag.split('-').map(Number);
  const kurz = (m: number) => monatName(m).slice(0, 3) + (monatName(m).length > 4 ? '.' : '');
  const zeitraum = m1 === m2 ? `${t1}.–${t2}. ${monatName(m2!)}` : `${t1}. ${kurz(m1!)} – ${t2}. ${kurz(m2!)}`;
  return `KW ${kalenderwoche(montag)} · ${zeitraum}`;
}
