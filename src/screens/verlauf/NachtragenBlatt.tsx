import { useState } from 'react';
import { useStempel } from '../../app/Stempel';
import { korrigiere, speichereEinstellungen, type Korrektur } from '../../daten/aktionen';
import { db, neueId } from '../../daten/db';
import type { Grunddaten } from '../../daten/hooks';
import { pruefeAbschnitt } from '../../logik/pruefung';
import type { Ort, Tag, TagTyp } from '../../logik/typen';
import { tagesSoll } from '../../logik/tag';
import { planeNachtrag, planePauseEinfuegen, tageFuerTyp, tagMitTyp, urlaubstage, type PauseEingabe } from '../../logik/verlauf';
import { datumVon, formatTage, kurzesDatum, plusTage, wochentag, zeitpunkt } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { IconSchliessen } from '../../ui/Icons';

export type NachtragArt = 'arbeitszeit' | 'pause' | 'tagestyp';

/** Die Wahl im Blatt: ein Tagestyp oder ein halber Urlaubstag. */
type Wahl = TagTyp | 'urlaub-halb';

const TYPEN: [Wahl, string][] = [
  ['arbeit', 'Arbeitstag'],
  ['urlaub', 'Urlaub'],
  ['urlaub-halb', '½ Urlaub'],
  ['krank', 'krank'],
  ['gleitzeit', 'Gleitzeit-Abbau'],
  ['feiertag', 'Feiertag'],
];

/**
 * Nachtragen: Arbeitszeit mit Pausen und Ort, eine vergessene Pause, oder einen Tagestyp
 * (Urlaub und krank auch für einen Zeitraum). Alles steht im Änderungsprotokoll.
 */
export function NachtragenBlatt({
  g,
  datum: startDatum,
  art: startArt,
  onSchliessen,
}: {
  g: Grunddaten;
  datum: string;
  art: NachtragArt;
  onSchliessen: () => void;
}) {
  const { melden } = useStempel();
  const heute = datumVon(Date.now());
  const [art, setArt] = useState<NachtragArt>(startArt);
  // Urlaub, krank usw. auch im Voraus, Arbeitszeit nur bis heute.
  const start = startDatum > heute && startArt !== 'tagestyp' ? heute : startDatum;
  const [datum, setDatum] = useState(start);
  const [bis, setBis] = useState(start);
  const tagVorher = g.tage.find((t) => t.datum === datum);
  const [wahl, setWahl] = useState<Wahl>(
    tagVorher?.typ === 'urlaub' && tagVorher.halb
      ? 'urlaub-halb'
      : tagVorher?.typ && tagVorher.typ !== 'arbeit'
        ? tagVorher.typ
        : startArt === 'tagestyp'
          ? 'urlaub'
          : 'arbeit',
  );
  const typ: TagTyp = wahl === 'urlaub-halb' ? 'urlaub' : wahl;
  const halb = wahl === 'urlaub-halb';
  // Am 24.12. und 31.12. ist Urlaub ohnehin ein halber Tag.
  const halbFrei = tagesSoll(datum || heute, undefined, g.einst).halbFrei;
  const [ort, setOrt] = useState<Ort>(tagVorher?.ort ?? g.einst.ortJeWochentag[wochentag(datum)] ?? 'homeoffice');
  const [beginn, setBeginn] = useState('08:00');
  const [ende, setEnde] = useState('16:30');
  const [pausen, setPausen] = useState<PauseEingabe[]>([{ von: '12:00', bis: '12:30' }]);
  const [pauseVon, setPauseVon] = useState('12:00');
  const [pauseBis, setPauseBis] = useState('12:30');
  const [kontoFrueher, setKontoFrueher] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  const zeitraum = art === 'tagestyp' && (wahl === 'urlaub' || wahl === 'krank');
  const frueheste = zeitraum && bis < datum ? bis : datum;
  const vorKonto = art !== 'pause' && frueheste < g.einst.kontoStart;

  const speichern = async () => {
    setFehler(null);
    if (!datum) return setFehler('Wähle einen Tag.');
    // Arbeitszeit und Pausen nur bis heute; Urlaub, krank usw. auch im Voraus.
    if (art !== 'tagestyp' && datum > heute) return setFehler('Arbeitszeit trägst du nur bis heute ein.');
    const jetzt = Date.now();
    const korrekturen: Korrektur[] = [];
    let meldung: string;

    if (art === 'pause') {
      if (!pauseVon || !pauseBis) return setFehler('Bitte gib Beginn und Ende der Pause ein.');
      const sitzungen = await db.sitzungen
        .where('start')
        .between(new Date(zeitpunkt(plusTage(datum, -1))).toISOString(), new Date(zeitpunkt(plusTage(datum, 2))).toISOString())
        .toArray();
      const plan = planePauseEinfuegen(
        g.abschnitte.filter((a) => a.datum === datum),
        sitzungen,
        zeitpunkt(datum, pauseVon),
        zeitpunkt(datum, pauseBis),
        jetzt,
        neueId,
      );
      if (!plan.ok) return setFehler(plan.fehler);
      korrekturen.push(...plan.plan);
      meldung = `Pause von ${pauseVon.replace(/^0/, '')} bis ${pauseBis.replace(/^0/, '')} eingetragen.`;
    } else if (art === 'arbeitszeit') {
      const plan = planeNachtrag(datum, beginn, ende, pausen, neueId);
      if (!plan.ok) return setFehler(plan.fehler);
      const vorhanden = g.abschnitte.filter((a) => a.datum === datum);
      const geprueft = [...g.abschnitte];
      for (const a of plan.abschnitte) {
        const f = pruefeAbschnitt(a, geprueft, [], jetzt);
        if (f) return setFehler(vorhanden.length > 0 ? `An diesem Tag gibt es schon Einträge. ${f}` : f);
        geprueft.push(a);
      }
      for (const a of plan.abschnitte) korrekturen.push({ objekt: 'Abschnitt', neu: a });
      const tagNeu: Tag = { ...(tagVorher ?? { datum }), datum, typ: 'arbeit', ort };
      korrekturen.push({ objekt: 'Tag', alt: tagVorher, neu: tagNeu });
      meldung = `Arbeitszeit am ${kurzesDatum(datum)} eingetragen.`;
    } else {
      const von = datum;
      const bisDatum = zeitraum ? bis : datum;
      if (bisDatum < von) return setFehler('Das Ende des Zeitraums liegt vor dem Anfang.');
      const tage = tageFuerTyp(von, bisDatum, typ, g.einst);
      if (tage.length === 0) return setFehler('In diesem Zeitraum liegt kein Arbeitstag.');
      for (const d of tage) {
        const alt = g.tage.find((t) => t.datum === d);
        korrekturen.push({ objekt: 'Tag', alt, neu: tagMitTyp(alt, d, typ, { halb, ort }) });
      }
      const name = TYPEN.find(([t]) => t === wahl)![1];
      const verbraucht = typ === 'urlaub' ? urlaubstage(tage, halb, g.einst) : tage.length;
      meldung =
        tage.length === 1
          ? `${kurzesDatum(von)} ist jetzt als ${name} eingetragen.`
          : verbraucht !== tage.length
            ? `${tage.length} Tage als ${name} eingetragen, das sind ${formatTage(verbraucht)} Urlaub.`
            : `${tage.length} Tage als ${name} eingetragen.`;
    }

    try {
      await korrigiere(korrekturen, jetzt);
      if (vorKonto && kontoFrueher) await speichereEinstellungen({ kontoStart: frueheste });
      melden(meldung);
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  return (
    <Blatt titel="Nachtragen" onSchliessen={onSchliessen}>
      <div className="stapel">
        <div className="umschalter" role="group" aria-label="Was nachtragen">
          <button type="button" aria-pressed={art === 'arbeitszeit'} onClick={() => setArt('arbeitszeit')}>
            Arbeitszeit
          </button>
          <button type="button" aria-pressed={art === 'pause'} onClick={() => setArt('pause')}>
            Pause
          </button>
          <button type="button" aria-pressed={art === 'tagestyp'} onClick={() => setArt('tagestyp')}>
            Urlaub, krank
          </button>
        </div>

        <div className={zeitraum ? 'zeitpaar' : undefined}>
          <label className="feld">
            <span>{zeitraum ? 'Von' : 'Tag'}</span>
            <input
              className="eingabe"
              type="date"
              value={datum}
              max={art === 'tagestyp' ? undefined : heute}
              onChange={(e) => {
                setDatum(e.target.value);
                if (bis < e.target.value) setBis(e.target.value);
              }}
            />
          </label>
          {zeitraum && (
            <label className="feld">
              <span>Bis</span>
              <input className="eingabe" type="date" value={bis} min={datum} onChange={(e) => setBis(e.target.value)} />
            </label>
          )}
        </div>

        {art === 'tagestyp' && (
          <div className="chips umbrechend" role="group" aria-label="Tagestyp">
            {TYPEN.filter(([t]) => t !== 'urlaub-halb' || !halbFrei).map(([t, text]) => (
              <button key={t} type="button" className="chip" aria-pressed={wahl === t} onClick={() => setWahl(t)}>
                {text}
              </button>
            ))}
          </div>
        )}
        {art === 'tagestyp' && halbFrei && !zeitraum && (
          <p className="neben klein">Den halben Tag schenkt dir Diamant. Urlaub zählt hier nur als halber Tag.</p>
        )}
        {art === 'tagestyp' && wahl === 'urlaub-halb' && (
          <p className="neben klein">Die andere Hälfte arbeitest du, dein Soll ist an diesem Tag halb so lang.</p>
        )}
        {zeitraum && <p className="neben klein">Eingetragen werden nur Arbeitstage, Wochenenden und Feiertage bleiben frei.</p>}

        {(art === 'arbeitszeit' || typ === 'arbeit') && (
          <div className="umschalter" role="group" aria-label="Arbeitsort">
            {(['homeoffice', 'buero'] as const).map((o) => (
              <button key={o} type="button" aria-pressed={ort === o} onClick={() => setOrt(o)}>
                {o === 'homeoffice' ? 'Homeoffice' : 'Büro'}
              </button>
            ))}
          </div>
        )}

        {art === 'pause' && (
          <>
            <div className="zeitpaar">
              <label className="feld">
                <span>Pause von</span>
                <input className="eingabe zeit-gross" type="time" value={pauseVon} onChange={(e) => setPauseVon(e.target.value)} />
              </label>
              <label className="feld">
                <span>bis</span>
                <input className="eingabe zeit-gross" type="time" value={pauseBis} onChange={(e) => setPauseBis(e.target.value)} />
              </label>
            </div>
            <p className="neben klein">
              Die Arbeitszeit wird an der Pause geteilt. Lief in der Zeit ein Ticket, wird seine Zeit genauso gekürzt.
            </p>
          </>
        )}

        {art === 'arbeitszeit' && (
          <>
            <div className="zeitpaar">
              <label className="feld">
                <span>Beginn</span>
                <input className="eingabe zeit-gross" type="time" value={beginn} onChange={(e) => setBeginn(e.target.value)} />
              </label>
              <label className="feld">
                <span>Ende</span>
                <input className="eingabe zeit-gross" type="time" value={ende} onChange={(e) => setEnde(e.target.value)} />
              </label>
            </div>
            {pausen.map((p, i) => (
              <div key={i} className="zeitpaar pause-zeile">
                <label className="feld">
                  <span>Pause von</span>
                  <input
                    className="eingabe"
                    type="time"
                    value={p.von}
                    onChange={(e) => setPausen(pausen.map((x, j) => (j === i ? { ...x, von: e.target.value } : x)))}
                  />
                </label>
                <label className="feld">
                  <span>bis</span>
                  <input
                    className="eingabe"
                    type="time"
                    value={p.bis}
                    onChange={(e) => setPausen(pausen.map((x, j) => (j === i ? { ...x, bis: e.target.value } : x)))}
                  />
                </label>
                <button
                  type="button"
                  className="icon-knopf"
                  aria-label="Diese Pause entfernen"
                  onClick={() => setPausen(pausen.filter((_, j) => j !== i))}
                >
                  <IconSchliessen />
                </button>
              </div>
            ))}
            <button type="button" className="textknopf links" onClick={() => setPausen([...pausen, { von: '', bis: '' }])}>
              + Pause hinzufügen
            </button>
          </>
        )}

        {vorKonto && (
          <label className="haken">
            <input type="checkbox" checked={kontoFrueher} onChange={(e) => setKontoFrueher(e.target.checked)} />
            <span>
              Dein Überstundenkonto beginnt am {kurzesDatum(g.einst.kontoStart)}. Soll es schon am {kurzesDatum(frueheste)}{' '}
              beginnen? Dann zählen alle Arbeitstage ab da, und Tage ohne Eintrag fehlen dir im Konto.
            </span>
          </label>
        )}

        {fehler && (
          <p className="fehler" role="alert">
            {fehler}
          </p>
        )}
        <button type="button" className="knopf knopf-haupt" onClick={speichern}>
          {art === 'arbeitszeit' ? 'Arbeitszeit eintragen' : art === 'pause' ? 'Pause eintragen' : 'Tag eintragen'}
        </button>
      </div>
    </Blatt>
  );
}
