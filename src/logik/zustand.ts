import type { Abschnitt, Ergebnis, Kategorie, Ort, Sitzung, Tag, TaetigkeitArt, Ticket } from './typen';
import { aufMinute, datumVon } from './zeit';

/** Die vier Zustände der App (Auftrag Abschnitt 4). */
export type Zustand = 'feierabend' | 'arbeit' | 'ticket' | 'pause';

export const ZUSTAND_TEXT: Record<Zustand, string> = {
  feierabend: 'Feierabend',
  arbeit: 'Arbeit läuft, ohne Ticket',
  ticket: 'Ticket läuft',
  pause: 'Pause',
};

/** Der Zustand ergibt sich immer aus der Datenbank: offener Abschnitt und offene Sitzung. */
export function ermittleZustand(offenerAbschnitt?: Abschnitt, offeneSitzung?: Sitzung): Zustand {
  if (!offenerAbschnitt) return 'feierabend';
  if (offenerAbschnitt.art === 'pause') return 'pause';
  return offeneSitzung ? 'ticket' : 'arbeit';
}

/** Was eine Aktion über die Daten wissen muss. */
export interface Lage {
  offenerAbschnitt?: Abschnitt;
  offeneSitzung?: Sitzung;
  /** Ticket der offenen Sitzung. */
  laufendesTicket?: Ticket;
  /** Ticket, das vor der laufenden Pause lief. */
  pausiertesTicket?: Ticket;
  /** Tag-Eintrag von heute, falls vorhanden. */
  tagHeute?: Tag;
}

export type Tabelle = 'tage' | 'abschnitte' | 'tickets' | 'sitzungen' | 'kategorien';

export type Op =
  | { tabelle: Tabelle; typ: 'put'; wert: Tag | Abschnitt | Ticket | Sitzung | Kategorie }
  | { tabelle: Tabelle; typ: 'delete'; schluessel: string };

export type Aktion =
  | { art: 'beginnen'; ort: Ort }
  | { art: 'pause' }
  | { art: 'weiter' }
  | { art: 'feierabend' }
  | {
      art: 'ticketStarten';
      /** Ticket (Standard) oder interne Leistung; die bekommt eine erzeugte Nummer. */
      taetigkeit?: TaetigkeitArt;
      nummer: string;
      /** Das Ticket mit dieser Nummer, falls es schon existiert. */
      bestehend?: Ticket;
      kategorieId?: string | null;
      stichwort?: string;
      /** Arbeitsort, falls dabei eingestempelt wird. */
      ort: Ort;
    }
  | { art: 'ticketFertig'; ergebnis: Ergebnis | null }
  /** Das Ticket ruht, die Arbeit läuft weiter. */
  | { art: 'ticketUnterbrechen' };

export class NichtErlaubt extends Error {}

const iso = (ms: number) => new Date(ms).toISOString();

/** Schließt einen Abschnitt oder eine Sitzung; was keine Minute dauerte, wird gelöscht. */
function schliesse<T extends Abschnitt | Sitzung>(tabelle: Tabelle, e: T, t: number): Op {
  if (t <= Date.parse(e.start)) return { tabelle, typ: 'delete', schluessel: e.id };
  return { tabelle, typ: 'put', wert: { ...e, ende: iso(t) } };
}

/**
 * Plant eine Stempel-Aktion als Liste von Schreibbefehlen. Rein: liest nur die Lage, schreibt nichts.
 * Zeitpunkte werden auf die volle Minute gerundet.
 */
export function planeAktion(lage: Lage, aktion: Aktion, jetzt: number, neueId: () => string): Op[] {
  const t = aufMinute(jetzt);
  const zustand = ermittleZustand(lage.offenerAbschnitt, lage.offeneSitzung);
  const ops: Op[] = [];
  const heute = datumVon(t);

  const neuerAbschnitt = (art: 'arbeit' | 'pause') =>
    ops.push({ tabelle: 'abschnitte', typ: 'put', wert: { id: neueId(), datum: heute, art, start: iso(t), ende: null } });

  const einstempeln = (ort: Ort) => {
    // Der Tag bekommt den Ort; ein gesetzter Tagestyp (z. B. Urlaub) bleibt stehen.
    const tag: Tag = { datum: heute, typ: lage.tagHeute?.typ ?? 'arbeit', ort };
    if (lage.tagHeute?.notiz) tag.notiz = lage.tagHeute.notiz;
    ops.push({ tabelle: 'tage', typ: 'put', wert: tag });
    neuerAbschnitt('arbeit');
  };

  const neueSitzung = (ticketId: string) =>
    ops.push({ tabelle: 'sitzungen', typ: 'put', wert: { id: neueId(), ticketId, start: iso(t), ende: null } });

  /** Das laufende Ticket ruht: Sitzung endet. */
  const laufendesRuht = () => {
    if (lage.offeneSitzung) ops.push(schliesse('sitzungen', lage.offeneSitzung, t));
    if (lage.laufendesTicket)
      ops.push({ tabelle: 'tickets', typ: 'put', wert: { ...lage.laufendesTicket, status: 'ruht', vorPauseAktiv: false } });
  };

  /** Das vor der Pause aktive Ticket ruht endgültig. */
  const pausiertesRuht = () => {
    if (lage.pausiertesTicket)
      ops.push({ tabelle: 'tickets', typ: 'put', wert: { ...lage.pausiertesTicket, status: 'ruht', vorPauseAktiv: false } });
  };

  switch (aktion.art) {
    case 'beginnen': {
      if (zustand !== 'feierabend') throw new NichtErlaubt('Du bist schon eingestempelt.');
      einstempeln(aktion.ort);
      return ops;
    }

    case 'pause': {
      if (zustand !== 'arbeit' && zustand !== 'ticket') throw new NichtErlaubt('Pause geht nur während der Arbeit.');
      ops.push(schliesse('abschnitte', lage.offenerAbschnitt!, t));
      if (zustand === 'ticket') {
        ops.push(schliesse('sitzungen', lage.offeneSitzung!, t));
        if (lage.laufendesTicket)
          ops.push({ tabelle: 'tickets', typ: 'put', wert: { ...lage.laufendesTicket, vorPauseAktiv: true } });
      }
      neuerAbschnitt('pause');
      return ops;
    }

    case 'weiter': {
      if (zustand !== 'pause') throw new NichtErlaubt('Weiter geht nur aus der Pause.');
      ops.push(schliesse('abschnitte', lage.offenerAbschnitt!, t));
      neuerAbschnitt('arbeit');
      if (lage.pausiertesTicket) {
        ops.push({
          tabelle: 'tickets',
          typ: 'put',
          wert: { ...lage.pausiertesTicket, status: 'offen', vorPauseAktiv: false },
        });
        neueSitzung(lage.pausiertesTicket.id);
      }
      return ops;
    }

    case 'feierabend': {
      if (zustand === 'feierabend') throw new NichtErlaubt('Du bist nicht eingestempelt.');
      if (zustand === 'pause') {
        // Eine Pause am Tagesende ist keine Pause: Feierabend gilt ab ihrem Beginn.
        ops.push({ tabelle: 'abschnitte', typ: 'delete', schluessel: lage.offenerAbschnitt!.id });
        pausiertesRuht();
        return ops;
      }
      ops.push(schliesse('abschnitte', lage.offenerAbschnitt!, t));
      laufendesRuht();
      return ops;
    }

    case 'ticketStarten': {
      const intern = aktion.taetigkeit === 'intern' || aktion.bestehend?.art === 'intern';
      const nummer = intern && !aktion.bestehend ? `intern-${neueId()}` : aktion.nummer.trim();
      if (!nummer) throw new NichtErlaubt('Bitte gib eine Ticketnummer ein.');
      if (zustand === 'ticket' && lage.laufendesTicket?.nummer === nummer) return [];
      if (zustand === 'feierabend') einstempeln(aktion.ort);
      if (zustand === 'pause') {
        ops.push(schliesse('abschnitte', lage.offenerAbschnitt!, t));
        neuerAbschnitt('arbeit');
        if (lage.pausiertesTicket?.nummer !== nummer) pausiertesRuht();
      }
      if (zustand === 'ticket') laufendesRuht();

      const basis: Ticket = aktion.bestehend ?? {
        id: neueId(),
        nummer,
        ...(intern ? { art: 'intern' as const } : {}),
        status: 'offen',
        ergebnis: null,
        erstelltAm: iso(t),
      };
      const ticket: Ticket = { ...basis, status: 'offen', ergebnis: null, vorPauseAktiv: false };
      if (aktion.kategorieId !== undefined) {
        if (aktion.kategorieId) ticket.kategorieId = aktion.kategorieId;
        else delete ticket.kategorieId;
      }
      if (aktion.stichwort !== undefined) {
        const s = aktion.stichwort.trim();
        if (s) ticket.stichwort = s;
        else if (!aktion.bestehend) delete ticket.stichwort;
      }
      ops.push({ tabelle: 'tickets', typ: 'put', wert: ticket });
      neueSitzung(ticket.id);
      return ops;
    }

    case 'ticketUnterbrechen': {
      if (zustand !== 'ticket') throw new NichtErlaubt('Es läuft kein Ticket.');
      laufendesRuht();
      return ops;
    }

    case 'ticketFertig': {
      if (zustand !== 'ticket') throw new NichtErlaubt('Es läuft kein Ticket.');
      ops.push(schliesse('sitzungen', lage.offeneSitzung!, t));
      if (lage.laufendesTicket)
        ops.push({
          tabelle: 'tickets',
          typ: 'put',
          wert: { ...lage.laufendesTicket, status: 'abgeschlossen', ergebnis: aktion.ergebnis, vorPauseAktiv: false },
        });
      return ops;
    }
  }
}

/**
 * Vergessen auszustempeln (7.6): Der offene Abschnitt eines früheren Tages endet zur
 * angegebenen Zeit. War es eine Pause, gilt der Feierabend ab ihrem Beginn.
 */
export function planeFeierabendNachtrag(lage: Lage, ende: number): Op[] {
  const a = lage.offenerAbschnitt;
  if (!a) throw new NichtErlaubt('Es ist nichts offen.');
  const t = aufMinute(ende);
  if (a.art === 'pause') {
    const ops: Op[] = [{ tabelle: 'abschnitte', typ: 'delete', schluessel: a.id }];
    if (lage.pausiertesTicket)
      ops.push({ tabelle: 'tickets', typ: 'put', wert: { ...lage.pausiertesTicket, status: 'ruht', vorPauseAktiv: false } });
    return ops;
  }
  if (t <= Date.parse(a.start)) throw new NichtErlaubt('Der Feierabend muss nach dem Beginn liegen.');
  const ops: Op[] = [{ tabelle: 'abschnitte', typ: 'put', wert: { ...a, ende: iso(t) } }];
  if (lage.offeneSitzung) {
    const s = lage.offeneSitzung;
    ops.push(
      t <= Date.parse(s.start)
        ? { tabelle: 'sitzungen', typ: 'delete', schluessel: s.id }
        : { tabelle: 'sitzungen', typ: 'put', wert: { ...s, ende: iso(t) } },
    );
  }
  if (lage.laufendesTicket)
    ops.push({ tabelle: 'tickets', typ: 'put', wert: { ...lage.laufendesTicket, status: 'ruht', vorPauseAktiv: false } });
  return ops;
}
