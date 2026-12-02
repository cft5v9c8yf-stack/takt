import { describe, expect, it } from 'vitest';
import { konto, rohdaten, woche } from './konto';
import { ab, einst, um } from './testhilfe';
import type { Tag } from './typen';
import { MIN, STD } from './zeit';

function tagMit(datum: string, netto: [string, string][]) {
  return netto.map(([von, bis]) => ab('arbeit', datum, von, bis));
}

describe('Woche', () => {
  // KW 52/2026: Mo 21.12. bis So 27.12., Fr 25.12. ist Weihnachten.
  const abschnitte = [
    ...tagMit('2026-12-21', [['08:00', '16:30']]), // 8:30
    ...tagMit('2026-12-22', [['08:00', '15:45']]), // 7:45
  ];
  const tage: Tag[] = [
    { datum: '2026-12-21', typ: 'arbeit', ort: 'homeoffice' },
    { datum: '2026-12-22', typ: 'arbeit', ort: 'buero' },
    { datum: '2026-12-23', typ: 'urlaub', ort: null },
    { datum: '2026-12-24', typ: 'urlaub', ort: null },
  ];
  const roh = rohdaten(tage, abschnitte);

  it('rechnet Wochensaldo mit Urlaub und Feiertag', () => {
    const w = woche('2026-12-23', roh, { einst: einst({ kontoStart: '2026-12-01' }), jetzt: um('2026-12-28', '08:00'), heute: '2026-12-28' });
    expect(w.montag).toBe('2026-12-21');
    expect(w.summe.sollMs).toBe(16 * STD); // nur Mo und Di
    expect(w.summe.nettoMs).toBe(16 * STD + 15 * MIN);
    expect(w.summe.saldoMs).toBe(15 * MIN);
    expect(w.summe.urlaub).toBe(1.5); // 24.12.: halber Tag geschenkt, der Rest ist ½ Urlaubstag
    expect(w.summe.feiertage).toBe(1);
    expect(w.summe.homeoffice).toBe(1);
    expect(w.summe.buero).toBe(1);
  });

  it('zählt den Saldo nur bis gestern, heute erst nach Feierabend', () => {
    const laufend = rohdaten(tage, [...abschnitte, ab('arbeit', '2026-12-23', '08:00', null)]);
    const w = woche('2026-12-22', laufend, {
      einst: einst({ kontoStart: '2026-12-01' }),
      jetzt: um('2026-12-23', '10:00'),
      heute: '2026-12-23',
    });
    expect(w.summe.saldoMs).toBe(15 * MIN);
  });
});

describe('Überstundenkonto', () => {
  it('summiert ab Kontostart mit Startsaldo und zählt leere Arbeitstage', () => {
    const roh = rohdaten(
      [{ datum: '2026-12-01', typ: 'arbeit', ort: 'homeoffice' }],
      tagMit('2026-12-01', [['07:30', '16:00']]),
    );
    const k = konto(roh, {
      einst: einst({ kontoStart: '2026-12-01' }),
      jetzt: um('2026-12-03', '07:00'),
      heute: '2026-12-03',
      startsaldoMin: 90,
    });
    // 1.12.: +0:30, 2.12.: ohne Eintrag −8:00, 3.12. (heute) zählt noch nicht.
    expect(k.saldoMs).toBe(90 * MIN + 30 * MIN - 8 * STD);
    expect(k.arbeitstage).toBe(1);
    expect(k.ohneEintrag).toEqual(['2026-12-02']);
  });
});
