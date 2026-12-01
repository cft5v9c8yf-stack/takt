import Dexie, { type Table } from 'dexie';
import type { Abschnitt, Aenderung, Einstellungen, Kategorie, Sitzung, Tag, Ticket } from '../logik/typen';

/**
 * Die Datenbank auf dem Gerät (IndexedDB über Dexie).
 * Den Namen 'takt' nie ändern: Sonst findet die App die Einträge nicht mehr.
 * Schemaänderungen nur als neue Version mit Migration (this.version(2)…upgrade(…)).
 */
export class TaktDB extends Dexie {
  tage!: Table<Tag, string>;
  abschnitte!: Table<Abschnitt, string>;
  tickets!: Table<Ticket, string>;
  sitzungen!: Table<Sitzung, string>;
  kategorien!: Table<Kategorie, string>;
  aenderungen!: Table<Aenderung, string>;
  einstellungen!: Table<Einstellungen, string>;

  constructor(name = 'takt') {
    super(name);
    this.version(1).stores({
      tage: 'datum, typ',
      abschnitte: 'id, datum, start',
      tickets: 'id, &nummer, status',
      sitzungen: 'id, ticketId, start',
      kategorien: 'id, reihenfolge',
      aenderungen: 'id, zeitpunkt, objektId',
      einstellungen: 'id',
    });
  }
}

export const db = new TaktDB();

export const neueId = () => crypto.randomUUID();
