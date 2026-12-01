import type { Abschnitt, Pausenregel } from './typen';
import { anrechenbar, fehlendePause, MINDESTBLOCK, noetigePause } from './pause';
import { dauer } from './tag';

export type Prognose =
  | { art: 'kein-soll' }
  | { art: 'erreicht'; seit: number; plusMs: number }
  | { art: 'offen'; um: number; fehlendePauseMs: number; restMs: number };

/**
 * Wann das Soll erreicht ist (7.3).
 * Außerhalb der Pause: jetzt + Restarbeitszeit + fehlende Pflichtpause.
 * In der Pause: jetzt + Restarbeitszeit + was von der laufenden Pause noch fehlt.
 * Die Pflichtpause bemisst sich am Tagessoll; Pausenblöcke zählen erst ab 15 Minuten.
 */
export function sollPrognose(abschnitte: Abschnitt[], sollMs: number, regeln: Pausenregel[], jetzt: number): Prognose {
  if (sollMs <= 0) return { art: 'kein-soll' };
  const arbeit = abschnitte.filter((a) => a.art === 'arbeit').sort((a, b) => a.start.localeCompare(b.start));
  const nettoMs = arbeit.reduce((s, a) => s + dauer(a, jetzt), 0);
  if (nettoMs >= sollMs) {
    return { art: 'erreicht', seit: erreichtUm(arbeit, sollMs, jetzt), plusMs: nettoMs - sollMs };
  }
  const restMs = sollMs - nettoMs;
  const noetig = noetigePause(sollMs, regeln);
  const pausen = abschnitte.filter((a) => a.art === 'pause');
  const laufende = pausen.find((p) => p.ende === null);
  const abgeschlossen = anrechenbar(pausen.filter((p) => p.ende !== null).map((p) => dauer(p, jetzt)));

  if (laufende) {
    const laeuftSchon = dauer(laufende, jetzt);
    const fehlt = noetig - abgeschlossen;
    // Die laufende Pause muss so lange dauern, dass sie zählt (mindestens 15 Minuten) und reicht.
    const zusatz = fehlt > 0 ? Math.max(0, Math.max(fehlt, MINDESTBLOCK) - laeuftSchon) : 0;
    return { art: 'offen', um: jetzt + zusatz + restMs, fehlendePauseMs: zusatz, restMs };
  }
  const fehlendePauseMs = fehlendePause(noetig, abgeschlossen);
  return { art: 'offen', um: jetzt + restMs + fehlendePauseMs, fehlendePauseMs, restMs };
}

/** Zeitpunkt, an dem die Arbeitsabschnitte zusammen das Ziel erreichten. */
export function erreichtUm(arbeit: Abschnitt[], zielMs: number, jetzt: number): number {
  let summe = 0;
  for (const a of arbeit) {
    const d = dauer(a, jetzt);
    if (summe + d >= zielMs) return Date.parse(a.start) + (zielMs - summe);
    summe += d;
  }
  return jetzt;
}
