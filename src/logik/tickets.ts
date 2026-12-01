import type { Sitzung, Ticket } from './typen';
import { dauer } from './tag';

/** Ticketzeit = Summe aller Sitzungen (7.4). */
export function ticketZeit(sitzungen: Sitzung[], jetzt: number): number {
  return sitzungen.reduce((s, x) => s + dauer(x, jetzt), 0);
}

export function median(werte: number[]): number | null {
  if (werte.length === 0) return null;
  const s = [...werte].sort((a, b) => a - b);
  const mitte = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mitte]! : (s[mitte - 1]! + s[mitte]!) / 2;
}

export function durchschnitt(werte: number[]): number | null {
  return werte.length === 0 ? null : werte.reduce((a, b) => a + b, 0) / werte.length;
}

export function sitzungenNachTicket(sitzungen: Sitzung[]): Map<string, Sitzung[]> {
  const karte = new Map<string, Sitzung[]>();
  for (const s of sitzungen) {
    const liste = karte.get(s.ticketId);
    if (liste) liste.push(s);
    else karte.set(s.ticketId, [s]);
  }
  return karte;
}

/** Erstlösung: Anteil der abgeschlossenen Tickets, die mit „gelöst“ nach genau einer Sitzung endeten. */
export function erstloesungsQuote(tickets: Ticket[], nachTicket: Map<string, Sitzung[]>): number | null {
  const fertig = tickets.filter((t) => t.status === 'abgeschlossen');
  if (fertig.length === 0) return null;
  const erst = fertig.filter((t) => t.ergebnis === 'geloest' && (nachTicket.get(t.id)?.length ?? 0) === 1);
  return erst.length / fertig.length;
}

/** Ticket-Anteil an der Arbeitszeit (0…1). */
export function ticketAnteil(sitzungenMs: number, nettoMs: number): number | null {
  return nettoMs > 0 ? sitzungenMs / nettoMs : null;
}

/** Wiederaufnahmen: Tickets mit mehr als einer Sitzung. */
export function wiederaufnahmen(tickets: Ticket[], nachTicket: Map<string, Sitzung[]>): number {
  return tickets.filter((t) => (nachTicket.get(t.id)?.length ?? 0) > 1).length;
}

/** Ø und Median der Zeit abgeschlossener Tickets einer Kategorie. */
export function kategorieWerte(
  tickets: Ticket[],
  nachTicket: Map<string, Sitzung[]>,
  kategorieId: string | undefined,
  jetzt: number,
): { anzahl: number; median: number | null; schnitt: number | null } {
  const zeiten = tickets
    .filter((t) => t.status === 'abgeschlossen' && t.kategorieId === kategorieId)
    .map((t) => ticketZeit(nachTicket.get(t.id) ?? [], jetzt));
  return { anzahl: zeiten.length, median: median(zeiten), schnitt: durchschnitt(zeiten) };
}

/** Passt eine Eingabe auf das Muster der Ticketnummern? Ein fehlerhaftes Muster lässt alles zu. */
export function passtMuster(text: string, muster: string): boolean {
  try {
    return new RegExp(muster).test(text);
  } catch {
    return text.trim().length > 0;
  }
}

/** Sucht in einem Text (z. B. der Zwischenablage) eine Ticketnummer. */
export function nummerAusText(text: string, muster: string): string | null {
  const roh = text.trim();
  if (roh && passtMuster(roh, muster)) return roh;
  // Sonst ein Wort im Text, das passt (z. B. „Ticket #48227“).
  for (const wort of roh.split(/[^\p{L}\p{N}-]+/u)) if (wort && passtMuster(wort, muster)) return wort;
  return null;
}
