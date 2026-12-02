/**
 * Uhrzeit und Datum über die Tastatur (Andreas, 02.12.2026: die Auswahlräder von iOS schließen
 * zu schnell). Getippt werden nur Ziffern, Doppelpunkt und Punkte setzt die App selbst:
 * „1630“ → „16:30“, „830“ → „8:30“, „2412“ → „24.12.“, „24122026“ → „24.12.2026“.
 */

const nurZiffern = (s: string) => s.replace(/\D/g, '');
const zwei = (n: number) => String(n).padStart(2, '0');

/** Anzeige einer Uhrzeit während des Tippens. */
export function zeitAnzeige(roh: string): string {
  if (/[:.,]/.test(roh)) return roh.replace(/[^\d:.,]/g, '').slice(0, 5);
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

/** Anzeige eines Datums während des Tippens. */
export function datumAnzeige(roh: string): string {
  if (roh.includes('.')) return roh.replace(/[^\d.]/g, '').slice(0, 10);
  const z = nurZiffern(roh).slice(0, 8);
  if (z.length <= 2) return z;
  if (z.length <= 4) return `${z.slice(0, 2)}.${z.slice(2)}`;
  return `${z.slice(0, 2)}.${z.slice(2, 4)}.${z.slice(4)}`;
}

/**
 * Getipptes Datum als „JJJJ-MM-TT“, oder null. Ohne Jahr gilt das Jahr von heute,
 * zweistellige Jahre zählen ab 2000.
 */
export function leseDatum(roh: string, heute: string): string | null {
  const text = roh.trim();
  if (!text) return null;
  let t: string;
  let m: string;
  let j: string;
  if (text.includes('.')) {
    const teile = text.split('.');
    if (teile.length < 2 || teile.length > 3) return null;
    t = teile[0]!;
    m = teile[1]!;
    j = teile[2] ?? '';
    if (!/^\d{1,2}$/.test(t) || !/^\d{1,2}$/.test(m) || !/^(\d{2}|\d{4})?$/.test(j)) return null;
  } else {
    const z = nurZiffern(text);
    if (z.length !== text.length || ![4, 6, 8].includes(z.length)) return null;
    [t, m, j] = [z.slice(0, 2), z.slice(2, 4), z.slice(4)];
  }
  const jahr = j === '' ? Number(heute.slice(0, 4)) : j.length === 2 ? 2000 + Number(j) : Number(j);
  const monat = Number(m);
  const tag = Number(t);
  const d = new Date(Date.UTC(jahr, monat - 1, tag));
  if (monat < 1 || monat > 12 || d.getUTCDate() !== tag || d.getUTCMonth() !== monat - 1) return null;
  return `${jahr}-${zwei(monat)}-${zwei(tag)}`;
}

/** „2026-12-24“ → „24.12.2026“ */
export function datumText(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}
