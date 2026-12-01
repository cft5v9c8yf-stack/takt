import { describe, expect, it } from 'vitest';
import { erstelleBackup, pruefeBackup, type Daten } from './backup';
import { ab, einst } from './testhilfe';

const daten: Daten = {
  tage: [{ datum: '2026-12-01', typ: 'arbeit', ort: 'buero' }],
  abschnitte: [ab('arbeit', '2026-12-01', '07:30', '16:00')],
  tickets: [{ id: 't1', nummer: '48213', status: 'ruht', ergebnis: null, erstelltAm: '2026-12-01T07:30:00.000Z' }],
  sitzungen: [],
  kategorien: [{ id: 'k1', name: 'Bedienung', reihenfolge: 0, archiviert: false }],
  aenderungen: [],
  einstellungen: [einst()],
};

describe('Backup', () => {
  it('übersteht Export und Import als JSON unverändert', () => {
    const b = erstelleBackup(daten, Date.UTC(2026, 11, 1), '0.1.0');
    const zurueck = pruefeBackup(JSON.parse(JSON.stringify(b)));
    expect(zurueck.ok).toBe(true);
    if (zurueck.ok) {
      expect(zurueck.backup.daten).toEqual(daten);
      expect(zurueck.vorschau).toMatchObject({ tage: 1, abschnitte: 1, tickets: 1, vonDatum: '2026-12-01' });
    }
  });

  it('weist fremde oder beschädigte Dateien ab', () => {
    expect(pruefeBackup({ format: 'anders' })).toEqual({ ok: false, fehler: 'Das ist keine Sicherung aus dem Stundenbuch.' });
    const kaputt = JSON.parse(JSON.stringify(erstelleBackup(daten, 0, '0.1.0')));
    kaputt.daten.abschnitte[0].start = 5;
    expect(pruefeBackup(kaputt)).toEqual({ ok: false, fehler: 'Die Sicherung ist beschädigt: Die Einträge unter „abschnitte“ sind unvollständig.' });
  });
});
