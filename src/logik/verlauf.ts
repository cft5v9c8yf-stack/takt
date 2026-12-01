import type { Abschnitt, Einstellungen, Kategorie, Sitzung, TagTyp, Ticket } from './typen';
import { ERGEBNIS_TEXT } from './typen';
import { feiertag } from './feiertage';
import { sollRegel, dauer } from './tag';
import { tageZwischen, wochentag, zeitpunkt } from './zeit';

export type AblaufEintrag =
  | { art: 'abschnitt'; start: number; dauerMs: number; laeuft: boolean; abschnitt: Abschnitt; titel: string }
  | { art: 'sitzung'; start: number; dauerMs: number; laeuft: boolean; sitzung: Sitzung; ticket: Ticket; titel: string };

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
    liste.push({
      art: 'sitzung',
      start: Date.parse(s.start),
      dauerMs: dauer(s, jetzt),
      laeuft: s.ende === null,
      sitzung: s,
      ticket: t,
      titel: [`Ticket ${t.nummer}`, kategorie, t.stichwort, ergebnis].filter(Boolean).join(' · '),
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
