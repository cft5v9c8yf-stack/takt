/**
 * Das Datenmodell (Auftrag Abschnitt 6). Zeiten sind ISO-Zeitstempel, Tage lokale Daten
 * „YYYY-MM-DD“. Wochentage zählen nach ISO: 1 = Montag … 7 = Sonntag.
 */

export type TagTyp = 'arbeit' | 'urlaub' | 'krank' | 'feiertag' | 'gleitzeit';
export type Ort = 'homeoffice' | 'buero';
export type AbschnittArt = 'arbeit' | 'pause';
export type TicketStatus = 'offen' | 'ruht' | 'abgeschlossen';
export type Ergebnis = 'geloest' | 'weitergeleitet' | 'wartet';

export interface Tag {
  datum: string;
  typ: TagTyp;
  ort: Ort | null;
  notiz?: string;
  /** Nur bei Urlaub: halber Urlaubstag (die andere Hälfte wird gearbeitet). */
  halb?: boolean;
}

export interface Abschnitt {
  id: string;
  /** Tag des Beginns; ein Abschnitt über Mitternacht zählt zu diesem Tag. */
  datum: string;
  art: AbschnittArt;
  start: string;
  ende: string | null;
}

/** Ticket mit Nummer oder interne Leistung (Besprechung, Schulung …) ohne Nummer. */
export type TaetigkeitArt = 'ticket' | 'intern';

export interface Ticket {
  id: string;
  /** Bei interner Leistung eine erzeugte, nicht angezeigte Kennung. */
  nummer: string;
  /** Fehlt bei älteren Einträgen: dann ein Ticket. */
  art?: TaetigkeitArt;
  stichwort?: string;
  kategorieId?: string;
  status: TicketStatus;
  ergebnis: Ergebnis | null;
  erstelltAm: string;
  vorPauseAktiv?: boolean;
}

export interface Sitzung {
  id: string;
  ticketId: string;
  start: string;
  ende: string | null;
}

export interface Kategorie {
  id: string;
  name: string;
  /** Kategorie für Tickets oder Art einer internen Leistung; fehlt = Ticket. */
  bereich?: TaetigkeitArt;
  reihenfolge: number;
  archiviert: boolean;
}

export type ObjektArt = 'Tag' | 'Abschnitt' | 'Ticket' | 'Sitzung';

export interface Aenderung {
  id: string;
  zeitpunkt: string;
  objekt: ObjektArt;
  objektId: string;
  /** Geändertes Feld; „angelegt“ bzw. „gelöscht“ für ganze Einträge. */
  feld: string;
  alt: unknown;
  neu: unknown;
}

/** Tagessoll und Arbeitstage gelten ab einem Datum; so ändern sich alte Salden nie nachträglich. */
export interface SollRegel {
  ab: string;
  tagessollMin: number;
  arbeitstage: number[];
}

export interface Pausenregel {
  /** Pflicht greift bei Netto über abMin Minuten. */
  abMin: number;
  pauseMin: number;
}

export interface Erinnerungen {
  backup: boolean;
  sollErreicht: boolean;
  pflichtpause: boolean;
  nichtEingestempelt: boolean;
}

export type Darstellung = 'system' | 'hell' | 'dunkel';

export interface Einstellungen {
  id: 'standard';
  name: string;
  sollRegeln: SollRegel[];
  ortJeWochentag: Record<number, Ort>;
  pausenregeln: Pausenregel[];
  hoechstMin: number;
  kontoStart: string;
  kontoStartsaldoMin: number;
  ticketMuster: string;
  erinnerungen: Erinnerungen;
  darstellung: Darstellung;
  letztesBackup: string | null;
  backupErinnertAm: string | null;
  /**
   * Tage im Jahr (MM-TT), an denen der Arbeitgeber einen halben Tag schenkt; das Soll ist
   * dort halb. Bei Diamant der 24.12. und 31.12. Fehlt bei älteren Daten: dieser Standard.
   */
  halbeFreieTage?: string[];
}

export const ERGEBNIS_TEXT: Record<Ergebnis, string> = {
  geloest: 'gelöst',
  weitergeleitet: 'weitergeleitet',
  wartet: 'wartet auf Kunde',
};

export const ORT_TEXT: Record<Ort, string> = {
  homeoffice: 'Homeoffice',
  buero: 'Büro',
};
