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
  /** Halber Tag frei vom Arbeitgeber (24.12., 31.12.). */
  halbFrei: boolean;
  /** Verbrauchte Urlaubstage an diesem Tag: 0, ½ oder 1. */
  urlaubTage: number;
}

const HALBTAG_NAME: Record<string, string> = { '12-24': 'Heiligabend', '12-31': 'Silvester' };

/**
 * Soll eines Tages (7.1): Tagessoll an Arbeitstagen mit Typ „arbeit“ oder „gleitzeit“;
 * 0 an freien Tagen, bei Urlaub, krank und an Feiertagen (die gelten als erfüllt).
 * Feiertage NRW haben immer Soll 0; Arbeit an einem Feiertag ist Mehrarbeit.
 */
export function tagesSoll(
  datum: string,
  tag: Tag | undefined,
  einst: Pick<Einstellungen, 'sollRegeln'> & { halbeFreieTage?: string[] },
): TagesSoll {
  const regel = sollRegel(datum, einst.sollRegeln);
  const arbeitstag = regel.arbeitstage.includes(wochentag(datum));
  const name = feiertag(datum);
  const voll = arbeitstag ? regel.tagessollMin * MIN : 0;
  // Halber Tag frei vom Arbeitgeber: das Soll ist dort nur halb.
  const halbFrei = arbeitstag && !name && (einst.halbeFreieTage ?? ['12-24', '12-31']).includes(datum.slice(5));
  const basis = halbFrei ? voll / 2 : voll;
  const halbName = halbFrei ? (HALBTAG_NAME[datum.slice(5)] ?? null) : null;
  const ergebnis = (typ: EffektiverTyp, sollMs: number, urlaubTage = 0, feiertagName: string | null = halbName) => ({
    typ,
    sollMs,
    feiertagName,
    arbeitstag,
    halbFrei,
    urlaubTage,
  });
  const explizit = tag?.typ;
  if (explizit === 'urlaub') {
    // An einem geschenkten halben Tag ist der Rest ein halber Urlaubstag; sonst ganz oder halb.
    if (!arbeitstag || name) return ergebnis('urlaub', 0, 0, name);
    if (halbFrei) return ergebnis('urlaub', 0, 0.5);
    return tag?.halb ? ergebnis('urlaub', voll / 2, 0.5) : ergebnis('urlaub', 0, 1);
  }
  if (explizit === 'krank' || explizit === 'feiertag') return ergebnis(explizit, 0, 0, name ?? halbName);
  if (name) return ergebnis('feiertag', 0, 0, name);
  if (explizit === 'gleitzeit') return ergebnis('gleitzeit', basis);
  if (!arbeitstag) return ergebnis('frei', 0, 0, null);
  return ergebnis('arbeit', basis);
}

/**
 * Wie der Tag heißt, ohne Ort: „Urlaub“, „½ Urlaub“, „Heiligabend, halber Tag frei“,
 * „Neujahr“. Leer bei einem normalen Arbeitstag oder freien Tag.
 */
export function tagesArtText(t: TagesSoll): string {
  if (t.typ === 'feiertag') return t.feiertagName ?? 'Feiertag';
  if (t.typ === 'urlaub') return t.urlaubTage === 0.5 && !t.halbFrei ? '½ Urlaub' : 'Urlaub';
  if (t.typ === 'arbeit' || t.typ === 'gleitzeit') {
    const halb = t.halbFrei ? `${t.feiertagName ?? 'Halber Tag'}, halber Tag frei` : '';
    if (t.typ === 'gleitzeit') return [TYP_TEXT.gleitzeit, halb].filter(Boolean).join(' · ');
    return halb;
  }
  return t.typ === 'frei' ? '' : TYP_TEXT[t.typ];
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
  einst: Pick<Einstellungen, 'sollRegeln' | 'kontoStart' | 'halbeFreieTage'>;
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
