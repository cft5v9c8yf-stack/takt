import type { Abschnitt, Einstellungen, Kategorie, Ort, Sitzung, Tag, TagTyp, Ticket } from './typen';
import { ERGEBNIS_TEXT } from './typen';
import { feiertag } from './feiertage';
import { sollRegel, dauer, tagesSoll } from './tag';
import { tageZwischen, wochentag, zeitpunkt } from './zeit';

export type AblaufEintrag =
  | { art: 'abschnitt'; start: number; dauerMs: number; laeuft: boolean; abschnitt: Abschnitt; titel: string }
  | {
      art: 'sitzung';
      start: number;
      dauerMs: number;
      laeuft: boolean;
      sitzung: Sitzung;
      ticket: Ticket;
      titel: string;
      intern: boolean;
    };

/**
 * Der Ablauf eines Tages: Arbeit, Pausen und Ticketzeiten nach Uhrzeit.
 * Ticketzeiten stehen nach der Arbeit, in der sie liegen.
 */
export function baueAblauf(
  abschnitte: Abschnitt[],
  sitzungen: Sitzung[],
  tickets: Map<string, Ticket>,
  kategorien: Kategorie[],
  jetzt: number,
): AblaufEintrag[] {
  const liste: AblaufEintrag[] = [];
  for (const a of abschnitte) {
    liste.push({
      art: 'abschnitt',
      start: Date.parse(a.start),
      dauerMs: dauer(a, jetzt),
      laeuft: a.ende === null,
      abschnitt: a,
      titel: a.art === 'arbeit' ? 'Arbeit' : 'Pause',
    });
  }
  for (const s of sitzungen) {
    const t = tickets.get(s.ticketId);
    if (!t) continue;
    const kategorie = kategorien.find((k) => k.id === t.kategorieId)?.name;
    const ergebnis = t.status === 'abgeschlossen' && t.ergebnis ? ERGEBNIS_TEXT[t.ergebnis] : null;
    const intern = t.art === 'intern';
    liste.push({
      art: 'sitzung',
      start: Date.parse(s.start),
      dauerMs: dauer(s, jetzt),
      laeuft: s.ende === null,
      sitzung: s,
      ticket: t,
      intern,
      titel: intern
        ? [kategorie ?? 'Interne Leistung', t.stichwort].filter(Boolean).join(' · ')
        : [`Ticket ${t.nummer}`, kategorie, t.stichwort, ergebnis].filter(Boolean).join(' · '),
    });
  }
  // Bei gleicher Startzeit zuerst die Arbeit, dann das Ticket darin.
  return liste.sort((a, b) => a.start - b.start || (a.art === 'abschnitt' ? -1 : 1));
}

export interface PauseEingabe {
  von: string;
  bis: string;
}

/**
 * Einen Arbeitstag nachtragen: Beginn, Ende und Pausen (Uhrzeiten „HH:MM“) werden zu
 * Abschnitten. Gibt die Abschnitte oder eine Fehlermeldung zurück.
 */
export function planeNachtrag(
  datum: string,
  beginn: string,
  ende: string,
  pausen: PauseEingabe[],
  neueId: () => string,
): { ok: true; abschnitte: Abschnitt[] } | { ok: false; fehler: string } {
  if (!beginn || !ende) return { ok: false, fehler: 'Bitte gib Beginn und Ende ein.' };
  const b = zeitpunkt(datum, beginn);
  const e = zeitpunkt(datum, ende);
  if (e <= b) return { ok: false, fehler: 'Das Ende muss nach dem Beginn liegen.' };
  const p = pausen
    .filter((x) => x.von || x.bis)
    .map((x) => ({ von: zeitpunkt(datum, x.von), bis: zeitpunkt(datum, x.bis), roh: x }))
    .sort((x, y) => x.von - y.von);
  for (const x of p) {
    if (!x.roh.von || !x.roh.bis) return { ok: false, fehler: 'Bitte gib für jede Pause Beginn und Ende ein.' };
    if (x.bis <= x.von) return { ok: false, fehler: 'Eine Pause muss nach ihrem Beginn enden.' };
    if (x.von <= b || x.bis >= e) return { ok: false, fehler: 'Pausen müssen zwischen Beginn und Ende liegen.' };
  }
  for (let i = 1; i < p.length; i++) {
    if (p[i]!.von < p[i - 1]!.bis) return { ok: false, fehler: 'Die Pausen überschneiden sich.' };
  }
  const iso = (ms: number) => new Date(ms).toISOString();
  const abschnitte: Abschnitt[] = [];
  let ab = b;
  for (const x of p) {
    if (x.von > ab) abschnitte.push({ id: neueId(), datum, art: 'arbeit', start: iso(ab), ende: iso(x.von) });
    abschnitte.push({ id: neueId(), datum, art: 'pause', start: iso(x.von), ende: iso(x.bis) });
    ab = x.bis;
  }
  abschnitte.push({ id: neueId(), datum, art: 'arbeit', start: iso(ab), ende: iso(e) });
  return { ok: true, abschnitte };
}

/**
 * Die Tage eines Zeitraums, an denen ein Tagestyp wie Urlaub gesetzt wird:
 * nur Arbeitstage nach der gültigen Regel, ohne Feiertage.
 */
export function tageFuerTyp(von: string, bis: string, typ: TagTyp, einst: Pick<Einstellungen, 'sollRegeln'>): string[] {
  if (bis < von) return [];
  const tage = tageZwischen(von, bis);
  if (tage.length === 1) return tage;
  return tage.filter(
    (d) => typ === 'arbeit' || (sollRegel(d, einst.sollRegeln).arbeitstage.includes(wochentag(d)) && !feiertag(d)),
  );
}

/**
 * Der Tag mit neuem Typ. „Halb“ gibt es nur bei Urlaub; der Ort bleibt erhalten und wird nur
 * bei einem Arbeitstag neu gesetzt. Notizen bleiben.
 */
export function tagMitTyp(alt: Tag | undefined, datum: string, typ: TagTyp, wahl: { halb?: boolean; ort?: Ort } = {}): Tag {
  const { halb: _halb, ...rest } = alt ?? { datum, typ, ort: null };
  const neu: Tag = { ...rest, datum, typ, ort: typ === 'arbeit' && wahl.ort ? wahl.ort : (alt?.ort ?? null) };
  if (typ === 'urlaub' && wahl.halb) neu.halb = true;
  return neu;
}

/** Wie viele Urlaubstage diese Tage als Urlaub verbrauchen (halbe Tage zählen ½). */
export function urlaubstage(
  daten: string[],
  halb: boolean,
  einst: Pick<Einstellungen, 'sollRegeln' | 'halbeFreieTage'>,
): number {
  return daten.reduce((n, d) => n + tagesSoll(d, { datum: d, typ: 'urlaub', ort: null, halb }, einst).urlaubTage, 0);
}

/** Uhrzeitbereich der Zeitleiste: mindestens 7:30–16:30, weiter, wenn der Tag weiter reicht. */
export function zeitleistenBereich(datum: string, zeiten: number[]): { von: number; bis: number } {
  const halbeStunde = 30 * 60_000;
  let von = zeitpunkt(datum, '07:30');
  let bis = zeitpunkt(datum, '16:30');
  for (const t of zeiten) {
    if (t < von) von = Math.floor(t / halbeStunde) * halbeStunde;
    if (t > bis) bis = Math.ceil(t / halbeStunde) * halbeStunde;
  }
  return { von, bis };
}

/** Ein geplanter Eintrag ins Änderungsprotokoll: angelegt (nur neu), gelöscht (nur alt) oder geändert. */
export type Plan =
  | { objekt: 'Abschnitt'; alt?: Abschnitt; neu?: Abschnitt }
  | { objekt: 'Sitzung'; alt?: Sitzung; neu?: Sitzung };

/**
 * Vergessene Pause nachtragen: Die Arbeitszeit, in der die Pause liegt, wird an der Pause
 * geteilt; Ticketzeiten in dieser Spanne werden ebenso gekürzt, geteilt oder entfernt.
 * Eine laufende Arbeit oder Ticketzeit läuft nach der Pause weiter.
 */
export function planePauseEinfuegen(
  abschnitte: Abschnitt[],
  sitzungen: Sitzung[],
  von: number,
  bis: number,
  jetzt: number,
  neueId: () => string,
): { ok: true; plan: Plan[] } | { ok: false; fehler: string } {
  if (!(bis > von)) return { ok: false, fehler: 'Die Pause muss nach ihrem Beginn enden.' };
  if (bis > jetzt) return { ok: false, fehler: 'Die Pause liegt in der Zukunft.' };
  const ende = (e: { ende: string | null }) => (e.ende ? Date.parse(e.ende) : jetzt);
  const a = abschnitte.find((x) => x.art === 'arbeit' && Date.parse(x.start) < von && ende(x) > bis);
  if (!a) {
    const drin = abschnitte.some((x) => x.art === 'arbeit' && Date.parse(x.start) <= von && ende(x) >= bis);
    return {
      ok: false,
      fehler: drin
        ? 'Die Pause muss nach dem Beginn und vor dem Ende der Arbeitszeit liegen.'
        : 'In dieser Zeit warst du nicht durchgehend eingestempelt.',
    };
  }
  const iso = (ms: number) => new Date(ms).toISOString();
  const plan: Plan[] = [
    { objekt: 'Abschnitt', alt: a, neu: { ...a, ende: iso(von) } },
    { objekt: 'Abschnitt', neu: { id: neueId(), datum: a.datum, art: 'pause', start: iso(von), ende: iso(bis) } },
    { objekt: 'Abschnitt', neu: { id: neueId(), datum: a.datum, art: 'arbeit', start: iso(bis), ende: a.ende } },
  ];
  for (const s of sitzungen) {
    const s0 = Date.parse(s.start);
    const s1 = ende(s);
    if (s1 <= von || s0 >= bis) continue; // berührt die Pause nicht
    if (s0 >= von && s1 <= bis && s.ende !== null) plan.push({ objekt: 'Sitzung', alt: s }); // ganz in der Pause
    else if (s0 < von && (s1 > bis || s.ende === null)) {
      plan.push({ objekt: 'Sitzung', alt: s, neu: { ...s, ende: iso(von) } });
      plan.push({ objekt: 'Sitzung', neu: { id: neueId(), ticketId: s.ticketId, start: iso(bis), ende: s.ende } });
    } else if (s0 < von) plan.push({ objekt: 'Sitzung', alt: s, neu: { ...s, ende: iso(von) } });
    else plan.push({ objekt: 'Sitzung', alt: s, neu: { ...s, start: iso(bis) } });
  }
  return { ok: true, plan };
}
