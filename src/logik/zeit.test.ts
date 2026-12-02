import { describe, expect, it } from 'vitest';
import {
  aufMinute,
  formatDauer,
  formatTage,
  formatKurz,
  formatSaldo,
  formatUhrzeit,
  kalenderwoche,
  kickerDatum,
  MIN,
  montagDerWoche,
  plusTage,
  STD,
  tageImMonat,
  wochentag,
  wochentageText,
  zeitpunkt,
} from './zeit';

describe('Anzeige', () => {
  it('zeigt Dauer als H:MM in ganzen Minuten', () => {
    expect(formatDauer(0)).toBe('0:00');
    expect(formatDauer(8 * STD + 12 * MIN + 59_000)).toBe('8:12');
    expect(formatDauer(40 * STD)).toBe('40:00');
  });
  it('zeigt Saldo mit Vorzeichen, negativ nach unten gerundet', () => {
    expect(formatSaldo(12 * MIN)).toBe('+0:12');
    expect(formatSaldo(-65 * MIN)).toBe('−1:05');
    expect(formatSaldo(-30_000)).toBe('−0:01');
    expect(formatSaldo(0)).toBe('±0:00');
  });
  it('schreibt kurze Dauern als Minuten', () => {
    expect(formatKurz(30 * MIN)).toBe('30 min');
    expect(formatKurz(65 * MIN)).toBe('1:05 h');
  });
  it('rundet Stempelzeiten auf die volle Minute', () => {
    const t = zeitpunkt('2026-12-01', '07:45');
    expect(aufMinute(t + 29_000)).toBe(t);
    expect(aufMinute(t + 31_000)).toBe(t + MIN);
    expect(formatUhrzeit(t)).toBe('7:45');
  });
});

describe('Kalender', () => {
  it('kennt Wochentage, Montage und Kalenderwochen', () => {
    expect(wochentag('2026-12-01')).toBe(2);
    expect(wochentag('2026-12-06')).toBe(7);
    expect(montagDerWoche('2026-12-06')).toBe('2026-11-30');
    expect(kalenderwoche('2026-11-23')).toBe(48);
    expect(kalenderwoche('2027-01-01')).toBe(53);
    expect(kalenderwoche('2026-01-01')).toBe(1);
  });
  it('rechnet über die Zeitumstellung richtig', () => {
    expect(plusTage('2026-03-28', 1)).toBe('2026-03-29');
    expect(plusTage('2026-03-29', 1)).toBe('2026-03-30');
    expect(plusTage('2026-10-25', 1)).toBe('2026-10-26');
    expect(tageImMonat('2026-02')).toHaveLength(28);
  });
  it('fasst Wochentage zusammen', () => {
    expect(wochentageText([1, 2, 3, 4, 5])).toBe('Mo–Fr');
    expect(wochentageText([1, 2, 4])).toBe('Mo, Di, Do');
    expect(wochentageText([1, 2, 3, 5, 6, 7])).toBe('Mo–Mi, Fr–So');
  });
  it('schreibt den Kicker', () => {
    expect(kickerDatum('2026-12-01')).toBe('Dienstag · 1. Dezember');
  });
});

describe('formatTage', () => {
  it('schreibt halbe Tage lesbar', () => {
    expect(formatTage(0)).toBe('0 Tage');
    expect(formatTage(0.5)).toBe('½ Tag');
    expect(formatTage(1)).toBe('1 Tag');
    expect(formatTage(1.5)).toBe('1,5 Tage');
    expect(formatTage(12)).toBe('12 Tage');
  });
});
