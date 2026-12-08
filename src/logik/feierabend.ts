import type { Abschnitt, Sitzung, Ticket } from './typen';
import { aufMinute, formatUhrzeit } from './zeit';

const iso = (ms: number) => new Date(ms).toISOString();

/** Was sich ändert, wenn der Feierabend eines Tages auf eine Uhrzeit gesetzt wird. */
export interface FeierabendPlan {
  /** Der Feierabend, der wirklich gilt (fällt er in eine Pause: ihr Beginn). */
  ende: number;
  abschnitte: { alt: Abschnitt; neu?: Abschnitt }[];
  sitzungen: { alt: Sitzung; neu?: Sitzung }[];
  /** Tickets, die liefen oder in der Pause warteten: sie ruhen danach. */
  tickets: { alt: Ticket; neu: Ticket }[];
}

/**
 * Setzt den Feierabend eines Tages auf eine Uhrzeit, früher oder später: Die Arbeitszeit, in der er liegt,
 * endet dort; was danach kam, entfällt. Ticketzeiten werden mitgekürzt oder entfallen.
 * Fällt die Uhrzeit in eine Pause, gilt der Feierabend ab ihrem Beginn. Läuft die Arbeit noch, wird sie beendet.
 * Gibt eine Fehlermeldung als Text zurück, wenn es nicht geht.
 */
export function planeFeierabend(
  abschnitte: Abschnitt[],
  sitzungen: Sitzung[],
  tickets: Map<string, Ticket>,
  uhrzeit: number,
  jetzt: number,
): FeierabendPlan | string {
  const tag = [...abschnitte].sort((a, b) => a.start.localeCompare(b.start));
  const arbeit = tag.filter((a) => a.art === 'arbeit');
  if (arbeit.length === 0) return 'An diesem Tag gibt es keine Arbeitszeit.';
  let ende = aufMinute(uhrzeit);
  if (Number.isNaN(ende)) return 'Bitte gib eine Uhrzeit ein.';
  if (ende > jetzt) return 'Der Feierabend liegt in der Zukunft.';
  const erster = Date.parse(arbeit[0]!.start);
  if (ende <= erster) return `Der Feierabend muss nach deinem Arbeitsbeginn um ${formatUhrzeit(erster)} liegen.`;

  // Später als bisher: Die letzte Arbeitszeit wird verlängert, wenn danach nichts mehr kommt.
  const letzte = tag[tag.length - 1]!;
  const plan: FeierabendPlan = { ende, abschnitte: [], sitzungen: [], tickets: [] };
  if (letzte.art === 'arbeit' && letzte.ende !== null && ende > Date.parse(letzte.ende)) {
    plan.abschnitte.push({ alt: letzte, neu: { ...letzte, ende: iso(ende) } });
    return plan;
  }

  for (const a of tag) {
    const s = Date.parse(a.start);
    const e = a.ende ? Date.parse(a.ende) : jetzt;
    if (s >= ende) plan.abschnitte.push({ alt: a });
    else if (a.ende === null || e > ende) {
      if (a.art === 'arbeit') plan.abschnitte.push({ alt: a, neu: { ...a, ende: iso(ende) } });
      else {
        // In einer Pause: Feierabend ab ihrem Beginn, die Pause entfällt.
        plan.abschnitte.push({ alt: a });
        ende = s;
      }
    }
  }
  plan.ende = ende;

  const geaendert = new Set<string>();
  for (const s of sitzungen) {
    const st = Date.parse(s.start);
    const en = s.ende ? Date.parse(s.ende) : jetzt;
    if (ende - st < 60_000) plan.sitzungen.push({ alt: s });
    else if (s.ende === null || en > ende) plan.sitzungen.push({ alt: s, neu: { ...s, ende: iso(ende) } });
    else continue;
    if (s.ende === null) geaendert.add(s.ticketId);
  }
  for (const t of tickets.values()) {
    if ((t.status === 'offen' && geaendert.has(t.id)) || t.vorPauseAktiv) {
      plan.tickets.push({ alt: t, neu: { ...t, status: 'ruht', vorPauseAktiv: false } });
    }
  }
  return plan;
}

/** Der bisherige Feierabend des Tages, oder null, wenn die Arbeit noch läuft. */
export function bisherigesEnde(abschnitte: Abschnitt[]): number | null | undefined {
  const tag = [...abschnitte].sort((a, b) => a.start.localeCompare(b.start));
  const letzte = tag[tag.length - 1];
  if (!letzte) return undefined;
  return letzte.ende ? Date.parse(letzte.ende) : null;
}

/** Vorschlag: das Ende der letzten Leistung, wenn danach noch Arbeitszeit ohne Zuordnung kam. */
export function vorschlagFeierabend(abschnitte: Abschnitt[], sitzungen: Sitzung[], jetzt: number): number {
  const bisher = bisherigesEnde(abschnitte) ?? jetzt;
  const letzteLeistung = Math.max(0, ...sitzungen.map((s) => (s.ende ? Date.parse(s.ende) : jetzt)));
  return letzteLeistung > 0 && letzteLeistung < bisher ? letzteLeistung : bisher;
}
