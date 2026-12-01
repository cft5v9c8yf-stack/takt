import { describe, expect, it } from 'vitest';
import { erstloesungsQuote, median, nummerAusText, sitzungenNachTicket, ticketAnteil, ticketZeit, wiederaufnahmen } from './tickets';
import { sitz, um } from './testhilfe';
import type { Ticket } from './typen';
import { MIN } from './zeit';

const D = '2026-12-01';
const t = (id: string, ergebnis: Ticket['ergebnis'], status: Ticket['status'] = 'abgeschlossen'): Ticket => ({
  id,
  nummer: id,
  status,
  ergebnis,
  erstelltAm: '',
});

describe('Ticket-Kennzahlen', () => {
  it('bildet den Median bei ungerader und gerader Anzahl', () => {
    expect(median([7, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 10])).toBe(3.5);
    expect(median([])).toBeNull();
  });

  it('summiert die Sitzungen eines Tickets', () => {
    expect(ticketZeit([sitz('a', D, '08:00', '08:20'), sitz('a', D, '10:00', null)], um(D, '10:05'))).toBe(25 * MIN);
  });

  it('rechnet die Erstlösungsquote', () => {
    const sitzungen = [
      sitz('a', D, '08:00', '08:10'),
      sitz('b', D, '08:10', '08:20'),
      sitz('b', D, '09:00', '09:10'),
      sitz('c', D, '08:20', '08:30'),
      sitz('d', D, '08:30', '08:40'),
      sitz('e', D, '08:40', '08:50'),
    ];
    const tickets = [t('a', 'geloest'), t('b', 'geloest'), t('c', 'weitergeleitet'), t('d', 'geloest'), t('e', null, 'ruht')];
    const nach = sitzungenNachTicket(sitzungen);
    // Abgeschlossen: a, b, c, d. Erstgelöst: a und d (b hatte zwei Sitzungen).
    expect(erstloesungsQuote(tickets, nach)).toBe(0.5);
    expect(wiederaufnahmen(tickets, nach)).toBe(1);
  });

  it('rechnet den Ticket-Anteil', () => {
    expect(ticketAnteil(6 * 60 * MIN, 8 * 60 * MIN)).toBe(0.75);
    expect(ticketAnteil(0, 0)).toBeNull();
  });

  it('findet eine Ticketnummer in der Zwischenablage', () => {
    const muster = '^\\d{4,8}$';
    expect(nummerAusText(' 48227\n', muster)).toBe('48227');
    expect(nummerAusText('Ticket #48227 Kunde', muster)).toBe('48227');
    expect(nummerAusText('123', muster)).toBeNull();
    expect(nummerAusText('Hallo', muster)).toBeNull();
  });
});
