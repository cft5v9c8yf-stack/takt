import type { Abschnitt, Einstellungen, Sitzung } from './typen';
import { standardEinstellungen } from './standard';
import { zeitpunkt } from './zeit';

let zaehler = 0;
export const id = () => `id-${++zaehler}`;

export const um = (datum: string, uhrzeit: string) => zeitpunkt(datum, uhrzeit);
export const iso = (datum: string, uhrzeit: string) => new Date(um(datum, uhrzeit)).toISOString();

/** Abschnitt von–bis (bis = null: läuft). */
export function ab(art: 'arbeit' | 'pause', datum: string, von: string, bis: string | null, bisDatum = datum): Abschnitt {
  return { id: id(), datum, art, start: iso(datum, von), ende: bis ? iso(bisDatum, bis) : null };
}

export function sitz(ticketId: string, datum: string, von: string, bis: string | null): Sitzung {
  return { id: id(), ticketId, start: iso(datum, von), ende: bis ? iso(datum, bis) : null };
}

export function einst(teil: Partial<Einstellungen> = {}): Einstellungen {
  return { ...standardEinstellungen('2026-01-01'), ...teil };
}
