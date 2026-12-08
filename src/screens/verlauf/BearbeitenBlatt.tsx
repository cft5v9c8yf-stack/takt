import { useMemo, useState } from 'react';
import { useStempel } from '../../app/Stempel';
import { korrigiere, umkehren, type Korrektur } from '../../daten/aktionen';
import { db } from '../../daten/db';
import type { Grunddaten } from '../../daten/hooks';
import { pruefeAbschnitt, pruefeSitzung, ticketzeitenAnpassen } from '../../logik/pruefung';
import type { Abschnitt, Ergebnis, Sitzung, Ticket } from '../../logik/typen';
import type { AblaufEintrag } from '../../logik/verlauf';
import { datumVon, formatDauer, formatUhrzeit, uhrzeitFeld, zeitpunkt } from '../../logik/zeit';
import { Blatt } from '../../ui/Blatt';
import { istIntern, kategorienFuer, leistungsartenSortiert, umbruchName, taetigkeitName } from '../../logik/taetigkeit';
import { ZeitFeld } from '../../ui/Felder';

const iso = (ms: number) => new Date(ms).toISOString();

/** Neue Zeit auf dem Tag der alten (ein Ende nach Mitternacht bleibt am Folgetag). */
function neueZeit(altIso: string, uhrzeit: string): number {
  return zeitpunkt(datumVon(Date.parse(altIso)), uhrzeit);
}

type ErgebnisWahl = Ergebnis | 'offen';

/**
 * Bearbeiten-Blatt für einen Eintrag im Ablauf: Beginn und Ende; bei Tickets auch Nummer,
 * Kategorie, Stichwort und Ergebnis. Jede Änderung steht im Änderungsprotokoll.
 */
export function BearbeitenBlatt({
  g,
  eintrag,
  sitzungenDesTages,
  tickets,
  onSchliessen,
}: {
  g: Grunddaten;
  eintrag: AblaufEintrag;
  sitzungenDesTages: Sitzung[];
  /** Tickets des Tages, für die Namen der Ticketzeiten. */
  tickets?: Map<string, Ticket>;
  onSchliessen: () => void;
}) {
  const { melden } = useStempel();
  const roh: Abschnitt | Sitzung = eintrag.art === 'abschnitt' ? eintrag.abschnitt : eintrag.sitzung;
  const ticket: Ticket | null = eintrag.art === 'sitzung' ? eintrag.ticket : null;

  const [beginn, setBeginn] = useState(uhrzeitFeld(Date.parse(roh.start)));
  const [ende, setEnde] = useState(roh.ende ? uhrzeitFeld(Date.parse(roh.ende)) : '');
  const [nummer, setNummer] = useState(ticket?.nummer ?? '');
  const [kategorieId, setKategorieId] = useState<string | null>(ticket?.kategorieId ?? null);
  const [stichwort, setStichwort] = useState(ticket?.stichwort ?? '');
  const [ergebnis, setErgebnis] = useState<ErgebnisWahl>(
    ticket?.status === 'abgeschlossen' && ticket.ergebnis ? ticket.ergebnis : 'offen',
  );
  const [fehler, setFehler] = useState<string | null>(null);
  const laeuft = roh.ende === null;

  // Beim Tippen mitrechnen: Dauer und was mit den Ticketzeiten geschieht.
  const fertig = (u: string) => /^\d{1,2}:\d{2}$/.test(u);
  const vorschau = useMemo(() => {
    if (!fertig(beginn) || (!laeuft && !fertig(ende))) return null;
    const start = neueZeit(roh.start, beginn);
    const bis = laeuft ? Date.now() : neueZeit(roh.ende!, ende);
    if (!(bis > start)) return null;
    const anpassung =
      eintrag.art === 'abschnitt' && !laeuft
        ? ticketzeitenAnpassen(
            eintrag.abschnitt,
            { ...eintrag.abschnitt, start: iso(start), ende: iso(bis) },
            sitzungenDesTages,
            Date.now(),
          )
        : null;
    return { dauer: bis - start, anpassung };
  }, [beginn, ende, laeuft, roh, eintrag, sitzungenDesTages]);
  const nameVon = (s: Sitzung) => {
    const t = tickets?.get(s.ticketId);
    return t ? taetigkeitName(t, g.kategorien) : 'Ticket';
  };

  const intern = !!ticket && istIntern(ticket);
  const titel =
    eintrag.art === 'sitzung'
      ? taetigkeitName(eintrag.ticket, g.kategorien)
      : eintrag.abschnitt.art === 'arbeit'
        ? 'Arbeitszeit'
        : 'Pause';

  const speichern = async () => {
    const jetzt = Date.now();
    // Ein geleertes Zeitfeld (iPhone: „Löschen“ im Zeitwähler) ergibt keine Zeit.
    if (!beginn) return setFehler('Bitte gib einen Beginn ein.');
    if (!laeuft && !ende) return setFehler('Bitte gib ein Ende ein.');
    const start = iso(neueZeit(roh.start, beginn));
    const endeIso = laeuft ? null : iso(neueZeit(roh.ende!, ende));
    const korrekturen: Korrektur[] = [];

    if (eintrag.art === 'abschnitt') {
      const neu: Abschnitt = { ...eintrag.abschnitt, start, ende: endeIso };
      // Eine kürzere Arbeitszeit nimmt ihre Ticketzeiten mit.
      const { gekuerzt, entfallen } = ticketzeitenAnpassen(eintrag.abschnitt, neu, sitzungenDesTages, jetzt);
      const weg = new Set(entfallen.map((s) => s.id));
      const danach = sitzungenDesTages
        .filter((s) => !weg.has(s.id))
        .map((s) => gekuerzt.find((x) => x.alt.id === s.id)?.neu ?? s);
      const f = pruefeAbschnitt(neu, g.abschnitte, danach, jetzt);
      if (f) return setFehler(f);
      korrekturen.push({ objekt: 'Abschnitt', alt: eintrag.abschnitt, neu });
      for (const x of gekuerzt) korrekturen.push({ objekt: 'Sitzung', alt: x.alt, neu: x.neu });
      for (const s of entfallen) korrekturen.push(...(await sitzungLoeschen(s)));
    } else {
      const neu: Sitzung = { ...eintrag.sitzung, start, ende: endeIso };
      const f = pruefeSitzung(neu, sitzungenDesTages, g.abschnitte, jetzt);
      if (f) return setFehler(f);
      korrekturen.push({ objekt: 'Sitzung', alt: eintrag.sitzung, neu });

      const n = intern ? eintrag.ticket.nummer : nummer.trim();
      if (!n) return setFehler('Bitte gib eine Ticketnummer ein.');
      if (n !== eintrag.ticket.nummer) {
        const andere = await db.tickets.where('nummer').equals(n).first();
        if (andere && andere.id !== eintrag.ticket.id) return setFehler(`Die Nummer ${n} gehört schon zu einem anderen Ticket.`);
      }
      const t: Ticket = { ...eintrag.ticket, nummer: n };
      if (kategorieId) t.kategorieId = kategorieId;
      else delete t.kategorieId;
      if (stichwort.trim()) t.stichwort = stichwort.trim();
      else delete t.stichwort;
      if (intern) {
        // Interne Leistung hat kein Ergebnis; ihr Stand bleibt.
      } else if (ergebnis === 'offen') {
        // Läuft das Ticket gerade, bleibt es offen; sonst ruht es.
        if (t.status === 'abgeschlossen') t.status = 'ruht';
        t.ergebnis = null;
      } else {
        t.status = laeuft ? t.status : 'abgeschlossen';
        t.ergebnis = laeuft ? null : ergebnis;
      }
      korrekturen.push({ objekt: 'Ticket', alt: eintrag.ticket, neu: t });
    }
    try {
      await korrigiere(korrekturen, jetzt);
      melden('Gespeichert. Die Änderung steht im Protokoll.');
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht speichern.');
    }
  };

  // Löschen ohne Rückfrage, dafür mit „Rückgängig“ in der Leiste wie beim Wischen.
  const loeschen = async () => {
    try {
      const korrekturen = await loeschKorrekturen(eintrag, sitzungenDesTages);
      await korrigiere(korrekturen);
      melden(`${titel} gelöscht.`, () => korrigiere(umkehren(korrekturen)));
      onSchliessen();
    } catch (e) {
      console.error(e);
      setFehler('Das ließ sich nicht löschen.');
    }
  };

  const ergebnisse: [ErgebnisWahl, string][] = [
    ['offen', 'noch offen'],
    ['geloest', 'gelöst'],
    ['weitergeleitet', 'weitergeleitet'],
    ['wartet', 'wartet auf Kunde'],
  ];

  return (
    <Blatt titel={titel} onSchliessen={onSchliessen}>
      <div className="stapel">
        <div className="zeitpaar">
          <label className="feld">
            <span>Beginn</span>
            <ZeitFeld className="eingabe zeit-gross" value={beginn} onChange={setBeginn} />
          </label>
          <label className="feld">
            <span>Ende</span>
            {laeuft ? (
              <span className="eingabe zeit-gross laeuft">läuft</span>
            ) : (
              <ZeitFeld className="eingabe zeit-gross" value={ende} onChange={setEnde} />
            )}
          </label>
        </div>
        <p className="bearbeiten-dauer">
          <span className="neben">{laeuft ? 'Dauer bisher' : 'Dauer'}</span>
          <span className="zahl">{formatDauer(vorschau?.dauer ?? eintrag.dauerMs)}</span>
        </p>
        {vorschau?.anpassung && (vorschau.anpassung.gekuerzt.length > 0 || vorschau.anpassung.entfallen.length > 0) && (
          <div className="bearbeiten-folgen" role="status">
            <p>Die Ticketzeiten gehen mit:</p>
            <ul>
              {vorschau.anpassung.gekuerzt.map((x) => (
                <li key={x.alt.id}>
                  {nameVon(x.alt)} {x.neu.ende !== x.alt.ende ? `endet dann um ${formatUhrzeit(Date.parse(x.neu.ende!))}` : `beginnt dann um ${formatUhrzeit(Date.parse(x.neu.start))}`}.
                </li>
              ))}
              {vorschau.anpassung.entfallen.map((x) => (
                <li key={x.id}>
                  {nameVon(x)} um {formatUhrzeit(Date.parse(x.start))} fällt dann weg.
                </li>
              ))}
            </ul>
          </div>
        )}

        {ticket && (
          <>
            {!intern && (
              <label className="feld">
                <span>Ticketnummer</span>
                <input className="eingabe zahl" inputMode="numeric" value={nummer} onChange={(e) => setNummer(e.target.value)} />
              </label>
            )}
            <div>
              <p className="abschnitt-titel">{intern ? 'Art der Leistung' : 'Kategorie'}</p>
              <div className={intern ? 'wahl-raster' : 'chips umbrechend'} role="group" aria-label={intern ? 'Art der Leistung' : 'Kategorie'}>
                {(intern ? leistungsartenSortiert(g.kategorien) : kategorienFuer(g.kategorien, 'ticket'))
                  .filter((k) => !k.archiviert || k.id === kategorieId)
                  .map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      className={intern ? 'wahl' : 'chip'}
                      aria-pressed={kategorieId === k.id}
                      onClick={() => setKategorieId(kategorieId === k.id ? null : k.id)}
                    >
                      {intern ? umbruchName(k.name) : k.name}
                    </button>
                  ))}
              </div>
            </div>
            <label className="feld">
              <span>Stichwort</span>
              <input className="eingabe" value={stichwort} maxLength={60} onChange={(e) => setStichwort(e.target.value)} />
            </label>
            {!laeuft && !intern && (
              <div>
                <p className="abschnitt-titel">Ergebnis</p>
                <div className="chips umbrechend" role="group" aria-label="Ergebnis">
                  {ergebnisse.map(([w, text]) => (
                    <button key={w} type="button" className="chip" aria-pressed={ergebnis === w} onClick={() => setErgebnis(w)}>
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {fehler && (
          <p className="fehler" role="alert">
            {fehler}
          </p>
        )}
        <button type="button" className="knopf knopf-haupt" onClick={speichern}>
          Änderung speichern
        </button>

        {laeuft ? (
          <p className="neben klein">Ein laufender Eintrag lässt sich nicht löschen. Beende ihn zuerst auf „Jetzt“.</p>
        ) : (
          <button type="button" className="textknopf warnung" onClick={loeschen}>
            {eintrag.art === 'abschnitt' && eintrag.abschnitt.art === 'arbeit' ? 'Arbeitszeit mit Ticketzeiten löschen' : 'Eintrag löschen'}
          </button>
        )}
      </div>
    </Blatt>
  );
}

/** Was beim Löschen eines Eintrags im Ablauf mitgeht. */
export async function loeschKorrekturen(eintrag: AblaufEintrag, sitzungenDesTages: Sitzung[]): Promise<Korrektur[]> {
  const korrekturen: Korrektur[] = [];
  if (eintrag.art === 'abschnitt') {
    korrekturen.push({ objekt: 'Abschnitt', alt: eintrag.abschnitt });
    if (eintrag.abschnitt.art === 'arbeit') {
      // Ticketzeiten in dieser Arbeitszeit gehen mit, sonst lägen sie außerhalb der Arbeit.
      const s0 = Date.parse(eintrag.abschnitt.start);
      const e0 = Date.parse(eintrag.abschnitt.ende!);
      const drin = sitzungenDesTages.filter((s) => Date.parse(s.start) >= s0 && Date.parse(s.start) < e0);
      for (const s of drin) korrekturen.push(...(await sitzungLoeschen(s)));
    }
  } else {
    korrekturen.push(...(await sitzungLoeschen(eintrag.sitzung)));
  }
  return korrekturen;
}

/** Eine Ticketzeit löschen; hat das Ticket danach keine Zeit mehr, geht es mit. */
export async function sitzungLoeschen(s: Sitzung): Promise<Korrektur[]> {
  const k: Korrektur[] = [{ objekt: 'Sitzung', alt: s }];
  const andere = await db.sitzungen.where('ticketId').equals(s.ticketId).count();
  if (andere <= 1) {
    const t = await db.tickets.get(s.ticketId);
    if (t) k.push({ objekt: 'Ticket', alt: t });
  }
  return k;
}
