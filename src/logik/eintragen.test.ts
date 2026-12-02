import { describe, expect, it } from 'vitest';
import { leseDauer, platzFuerLeistung } from './eintragen';
import { ab, sitz, um } from './testhilfe';

const D = '2026-12-02';

describe('Dauer eintragen', () => {
  it('liest Minuten und Stunden', () => {
    expect(leseDauer('30')).toBe(30);
    expect(leseDauer('90')).toBe(90);
    expect(leseDauer('1:15')).toBe(75);
    expect(leseDauer('1,5')).toBe(90);
    expect(leseDauer('0,25')).toBe(15);
    expect(leseDauer('0')).toBeNull();
    expect(leseDauer('')).toBeNull();
    expect(leseDauer('abc')).toBeNull();
  });

  it('legt die Leistung so spät wie möglich bis jetzt', () => {
    const p = platzFuerLeistung(30, [ab('arbeit', D, '08:00', null)], [], um(D, '10:00'));
    expect(p).toEqual({ start: um(D, '09:30'), ende: um(D, '10:00') });
  });

  it('legt sie vor ein laufendes Ticket und an anderen Ticketzeiten vorbei', () => {
    const s = [sitz('a', D, '09:40', null), sitz('b', D, '09:00', '09:30')];
    const p = platzFuerLeistung(20, [ab('arbeit', D, '08:00', null)], s, um(D, '10:00'));
    expect(p).toEqual({ start: um(D, '08:40'), ende: um(D, '09:00') });
  });

  it('springt über eine Pause in die frühere Arbeitszeit', () => {
    const abschnitte = [ab('arbeit', D, '08:00', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', null)];
    const p = platzFuerLeistung(45, abschnitte, [], um(D, '12:50'));
    expect(p).toEqual({ start: um(D, '11:15'), ende: um(D, '12:00') });
  });

  it('findet keinen Platz, wenn die Zeit nicht reicht', () => {
    expect(platzFuerLeistung(60, [ab('arbeit', D, '08:00', null)], [], um(D, '08:30'))).toBeNull();
  });
});
