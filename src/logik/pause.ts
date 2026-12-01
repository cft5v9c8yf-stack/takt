import type { Pausenregel } from './typen';
import { MIN, formatStunden } from './zeit';

/** Nach ArbZG § 4 zählt eine Pause nur in Blöcken von mindestens 15 Minuten zur Pflichtpause. */
export const MINDESTBLOCK = 15 * MIN;

/** Nötige Pause für ein Netto (strikt „mehr als“ die Schwelle). */
export function noetigePause(nettoMs: number, regeln: Pausenregel[]): number {
  let noetig = 0;
  for (const r of regeln) if (nettoMs > r.abMin * MIN) noetig = Math.max(noetig, r.pauseMin * MIN);
  return noetig;
}

/** Summe der Pausenblöcke, die zur Pflichtpause zählen (je mindestens 15 Minuten). */
export function anrechenbar(pausenDauern: number[]): number {
  return pausenDauern.filter((d) => d >= MINDESTBLOCK).reduce((s, d) => s + d, 0);
}

/**
 * Wie viel Pause noch genommen werden muss, damit `noetig` erfüllt ist. Eine weitere Pause
 * zählt nur ab 15 Minuten; fehlen 10 Minuten, sind es also 15.
 */
export function fehlendePause(noetig: number, anrechenbarMs: number): number {
  const fehlt = noetig - anrechenbarMs;
  return fehlt > 0 ? Math.max(fehlt, MINDESTBLOCK) : 0;
}

export interface Hinweis {
  art: 'pflichtpause' | 'hoechst';
  text: string;
}

/**
 * Hinweise auf „Jetzt“ während der Arbeit: Pflichtpause ab 15 Minuten vor der Schwelle,
 * Höchstarbeitszeit ab 15 Minuten vor der Grenze.
 */
export function hinweise(
  nettoMs: number,
  pausenDauern: number[],
  regeln: Pausenregel[],
  hoechstMin: number,
): Hinweis[] {
  const liste: Hinweis[] = [];
  const genommen = anrechenbar(pausenDauern);
  // Die höchste Schwelle, die naht oder überschritten ist und deren Pause fehlt.
  const relevant = [...regeln]
    .sort((a, b) => b.abMin - a.abMin)
    .find((r) => nettoMs >= r.abMin * MIN - MINDESTBLOCK && genommen < r.pauseMin * MIN);
  if (relevant) {
    const fehlt = minutenText(fehlendePause(relevant.pauseMin * MIN, genommen));
    const stunden = formatStunden(relevant.abMin);
    const bis = relevant.abMin * MIN - nettoMs;
    liste.push({
      art: 'pflichtpause',
      text:
        nettoMs < relevant.abMin * MIN
          ? `In ${minutenText(bis)} bist du bei ${stunden} Stunden. Bis dahin brauchst du noch ${fehlt} Pause.`
          : `Du arbeitest schon über ${stunden} Stunden. Mach jetzt ${fehlt} Pause.`,
    });
  }
  const hoechst = formatStunden(hoechstMin);
  if (nettoMs >= hoechstMin * MIN) {
    liste.push({ art: 'hoechst', text: `Du bist über der Höchstarbeitszeit von ${hoechst} Stunden.` });
  } else if (nettoMs >= hoechstMin * MIN - MINDESTBLOCK) {
    liste.push({
      art: 'hoechst',
      text: `In ${minutenText(hoechstMin * MIN - nettoMs)} erreichst du die Höchstarbeitszeit von ${hoechst} Stunden.`,
    });
  }
  return liste;
}

/** „30 Minuten“, „1 Minute“ – für Sätze. Aufgerundet, damit „in 0 Minuten“ nie vorkommt. */
export function minutenText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / MIN - 1e-9));
  return min === 1 ? '1 Minute' : `${min} Minuten`;
}
