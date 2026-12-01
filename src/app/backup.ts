import { alleDaten, speichereEinstellungen } from '../daten/aktionen';
import { backupDateiname, erstelleBackup } from '../logik/backup';
import { datumVon } from '../logik/zeit';
import { dateiWeitergeben } from './datei';

/** Sichert alle Daten als JSON-Datei und merkt sich das Datum. */
export async function backupSichern(): Promise<boolean> {
  const jetzt = Date.now();
  const daten = await alleDaten();
  const json = JSON.stringify(erstelleBackup(daten, jetzt, __APP_VERSION__), null, 1);
  const ergebnis = await dateiWeitergeben(backupDateiname(jetzt), json, 'application/json');
  if (ergebnis === 'abgebrochen') return false;
  await speichereEinstellungen({ letztesBackup: new Date(jetzt).toISOString(), backupErinnertAm: datumVon(jetzt) });
  return true;
}
