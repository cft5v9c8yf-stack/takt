import { describe, expect, it } from 'vitest';
import { backupFaellig, dauerFeld, gueltigesMuster, leseDauer, setzeSollRegel } from './einstellungen';
import { aenderungText, objektText } from './protokoll';
import { einst, iso } from './testhilfe';
import type { Aenderung } from './typen';

describe('Eingaben', () => {
  it('liest Dauern', () => {
    expect(leseDauer('8:00')).toBe(480);
    expect(leseDauer('7')).toBe(420);
    expect(leseDauer('-2:15')).toBe(-135);
    expect(leseDauer('+1,30')).toBe(90);
    expect(leseDauer('8:75')).toBeNull();
    expect(leseDauer('acht')).toBeNull();
    expect(dauerFeld(-135)).toBe('-2:15');
  });

  it('setzt eine Soll-Regel ab einem Datum', () => {
    const r = setzeSollRegel(einst().sollRegeln, { ab: '2027-01-01', tagessollMin: 420, arbeitstage: [1, 2, 3, 4] });
    expect(r.map((x) => x.ab)).toEqual(['2000-01-01', '2027-01-01']);
    expect(setzeSollRegel(r, { ab: '2027-01-01', tagessollMin: 450, arbeitstage: [1, 2, 3, 4] })).toHaveLength(2);
  });

  it('prüft das Muster der Ticketnummern', () => {
    expect(gueltigesMuster('^\\d{4,8}$')).toBe(true);
    expect(gueltigesMuster('^(\\d')).toBe(false);
  });
});

describe('Backup-Erinnerung', () => {
  const e = einst();
  it('meldet sich ab Freitag einmal pro Woche', () => {
    expect(backupFaellig(e, '2026-12-03')).toBe(false); // Donnerstag
    expect(backupFaellig(e, '2026-12-04')).toBe(true); // Freitag
    expect(backupFaellig({ ...e, backupErinnertAm: '2026-12-04' }, '2026-12-05')).toBe(false);
    expect(backupFaellig({ ...e, letztesBackup: '2026-12-01T18:00:00.000Z' }, '2026-12-04')).toBe(false);
    expect(backupFaellig({ ...e, backupErinnertAm: '2026-11-27' }, '2026-12-04')).toBe(true);
    expect(backupFaellig({ ...e, erinnerungen: { ...e.erinnerungen, backup: false } }, '2026-12-04')).toBe(false);
  });
});

describe('Änderungsprotokoll lesbar', () => {
  const k = { tickets: new Map(), kategorien: [] };
  it('beschreibt geänderte Zeiten mit altem und neuem Wert', () => {
    const a: Aenderung = {
      id: '1',
      zeitpunkt: '',
      objekt: 'Abschnitt',
      objektId: 'x',
      feld: 'start',
      alt: iso('2026-12-01', '07:45'),
      neu: iso('2026-12-01', '07:30'),
    };
    expect(aenderungText(a, k)).toBe('Beginn: 01.12. 7:45 → 01.12. 7:30');
    const mitStand = { ...k, abschnitte: new Map([['x', { id: 'x', datum: '2026-12-01', art: 'arbeit' as const, start: '', ende: null }]]) };
    expect(objektText(a, mitStand)).toBe('Arbeitszeit am 01.12.2026');
  });
  it('beschreibt Anlegen und Löschen', () => {
    const abschnitt = { id: 'x', datum: '2026-11-27', art: 'arbeit', start: iso('2026-11-27', '08:00'), ende: iso('2026-11-27', '12:00') };
    const angelegt: Aenderung = { id: '2', zeitpunkt: '', objekt: 'Abschnitt', objektId: 'x', feld: 'angelegt', alt: null, neu: abschnitt };
    expect(objektText(angelegt, k)).toBe('Arbeitszeit am 27.11.2026');
    expect(aenderungText(angelegt, k)).toBe('eingetragen (8:00–12:00)');
    const tag: Aenderung = { id: '3', zeitpunkt: '', objekt: 'Tag', objektId: '2026-11-23', feld: 'typ', alt: 'arbeit', neu: 'urlaub' };
    expect(`${objektText(tag, k)}: ${aenderungText(tag, k)}`).toBe('Tag 23.11.2026: Tagestyp: Arbeit → Urlaub');
  });
});
