import type { Ergebnis } from '../../logik/typen';
import { Blatt } from '../../ui/Blatt';

export function TicketFertigBlatt({
  nummer,
  onSchliessen,
  onErgebnis,
  onUnterbrechen,
}: {
  nummer: string;
  onSchliessen: () => void;
  onErgebnis: (e: Ergebnis) => void;
  /** Nicht fertig: Das Ticket ruht, die Arbeit läuft weiter. */
  onUnterbrechen: () => void;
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
        <div className="unterbrechen-wahl">
          <button type="button" className="knopf" onClick={onUnterbrechen}>
            Nur unterbrechen
          </button>
          <p className="neben klein">Du kommst gerade nicht weiter? Das Ticket wartet unter „Ruhend“, du arbeitest weiter und machst später mit einem Tipp daran weiter.</p>
        </div>
      </div>
    </Blatt>
  );
}
