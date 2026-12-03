import { describe, expect, it } from 'vitest';
import { datumAnzeige, datumFertig, datumText, leseDatum, leseZeit, loescheUeberTrenner, zeitAnzeige } from './eingabe';

describe('Uhrzeit tippen', () => {
  it('setzt den Doppelpunkt selbst', () => {
    expect(zeitAnzeige('8')).toBe('8');
    expect(zeitAnzeige('83')).toBe('83');
    expect(zeitAnzeige('830')).toBe('8:30');
    expect(zeitAnzeige('1630')).toBe('16:30');
    expect(zeitAnzeige('16305')).toBe('16:30');
    expect(zeitAnzeige('16:3')).toBe('16:3');
  });
  it('setzt den Doppelpunkt beim Weitertippen neu', () => {
    // Ziffer für Ziffer, wie auf dem iPhone: Das Feld bekommt jeweils die Anzeige plus die neue Ziffer.
    const tippe = (ziffern: string) => [...ziffern].reduce((anzeige, z) => zeitAnzeige(anzeige + z), '');
    expect(tippe('1210')).toBe('12:10');
    expect(tippe('1630')).toBe('16:30');
    expect(tippe('745')).toBe('7:45');
    expect(tippe('0815')).toBe('08:15');
    expect(leseZeit(tippe('1210'))).toBe('12:10');
  });
  it('liest auch kurze Eingaben', () => {
    expect(leseZeit('8')).toBe('08:00');
    expect(leseZeit('16')).toBe('16:00');
    expect(leseZeit('830')).toBe('08:30');
    expect(leseZeit('8:30')).toBe('08:30');
    expect(leseZeit('16:30')).toBe('16:30');
    expect(leseZeit('8:3')).toBe('08:30');
    expect(leseZeit('8.30')).toBe('08:30');
    expect(leseZeit('24:00')).toBeNull();
    expect(leseZeit('1260')).toBeNull();
    expect(leseZeit('')).toBeNull();
    expect(leseZeit('ab')).toBeNull();
  });
});

describe('Datum tippen', () => {
  it('setzt die Punkte selbst', () => {
    expect(datumAnzeige('24')).toBe('24');
    expect(datumAnzeige('241')).toBe('24.1');
    expect(datumAnzeige('2412')).toBe('24.12');
    expect(datumAnzeige('24122026')).toBe('24.12.2026');
    expect(datumAnzeige('1.1.')).toBe('01.01');
    expect(datumAnzeige('1.1.27')).toBe('01.01.27');
    // Punkt gelöscht oder doppelt: die App setzt ihn neu
    expect(datumAnzeige('23.122026')).toBe('23.12.2026');
    expect(datumAnzeige('23.12.')).toBe('23.12');
    expect(datumAnzeige('23..12')).toBe('23.12');
    expect(datumAnzeige('23.12.20266')).toBe('23.12.2026');
  });
  it('liest mit und ohne Jahr', () => {
    expect(leseDatum('2412', '2026-12-02')).toBe('2026-12-24');
    expect(leseDatum('24.12.', '2026-12-02')).toBe('2026-12-24');
    expect(leseDatum('241226', '2026-12-02')).toBe('2026-12-24');
    expect(leseDatum('24.12.2026', '2026-12-02')).toBe('2026-12-24');
    expect(leseDatum('1.1.27', '2026-12-02')).toBe('2027-01-01');
    expect(leseDatum('3102', '2026-12-02')).toBeNull();
    expect(leseDatum('29.02.2028', '2026-12-02')).toBe('2028-02-29');
    expect(leseDatum('24', '2026-12-02')).toBeNull();
    expect(datumText('2026-12-24')).toBe('24.12.2026');
  });
});

describe('Halbe Eingaben', () => {
  it('rechnet erst mit dem fertigen Datum', () => {
    expect(leseDatum('23.1', '2026-12-02')).toBeNull();
    expect(datumFertig('23.12.20')).toBe(false);
    expect(datumFertig('23.12.2026')).toBe(true);
  });
  it('löscht mit der Rücktaste über einen Punkt hinweg die Ziffer davor', () => {
    // „23.12.2026“, Cursor hinter dem zweiten Punkt, Rücktaste entfernt nur den Punkt
    expect(loescheUeberTrenner('23.12.2026', '23.122026', 5)).toBe('23.12026');
    expect(datumAnzeige('23.12026')).toBe('23.12.026');
    expect(loescheUeberTrenner('16:30', '1630', 2)).toBe('130');
    expect(loescheUeberTrenner('16:30', '16:3', 4)).toBe('16:3');
  });
});
