import { plusTage } from './zeit';

/**
 * Ostersonntag nach der Gaußschen Osterformel in der ergänzten Form (Lichtenberg 1997),
 * die die Ausnahmen für den 26. und 25. April schon enthält.
 */
export function ostersonntag(jahr: number): string {
  const k = Math.floor(jahr / 100);
  const m = 15 + Math.floor((3 * k + 3) / 4) - Math.floor((8 * k + 13) / 25);
  const s = 2 - Math.floor((3 * k + 3) / 4);
  const a = jahr % 19;
  const d = (19 * a + m) % 30;
  const r = Math.floor((d + Math.floor(a / 11)) / 29);
  const og = 21 + d - r;
  const sz = 7 - ((jahr + Math.floor(jahr / 4) + s) % 7);
  const oe = 7 - ((og - sz) % 7);
  const os = og + oe; // Tag im März; über 31 reicht er in den April
  const monat = os > 31 ? 4 : 3;
  const tag = os > 31 ? os - 31 : os;
  return `${jahr}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

export interface Feiertag {
  datum: string;
  name: string;
}

const cache = new Map<number, Feiertag[]>();

/** Die gesetzlichen Feiertage in Nordrhein-Westfalen. */
export function feiertageNRW(jahr: number): Feiertag[] {
  const vorhanden = cache.get(jahr);
  if (vorhanden) return vorhanden;
  const ostern = ostersonntag(jahr);
  const j = String(jahr);
  const liste: Feiertag[] = [
    { datum: `${j}-01-01`, name: 'Neujahr' },
    { datum: plusTage(ostern, -2), name: 'Karfreitag' },
    { datum: plusTage(ostern, 1), name: 'Ostermontag' },
    { datum: `${j}-05-01`, name: 'Tag der Arbeit' },
    { datum: plusTage(ostern, 39), name: 'Christi Himmelfahrt' },
    { datum: plusTage(ostern, 50), name: 'Pfingstmontag' },
    { datum: plusTage(ostern, 60), name: 'Fronleichnam' },
    { datum: `${j}-10-03`, name: 'Tag der Deutschen Einheit' },
    { datum: `${j}-11-01`, name: 'Allerheiligen' },
    { datum: `${j}-12-25`, name: '1. Weihnachtstag' },
    { datum: `${j}-12-26`, name: '2. Weihnachtstag' },
  ];
  liste.sort((a, b) => a.datum.localeCompare(b.datum));
  cache.set(jahr, liste);
  return liste;
}

/** Name des Feiertags an diesem Datum oder null. */
export function feiertag(datum: string): string | null {
  const jahr = Number(datum.slice(0, 4));
  return feiertageNRW(jahr).find((f) => f.datum === datum)?.name ?? null;
}
