import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { rueckgaengig, stempeln } from '../daten/aktionen';
import type { Aktion, Op } from '../logik/zustand';
import { NichtErlaubt } from '../logik/zustand';

interface Meldung {
  text: string;
  umkehr?: Op[];
}

type Ausfuehren = (aktion: Aktion, text: (ms: number) => string) => Promise<boolean>;

const StempelKontext = createContext<{ ausfuehren: Ausfuehren; melden: (text: string) => void } | null>(null);

/**
 * Führt Stempel-Aktionen aus: kurze Vibration (wo das Gerät sie kann) und für 5 Sekunden
 * eine Leiste „Rückgängig“.
 */
export function StempelProvider({ children }: { children: ReactNode }) {
  const [meldung, setMeldung] = useState<Meldung | null>(null);
  const timer = useRef<number>();

  const zeige = useCallback((m: Meldung) => {
    window.clearTimeout(timer.current);
    setMeldung(m);
    timer.current = window.setTimeout(() => setMeldung(null), 5000);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const ausfuehren = useCallback<Ausfuehren>(
    async (aktion, text) => {
      const jetzt = Date.now();
      try {
        const umkehr = await stempeln(aktion, jetzt);
        try {
          navigator.vibrate?.(12);
        } catch {
          // iOS kennt keine Vibration im Browser.
        }
        zeige({ text: text(jetzt), umkehr });
        return true;
      } catch (e) {
        console.error(e);
        zeige({ text: e instanceof NichtErlaubt ? e.message : 'Das ließ sich nicht speichern. Bitte versuch es noch einmal.' });
        return false;
      }
    },
    [zeige],
  );

  const melden = useCallback((text: string) => zeige({ text }), [zeige]);

  const zurueck = async () => {
    if (!meldung?.umkehr) return;
    window.clearTimeout(timer.current);
    const umkehr = meldung.umkehr;
    setMeldung(null);
    try {
      await rueckgaengig(umkehr);
    } catch (e) {
      console.error(e);
      zeige({ text: 'Das ließ sich nicht mehr rückgängig machen.' });
    }
  };

  return (
    <StempelKontext.Provider value={{ ausfuehren, melden }}>
      {children}
      {meldung && (
        <div className="leiste" role="status" aria-live="polite">
          <span>{meldung.text}</span>
          {meldung.umkehr && (
            <button type="button" className="textknopf" onClick={zurueck}>
              Rückgängig
            </button>
          )}
        </div>
      )}
    </StempelKontext.Provider>
  );
}

export function useStempel() {
  const k = useContext(StempelKontext);
  if (!k) throw new Error('StempelProvider fehlt');
  return k;
}
