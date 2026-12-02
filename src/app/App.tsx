import { useEffect } from 'react';
import { fordereDauerhaftenSpeicher, initialisiere } from '../daten/aktionen';
import { useGrunddaten } from '../daten/hooks';
import type { Darstellung } from '../logik/typen';
import { JetztSeite } from '../screens/jetzt/JetztSeite';
import { VerlaufSeite } from '../screens/verlauf/VerlaufSeite';
import { AuswertungSeite } from '../screens/auswertung/AuswertungSeite';
import { EinstellungenSeite } from '../screens/einstellungen/EinstellungenSeite';
import { ProtokollSeite } from '../screens/einstellungen/ProtokollSeite';
import { NachweisSeite } from '../screens/nachweis/NachweisSeite';
import { useRoute } from './route';
import { StempelProvider } from './Stempel';
import { Tabbar } from './Tabbar';
import { UpdateLeiste } from './UpdateLeiste';

export function App() {
  const route = useRoute();
  const g = useGrunddaten();

  useEffect(() => {
    initialisiere().catch((e) => console.error(e));
    void fordereDauerhaftenSpeicher();
  }, []);

  useDarstellung(g?.einst.darstellung);

  return (
    <StempelProvider>
      <div className="app">
        <main className="seite">
          {!g ? null : route.seite === 'jetzt' ? (
            <JetztSeite g={g} />
          ) : route.seite === 'verlauf' ? (
            <VerlaufSeite g={g} datum={route.datum} />
          ) : route.seite === 'auswertung' ? (
            <AuswertungSeite g={g} />
          ) : route.seite === 'einstellungen' ? (
            <EinstellungenSeite g={g} />
          ) : route.seite === 'protokoll' ? (
            <ProtokollSeite g={g} />
          ) : (
            <NachweisSeite g={g} monat={route.monat} />
          )}
        </main>
        {/* Auf dem Nachweis (weißes Blatt) stünde das Glas unleserlich über der Tabelle; zurück geht es oben. */}
        {route.seite !== 'nachweis' && <Tabbar route={route} />}
        <UpdateLeiste />
      </div>
    </StempelProvider>
  );
}

/** Hell, dunkel oder wie das System; für den ersten Aufbau auch in localStorage gemerkt. */
function useDarstellung(d: Darstellung | undefined) {
  useEffect(() => {
    if (!d) return;
    const root = document.documentElement;
    if (d === 'hell') root.setAttribute('data-theme', 'light');
    else if (d === 'dunkel') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    try {
      localStorage.setItem('stundenbuch:darstellung', d);
    } catch {
      // Ohne localStorage gilt die Einstellung erst nach dem Laden der Daten.
    }
  }, [d]);
}
