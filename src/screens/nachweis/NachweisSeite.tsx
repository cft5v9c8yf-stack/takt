import { useRechnung } from '../../app/rechnung';
import { geheZu, href } from '../../app/route';
import { useUhr, type Grunddaten } from '../../daten/hooks';
import { nachweis } from '../../logik/nachweis';
import { nachweisCsv } from '../../logik/csv';
import { nachweisPdf } from '../../logik/nachweisPdf';
import { dateiWeitergeben } from '../../app/datei';
import { sollRegel } from '../../logik/tag';
import {
  formatDauer,
  formatSaldo,
  formatUhrzeit,
  kurzesDatum,
  monatTitel,
  monatVon,
  plusMonate,
  wochentagKurz,
  wochentageText,
  formatZahl,
} from '../../logik/zeit';
import { IconDrucken, IconPfeilLinks, IconPfeilRechts, IconZurueck } from '../../ui/Icons';

const d = (ms: number | null) => (ms === null ? '' : formatDauer(ms));
const u = (ms: number | null) => (ms === null ? '' : formatUhrzeit(ms));

/**
 * Stundennachweis eines Monats zum Unterschreiben: DIN A4 hoch, als PDF-Datei aus der App
 * (geht auch in der Home-Bildschirm-App des iPhones, wo window.print() nichts tut).
 */
export function NachweisSeite({ g, monat: gewaehlt }: { g: Grunddaten; monat?: string }) {
  const jetzt = useUhr();
  const { heute, roh, kontext } = useRechnung(g, jetzt);
  const monat = gewaehlt ?? monatVon(heute);
  const n = nachweis(monat, roh, kontext, g.einst.kontoStartsaldoMin);
  const regel = sollRegel(`${monat}-01`, g.einst.sollRegeln);
  const s = n.summe;

  return (
    <>
      <div className="nicht-drucken">
        <div className="seite-kopf">
          <a className="textknopf links" href={href({ seite: 'einstellungen' })}>
            <IconZurueck groesse={20} /> Einstellungen
          </a>
        </div>
        <div className="tag-kopf">
          <button type="button" className="icon-knopf" onClick={() => geheZu({ seite: 'nachweis', monat: plusMonate(monat, -1) })} aria-label="Vorheriger Monat">
            <IconPfeilLinks />
          </button>
          <div className="tag-kopf-mitte">
            <p className="kicker">Stundennachweis</p>
            <h1 className="ueberschrift">{monatTitel(monat)}</h1>
          </div>
          {monat < monatVon(heute) ? (
            <button type="button" className="icon-knopf" onClick={() => geheZu({ seite: 'nachweis', monat: plusMonate(monat, 1) })} aria-label="Nächster Monat">
              <IconPfeilRechts />
            </button>
          ) : (
            <span className="icon-knopf" aria-hidden="true" />
          )}
        </div>
        <button
          type="button"
          className="knopf knopf-haupt nachweis-drucken"
          onClick={() =>
            dateiWeitergeben(
              `stundennachweis-${monat}.pdf`,
              nachweisPdf(n, { monat, name: g.einst.name, regel, heute }),
              'application/pdf',
            ).catch((e) => console.error(e))
          }
        >
          <IconDrucken /> Als PDF sichern oder drucken
        </button>
        <button
          type="button"
          className="knopf"
          onClick={() =>
            dateiWeitergeben(
              `stundennachweis-${monat}.csv`,
              nachweisCsv(n, g.einst.name, monatTitel(monat)),
              'text/csv;charset=utf-8',
            ).catch((e) => console.error(e))
          }
        >
          Als Tabelle für Excel sichern
        </button>
        <p className="neben klein">
          Die App macht daraus eine PDF-Datei, eine Seite DIN A4. Auf dem iPhone öffnet sich das Teilen-Blatt: Dort kannst
          du drucken, in Dateien sichern oder per Mail schicken. Am PC wird die Datei geladen.
        </p>
        <button type="button" className="textknopf nur-maus" onClick={() => window.print()}>
          Direkt im Browser drucken
        </button>
      </div>

      <article className="nachweis" aria-label={`Stundennachweis ${monatTitel(monat)}`}>
        <header className="nw-kopf">
          <div>
            <h1>Arbeitszeitnachweis</h1>
            <p>{monatTitel(monat)}</p>
          </div>
          <dl>
            <div>
              <dt>Name</dt>
              <dd>{g.einst.name || ' '}</dd>
            </div>
            <div>
              <dt>Sollarbeitszeit</dt>
              <dd>
                {formatDauer(regel.tagessollMin * 60_000)} h an {wochentageText(regel.arbeitstage)}
              </dd>
            </div>
          </dl>
        </header>

        <table className="nw-tabelle">
          <thead>
            <tr>
              <th className="links">Datum</th>
              <th className="links">Ort</th>
              <th>Beginn</th>
              <th>Ende</th>
              <th>Pause</th>
              <th>Netto</th>
              <th>Soll</th>
              <th>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {n.zeilen.map((z) => (
              <tr key={z.tag.datum} className={z.wochenende ? 'nw-frei' : undefined}>
                <td className="links">
                  {wochentagKurz(z.tag.datum)} {kurzesDatum(z.tag.datum).slice(0, 6)}
                </td>
                <td className="links">{z.art}</td>
                <td>{u(z.beginn)}</td>
                <td>{z.tag.laeuft ? 'läuft' : u(z.ende)}</td>
                <td>{d(z.pauseMs)}</td>
                <td>{d(z.nettoMs)}</td>
                <td>{d(z.sollMs)}</td>
                <td>{z.saldoMs === null ? '' : formatSaldo(z.saldoMs)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="links" colSpan={4}>
                Summe
              </td>
              <td>{formatDauer(n.pauseMs)}</td>
              <td>{formatDauer(s.nettoMs)}</td>
              <td>{formatDauer(n.sollMs)}</td>
              <td>{formatSaldo(s.saldoMs)}</td>
            </tr>
          </tfoot>
        </table>

        <section className="nw-zusammen">
          <dl>
            <div>
              <dt>Arbeitstage</dt>
              <dd>
                {s.arbeitstage} (Homeoffice {s.homeoffice}, Büro {s.buero})
              </dd>
            </div>
            <div>
              <dt>Urlaub · krank · Feiertage</dt>
              <dd>
                {formatZahl(s.urlaub)} · {s.krank} · {s.feiertage}
              </dd>
            </div>
            {s.gleitzeit > 0 && (
              <div>
                <dt>Gleitzeit-Abbau</dt>
                <dd>{s.gleitzeit}</dd>
              </div>
            )}
          </dl>
          <dl>
            <div>
              <dt>Überstunden Vormonat</dt>
              <dd>{formatSaldo(n.uebertragMs)}</dd>
            </div>
            <div>
              <dt>Saldo dieses Monats</dt>
              <dd>{formatSaldo(s.saldoMs)}</dd>
            </div>
            <div>
              <dt>Überstunden am Monatsende</dt>
              <dd>
                <strong>{formatSaldo(n.standMs)}</strong>
              </dd>
            </div>
          </dl>
        </section>

        <p className="nw-hinweis">
          Pause ist die Zeit zwischen Beginn und Ende, in der nicht gearbeitet wurde. Erstellt am {kurzesDatum(heute)}. Jede
          nachträgliche Korrektur ist im Änderungsprotokoll der App festgehalten.
        </p>

        <footer className="nw-unterschriften">
          <div>
            <span />
            <p>Ort, Datum, Unterschrift Mitarbeiter</p>
          </div>
          <div>
            <span />
            <p>Ort, Datum, Unterschrift Arbeitgeber</p>
          </div>
        </footer>
      </article>
    </>
  );
}
