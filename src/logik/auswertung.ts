import { summe, uebersichten, type Rohdaten, type Summe } from './konto';
import type { Kontext, TagesUebersicht } from './tag';
import { median } from './tickets';
import type { Kategorie, Sitzung, Ticket } from './typen';
import { dauer } from './tag';
import { monatName, montagDerWoche, plusTage, tageImMonat } from './zeit';

export type Zeitraum = 'tag' | 'woche' | 'monat' | 'jahr';

export interface Verteilung {
  nettoMs: number;
  ticketMs: number;
  internMs: number;
  /** Arbeitszeit ohne Ticket und ohne interne Leistung. */
  sonstigesMs: number;
  /** Interne Leistung je Art, größte zuerst. */
  internJeArt: { name: string; ms: number }[];
  /** Tickets, an denen im Zeitraum gearbeitet wurde. */
  tickets: number;
  /** Typische Zeit je Ticket im Zeitraum (Median). */
  ticketMedianMs: number | null;
}

/**
 * Wofür die Arbeitszeit eines Zeitraums verwendet wurde: Tickets, interne Leistung,
 * Sonstiges. Ticketzeiten zählen zum Tag ihres Beginns, wie die Arbeitszeit.
 */
export function verteilung(
  sitzungen: Sitzung[],
  tickets: Map<string, Ticket>,
  kategorien: Kategorie[],
  nettoMs: number,
  jetzt: number,
): Verteilung {
  let ticketMs = 0;
  let internMs = 0;
  const jeArt = new Map<string, number>();
  const jeTicket = new Map<string, number>();
  for (const s of sitzungen) {
    const t = tickets.get(s.ticketId);
    if (!t) continue;
    const d = dauer(s, jetzt);
    if (t.art === 'intern') {
      internMs += d;
      const name = kategorien.find((k) => k.id === t.kategorieId)?.name ?? 'Ohne Art';
      jeArt.set(name, (jeArt.get(name) ?? 0) + d);
    } else {
      ticketMs += d;
      jeTicket.set(t.id, (jeTicket.get(t.id) ?? 0) + d);
    }
  }
  return {
    nettoMs,
    ticketMs,
    internMs,
    sonstigesMs: Math.max(0, nettoMs - ticketMs - internMs),
    internJeArt: [...jeArt].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms || a.name.localeCompare(b.name)),
    tickets: jeTicket.size,
    ticketMedianMs: median([...jeTicket.values()]),
  };
}

export interface MonatsWert {
  monat: string;
  name: string;
  summe: Summe;
}

/** Die zwölf Monate eines Jahres mit ihren Summen. */
export function jahr(jahrZahl: number, roh: Rohdaten, kontext: Kontext): { monate: MonatsWert[]; summe: Summe } {
  const monate: MonatsWert[] = [];
  const alle: TagesUebersicht[] = [];
  for (let m = 1; m <= 12; m++) {
    const monat = `${jahrZahl}-${String(m).padStart(2, '0')}`;
    const tage = uebersichten(tageImMonat(monat), roh, kontext);
    alle.push(...tage);
    monate.push({ monat, name: monatName(m), summe: summe(tage) });
  }
  return { monate, summe: summe(alle) };
}

/** Erster und letzter Tag des Zeitraums, in dem `bezug` liegt. */
export function spanne(art: Zeitraum, bezug: string): { von: string; bis: string } {
  switch (art) {
    case 'tag':
      return { von: bezug, bis: bezug };
    case 'woche': {
      const montag = montagDerWoche(bezug);
      return { von: montag, bis: plusTage(montag, 6) };
    }
    case 'monat': {
      const tage = tageImMonat(bezug.slice(0, 7));
      return { von: tage[0]!, bis: tage[tage.length - 1]! };
    }
    case 'jahr':
      return { von: `${bezug.slice(0, 4)}-01-01`, bis: `${bezug.slice(0, 4)}-12-31` };
  }
}
