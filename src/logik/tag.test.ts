import { describe, expect, it } from 'vitest';
import { ab, einst, um } from './testhilfe';
import { sollRegel, tagesArtText, tagesSoll, tagesUebersicht, tagesZeiten } from './tag';
import { MIN, STD } from './zeit';

const D = '2026-12-01'; // Dienstag

describe('Zeitzone der Tests', () => {
  it('läuft in Europe/Berlin', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120);
  });
});

describe('Netto und Pause eines Tages', () => {
  const abschnitte = [ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', '12:30'), ab('arbeit', D, '12:30', '16:00')];

  it('summiert Arbeit und Pause', () => {
    const z = tagesZeiten(abschnitte, um(D, '18:00'));
    expect(z.nettoMs).toBe(8 * STD);
    expect(z.pauseMs).toBe(30 * MIN);
    expect(z.beginn).toBe(um(D, '07:30'));
    expect(z.ende).toBe(um(D, '16:00'));
    expect(z.laeuft).toBe(false);
  });

  it('zählt einen laufenden Abschnitt bis jetzt', () => {
    const z = tagesZeiten([ab('arbeit', D, '07:30', '12:00'), ab('pause', D, '12:00', null)], um(D, '12:20'));
    expect(z.nettoMs).toBe(4.5 * STD);
    expect(z.pauseMs).toBe(20 * MIN);
    expect(z.laeuftPause).toBe(true);
    expect(z.ende).toBeNull();
  });

  it('rechnet Netto, Soll und Saldo', () => {
    const u = tagesUebersicht(D, { datum: D, typ: 'arbeit', ort: 'homeoffice' }, [...abschnitte, ab('arbeit', D, '16:30', '16:42')], {
      einst: einst(),
      jetzt: um(D, '20:00'),
      heute: D,
    });
    expect(u.sollMs).toBe(8 * STD);
    expect(u.saldoMs).toBe(12 * MIN);
    expect(u.zaehlt).toBe(true);
    expect(u.ort).toBe('homeoffice');
  });

  it('rechnet einen Abschnitt über Mitternacht dem Tag seines Beginns zu', () => {
    const nacht = ab('arbeit', D, '22:00', '01:30', '2026-12-02');
    const u = tagesUebersicht(D, undefined, [nacht], { einst: einst(), jetzt: um('2026-12-02', '09:00'), heute: '2026-12-02' });
    expect(u.nettoMs).toBe(3.5 * STD);
    const folgetag = tagesUebersicht('2026-12-02', undefined, [], { einst: einst(), jetzt: um('2026-12-02', '09:00'), heute: '2026-12-02' });
    expect(folgetag.nettoMs).toBe(0);
  });
});

describe('Soll', () => {
  it('ist 0 an freien Tagen, bei Urlaub, krank und an Feiertagen', () => {
    const e = einst();
    expect(tagesSoll('2026-12-05', undefined, e)).toMatchObject({ typ: 'frei', sollMs: 0 });
    expect(tagesSoll(D, { datum: D, typ: 'urlaub', ort: null }, e)).toMatchObject({ typ: 'urlaub', sollMs: 0 });
    expect(tagesSoll(D, { datum: D, typ: 'krank', ort: null }, e)).toMatchObject({ typ: 'krank', sollMs: 0 });
    expect(tagesSoll('2026-12-25', undefined, e)).toMatchObject({ typ: 'feiertag', sollMs: 0, feiertagName: '1. Weihnachtstag' });
  });

  it('bleibt bei Gleitzeit-Abbau voll', () => {
    expect(tagesSoll(D, { datum: D, typ: 'gleitzeit', ort: null }, einst())).toMatchObject({ typ: 'gleitzeit', sollMs: 8 * STD });
  });

  it('gilt für Arbeit an einem Feiertag als 0 (Mehrarbeit)', () => {
    const u = tagesUebersicht('2026-12-25', { datum: '2026-12-25', typ: 'arbeit', ort: 'homeoffice' }, [ab('arbeit', '2026-12-25', '09:00', '11:00')], {
      einst: einst(),
      jetzt: um('2026-12-28', '09:00'),
      heute: '2026-12-28',
    });
    expect(u.typ).toBe('feiertag');
    expect(u.saldoMs).toBe(2 * STD);
  });

  it('nimmt die Regel, die an dem Tag galt', () => {
    const regeln = [
      { ab: '2000-01-01', tagessollMin: 480, arbeitstage: [1, 2, 3, 4, 5] },
      { ab: '2027-01-01', tagessollMin: 420, arbeitstage: [1, 2, 3, 4] },
    ];
    expect(sollRegel('2026-12-31', regeln).tagessollMin).toBe(480);
    expect(sollRegel('2027-01-04', regeln).tagessollMin).toBe(420);
    expect(tagesSoll('2027-01-08', undefined, { sollRegeln: regeln }).typ).toBe('frei'); // Freitag
  });
});

describe('Was zählt', () => {
  const ctx = { einst: einst({ kontoStart: '2026-11-30' }), jetzt: um(D, '10:00'), heute: D };

  it('zählt einen vergangenen Arbeitstag ohne Eintrag mit −Soll', () => {
    const u = tagesUebersicht('2026-11-30', undefined, [], ctx);
    expect(u.ohneEintrag).toBe(true);
    expect(u.zaehlt).toBe(true);
    expect(u.saldoMs).toBe(-8 * STD);
  });

  it('zählt Tage vor dem Kontostart nicht', () => {
    const u = tagesUebersicht('2026-11-27', undefined, [], ctx);
    expect(u.ohneEintrag).toBe(false);
    expect(u.zaehlt).toBe(false);
  });

  it('zählt heute erst nach Feierabend', () => {
    expect(tagesUebersicht(D, undefined, [ab('arbeit', D, '07:30', null)], ctx).zaehlt).toBe(false);
    expect(tagesUebersicht(D, undefined, [ab('arbeit', D, '07:00', '09:00')], ctx).zaehlt).toBe(true);
    expect(tagesUebersicht(D, undefined, [], ctx).zaehlt).toBe(false);
  });
});

describe('Halbe Tage', () => {
  const e = einst();
  it('halbiert das Soll am 24.12. und 31.12. (Diamant schenkt einen halben Tag)', () => {
    expect(tagesSoll('2026-12-24', undefined, e)).toMatchObject({ typ: 'arbeit', sollMs: 4 * STD, halbFrei: true, feiertagName: 'Heiligabend' });
    expect(tagesSoll('2026-12-31', undefined, e)).toMatchObject({ sollMs: 4 * STD, halbFrei: true, feiertagName: 'Silvester' });
    expect(tagesSoll('2026-12-23', undefined, e)).toMatchObject({ sollMs: 8 * STD, halbFrei: false });
  });

  it('zählt Urlaub an diesen Tagen als halben Urlaubstag, der Tag ist frei', () => {
    expect(tagesSoll('2026-12-24', { datum: '2026-12-24', typ: 'urlaub', ort: null }, e)).toMatchObject({ sollMs: 0, urlaubTage: 0.5 });
  });

  it('kennt halbe Urlaubstage an anderen Tagen', () => {
    expect(tagesSoll('2026-12-02', { datum: '2026-12-02', typ: 'urlaub', ort: null, halb: true }, e)).toMatchObject({ sollMs: 4 * STD, urlaubTage: 0.5 });
    expect(tagesSoll('2026-12-02', { datum: '2026-12-02', typ: 'urlaub', ort: null }, e)).toMatchObject({ sollMs: 0, urlaubTage: 1 });
  });

  it('lässt sich abschalten und gilt nicht am Wochenende', () => {
    expect(tagesSoll('2026-12-24', undefined, { ...e, halbeFreieTage: [] })).toMatchObject({ sollMs: 8 * STD, halbFrei: false });
    expect(tagesSoll('2027-12-24', undefined, e)).toMatchObject({ sollMs: 4 * STD }); // Freitag
    expect(tagesSoll('2028-12-24', undefined, e)).toMatchObject({ typ: 'frei', sollMs: 0, halbFrei: false }); // Sonntag
  });
});

describe('tagesArtText', () => {
  const e = einst();
  const text = (d: string, tag?: Parameters<typeof tagesSoll>[1]) => tagesArtText(tagesSoll(d, tag, e));
  it('benennt halbe Tage und halben Urlaub', () => {
    expect(text('2026-12-24')).toBe('Heiligabend, halber Tag frei');
    expect(text('2026-12-31')).toBe('Silvester, halber Tag frei');
    expect(text('2026-12-24', { datum: '2026-12-24', typ: 'urlaub', ort: null })).toBe('Urlaub');
    expect(text('2026-12-02', { datum: '2026-12-02', typ: 'urlaub', ort: null, halb: true })).toBe('½ Urlaub');
    expect(text('2026-12-25')).toBe('1. Weihnachtstag');
    expect(text('2026-12-02')).toBe('');
    expect(text('2026-12-02', { datum: '2026-12-02', typ: 'krank', ort: null })).toBe('krank');
  });
});
