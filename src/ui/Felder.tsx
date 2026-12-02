import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { datumAnzeige, datumFertig, datumText, leseDatum, leseZeit, loescheUeberTrenner, zeitAnzeige } from '../logik/eingabe';
import { datumVon } from '../logik/zeit';

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'>;

/**
 * Eingabe über die Tastatur statt über Auswahlräder. Der Wert nach außen bleibt wie bei
 * <input type="time|date">: „HH:MM“ bzw. „JJJJ-MM-TT“, leer solange die Eingabe nicht stimmt.
 */
function TextFeld({
  wert,
  onWert,
  anzeige,
  lese,
  zuText,
  platzhalter,
  art,
  fertig = () => true,
  ...rest
}: Rest & {
  wert: string;
  onWert: (w: string) => void;
  anzeige: (roh: string) => string;
  lese: (roh: string) => string | null;
  zuText: (w: string) => string;
  platzhalter: string;
  art: 'zeit' | 'datum';
  /** Darf die App schon während des Tippens mit dem Wert rechnen? Sonst erst beim Verlassen. */
  fertig?: (text: string) => boolean;
}) {
  const [text, setText] = useState(zuText(wert));
  // Beim Antippen wird das Feld leer, der bisherige Wert steht grau dahinter. So tippst du einfach
  // die neue Zeit; tippst du nichts, bleibt der alte Wert.
  const [vorher, setVorher] = useState<string | null>(null);
  // Ändert sich der Wert von außen, folgt das Feld.
  useEffect(() => {
    if ((lese(text) ?? '') !== wert) setText(zuText(wert));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wert]);
  return (
    <input
      {...rest}
      type="text"
      data-feld={art}
      inputMode="numeric"
      autoComplete="off"
      enterKeyHint="done"
      placeholder={vorher || platzhalter}
      value={text}
      onFocus={() => {
        setVorher(text);
        setText('');
      }}
      onChange={(e) => {
        const roh = loescheUeberTrenner(text, e.target.value, e.target.selectionStart ?? e.target.value.length);
        const t = anzeige(roh);
        setText(t);
        // Halbe Eingaben („23.1“) zählen noch nicht, sonst springt das Blatt beim Tippen.
        const w = lese(t);
        if (w && fertig(t)) onWert(w);
      }}
      onBlur={() => {
        const w = lese(text);
        if (w) {
          setText(zuText(w));
          onWert(w);
        } else if (text === '' && vorher !== null) {
          setText(vorher);
          onWert(lese(vorher) ?? '');
        } else onWert('');
        setVorher(null);
      }}
    />
  );
}

/** Uhrzeit tippen: „1630“ wird „16:30“. */
export function ZeitFeld({ value, onChange, ...rest }: Rest & { value: string; onChange: (hhmm: string) => void }) {
  return <TextFeld {...rest} wert={value} onWert={onChange} anzeige={zeitAnzeige} lese={leseZeit} zuText={(w) => w} platzhalter="hh:mm" art="zeit" />;
}

/** Datum tippen: „2412“ wird „24.12.“ im laufenden Jahr. */
export function DatumFeld({ value, onChange, ...rest }: Rest & { value: string; onChange: (iso: string) => void }) {
  const heute = datumVon(Date.now());
  return (
    <TextFeld
      {...rest}
      wert={value}
      onWert={onChange}
      anzeige={datumAnzeige}
      lese={(roh) => leseDatum(roh, heute)}
      zuText={datumText}
      platzhalter="tt.mm.jjjj"
      art="datum"
      fertig={datumFertig}
    />
  );
}
