/**
 * Offene Zeit verteilen (Andreas, 03.12.2026): Arbeitszeit, die keinem Ticket und keiner internen
 * Leistung gehört, am Ende des Tages zuordnen. Die Zeit kommt als eigene Ticketzeiten in die
 * Lücken der Arbeitszeit; eine eigene Tabelle braucht es dafür nicht.
 */
import { dauer } from './tag';
import { aufrunden } from './tickets';
import type { Abschnitt, Sitzung } from './typen';
import { MIN } from './zeit';

export interface Luecke {
  von: number;
  bis: number;
}

const aufMinute = (ms: number) => Math.floor(ms / MIN) * MIN;

/** Die Lücken eines Tages: Arbeitszeit bis jetzt, in der keine Ticketzeit liegt. Früheste zuerst. */
export function luecken(abschnitte: Abschnitt[], sitzungen: Sitzung[], jetzt: number): Luecke[] {
  const bisJetzt = aufMinute(jetzt);
  const belegt = sitzungen
    .map((s) => ({ von: Date.parse(s.start), bis: Date.parse(s.start) + dauer(s, jetzt) }))
    .sort((a, b) => a.von - b.von);
  const ergebnis: Luecke[] = [];
  for (const a of abschnitte.filter((x) => x.art === 'arbeit').sort((x, y) => x.start.localeCompare(y.start))) {
    let von = Date.parse(a.start);
    const bis = Math.min(von + dauer(a, jetzt), bisJetzt);
    for (const b of belegt) {
      if (b.bis <= von || b.von >= bis) continue;
      if (b.von > von) ergebnis.push({ von, bis: b.von });
      von = Math.max(von, b.bis);
    }
    if (bis > von) ergebnis.push({ von, bis });
  }
  return ergebnis.filter((l) => l.bis - l.von >= MIN);
}

/** Wie viel Zeit in den Lücken frei ist, in ganzen Minuten. */
export function freieMinuten(l: Luecke[]): number {
  return l.reduce((s, x) => s + Math.floor((x.bis - x.von) / MIN), 0);
}

/** Genaue Zeit je Leistung an diesem Tag, auf ganze Minuten (die Sitzungen gehören zu einem Tag). */
export function genauJeTicket(sitzungen: Sitzung[], jetzt: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sitzungen) m.set(s.ticketId, (m.get(s.ticketId) ?? 0) + dauer(s, jetzt));
  for (const [id, ms] of m) m.set(id, aufMinute(ms));
  return m;
}

export interface Verteilung {
  /** Gebucht je Leistung nach dem Verteilen (aufgerundet). */
  wird: Map<string, number>;
  /** Was danach noch offen ist. */
  offenMs: number;
}

/**
 * Was die Verteilung bewirkt: Jede Leistung bekommt ihre Minuten dazu und wird neu aufgerundet.
 * Offen ist, was von der Arbeitszeit nach allem Gebuchten übrig bleibt.
 */
export function wirkung(nettoMs: number, genau: Map<string, number>, dazu: Map<string, number>): Verteilung {
  const wird = new Map<string, number>();
  for (const id of new Set([...genau.keys(), ...dazu.keys()])) {
    wird.set(id, aufrunden((genau.get(id) ?? 0) + (dazu.get(id) ?? 0) * MIN));
  }
  const gebucht = [...wird.values()].reduce((a, b) => a + b, 0);
  return { wird, offenMs: Math.max(0, aufMinute(nettoMs) - gebucht) };
}

/** Offene Zeit eines Tages ohne Verteilung. */
export function offeneZeit(nettoMs: number, sitzungen: Sitzung[], jetzt: number): number {
  return wirkung(nettoMs, genauJeTicket(sitzungen, jetzt), new Map()).offenMs;
}

/**
 * Legt die Minuten je Leistung der Reihe nach in die Lücken, früheste zuerst. Reicht eine Lücke
 * nicht, geht es in der nächsten weiter (dann gibt es zwei Ticketzeiten). Null, wenn der Platz
 * nicht reicht.
 */
export function fuelleLuecken(l: Luecke[], anteile: { ticketId: string; minuten: number }[]): { ticketId: string; von: number; bis: number }[] | null {
  const frei = l.map((x) => ({ ...x }));
  const ergebnis: { ticketId: string; von: number; bis: number }[] = [];
  for (const a of anteile) {
    let rest = a.minuten * MIN;
    for (const f of frei) {
      if (rest <= 0) break;
      const platz = aufMinute(f.bis - f.von);
      if (platz <= 0) continue;
      const nimm = Math.min(platz, rest);
      ergebnis.push({ ticketId: a.ticketId, von: f.von, bis: f.von + nimm });
      f.von += nimm;
      rest -= nimm;
    }
    if (rest > 0) return null;
  }
  return ergebnis;
}
