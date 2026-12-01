import type { Abschnitt, Einstellungen, Ort, SollRegel, Tag } from './typen';
import { feiertag } from './feiertage';
import { MIN, wochentag } from './zeit';

/** Dauer eines Abschnitts oder einer Sitzung; ein laufender zählt bis jetzt. */
export function dauer(e: { start: string; ende: string | null }, jetzt: number): number {
  const start = Date.parse(e.start);
  const ende = e.ende ? Date.parse(e.ende) : jetzt;
  return Math.max(0, ende - start);
}

export interface TagesZeiten {
  nettoMs: number;
  pauseMs: number;
  /** Dauer jeder Pause, für die Pflichtpause (Blöcke ab 15 Minuten). */
  pausenDauern: number[];
  beginn: number | null;
  /** Ende des letzten Abschnitts; null, solange etwas läuft oder nichts gestempelt ist. */
  ende: number | null;
  laeuft: boolean;
  laeuftPause: boolean;
}

/** Netto und Pause aus den Abschnitten eines Tages (zugeordnet nach dem Tag des Beginns). */
export function tagesZeiten(abschnitte: Abschnitt[], jetzt: number): TagesZeiten {
  let nettoMs = 0;
  let pauseMs = 0;
  const pausenDauern: number[] = [];
  let beginn: number | null = null;
  let ende: number | null = null;
  let laeuft = false;
  let laeuftPause = false;
  for (const a of abschnitte) {
    const d = dauer(a, jetzt);
    if (a.art === 'arbeit') {
      nettoMs += d;
      const s = Date.parse(a.start);
      if (beginn === null || s < beginn) beginn = s;
    } else {
      pauseMs += d;
      pausenDauern.push(d);
    }
    if (a.ende === null) {
      laeuft = true;
      if (a.art === 'pause') laeuftPause = true;
    } else {
      const e = Date.parse(a.ende);
      if (ende === null || e > ende) ende = e;
    }
  }
  return { nettoMs, pauseMs, pausenDauern, beginn, ende: laeuft ? null : ende, laeuft, laeuftPause };
}

// ------------------------------------------------------------------ Soll

/** Die Regel, die an diesem Tag gilt: die mit dem spätesten „ab“ bis zu diesem Tag. */
export function sollRegel(datum: string, regeln: SollRegel[]): SollRegel {
  const sortiert = [...regeln].sort((a, b) => a.ab.localeCompare(b.ab));
  let gilt = sortiert[0]!;
  for (const r of sortiert) if (r.ab <= datum) gilt = r;
  return gilt;
}

export type EffektiverTyp = 'arbeit' | 'urlaub' | 'krank' | 'feiertag' | 'gleitzeit' | 'frei';

export const TYP_TEXT: Record<EffektiverTyp, string> = {
  arbeit: 'Arbeit',
  urlaub: 'Urlaub',
  krank: 'krank',
  feiertag: 'Feiertag',
  gleitzeit: 'Gleitzeit-Abbau',
  frei: 'frei',
};

export interface TagesSoll {
  typ: EffektiverTyp;
  sollMs: number;
  feiertagName: string | null;
  /** Arbeitstag laut Regel (Mo–Fr), unabhängig von Urlaub oder Feiertag. */
  arbeitstag: boolean;
}

/**
 * Soll eines Tages (7.1): Tagessoll an Arbeitstagen mit Typ „arbeit“ oder „gleitzeit“;
 * 0 an freien Tagen, bei Urlaub, krank und an Feiertagen (die gelten als erfüllt).
 * Feiertage NRW haben immer Soll 0; Arbeit an einem Feiertag ist Mehrarbeit.
 */
export function tagesSoll(datum: string, tag: Tag | undefined, einst: Pick<Einstellungen, 'sollRegeln'>): TagesSoll {
  const regel = sollRegel(datum, einst.sollRegeln);
  const arbeitstag = regel.arbeitstage.includes(wochentag(datum));
  const name = feiertag(datum);
  const voll = arbeitstag ? regel.tagessollMin * MIN : 0;
  const explizit = tag?.typ;
  if (explizit === 'urlaub' || explizit === 'krank' || explizit === 'feiertag') {
    return { typ: explizit, sollMs: 0, feiertagName: name, arbeitstag };
  }
  if (name) return { typ: 'feiertag', sollMs: 0, feiertagName: name, arbeitstag };
  if (explizit === 'gleitzeit') return { typ: 'gleitzeit', sollMs: voll, feiertagName: null, arbeitstag };
  if (!arbeitstag) return { typ: 'frei', sollMs: 0, feiertagName: null, arbeitstag };
  return { typ: 'arbeit', sollMs: voll, feiertagName: null, arbeitstag };
}

// ------------------------------------------------------------------ Tagesübersicht

export interface TagesUebersicht extends TagesZeiten, TagesSoll {
  datum: string;
  ort: Ort | null;
  saldoMs: number;
  /** Vergangener Arbeitstag ohne Stempel und ohne Tagestyp (nach dem Kontostart). */
  ohneEintrag: boolean;
  /** Fließt in Wochensaldo und Überstundenkonto ein. */
  zaehlt: boolean;
  gestempelt: boolean;
}

export interface Kontext {
  einst: Pick<Einstellungen, 'sollRegeln' | 'kontoStart'>;
  jetzt: number;
  heute: string;
}

/**
 * Alles über einen Tag. Gezählt wird ab dem Kontostart: vergangene Tage immer, heute erst
 * nach Feierabend (oder bei Gleitzeit-Abbau), künftige nie.
 */
export function tagesUebersicht(
  datum: string,
  tag: Tag | undefined,
  abschnitte: Abschnitt[],
  { einst, jetzt, heute }: Kontext,
): TagesUebersicht {
  const zeiten = tagesZeiten(abschnitte, jetzt);
  const soll = tagesSoll(datum, tag, einst);
  const gestempelt = abschnitte.some((a) => a.art === 'arbeit');
  const imKonto = datum >= einst.kontoStart;
  let zaehlt = false;
  if (imKonto && datum < heute) zaehlt = true;
  if (imKonto && datum === heute) zaehlt = (gestempelt && !zeiten.laeuft) || soll.typ === 'gleitzeit';
  const ohneEintrag = imKonto && datum < heute && soll.typ === 'arbeit' && !gestempelt;
  return {
    datum,
    ...zeiten,
    ...soll,
    ort: tag?.ort ?? null,
    saldoMs: zeiten.nettoMs - soll.sollMs,
    ohneEintrag,
    zaehlt,
    gestempelt,
  };
}

/** Abschnitte nach Tag gruppieren. */
export function nachTag(abschnitte: Abschnitt[]): Map<string, Abschnitt[]> {
  const karte = new Map<string, Abschnitt[]>();
  for (const a of abschnitte) {
    const liste = karte.get(a.datum);
    if (liste) liste.push(a);
    else karte.set(a.datum, [a]);
  }
  for (const liste of karte.values()) liste.sort((a, b) => a.start.localeCompare(b.start));
  return karte;
}
