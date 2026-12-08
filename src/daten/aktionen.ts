import { db as standardDb, neueId, type StundenbuchDB } from './db';
import type { Daten } from '../logik/backup';
import { TABELLEN } from '../logik/backup';
import { ALTE_LEISTUNGSARTEN, LEISTUNGSARTEN, standardEinstellungen, standardKategorien, standardLeistungsarten } from '../logik/standard';
import type { Abschnitt, Aenderung, Einstellungen, ObjektArt, Sitzung, Tag, Ticket } from '../logik/typen';
import { platzFuerLeistung } from '../logik/eintragen';
import { pruefeSitzung } from '../logik/pruefung';
import { datumVon } from '../logik/zeit';
import { planeAktion, planeFeierabendNachtrag, type Aktion, type Lage, type Op, type Tabelle } from '../logik/zustand';

// ------------------------------------------------------------------ Start

/** Beim ersten Start: Einstellungen und zwei Kategorien anlegen. */
export async function initialisiere(jetzt = Date.now(), db: StundenbuchDB = standardDb): Promise<void> {
  await db.transaction('rw', [db.einstellungen, db.kategorien, db.tage, db.abschnitte], async () => {
    if (!(await db.einstellungen.get('standard'))) {
      await db.einstellungen.put(standardEinstellungen(datumVon(jetzt)));
      if ((await db.kategorien.count()) === 0) await db.kategorien.bulkPut(standardKategorien(neueId));
    }
    // Ältere Daten kennen noch keine interne Leistung: deren Arten einmalig ergänzen.
    const alle = await db.kategorien.toArray();
    if (alle.length > 0 && !alle.some((k) => k.bereich === 'intern')) {
      const ab = Math.max(...alle.map((k) => k.reihenfolge)) + 1;
      await db.kategorien.bulkPut(standardLeistungsarten(neueId, ab));
    } else if (
      // Einmalig: die Arten von Diamant ergänzen, die alten Vorgaben ins Archiv (ihre Einträge bleiben).
      !alle.some((k) => k.bereich === 'intern' && LEISTUNGSARTEN.includes(k.name)) &&
      alle.some((k) => k.bereich === 'intern' && !k.archiviert && ALTE_LEISTUNGSARTEN.includes(k.name))
    ) {
      const ab = Math.max(...alle.map((k) => k.reihenfolge)) + 1;
      const alt = alle.filter((k) => k.bereich === 'intern' && ALTE_LEISTUNGSARTEN.includes(k.name));
      await db.kategorien.bulkPut([...alt.map((k) => ({ ...k, archiviert: true })), ...standardLeistungsarten(neueId, ab)]);
    }
    await kontoStartNachziehen(jetzt, db);
  });
}

/**
 * Solange noch gar nichts eingetragen ist, beginnt das Überstundenkonto heute. Wer die App
 * am Vorabend nur ansieht, hat sonst am ersten Arbeitstag einen leeren Tag mit −Soll im Konto.
 */
async function kontoStartNachziehen(jetzt: number, db: StundenbuchDB): Promise<void> {
  if ((await db.abschnitte.count()) > 0 || (await db.tage.count()) > 0) return;
  const einst = await db.einstellungen.get('standard');
  const heute = datumVon(jetzt);
  if (einst && einst.kontoStart < heute) await db.einstellungen.put({ ...einst, kontoStart: heute });
}

/** Bittet den Browser, die Daten nicht von sich aus zu löschen. */
export async function fordereDauerhaftenSpeicher(): Promise<void> {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Nicht überall verfügbar; die Daten bleiben trotzdem gespeichert.
  }
}

// ------------------------------------------------------------------ Lage

/** Die Lage aus der Datenbank: offener Abschnitt, offene Sitzung, beteiligte Tickets. */
export async function ladeLage(jetzt: number, db: StundenbuchDB = standardDb): Promise<Lage> {
  const letzterAbschnitt = await db.abschnitte.orderBy('start').last();
  const letzteSitzung = await db.sitzungen.orderBy('start').last();
  const offenerAbschnitt = letzterAbschnitt?.ende === null ? letzterAbschnitt : undefined;
  const offeneSitzung = letzteSitzung?.ende === null ? letzteSitzung : undefined;
  const laufendesTicket = offeneSitzung ? await db.tickets.get(offeneSitzung.ticketId) : undefined;
  const pausiertesTicket = (await db.tickets.where('status').equals('offen').toArray()).find((t) => t.vorPauseAktiv);
  const tagHeute = await db.tage.get(datumVon(jetzt));
  return { offenerAbschnitt, offeneSitzung, laufendesTicket, pausiertesTicket, tagHeute };
}

// ------------------------------------------------------------------ Schreiben

function tabelle(db: StundenbuchDB, name: Tabelle) {
  return db[name] as unknown as import('dexie').Table<{ id?: string; datum?: string }, string>;
}

const schluessel = (op: Op) =>
  op.typ === 'delete' ? op.schluessel : op.tabelle === 'tage' ? (op.wert as Tag).datum : (op.wert as { id: string }).id;

/** Wendet Schreibbefehle an und gibt die Befehle zurück, die sie wieder aufheben. */
async function anwenden(ops: Op[], db: StundenbuchDB): Promise<Op[]> {
  const umkehr: Op[] = [];
  for (const op of ops) {
    const t = tabelle(db, op.tabelle);
    const key = schluessel(op);
    const vorher = await t.get(key);
    umkehr.unshift(
      vorher
        ? { tabelle: op.tabelle, typ: 'put', wert: vorher as Extract<Op, { typ: 'put' }>['wert'] }
        : { tabelle: op.tabelle, typ: 'delete', schluessel: key },
    );
    if (op.typ === 'delete') await t.delete(key);
    else await t.put(op.wert as { id?: string });
  }
  return umkehr;
}

const STEMPEL_TABELLEN = (db: StundenbuchDB) => [db.tage, db.abschnitte, db.tickets, db.sitzungen];

/**
 * Führt eine Stempel-Aktion aus. Normales Stempeln schreibt kein Änderungsprotokoll.
 * Gibt zurück, womit sich die Aktion rückgängig machen lässt.
 */
export async function stempeln(aktion: Aktion, jetzt = Date.now(), db: StundenbuchDB = standardDb): Promise<Op[]> {
  return db.transaction('rw', [...STEMPEL_TABELLEN(db), db.einstellungen], async () => {
    await kontoStartNachziehen(jetzt, db);
    const lage = await ladeLage(jetzt, db);
    let a = aktion;
    if (a.art === 'ticketStarten' && !a.bestehend && a.taetigkeit !== 'intern') {
      const bestehend = await db.tickets.where('nummer').equals(a.nummer.trim()).first();
      if (bestehend) a = { ...a, bestehend };
    }
    return anwenden(planeAktion(lage, a, jetzt, neueId), db);
  });
}

/** „Rückgängig“ direkt nach dem Stempeln: stellt den Stand vorher wieder her. */
export async function rueckgaengig(umkehr: Op[], db: StundenbuchDB = standardDb): Promise<void> {
  await db.transaction('rw', STEMPEL_TABELLEN(db), () => anwenden(umkehr, db));
}

// ------------------------------------------------------------------ Korrekturen mit Protokoll

export type Objekt = Tag | Abschnitt | Ticket | Sitzung;

export interface Korrektur {
  objekt: ObjektArt;
  /** Stand vorher; fehlt beim Anlegen. */
  alt?: Objekt;
  /** Stand nachher; fehlt beim Löschen. */
  neu?: Objekt;
}

/** Kehrt Korrekturen um, etwa für „Rückgängig“ nach einem Löschen: in umgekehrter Reihenfolge. */
export function umkehren(korrekturen: Korrektur[]): Korrektur[] {
  return [...korrekturen].reverse().map((k) => ({ objekt: k.objekt, alt: k.neu, neu: k.alt }));
}

const TABELLE_VON: Record<ObjektArt, Tabelle> = {
  Tag: 'tage',
  Abschnitt: 'abschnitte',
  Ticket: 'tickets',
  Sitzung: 'sitzungen',
};

const keyVon = (objekt: ObjektArt, o: Objekt) => (objekt === 'Tag' ? (o as Tag).datum : (o as { id: string }).id);

/** Protokolleinträge für eine Korrektur: angelegt, gelöscht oder je geändertem Feld. */
export function protokollEintraege(k: Korrektur, zeitpunkt: string, id: () => string): Aenderung[] {
  const basis = { zeitpunkt, objekt: k.objekt };
  if (!k.alt && k.neu) return [{ id: id(), ...basis, objektId: keyVon(k.objekt, k.neu), feld: 'angelegt', alt: null, neu: k.neu }];
  if (k.alt && !k.neu) return [{ id: id(), ...basis, objektId: keyVon(k.objekt, k.alt), feld: 'gelöscht', alt: k.alt, neu: null }];
  if (!k.alt || !k.neu) return [];
  const alt = k.alt as unknown as Record<string, unknown>;
  const neu = k.neu as unknown as Record<string, unknown>;
  const felder = [...new Set([...Object.keys(alt), ...Object.keys(neu)])];
  return felder
    .filter((f) => JSON.stringify(alt[f]) !== JSON.stringify(neu[f]))
    .map((feld) => ({
      id: id(),
      ...basis,
      objektId: keyVon(k.objekt, k.neu!),
      feld,
      alt: alt[feld] ?? null,
      neu: neu[feld] ?? null,
    }));
}

/**
 * Speichert Korrekturen aus der Oberfläche (Bearbeiten, Löschen, Nachtragen) in einem Zug
 * und schreibt jede ins Änderungsprotokoll.
 */
export async function korrigiere(korrekturen: Korrektur[], jetzt = Date.now(), db: StundenbuchDB = standardDb): Promise<void> {
  const zeitpunkt = new Date(jetzt).toISOString();
  await db.transaction('rw', [...STEMPEL_TABELLEN(db), db.aenderungen], async () => {
    for (const k of korrekturen) {
      const eintraege = protokollEintraege(k, zeitpunkt, neueId);
      if (eintraege.length === 0) continue;
      const t = tabelle(db, TABELLE_VON[k.objekt]);
      if (k.neu) await t.put(k.neu as { id?: string });
      else if (k.alt) await t.delete(keyVon(k.objekt, k.alt));
      await db.aenderungen.bulkPut(eintraege);
    }
  });
}

/**
 * Vergessen auszustempeln: schließt den offenen Abschnitt eines früheren Tages.
 * Das ist eine Korrektur und steht deshalb im Protokoll.
 */
export async function feierabendNachtragen(ende: number, jetzt = Date.now(), db: StundenbuchDB = standardDb): Promise<void> {
  await db.transaction('rw', [...STEMPEL_TABELLEN(db), db.aenderungen], async () => {
    const lage = await ladeLage(jetzt, db);
    const ops = planeFeierabendNachtrag(lage, ende);
    const korrekturen: Korrektur[] = [];
    for (const op of ops) {
      const objekt = (Object.keys(TABELLE_VON) as ObjektArt[]).find((o) => TABELLE_VON[o] === op.tabelle)!;
      const alt = (await tabelle(db, op.tabelle).get(schluessel(op))) as Objekt | undefined;
      korrekturen.push({ objekt, alt, neu: op.typ === 'put' ? (op.wert as Objekt) : undefined });
    }
    const zeitpunkt = new Date(jetzt).toISOString();
    for (const k of korrekturen) {
      const t = tabelle(db, TABELLE_VON[k.objekt]);
      if (k.neu) await t.put(k.neu as { id?: string });
      else if (k.alt) await t.delete(keyVon(k.objekt, k.alt));
      await db.aenderungen.bulkPut(protokollEintraege(k, zeitpunkt, neueId));
    }
  });
}

// ------------------------------------------------------------------ Einstellungen

export async function speichereEinstellungen(
  aenderung: Partial<Einstellungen>,
  db: StundenbuchDB = standardDb,
): Promise<void> {
  await db.transaction('rw', db.einstellungen, async () => {
    const alt = await db.einstellungen.get('standard');
    if (!alt) throw new Error('Einstellungen fehlen');
    await db.einstellungen.put({ ...alt, ...aenderung, id: 'standard' });
  });
}

// ------------------------------------------------------------------ Backup

export async function alleDaten(db: StundenbuchDB = standardDb): Promise<Daten> {
  return db.transaction('r', TABELLEN.map((t) => db[t]), async () => ({
    tage: await db.tage.toArray(),
    abschnitte: await db.abschnitte.toArray(),
    tickets: await db.tickets.toArray(),
    sitzungen: await db.sitzungen.toArray(),
    kategorien: await db.kategorien.toArray(),
    aenderungen: await db.aenderungen.toArray(),
    einstellungen: await db.einstellungen.toArray(),
  }));
}

/** Ersetzt alle Daten durch die einer Sicherung, in einem Zug: ganz oder gar nicht. */
export async function ersetzeAlleDaten(daten: Daten, db: StundenbuchDB = standardDb): Promise<void> {
  await db.transaction('rw', TABELLEN.map((t) => db[t]), async () => {
    for (const t of TABELLEN) {
      const tab = db[t] as unknown as import('dexie').Table<unknown, string>;
      await tab.clear();
      await tab.bulkPut(daten[t] as unknown[]);
    }
  });
}

// ------------------------------------------------------------------ Leistung mit Dauer eintragen

/**
 * Trägt eine interne Leistung mit fester Dauer ein, statt sie zu stoppen: Sie liegt so spät wie
 * möglich in der heutigen Arbeitszeit, vor einem laufenden Ticket – oder von – bis zu festen Uhrzeiten. Weil sie nachgetragen ist,
 * steht sie im Änderungsprotokoll. Gibt einen Satz zurück, wenn kein Platz da ist.
 */
export async function leistungEintragen(
  eintrag: { kategorieId: string | null; stichwort: string } & ({ minuten: number } | { von: string; bis: string }),
  jetzt = Date.now(),
  db: StundenbuchDB = standardDb,
): Promise<string | null> {
  const heute = datumVon(jetzt);
  const abschnitte = await db.abschnitte.where('datum').equals(heute).toArray();
  if (!abschnitte.some((a) => a.art === 'arbeit')) return 'Du hast heute noch nicht angefangen. Beginne erst die Arbeit, dann kannst du eine Dauer eintragen.';
  const von = new Date(Math.min(...abschnitte.map((a) => Date.parse(a.start)))).toISOString();
  const sitzungen = await db.sitzungen.where('start').aboveOrEqual(von).toArray();
  let platz: { start: number; ende: number } | null;
  if ('minuten' in eintrag) {
    platz = platzFuerLeistung(eintrag.minuten, abschnitte, sitzungen, jetzt);
    if (!platz) return 'So viel Arbeitszeit ohne Ticket ist heute nicht frei. Trag eine kürzere Dauer ein.';
  } else {
    // Von – bis: heute zu genau diesen Uhrzeiten, in einer Arbeitszeit und ohne Überschneidung.
    platz = { start: Date.parse(`${heute}T${eintrag.von}`), ende: Date.parse(`${heute}T${eintrag.bis}`) };
    const probe: Sitzung = { id: '', ticketId: '', start: new Date(platz.start).toISOString(), ende: new Date(platz.ende).toISOString() };
    const nein = pruefeSitzung(probe, sitzungen, abschnitte, jetzt);
    if (nein) return nein.replace('Die Ticketzeit muss', 'Die Zeit muss').replace('anderen Ticketzeit', 'anderen Leistung');
  }
  const stichwort = eintrag.stichwort.trim();
  const ticket: Ticket = {
    id: neueId(),
    nummer: `intern-${neueId()}`,
    art: 'intern',
    ...(eintrag.kategorieId ? { kategorieId: eintrag.kategorieId } : {}),
    ...(stichwort ? { stichwort } : {}),
    status: 'abgeschlossen',
    ergebnis: null,
    erstelltAm: new Date(jetzt).toISOString(),
  };
  const sitzung: Sitzung = { id: neueId(), ticketId: ticket.id, start: new Date(platz.start).toISOString(), ende: new Date(platz.ende).toISOString() };
  await korrigiere(
    [
      { objekt: 'Ticket', neu: ticket },
      { objekt: 'Sitzung', neu: sitzung },
    ],
    jetzt,
    db,
  );
  return null;
}
