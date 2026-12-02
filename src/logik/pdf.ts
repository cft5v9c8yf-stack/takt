/**
 * Ein kleiner PDF-Schreiber ohne Bibliothek: eine Seite DIN A4 mit Text in den
 * Standardschriften (Helvetica, Helvetica fett, Times), Linien und Flächen. Mehr braucht der
 * Stundennachweis nicht. Die Standardschriften muss kein Gerät nachladen; Zeichen werden in
 * WinAnsi (Windows-1252) geschrieben, das deckt Umlaute, ß, ½, ±, „“ und – ab.
 */
import { HELVETICA, HELVETICA_FETT, TIMES } from './pdfbreiten';

export const A4 = { breite: 595.28, hoehe: 841.89 };
export const MM = 72 / 25.4;

export type Schrift = 'normal' | 'fett' | 'serif';
export type Farbe = [number, number, number];

export interface PdfText {
  x: number;
  /** Von oben gemessen, auf der Grundlinie. */
  y: number;
  text: string;
  schrift?: Schrift;
  groesse?: number;
  farbe?: Farbe;
  /** x ist der rechte Rand bzw. die Mitte. */
  ausrichtung?: 'links' | 'rechts' | 'mitte';
}

export interface PdfLinie {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  breite?: number;
  farbe?: Farbe;
}

export interface PdfSeite {
  texte: PdfText[];
  linien: PdfLinie[];
}

const BREITEN: Record<Schrift, number[]> = { normal: HELVETICA, fett: HELVETICA_FETT, serif: TIMES };
const NAME: Record<Schrift, string> = { normal: 'F1', fett: 'F2', serif: 'F3' };

/** Unicode-Zeichen jenseits von Latin-1, die WinAnsi an den Stellen 0x80–0x9F kennt. */
const WIN: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89,
  'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95,
  '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};
/** Zeichen, die es in WinAnsi nicht gibt, mit dem nächsten Ersatz. */
const ERSATZ: Record<string, string> = { '−': '–', ' ': ' ', ' ': ' ' };

/** Ein Text als WinAnsi-Codes; Unbekanntes wird zu „?“. */
export function winAnsi(text: string): number[] {
  const codes: number[] = [];
  for (const zeichen of text) {
    const z = ERSATZ[zeichen] ?? zeichen;
    const c = z.codePointAt(0)!;
    if (WIN[z] !== undefined) codes.push(WIN[z]!);
    else if ((c >= 32 && c < 127) || (c >= 0xa0 && c <= 0xff)) codes.push(c);
    else codes.push(63);
  }
  return codes;
}

/** Breite eines Textes in Punkt. */
export function textBreite(text: string, schrift: Schrift = 'normal', groesse = 10): number {
  const tabelle = BREITEN[schrift];
  return winAnsi(text).reduce((s, c) => s + (tabelle[c - 32] ?? 500), 0) * (groesse / 1000);
}

/** Kürzt einen Text mit „…“, bis er in die Breite passt. */
export function kuerze(text: string, breite: number, schrift: Schrift = 'normal', groesse = 10): string {
  if (textBreite(text, schrift, groesse) <= breite) return text;
  let t = text;
  while (t.length > 1 && textBreite(`${t}…`, schrift, groesse) > breite) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Bricht einen Text in Zeilen um, die in die Breite passen. */
export function umbrechen(text: string, breite: number, schrift: Schrift = 'normal', groesse = 10): string[] {
  const zeilen: string[] = [];
  let zeile = '';
  for (const wort of text.split(/\s+/).filter(Boolean)) {
    const versuch = zeile ? `${zeile} ${wort}` : wort;
    if (zeile && textBreite(versuch, schrift, groesse) > breite) {
      zeilen.push(zeile);
      zeile = wort;
    } else zeile = versuch;
  }
  if (zeile) zeilen.push(zeile);
  return zeilen;
}

const zahl = (n: number) => (Math.round(n * 100) / 100).toString();
const farbe = (f: Farbe = [0, 0, 0]) => f.map((v) => zahl(v)).join(' ');
const hex = (codes: number[]) => codes.map((c) => c.toString(16).padStart(2, '0')).join('');

/** Der Inhalt der Seite als PDF-Befehle. */
function inhalt(seite: PdfSeite): string {
  const h = A4.hoehe;
  const teile: string[] = [];
  for (const l of seite.linien) {
    teile.push(`${farbe(l.farbe)} RG ${zahl(l.breite ?? 0.5)} w ${zahl(l.x1)} ${zahl(h - l.y1)} m ${zahl(l.x2)} ${zahl(h - l.y2)} l S`);
  }
  for (const t of seite.texte) {
    const schrift = t.schrift ?? 'normal';
    const groesse = t.groesse ?? 10;
    const breite = textBreite(t.text, schrift, groesse);
    const x = t.ausrichtung === 'rechts' ? t.x - breite : t.ausrichtung === 'mitte' ? t.x - breite / 2 : t.x;
    teile.push(`BT /${NAME[schrift]} ${zahl(groesse)} Tf ${farbe(t.farbe)} rg ${zahl(x)} ${zahl(h - t.y)} Td <${hex(winAnsi(t.text))}> Tj ET`);
  }
  return teile.join('\n');
}

/** Die fertige PDF-Datei mit einer Seite. */
export function pdfDatei(seite: PdfSeite, titel = ''): Uint8Array {
  const strom = inhalt(seite);
  const schrift = (basis: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${basis} /Encoding /WinAnsiEncoding >>`;
  const objekte = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.breite} ${A4.hoehe}] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${strom.length} >>\nstream\n${strom}\nendstream`,
    schrift('Helvetica'),
    schrift('Helvetica-Bold'),
    schrift('Times-Roman'),
    `<< /Title <feff${[...titel].map((c) => c.codePointAt(0)!.toString(16).padStart(4, '0')).join('')}> /Producer (Stundenbuch) >>`,
  ];
  // Die Datei besteht nur aus ASCII: Zeichenzahl = Byteposition.
  let datei = '%PDF-1.4\n';
  const lagen: number[] = [];
  objekte.forEach((o, i) => {
    lagen.push(datei.length);
    datei += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = datei.length;
  datei += `xref\n0 ${objekte.length + 1}\n0000000000 65535 f \n`;
  for (const l of lagen) datei += `${String(l).padStart(10, '0')} 00000 n \n`;
  datei += `trailer\n<< /Size ${objekte.length + 1} /Root 1 0 R /Info ${objekte.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(datei, (c) => c.charCodeAt(0));
}
