import { useStempel } from '../app/Stempel';
import { korrigiere } from '../daten/aktionen';
import type { Ort, Tag } from '../logik/typen';
import { ORT_TEXT } from '../logik/typen';

/**
 * Arbeitsort eines Tages umschalten (Homeoffice ⇄ Büro), auch nachträglich.
 * Die Änderung steht im Änderungsprotokoll.
 */
export function OrtUmschalter({ datum, tag, ort }: { datum: string; tag: Tag | undefined; ort: Ort | null }) {
  const { melden } = useStempel();
  const setzen = async (neu: Ort) => {
    if (neu === ort) return;
    const alt = tag;
    const neuerTag: Tag = { ...(alt ?? { datum, typ: 'arbeit' }), datum, ort: neu } as Tag;
    try {
      await korrigiere([{ objekt: 'Tag', alt, neu: neuerTag }]);
      melden(`Arbeitsort: ${ORT_TEXT[neu]}. Die Änderung steht im Protokoll.`);
    } catch (e) {
      console.error(e);
      melden('Das ließ sich nicht speichern.');
    }
  };
  return (
    <div className="umschalter klein" role="group" aria-label="Arbeitsort">
      {(['homeoffice', 'buero'] as const).map((o) => (
        <button key={o} type="button" aria-pressed={ort === o} onClick={() => setzen(o)}>
          {ORT_TEXT[o]}
        </button>
      ))}
    </div>
  );
}
