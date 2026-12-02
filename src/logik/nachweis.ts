import { summe, uebersichten, type Rohdaten, type Summe } from './konto';
import { tagesArtText, type Kontext, type TagesUebersicht } from './tag';
import { ORT_TEXT } from './typen';
import { MIN, plusTage, tageImMonat, tageZwischen } from './zeit';

export interface NachweisZeile {
  tag: TagesUebersicht;
  /** Ort oder Tagesart, z. B. „Büro“, „Urlaub“, „Neujahr“. */
  art: string;
  beginn: number | null;
  ende: number | null;
  /** Zeit zwischen Beginn und Ende, in der nicht gearbeitet wurde. So gilt: Ende − Beginn − Pause = Netto. */
  pauseMs: number | null;
  nettoMs: number | null;
  /** Nur an Tagen, die im Konto zählen. */
  sollMs: number | null;
  saldoMs: number | null;
  wochenende: boolean;
}

export interface Nachweis {
  zeilen: NachweisZeile[];
  summe: Summe;
  /** Summen der Spalten Pause und Soll. */
  pauseMs: number;
  sollMs: number;
  uebertragMs: number;
  standMs: number;
}

function art(t: TagesUebersicht): string {
  if (t.ohneEintrag) return 'ohne Eintrag';
  if (t.typ === 'feiertag') return t.feiertagName ?? 'Feiertag';
  const ort = t.gestempelt && t.ort ? ORT_TEXT[t.ort] : '';
  // Halbe Tage: „½ Urlaub · Büro“, „Büro · Heiligabend, halber Tag frei“.
  const name = tagesArtText(t);
  return t.typ === 'arbeit' ? [ort, name].filter(Boolean).join(' · ') : [name, ort].filter(Boolean).join(' · ');
}

/** Kontostand am Ende eines Tages: Startsaldo plus alle zählenden Salden bis dahin. */
export function kontoStandBis(datum: string, roh: Rohdaten, kontext: Kontext, startsaldoMin: number): number {
  if (datum < kontext.einst.kontoStart) return startsaldoMin * MIN;
  const tage = uebersichten(tageZwischen(kontext.einst.kontoStart, datum), roh, kontext);
  return startsaldoMin * MIN + summe(tage).saldoMs;
}

/** Der Stundennachweis eines Monats: eine Zeile je Tag, Summen und Überstundenkonto. */
export function nachweis(monat: string, roh: Rohdaten, kontext: Kontext, startsaldoMin: number): Nachweis {
  const daten = tageImMonat(monat);
  const tage = uebersichten(daten, roh, kontext);
  const zeilen: NachweisZeile[] = tage.map((t) => {
    const fertig = t.gestempelt && !t.laeuft && t.beginn !== null && t.ende !== null;
    const spanne = fertig ? t.ende! - t.beginn! : null;
    return {
      tag: t,
      art: art(t),
      beginn: t.gestempelt ? t.beginn : null,
      ende: fertig ? t.ende : null,
      pauseMs: spanne !== null ? spanne - t.nettoMs : null,
      nettoMs: t.gestempelt ? t.nettoMs : null,
      sollMs: t.zaehlt && t.sollMs > 0 ? t.sollMs : null,
      saldoMs: t.zaehlt && (t.sollMs > 0 || t.gestempelt) ? t.saldoMs : null,
      wochenende: t.typ === 'frei' && !t.gestempelt,
    };
  });
  const uebertragMs = kontoStandBis(plusTage(daten[0]!, -1), roh, kontext, startsaldoMin);
  const s = summe(tage);
  return {
    zeilen,
    summe: s,
    pauseMs: zeilen.reduce((x, z) => x + (z.pauseMs ?? 0), 0),
    sollMs: zeilen.reduce((x, z) => x + (z.sollMs ?? 0), 0),
    uebertragMs,
    standMs: kontoStandBis(daten[daten.length - 1]!, roh, kontext, startsaldoMin),
  };
}
