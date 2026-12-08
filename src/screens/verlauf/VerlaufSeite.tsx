import { useMemo, useRef, useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { geheZu, href } from '../../app/route';
import { db } from '../../daten/db';
import { useLive, useUhr, type Grunddaten } from '../../daten/hooks';
import { summe, uebersichtFuer } from '../../logik/konto';
import { sollPrognose } from '../../logik/prognose';
import { tagesArtText, type TagesUebersicht } from '../../logik/tag';
import { taetigkeitName } from '../../logik/taetigkeit';
import { gebuchtJeTicket, RUNDUNG_MIN } from '../../logik/tickets';
import { ORT_TEXT, type Sitzung, type Ticket } from '../../logik/typen';
import { baueAblauf, type AblaufEintrag } from '../../logik/verlauf';
import { offeneZeit } from '../../logik/verteilen';
import {
  formatDauer,
  formatSaldo,
  formatUhrzeit,
  kalenderwoche,
  kickerDatum,
  montagDerWoche,
  plusTage,
  tageZwischen,
  wochentagKurz,
  wochentagName,
  zeitpunkt,
} from '../../logik/zeit';
import { IconPfeilLinks, IconPfeilRechts } from '../../ui/Icons';
import { Kennwerte, saldoKlasse } from '../../ui/Kennwerte';
import { BearbeitenBlatt, loeschKorrekturen } from './BearbeitenBlatt';
import { useStempel } from '../../app/Stempel';
import { korrigiere, umkehren } from '../../daten/aktionen';
import { WischZeile } from '../../ui/WischZeile';
import { NachtragenBlatt, type NachtragArt } from './NachtragenBlatt';
import { VerteilenBlatt } from './VerteilenBlatt';
import { FeierabendBlatt } from './FeierabendBlatt';
import { Zeitleiste } from './Zeitleiste';
import { OrtUmschalter } from '../../ui/OrtUmschalter';

export function VerlaufSeite({ g, datum: gewaehlt }: { g: Grunddaten; datum?: string }) {
  const jetzt = useUhr();
  const { heute, roh, kontext } = useRechnung(g, jetzt);
  const datum = gewaehlt && gewaehlt <= heute ? gewaehlt : heute;
  const [bearbeiten, setBearbeiten] = useState<AblaufEintrag | null>(null);
  const [gewischt, setGewischt] = useState<string | null>(null);
  const { melden } = useStempel();
  const [nachtragen, setNachtragen] = useState<{ datum: string; art: NachtragArt } | null>(null);
  const [verteilen, setVerteilen] = useState(false);
  const [feierabend, setFeierabend] = useState(false);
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

  // Löschen per Wischen: sofort, mit „Rückgängig“ in der Leiste; beides steht im Protokoll.
  const wischLoeschen = async (e: AblaufEintrag) => {
    setGewischt(null);
    try {
      const korrekturen = await loeschKorrekturen(e, sitzungen);
      await korrigiere(korrekturen);
      const mit = korrekturen.filter((k) => k.objekt === 'Sitzung').length;
      const text =
        e.art === 'abschnitt' && mit > 0
          ? `Arbeitszeit gelöscht, ${mit === 1 ? 'eine Ticketzeit' : `${mit} Ticketzeiten`} darin mit.`
          : `${e.titel} gelöscht.`;
      melden(text, () => korrigiere(umkehren(korrekturen)));
    } catch (err) {
      console.error(err);
      melden('Das ließ sich nicht löschen.');
    }
  };
  const prognose = sollPrognose(abschnitte, tag.sollMs, g.einst.pausenregeln, jetzt);
  const sollUm = prognose.art === 'erreicht' ? prognose.seit : prognose.art === 'offen' && datum === heute ? prognose.um : null;

  const letzteTage = useMemo(
    () => tageZwischen(plusTage(heute, -(anzahlTage - 1)), heute).reverse(),
    [heute, anzahlTage],
  );
  const aeltesterEintrag = useMemo(() => {
    const daten = [...g.tage.map((t) => t.datum), ...(g.abschnitte[0] ? [g.abschnitte[0].datum] : [])].sort();
    return daten[0] ?? null;
  }, [g.tage, g.abschnitte]);
  const wochen = useMemo(() => {
    const gruppen: { montag: string; tage: string[] }[] = [];
    for (const d of letzteTage) {
      const m = montagDerWoche(d);
      const letzte = gruppen[gruppen.length - 1];
      if (letzte && letzte.montag === m) letzte.tage.push(d);
      else gruppen.push({ montag: m, tage: [d] });
    }
    return gruppen;
  }, [letzteTage]);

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

      {tag.gestempelt ? (
        <div className="tag-art">
          {tag.typ !== 'arbeit' && <span className="neben">{tagArt({ ...tag, gestempelt: false }, heute, g.einst.kontoStart)}</span>}
          <OrtUmschalter datum={datum} tag={roh.tage.get(datum)} ort={tag.ort} />
        </div>
      ) : (
        <p className="tag-art neben">{tagArt(tag, heute, g.einst.kontoStart)}</p>
      )}

      <Kennwerte
        werte={[
          { titel: 'Netto', wert: formatDauer(tag.nettoMs) },
          { titel: 'Pause', wert: formatDauer(tag.pauseMs) },
          { titel: 'Tickets', wert: String([...(tagesTickets?.tickets.values() ?? [])].filter((t) => t.art !== 'intern').length) },
          ...(tag.zaehlt
            ? [{ titel: 'Saldo', wert: formatSaldo(tag.saldoMs), klasse: tag.ohneEintrag ? '' : saldoKlasse(tag.saldoMs) }]
            : []),
        ]}
      />

      {abschnitte.length > 0 && (
        <Zeitleiste
          datum={datum}
          abschnitte={abschnitte}
          sitzungen={sitzungen}
          intern={new Set([...(tagesTickets?.tickets.values() ?? [])].filter((t) => t.art === 'intern').map((t) => t.id))}
          jetzt={jetzt}
          sollUm={sollUm}
          istHeute={datum === heute}
        />
      )}

      <Gebucht
        gebucht={gebuchtJeTicket(sitzungen, jetzt)}
        tickets={tagesTickets?.tickets ?? new Map()}
        nettoMs={tag.nettoMs}
        offenMs={tagesTickets ? offeneZeit(tag.nettoMs, sitzungen, jetzt) : 0}
        name={(t) => taetigkeitName(t, g.kategorien)}
        onVerteilen={() => setVerteilen(true)}
        onFeierabend={() => setFeierabend(true)}
      />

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
          <p className="neben klein ablauf-hinweis">Tippe auf einen Eintrag, um ihn zu ändern. Zum Löschen wischst du ihn nach links.</p>
        )}
        {ablauf.length > 0 && (
          <ul className="ablauf-liste">
            {ablauf.map((e) => {
              const id = e.art === 'abschnitt' ? e.abschnitt.id : e.sitzung.id;
              return (
              <li key={id}>
                <WischZeile
                  offen={gewischt === id}
                  aus={e.laeuft}
                  onOffen={(o) => setGewischt(o ? id : null)}
                  onLoeschen={() => wischLoeschen(e)}
                >
                <button
                  type="button"
                  className={`ablauf-zeile ablauf-${e.art === 'abschnitt' ? e.abschnitt.art : e.intern ? 'intern' : 'ticket'}`}
                  onClick={() => setBearbeiten(e)}
                >
                  <span className="zahl ablauf-zeit">
                    {formatUhrzeit(e.start)}
                    {!e.laeuft && <span className="ablauf-bis">{formatUhrzeit(e.start + e.dauerMs)}</span>}
                  </span>
                  <span className="ablauf-punkt" aria-hidden="true" />
                  <span className="ablauf-titel">{e.titel}</span>
                  <span className="zahl ablauf-dauer">{e.laeuft ? `läuft · ${formatDauer(e.dauerMs)}` : formatDauer(e.dauerMs)}</span>
                </button>
                </WischZeile>
              </li>
              );
            })}
          </ul>
        )}
        {abschnitte.some((a) => a.art === 'arbeit') && (
          <button type="button" className="knopf feierabend-knopf" onClick={() => setFeierabend(true)}>
            Feierabend ändern
          </button>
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
          Letzte Wochen
        </h2>
        <p className="neben klein nur-touch">Nach links wischen, um Urlaub, krank oder Gleitzeit einzutragen.</p>
        {wochen.map((w) => {
          const tage = w.tage.map((d) => uebersichtFuer(d, roh, kontext));
          // Wie bei Clockodo: freie Tage ohne Eintrag erscheinen nicht, ebenso leere Tage vor dem Kontostart.
          const sichtbar = tage.filter(
            (t) => !(t.typ === 'frei' && !t.gestempelt) && !(t.typ === 'arbeit' && !t.gestempelt && t.datum < g.einst.kontoStart && t.datum < heute),
          );
          if (sichtbar.length === 0) return null;
          const s = summe(tage);
          const zaehlt = tage.some((t) => t.zaehlt);
          return (
            <div key={w.montag} className="woche-gruppe">
              <div className="woche-kopf">
                <span className="woche-titel">
                  {w.montag === montagDerWoche(heute) ? 'Diese Woche' : `KW ${kalenderwoche(w.montag)}`}
                </span>
                <span className="woche-summe zahl">
                  {formatDauer(s.nettoMs)} h
                  {zaehlt && (
                    <span className={saldoKlasse(s.saldoMs)}>
                      {' · '}
                      {formatSaldo(s.saldoMs)}
                    </span>
                  )}
                </span>
              </div>
              <ul className="tage-karte">
                {sichtbar.map((t) => (
                  <TagZeile
                    key={t.datum}
                    t={t}
                    heute={heute}
                    art={tagArt(t, heute, g.einst.kontoStart)}
                    aktiv={t.datum === datum}
                    onWischen={() => setNachtragen({ datum: t.datum, art: 'tagestyp' })}
                  />
                ))}
              </ul>
            </div>
          );
        })}
        {aeltesterEintrag !== null && aeltesterEintrag < letzteTage[letzteTage.length - 1]! && (
          <button type="button" className="textknopf weitere-tage" onClick={() => setAnzahlTage(anzahlTage + 28)}>
            Ältere Wochen zeigen
          </button>
        )}
      </section>

      {bearbeiten && (
        <BearbeitenBlatt g={g} eintrag={bearbeiten} sitzungenDesTages={sitzungen} tickets={tagesTickets?.tickets} onSchliessen={() => setBearbeiten(null)} />
      )}
      {verteilen && (
        <VerteilenBlatt
          g={g}
          datum={datum}
          onSchliessen={() => setVerteilen(false)}
          onFeierabend={() => {
            setVerteilen(false);
            setFeierabend(true);
          }}
        />
      )}
      {feierabend && <FeierabendBlatt g={g} datum={datum} onSchliessen={() => setFeierabend(false)} />}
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
  const name = tagesArtText(t);
  if (name) teile.push(name[0]!.toUpperCase() + name.slice(1));
  if (t.gestempelt && t.ort) teile.push(ORT_TEXT[t.ort]);
  if (t.typ === 'arbeit' && !t.gestempelt && !t.halbFrei) teile.push('Arbeitstag');
  return teile.join(' · ');
}

/** Eine Zeile der letzten Tage. Tippen öffnet den Tag, nach links wischen setzt den Tagestyp. */
function TagZeile({
  t,
  heute,
  aktiv,
  art,
  onWischen,
}: {
  t: TagesUebersicht;
  heute: string;
  aktiv: boolean;
  art: string;
  onWischen: () => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const wischt = useRef(false);
  const abwesend = !t.gestempelt && (t.typ === 'urlaub' || t.typ === 'krank' || t.typ === 'feiertag' || t.typ === 'gleitzeit');
  const leer = !t.gestempelt && !abwesend;
  // Balken: Netto im Verhältnis zum Soll, Büro in sun, Homeoffice in accent.
  const anteil = t.gestempelt ? Math.min(1, t.nettoMs / Math.max(t.sollMs, t.nettoMs, 1)) : 0;

  return (
    <li className="tag-zeile-huelle">
      <span className="tag-zeile-aktion" aria-hidden="true">
        Tagestyp
      </span>
      <a
        href={href({ seite: 'verlauf', datum: t.datum })}
        className={`tag-zeile${aktiv ? ' aktiv' : ''}${leer ? ' leer' : ''}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        aria-current={aktiv ? 'date' : undefined}
        onClick={(e) => {
          e.preventDefault();
          if (wischt.current) wischt.current = false;
          else geheZu({ seite: 'verlauf', datum: t.datum });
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
        <span className={`tz-datum${t.datum === heute ? ' heute' : ''}`}>
          <span className="tz-wt">{wochentagKurz(t.datum)}</span>
          <span className="tz-tag zahl">
            {t.datum.slice(8, 10)}.{t.datum.slice(5, 7)}.
          </span>
        </span>
        <span className="tz-mitte">
          {abwesend ? (
            <span className="tz-marke">{art}</span>
          ) : t.ohneEintrag ? (
            <span className="tz-marke tz-marke-leer">{art}</span>
          ) : (
            <span className="tz-art">{art || '\u00a0'}</span>
          )}
          {t.gestempelt && (
            <span className="tz-balken" aria-hidden="true">
              <span className={t.ort === 'buero' ? 'buero' : ''} style={{ width: `${anteil * 100}%` }} />
            </span>
          )}
        </span>
        <span className="tz-rechts">
          <span className="tz-netto zahl">{t.gestempelt ? formatDauer(t.nettoMs) : ''}</span>
          {t.zaehlt && (t.gestempelt || t.ohneEintrag || t.sollMs > 0) && Math.floor(t.saldoMs / 60000) !== 0 && (
            <span className={`tz-saldo zahl ${t.ohneEintrag ? 'neben' : saldoKlasse(t.saldoMs)}`}>{formatSaldo(t.saldoMs)}</span>
          )}
        </span>
        <IconPfeilRechts groesse={16} />
      </a>
    </li>
  );
}

/** Was an diesem Tag gebucht ist: jede Leistung auf volle 5 Minuten aufgerundet. */
function Gebucht({
  gebucht,
  tickets,
  nettoMs,
  offenMs,
  name,
  onVerteilen,
  onFeierabend,
}: {
  gebucht: Map<string, number>;
  tickets: Map<string, Ticket>;
  nettoMs: number;
  offenMs: number;
  name: (t: Ticket) => string;
  onVerteilen: () => void;
  onFeierabend: () => void;
}) {
  const zeilen = [...gebucht]
    .map(([id, ms]) => ({ ticket: tickets.get(id), ms }))
    .filter((z): z is { ticket: Ticket; ms: number } => !!z.ticket);
  if (zeilen.length === 0 && offenMs < 60_000) return null;
  const summe = zeilen.reduce((a, z) => a + z.ms, 0);
  const mehr = summe - nettoMs;
  return (
    <section className="gebucht" aria-labelledby="gebucht-titel">
      <h2 id="gebucht-titel" className="abschnitt-titel">
        Gebucht
      </h2>
      {offenMs >= 60_000 && zeilen.length > 0 && (
        <div className="offen-balken" aria-hidden="true">
          <span className="ob-verteilt" style={{ flexGrow: summe }} />
          <span className="schraffur" style={{ flexGrow: offenMs }} />
        </div>
      )}
      <ul className="gebucht-liste">
        {zeilen.map((z) => (
          <li key={z.ticket.id}>
            <span>{name(z.ticket)}</span>
            <span className="zahl">{formatDauer(z.ms)}</span>
          </li>
        ))}
        {zeilen.length > 1 && (
          <li className="gebucht-summe">
            <span>Zusammen</span>
            <span className="zahl">{formatDauer(summe)}</span>
          </li>
        )}
      </ul>
      {offenMs >= 60_000 && (
        <>
          <div className="offen-zeile">
            <span className="schraffur" aria-hidden="true" />
            <div className="oz-text">
              <div>Noch nicht zugeordnet</div>
              <div className="neben klein">von {formatDauer(nettoMs)} Arbeitszeit</div>
            </div>
            <span className="oz-wert zahl">{formatDauer(offenMs)}</span>
          </div>
          <div className="offen-links">
            <button type="button" className="textknopf" onClick={onVerteilen}>
              Offene Zeit verteilen
            </button>
            <button type="button" className="textknopf" onClick={onFeierabend}>
              Feierabend ändern
            </button>
          </div>
        </>
      )}
      {zeilen.length > 0 && (
        <p className="neben klein">
          Jede Leistung ist auf volle {RUNDUNG_MIN} Minuten aufgerundet. Im Ablauf darunter stehen die genauen Zeiten.
          {mehr > 0 && ` Durch die Rundung ist ${formatDauer(mehr)} mehr gebucht als gearbeitet.`}
        </p>
      )}
    </section>
  );
}

