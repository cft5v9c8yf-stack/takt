import type { Einstellungen, Kategorie } from './typen';

/** Heiligabend und Silvester: Diamant schenkt einen halben Tag. */
export const STANDARD_HALBE_TAGE = ['12-24', '12-31'];

/** Die Einstellungen beim ersten Start. Das Überstundenkonto beginnt am Tag des ersten Starts. */
export function standardEinstellungen(heute: string): Einstellungen {
  return {
    id: 'standard',
    name: 'Andreas',
    sollRegeln: [{ ab: '2000-01-01', tagessollMin: 480, arbeitstage: [1, 2, 3, 4, 5] }],
    ortJeWochentag: { 1: 'homeoffice', 2: 'homeoffice', 3: 'homeoffice', 4: 'homeoffice', 5: 'homeoffice', 6: 'homeoffice', 7: 'homeoffice' },
    pausenregeln: [
      { abMin: 360, pauseMin: 30 },
      { abMin: 540, pauseMin: 45 },
    ],
    hoechstMin: 600,
    kontoStart: heute,
    kontoStartsaldoMin: 0,
    ticketMuster: '^\\d{4,8}$',
    erinnerungen: { backup: true, sollErreicht: true, pflichtpause: true, nichtEingestempelt: true },
    darstellung: 'system',
    letztesBackup: null,
    backupErinnertAm: null,
    halbeFreieTage: [...STANDARD_HALBE_TAGE],
  };
}

export function standardKategorien(neueId: () => string): Kategorie[] {
  return [
    ...['Bedienung', 'Fehler'].map((name, i) => ({ id: neueId(), name, reihenfolge: i, archiviert: false })),
    ...standardLeistungsarten(neueId, 2),
  ];
}

/** Die Arten interner Leistung, wie Diamant sie führt (Andreas, 02.12.2026). */
export const LEISTUNGSARTEN = [
  'Team-Austausche',
  'Interne Softwareeinführung/Key-User',
  'Einarbeitung anderer',
  'Eigene Weiterbildung (fachlich/technisch)',
  'Unterstützung anderer Bereiche',
  'Aktuelles & Pflichtinformationen',
  'Supporter in der Entwicklung',
  'Interne Softwareentwicklung',
  'Expertenaustausche',
  'Fachkoordination',
  'Technische Störungen',
];

/** Die Arten, die die App bis 0.17 angelegt hat. */
export const ALTE_LEISTUNGSARTEN = ['Besprechung', 'Schulung', 'Dokumentation'];

/** Arten interner Leistung, die beim ersten Start angelegt werden. */
export function standardLeistungsarten(neueId: () => string, ab = 0): Kategorie[] {
  return LEISTUNGSARTEN.map((name, i) => ({
    id: neueId(),
    name,
    reihenfolge: ab + i,
    archiviert: false,
    bereich: 'intern' as const,
  }));
}
