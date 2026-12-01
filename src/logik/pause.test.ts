import { describe, expect, it } from 'vitest';
import { anrechenbar, fehlendePause, hinweise, noetigePause } from './pause';
import { einst } from './testhilfe';
import { MIN, STD } from './zeit';

const regeln = einst().pausenregeln;

describe('Pflichtpause', () => {
  it('verlangt 30 min über 6 h und 45 min über 9 h', () => {
    expect(noetigePause(6 * STD, regeln)).toBe(0);
    expect(noetigePause(6 * STD + MIN, regeln)).toBe(30 * MIN);
    expect(noetigePause(9 * STD, regeln)).toBe(30 * MIN);
    expect(noetigePause(9 * STD + MIN, regeln)).toBe(45 * MIN);
  });

  it('rechnet nur Pausen ab 15 Minuten an', () => {
    expect(anrechenbar([10 * MIN, 20 * MIN, 14 * MIN, 15 * MIN])).toBe(35 * MIN);
    expect(fehlendePause(30 * MIN, 20 * MIN)).toBe(15 * MIN);
    expect(fehlendePause(30 * MIN, 0)).toBe(30 * MIN);
    expect(fehlendePause(30 * MIN, 30 * MIN)).toBe(0);
  });
});

describe('Hinweise', () => {
  it('meldet sich ab 5:45 h, wenn die Pause fehlt', () => {
    expect(hinweise(5 * STD + 44 * MIN, [], regeln, 600)).toEqual([]);
    expect(hinweise(5 * STD + 45 * MIN, [], regeln, 600)).toEqual([
      { art: 'pflichtpause', text: 'Noch 30 min Pause nötig, bevor du 6 Stunden erreichst.' },
    ]);
  });

  it('schweigt, wenn die Pause genommen ist, und zählt kurze Pausen nicht', () => {
    expect(hinweise(5 * STD + 50 * MIN, [30 * MIN], regeln, 600)).toEqual([]);
    expect(hinweise(5 * STD + 50 * MIN, [10 * MIN], regeln, 600)[0]?.text).toBe(
      'Noch 30 min Pause nötig, bevor du 6 Stunden erreichst.',
    );
    expect(hinweise(5 * STD + 50 * MIN, [20 * MIN], regeln, 600)[0]?.text).toBe(
      'Noch 15 min Pause nötig, bevor du 6 Stunden erreichst.',
    );
  });

  it('meldet nach 6 h die fehlende Pause weiter', () => {
    expect(hinweise(6 * STD + 10 * MIN, [], regeln, 600)[0]?.text).toBe(
      'Du arbeitest seit mehr als 6 Stunden. Noch 30 min Pause sind nötig.',
    );
  });

  it('nennt vor 9 h die 45 Minuten', () => {
    expect(hinweise(8 * STD + 50 * MIN, [30 * MIN], regeln, 600)[0]?.text).toBe(
      'Noch 15 min Pause nötig, bevor du 9 Stunden erreichst.',
    );
  });

  it('warnt ab 9:45 h vor der Höchstarbeitszeit', () => {
    expect(hinweise(9 * STD + 44 * MIN, [45 * MIN], regeln, 600)).toEqual([]);
    expect(hinweise(9 * STD + 45 * MIN, [45 * MIN], regeln, 600)).toEqual([
      { art: 'hoechst', text: 'Höchstarbeitszeit von 10 Stunden naht.' },
    ]);
    expect(hinweise(10 * STD, [45 * MIN], regeln, 600)[0]?.text).toBe('Höchstarbeitszeit von 10 Stunden überschritten.');
  });
});
