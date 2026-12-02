import type { Kategorie, Ticket } from './typen';

export const istIntern = (t: Pick<Ticket, 'art'>) => t.art === 'intern';

/** Kategorien eines Bereichs (ältere ohne Bereich zählen zu den Tickets). */
export function kategorienFuer(kategorien: Kategorie[], bereich: 'ticket' | 'intern'): Kategorie[] {
  return kategorien.filter((k) => (k.bereich ?? 'ticket') === bereich);
}

/** Kurzer Name: „Ticket 48213“ oder bei interner Leistung ihre Art, z. B. „Besprechung“. */
export function taetigkeitName(t: Ticket, kategorien: Kategorie[]): string {
  if (!istIntern(t)) return `Ticket ${t.nummer}`;
  return kategorien.find((k) => k.id === t.kategorieId)?.name ?? 'Interne Leistung';
}

/** Kurzer Name für Chips: Ticketnummer oder Art (mit Stichwort, wenn vorhanden). */
export function chipName(t: Ticket, kategorien: Kategorie[]): string {
  if (!istIntern(t)) return t.nummer;
  const art = taetigkeitName(t, kategorien);
  return t.stichwort ? `${art}: ${t.stichwort}` : art;
}
