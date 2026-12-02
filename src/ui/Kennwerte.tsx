import type { ReactNode } from 'react';

/** Zeile mit zwei bis vier Kennwerten: kleine Beschriftung, Zahl darunter. */
export function Kennwerte({ werte }: { werte: { titel: string; wert: ReactNode; klasse?: string }[] }) {
  return (
    // Bis vier Werte in einer Reihe, mehr in Reihen zu dreien.
    <dl className="kennwerte" style={{ gridTemplateColumns: `repeat(${werte.length <= 4 ? werte.length : 3}, 1fr)` }}>
      {werte.map((w) => (
        <div key={w.titel}>
          <dt>{w.titel}</dt>
          <dd className={`zahl ${w.klasse ?? ''}`}>{w.wert}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Saldo in gold, negativ in rubric, genau null neutral. */
export function saldoKlasse(ms: number): string {
  const min = Math.floor(ms / 60000);
  return min < 0 ? 'negativ' : min > 0 ? 'positiv' : '';
}
