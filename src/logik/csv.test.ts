import { describe, expect, it } from 'vitest';
import { nachweisCsv, stundenDezimal } from './csv';
import { rohdaten } from './konto';
import { nachweis } from './nachweis';
import { ab, einst, um } from './testhilfe';
import { MIN, STD } from './zeit';

describe('CSV für Excel', () => {
  it('schreibt Dezimalstunden mit Komma', () => {
    expect(stundenDezimal(7 * STD + 45 * MIN)).toBe('7,75');
    expect(stundenDezimal(8 * STD + 12 * MIN)).toBe('8,20');
  });

  it('schreibt den Monat mit Semikolon, BOM und Summe', () => {
    const roh = rohdaten(
      [{ datum: '2026-11-02', typ: 'arbeit', ort: 'buero' }],
      [ab('arbeit', '2026-11-02', '07:30', '12:00'), ab('pause', '2026-11-02', '12:00', '12:30'), ab('arbeit', '2026-11-02', '12:30', '16:12')],
    );
    const n = nachweis('2026-11', roh, { einst: einst({ kontoStart: '2026-11-02' }), jetzt: um('2026-11-03', '07:00'), heute: '2026-11-03' }, 0);
    const csv = nachweisCsv(n, 'Andreas', 'November 2026');
    expect(csv.startsWith('﻿Arbeitszeitnachweis November 2026;Andreas')).toBe(true);
    const zeilen = csv.split('\r\n');
    expect(zeilen).toContain('02.11.2026;Mo;Büro;7:30;16:12;0:30;8:12;8:00;+0:12;8,20');
    expect(zeilen.find((z) => z.startsWith('Summe'))).toBe('Summe;;;;;0:30;8:12;8:00;+0:12;8,20');
  });
});
