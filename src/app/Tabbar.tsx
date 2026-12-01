import { href, type Route } from './route';
import { IconBalken, IconLinien, IconSonne } from '../ui/Icons';

const reiter = [
  { seite: 'jetzt', titel: 'Jetzt', Icon: IconSonne },
  { seite: 'verlauf', titel: 'Verlauf', Icon: IconLinien },
  { seite: 'auswertung', titel: 'Auswertung', Icon: IconBalken },
] as const;

export function Tabbar({ route }: { route: Route }) {
  return (
    <nav className="tabbar" aria-label="Hauptnavigation">
      <div className="tabbar-innen">
        {reiter.map(({ seite, titel, Icon }) => (
          <a key={seite} href={href({ seite })} aria-current={route.seite === seite ? 'page' : undefined}>
            <Icon />
            {titel}
          </a>
        ))}
      </div>
    </nav>
  );
}
