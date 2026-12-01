import { describe, expect, it } from 'vitest';
import { rohdaten } from './konto';
import { nachweis } from './nachweis';
import { ab, einst, um } from './testhilfe';
import { MIN, STD } from './zeit';

describe('Stundennachweis', () => {
  const abschnitte = [
    ab('arbeit', '2026-11-02', '07:30', '12:00'),
    ab('pause', '2026-11-02', '12:00', '12:30'),
    ab('arbeit', '2026-11-02', '12:30', '16:12'),
    // Zwei Blöcke mit Lücke ohne gestempelte Pause
    ab('arbeit', '2026-11-03', '08:00', '12:00'),
    ab('arbeit', '2026-11-03', '13:00', '17:00'),
  ];
  const roh = rohdaten(
    [
      { datum: '2026-11-02', typ: 'arbeit', ort: 'buero' },
      { datum: '2026-11-03', typ: 'arbeit', ort: 'homeoffice' },
      { datum: '2026-11-04', typ: 'urlaub', ort: null },
    ],
    abschnitte,
  );
  const kontext = { einst: einst({ kontoStart: '2026-11-02' }), jetzt: um('2026-12-01', '08:00'), heute: '2026-12-01' };
  const n = nachweis('2026-11', roh, kontext, 60);

  it('hat eine Zeile je Tag, und jede Zeile geht auf', () => {
    expect(n.zeilen).toHaveLength(30);
    for (const z of n.zeilen) {
      if (z.beginn !== null && z.ende !== null) expect(z.ende - z.beginn - z.pauseMs!).toBe(z.nettoMs);
    }
    const mo = n.zeilen[1]!;
    expect([mo.art, mo.nettoMs! / MIN, mo.pauseMs! / MIN, mo.saldoMs! / MIN]).toEqual(['Büro', 8 * 60 + 12, 30, 12]);
    const di = n.zeilen[2]!;
    expect(di.pauseMs).toBe(STD); // die Lücke zählt im Nachweis als Pause
    expect(n.zeilen[3]!.art).toBe('Urlaub');
    expect(n.zeilen[0]!.art).toBe('Allerheiligen'); // Sonntag 1.11.
  });

  it('summiert und führt das Überstundenkonto', () => {
    // November 2026 ab 2.11.: 21 Werktage, davon 1 Urlaub, 2 gestempelt, 18 ohne Eintrag.
    expect(n.sollMs).toBe(20 * 8 * STD);
    // Die Summenzeile geht auf: Netto − Soll = Saldo.
    expect(n.summe.nettoMs - n.sollMs).toBe(n.summe.saldoMs);
    expect(n.summe.saldoMs).toBe(12 * MIN + 0 - 18 * 8 * STD);
    expect(n.uebertragMs).toBe(60 * MIN);
    expect(n.standMs).toBe(60 * MIN + n.summe.saldoMs);
    expect(n.pauseMs).toBe(90 * MIN);
  });
});
