import { liveQuery } from 'dexie';
import { useEffect, useState, type DependencyList } from 'react';
import { db } from './db';
import type { Abschnitt, Einstellungen, Kategorie, Sitzung, Tag, Ticket } from '../logik/typen';
import { gebuchtJeTicket, median, ticketZeit } from '../logik/tickets';
import { plusTage, zeitpunkt } from '../logik/zeit';

/**
 * Beobachtet eine Abfrage. Ändert sich die Datenbank (auch in einem anderen Tab),
 * wird neu gelesen und neu gezeichnet.
 */
export function useLive<T>(abfrage: () => Promise<T>, deps: DependencyList): T | undefined {
  const [wert, setWert] = useState<T | undefined>(undefined);
  useEffect(() => {
    const abo = liveQuery(abfrage).subscribe({
      next: setWert,
      error: (e) => console.error(e),
    });
    return () => abo.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return wert;
}

/**
 * Die Uhr: jede Sekunde neu. Laufende Anzeigen werden daraus und aus den Zeitstempeln
 * berechnet, nie hochgezählt – so stimmen sie auch nach dem Schlafen des Handys.
 */
export function useUhr(): number {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setJetzt(Date.now());
    const t = window.setInterval(tick, 1000);
    const sichtbar = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', sichtbar);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', sichtbar);
    };
  }, []);
  return jetzt;
}

export interface Grunddaten {
  einst: Einstellungen;
  kategorien: Kategorie[];
  tage: Tag[];
  abschnitte: Abschnitt[];
}

/** Einstellungen, Kategorien, Tage und alle Abschnitte (wenige tausend im Jahr). */
export function useGrunddaten(): Grunddaten | undefined {
  return useLive(async () => {
    const [einst, kategorien, tage, abschnitte] = await Promise.all([
      db.einstellungen.get('standard'),
      db.kategorien.orderBy('reihenfolge').toArray(),
      db.tage.toArray(),
      db.abschnitte.orderBy('start').toArray(),
    ]);
    return einst ? { einst, kategorien, tage, abschnitte } : undefined;
  }, []);
}

export interface TicketLage {
  offeneSitzung?: Sitzung;
  laufendesTicket?: Ticket;
  pausiertesTicket?: Ticket;
  /** Alle Sitzungen der Tickets, die laufen, pausiert sind oder ruhen. */
  sitzungenJeTicket: Map<string, Sitzung[]>;
  ruhende: Ticket[];
  /** Zuletzt genutzte Kategorie (Ticket) bzw. Art (interne Leistung), für die Vorauswahl. */
  letzteKategorieId?: string;
  letzteLeistungsartId?: string;
}

/** Was „Jetzt“ über Tickets wissen muss. */
export function useTicketLage(): TicketLage | undefined {
  return useLive(async () => {
    const letzteSitzung = await db.sitzungen.orderBy('start').last();
    const offeneSitzung = letzteSitzung?.ende === null ? letzteSitzung : undefined;
    // Nur Tickets, an denen in den letzten 14 Tagen gearbeitet wurde; ältere setzt du über die Nummer fort.
    // So bleibt das Lesen auch nach Jahren schnell.
    const grenze = new Date(Date.now() - 14 * 24 * 3_600_000).toISOString();
    const juengste = await db.sitzungen.where('start').aboveOrEqual(grenze).toArray();
    const offene = await db.tickets.where('status').equals('offen').toArray();
    const ids = [...new Set([...juengste.map((s) => s.ticketId), ...offene.map((t) => t.id)])];
    const tickets = (await db.tickets.bulkGet(ids)).filter((t): t is Ticket => !!t && t.status !== 'abgeschlossen');
    const laufendesTicket = offeneSitzung ? tickets.find((t) => t.id === offeneSitzung.ticketId) : undefined;
    const pausiertesTicket = tickets.find((t) => t.status === 'offen' && t.vorPauseAktiv);
    // Für die Gesamtzeit alle Sitzungen dieser Tickets, auch ältere.
    const sitzungen = await db.sitzungen.where('ticketId').anyOf(tickets.map((t) => t.id)).toArray();
    const sitzungenJeTicket = new Map<string, Sitzung[]>();
    for (const s of sitzungen) sitzungenJeTicket.set(s.ticketId, [...(sitzungenJeTicket.get(s.ticketId) ?? []), s]);
    const letzteAktivitaet = (t: Ticket) =>
      (sitzungenJeTicket.get(t.id) ?? []).reduce((m, s) => (s.start > m ? s.start : m), t.erstelltAm);
    const ruhende = tickets
      .filter((t) => t !== laufendesTicket && t !== pausiertesTicket)
      .filter((t) => letzteAktivitaet(t) >= grenze)
      .sort((a, b) => letzteAktivitaet(b).localeCompare(letzteAktivitaet(a)));
    // Vorauswahl: die zuletzt genutzte Kategorie eines Tickets und Art einer internen Leistung.
    let letzteKategorieId: string | undefined;
    let letzteLeistungsartId: string | undefined;
    const neueste = await db.sitzungen.orderBy('start').reverse().limit(60).toArray();
    const ihreTickets = await db.tickets.bulkGet([...new Set(neueste.map((s) => s.ticketId))]);
    for (const s of neueste) {
      const t = ihreTickets.find((x) => x?.id === s.ticketId);
      if (!t) continue;
      if (t.art === 'intern') letzteLeistungsartId ??= t.kategorieId;
      else letzteKategorieId ??= t.kategorieId;
      if (letzteKategorieId && letzteLeistungsartId) break;
    }
    return { offeneSitzung, laufendesTicket, pausiertesTicket, sitzungenJeTicket, ruhende, letzteKategorieId, letzteLeistungsartId };
  }, []);
}

/** Gesamtzeit eines Tickets aus der Ticketlage. */
export function zeitVon(lage: TicketLage, ticketId: string, jetzt: number): number {
  return ticketZeit(lage.sitzungenJeTicket.get(ticketId) ?? [], jetzt);
}

/**
 * „Typisch“ für die Kategorie eines Tickets: Median der gebuchten Zeit der letzten 50
 * abgeschlossenen Tickets dieser Kategorie; erst ab fünf Tickets.
 */
export function useTypisch(ticket: Ticket | undefined): { medianMs: number; anzahl: number } | null | undefined {
  const kategorieId = ticket && ticket.art !== 'intern' ? ticket.kategorieId : undefined;
  return useLive(async () => {
    if (!kategorieId) return null;
    const fertig = (await db.tickets.where('status').equals('abgeschlossen').toArray())
      .filter((t) => t.kategorieId === kategorieId && t.art !== 'intern')
      .sort((a, b) => b.erstelltAm.localeCompare(a.erstelltAm))
      .slice(0, 50);
    if (fertig.length < 5) return null;
    const sitzungen = await db.sitzungen.where('ticketId').anyOf(fertig.map((t) => t.id)).toArray();
    // Typisch ist die gebuchte Zeit, je Tag auf 5 Minuten aufgerundet.
    const m = median([...gebuchtJeTicket(sitzungen, Date.now()).values()]);
    return m === null ? null : { medianMs: m, anzahl: fertig.length };
  }, [kategorieId]);
}

/** Die Ticketzeiten, die an einem Tag begonnen haben, mit ihren Tickets. */
export function useTagesLeistungen(datum: string): { sitzungen: Sitzung[]; tickets: Map<string, Ticket> } | undefined {
  return useLive(async () => {
    const von = new Date(zeitpunkt(datum)).toISOString();
    const bis = new Date(zeitpunkt(plusTage(datum, 1))).toISOString();
    const sitzungen = await db.sitzungen.where('start').between(von, bis, true, false).toArray();
    const tickets = await db.tickets.bulkGet([...new Set(sitzungen.map((s) => s.ticketId))]);
    return { sitzungen, tickets: new Map(tickets.filter((t): t is Ticket => !!t).map((t) => [t.id, t])) };
  }, [datum]);
}
