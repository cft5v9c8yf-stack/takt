import type { Abschnitt, Sitzung } from './typen';
import { formatUhrzeit } from './zeit';

interface Spanne {
  start: number;
  ende: number;
}

const spanne = (e: { start: string; ende: string | null }, jetzt: number): Spanne => ({
  start: Date.parse(e.start),
  ende: e.ende ? Date.parse(e.ende) : Math.max(jetzt, Date.parse(e.start)),
});

const ueberschneiden = (a: Spanne, b: Spanne) => a.start < b.ende && b.start < a.ende;
const enthaelt = (aussen: Spanne, innen: Spanne) => aussen.start <= innen.start && innen.ende <= aussen.ende;

function grundpruefung(k: { start: string; ende: string | null }, jetzt: number): string | null {
  const s = Date.parse(k.start);
  if (Number.isNaN(s)) return 'Bitte gib einen Beginn ein.';
  if (s > jetzt) return 'Der Beginn liegt in der Zukunft.';
  if (k.ende !== null) {
    const e = Date.parse(k.ende);
    if (Number.isNaN(e)) return 'Bitte gib ein Ende ein.';
    if (e <= s) return 'Das Ende muss nach dem Beginn liegen.';
    if (e > jetzt) return 'Das Ende liegt in der Zukunft.';
  }
  return null;
}

/**
 * Prüft einen bearbeiteten oder neuen Abschnitt (7.6): keine Überschneidung mit anderen
 * Abschnitten; Ticketzeiten bleiben innerhalb der Arbeitszeit. Gibt eine Fehlermeldung oder null.
 */
export function pruefeAbschnitt(
  k: Abschnitt,
  alle: Abschnitt[],
  sitzungen: Sitzung[],
  jetzt: number,
): string | null {
  const grund = grundpruefung(k, jetzt);
  if (grund) return grund;
  const neu = spanne(k, jetzt);
  for (const a of alle) {
    if (a.id === k.id) continue;
    const b = spanne(a, jetzt);
    if (ueberschneiden(neu, b)) {
      const was = a.art === 'arbeit' ? 'der Arbeitszeit' : 'der Pause';
      const wann = a.ende ? `von ${formatUhrzeit(b.start)} bis ${formatUhrzeit(b.ende)}` : `seit ${formatUhrzeit(b.start)}`;
      return `Das überschneidet sich mit ${was} ${wann}.`;
    }
  }
  const alt = alle.find((a) => a.id === k.id);
  for (const s of sitzungen) {
    const sp = spanne(s, jetzt);
    if (k.art === 'pause' && ueberschneiden(neu, sp)) {
      return 'In dieser Zeit lief ein Ticket. Ändere zuerst die Ticketzeit.';
    }
    if (k.art === 'arbeit' && alt && alt.art === 'arbeit' && ueberschneiden(spanne(alt, jetzt), sp) && !enthaelt(neu, sp)) {
      return 'Dann läge eine Ticketzeit außerhalb der Arbeitszeit. Ändere zuerst die Ticketzeit.';
    }
  }
  return null;
}

/** Prüft eine bearbeitete Ticketsitzung: in einer Arbeitszeit, ohne andere Sitzungen zu überschneiden. */
export function pruefeSitzung(k: Sitzung, sitzungen: Sitzung[], abschnitte: Abschnitt[], jetzt: number): string | null {
  const grund = grundpruefung(k, jetzt);
  if (grund) return grund;
  const neu = spanne(k, jetzt);
  for (const s of sitzungen) {
    if (s.id === k.id) continue;
    if (ueberschneiden(neu, spanne(s, jetzt))) return 'Das überschneidet sich mit einer anderen Ticketzeit.';
  }
  const inArbeit = abschnitte.some((a) => a.art === 'arbeit' && enthaelt(spanne(a, jetzt), neu));
  if (!inArbeit) return 'Die Ticketzeit muss in einer Arbeitszeit liegen.';
  return null;
}

/** Was mit den Ticketzeiten geschieht, wenn eine Arbeitszeit kürzer wird. */
export interface Anpassung {
  /** Gekürzte Ticketzeiten, alter und neuer Stand. */
  gekuerzt: { alt: Sitzung; neu: Sitzung }[];
  /** Ticketzeiten, die ganz außerhalb der neuen Arbeitszeit lägen. */
  entfallen: Sitzung[];
}

/**
 * Wird eine Arbeitszeit verkürzt (vergessener Feierabend), gehen die Ticketzeiten darin mit:
 * Sie werden auf die neue Arbeitszeit gekürzt; was ganz herausfiele, entfällt.
 * Laufende Ticketzeiten bleiben unberührt.
 */
export function ticketzeitenAnpassen(alt: Abschnitt, neu: Abschnitt, sitzungen: Sitzung[], jetzt: number): Anpassung {
  const ergebnis: Anpassung = { gekuerzt: [], entfallen: [] };
  if (alt.art !== 'arbeit' || neu.art !== 'arbeit' || neu.ende === null) return ergebnis;
  const a = spanne(alt, jetzt);
  const n = spanne(neu, jetzt);
  if (Number.isNaN(n.start) || Number.isNaN(n.ende) || n.ende <= n.start) return ergebnis;
  for (const s of sitzungen) {
    if (s.ende === null) continue;
    const sp = spanne(s, jetzt);
    if (!ueberschneiden(a, sp) || enthaelt(n, sp)) continue;
    const start = Math.max(sp.start, n.start);
    const ende = Math.min(sp.ende, n.ende);
    if (ende - start < 60_000) ergebnis.entfallen.push(s);
    else ergebnis.gekuerzt.push({ alt: s, neu: { ...s, start: new Date(start).toISOString(), ende: new Date(ende).toISOString() } });
  }
  return ergebnis;
}
