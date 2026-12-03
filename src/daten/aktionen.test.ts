import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StundenbuchDB } from './db';
import { alleDaten, ersetzeAlleDaten, feierabendNachtragen, initialisiere, korrigiere, leistungEintragen, rueckgaengig, stempeln } from './aktionen';
import { erstelleBackup, pruefeBackup } from '../logik/backup';
import { iso, um } from '../logik/testhilfe';

const D = '2026-12-01';
let db: StundenbuchDB;
let n = 0;

beforeEach(async () => {
  db = new StundenbuchDB(`test-${++n}`);
  await initialisiere(um(D, '07:00'), db);
});

describe('Datenbank', () => {
  it('legt beim ersten Start Einstellungen und Kategorien an, nur einmal', async () => {
    await initialisiere(um(D, '08:00'), db);
    const einst = await db.einstellungen.get('standard');
    expect(einst?.kontoStart).toBe(D);
    expect(await db.kategorien.count()).toBe(13); // 2 für Tickets, 11 Arten interner Leistung
  });

  it('legt die Arten interner Leistung an, auch bei älteren Daten', async () => {
    const intern = (await db.kategorien.orderBy('reihenfolge').toArray()).filter((k) => k.bereich === 'intern').map((k) => k.name);
    expect(intern).toHaveLength(11);
    expect(intern[0]).toBe('Team-Austausche');
    expect(intern[10]).toBe('Technische Störungen');
    // Ältere Daten ohne interne Arten: beim nächsten Start ergänzt, nur einmal.
    const alt = new StundenbuchDB(`test-alt-${n}`);
    await alt.kategorien.bulkPut([{ id: 'k1', name: 'Bedienung', reihenfolge: 0, archiviert: false }]);
    await initialisiere(um(D, '07:00'), alt);
    await initialisiere(um(D, '08:00'), alt);
    expect((await alt.kategorien.toArray()).filter((k) => k.bereich === 'intern')).toHaveLength(11);
  });

  it('ersetzt die alten Vorgaben einmalig durch die Arten von Diamant', async () => {
    const alt = new StundenbuchDB(`test-vorgaben-${n}`);
    await alt.kategorien.bulkPut([
      { id: 'k1', name: 'Bedienung', reihenfolge: 0, archiviert: false },
      { id: 'b', name: 'Besprechung', reihenfolge: 1, archiviert: false, bereich: 'intern' },
      { id: 's', name: 'Schulung', reihenfolge: 2, archiviert: false, bereich: 'intern' },
      { id: 'd', name: 'Dokumentation', reihenfolge: 3, archiviert: false, bereich: 'intern' },
    ]);
    await initialisiere(um(D, '07:00'), alt);
    await initialisiere(um(D, '08:00'), alt);
    const intern = (await alt.kategorien.toArray()).filter((k) => k.bereich === 'intern');
    expect(intern.filter((k) => !k.archiviert)).toHaveLength(11);
    // Die alten bleiben im Archiv, damit ältere Einträge ihren Namen behalten.
    expect(intern.filter((k) => k.archiviert).map((k) => k.id).sort()).toEqual(['b', 'd', 's']);
  });

  it('lässt das Konto erst mit dem ersten Eintrag beginnen', async () => {
    // Am Vorabend nur angesehen, am nächsten Morgen zum ersten Mal gestempelt.
    await stempeln({ art: 'beginnen', ort: 'buero' }, um('2026-12-02', '07:30'), db);
    expect((await db.einstellungen.get('standard'))?.kontoStart).toBe('2026-12-02');
    // Danach bleibt der Kontostart stehen.
    await initialisiere(um('2026-12-05', '08:00'), db);
    expect((await db.einstellungen.get('standard'))?.kontoStart).toBe('2026-12-02');
  });

  it('zieht den Kontostart beim Öffnen nach, solange nichts eingetragen ist', async () => {
    await initialisiere(um('2026-12-03', '06:00'), db);
    expect((await db.einstellungen.get('standard'))?.kontoStart).toBe('2026-12-03');
  });

  it('trägt eine interne Leistung mit Dauer vor dem laufenden Ticket ein, mit Protokoll', async () => {
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: 'Runde', minuten: 30 }, um(D, '07:00'), db)).toMatch(/noch nicht angefangen/);
    await stempeln({ art: 'beginnen', ort: 'homeoffice' }, um(D, '08:00'), db);
    await stempeln({ art: 'ticketStarten', nummer: '4711', ort: 'homeoffice' }, um(D, '09:50'), db);
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: 'Runde', minuten: 30 }, um(D, '10:00'), db)).toBeNull();
    const t = (await db.tickets.toArray()).find((x) => x.art === 'intern')!;
    expect(t).toMatchObject({ status: 'abgeschlossen', kategorieId: 'k', stichwort: 'Runde' });
    const s = await db.sitzungen.where('ticketId').equals(t.id).first();
    expect([s!.start, s!.ende]).toEqual([iso(D, '09:20'), iso(D, '09:50')]);
    expect(await db.aenderungen.count()).toBeGreaterThan(0);
    expect(await leistungEintragen({ kategorieId: null, stichwort: '', minuten: 120 }, um(D, '10:00'), db)).toMatch(/nicht frei/);
    // Von – bis zu festen Uhrzeiten
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: '', von: '08:00', bis: '08:45' }, um(D, '10:00'), db)).toBeNull();
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: '', von: '08:30', bis: '09:00' }, um(D, '10:00'), db)).toMatch(/anderen Leistung/);
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: '', von: '07:30', bis: '07:50' }, um(D, '10:00'), db)).toMatch(/Arbeitszeit/);
    expect(await leistungEintragen({ kategorieId: 'k', stichwort: '', von: '09:00', bis: '08:50' }, um(D, '10:00'), db)).toMatch(/nach dem Beginn/);
  });

  it('stempelt einen Tag ohne Protokolleinträge', async () => {
    await stempeln({ art: 'beginnen', ort: 'homeoffice' }, um(D, '07:30'), db);
    await stempeln({ art: 'pause' }, um(D, '12:00'), db);
    await stempeln({ art: 'weiter' }, um(D, '12:30'), db);
    await stempeln({ art: 'feierabend' }, um(D, '16:00'), db);
    expect(await db.abschnitte.count()).toBe(3);
    expect(await db.aenderungen.count()).toBe(0);
  });

  it('macht eine Stempel-Aktion rückgängig', async () => {
    await stempeln({ art: 'beginnen', ort: 'homeoffice' }, um(D, '07:30'), db);
    const vorher = await alleDaten(db);
    const umkehr = await stempeln({ art: 'ticketStarten', nummer: '48213', ort: 'homeoffice' }, um(D, '08:00'), db);
    expect(await db.tickets.count()).toBe(1);
    await rueckgaengig(umkehr, db);
    expect(await alleDaten(db)).toEqual(vorher);
  });

  it('findet ein bekanntes Ticket über die Nummer', async () => {
    await stempeln({ art: 'ticketStarten', nummer: '48213', ort: 'homeoffice' }, um(D, '08:00'), db);
    await stempeln({ art: 'ticketFertig', ergebnis: 'wartet' }, um(D, '08:30'), db);
    await stempeln({ art: 'ticketStarten', nummer: '48213', ort: 'homeoffice' }, um(D, '10:00'), db);
    expect(await db.tickets.count()).toBe(1);
    expect(await db.sitzungen.count()).toBe(2);
    expect((await db.tickets.toArray())[0]).toMatchObject({ status: 'offen', ergebnis: null });
  });

  it('protokolliert jede Korrektur mit altem und neuem Wert (Kriterium 6)', async () => {
    await stempeln({ art: 'beginnen', ort: 'homeoffice' }, um(D, '07:30'), db);
    await stempeln({ art: 'feierabend' }, um(D, '16:00'), db);
    const a = (await db.abschnitte.toArray())[0]!;
    await korrigiere([{ objekt: 'Abschnitt', alt: a, neu: { ...a, start: iso(D, '07:15') } }], um(D, '18:00'), db);
    await korrigiere([{ objekt: 'Abschnitt', alt: { ...a, start: iso(D, '07:15') } }], um(D, '18:01'), db);
    const log = await db.aenderungen.orderBy('zeitpunkt').toArray();
    expect(log.map((e) => [e.feld, e.alt, e.neu])).toEqual([
      ['start', iso(D, '07:30'), iso(D, '07:15')],
      ['gelöscht', { ...a, start: iso(D, '07:15') }, null],
    ]);
    expect(await db.abschnitte.count()).toBe(0);
  });

  it('trägt einen vergessenen Feierabend nach und protokolliert ihn', async () => {
    await stempeln({ art: 'beginnen', ort: 'buero' }, um('2026-11-30', '08:00'), db);
    await feierabendNachtragen(um('2026-11-30', '16:30'), um(D, '07:00'), db);
    const a = (await db.abschnitte.toArray())[0]!;
    expect(a.ende).toBe(iso('2026-11-30', '16:30'));
    const log = await db.aenderungen.toArray();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ feld: 'ende', alt: null, neu: iso('2026-11-30', '16:30') });
  });

  it('ergibt nach Export und Import exakt dieselben Daten (Kriterium 8)', async () => {
    await stempeln({ art: 'ticketStarten', nummer: '48213', ort: 'buero', stichwort: 'Druck' }, um(D, '08:00'), db);
    await stempeln({ art: 'pause' }, um(D, '12:00'), db);
    const vorher = await alleDaten(db);
    const datei = JSON.stringify(erstelleBackup(vorher, um(D, '13:00'), '0.1.0'));

    const anderes = new StundenbuchDB(`test-import-${n}`);
    await initialisiere(um('2027-01-01', '07:00'), anderes);
    await stempeln({ art: 'beginnen', ort: 'homeoffice' }, um('2027-01-04', '07:00'), anderes);
    const geprueft = pruefeBackup(JSON.parse(datei));
    if (!geprueft.ok) throw new Error(geprueft.fehler);
    await ersetzeAlleDaten(geprueft.backup.daten, anderes);

    const sortiert = (d: Awaited<ReturnType<typeof alleDaten>>) =>
      Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [...v].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]));
    expect(sortiert(await alleDaten(anderes))).toEqual(sortiert(vorher));
  });
});
