import { describe, expect, it } from 'vitest';
import { ermittleZustand, NichtErlaubt, planeAktion, planeFeierabendNachtrag, type Lage, type Op } from './zustand';
import { ab, id, iso, sitz, um } from './testhilfe';
import type { Abschnitt, Sitzung, Ticket } from './typen';

const D = '2026-12-01';

/** Kleine Datenbank im Speicher, um Abläufe durchzuspielen. */
class Speicher {
  abschnitte = new Map<string, Abschnitt>();
  sitzungen = new Map<string, Sitzung>();
  tickets = new Map<string, Ticket>();
  tage = new Map<string, unknown>();

  lage(): Lage {
    const offenerAbschnitt = [...this.abschnitte.values()].find((a) => a.ende === null);
    const offeneSitzung = [...this.sitzungen.values()].find((s) => s.ende === null);
    return {
      offenerAbschnitt,
      offeneSitzung,
      laufendesTicket: offeneSitzung ? this.tickets.get(offeneSitzung.ticketId) : undefined,
      pausiertesTicket: [...this.tickets.values()].find((t) => t.vorPauseAktiv),
    };
  }
  anwenden(ops: Op[]) {
    for (const op of ops) {
      const tabelle = (this as unknown as Record<string, Map<string, unknown>>)[op.tabelle]!;
      if (op.typ === 'delete') tabelle.delete(op.schluessel);
      else tabelle.set('datum' in op.wert && op.tabelle === 'tage' ? (op.wert as { datum: string }).datum : (op.wert as { id: string }).id, op.wert);
    }
  }
  tu(aktion: Parameters<typeof planeAktion>[1], uhrzeit: string) {
    this.anwenden(planeAktion(this.lage(), aktion, um(D, uhrzeit), id));
    const l = this.lage();
    return ermittleZustand(l.offenerAbschnitt, l.offeneSitzung);
  }
  ticket(nummer: string) {
    return [...this.tickets.values()].find((t) => t.nummer === nummer)!;
  }
}

describe('Zustände', () => {
  it('leitet den Zustand aus offenem Abschnitt und offener Sitzung ab', () => {
    expect(ermittleZustand()).toBe('feierabend');
    expect(ermittleZustand(ab('arbeit', D, '08:00', null))).toBe('arbeit');
    expect(ermittleZustand(ab('arbeit', D, '08:00', null), sitz('t', D, '08:00', null))).toBe('ticket');
    expect(ermittleZustand(ab('pause', D, '08:00', null))).toBe('pause');
  });

  it('braucht für einen normalen Tag vier Aktionen', () => {
    const s = new Speicher();
    expect(s.tu({ art: 'beginnen', ort: 'buero' }, '07:30')).toBe('arbeit');
    expect(s.tu({ art: 'pause' }, '12:00')).toBe('pause');
    expect(s.tu({ art: 'weiter' }, '12:30')).toBe('arbeit');
    expect(s.tu({ art: 'feierabend' }, '16:00')).toBe('feierabend');
    const liste = [...s.abschnitte.values()].map((a) => [a.art, a.start, a.ende]);
    expect(liste).toEqual([
      ['arbeit', iso(D, '07:30'), iso(D, '12:00')],
      ['pause', iso(D, '12:00'), iso(D, '12:30')],
      ['arbeit', iso(D, '12:30'), iso(D, '16:00')],
    ]);
    expect(s.tage.get(D)).toEqual({ datum: D, typ: 'arbeit', ort: 'buero' });
  });

  it('lässt das Ticket in der Pause ruhen und setzt es danach fort', () => {
    const s = new Speicher();
    s.tu({ art: 'beginnen', ort: 'homeoffice' }, '08:00');
    expect(s.tu({ art: 'ticketStarten', nummer: '48213', ort: 'homeoffice' }, '08:10')).toBe('ticket');
    expect(s.tu({ art: 'pause' }, '09:00')).toBe('pause');
    expect(s.ticket('48213').vorPauseAktiv).toBe(true);
    expect(s.tu({ art: 'weiter' }, '09:15')).toBe('ticket');
    const t = s.ticket('48213');
    expect(t.vorPauseAktiv).toBe(false);
    const sitzungen = [...s.sitzungen.values()].filter((x) => x.ticketId === t.id);
    expect(sitzungen.map((x) => [x.start, x.ende])).toEqual([
      [iso(D, '08:10'), iso(D, '09:00')],
      [iso(D, '09:15'), null],
    ]);
  });

  it('lässt beim Wechsel das alte Ticket ruhen', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', nummer: '1111', ort: 'homeoffice' }, '08:00');
    s.tu({ art: 'ticketStarten', nummer: '2222', ort: 'homeoffice' }, '08:30');
    expect(s.ticket('1111').status).toBe('ruht');
    expect(s.ticket('2222').status).toBe('offen');
    expect([...s.sitzungen.values()].filter((x) => x.ende === null)).toHaveLength(1);
  });

  it('stempelt beim Ticketstart aus dem Feierabend ein', () => {
    const s = new Speicher();
    expect(s.tu({ art: 'ticketStarten', nummer: '48227', ort: 'buero', kategorieId: 'k1' }, '07:50')).toBe('ticket');
    expect([...s.abschnitte.values()][0]).toMatchObject({ art: 'arbeit', start: iso(D, '07:50'), ende: null });
    expect(s.ticket('48227').kategorieId).toBe('k1');
  });

  it('schließt ein Ticket mit Ergebnis ab und setzt ein bekanntes fort', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', nummer: '48190', ort: 'homeoffice' }, '08:00');
    expect(s.tu({ art: 'ticketFertig', ergebnis: 'wartet' }, '08:40')).toBe('arbeit');
    expect(s.ticket('48190')).toMatchObject({ status: 'abgeschlossen', ergebnis: 'wartet' });
    const bestehend = s.ticket('48190');
    s.tu({ art: 'ticketStarten', nummer: '48190', bestehend, ort: 'homeoffice' }, '10:00');
    expect(s.ticket('48190')).toMatchObject({ id: bestehend.id, status: 'offen', ergebnis: null });
    expect(s.tickets.size).toBe(1);
    expect(s.sitzungen.size).toBe(2);
  });

  it('unterbricht ein Ticket: es ruht, die Arbeit läuft weiter', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', nummer: '7777', ort: 'homeoffice' }, '08:00');
    expect(s.tu({ art: 'ticketUnterbrechen' }, '08:30')).toBe('arbeit');
    expect(s.ticket('7777')).toMatchObject({ status: 'ruht', ergebnis: null });
    expect([...s.sitzungen.values()][0]!.ende).toBe(iso(D, '08:30'));
    expect([...s.abschnitte.values()].map((a) => a.ende)).toEqual([null]);
    expect(() => s.tu({ art: 'ticketUnterbrechen' }, '08:40')).toThrow(NichtErlaubt);
  });

  it('beendet beim Feierabend alles; ein laufendes Ticket ruht', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', nummer: '5555', ort: 'homeoffice' }, '08:00');
    expect(s.tu({ art: 'feierabend' }, '16:00')).toBe('feierabend');
    expect(s.ticket('5555').status).toBe('ruht');
    expect([...s.sitzungen.values()][0]!.ende).toBe(iso(D, '16:00'));
  });

  it('setzt den Feierabend aus der Pause auf den Pausenbeginn', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', nummer: '6666', ort: 'homeoffice' }, '08:00');
    s.tu({ art: 'pause' }, '15:00');
    expect(s.tu({ art: 'feierabend' }, '15:20')).toBe('feierabend');
    expect([...s.abschnitte.values()].map((a) => [a.art, a.ende])).toEqual([['arbeit', iso(D, '15:00')]]);
    expect(s.ticket('6666')).toMatchObject({ status: 'ruht', vorPauseAktiv: false });
  });

  it('erfasst interne Leistung ohne Nummer und schließt sie ohne Ergebnis ab', () => {
    const s = new Speicher();
    expect(s.tu({ art: 'ticketStarten', taetigkeit: 'intern', nummer: '', kategorieId: 'besprechung', ort: 'buero' }, '09:00')).toBe('ticket');
    const t = [...s.tickets.values()][0]!;
    expect(t).toMatchObject({ art: 'intern', kategorieId: 'besprechung', status: 'offen' });
    expect(t.nummer.startsWith('intern-')).toBe(true);
    expect(s.tu({ art: 'ticketFertig', ergebnis: null }, '09:45')).toBe('arbeit');
    expect(s.tickets.get(t.id)).toMatchObject({ status: 'abgeschlossen', ergebnis: null });
    // Die nächste Besprechung ist ein eigener Eintrag.
    s.tu({ art: 'ticketStarten', taetigkeit: 'intern', nummer: '', kategorieId: 'besprechung', ort: 'buero' }, '11:00');
    expect(s.tickets.size).toBe(2);
  });

  it('lässt eine interne Leistung ruhen und über den Chip fortsetzen', () => {
    const s = new Speicher();
    s.tu({ art: 'ticketStarten', taetigkeit: 'intern', nummer: '', kategorieId: 'doku', ort: 'homeoffice' }, '08:00');
    s.tu({ art: 'ticketStarten', nummer: '48213', ort: 'homeoffice' }, '08:30');
    const doku = [...s.tickets.values()].find((t) => t.art === 'intern')!;
    expect(doku.status).toBe('ruht');
    s.tu({ art: 'ticketStarten', nummer: doku.nummer, bestehend: doku, ort: 'homeoffice' }, '09:00');
    expect(s.tickets.get(doku.id)!.status).toBe('offen');
    expect([...s.sitzungen.values()].filter((x) => x.ticketId === doku.id)).toHaveLength(2);
  });

  it('verweigert unpassende Aktionen', () => {
    const s = new Speicher();
    expect(() => s.tu({ art: 'pause' }, '08:00')).toThrow(NichtErlaubt);
    expect(() => s.tu({ art: 'ticketFertig', ergebnis: 'geloest' }, '08:00')).toThrow(NichtErlaubt);
    s.tu({ art: 'beginnen', ort: 'homeoffice' }, '08:00');
    expect(() => s.tu({ art: 'beginnen', ort: 'homeoffice' }, '08:05')).toThrow(NichtErlaubt);
  });

  it('löscht Abschnitte, die keine Minute dauerten', () => {
    const s = new Speicher();
    s.tu({ art: 'beginnen', ort: 'homeoffice' }, '08:00');
    s.tu({ art: 'pause' }, '08:00');
    expect([...s.abschnitte.values()].map((a) => a.art)).toEqual(['pause']);
  });
});

describe('Vergessen auszustempeln', () => {
  it('schließt den offenen Abschnitt zur angegebenen Zeit', () => {
    const a = ab('arbeit', '2026-11-30', '08:00', null);
    const ops = planeFeierabendNachtrag({ offenerAbschnitt: a }, um('2026-11-30', '16:30'));
    expect(ops).toEqual([{ tabelle: 'abschnitte', typ: 'put', wert: { ...a, ende: iso('2026-11-30', '16:30') } }]);
    expect(() => planeFeierabendNachtrag({ offenerAbschnitt: a }, um('2026-11-30', '07:00'))).toThrow(NichtErlaubt);
  });
});
