import { describe, expect, it } from 'vitest';
import { sollPrognose } from './prognose';
import { ab, einst, um } from './testhilfe';
import { formatUhrzeit, MIN, STD } from './zeit';

const D = '2026-12-01';
const regeln = einst().pausenregeln;
const soll = 8 * STD;

describe('Soll-Prognose', () => {
  it('rechnet vor Arbeitsbeginn mit der vollen Pflichtpause', () => {
    const p = sollPrognose([], soll, regeln, um(D, '07:30'));
    expect(p).toMatchObject({ art: 'offen', fehlendePauseMs: 30 * MIN });
    if (p.art === 'offen') expect(formatUhrzeit(p.um)).toBe('16:00');
  });

  it('stimmt bei 8 h netto und 30 min Pause auf die Minute (Kriterium 5)', () => {
    const jetzt = um(D, '09:17');
    const p = sollPrognose([ab('arbeit', D, '07:30', null)], soll, regeln, jetzt);
    expect(p.art === 'offen' && p.um).toBe(um(D, '16:00'));
  });

  it('rechnet ohne Zuschlag, wenn die Pause genommen ist', () => {
    const abschnitte = [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', null)];
    const p = sollPrognose(abschnitte, soll, regeln, um(D, '13:00'));
    expect(p).toMatchObject({ art: 'offen', fehlendePauseMs: 0, um: um(D, '16:00') });
  });

  it('verlangt nach einer zu kurzen Pause noch einen ganzen 15-Minuten-Block', () => {
    const abschnitte = [ab('arbeit', D, '07:30', '10:00'), ab('pause', D, '10:00', '10:10'), ab('arbeit', D, '10:10', null)];
    const p = sollPrognose(abschnitte, soll, regeln, um(D, '11:00'));
    // 10 min zählen nicht: weiterhin 30 min nötig. Netto bisher 3:20, Rest 4:40.
    expect(p).toMatchObject({ art: 'offen', fehlendePauseMs: 30 * MIN, um: um(D, '16:10') });
  });

  it('rechnet in der Pause mit der laufenden Pause', () => {
    const abschnitte = [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', null)];
    const p = sollPrognose(abschnitte, soll, regeln, um(D, '12:10'));
    // Noch 20 min Pause, dann 3:30 Arbeit.
    expect(p).toMatchObject({ art: 'offen', um: um(D, '16:00') });
    const spaeter = sollPrognose(abschnitte, soll, regeln, um(D, '12:40'));
    expect(spaeter).toMatchObject({ art: 'offen', um: um(D, '16:10') });
  });

  it('meldet, seit wann das Soll erreicht ist', () => {
    const abschnitte = [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', null)];
    const p = sollPrognose(abschnitte, soll, regeln, um(D, '16:12'));
    expect(p).toEqual({ art: 'erreicht', seit: um(D, '16:00'), plusMs: 12 * MIN });
  });

  it('kennt Tage ohne Soll', () => {
    expect(sollPrognose([], 0, regeln, um(D, '08:00'))).toEqual({ art: 'kein-soll' });
  });
});
