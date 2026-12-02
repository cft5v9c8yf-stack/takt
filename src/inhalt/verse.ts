/**
 * Bibelverse für den Morgen, wortgetreu nach der Lutherbibel 1912 (gemeinfrei).
 * Geprüft mit `LUT1912_DIR=… npx vitest run src/inhalt` gegen das Paket xmlbible-lut1912.
 * Jeden Tag ein anderer, in fester Reihenfolge.
 */
export interface Vers {
  text: string;
  stelle: string;
  /** Zur Prüfung: Buchdatei, Kapitel, Verse; `teil` = nur der erste Satz des Verses. */
  quelle: { buch: string; kapitel: number; verse: number[]; teil?: boolean };
}

export const VERSE: Vers[] = [
  {
    text: 'Und der HERR, unser Gott, sei uns freundlich und fördere das Werk unsrer Hände bei uns; ja, das Werk unsrer Hände wolle er fördern!',
    stelle: 'Psalm 90,17',
    quelle: { buch: 'Ps', kapitel: 90, verse: [17] },
  },
  {
    text: 'So geht dann der Mensch aus an seine Arbeit und an sein Ackerwerk bis an den Abend.',
    stelle: 'Psalm 104,23',
    quelle: { buch: 'Ps', kapitel: 104, verse: [23] },
  },
  {
    text: 'Alles, was ihr tut, das tut von Herzen als dem HERRN und nicht den Menschen, und wisset, daß ihr von dem HERRN empfangen werdet die Vergeltung des Erbes; denn ihr dienet dem HERRN Christus.',
    stelle: 'Kolosser 3,23–24',
    quelle: { buch: 'Kol', kapitel: 3, verse: [23, 24] },
  },
  {
    text: "Die Güte des HERRN ist's, daß wir nicht gar aus sind; seine Barmherzigkeit hat noch kein Ende, sondern sie ist alle Morgen neu, und deine Treue ist groß.",
    stelle: 'Klagelieder 3,22–23',
    quelle: { buch: 'Kla', kapitel: 3, verse: [22, 23] },
  },
  {
    text: 'Dies ist der Tag, den der HERR macht; lasset uns freuen und fröhlich darinnen sein.',
    stelle: 'Psalm 118,24',
    quelle: { buch: 'Ps', kapitel: 118, verse: [24] },
  },
  {
    text: 'Ein jegliches hat seine Zeit, und alles Vornehmen unter dem Himmel hat seine Stunde.',
    stelle: 'Prediger 3,1',
    quelle: { buch: 'Pre', kapitel: 3, verse: [1] },
  },
  {
    text: 'Meine Zeit steht in deinen Händen.',
    stelle: 'Psalm 31,16',
    quelle: { buch: 'Ps', kapitel: 31, verse: [16], teil: true },
  },
  {
    text: 'Darum sorgt nicht für den andern Morgen; denn der morgende Tag wird für das Seine sorgen. Es ist genug, daß ein jeglicher Tag seine eigene Plage habe.',
    stelle: 'Matthäus 6,34',
    quelle: { buch: 'Mt', kapitel: 6, verse: [34] },
  },
];

/** Der Vers des Tages: jeden Tag der nächste, unabhängig vom Gerät. */
export function versFuer(datum: string): Vers {
  const tage = Math.floor(Date.UTC(+datum.slice(0, 4), +datum.slice(5, 7) - 1, +datum.slice(8, 10)) / 86_400_000);
  return VERSE[tage % VERSE.length]!;
}
