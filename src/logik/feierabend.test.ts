import { describe, expect, it } from 'vitest';
import { planeFeierabend, vorschlagFeierabend } from './feierabend';
import type { FeierabendPlan } from './feierabend';
import type { Ticket } from './typen';
import { ab, iso, sitz, um } from './testhilfe';

const D = '2026-12-08';
const jetzt = um(D, '20:00');
const ticket = (id: string, teil: Partial<Ticket> = {}): Ticket => ({
  id, nummer: id, status: 'abgeschlossen', ergebnis: null, erstelltAm: iso(D, '08:00'), ...teil,
});
const plan = (p: FeierabendPlan | string) => {
  if (typeof p === 'string') throw new Error(p);
  return p;
};

describe('Feierabend ändern', () => {
  const tag = [ab('arbeit', D, '08:00', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', '17:55')];

  it('kürzt die letzte Arbeitszeit und nimmt Ticketzeiten mit', () => {
    const s = [sitz('a', D, '16:00', '17:30'), sitz('b', D, '17:30', '17:51')];
    const p = plan(planeFeierabend(tag, s, new Map(), um(D, '17:00'), jetzt));
    expect(p.abschnitte).toEqual([{ alt: tag[2], neu: { ...tag[2], ende: iso(D, '17:00') } }]);
    expect(p.sitzungen).toEqual([{ alt: s[0], neu: { ...s[0], ende: iso(D, '17:00') } }, { alt: s[1] }]);
  });

  it('fällt die Zeit in die Pause, gilt ihr Beginn; danach entfällt alles', () => {
    const p = plan(planeFeierabend(tag, [], new Map(), um(D, '12:10'), jetzt));
    expect(p.ende).toBe(um(D, '12:00'));
    expect(p.abschnitte).toEqual([{ alt: tag[1] }, { alt: tag[2] }]);
  });

  it('verlängert die letzte Arbeitszeit', () => {
    const p = plan(planeFeierabend(tag, [], new Map(), um(D, '18:30'), jetzt));
    expect(p.abschnitte).toEqual([{ alt: tag[2], neu: { ...tag[2], ende: iso(D, '18:30') } }]);
  });

  it('beendet eine laufende Arbeit samt laufendem Ticket', () => {
    const laufend = [ab('arbeit', D, '08:00', null)];
    const s = [sitz('t', D, '15:00', null)];
    const t = ticket('t', { status: 'offen' });
    const p = plan(planeFeierabend(laufend, s, new Map([['t', t]]), um(D, '16:00'), jetzt));
    expect(p.abschnitte[0]!.neu!.ende).toBe(iso(D, '16:00'));
    expect(p.sitzungen[0]!.neu!.ende).toBe(iso(D, '16:00'));
    expect(p.tickets).toEqual([{ alt: t, neu: { ...t, status: 'ruht', vorPauseAktiv: false } }]);
  });

  it('lehnt Unmögliches ab', () => {
    expect(planeFeierabend(tag, [], new Map(), um(D, '07:00'), jetzt)).toBe('Der Feierabend muss nach deinem Arbeitsbeginn um 8:00 liegen.');
    expect(planeFeierabend(tag, [], new Map(), um(D, '21:00'), jetzt)).toBe('Der Feierabend liegt in der Zukunft.');
  });

  it('schlägt das Ende der letzten Leistung vor', () => {
    expect(vorschlagFeierabend(tag, [sitz('a', D, '16:00', '17:10')], jetzt)).toBe(um(D, '17:10'));
    expect(vorschlagFeierabend(tag, [], jetzt)).toBe(um(D, '17:55'));
  });
});
