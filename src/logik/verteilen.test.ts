import { describe, expect, it } from 'vitest';
import { freieMinuten, fuelleLuecken, genauJeTicket, luecken, offeneZeit, wirkung } from './verteilen';
import { ab, sitz, um } from './testhilfe';
import { MIN, STD } from './zeit';

const D = '2026-12-03';

describe('Offene Zeit verteilen', () => {
  const abschnitte = [ab('arbeit', D, '08:00', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', '16:30')];
  const sitzungen = [sitz('a', D, '08:00', '10:07'), sitz('b', D, '10:30', '12:00'), sitz('c', D, '12:30', '16:00')];
  const jetzt = um(D, '17:00');

  it('findet die Lücken in der Arbeitszeit', () => {
    const l = luecken(abschnitte, sitzungen, jetzt);
    expect(l).toEqual([
      { von: um(D, '10:07'), bis: um(D, '10:30') },
      { von: um(D, '16:00'), bis: um(D, '16:30') },
    ]);
    expect(freieMinuten(l)).toBe(53);
  });

  it('rechnet die offene Zeit nach der Rundung', () => {
    // Netto 7:30; gebucht a 2:10 (2:07), b 1:30, c 3:30 = 7:10 → offen 0:20
    expect(offeneZeit(7.5 * STD, sitzungen, jetzt)).toBe(20 * MIN);
  });

  it('zeigt, was eine Verteilung bewirkt', () => {
    const genau = genauJeTicket(sitzungen, jetzt);
    const w = wirkung(7.5 * STD, genau, new Map([['a', 10], ['neu', 10]]));
    expect(w.wird.get('a')).toBe(2 * STD + 20 * MIN); // 2:07 + 0:10 = 2:17 → 2:20
    expect(w.wird.get('neu')).toBe(10 * MIN);
    expect(w.offenMs).toBe(0);
  });

  it('legt die Minuten in die Lücken, früheste zuerst', () => {
    const l = luecken(abschnitte, sitzungen, jetzt);
    expect(fuelleLuecken(l, [{ ticketId: 'a', minuten: 15 }, { ticketId: 'x', minuten: 20 }])).toEqual([
      { ticketId: 'a', von: um(D, '10:07'), bis: um(D, '10:22') },
      { ticketId: 'x', von: um(D, '10:22'), bis: um(D, '10:30') },
      { ticketId: 'x', von: um(D, '16:00'), bis: um(D, '16:12') },
    ]);
    expect(fuelleLuecken(l, [{ ticketId: 'a', minuten: 60 }])).toBeNull();
  });

  it('zählt einen laufenden Tag nur bis jetzt', () => {
    const l = luecken([ab('arbeit', D, '08:00', null)], [sitz('a', D, '08:00', '09:00')], um(D, '09:40') + 30_000);
    expect(l).toEqual([{ von: um(D, '09:00'), bis: um(D, '09:40') }]);
  });
});
