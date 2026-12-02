import { useState } from 'react';
import { useStempel } from '../../app/Stempel';
import { korrigiere } from '../../daten/aktionen';
import type { Grunddaten } from '../../daten/hooks';
import { tagesArtText, type TagesUebersicht } from '../../logik/tag';
import type { TagTyp } from '../../logik/typen';
import { tagMitTyp } from '../../logik/verlauf';
import { formatDauer, monatName, wochentagName } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import type { NachtragArt } from '../verlauf/NachtragenBlatt';

type Wahl = TagTyp | 'urlaub-halb';

/** „24. Dezember“ */
const tagMonat = (d: string) => `${Number(d.slice(8, 10))}. ${monatName(Number(d.slice(5, 7)))}`;

const MELDUNG: Record<Wahl, (d: string) => string> = {
  urlaub: (d) => `Urlaub am ${tagMonat(d)} eingetragen.`,
  'urlaub-halb': (d) => `Halben Urlaubstag am ${tagMonat(d)} eingetragen.`,
  krank: (d) => `Krank am ${tagMonat(d)} eingetragen.`,
  gleitzeit: (d) => `Gleitzeit-Abbau am ${tagMonat(d)} eingetragen.`,
  arbeit: (d) => `Der ${tagMonat(d)} ist wieder ein Arbeitstag.`,
  feiertag: (d) => `Der ${tagMonat(d)} ist als Feiertag eingetragen.`,
};

const WAHLEN: [Wahl, string][] = [
  ['urlaub', 'Urlaub'],
  ['urlaub-halb', '½ Urlaub'],
  ['krank', 'krank'],
  ['gleitzeit', 'Gleitzeit-Abbau'],
  ['arbeit', 'Arbeitstag'],
];

/**
 * Ein Tag im Monatskalender: Urlaub, krank oder Gleitzeit mit einem Tipp eintragen, ohne den
 * Kalender zu verlassen. Jede Änderung steht im Änderungsprotokoll.
 */
export function KalenderTagBlatt({
  g,
  t,
  heute,
  onSchliessen,
  onAnsehen,
  onNachtragen,
}: {
  g: Grunddaten;
  t: TagesUebersicht;
  heute: string;
  onSchliessen: () => void;
  onAnsehen: () => void;
  onNachtragen: (art: NachtragArt) => void;
}) {
  const { melden } = useStempel();
  const [fehler, setFehler] = useState<string | null>(null);
  const tag = g.tage.find((x) => x.datum === t.datum);
  const aktuell: Wahl = tag?.typ === 'urlaub' && tag.halb ? 'urlaub-halb' : (tag?.typ ?? 'arbeit');
  const feiertag = t.typ === 'feiertag' && tag?.typ !== 'feiertag';
  const waehlbar = t.arbeitstag && !feiertag;
  // An einem gestempelten Tag passt nur noch ein halber Urlaub; am 24.12./31.12. ist Urlaub ohnehin halb.
  const wahlen = WAHLEN.filter(
    ([w]) => (w !== 'urlaub-halb' || !t.halbFrei) && (!t.gestempelt || w === 'arbeit' || w === 'urlaub-halb'),
  );

  const waehle = async (w: Wahl) => {
    if (w === aktuell) return onSchliessen();
    const typ: TagTyp = w === 'urlaub-halb' ? 'urlaub' : w;
    try {
      await korrigiere([{ objekt: 'Tag', alt: tag, neu: tagMitTyp(tag, t.datum, typ, { halb: w === 'urlaub-halb' }) }]);
      melden(MELDUNG[w](t.datum));
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  return (
    <Blatt titel={tagMonat(t.datum)} onSchliessen={onSchliessen} klein>
      <div className="stapel">
        <p className="satz-unter">
          {wochentagName(t.datum)}. {beschreibung(t, heute, g.einst.kontoStart)}
        </p>
        {waehlbar && (
          <div className="chips umbrechend" role="group" aria-label="Tagestyp">
            {wahlen.map(([w, text]) => (
              <button key={w} type="button" className="chip" aria-pressed={aktuell === w} onClick={() => waehle(w)}>
                {text}
              </button>
            ))}
          </div>
        )}
        {fehler && <p className="fehler">{fehler}</p>}
        <div className="textknopf-reihe">
          <button type="button" className="textknopf" onClick={onAnsehen}>
            Tag ansehen
          </button>
          {waehlbar && (
            <button type="button" className="textknopf" onClick={() => onNachtragen('tagestyp')}>
              Mehrere Tage eintragen
            </button>
          )}
          {waehlbar && !t.gestempelt && t.datum <= heute && (
            <button type="button" className="textknopf" onClick={() => onNachtragen('arbeitszeit')}>
              Arbeitszeit nachtragen
            </button>
          )}
        </div>
      </div>
    </Blatt>
  );
}

/** Ein Satz zum Tag: was eingetragen ist und was er fürs Soll bedeutet. */
function beschreibung(t: TagesUebersicht, heute: string, kontoStart: string): string {
  const soll = formatDauer(t.sollMs);
  const name = tagesArtText(t);
  if (t.gestempelt) {
    const satz = `Du hast ${formatDauer(t.nettoMs)} Stunden gearbeitet.`;
    return t.urlaubTage === 0.5 && !t.halbFrei ? `${satz} Die andere Hälfte hast du Urlaub.` : satz;
  }
  if (t.typ === 'feiertag') return `${name} ist ein Feiertag.`;
  if (!t.arbeitstag) return 'An diesem Tag arbeitest du nicht.';
  if (t.typ === 'urlaub')
    return t.halbFrei
      ? `${t.feiertagName ?? 'Dieser Tag'} ist halb geschenkt, mit einem halben Urlaubstag hast du ganz frei.`
      : t.urlaubTage === 0.5
        ? `Ein halber Tag Urlaub, die andere Hälfte arbeitest du. Dein Soll sind ${soll} Stunden.`
        : 'Hier hast du Urlaub.';
  if (t.typ === 'krank') return 'Hier warst du krank.';
  if (t.typ === 'gleitzeit') return `Hier baust du Gleitzeit ab. Der Tag zählt mit ${soll} Stunden Soll.`;
  if (t.halbFrei) return `${t.feiertagName ?? 'Dieser Tag'} ist ein halber Arbeitstag, den halben Tag schenkt dir Diamant. Dein Soll sind ${soll} Stunden.`;
  if (t.datum < kontoStart) return 'Dieser Tag liegt vor dem Start deines Überstundenkontos.';
  if (t.ohneEintrag) return 'Für diesen Tag ist noch nichts eingetragen.';
  return t.datum === heute ? 'Heute ist noch nichts gestempelt.' : 'Ein normaler Arbeitstag.';
}
