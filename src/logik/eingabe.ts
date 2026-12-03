/**
 * Uhrzeit und Datum über die Tastatur (Andreas, 02.12.2026: die Auswahlräder von iOS schließen
 * zu schnell). Getippt werden nur Ziffern, Doppelpunkt und Punkte setzt die App selbst:
 * „1630“ → „16:30“, „830“ → „8:30“, „2412“ → „24.12.“, „24122026“ → „24.12.2026“.
 */

const nurZiffern = (s: string) => s.replace(/\D/g, '');
const zwei = (n: number) => String(n).padStart(2, '0');

/** Anzeige einer Uhrzeit während des Tippens. */
export function zeitAnzeige(roh: string): string {
  // Ein selbst getippter Trenner („8:3“ am PC) bleibt, solange davor und danach höchstens zwei
  // Ziffern stehen. Sonst ist es der Doppelpunkt der App, und die Ziffern werden neu gesetzt:
  // „1:21“ und dann „0“ wird „12:10“, nicht „1:210“.
  const getippt = /^(\d{0,2})[:.,](\d{0,2})$/.exec(roh.replace(/[^\d:.,]/g, ''));
  if (getippt) return `${getippt[1]}:${getippt[2]}`;
  const z = nurZiffern(roh).slice(0, 4);
  if (z.length <= 2) return z;
  return `${z.slice(0, z.length - 2)}:${z.slice(-2)}`;
}

/** Getippte Uhrzeit als „HH:MM“, oder null, wenn sie nicht stimmt. „8“ heißt 8:00. */
export function leseZeit(roh: string): string | null {
  const text = roh.trim();
  if (!text) return null;
  let h: number;
  let m: number;
  const teile = text.split(/[:.,]/);
  if (teile.length === 2) {
    if (!/^\d{1,2}$/.test(teile[0]!) || !/^\d{0,2}$/.test(teile[1]!)) return null;
    h = Number(teile[0]);
    m = Number(teile[1] || 0);
    if (teile[1]!.length === 1) m *= 10; // „8:3“ → 8:30
  } else {
    const z = nurZiffern(text);
    if (z.length === 0 || z.length > 4 || z.length !== text.length) return null;
    h = Number(z.length <= 2 ? z : z.slice(0, -2));
    m = Number(z.length <= 2 ? 0 : z.slice(-2));
  }
  if (h > 23 || m > 59) return null;
  return `${zwei(h)}:${zwei(m)}`;
}

/**
 * Anzeige eines Datums während des Tippens. Die Punkte setzt immer die App: Gezählt werden nur
 * die Ziffern, ein selbst getippter Punkt nach einer einzelnen Ziffer ergänzt die Null
 * („1.1.27“ → „01.01.27“). So bleibt das Feld richtig, auch wenn ein Punkt gelöscht wird.
 */
export function datumAnzeige(roh: string): string {
  const teile = roh.replace(/[^\d.]/g, '').split('.');
  const ziffern = teile.map((t, i) => (i < teile.length - 1 && t.length === 1 ? `0${t}` : t)).join('');
  const z = ziffern.slice(0, 8);
  if (z.length <= 2) return z;
  if (z.length <= 4) return `${z.slice(0, 2)}.${z.slice(2)}`;
  return `${z.slice(0, 2)}.${z.slice(2, 4)}.${z.slice(4)}`;
}

/**
 * Getipptes Datum als „JJJJ-MM-TT“, oder null. Ohne Jahr gilt das Jahr von heute,
 * zweistellige Jahre zählen ab 2000.
 */
export function leseDatum(roh: string, heute: string): string | null {
  // Dieselbe Lesart wie die Anzeige: nur die Ziffern zählen.
  const z = nurZiffern(datumAnzeige(roh));
  if (![4, 6, 8].includes(z.length)) return null;
  const [t, m, j] = [z.slice(0, 2), z.slice(2, 4), z.slice(4)];
  const jahr = j === '' ? Number(heute.slice(0, 4)) : j.length === 2 ? 2000 + Number(j) : Number(j);
  const monat = Number(m);
  const tag = Number(t);
  const d = new Date(Date.UTC(jahr, monat - 1, tag));
  if (monat < 1 || monat > 12 || d.getUTCDate() !== tag || d.getUTCMonth() !== monat - 1) return null;
  return `${jahr}-${zwei(monat)}-${zwei(tag)}`;
}

/** Ist das Datum fertig getippt (mit vierstelligem Jahr)? Vorher rechnet die App noch nicht damit. */
export function datumFertig(roh: string): boolean {
  return nurZiffern(datumAnzeige(roh)).length === 8;
}

/**
 * Wurde beim Löschen nur ein Doppelpunkt oder Punkt entfernt, den die App gleich wieder setzen
 * würde, löscht die Rücktaste stattdessen die Ziffer davor. Sonst bliebe sie wirkungslos.
 */
export function loescheUeberTrenner(vorher: string, neu: string, cursor: number): string {
  if (neu.length >= vorher.length || nurZiffern(neu) !== nurZiffern(vorher)) return neu;
  return neu.slice(0, Math.max(0, cursor - 1)) + neu.slice(cursor);
}

/** „2026-12-24“ → „24.12.2026“ */
export function datumText(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}
