import { describe, expect, it } from 'vitest';
import { kuerze, pdfDatei, textBreite, umbrechen, winAnsi } from './pdf';
import { nachweisPdf } from './nachweisPdf';
import { nachweis } from './nachweis';
import { rohdaten } from './konto';
import { einst, um } from './testhilfe';

const text = (b: Uint8Array) => String.fromCharCode(...b);

describe('PDF ohne Bibliothek', () => {
  it('schreibt Umlaute, ½ und Minus in WinAnsi', () => {
    expect(winAnsi('Büro ½ −0:05 „x“')).toEqual([0x42, 0xfc, 0x72, 0x6f, 0x20, 0xbd, 0x20, 0x96, 0x30, 0x3a, 0x30, 0x35, 0x20, 0x84, 0x78, 0x93]);
  });
  it('misst Text wie Helvetica', () => {
    expect(textBreite('16:30', 'normal', 10)).toBeCloseTo((556 * 4 + 278) / 100, 5);
    expect(kuerze('Büro · Heiligabend, halber Tag frei', 60)).toMatch(/…$/);
    expect(umbrechen('eins zwei drei vier', 40).length).toBeGreaterThan(1);
  });
  it('baut eine gültige Datei mit stimmenden Verweisen', () => {
    const datei = text(pdfDatei({ texte: [{ x: 10, y: 10, text: 'Hallo' }], linien: [] }, 'Test'));
    expect(datei.startsWith('%PDF-1.4')).toBe(true);
    expect(datei.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(datei)![1]);
    expect(datei.slice(start, start + 4)).toBe('xref');
    const lagen = [...datei.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    lagen.forEach((l, i) => expect(datei.slice(l).startsWith(`${i + 1} 0 obj\n`)).toBe(true));
  });
});

describe('Stundennachweis als PDF', () => {
  it('enthält jeden Tag und die Summen', () => {
    const roh = rohdaten(
      [{ datum: '2026-11-02', typ: 'arbeit', ort: 'buero' }],
      [{ id: 'a', datum: '2026-11-02', art: 'arbeit', start: new Date(um('2026-11-02', '08:00')).toISOString(), ende: new Date(um('2026-11-02', '16:30')).toISOString() }],
    );
    const e = einst({ kontoStart: '2026-11-02' });
    const n = nachweis('2026-11', roh, { einst: e, jetzt: um('2026-12-01', '08:00'), heute: '2026-12-01' }, 0);
    const datei = text(nachweisPdf(n, { monat: '2026-11', name: 'Andreas', regel: e.sollRegeln[0]!, heute: '2026-12-01' }));
    const hex = (s: string) => winAnsi(s).map((c) => c.toString(16).padStart(2, '0')).join('');
    for (const s of ['Arbeitszeitnachweis', 'Mo 02.11.', 'Mo 30.11.', '8:30', 'Summe', 'Andreas', 'Unterschrift Arbeitgeber'])
      expect(datei, s).toContain(hex(s));
  });
});
