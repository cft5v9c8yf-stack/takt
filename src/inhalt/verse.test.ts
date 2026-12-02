import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VERSE, versFuer } from './verse';

describe('Verse', () => {
  it('wechselt täglich und wiederholt sich der Reihe nach', () => {
    const a = versFuer('2026-12-02');
    const b = versFuer('2026-12-03');
    expect(a).not.toBe(b);
    expect(versFuer(`2026-12-${String(2 + VERSE.length).padStart(2, '0')}`)).toBe(a);
  });

  // Wortgetreu gegen die Lutherbibel 1912 (xmlbible-lut1912), wenn das Paket vorliegt.
  const ordner = process.env.LUT1912_DIR;
  it.skipIf(!ordner || !existsSync(ordner))('stimmen Wort für Wort mit Luther 1912 überein', () => {
    for (const v of VERSE) {
      const xml = readFileSync(join(ordner!, `${v.quelle.buch}.xml`), 'utf8');
      const kapitel = new RegExp(`<CHAPTER cnumber="${v.quelle.kapitel}">([\\s\\S]*?)</CHAPTER>`).exec(xml)![1]!;
      const texte = v.quelle.verse.map((n) =>
        new RegExp(`<VERS vnumber="${n}">([\\s\\S]*?)</VERS>`).exec(kapitel)![1]!.replace(/<[^>]+>/g, '').trim(),
      );
      let soll = texte.join(' ');
      if (v.quelle.teil) soll = soll.slice(0, soll.indexOf('.') + 1);
      expect(v.text, v.stelle).toBe(soll);
    }
  });
});
