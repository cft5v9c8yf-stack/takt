import { describe, expect, it } from 'vitest';
import { feiertag, feiertageNRW, ostersonntag } from './feiertage';

describe('Feiertage NRW', () => {
  it('berechnet Ostersonntag mit der Gaußschen Formel', () => {
    expect(ostersonntag(2026)).toBe('2026-04-05');
    expect(ostersonntag(2027)).toBe('2027-03-28');
    expect(ostersonntag(2019)).toBe('2019-04-21');
    expect(ostersonntag(1981)).toBe('1981-04-19'); // Ausnahme 26. April → 19. April
    expect(ostersonntag(1954)).toBe('1954-04-18'); // Ausnahme 25. April → 18. April
  });

  it('kennt alle Feiertage 2026', () => {
    expect(feiertageNRW(2026)).toEqual([
      { datum: '2026-01-01', name: 'Neujahr' },
      { datum: '2026-04-03', name: 'Karfreitag' },
      { datum: '2026-04-06', name: 'Ostermontag' },
      { datum: '2026-05-01', name: 'Tag der Arbeit' },
      { datum: '2026-05-14', name: 'Christi Himmelfahrt' },
      { datum: '2026-05-25', name: 'Pfingstmontag' },
      { datum: '2026-06-04', name: 'Fronleichnam' },
      { datum: '2026-10-03', name: 'Tag der Deutschen Einheit' },
      { datum: '2026-11-01', name: 'Allerheiligen' },
      { datum: '2026-12-25', name: '1. Weihnachtstag' },
      { datum: '2026-12-26', name: '2. Weihnachtstag' },
    ]);
  });

  it('kennt alle Feiertage 2027', () => {
    expect(feiertageNRW(2027).map((f) => f.datum)).toEqual([
      '2027-01-01',
      '2027-03-26',
      '2027-03-29',
      '2027-05-01',
      '2027-05-06',
      '2027-05-17',
      '2027-05-27',
      '2027-10-03',
      '2027-11-01',
      '2027-12-25',
      '2027-12-26',
    ]);
  });

  it('nennt den Feiertag eines Datums', () => {
    expect(feiertag('2027-05-27')).toBe('Fronleichnam');
    expect(feiertag('2026-12-24')).toBeNull();
  });
});
