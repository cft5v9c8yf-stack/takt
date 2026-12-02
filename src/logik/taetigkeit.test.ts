import { describe, expect, it } from 'vitest';
import { chipName, kategorienFuer, taetigkeitName } from './taetigkeit';
import type { Kategorie, Ticket } from './typen';

const kategorien: Kategorie[] = [
  { id: 'a', name: 'Bedienung', reihenfolge: 0, archiviert: false },
  { id: 'b', name: 'Besprechung', reihenfolge: 1, archiviert: false, bereich: 'intern' },
];
const ticket: Ticket = { id: '1', nummer: '48213', kategorieId: 'a', status: 'offen', ergebnis: null, erstelltAm: '' };
const intern: Ticket = { id: '2', nummer: 'intern-x', art: 'intern', kategorieId: 'b', stichwort: 'Teamrunde', status: 'offen', ergebnis: null, erstelltAm: '' };

describe('Tätigkeiten', () => {
  it('benennt Tickets und interne Leistung', () => {
    expect(taetigkeitName(ticket, kategorien)).toBe('Ticket 48213');
    expect(taetigkeitName(intern, kategorien)).toBe('Besprechung');
    expect(chipName(ticket, kategorien)).toBe('48213');
    expect(chipName(intern, kategorien)).toBe('Besprechung: Teamrunde');
  });
  it('trennt die Kategorien nach Bereich', () => {
    expect(kategorienFuer(kategorien, 'ticket').map((k) => k.name)).toEqual(['Bedienung']);
    expect(kategorienFuer(kategorien, 'intern').map((k) => k.name)).toEqual(['Besprechung']);
  });
});
