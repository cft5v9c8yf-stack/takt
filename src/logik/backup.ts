import type { Abschnitt, Aenderung, Einstellungen, Kategorie, Sitzung, Tag, Ticket } from './typen';

/** Kennung der Sicherungsdateien. Nie umbenennen, sonst liest die App alte Sicherungen nicht mehr. */
export const BACKUP_FORMAT = 'stundenbuch';
export const BACKUP_VERSION = 1;

export interface Daten {
  tage: Tag[];
  abschnitte: Abschnitt[];
  tickets: Ticket[];
  sitzungen: Sitzung[];
  kategorien: Kategorie[];
  aenderungen: Aenderung[];
  einstellungen: Einstellungen[];
}

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportiertAm: string;
  appVersion: string;
  daten: Daten;
}

export const TABELLEN = ['tage', 'abschnitte', 'tickets', 'sitzungen', 'kategorien', 'aenderungen', 'einstellungen'] as const;

export function erstelleBackup(daten: Daten, jetzt: number, appVersion: string): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportiertAm: new Date(jetzt).toISOString(), appVersion, daten };
}

export function backupDateiname(jetzt: number): string {
  const d = new Date(jetzt);
  const p = (n: number) => String(n).padStart(2, '0');
  return `stundenbuch-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}

export interface Vorschau {
  exportiertAm: string;
  tage: number;
  abschnitte: number;
  tickets: number;
  sitzungen: number;
  kategorien: number;
  aenderungen: number;
  vonDatum: string | null;
  bisDatum: string | null;
}

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const istText = (x: unknown) => typeof x === 'string';
const istTextOderNull = (x: unknown) => x === null || typeof x === 'string';

const pruefer: Record<(typeof TABELLEN)[number], (x: Record<string, unknown>) => boolean> = {
  tage: (x) => istText(x.datum) && istText(x.typ),
  abschnitte: (x) => istText(x.id) && istText(x.datum) && (x.art === 'arbeit' || x.art === 'pause') && istText(x.start) && istTextOderNull(x.ende),
  tickets: (x) => istText(x.id) && istText(x.nummer) && istText(x.status),
  sitzungen: (x) => istText(x.id) && istText(x.ticketId) && istText(x.start) && istTextOderNull(x.ende),
  kategorien: (x) => istText(x.id) && istText(x.name),
  aenderungen: (x) => istText(x.id) && istText(x.zeitpunkt) && istText(x.objekt),
  einstellungen: (x) => x.id === 'standard' && Array.isArray(x.sollRegeln),
};

/** Prüft eine eingelesene Datei, bevor sie die Daten ersetzen darf. */
export function pruefeBackup(json: unknown): { ok: true; backup: Backup; vorschau: Vorschau } | { ok: false; fehler: string } {
  if (!istObjekt(json) || json.format !== BACKUP_FORMAT) return { ok: false, fehler: 'Das ist keine Sicherung aus dem Stundenbuch.' };
  if (typeof json.version !== 'number' || json.version > BACKUP_VERSION)
    return { ok: false, fehler: 'Diese Sicherung stammt aus einer neueren Version des Stundenbuchs. Lade die App neu.' };
  const daten = json.daten;
  if (!istObjekt(daten)) return { ok: false, fehler: 'Die Sicherung enthält keine Daten.' };
  for (const t of TABELLEN) {
    const liste = daten[t];
    if (!Array.isArray(liste)) return { ok: false, fehler: `In der Sicherung fehlt „${t}“.` };
    if (!liste.every((x) => istObjekt(x) && pruefer[t](x)))
      return { ok: false, fehler: `Die Sicherung ist beschädigt: Die Einträge unter „${t}“ sind unvollständig.` };
  }
  if ((daten.einstellungen as unknown[]).length !== 1) return { ok: false, fehler: 'Die Sicherung ist beschädigt: Die Einstellungen fehlen.' };
  const backup = json as unknown as Backup;
  const datumsliste = [...backup.daten.tage.map((t) => t.datum), ...backup.daten.abschnitte.map((a) => a.datum)].sort();
  return {
    ok: true,
    backup,
    vorschau: {
      exportiertAm: backup.exportiertAm,
      tage: new Set(datumsliste).size,
      abschnitte: backup.daten.abschnitte.length,
      tickets: backup.daten.tickets.length,
      sitzungen: backup.daten.sitzungen.length,
      kategorien: backup.daten.kategorien.length,
      aenderungen: backup.daten.aenderungen.length,
      vonDatum: datumsliste[0] ?? null,
      bisDatum: datumsliste[datumsliste.length - 1] ?? null,
    },
  };
}
