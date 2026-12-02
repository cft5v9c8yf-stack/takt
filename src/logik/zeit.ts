/** Zeit und Datum: intern Millisekunden, angezeigt in ganzen Minuten (H:MM). */

export const SEK = 1000;
export const MIN = 60 * SEK;
export const STD = 60 * MIN;

const MINUS = '−';

/** Stempelzeiten auf die volle Minute runden, damit der Nachweis aufgeht. */
export function aufMinute(ms: number): number {
  return Math.round(ms / MIN) * MIN;
}

/** Dauer als „H:MM“. Abgerundet auf ganze Minuten (auch negativ nach unten). */
export function formatDauer(ms: number): string {
  const min = Math.floor(ms / MIN);
  const abs = Math.abs(min);
  const text = `${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
  return min < 0 ? MINUS + text : text;
}

/** Saldo mit Vorzeichen: „+0:12“, „−1:05“, „±0:00“. */
export function formatSaldo(ms: number): string {
  const min = Math.floor(ms / MIN);
  if (min === 0) return '±0:00';
  return min > 0 ? `+${formatDauer(ms)}` : formatDauer(ms);
}

/** Kurze Dauer für Sätze: „30 min“ unter einer Stunde, sonst „1:05 h“. */
export function formatKurz(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / MIN - 1e-9));
  return min < 60 ? `${min} min` : `${formatDauer(min * MIN)} h`;
}

/** Anzahl Tage, auch halbe: „½ Tag“, „1 Tag“, „1,5 Tage“, „3 Tage“. */
export function formatTage(n: number): string {
  if (n === 0.5) return '½ Tag';
  if (n === 1) return '1 Tag';
  return `${String(n).replace('.', ',')} Tage`;
}

/** Zahl mit Komma: 1.5 → „1,5“. */
export function formatZahl(n: number): string {
  return String(n).replace('.', ',');
}

/** Stunden für Sätze: 360 → „6“, 570 → „9:30“. */
export function formatStunden(min: number): string {
  return min % 60 === 0 ? String(min / 60) : formatDauer(min * MIN);
}

/** Uhrzeit „7:45“ in lokaler Zeit. */
export function formatUhrzeit(ms: number): string {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Uhrzeit für <input type="time">: „07:45“. */
export function uhrzeitFeld(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ Daten (lokal)

/** Lokales Datum „YYYY-MM-DD“ eines Zeitpunkts. */
export function datumVon(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function teile(datum: string): [number, number, number] {
  const [j, m, t] = datum.split('-').map(Number);
  return [j!, m!, t!];
}

/** Zeitpunkt (ms) von Datum und Uhrzeit „HH:MM“ in lokaler Zeit. */
export function zeitpunkt(datum: string, uhrzeit = '00:00'): number {
  const [j, m, t] = teile(datum);
  const [h, min] = uhrzeit.split(':').map(Number);
  return new Date(j, m - 1, t, h ?? 0, min ?? 0).getTime();
}

export function plusTage(datum: string, n: number): string {
  const [j, m, t] = teile(datum);
  return datumVon(new Date(j, m - 1, t + n, 12).getTime());
}

/** ISO-Wochentag: 1 = Montag … 7 = Sonntag. */
export function wochentag(datum: string): number {
  const [j, m, t] = teile(datum);
  const w = new Date(j, m - 1, t, 12).getDay();
  return w === 0 ? 7 : w;
}

export function montagDerWoche(datum: string): string {
  return plusTage(datum, 1 - wochentag(datum));
}

/** ISO-Kalenderwoche. */
export function kalenderwoche(datum: string): number {
  const donnerstag = plusTage(datum, 4 - wochentag(datum));
  const [j] = teile(donnerstag);
  const erster = `${j}-01-01`;
  const tage = Math.round((zeitpunkt(donnerstag, '12:00') - zeitpunkt(erster, '12:00')) / (24 * STD));
  return Math.floor(tage / 7) + 1;
}

/** Alle Daten von–bis einschließlich. */
export function tageZwischen(von: string, bis: string): string[] {
  const liste: string[] = [];
  for (let d = von; d <= bis; d = plusTage(d, 1)) liste.push(d);
  return liste;
}

export function monatVon(datum: string): string {
  return datum.slice(0, 7);
}

export function tageImMonat(monat: string): string[] {
  const [j, m] = monat.split('-').map(Number);
  const letzter = new Date(j!, m!, 0).getDate();
  return tageZwischen(`${monat}-01`, `${monat}-${String(letzter).padStart(2, '0')}`);
}

export function plusMonate(monat: string, n: number): string {
  const [j, m] = monat.split('-').map(Number);
  const d = new Date(j!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const WOCHENTAGE_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

export function wochentagName(datum: string): string {
  return WOCHENTAGE[wochentag(datum) - 1]!;
}

export function wochentagKurz(datum: string): string {
  return WOCHENTAGE_KURZ[wochentag(datum) - 1]!;
}

export function wochentagNameNr(nr: number): string {
  return WOCHENTAGE[nr - 1]!;
}

export function wochentagKurzNr(nr: number): string {
  return WOCHENTAGE_KURZ[nr - 1]!;
}

export function monatName(monat: number): string {
  return MONATE[monat - 1]!;
}

/** „Dienstag · 1. Dezember“ */
export function kickerDatum(datum: string): string {
  const [, m, t] = teile(datum);
  return `${wochentagName(datum)} · ${t}. ${monatName(m)}`;
}

/** „1. Dezember 2026“ */
export function langesDatum(datum: string): string {
  const [j, m, t] = teile(datum);
  return `${t}. ${monatName(m)} ${j}`;
}

/** „01.12.2026“ */
export function kurzesDatum(datum: string): string {
  const [j, m, t] = teile(datum);
  return `${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.${j}`;
}

/** „Dezember 2026“ */
export function monatTitel(monat: string): string {
  const [j, m] = monat.split('-').map(Number);
  return `${monatName(m!)} ${j}`;
}

/** Wochentage kurz: [1,2,3,4,5] → „Mo–Fr“, [1,2,4] → „Mo, Di, Do“. */
export function wochentageText(nrs: number[]): string {
  const s = [...new Set(nrs)].sort((a, b) => a - b);
  const teile: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j++;
    if (j - i >= 2) teile.push(`${wochentagKurzNr(s[i]!)}–${wochentagKurzNr(s[j]!)}`);
    else for (let k = i; k <= j; k++) teile.push(wochentagKurzNr(s[k]!));
    i = j + 1;
  }
  return teile.join(', ');
}
