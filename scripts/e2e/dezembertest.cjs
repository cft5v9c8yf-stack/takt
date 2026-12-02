// Aufruf: node scripts/e2e/dezembertest.cjs  (vorher npm run build && npx vite preview --port 4173)
// Dezembertest: Urlaub im Monatskalender eintragen, halbe Tage am 24.12. und 31.12., Rückweg zum Kalender.
const { chromium, devices } = require('playwright');
const B = process.env.TAKT_URL ?? 'http://localhost:4173/stundenbuch/';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  const probleme = [];
  const pruefe = (was, ist, soll) => {
    if (String(ist).trim() !== String(soll).trim()) probleme.push(`${was}: ist „${ist}“, soll „${soll}“`);
  };
  const klick = async (sel) => {
    await page.click(sel);
    await page.waitForTimeout(150);
  };
  const zelle = (tag) => page.locator('.kalender-tag').filter({ has: page.locator(`.k-nr:text-is("${tag}")`) });
  const wert = async (tag) => (await zelle(tag).locator('.k-wert').textContent()).trim();
  const kennwert = async (titel) => {
    const text = await page.locator('.kennwerte').innerText();
    const z = text.split('\n').map((s) => s.trim());
    return z[z.findIndex((s) => s.toUpperCase() === titel.toUpperCase()) + 1];
  };

  await page.clock.install({ time: new Date('2026-12-02T07:00:00+01:00') });
  await page.goto(B);
  await page.waitForSelector('text=Arbeit beginnen');

  // Monatskalender öffnen
  await page.goto(B + '#/auswertung');
  await klick('.zeitraum-wahl button:text-is("Monat")');
  pruefe('24.12. ohne Eintrag zeigt ½', await wert('24'), '½');

  // 24.12. antippen: Blatt bleibt im Kalender, Urlaub mit einem Tipp
  await zelle('24').click();
  await page.waitForSelector('[role=dialog]');
  const satz24 = await page.locator('[role=dialog] .satz-unter').textContent();
  pruefe('Satz 24.12.', satz24, 'Donnerstag. Heiligabend ist ein halber Arbeitstag, den halben Tag schenkt dir Diamant. Dein Soll sind 4:00 Stunden.');
  pruefe('kein ½ Urlaub am 24.12.', await page.locator('[role=dialog] .chip:text-is("½ Urlaub")').count(), 0);
  await klick('[role=dialog] .chip:text-is("Urlaub")');
  pruefe('Blatt zu', await page.locator('[role=dialog]').count(), 0);
  pruefe('Kalender bleibt', await page.locator('.kalender').count(), 1);
  pruefe('24.12. Urlaub', await wert('24'), 'U');
  pruefe('Urlaub nach 24.12.', await kennwert('Urlaub'), '½ Tag');

  // 23.12.: halber Urlaub
  await zelle('23').click();
  await klick('[role=dialog] .chip:text-is("½ Urlaub")');
  pruefe('23.12. halb', await wert('23'), '½ U');
  pruefe('Urlaub nach 23.12.', await kennwert('Urlaub'), '1 Tag');

  // 21.–31.12. als Zeitraum: 8 Arbeitstage, davon zwei halbe
  await zelle('21').click();
  await klick('[role=dialog] .textknopf:text-is("Mehrere Tage eintragen")');
  // Über die Tastatur: „3112“ wird „31.12.“ im laufenden Jahr
  const bisFeld = page.locator('[role=dialog] input[data-feld=datum] >> nth=1');
  await bisFeld.click();
  // Die Seite dahinter tickt jede Sekunde: das Feld muss trotzdem den Fokus behalten.
  await page.clock.runFor(3000);
  await page.waitForTimeout(300);
  pruefe('Fokus bleibt im Feld', await bisFeld.evaluate((e) => e === document.activeElement), true);
  await bisFeld.pressSequentially('3112');
  pruefe('Datum getippt', await bisFeld.inputValue(), '31.12');
  // Uhrzeit über die Tastatur im Blatt „Arbeitszeit“
  await klick('[role=dialog] .umschalter button:text-is("Arbeitszeit")');
  const beginnFeld = page.locator('[role=dialog] input[data-feld=zeit] >> nth=0');
  await beginnFeld.click();
  await page.waitForTimeout(100);
  await beginnFeld.pressSequentially('745');
  pruefe('Zeit getippt', await beginnFeld.inputValue(), '7:45');
  await beginnFeld.blur();
  pruefe('Zeit ergänzt', await beginnFeld.inputValue(), '07:45');
  await klick('[role=dialog] .umschalter button:text-is("Urlaub, krank")');
  await klick('[role=dialog] .chip:text-is("Urlaub")');
  await klick('[role=dialog] .knopf-haupt');
  const meldung = await page.locator('.toast, [role=status]').first().textContent().catch(() => '');
  pruefe('Meldung Zeitraum', meldung.includes('8 Tage als Urlaub eingetragen, das sind 7 Tage Urlaub.'), true);
  pruefe('Urlaub Dezember', await kennwert('Urlaub'), '7 Tage');
  pruefe('23.12. jetzt ganz', await wert('23'), 'U');
  pruefe('25.12. bleibt Feiertag', await wert('25'), 'F');

  // Wieder Arbeitstag am 22.12.
  await zelle('22').click();
  await klick('[role=dialog] .chip:text-is("Arbeitstag")');
  pruefe('22.12. wieder Arbeit', await wert('22'), '');
  pruefe('Urlaub nach 22.12.', await kennwert('Urlaub'), '6 Tage');

  // Tag ansehen und zurück zum Kalender
  await zelle('3').click();
  await klick('[role=dialog] .textknopf:text-is("Tag ansehen")');
  pruefe('Tagesansicht', await page.locator('.zeitraum-wahl button[aria-pressed=true]').textContent(), 'Tag');
  await klick('.zurueck-monat');
  pruefe('zurück im Monat', await page.locator('.kalender').count(), 1);
  pruefe('Monat Dezember', await page.locator('.tag-kopf h1').textContent(), 'Dezember');

  // Ansicht bleibt nach einem Seitenwechsel
  await page.goto(B + '#/verlauf');
  await page.waitForTimeout(200);
  await page.goto(B + '#/auswertung');
  await page.waitForTimeout(200);
  pruefe('Monat bleibt gewählt', await page.locator('.kalender').count(), 1);

  // In den Januar voraus blättern, um Urlaub zu planen
  await klick('.tag-kopf button[aria-label="Weiter"]');
  pruefe('Januar', await page.locator('.tag-kopf h1').textContent(), 'Januar');
  await zelle('1').click();
  pruefe('Neujahr ohne Auswahl', await page.locator('[role=dialog] .chip').count(), 0);
  await page.keyboard.press('Escape');

  // Verlauf und Nachweis benennen die halben Tage
  await page.goto(B + '#/verlauf/2026-12-24');
  await page.waitForTimeout(200);
  await page.goto(B + '#/nachweis/2026-12');
  await page.waitForTimeout(300);
  const nachweis = await page.locator('body').innerText();
  pruefe('Nachweis 31.12.', /Urlaub/.test(nachweis), true);
  pruefe('Nachweis Urlaubssumme', /6 · 0 · 1/.test(nachweis), true); // 26.12.2026 ist ein Samstag

  // Einstellungen: Schalter für halbe Tage
  await page.goto(B + '#/einstellungen');
  await page.waitForTimeout(200);
  pruefe('Schalter', await page.locator('label.haken:has-text("Heiligabend und Silvester") input').isChecked(), true);

  // Jetzt am 24.12. mit neuem Speicher: halber Tag wird genannt
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const p2 = await ctx2.newPage();
  await p2.clock.install({ time: new Date('2026-12-24T07:30:00+01:00') });
  await p2.goto(B);
  await p2.waitForSelector('text=Arbeit beginnen');
  pruefe('Jetzt 24.12.', await p2.locator('.satz').first().textContent(), 'Heute ist Heiligabend. Du arbeitest nur einen halben Tag, dein Soll sind 4 Stunden.');

  // Barrierefreiheit des Blatts
  const axe = process.env.AXE_JS;
  if (axe) {
    await page.goto(B + '#/auswertung');
    await page.waitForTimeout(200);
    await zelle('24').click();
    await page.waitForTimeout(500); // Blatt fertig eingeblendet
    await page.addScriptTag({ path: axe });
    const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ') + ' – ' + n.any.map((x) => x.message).join('; ')).join(' | ')));
    if (r.length) probleme.push('axe: ' + r.join(', '));
    await page.screenshot({ path: process.env.BILD ?? 'dezember-blatt.png' });
  }

  console.log('PROBLEME:', probleme.length ? '\n  ' + probleme.join('\n  ') : 'keine');
  console.log('FEHLER:', fehler.length ? fehler.join('\n') : 'keine');
  await browser.close();
  process.exit(probleme.length || fehler.length ? 1 : 0);
})();
