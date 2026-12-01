import { useMemo } from 'react';
import type { Grunddaten } from '../daten/hooks';
import { rohdaten } from '../logik/konto';
import type { Kontext } from '../logik/tag';
import { datumVon } from '../logik/zeit';

/** Gemeinsame Rechengrundlage der Seiten: heute, Kontext und die Rohdaten nach Tagen. */
export function useRechnung(g: Grunddaten, jetzt: number) {
  const heute = datumVon(jetzt);
  const roh = useMemo(() => rohdaten(g.tage, g.abschnitte), [g.tage, g.abschnitte]);
  const kontext: Kontext = { einst: g.einst, jetzt, heute };
  const offenerAbschnitt = useMemo(() => {
    const letzter = g.abschnitte[g.abschnitte.length - 1];
    return letzter?.ende === null ? letzter : undefined;
  }, [g.abschnitte]);
  return { heute, roh, kontext, offenerAbschnitt };
}

export function begruessung(jetzt: number): string {
  const h = new Date(jetzt).getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 18) return 'Guten Tag';
  return 'Guten Abend';
}
