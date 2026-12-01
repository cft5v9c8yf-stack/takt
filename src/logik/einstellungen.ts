import type { Einstellungen, SollRegel } from './typen';
import { MIN, montagDerWoche, wochentag } from './zeit';

/** „8:00“, „-2:15“, „+1:30“, „7“ → Minuten; null, wenn es keine Dauer ist. */
export function leseDauer(text: string): number | null {
  const t = text.trim().replace('−', '-').replace(',', ':').replace('.', ':');
  const m = /^([+-]?)(\d{1,3})(?::(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const min = Number(m[3] ?? 0);
  if (min > 59) return null;
  const wert = Number(m[2]) * 60 + min;
  return m[1] === '-' ? -wert : wert;
}

/** Minuten als „8:00“ (für Eingabefelder, Vorzeichen nur bei negativ). */
export function dauerFeld(min: number): string {
  const abs = Math.abs(min);
  return `${min < 0 ? '-' : ''}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}

/** Eine neue Soll-Regel ab einem Datum; eine Regel mit demselben Datum wird ersetzt. */
export function setzeSollRegel(regeln: SollRegel[], neu: SollRegel): SollRegel[] {
  return [...regeln.filter((r) => r.ab !== neu.ab), neu].sort((a, b) => a.ab.localeCompare(b.ab));
}

/** Die Regel, die heute gilt (für die Anzeige in den Einstellungen). */
export function aktuelleRegel(regeln: SollRegel[], heute: string): SollRegel {
  const sortiert = [...regeln].sort((a, b) => a.ab.localeCompare(b.ab));
  let r = sortiert[0]!;
  for (const x of sortiert) if (x.ab <= heute) r = x;
  return r;
}

/**
 * Wöchentliche Erinnerung ans Backup (Auftrag 6): ab Freitag, einmal pro Woche,
 * nur wenn diese Woche noch kein Backup gesichert wurde.
 */
export function backupFaellig(einst: Pick<Einstellungen, 'erinnerungen' | 'letztesBackup' | 'backupErinnertAm'>, heute: string): boolean {
  if (!einst.erinnerungen.backup || wochentag(heute) < 5) return false;
  const montag = montagDerWoche(heute);
  if (einst.backupErinnertAm && einst.backupErinnertAm >= montag) return false;
  if (einst.letztesBackup && einst.letztesBackup.slice(0, 10) >= montag) return false;
  return true;
}

export function gueltigesMuster(muster: string): boolean {
  try {
    new RegExp(muster);
    return muster.trim().length > 0;
  } catch {
    return false;
  }
}

export const minuten = (ms: number) => Math.round(ms / MIN);
