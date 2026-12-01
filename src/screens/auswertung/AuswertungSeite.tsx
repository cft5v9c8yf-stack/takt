import { useState } from 'react';
import { useRechnung } from '../../app/rechnung';
import { href } from '../../app/route';
import { useUhr, type Grunddaten } from '../../daten/hooks';
import { konto, woche } from '../../logik/konto';
import { sollRegel, type TagesUebersicht } from '../../logik/tag';
import {
  formatDauer,
  formatSaldo,
  kalenderwoche,
  langesDatum,
  monatName,
  montagDerWoche,
  plusTage,
  STD,
  wochentagKurz,
} from '../../logik/zeit';
import { IconPfeilLinks, IconPfeilRechts } from '../../ui/Icons';
import { Kennwerte, saldoKlasse } from '../../ui/Kennwerte';

export function AuswertungSeite({ g }: { g: Grunddaten }) {
  const jetzt = useUhr();
  const { heute, roh, kontext } = useRechnung(g, jetzt);
  const [montag, setMontag] = useState(() => montagDerWoche(heute));
  const w = woche(montag, roh, kontext);
  const k = konto(roh, { ...kontext, startsaldoMin: g.einst.kontoStartsaldoMin });
  const sollProTag = sollRegel(montag, g.einst.sollRegeln).tagessollMin * 60_000;

  // Mo–Fr immer, Sa und So nur, wenn gearbeitet wurde.
  const saeulen = w.tage.filter((t, i) => i < 5 || t.gestempelt);
  const maxMs = Math.max(10 * STD, ...saeulen.map((t) => t.nettoMs));

  return (
    <>
      <div className="tag-kopf">
        <button type="button" className="icon-knopf" onClick={() => setMontag(plusTage(montag, -7))} aria-label="Vorherige Woche">
          <IconPfeilLinks />
        </button>
        <div className="tag-kopf-mitte">
          <p className="kicker">{wochenKicker(montag)}</p>
          <h1 className="ueberschrift">{montag === montagDerWoche(heute) ? 'Diese Woche' : `Woche ${kalenderwoche(montag)}`}</h1>
        </div>
        {montag < montagDerWoche(heute) ? (
          <button type="button" className="icon-knopf" onClick={() => setMontag(plusTage(montag, 7))} aria-label="Nächste Woche">
            <IconPfeilRechts />
          </button>
        ) : (
          <span className="icon-knopf" aria-hidden="true" />
        )}
      </div>

      <div className="wochen-summe">
        <p className="wochen-gesamt">
          <span className="zahl gross">{formatDauer(w.summe.nettoMs)}</span>
          <span className="neben">
            {' '}
            von <span className="zahl">{formatDauer(w.summe.sollMs)}</span> h
          </span>
        </p>
        <p className={`zahl wochen-saldo ${saldoKlasse(w.summe.saldoMs)}`} aria-label="Saldo der Woche">
          {formatSaldo(w.summe.saldoMs)}
        </p>
      </div>

      <figure className="saeulen" aria-label="Arbeitszeit je Tag">
        <div className="saeulen-flaeche">
          <div className="soll-linie" style={{ bottom: `${(sollProTag / maxMs) * 100}%` }}>
            <span>Soll {formatDauer(sollProTag)} h pro Tag</span>
          </div>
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

      <Kennwerte
        werte={[
          { titel: 'Homeoffice', wert: tageText(w.summe.homeoffice) },
          { titel: 'Büro', wert: tageText(w.summe.buero) },
          { titel: 'Ø Pause', wert: w.summe.pauseSchnittMs === null ? '–' : formatDauer(w.summe.pauseSchnittMs) },
        ]}
      />
    </>
  );
}

function tageText(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

function Saeule({ t, maxMs, heute }: { t: TagesUebersicht; maxMs: number; heute: string }) {
  const frei = !t.gestempelt && (t.typ === 'urlaub' || t.typ === 'krank' || t.typ === 'feiertag' || t.typ === 'gleitzeit');
  const kuerzel = { urlaub: 'Urlaub', krank: 'krank', feiertag: 'Feiertag', gleitzeit: 'Gleitzeit' } as Record<string, string>;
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

function wochenKicker(montag: string): string {
  const freitag = plusTage(montag, 4);
  const [, m1, t1] = montag.split('-').map(Number);
  const [, m2, t2] = freitag.split('-').map(Number);
  const kurz = (m: number) => monatName(m).slice(0, 3) + (monatName(m).length > 4 ? '.' : '');
  const zeitraum = m1 === m2 ? `${t1}.–${t2}. ${monatName(m2!)}` : `${t1}. ${kurz(m1!)} – ${t2}. ${kurz(m2!)}`;
  return `KW ${kalenderwoche(montag)} · ${zeitraum}`;
}
