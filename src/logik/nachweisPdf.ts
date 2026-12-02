/**
 * Der Stundennachweis als PDF-Datei (eine Seite DIN A4), gezeichnet wie die Druckansicht.
 * So geht er auch dort, wo das iPhone keinen Druckdialog öffnet (App auf dem Home-Bildschirm):
 * Das Teilen-Blatt bietet „Drucken“, „In Dateien sichern“ und Mail an.
 */
import type { Nachweis } from './nachweis';
import { A4, kuerze, MM, pdfDatei, umbrechen, type Farbe, type PdfSeite, type PdfText } from './pdf';
import { formatDauer, formatSaldo, formatUhrzeit, formatZahl, kurzesDatum, monatTitel, wochentagKurz, wochentageText } from './zeit';
import type { SollRegel } from './typen';

const TINTE: Farbe = [0.114, 0.137, 0.188];
const NEBEN: Farbe = [0.373, 0.4, 0.447];
const LINIE: Farbe = [0.6, 0.58, 0.54];
const ZART: Farbe = [0.85, 0.83, 0.79];

const d = (ms: number | null) => (ms === null ? '' : formatDauer(ms));
const u = (ms: number | null) => (ms === null ? '' : formatUhrzeit(ms));

export function nachweisPdf(
  n: Nachweis,
  { monat, name, regel, heute }: { monat: string; name: string; regel: SollRegel; heute: string },
): Uint8Array {
  const links = 18 * MM;
  const rechts = A4.breite - 18 * MM;
  const seite: PdfSeite = { texte: [], linien: [] };
  const t = (x: number, y: number, text: string, mehr: Partial<PdfText> = {}) =>
    text && seite.texte.push({ x, y, text, farbe: TINTE, ...mehr });
  const linie = (y: number, breite = 0.5, farbe: Farbe = LINIE, x1 = links, x2 = rechts) =>
    seite.linien.push({ x1, y1: y, x2, y2: y, breite, farbe });

  // Kopf
  let y = 20 * MM;
  t(links, y + 6, 'Arbeitszeitnachweis', { schrift: 'serif', groesse: 20 });
  t(links, y + 22, monatTitel(monat), { groesse: 11 });
  const kopfX = rechts - 70 * MM;
  t(kopfX, y, 'Name', { groesse: 9, farbe: NEBEN });
  t(rechts, y, name || ' ', { groesse: 9, ausrichtung: 'rechts' });
  t(kopfX, y + 13, 'Sollarbeitszeit', { groesse: 9, farbe: NEBEN });
  t(rechts, y + 13, `${formatDauer(regel.tagessollMin * 60_000)} h an ${wochentageText(regel.arbeitstage)}`, {
    groesse: 9,
    ausrichtung: 'rechts',
  });
  y += 32;
  linie(y, 1.2, TINTE);

  // Tabelle: Datum und Ort links, die Zeiten rechtsbündig
  const zahlen = ['Beginn', 'Ende', 'Pause', 'Netto', 'Soll', 'Saldo'];
  const spalte = 15 * MM;
  const rechtsVon = (i: number) => rechts - (zahlen.length - 1 - i) * spalte;
  const ortX = links + 20 * MM;
  const ortBreite = rechtsVon(0) - 12 * MM - ortX;
  const groesse = 8.6;
  const zeile = 13.2;
  y += 16;
  t(links, y, 'Datum', { schrift: 'fett', groesse, farbe: NEBEN });
  t(ortX, y, 'Ort', { schrift: 'fett', groesse, farbe: NEBEN });
  zahlen.forEach((z, i) => t(rechtsVon(i), y, z, { schrift: 'fett', groesse, farbe: NEBEN, ausrichtung: 'rechts' }));
  y += 5;
  linie(y, 0.8, TINTE);
  for (const z of n.zeilen) {
    y += zeile;
    const farbe = z.wochenende ? NEBEN : TINTE;
    t(links, y, `${wochentagKurz(z.tag.datum)} ${kurzesDatum(z.tag.datum).slice(0, 6)}`, { groesse, farbe });
    t(ortX, y, kuerze(z.art, ortBreite, 'normal', groesse), { groesse, farbe });
    const werte = [
      u(z.beginn),
      z.tag.laeuft ? 'läuft' : u(z.ende),
      d(z.pauseMs),
      d(z.nettoMs),
      d(z.sollMs),
      z.saldoMs === null ? '' : formatSaldo(z.saldoMs),
    ];
    werte.forEach((w, i) => t(rechtsVon(i), y, w, { groesse, farbe, ausrichtung: 'rechts' }));
    linie(y + 4, 0.3, ZART);
  }
  y += 4;
  linie(y, 0.8, TINTE);
  y += zeile;
  const s = n.summe;
  t(links, y, 'Summe', { schrift: 'fett', groesse });
  [formatDauer(n.pauseMs), formatDauer(s.nettoMs), formatDauer(n.sollMs), formatSaldo(s.saldoMs)].forEach((w, i) =>
    t(rechtsVon(i + 2), y, w, { schrift: 'fett', groesse, ausrichtung: 'rechts' }),
  );

  // Zusammenfassung in zwei Spalten
  y += 26;
  const mitte = links + (rechts - links) / 2 + 6 * MM;
  const paar = (x: number, xr: number, yy: number, titel: string, wert: string, fett = false) => {
    t(x, yy, titel, { groesse: 9, farbe: NEBEN });
    t(xr, yy, wert, { groesse: 9, ausrichtung: 'rechts', schrift: fett ? 'fett' : 'normal' });
  };
  const linksEnde = mitte - 12 * MM;
  paar(links, linksEnde, y, 'Arbeitstage', `${s.arbeitstage} (Homeoffice ${s.homeoffice}, Büro ${s.buero})`);
  paar(links, linksEnde, y + 14, 'Urlaub · krank · Feiertage', `${formatZahl(s.urlaub)} · ${s.krank} · ${s.feiertage}`);
  if (s.gleitzeit > 0) paar(links, linksEnde, y + 28, 'Gleitzeit-Abbau', String(s.gleitzeit));
  paar(mitte, rechts, y, 'Überstunden Vormonat', formatSaldo(n.uebertragMs));
  paar(mitte, rechts, y + 14, 'Saldo dieses Monats', formatSaldo(s.saldoMs));
  paar(mitte, rechts, y + 28, 'Überstunden am Monatsende', formatSaldo(n.standMs), true);

  // Hinweis
  y += 52;
  const hinweis = `Pause ist die Zeit zwischen Beginn und Ende, in der nicht gearbeitet wurde. Erstellt am ${kurzesDatum(heute)}. Jede nachträgliche Korrektur ist im Änderungsprotokoll der App festgehalten.`;
  for (const z of umbrechen(hinweis, rechts - links, 'normal', 8)) {
    t(links, y, z, { groesse: 8, farbe: NEBEN });
    y += 11;
  }

  // Unterschriften am Fuß der Seite
  const fuss = Math.max(y + 40, A4.hoehe - 24 * MM);
  const breite = (rechts - links - 16 * MM) / 2;
  linie(fuss, 0.6, TINTE, links, links + breite);
  linie(fuss, 0.6, TINTE, rechts - breite, rechts);
  t(links, fuss + 11, 'Ort, Datum, Unterschrift Mitarbeiter', { groesse: 8, farbe: NEBEN });
  t(rechts - breite, fuss + 11, 'Ort, Datum, Unterschrift Arbeitgeber', { groesse: 8, farbe: NEBEN });

  return pdfDatei(seite, `Arbeitszeitnachweis ${monatTitel(monat)}`);
}
