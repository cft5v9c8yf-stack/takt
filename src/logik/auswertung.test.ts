import { describe, expect, it } from 'vitest';
import { jahr, spanne, verteilung } from './auswertung';
import { rohdaten } from './konto';
import { ab, einst, sitz, um } from './testhilfe';
import type { Kategorie, Ticket } from './typen';
import { MIN, STD } from './zeit';

const D = '2026-12-02';
const kategorien: Kategorie[] = [
  { id: 'b', name: 'Besprechung', reihenfolge: 0, archiviert: false, bereich: 'intern' },
  { id: 's', name: 'Schulung', reihenfolge: 1, archiviert: false, bereich: 'intern' },
];
const t = (id: string, art?: 'intern', kategorieId?: string): Ticket => ({
  id,
  nummer: id,
  ...(art ? { art } : {}),
  ...(kategorieId ? { kategorieId } : {}),
  status: 'abgeschlossen',
  ergebnis: null,
  erstelltAm: '',
});

describe('Verteilung', () => {
  it('teilt die Arbeitszeit in Tickets, interne Leistung und Sonstiges', () => {
    const tickets = new Map([
      ['a', t('a')],
      ['c', t('c')],
      ['i1', t('i1', 'intern', 'b')],
      ['i2', t('i2', 'intern', 's')],
      ['i3', t('i3', 'intern', 'b')],
    ]);
    const sitzungen = [
      sitz('a', D, '08:00', '08:30'),
      sitz('a', D, '10:00', '10:20'),
      sitz('c', D, '11:00', '11:10'),
      sitz('i1', D, '09:00', '09:45'),
      sitz('i2', D, '13:00', '14:00'),
      sitz('i3', D, '15:00', '15:15'),
    ];
    const v = verteilung(sitzungen, tickets, kategorien, 8 * STD, um(D, '18:00'));
    expect(v.ticketMs).toBe(60 * MIN);
    expect(v.internMs).toBe(120 * MIN);
    expect(v.sonstigesMs).toBe(5 * STD);
    expect(v.internJeArt).toEqual([
      { name: 'Besprechung', ms: 60 * MIN },
      { name: 'Schulung', ms: 60 * MIN },
    ]);
    expect(v.tickets).toBe(2);
    expect(v.ticketMedianMs).toBe(30 * MIN); // a: 50 min, c: 10 min → Median 30
  });
});

describe('Zeiträume', () => {
  it('kennt Tag, Woche, Monat und Jahr', () => {
    expect(spanne('tag', D)).toEqual({ von: D, bis: D });
    expect(spanne('woche', D)).toEqual({ von: '2026-11-30', bis: '2026-12-06' });
    expect(spanne('monat', D)).toEqual({ von: '2026-12-01', bis: '2026-12-31' });
    expect(spanne('jahr', D)).toEqual({ von: '2026-01-01', bis: '2026-12-31' });
  });

  it('summiert ein Jahr in zwölf Monaten', () => {
    const roh = rohdaten([{ datum: D, typ: 'arbeit', ort: 'buero' }], [ab('arbeit', D, '08:00', '16:30')]);
    const j = jahr(2026, roh, { einst: einst({ kontoStart: '2026-12-01' }), jetzt: um('2026-12-03', '08:00'), heute: '2026-12-03' });
    expect(j.monate).toHaveLength(12);
    expect(j.monate[11]!.summe.nettoMs).toBe(8.5 * STD);
    expect(j.summe.nettoMs).toBe(8.5 * STD);
    // 1.12. ohne Eintrag (−8:00), 2.12. +0:30, 3.12. heute zählt noch nicht.
    expect(j.summe.saldoMs).toBe(-8 * STD + 30 * MIN);
  });
});
