import { describe, expect, it } from 'vitest';
import { baueAblauf, planeNachtrag, tageFuerTyp, zeitleistenBereich } from './verlauf';
import { ab, einst, id, iso, sitz, um } from './testhilfe';
import type { Ticket } from './typen';

const D = '2026-12-01';

describe('Ablauf', () => {
  it('listet Arbeit, Pause und Tickets nach Uhrzeit', () => {
    const t: Ticket = { id: 't', nummer: '48190', kategorieId: 'k', status: 'abgeschlossen', ergebnis: 'wartet', erstelltAm: '' };
    const liste = baueAblauf(
      [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', '12:30')],
      [sitz('t', D, '07:30', '08:35')],
      new Map([['t', t]]),
      [{ id: 'k', name: 'Fehler', reihenfolge: 0, archiviert: false }],
      um(D, '18:00'),
    );
    expect(liste.map((e) => [e.titel, e.dauerMs / 60000])).toEqual([
      ['Arbeit', 270],
      ['Ticket 48190 · Fehler · wartet auf Kunde', 65],
      ['Pause', 30],
    ]);
  });
});

describe('Tag nachtragen', () => {
  it('teilt den Tag an den Pausen in Abschnitte', () => {
    const r = planeNachtrag(D, '07:30', '16:00', [{ von: '12:00', bis: '12:30' }], id);
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(r.abschnitte.map((a) => [a.art, a.start, a.ende])).toEqual([
        ['arbeit', iso(D, '07:30'), iso(D, '12:00')],
        ['pause', iso(D, '12:00'), iso(D, '12:30')],
        ['arbeit', iso(D, '12:30'), iso(D, '16:00')],
      ]);
  });

  it('prüft Beginn, Ende und Pausen', () => {
    expect(planeNachtrag(D, '16:00', '07:30', [], id)).toEqual({ ok: false, fehler: 'Das Ende muss nach dem Beginn liegen.' });
    expect(planeNachtrag(D, '07:30', '16:00', [{ von: '06:00', bis: '06:30' }], id)).toEqual({
      ok: false,
      fehler: 'Pausen müssen zwischen Beginn und Ende liegen.',
    });
    expect(
      planeNachtrag(D, '07:30', '16:00', [
        { von: '12:00', bis: '12:30' },
        { von: '12:15', bis: '12:45' },
      ], id),
    ).toEqual({ ok: false, fehler: 'Die Pausen überschneiden sich.' });
  });
});

describe('Tagestyp für einen Zeitraum', () => {
  it('setzt Urlaub nur an Arbeitstagen ohne Feiertag', () => {
    // 21.–28.12.2026: Mo–Fr 21.–25. (25. Feiertag), Sa/So, Mo 28.
    expect(tageFuerTyp('2026-12-21', '2026-12-28', 'urlaub', einst())).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-28',
    ]);
    expect(tageFuerTyp('2026-12-26', '2026-12-26', 'krank', einst())).toEqual(['2026-12-26']);
  });
});

describe('Zeitleiste', () => {
  it('reicht von 7:30 bis 16:30 und weiter, wenn nötig', () => {
    expect(zeitleistenBereich(D, [um(D, '08:00'), um(D, '16:00')])).toEqual({ von: um(D, '07:30'), bis: um(D, '16:30') });
    expect(zeitleistenBereich(D, [um(D, '06:50'), um(D, '17:10')])).toEqual({ von: um(D, '06:30'), bis: um(D, '17:30') });
  });
});
