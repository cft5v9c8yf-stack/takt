import { summe, uebersichten, type Rohdaten, type Summe } from './konto';
import type { Kontext, TagesUebersicht } from './tag';
import { gebuchtJeTicket, median } from './tickets';
import type { Kategorie, Sitzung, Ticket } from './typen';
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
  /** So viel mehr ist durch die Rundung gebucht als gearbeitet (sonst 0). */
  ueberbuchtMs: number;
}

/**
 * Wofür die Arbeitszeit eines Zeitraums verwendet wurde: Tickets, interne Leistung,
 * Sonstiges. Ticketzeiten zählen zum Tag ihres Beginns, wie die Arbeitszeit, und sind je Tag
 * auf volle 5 Minuten aufgerundet.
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
  const jeTicket: number[] = [];
  for (const [id, ms] of gebuchtJeTicket(sitzungen, jetzt)) {
    const t = tickets.get(id);
    if (!t) continue;
    if (t.art === 'intern') {
      internMs += ms;
      const name = kategorien.find((k) => k.id === t.kategorieId)?.name ?? 'Ohne Art';
      jeArt.set(name, (jeArt.get(name) ?? 0) + ms);
    } else {
      ticketMs += ms;
      jeTicket.push(ms);
    }
  }
  return {
    nettoMs,
    ticketMs,
    internMs,
    sonstigesMs: Math.max(0, nettoMs - ticketMs - internMs),
    internJeArt: [...jeArt].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms || a.name.localeCompare(b.name)),
    tickets: jeTicket.length,
    ticketMedianMs: median(jeTicket),
    ueberbuchtMs: Math.max(0, ticketMs + internMs - nettoMs),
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

export interface TicketStatistik {
  /** Abgeschlossene Tickets im Zeitraum. */
  abgeschlossen: number;
  /** Anteil „gelöst“ mit genau einer Sitzung (0…1), null ohne abgeschlossene Tickets. */
  erstloesung: number | null;
  jeKategorie: { name: string; anzahl: number; schnittMs: number }[];
  laengste: { nummer: string; kategorie: string | null; sitzungen: number; ms: number }[];
}

/** Kennzahlen zu den Tickets eines Zeitraums (ohne interne Leistung), aus den Sitzungen darin. */
export function ticketStatistik(
  sitzungen: Sitzung[],
  tickets: Map<string, Ticket>,
  kategorien: Kategorie[],
  jetzt: number,
): TicketStatistik {
  const jeTicket = new Map<string, { ms: number; anzahl: number }>();
  const gebucht = gebuchtJeTicket(sitzungen, jetzt);
  for (const s of sitzungen) {
    const t = tickets.get(s.ticketId);
    if (!t || t.art === 'intern') continue;
    const x = jeTicket.get(t.id) ?? { ms: gebucht.get(t.id) ?? 0, anzahl: 0 };
    x.anzahl += 1;
    jeTicket.set(t.id, x);
  }
  const name = (t: Ticket) => kategorien.find((k) => k.id === t.kategorieId)?.name ?? null;
  const fertig = [...jeTicket.keys()].map((id) => tickets.get(id)!).filter((t) => t.status === 'abgeschlossen');
  const erst = fertig.filter((t) => t.ergebnis === 'geloest' && jeTicket.get(t.id)!.anzahl === 1).length;
  const gruppen = new Map<string, number[]>();
  for (const [id, x] of jeTicket) {
    const k = name(tickets.get(id)!) ?? 'Ohne Kategorie';
    gruppen.set(k, [...(gruppen.get(k) ?? []), x.ms]);
  }
  return {
    abgeschlossen: fertig.length,
    erstloesung: fertig.length ? erst / fertig.length : null,
    jeKategorie: [...gruppen]
      .map(([n, werte]) => ({ name: n, anzahl: werte.length, schnittMs: werte.reduce((a, b) => a + b, 0) / werte.length }))
      .sort((a, b) => b.schnittMs - a.schnittMs || a.name.localeCompare(b.name)),
    laengste: [...jeTicket]
      .map(([id, x]) => {
        const t = tickets.get(id)!;
        return { nummer: t.nummer, kategorie: name(t), sitzungen: x.anzahl, ms: x.ms };
      })
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 3),
  };
}
