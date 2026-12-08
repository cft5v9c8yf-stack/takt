import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Kriterium 10: Alle Texte haben in hell und dunkel mindestens 4,5:1 Kontrast.
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function farben(block: string): Record<string, string> {
  const werte: Record<string, string> = {};
  for (const [, name, hex] of block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)) werte[name!] = hex!.toLowerCase();
  return werte;
}

const hell = farben(css.slice(0, css.indexOf('@media')));
const dunkel = farben(css.slice(css.indexOf(":root[data-theme='dark']")));

function luminanz(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function kontrast(a: string, b: string): number {
  const [x, y] = [luminanz(a), luminanz(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

// Textfarbe auf Hintergrund, wie sie in der App vorkommen.
const paare: [string, string][] = [
  ['ink', 'paper'],
  ['ink', 'sheet'],
  ['muted', 'paper'],
  ['muted', 'sheet'],
  ['gold', 'paper'],
  ['gold', 'sheet'],
  ['rubric', 'paper'],
  ['rubric', 'sheet'],
  ['accent', 'paper'],
  ['accent', 'sheet'],
  ['link', 'paper'],
  ['link', 'sheet'],
  ['paper', 'ink'], // Hauptknopf, Leisten
  ['paper', 'rubric'], // Löschen beim Wischen
];

describe('Kontrast', () => {
  for (const [name, t] of [
    ['hell', hell],
    ['dunkel', dunkel],
  ] as const) {
    it(`${name}: alle Textpaare mindestens 4,5:1`, () => {
      for (const [vorne, hinten] of paare) {
        const k = kontrast(t[vorne]!, t[hinten]!);
        expect(k, `${vorne} auf ${hinten}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('liest beide Farbsätze vollständig', () => {
    for (const t of [hell, dunkel]) {
      for (const n of ['paper', 'sheet', 'ink', 'muted', 'rule', 'rubric', 'gold', 'sun', 'accent']) expect(t[n]).toMatch(/^#/);
    }
    expect(dunkel.paper).toBe('#131a26');
  });
});
