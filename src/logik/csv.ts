import type { Nachweis } from './nachweis';
import { formatDauer, formatSaldo, formatUhrzeit, kurzesDatum, wochentagKurz } from './zeit';

/** Ein Feld für CSV mit Semikolon: in Anführungszeichen, wenn nötig. */
function feld(x: string): string {
  return /[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
}

/** Stunden als Dezimalzahl mit Komma (7,75), wie Excel sie in Deutschland erwartet. */
export function stundenDezimal(ms: number): string {
  return (Math.round((ms / 3_600_000) * 100) / 100).toFixed(2).replace('.', ',');
}

/**
 * Der Stundennachweis eines Monats als CSV für Excel: Semikolon, Dezimalkomma,
 * mit BOM, damit Umlaute stimmen. Eine Zeile je Tag, dazu die Summe.
 */
export function nachweisCsv(n: Nachweis, name: string, monatTitel: string): string {
  const zeilen: string[][] = [
    [`Arbeitszeitnachweis ${monatTitel}`, name],
    [],
    ['Datum', 'Tag', 'Ort / Art', 'Beginn', 'Ende', 'Pause', 'Netto', 'Soll', 'Saldo', 'Netto in Stunden'],
  ];
  for (const z of n.zeilen) {
    zeilen.push([
      kurzesDatum(z.tag.datum),
      wochentagKurz(z.tag.datum),
      z.art,
      z.beginn !== null ? formatUhrzeit(z.beginn) : '',
      z.ende !== null ? formatUhrzeit(z.ende) : '',
      z.pauseMs !== null ? formatDauer(z.pauseMs) : '',
      z.nettoMs !== null ? formatDauer(z.nettoMs) : '',
      z.sollMs !== null ? formatDauer(z.sollMs) : '',
      z.saldoMs !== null ? formatSaldo(z.saldoMs).replace('−', '-').replace('±', '') : '',
      z.nettoMs !== null ? stundenDezimal(z.nettoMs) : '',
    ]);
  }
  zeilen.push([
    'Summe',
    '',
    '',
    '',
    '',
    formatDauer(n.pauseMs),
    formatDauer(n.summe.nettoMs),
    formatDauer(n.sollMs),
    formatSaldo(n.summe.saldoMs).replace('−', '-').replace('±', ''),
    stundenDezimal(n.summe.nettoMs),
  ]);
  zeilen.push([]);
  zeilen.push(['Überstunden Vormonat', formatSaldo(n.uebertragMs).replace('−', '-').replace('±', '')]);
  zeilen.push(['Überstunden am Monatsende', formatSaldo(n.standMs).replace('−', '-').replace('±', '')]);
  return '﻿' + zeilen.map((z) => z.map(feld).join(';')).join('\r\n') + '\r\n';
}
