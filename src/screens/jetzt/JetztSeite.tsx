import { useEffect, useRef, useState } from 'react';
import { backupSichern } from '../../app/backup';
import { InstallHinweis } from '../../app/InstallHinweis';
import { useStempel } from '../../app/Stempel';
import { leistungEintragen, speichereEinstellungen } from '../../daten/aktionen';
import { backupFaellig } from '../../logik/einstellungen';
import { versFuer } from '../../inhalt/verse';
import { leseZwischenablage } from '../../app/zwischenablage';
import { begruessung, useRechnung } from '../../app/rechnung';
import { href } from '../../app/route';
import { useTagesLeistungen, useTicketLage, useTypisch, useUhr, zeitVon, type Grunddaten, type TicketLage } from '../../daten/hooks';
import { offeneZeit } from '../../logik/verteilen';
import { VerteilenBlatt } from '../verlauf/VerteilenBlatt';
import { FeierabendBlatt } from '../verlauf/FeierabendBlatt';
import { woche } from '../../logik/konto';
import { hinweise, minutenText } from '../../logik/pause';
import { sollPrognose, type Prognose } from '../../logik/prognose';
import { uebersichtFuer } from '../../logik/konto';
import type { TagesUebersicht } from '../../logik/tag';
import { ERGEBNIS_TEXT, type Kategorie, type Ort, type TaetigkeitArt, type Ticket } from '../../logik/typen';
import { ermittleZustand, ZUSTAND_TEXT, type Zustand } from '../../logik/zustand';
import { chipName, istIntern, taetigkeitName } from '../../logik/taetigkeit';
import {
  aufMinute,
  formatDauer,
  formatSaldo,
  formatUhrzeit,
  kickerDatum,
  wochentag,
} from '../../logik/zeit';
import { HenochMotiv } from '../../ui/HenochMotiv';
import { IconZahnrad } from '../../ui/Icons';
import { Kennwerte, saldoKlasse } from '../../ui/Kennwerte';
import { OrtUmschalter } from '../../ui/OrtUmschalter';
import { NeuesTicketBlatt, uhr } from './NeuesTicketBlatt';
import { TicketAendernBlatt } from './TicketAendernBlatt';
import { TicketFertigBlatt } from './TicketFertigBlatt';
import { VergessenBlatt } from './VergessenBlatt';
import { HeuteListe } from './HeuteListe';

export function JetztSeite({ g }: { g: Grunddaten }) {
  const jetzt = useUhr();
  const { heute, roh, kontext, offenerAbschnitt } = useRechnung(g, jetzt);
  const tickets = useTicketLage();
  const { ausfuehren, melden } = useStempel();
  const [blatt, setBlatt] = useState<null | 'ticket' | 'intern' | 'fertig' | 'verteilen' | 'feierabend' | 'aendern'>(null);
  // Die Wahl gilt nur für den Tag, an dem sie getroffen wurde (die App kann über Nacht offen bleiben).
  const [ortWahlTag, setOrtWahlTag] = useState<{ datum: string; ort: Ort } | null>(null);
  const [ablage, setAblage] = useState<Promise<string | null> | null>(null);
  const [nochAmArbeiten, setNochAmArbeiten] = useState(false);

  const typisch = useTypisch(tickets?.laufendesTicket);
  const leistungen = useTagesLeistungen(heute);
  // Tastenkürzel am PC: Leertaste Pause/Weiter, T Ticket, I interne Leistung, F fertig (Esc schließt Blätter).
  const tasten = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const h = (e: KeyboardEvent) => tasten.current(e);
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  if (!tickets) return null;

  // Vergessen auszustempeln: zuerst klären, dann geht es normal weiter.
  if (offenerAbschnitt && offenerAbschnitt.datum < heute && !nochAmArbeiten) {
    return (
      <>
        <Kopf heute={heute} />
        <VergessenBlatt
          g={g}
          offen={offenerAbschnitt}
          ticketLage={tickets}
          onNochAmArbeiten={() => setNochAmArbeiten(true)}
        />
      </>
    );
  }

  /** „+ Ticket“: Zwischenablage im selben Tipp lesen, dann das Blatt öffnen. */
  const neuesTicket = () => {
    setAblage(leseZwischenablage());
    setBlatt('ticket');
  };
  const neueLeistung = () => setBlatt('intern');
  const unterbrechen = () => {
    const t = tickets.laufendesTicket;
    if (!t) return;
    void ausfuehren({ art: 'ticketUnterbrechen' }, () => `${taetigkeitName(t, g.kategorien)} ruht. Du findest es unter „Ruhend“.`);
  };
  const name = (t: Ticket) => taetigkeitName(t, g.kategorien);

  const zustand = ermittleZustand(offenerAbschnitt, tickets.offeneSitzung);
  tasten.current = (e: KeyboardEvent) => {
    const ziel = e.target as HTMLElement | null;
    if (e.metaKey || e.ctrlKey || e.altKey || blatt !== null) return;
    if (document.querySelector('[role=dialog]')) return;
    if (ziel?.closest('input, textarea, select, [contenteditable]')) return;
    const t = tickets.laufendesTicket;
    if (e.key === ' ') {
      if (zustand === 'arbeit' || zustand === 'ticket') {
        e.preventDefault();
        void ausfuehren({ art: 'pause' }, (x) => `Pause seit ${formatUhrzeit(x)}`);
      } else if (zustand === 'pause') {
        e.preventDefault();
        void ausfuehren({ art: 'weiter' }, (x) => `Weiter um ${formatUhrzeit(x)}`);
      }
    } else if ((e.key === 't' || e.key === 'T') && zustand !== 'pause') {
      e.preventDefault();
      setBlatt('ticket');
    } else if ((e.key === 'i' || e.key === 'I') && zustand !== 'pause') {
      e.preventDefault();
      setBlatt('intern');
    } else if ((e.key === 'f' || e.key === 'F') && zustand === 'ticket' && t) {
      e.preventDefault();
      if (istIntern(t)) void ausfuehren({ art: 'ticketFertig', ergebnis: null }, () => `${name(t)} beendet`);
      else setBlatt('fertig');
    }
  };
  // Wer über Mitternacht weiterarbeitet, sieht weiter den angefangenen Arbeitstag.
  const arbeitstag = offenerAbschnitt && offenerAbschnitt.datum < heute ? offenerAbschnitt.datum : heute;
  const tag = uebersichtFuer(arbeitstag, roh, kontext);
  // Vor dem Start rechnet die Prognose mit der gerundeten Minute, wie das Stempeln selbst.
  const prognose = sollPrognose(
    roh.abschnitteNachTag.get(arbeitstag) ?? [],
    tag.sollMs,
    g.einst.pausenregeln,
    zustand === 'feierabend' ? aufMinute(jetzt) : jetzt,
  );
  const w = woche(heute, roh, kontext);
  const ortWahl = ortWahlTag?.datum === heute ? ortWahlTag.ort : null;
  const setOrtWahl = (o: Ort) => setOrtWahlTag({ datum: heute, ort: o });
  const ort: Ort = ortWahl ?? roh.tage.get(heute)?.ort ?? g.einst.ortJeWochentag[wochentag(heute)] ?? 'homeoffice';
  const kategorie = (id?: string) => g.kategorien.find((k) => k.id === id)?.name;

  const startText = (art: TaetigkeitArt, nummer: string, kategorieId: string | null) => () =>
    art === 'intern' ? `${g.kategorien.find((k) => k.id === kategorieId)?.name ?? 'Interne Leistung'} gestartet` : `Ticket ${nummer} gestartet`;

  const blaetter = (
    <>
      {blatt === 'verteilen' && (
        <VerteilenBlatt g={g} datum={heute} onSchliessen={() => setBlatt(null)} onFeierabend={() => setBlatt('feierabend')} />
      )}
      {blatt === 'feierabend' && <FeierabendBlatt g={g} datum={heute} onSchliessen={() => setBlatt(null)} />}
      {(blatt === 'ticket' || blatt === 'intern') && (
        <NeuesTicketBlatt
          g={g}
          lage={tickets}
          zwischenablage={ablage}
          start={blatt}
          onSchliessen={() => setBlatt(null)}
          onStarten={async (art, nummer, kategorieId, stichwort) => {
            const ok = await ausfuehren(
              { art: 'ticketStarten', taetigkeit: art, nummer, kategorieId, stichwort, ort },
              startText(art, nummer, kategorieId),
            );
            if (ok) setBlatt(null);
          }}
          onEintragen={async (kategorieId, stichwort, zeit) => {
            try {
              const nein = await leistungEintragen({ kategorieId, stichwort, ...zeit });
              if (nein) return nein;
            } catch (e) {
              console.error(e);
              return 'Das ließ sich nicht speichern.';
            }
            const name = g.kategorien.find((k) => k.id === kategorieId)?.name ?? 'Interne Leistung';
            melden(
              'minuten' in zeit
                ? `${name} mit ${dauerText(zeit.minuten * 60000)} eingetragen.`
                : `${name} von ${uhr(zeit.von)} bis ${uhr(zeit.bis)} eingetragen.`,
            );
            setBlatt(null);
            return null;
          }}
        />
      )}
      {blatt === 'aendern' && tickets.laufendesTicket && (
        <TicketAendernBlatt g={g} ticket={tickets.laufendesTicket} onSchliessen={() => setBlatt(null)} />
      )}
      {blatt === 'fertig' && tickets.laufendesTicket && (
        <TicketFertigBlatt
          nummer={tickets.laufendesTicket.nummer}
          onSchliessen={() => setBlatt(null)}
          onErgebnis={async (ergebnis) => {
            const nummer = tickets.laufendesTicket!.nummer;
            setBlatt(null);
            await ausfuehren({ art: 'ticketFertig', ergebnis }, () => `Ticket ${nummer}: ${ERGEBNIS_TEXT[ergebnis]}`);
          }}
          onUnterbrechen={() => {
            setBlatt(null);
            unterbrechen();
          }}
        />
      )}
    </>
  );

  if (zustand === 'feierabend') {
    return (
      <>
        <Kopf heute={heute} />
        <BackupErinnerung g={g} heute={heute} />
        <h1 className="ueberschrift begruessung">
          {tag.gestempelt ? 'Schönen Feierabend' : begruessung(jetzt)}
          {g.einst.name ? `, ${g.einst.name}` : ''}.
        </h1>
        {!tag.gestempelt && tag.typ === 'arbeit' && new Date(jetzt).getHours() >= 17 ? (
          <p className="satz">
            Heute ist noch nichts eingetragen. Hattest du frei, Urlaub oder warst du krank?{' '}
            <a href={href({ seite: 'verlauf', datum: heute })}>Im Verlauf eintragen</a>
          </p>
        ) : (
          <VorStart tag={tag} p={prognose} />
        )}
        {tag.gestempelt && leistungen && (
          <OffeneZeit
            offenMs={offeneZeit(tag.nettoMs, leistungen.sitzungen, jetzt)}
            onVerteilen={() => setBlatt('verteilen')}
            onFeierabend={() => setBlatt('feierabend')}
          />
        )}
        <Tagesvers datum={heute} />
        <div className="motiv">
          <HenochMotiv breite={250} voll />
        </div>
        <div className="stapel">
          <div className="umschalter klein ort-wahl" role="group" aria-label="Arbeitsort">
            {(['homeoffice', 'buero'] as const).map((o) => (
              <button key={o} type="button" aria-pressed={ort === o} onClick={() => setOrtWahl(o)}>
                {o === 'homeoffice' ? 'Homeoffice' : 'Büro'}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="knopf knopf-haupt"
            onClick={() => ausfuehren({ art: 'beginnen', ort }, (t) => `Arbeit begonnen um ${formatUhrzeit(t)}`)}
          >
            {tag.gestempelt ? 'Arbeit fortsetzen' : 'Arbeit beginnen'}
          </button>
          <div className="textknopf-reihe">
            <button type="button" className="textknopf" onClick={neuesTicket}>
              + Mit Ticket beginnen
            </button>
            <button type="button" className="textknopf" onClick={neueLeistung}>
              + Mit interner Leistung
            </button>
          </div>
        </div>
        <RuhendeTickets lage={tickets} jetzt={jetzt} ort={ort} kategorien={g.kategorien} titel="Weitermachen mit" />
        <p className="wochenzeile neben">
          Diese Woche: <span className="zahl">{formatDauer(w.summe.nettoMs)}</span> von{' '}
          <span className="zahl">{formatDauer(w.summe.sollMs)}</span> h · Saldo{' '}
          <span className={`zahl ${saldoKlasse(w.summe.saldoMs)}`}>{formatSaldo(w.summe.saldoMs)}</span>
        </p>
        {blaetter}
      </>
    );
  }

  const laufendes = tickets.laufendesTicket;
  const pausenDauer = offenerAbschnitt && zustand === 'pause' ? jetzt - Date.parse(offenerAbschnitt.start) : 0;
  const grosseZeit =
    zustand === 'ticket' && laufendes
      ? zeitVon(tickets, laufendes.id, jetzt)
      : zustand === 'pause'
        ? pausenDauer
        : tag.nettoMs;
  const meldungen = zustand === 'pause' ? [] : hinweise(tag.nettoMs, tag.pausenDauern, g.einst.pausenregeln, g.einst.hoechstMin);
  const anteil = tag.sollMs > 0 ? Math.min(1, tag.nettoMs / tag.sollMs) : 1;

  return (
    <>
      <Kopf heute={heute} />
      <BackupErinnerung g={g} heute={heute} />
      <p className={`zustand zustand-${zustand === 'ticket' && laufendes && istIntern(laufendes) ? 'intern' : zustand}`}>
        <span className="zustand-punkt" aria-hidden="true" />
        {zustand === 'ticket' && laufendes && istIntern(laufendes) ? 'Interne Leistung' : ZUSTAND_TEXT[zustand]}
        {zustand === 'pause' && tickets.pausiertesTicket && (
          <span className="neben"> · {name(tickets.pausiertesTicket)} ruht</span>
        )}
      </p>
      {zustand === 'ticket' && laufendes && (
        <div className="ticket-kopf">
          <h1 className="ueberschrift">
            <button type="button" className="ticket-titel-knopf" onClick={() => setBlatt('aendern')} aria-label={`${name(laufendes)} ändern`}>
              {name(laufendes)}
              <span className="ticket-aendern">ändern</span>
            </button>
          </h1>
          {istIntern(laufendes)
            ? laufendes.stichwort && <p className="neben">{laufendes.stichwort}</p>
            : (kategorie(laufendes.kategorieId) || laufendes.stichwort) && (
                <p className="neben">{[kategorie(laufendes.kategorieId), laufendes.stichwort].filter(Boolean).join(' · ')}</p>
              )}
        </div>
      )}
      <p className="grosse-zeit zahl" aria-live="off">
        {formatDauer(grosseZeit)}
      </p>
      {zustand === 'ticket' && laufendes && typisch && (
        <Typisch zeitMs={zeitVon(tickets, laufendes.id, jetzt)} medianMs={typisch.medianMs} kategorie={kategorie(laufendes.kategorieId) ?? ''} />
      )}
      <p className="grosse-zeit-unter neben">
        {zustand === 'ticket'
          ? laufendes && istIntern(laufendes)
            ? 'So lange bist du schon dabei.'
            : 'So lange arbeitest du an diesem Ticket.'
          : zustand === 'pause'
            ? `Pause seit ${formatUhrzeit(Date.parse(offenerAbschnitt!.start))}`
            : 'So lange hast du heute gearbeitet.'}
      </p>

      {meldungen.map((m) => (
        <p key={m.art} className="hinweis" role="alert">
          {m.text}
        </p>
      ))}

      <div className="stapel knoepfe">
        {zustand === 'arbeit' && (
          <div className="knopf-reihe">
            <button type="button" className="knopf knopf-haupt" onClick={neuesTicket}>
              + Ticket
            </button>
            <button
              type="button"
              className="knopf"
              onClick={() => ausfuehren({ art: 'pause' }, (t) => `Pause seit ${formatUhrzeit(t)}`)}
            >
              Pause
            </button>
          </div>
        )}
        {zustand === 'arbeit' && (
          <button type="button" className="textknopf" onClick={neueLeistung}>
            + Interne Leistung
          </button>
        )}
        {zustand === 'ticket' && (
          <>
            <div className="knopf-reihe">
              <button
                type="button"
                className="knopf knopf-haupt"
                onClick={() =>
                  laufendes && istIntern(laufendes)
                    ? ausfuehren({ art: 'ticketFertig', ergebnis: null }, () => `${name(laufendes)} beendet`)
                    : setBlatt('fertig')
                }
              >
                {laufendes && istIntern(laufendes) ? 'Fertig' : 'Ticket fertig'}
              </button>
              <button
                type="button"
                className="knopf"
                onClick={() => ausfuehren({ art: 'pause' }, (t) => `Pause seit ${formatUhrzeit(t)}`)}
              >
                Pause
              </button>
            </div>
            <div className="textknopf-reihe drei">
              <button type="button" className="textknopf" onClick={unterbrechen}>
                Unterbrechen
              </button>
              <button type="button" className="textknopf" onClick={neuesTicket}>
                + Ticket
              </button>
              <button type="button" className="textknopf" onClick={neueLeistung}>
                + Interne Leistung
              </button>
            </div>
          </>
        )}
        {zustand === 'pause' && (
          <button
            type="button"
            className="knopf knopf-haupt"
            onClick={() =>
              ausfuehren({ art: 'weiter' }, (t) =>
                tickets.pausiertesTicket
                  ? `Weiter um ${formatUhrzeit(t)} mit ${name(tickets.pausiertesTicket)}`
                  : `Weiter um ${formatUhrzeit(t)}`,
              )
            }
          >
            Weiter
          </button>
        )}
      </div>

      <section className="karte arbeitstag" aria-labelledby="arbeitstag-titel">
        <div className="karte-kopf">
          <h2 id="arbeitstag-titel" className="abschnitt-titel">
            Arbeitstag
          </h2>
          <OrtUmschalter datum={arbeitstag} tag={roh.tage.get(arbeitstag)} ort={tag.ort} />
        </div>
        <p className="arbeitstag-netto">
          <span className="zahl gross">{formatDauer(tag.nettoMs)}</span>
          {tag.sollMs > 0 && (
            <span className="neben">
              {' '}
              von <span className="zahl">{formatDauer(tag.sollMs)}</span> h
            </span>
          )}
        </p>
        <div className="fortschritt" aria-hidden="true">
          <div style={{ width: `${anteil * 100}%` }} />
        </div>
        <p className="arbeitstag-prognose">{prognoseText(prognose, tag, zustand === 'pause')}</p>
        <Kennwerte
          werte={[
            { titel: 'Beginn', wert: tag.beginn !== null ? formatUhrzeit(tag.beginn) : '–' },
            { titel: 'Pause', wert: formatDauer(tag.pauseMs) },
            { titel: 'Woche', wert: formatSaldo(w.summe.saldoMs), klasse: saldoKlasse(w.summe.saldoMs) },
          ]}
        />
      </section>

      {zustand !== 'pause' && <RuhendeTickets lage={tickets} jetzt={jetzt} ort={ort} kategorien={g.kategorien} />}

      <HeuteListe g={g} datum={arbeitstag} abschnitte={roh.abschnitteNachTag.get(arbeitstag) ?? []} jetzt={jetzt} />

      <div className="feierabend-zeile">
        <button
          type="button"
          className="textknopf gedaempft"
          onClick={() => ausfuehren({ art: 'feierabend' }, (t) => `Feierabend um ${formatUhrzeit(zustand === 'pause' ? Date.parse(offenerAbschnitt!.start) : t)}`)}
        >
          Feierabend
        </button>
      </div>
      {blaetter}
    </>
  );
}

/** Ruhende Tickets als Chips; ein Tipp setzt das Ticket fort und stempelt bei Bedarf ein. */
function RuhendeTickets({
  lage,
  jetzt,
  ort,
  kategorien,
  titel = 'Ruhend',
}: {
  lage: TicketLage;
  jetzt: number;
  ort: Ort;
  kategorien: Kategorie[];
  titel?: string;
}) {
  const { ausfuehren } = useStempel();
  if (lage.ruhende.length === 0) return null;
  return (
    <section className="ruhend" aria-label={titel}>
      <h2 className="abschnitt-titel">{titel}</h2>
      <div className="chips">
        {lage.ruhende.slice(0, 12).map((t) => (
          <button
            key={t.id}
            type="button"
            className="chip"
            onClick={() =>
              ausfuehren({ art: 'ticketStarten', nummer: t.nummer, bestehend: t, ort }, () => `${taetigkeitName(t, kategorien)} geht weiter`)
            }
            aria-label={`${taetigkeitName(t, kategorien)} fortsetzen, bisher ${formatDauer(zeitVon(lage, t.id, jetzt))}`}
          >
            {istIntern(t) && <span className="punkt punkt-intern" aria-hidden="true" />}
            <span className={istIntern(t) ? undefined : 'zahl'}>{chipName(t, kategorien)}</span>
            <span className="neben zahl">{formatDauer(zeitVon(lage, t.id, jetzt))}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** „Typisch“-Linie: Markierung beim Median der Kategorie; wird es länger, ist der Balken voll. */
function Typisch({ zeitMs, medianMs, kategorie }: { zeitMs: number; medianMs: number; kategorie: string }) {
  const laenger = zeitMs > medianMs;
  const skala = medianMs / 0.75;
  return (
    <div className="typisch" aria-label={`Typisch für ${kategorie}: ${formatDauer(medianMs)}`}>
      <div className="typisch-spur" aria-hidden="true">
        <span style={{ width: `${laenger ? 100 : Math.min(100, (zeitMs / skala) * 100)}%` }} />
        <i style={{ left: '75%' }} />
      </div>
      <p className="neben klein">
        Typisch für {kategorie}: {minutenText(medianMs)}
        {laenger ? ' · heute länger' : ''}
      </p>
    </div>
  );
}

/** Der Bibelvers des Tages, wortgetreu nach Luther 1912. */
function Tagesvers({ datum }: { datum: string }) {
  const v = versFuer(datum);
  return (
    <blockquote className="tagesvers">
      <p>„{v.text}“</p>
      <cite>{v.stelle}</cite>
    </blockquote>
  );
}

function Kopf({ heute }: { heute: string }) {
  return (
    <>
      <div className="seite-kopf">
        <p className="kicker">{kickerDatum(heute)}</p>
        <a className="icon-knopf kopf-zahnrad" href={href({ seite: 'einstellungen' })} aria-label="Einstellungen">
          <IconZahnrad />
        </a>
      </div>
      <InstallHinweis />
    </>
  );
}

/** Freitags einmal in der Woche: dezente Erinnerung ans Backup. */
function BackupErinnerung({ g, heute }: { g: Grunddaten; heute: string }) {
  const { melden } = useStempel();
  if (!backupFaellig(g.einst, heute)) return null;
  return (
    <section className="karte backup-karte" aria-label="Erinnerung an das Backup">
      <p>Deine Daten liegen nur auf diesem Gerät. Sichere sie einmal in der Woche als Backup.</p>
      <div className="knopf-reihe">
        <button
          type="button"
          className="knopf knopf-klein"
          onClick={() => speichereEinstellungen({ backupErinnertAm: heute }).catch(console.error)}
        >
          Später
        </button>
        <button
          type="button"
          className="knopf knopf-haupt knopf-klein"
          onClick={async () => {
            try {
              if (await backupSichern()) melden('Backup gesichert.');
            } catch (e) {
              console.error(e);
              melden('Das Backup ließ sich nicht sichern.');
            }
          }}
        >
          Backup sichern
        </button>
      </div>
    </section>
  );
}

function freiText(tag: TagesUebersicht): string {
  switch (tag.typ) {
    case 'feiertag':
      return tag.feiertagName ? `Heute ist ${tag.feiertagName}, ein Feiertag.` : 'Heute ist ein Feiertag.';
    case 'urlaub':
      return tag.halbFrei && tag.feiertagName ? `Heute ist ${tag.feiertagName} und du hast Urlaub.` : 'Heute hast du Urlaub.';
    case 'krank':
      return 'Heute bist du krankgemeldet. Gute Besserung.';
    case 'gleitzeit':
      return 'Heute baust du Gleitzeit ab.';
    default:
      return 'Heute ist kein Arbeitstag.';
  }
}

/** Vor Arbeitsbeginn: wann Feierabend ist, wenn du jetzt anfängst, und woraus sich das ergibt. */
function VorStart({ tag, p }: { tag: TagesUebersicht; p: Prognose }) {
  // Nach dem Feierabend: eine ruhige Bilanz des Tages statt einer Aufforderung weiterzumachen.
  if (tag.gestempelt) {
    const diff = tag.nettoMs - tag.sollMs;
    const bilanz =
      tag.sollMs === 0
        ? 'Das sind alles Überstunden.'
        : Math.abs(diff) < 60_000
          ? 'Das ist genau dein Soll.'
          : diff > 0
            ? `Das sind ${dauerText(diff)} mehr als dein Soll.`
            : `Bis zum Soll fehlen ${dauerText(-diff)}.`;
    return (
      <p className="satz">
        Heute hast du {dauerText(tag.nettoMs)} gearbeitet. {bilanz}
      </p>
    );
  }
  if (p.art === 'kein-soll') return <p className="satz">{freiText(tag)}</p>;
  // Vor Arbeitsbeginn steht statt der Prognose der Vers des Tages (Andreas, 02.12.2026);
  // nur ein halber Tag wird eigens genannt.
  if (p.art === 'offen' && tag.nettoMs === 0) {
    const soll = stundenText(tag.sollMs);
    if (tag.halbFrei && tag.typ === 'arbeit')
      return (
        <p className="satz">
          Heute ist {tag.feiertagName ?? 'ein halber Tag frei'}. Du arbeitest nur einen halben Tag, dein Soll sind {soll}.
        </p>
      );
    if (tag.typ === 'urlaub' && tag.urlaubTage === 0.5)
      return <p className="satz">Heute hast du einen halben Tag Urlaub, dein Soll sind {soll}.</p>;
    return null;
  }
  if (p.art === 'erreicht')
    return (
      <p className="satz">
        Dein Soll für heute ist erreicht{p.plusMs >= 60_000 ? `, du bist ${formatDauer(p.plusMs)} h drüber` : ''}.
      </p>
    );
  const anfang = tag.nettoMs > 0 ? 'Machst du jetzt weiter' : 'Fängst du jetzt an';
  const teile = [`${tag.nettoMs > 0 ? 'noch ' : ''}${stundenText(p.restMs)} Arbeit`];
  if (p.fehlendePauseMs > 0) teile.push(`${minutenText(p.fehlendePauseMs)} Pause`);
  return (
    <>
      <p className="satz">
        {anfang}, hast du um <span className="zahl">{formatUhrzeit(p.um)}</span> Feierabend.
      </p>
      <p className="satz-unter neben">{teile.join(' und ')}</p>
    </>
  );
}

/** Für Sätze: „15 Minuten“, „7:45 Stunden“, „8 Stunden“. */
function dauerText(ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 60) return minutenText(min * 60000);
  if (min % 60 === 0) return min === 60 ? '1 Stunde' : `${min / 60} Stunden`;
  return `${formatDauer(min * 60000)} Stunden`;
}

/** „8 Stunden“, „1 Stunde“, „3:10 h“ */
function stundenText(ms: number): string {
  const min = Math.ceil(ms / 60000 - 1e-9);
  if (min % 60 !== 0) return `${formatDauer(min * 60000)} h`;
  return min === 60 ? '1 Stunde' : `${min / 60} Stunden`;
}

function prognoseText(p: Prognose, tag: TagesUebersicht, inPause: boolean): string {
  if (p.art === 'kein-soll') return `${freiText(tag)} Was du heute arbeitest, sind Überstunden.`;
  if (p.art === 'erreicht') {
    const drueber = p.plusMs >= 60_000 ? ` Du bist ${formatDauer(p.plusMs)} h drüber.` : '';
    return `Dein Soll ist seit ${formatUhrzeit(p.seit)} erreicht.${drueber}`;
  }
  const um = formatUhrzeit(p.um);
  if (inPause) {
    return p.fehlendePauseMs > 0
      ? `Machst du in ${minutenText(p.fehlendePauseMs)} weiter, hast du um ${um} Feierabend.`
      : `Machst du jetzt weiter, hast du um ${um} Feierabend.`;
  }
  return p.fehlendePauseMs > 0
    ? `Feierabend um ${um}, wenn du noch ${minutenText(p.fehlendePauseMs)} Pause machst.`
    : `Feierabend um ${um}.`;
}

export type { Zustand };

/** Nach dem Feierabend: Arbeitszeit, die noch keiner Leistung gehört (ab 5 Minuten). */
function OffeneZeit({ offenMs, onVerteilen, onFeierabend }: { offenMs: number; onVerteilen: () => void; onFeierabend: () => void }) {
  if (offenMs < 5 * 60_000) return null;
  return (
    <section className="karte offen-karte stapel" aria-labelledby="offen-titel">
      <h2 id="offen-titel" className="karte-titel">
        {formatDauer(offenMs)} noch nicht zugeordnet
      </h2>
      <p className="neben klein">Diese Zeit gehört noch zu keinem Ticket und keiner internen Leistung.</p>
      <button type="button" className="knopf knopf-haupt" onClick={onVerteilen}>
        Offene Zeit verteilen
      </button>
      <button type="button" className="textknopf" onClick={onFeierabend}>
        Keine Arbeit? Feierabend ändern
      </button>
    </section>
  );
}
