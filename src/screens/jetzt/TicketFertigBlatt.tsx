import type { Ergebnis } from '../../logik/typen';
import { Blatt } from '../../ui/Blatt';

export function TicketFertigBlatt({
  nummer,
  onSchliessen,
  onErgebnis,
}: {
  nummer: string;
  onSchliessen: () => void;
  onErgebnis: (e: Ergebnis) => void;
}) {
  const knoepfe: [Ergebnis, string][] = [
    ['geloest', 'Gelöst'],
    ['weitergeleitet', 'Weitergeleitet'],
    ['wartet', 'Wartet auf Kunde'],
  ];
  return (
    <Blatt titel={`Ticket ${nummer} fertig`} onSchliessen={onSchliessen} klein>
      <div className="stapel">
        {knoepfe.map(([e, text]) => (
          <button key={e} type="button" className="knopf ergebnis-knopf" onClick={() => onErgebnis(e)}>
            {text}
          </button>
        ))}
      </div>
    </Blatt>
  );
}
