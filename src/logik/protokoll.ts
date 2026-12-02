import type { Abschnitt, Aenderung, Kategorie, Sitzung, Ticket } from './typen';
import { ERGEBNIS_TEXT, ORT_TEXT } from './typen';
import { TYP_TEXT } from './tag';
import { datumVon, formatUhrzeit, kurzesDatum } from './zeit';

const FELD: Record<string, string> = {
  start: 'Beginn',
  ende: 'Ende',
  typ: 'Tagestyp',
  ort: 'Ort',
  notiz: 'Notiz',
  nummer: 'Nummer',
  kategorieId: 'Kategorie',
  stichwort: 'Stichwort',
  status: 'Status',
  ergebnis: 'Ergebnis',
  vorPauseAktiv: 'vor der Pause aktiv',
  art: 'Art',
};

const STATUS: Record<string, string> = { offen: 'läuft', ruht: 'ruht', abgeschlossen: 'abgeschlossen' };

export interface Kontext {
  tickets: Map<string, Ticket>;
  kategorien: Kategorie[];
  /** Heutiger Stand, um geänderte Einträge zu benennen. */
  abschnitte?: Map<string, Abschnitt>;
  sitzungen?: Map<string, Sitzung>;
}

const zeitText = (iso: string) => {
  const ms = Date.parse(iso);
  return `${kurzesDatum(datumVon(ms)).slice(0, 6)} ${formatUhrzeit(ms)}`;
};

/** Ein Wert lesbar: Zeiten als „01.12. 7:45“, Typen und Orte als Wort, leer als „–“. */
export function wertText(feld: string, wert: unknown, k: Kontext): string {
  if (wert === null || wert === undefined || wert === '') return '–';
  if ((feld === 'start' || feld === 'ende') && typeof wert === 'string') return zeitText(wert);
  if (feld === 'typ' && typeof wert === 'string') return TYP_TEXT[wert as keyof typeof TYP_TEXT] ?? wert;
  if (feld === 'ort' && typeof wert === 'string') return ORT_TEXT[wert as keyof typeof ORT_TEXT] ?? wert;
  if (feld === 'ergebnis' && typeof wert === 'string') return ERGEBNIS_TEXT[wert as keyof typeof ERGEBNIS_TEXT] ?? wert;
  if (feld === 'status' && typeof wert === 'string') return STATUS[wert] ?? wert;
  if (feld === 'kategorieId' && typeof wert === 'string') return k.kategorien.find((x) => x.id === wert)?.name ?? 'gelöschte Kategorie';
  if (typeof wert === 'boolean') return wert ? 'ja' : 'nein';
  return String(wert);
}

/** Was betroffen ist: „Arbeitszeit am 01.12.2026“, „Ticket 48190“, „Tag 23.11.2026“. */
export function objektText(a: Aenderung, k: Kontext): string {
  const o = (a.neu ?? a.alt) as Record<string, unknown> | null;
  const quelle = (
    a.feld === 'angelegt'
      ? a.neu
      : a.feld === 'gelöscht'
        ? a.alt
        : a.objekt === 'Abschnitt'
          ? (k.abschnitte?.get(a.objektId) ?? null)
          : a.objekt === 'Sitzung'
            ? (k.sitzungen?.get(a.objektId) ?? null)
            : null
  ) as Record<string, unknown> | null;
  switch (a.objekt) {
    case 'Tag':
      return `Tag ${kurzesDatum(a.objektId)}`;
    case 'Abschnitt': {
      const datum = typeof quelle?.datum === 'string' ? quelle.datum : null;
      const art = quelle?.art === 'pause' ? 'Pause' : quelle?.art === 'arbeit' ? 'Arbeitszeit' : 'Zeitabschnitt';
      return datum ? `${art} am ${kurzesDatum(datum)}` : art;
    }
    case 'Ticket': {
      const t = (quelle as Ticket | null) ?? k.tickets.get(a.objektId);
      if (t?.art === 'intern') return `Interne Leistung ${k.kategorien.find((x) => x.id === t.kategorieId)?.name ?? ''}`.trim();
      return t?.nummer ? `Ticket ${t.nummer}` : 'Ticket';
    }
    case 'Sitzung': {
      const ticketId = typeof quelle?.ticketId === 'string' ? quelle.ticketId : undefined;
      const t = ticketId ? k.tickets.get(ticketId) : undefined;
      if (t?.art === 'intern') return `Zeit für ${k.kategorien.find((x) => x.id === t.kategorieId)?.name ?? 'interne Leistung'}`;
      return t ? `Ticketzeit ${t.nummer}` : 'Ticketzeit';
    }
  }
  return o ? String(a.objekt) : '';
}

/** Ein ganzer Eintrag als Satzteil: „eingetragen (7:30–16:00)“ oder „Beginn: 7:45 → 7:30“. */
export function aenderungText(a: Aenderung, k: Kontext): string {
  const spanne = (x: unknown) => {
    const r = x as { start?: string; ende?: string | null; typ?: string } | null;
    if (r?.start) return ` (${formatUhrzeit(Date.parse(r.start))}–${r.ende ? formatUhrzeit(Date.parse(r.ende)) : 'läuft'})`;
    if (r?.typ) return ` als ${wertText('typ', r.typ, k)}`;
    return '';
  };
  if (a.feld === 'angelegt') return `eingetragen${spanne(a.neu)}`;
  if (a.feld === 'gelöscht') return `gelöscht${spanne(a.alt)}`;
  return `${FELD[a.feld] ?? a.feld}: ${wertText(a.feld, a.alt, k)} → ${wertText(a.feld, a.neu, k)}`;
}
