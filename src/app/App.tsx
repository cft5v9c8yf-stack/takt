import { useRoute } from './route';
import { Tabbar } from './Tabbar';
import { UpdateLeiste } from './UpdateLeiste';
import { HenochMotiv } from '../ui/HenochMotiv';

export function App() {
  const route = useRoute();
  const heute = new Date();
  const kicker = heute.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="app">
      <main className="seite">
        <p className="kicker">{kicker.replace(',', ' ·')}</p>
        <h1 className="ueberschrift">Takt wird gebaut.</h1>
        <p className="neben">Diese Seite ist das Gerüst. Füge sie zum Home-Bildschirm hinzu und öffne sie im Flugmodus.</p>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0' }}>
          <HenochMotiv />
        </div>
        <p className="neben">Seite: {route.seite} · Version {__APP_VERSION__}</p>
      </main>
      <Tabbar route={route} />
      <UpdateLeiste />
    </div>
  );
}
