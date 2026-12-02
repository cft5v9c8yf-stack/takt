import { dauer } from './tag';
import type { Abschnitt, Sitzung } from './typen';
import { MIN } from './zeit';

/**
 * Eine Dauer aus der Eingabe: „30“ sind 30 Minuten, „90“ sind 90 Minuten,
 * „1:15“ ist eine Stunde und 15 Minuten, „1,5“ sind anderthalb Stunden.
 * Null, wenn nichts Sinnvolles dasteht.
 */
export function leseDauer(roh: string): number | null {
  const t = roh.trim();
  let min: number;
  if (/^\d{1,3}$/.test(t)) min = Number(t);
  else if (/^\d{0,2}[,.]\d{1,2}$/.test(t)) min = Math.round(Number(t.replace(',', '.')) * 60);
  else {
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(t);
    if (!m) return null;
    min = Number(m[1]) * 60 + Number(m[2]);
  }
  return min > 0 && min <= 12 * 60 ? min : null;
}

/**
 * Wohin eine eingetragene Leistung gehört: so spät wie möglich, aber nicht nach jetzt, ganz in
 * einer Arbeitszeit und ohne andere Ticketzeiten zu überschneiden. Läuft gerade ein Ticket,
 * kommt sie davor. Null, wenn heute keine freie Arbeitszeit dieser Länge da ist.
 */
export function platzFuerLeistung(
  minuten: number,
  abschnitte: Abschnitt[],
  sitzungen: Sitzung[],
  jetzt: number,
): { start: number; ende: number } | null {
  const laenge = minuten * MIN;
  const bisJetzt = Math.floor(jetzt / MIN) * MIN;
  const belegt = sitzungen.map((s) => ({ von: Date.parse(s.start), bis: Date.parse(s.start) + dauer(s, jetzt) }));
  const arbeit = abschnitte
    .filter((a) => a.art === 'arbeit')
    .map((a) => ({ von: Date.parse(a.start), bis: Math.min(Date.parse(a.start) + dauer(a, jetzt), bisJetzt) }))
    .sort((a, b) => b.von - a.von);
  for (const a of arbeit) {
    let ende = a.bis;
    for (;;) {
      const start = ende - laenge;
      if (start < a.von) break;
      const im = belegt.filter((b) => b.von < ende && b.bis > start);
      if (im.length === 0) return { start, ende };
      ende = Math.min(...im.map((b) => b.von));
    }
  }
  return null;
}
