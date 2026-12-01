import type { Abschnitt, Tag } from './typen';
import { nachTag, tagesUebersicht, type Kontext, type TagesUebersicht } from './tag';
import { MIN, montagDerWoche, plusTage, tageImMonat, tageZwischen } from './zeit';

export interface Rohdaten {
  tage: Map<string, Tag>;
  abschnitteNachTag: Map<string, Abschnitt[]>;
}

export function rohdaten(tage: Tag[], abschnitte: Abschnitt[]): Rohdaten {
  return { tage: new Map(tage.map((t) => [t.datum, t])), abschnitteNachTag: nachTag(abschnitte) };
}

export function uebersichtFuer(datum: string, roh: Rohdaten, kontext: Kontext): TagesUebersicht {
  return tagesUebersicht(datum, roh.tage.get(datum), roh.abschnitteNachTag.get(datum) ?? [], kontext);
}

export function uebersichten(daten: string[], roh: Rohdaten, kontext: Kontext): TagesUebersicht[] {
  return daten.map((d) => uebersichtFuer(d, roh, kontext));
}

export interface Summe {
  nettoMs: number;
  pauseMs: number;
  sollMs: number;
  /** Summe der Tagessalden der Tage, die zählen. */
  saldoMs: number;
  homeoffice: number;
  buero: number;
  urlaub: number;
  krank: number;
  feiertage: number;
  gleitzeit: number;
  /** Tage mit gestempelter Arbeit. */
  arbeitstage: number;
  /** Durchschnittliche Pause an Tagen mit Arbeit. */
  pauseSchnittMs: number | null;
}

/** Summen über Tage. Soll und Netto über alle Tage, der Saldo nur über die, die zählen. */
export function summe(tage: TagesUebersicht[]): Summe {
  const s: Summe = {
    nettoMs: 0,
    pauseMs: 0,
    sollMs: 0,
    saldoMs: 0,
    homeoffice: 0,
    buero: 0,
    urlaub: 0,
    krank: 0,
    feiertage: 0,
    gleitzeit: 0,
    arbeitstage: 0,
    pauseSchnittMs: null,
  };
  let pausenAnArbeitstagen = 0;
  for (const t of tage) {
    s.nettoMs += t.nettoMs;
    s.pauseMs += t.pauseMs;
    s.sollMs += t.sollMs;
    if (t.zaehlt) s.saldoMs += t.saldoMs;
    if (t.gestempelt) {
      s.arbeitstage += 1;
      pausenAnArbeitstagen += t.pauseMs;
      if (t.ort === 'homeoffice') s.homeoffice += 1;
      if (t.ort === 'buero') s.buero += 1;
    }
    // Urlaub und krank zählen nur an Arbeitstagen, wie im Urlaubskonto.
    if (t.typ === 'urlaub' && t.arbeitstag) s.urlaub += 1;
    if (t.typ === 'krank' && t.arbeitstag) s.krank += 1;
    if (t.typ === 'feiertag' && t.arbeitstag) s.feiertage += 1;
    if (t.typ === 'gleitzeit') s.gleitzeit += 1;
  }
  if (s.arbeitstage > 0) s.pauseSchnittMs = pausenAnArbeitstagen / s.arbeitstage;
  return s;
}

export interface Woche {
  montag: string;
  tage: TagesUebersicht[];
  summe: Summe;
}

/** Die Woche (Mo–So) um ein Datum. */
export function woche(datum: string, roh: Rohdaten, kontext: Kontext): Woche {
  const montag = montagDerWoche(datum);
  const tage = uebersichten(tageZwischen(montag, plusTage(montag, 6)), roh, kontext);
  return { montag, tage, summe: summe(tage) };
}

export function monat(monat: string, roh: Rohdaten, kontext: Kontext): { tage: TagesUebersicht[]; summe: Summe } {
  const tage = uebersichten(tageImMonat(monat), roh, kontext);
  return { tage, summe: summe(tage) };
}

export interface Konto {
  saldoMs: number;
  arbeitstage: number;
  ohneEintrag: string[];
}

/** Überstundenkonto: Startsaldo plus alle Tagessalden vom Kontostart bis heute. */
export function konto(roh: Rohdaten, kontext: Kontext & { startsaldoMin: number }): Konto {
  const { einst, heute } = kontext;
  if (einst.kontoStart > heute) return { saldoMs: kontext.startsaldoMin * MIN, arbeitstage: 0, ohneEintrag: [] };
  const tage = uebersichten(tageZwischen(einst.kontoStart, heute), roh, kontext);
  const s = summe(tage);
  return {
    saldoMs: kontext.startsaldoMin * MIN + s.saldoMs,
    arbeitstage: s.arbeitstage,
    ohneEintrag: tage.filter((t) => t.ohneEintrag).map((t) => t.datum),
  };
}
