import { describe, expect, it } from 'vitest';
import { pruefeAbschnitt, pruefeSitzung, ticketzeitenAnpassen } from './pruefung';
import { ab, iso, sitz, um } from './testhilfe';

const D = '2026-12-01';
const jetzt = um(D, '18:00');
const tag = [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', '16:00')];

describe('Überschneidungen beim Bearbeiten', () => {
  it('lässt eine passende Änderung zu', () => {
    expect(pruefeAbschnitt({ ...tag[0]!, start: iso(D, '07:00') }, tag, [], jetzt)).toBeNull();
  });

  it('verhindert Überschneidungen', () => {
    expect(pruefeAbschnitt({ ...tag[0]!, ende: iso(D, '12:15') }, tag, [], jetzt)).toBe(
      'Das überschneidet sich mit der Pause von 12:00 bis 12:30.',
    );
  });

  it('verlangt ein Ende nach dem Beginn und nicht in der Zukunft', () => {
    expect(pruefeAbschnitt({ ...tag[0]!, ende: iso(D, '07:00') }, tag, [], jetzt)).toBe('Das Ende muss nach dem Beginn liegen.');
    expect(pruefeAbschnitt({ ...tag[2]!, ende: iso(D, '19:00') }, tag, [], jetzt)).toBe('Das Ende liegt in der Zukunft.');
  });

  it('hält Ticketzeiten innerhalb der Arbeitszeit', () => {
    const sitzungen = [sitz('t', D, '11:00', '11:50')];
    expect(pruefeAbschnitt({ ...tag[0]!, ende: iso(D, '11:30') }, tag, sitzungen, jetzt)).toBe(
      'Dann läge eine Ticketzeit außerhalb der Arbeitszeit. Ändere zuerst die Ticketzeit.',
    );
    expect(pruefeSitzung({ ...sitzungen[0]!, ende: iso(D, '12:10') }, sitzungen, tag, jetzt)).toBe(
      'Die Ticketzeit muss in einer Arbeitszeit liegen.',
    );
    expect(pruefeSitzung({ ...sitzungen[0]!, ende: iso(D, '11:55') }, sitzungen, tag, jetzt)).toBeNull();
  });
});

describe('Arbeitszeit kürzen nimmt Ticketzeiten mit', () => {
  it('kürzt, was hinausragt, und lässt fallen, was ganz draußen läge', () => {
    const arbeit = ab('arbeit', D, '13:40', '17:55');
    const drin = sitz('a', D, '13:40', '16:00');
    const ragt = sitz('b', D, '16:00', '17:30');
    const draussen = sitz('c', D, '17:30', '17:51');
    const neu = { ...arbeit, ende: iso(D, '17:00') };
    const r = ticketzeitenAnpassen(arbeit, neu, [drin, ragt, draussen], jetzt);
    expect(r.gekuerzt).toEqual([{ alt: ragt, neu: { ...ragt, ende: iso(D, '17:00') } }]);
    expect(r.entfallen).toEqual([draussen]);
    expect(pruefeAbschnitt(neu, [arbeit], [drin, r.gekuerzt[0]!.neu], jetzt)).toBeNull();
  });

  it('kürzt auch am Beginn und lässt andere Arbeitszeiten in Ruhe', () => {
    const arbeit = tag[0]!;
    const frueh = sitz('a', D, '07:30', '08:10');
    const spaeter = sitz('b', D, '12:30', '13:00');
    const r = ticketzeitenAnpassen(arbeit, { ...arbeit, start: iso(D, '08:00') }, [frueh, spaeter], jetzt);
    expect(r.gekuerzt.map((g) => g.neu.start)).toEqual([iso(D, '08:00')]);
    expect(r.entfallen).toEqual([]);
  });
});
