// Aufruf: node scripts/e2e/monatstest.cjs  (Playwright mit Chromium muss vorhanden sein)
// Monatstest: November 2026 wie im Alltag bedienen und am Ende gegen eigene Rechnung prüfen.
const { chromium, devices } = require('playwright');
// Vorher: npm run build && npx vite preview --port 4173 (Pfad /stundenbuch/ oder BASE_PATH setzen)
const B = process.env.TAKT_URL ?? 'http://localhost:4173/stundenbuch/';
const MIN = 60000;
const de = (iso) => iso.split('-').reverse().join('.');
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const fmt = (min) => `${min < 0 ? '−' : ''}${Math.floor(Math.abs(min) / 60)}:${String(Math.abs(min) % 60).padStart(2, '0')}`;
const plus = (s, d) => { const m = hm(s) + d; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  const probleme = [];
  const pruefe = (was, ist, soll) => { if (String(ist).trim() !== String(soll).trim()) probleme.push(`${was}: ist „${ist}“, soll „${soll}“`); };

  await page.clock.install({ time: new Date('2026-11-02T07:00:00+01:00') });
  await page.goto(B);
  await page.waitForSelector('text=Arbeit beginnen');
  const zu = async (datum, uhr) => { await page.clock.setSystemTime(new Date(`${datum}T${uhr}:00+01:00`)); await page.clock.runFor(1100); await page.waitForTimeout(60); };
  const jetzt = async () => { if (!page.url().endsWith('#/') && !page.url().endsWith('/stundenbuch/')) { await page.goto(B + '#/'); } await page.waitForTimeout(120); };
  const klick = async (sel) => { await page.click(sel); await page.waitForTimeout(150); };
  const ziffern = async (n) => { for (const z of n) await page.click(`.taste:text-is("${z}")`); };
  const ticket = async (nr) => { await klick('text=+ Ticket'); await ziffern(nr); await klick('[role=dialog] .knopf-haupt'); };
  const anderesTicket = async (nr) => { await klick('.textknopf:text-is("+ Anderes Ticket")'); await ziffern(nr); await klick('[role=dialog] .knopf-haupt'); };
  const intern = async (art) => { await klick('.textknopf:text-is("+ Interne Leistung")'); await klick(`[role=dialog] .wahl:text-is("${art}")`); await klick('[role=dialog] .knopf-haupt'); };
  const fertig = async (ergebnis) => { if (ergebnis) { await klick('.knopf-haupt:text-is("Ticket fertig")'); await klick(`[role=dialog] .knopf:text-is("${ergebnis}")`); } else await klick('.knopf-haupt:text-is("Fertig")'); };
  const pause = async () => klick('.knopf:text-is("Pause")');
  const weiter = async () => klick('.knopf-haupt:text-is("Weiter")');
  const feierabend = async () => klick('.feierabend-zeile button');

  // Erwartung: je Tag Netto, Pause, Ort, Ticketminuten, interne Minuten
  const erw = {};
  const tage = [];
  for (let d = 2; d <= 30; d++) {
    const datum = `2026-11-${String(d).padStart(2, '0')}`;
    const wd = new Date(`${datum}T12:00:00+01:00`).getDay(); // 0 So
    if (wd === 0 || wd === 6) continue;
    tage.push({ datum, wd, i: tage.length });
  }
  const urlaub = ['2026-11-12', '2026-11-13'];
  const krank = '2026-11-18';
  const gleitzeit = '2026-11-27';

  for (const { datum, wd, i } of tages()) {
    if (urlaub.includes(datum) || datum === krank || datum === gleitzeit) {
      erw[datum] = { netto: 0, pause: 0, typ: datum === krank ? 'krank' : datum === gleitzeit ? 'gleitzeit' : 'urlaub', ticket: 0, intern: 0 };
      continue;
    }
    // Vergessener Feierabend am 24.: wird am 25. morgens nachgetragen (siehe unten)
    const start = plus('07:30', (i % 4) * 5);
    const ort = wd === 4 ? 'buero' : 'homeoffice';
    await zu(datum, plus(start, -2));
    await jetzt();
    if (await page.locator('text=Feierabend nachtragen').count()) {
      // Vortag offen (24.): Feierabend 16:30 nachtragen
      await page.fill('[role=dialog] input[data-feld=zeit]', '16:30');
      await klick('text=Feierabend eintragen');
    }
    await zu(datum, start);
    if (ort === 'buero') await klick('.umschalter button:text-is("Büro")');
    await klick('text=Arbeit beginnen');
    const nr = String(50000 + i * 3);
    let ticketMin = 0, internMin = 0, pauseMin = 0;
    // Ticket A 40 min, Ticket B 25 min, A wieder 15 min, A gelöst
    await zu(datum, plus(start, 10)); await ticket(nr);
    await zu(datum, plus(start, 50)); await anderesTicket(String(+nr + 1));
    await zu(datum, plus(start, 75)); await klick('.ruhend .chip >> nth=0'); // A fortsetzen
    await zu(datum, plus(start, 90)); await fertig('Gelöst');
    ticketMin += 40 + 25 + 15;
    // Mo und Mi: Besprechung 30 min um 10:00
    if (wd === 1 || wd === 3) { await zu(datum, '10:00'); await intern('Team-Austausche'); await zu(datum, '10:30'); await fertig(null); internMin += 30; }
    // Mittag: Di 45 min, Fr zwei Pausen à 15, sonst 30; Mi läuft ein Ticket in die Pause hinein
    if (wd === 3) { await zu(datum, '11:40'); await ticket(String(+nr + 2)); ticketMin += 20; }
    if (wd === 5) { await zu(datum, '10:00'); await pause(); await zu(datum, '10:15'); await weiter(); pauseMin += 15; }
    const mittag = wd === 2 ? 45 : wd === 5 ? 15 : 30;
    await zu(datum, '12:00'); await pause(); await zu(datum, plus('12:00', mittag)); await weiter(); pauseMin += mittag;
    if (wd === 3) { await zu(datum, '13:00'); await fertig('Wartet auf Kunde'); ticketMin += 13 * 60 - hm(plus('12:00', mittag)); }
    // Nachmittag: Ticket C bis Feierabend (ruht danach), Do Schulung 1 h
    if (wd === 4) { await zu(datum, '13:00'); await intern('Eigene Weiterbildung (fachlich/technisch)'); await zu(datum, '14:00'); await fertig(null); internMin += 60; }
    const cStart = '14:15';
    await zu(datum, cStart); await ticket(String(+nr + 2));
    const ende = plus('16:00', (i % 5) * 10);
    if (datum === '2026-11-24') {
      // Feierabend vergessen: nichts tun, morgen wird 16:30 nachgetragen
      ticketMin += hm('16:30') - hm(cStart);
      erw[datum] = { netto: hm('16:30') - hm(start) - pauseMin, pause: pauseMin, ort, ticket: ticketMin, intern: internMin };
      continue;
    }
    await zu(datum, ende); await feierabend();
    ticketMin += hm(ende) - hm(cStart);
    erw[datum] = { netto: hm(ende) - hm(start) - pauseMin, pause: pauseMin, ort, ticket: ticketMin, intern: internMin };

    // Abwesenheiten im Voraus eintragen: am 10. Urlaub 12.–13., am 17. krank für 18., am 26. Gleitzeit 27.
    if (datum === '2026-11-10' || datum === '2026-11-17' || datum === '2026-11-26') {
      await page.goto(B + '#/verlauf'); await page.waitForTimeout(200);
      await klick('.verlauf-knoepfe .knopf:text-is("Urlaub, krank …")');
      const [von, bis, typ] = datum === '2026-11-10' ? ['2026-11-12', '2026-11-13', 'Urlaub'] : datum === '2026-11-17' ? [krank, krank, 'krank'] : [gleitzeit, gleitzeit, 'Gleitzeit-Abbau'];
      await klick(`[role=dialog] .chip:text-is("${typ}")`);
      await page.fill('[role=dialog] input[data-feld=datum] >> nth=0', de(von));
      if (typ === 'Urlaub' || typ === 'krank') await page.fill('[role=dialog] input[data-feld=datum] >> nth=1', de(bis));
      await klick('[role=dialog] .knopf-haupt');
      const meldung = await page.locator('.leiste').textContent().catch(() => '');
      if (!/eingetragen/.test(meldung)) probleme.push(`${datum}: Abwesenheit nicht eingetragen (${meldung})`);
      await page.goto(B + '#/'); await page.waitForTimeout(150);
    }
  }

  // Korrekturen am Monatsende (30.11. abends): Beginn am 5. von 07:30 auf 07:15; Ort am 10. auf Büro; Pause am 26. nachtragen 15:00–15:20
  await zu('2026-11-30', '19:00');
  await page.goto(B + '#/verlauf/2026-11-05'); await page.waitForTimeout(250);
  await klick('.ablauf-arbeit >> nth=0');
  await page.fill('[role=dialog] input[data-feld=zeit] >> nth=0', '07:15');
  await klick('text=Änderung speichern');
  erw['2026-11-05'].netto += hm('07:45') - hm('07:15'); // der 5.11. (i = 3) begann um 7:45
  await page.goto(B + '#/verlauf/2026-11-10'); await page.waitForTimeout(250);
  await klick('.tag-art button:text-is("Büro")');
  erw['2026-11-10'].ort = 'buero';
  await page.goto(B + '#/verlauf/2026-11-26'); await page.waitForTimeout(250);
  await klick('text=Pause vergessen? Hier nachtragen');
  await page.fill('[role=dialog] input[data-feld=zeit] >> nth=0', '15:00');
  await page.fill('[role=dialog] input[data-feld=zeit] >> nth=1', '15:20');
  await klick('[role=dialog] .knopf-haupt');
  erw['2026-11-26'].netto -= 20; erw['2026-11-26'].pause += 20; erw['2026-11-26'].ticket -= 20;

  // ---- Prüfen: jeder Tag im Verlauf
  let summeNetto = 0, summeSoll = 0, ho = 0, buero = 0, ticketSumme = 0, internSumme = 0;
  for (const { datum } of tages()) {
    const e = erw[datum];
    await page.goto(B + `#/verlauf/${datum}`); await page.waitForTimeout(150);
    const werte = (await page.locator('.kennwerte').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
    const netto = werte[werte.indexOf('NETTO') + 1];
    const pauseW = werte[werte.indexOf('PAUSE') + 1];
    pruefe(`${datum} Netto`, netto, fmt(e.netto));
    pruefe(`${datum} Pause`, pauseW, fmt(e.pause));
    if (e.ort) {
      const ort = await page.locator('.tag-art button[aria-pressed=true]').textContent().catch(() => '-');
      pruefe(`${datum} Ort`, ort, e.ort === 'buero' ? 'Büro' : 'Homeoffice');
      e.ort === 'buero' ? buero++ : ho++;
    }
    summeNetto += e.netto;
    summeSoll += e.typ === 'urlaub' || e.typ === 'krank' ? 0 : 480;
    ticketSumme += e.ticket; internSumme += e.intern;
  }
  const saldo = summeNetto - summeSoll;

  // ---- Auswertung Monat
  await page.goto(B + '#/auswertung'); await page.waitForTimeout(200);
  await klick('.zeitraum-wahl button:text-is("Monat")');
  await klick('.tag-kopf .icon-knopf >> nth=0'); // von Dezember? Uhr steht auf 30.11. → schon November
  const kicker = await page.locator('.tag-kopf h1').textContent();
  if (kicker !== 'November') await klick('.zeitraum-wahl button:text-is("Monat")');
  const kopf = (await page.locator('.wochen-summe').innerText()).replace(/\s+/g, ' ');
  console.log('Monat:', kopf);
  pruefe('Monat Netto', kopf.split(' ')[0], fmt(summeNetto));
  pruefe('Monat Soll', /von ([\d:]+) h/.exec(kopf)?.[1], fmt(summeSoll));
  pruefe('Monat Saldo', kopf.trim().split(' ').pop(), (saldo > 0 ? '+' : '') + fmt(saldo));
  const kw = (await page.locator('.seite > .kennwerte').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
  pruefe('Homeoffice-Tage', kw[kw.indexOf('HOMEOFFICE') + 1], `${ho} Tage`);
  pruefe('Bürotage', kw[kw.indexOf('BÜRO') + 1], `${buero} Tage`);
  pruefe('Urlaub', kw[kw.indexOf('URLAUB') + 1], '2 Tage');
  pruefe('Krank', kw[kw.indexOf('KRANK') + 1], '1 Tag');
  const wofuer = (await page.locator('.wofuer-liste').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
  pruefe('Tickets im Monat', wofuer[wofuer.indexOf('Tickets') + 1], fmt(ticketSumme));
  pruefe('Interne Leistung im Monat', wofuer[wofuer.indexOf('Interne Leistung') + 1], fmt(internSumme));
  await page.screenshot({ path: 'monat-kalender.png', fullPage: false });

  // ---- Konto (Kontostart 2.11., Startsaldo 0) und Nachweis
  const konto = (await page.locator('.konto-saldo').textContent()).trim();
  pruefe('Überstundenkonto', konto, (saldo > 0 ? '+' : '') + fmt(saldo));
  await page.goto(B + '#/nachweis/2026-11'); await page.waitForTimeout(250);
  const fuss = (await page.locator('.nw-tabelle tfoot').innerText()).split(/\s+/).filter(Boolean);
  console.log('Nachweis Summe:', fuss.join(' '));
  pruefe('Nachweis Netto', fuss[fuss.length - 3], fmt(summeNetto));
  pruefe('Nachweis Soll', fuss[fuss.length - 2], fmt(summeSoll));
  // jede Zeile: Ende − Beginn − Pause = Netto
  const zeilen = await page.locator('.nw-tabelle tbody tr').allInnerTexts();
  for (const z of zeilen) {
    const t = z.split('\t').map((x) => x.trim());
    if (t[2] && t[3] && t[4] && t[5]) {
      if (hm(t[3]) - hm(t[2]) - hm(t[4]) !== hm(t[5])) probleme.push(`Nachweiszeile geht nicht auf: ${t.join(' | ')}`);
    }
  }
  // ---- Protokoll
  await page.goto(B + '#/protokoll'); await page.waitForTimeout(250);
  const protokoll = await page.locator('.protokoll > li').count();
  console.log('Protokoll-Gruppen:', protokoll);
  console.log('Tage geprüft:', tage.length, '| Netto', fmt(summeNetto), '| Soll', fmt(summeSoll), '| Saldo', fmt(saldo));
  console.log('PROBLEME:', probleme.length ? '\n  ' + probleme.join('\n  ') : 'keine');
  console.log('FEHLER:', fehler.length ? fehler : 'keine');
  await browser.close();

  function tages() { return tage; }
})();
