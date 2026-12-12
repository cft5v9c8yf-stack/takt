/**
 * Packs the build in dist-einzeln into one HTML file for the preview in the
 * iPhone frame (docs/geraete): CSS and JS inline, fonts as data URIs (woff2 only).
 * The service worker is left out; its loader fails quietly in the frame.
 * Output: dist-einzeln/stundenbuch.html
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dir = 'dist-einzeln';
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const cssHref = /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"/.exec(html)?.[1];
const jsSrc = /<script type="module"[^>]*src="\.\/([^"]+)"/.exec(html)?.[1];
if (!cssHref || !jsSrc) throw new Error('Unexpected index.html shape');

let css = readFileSync(join(dir, cssHref), 'utf8');
css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\("woff"\)/g, '');
css = css.replace(/url\(([^)]+\.woff2)\)/g, (_, f) => {
  const data = readFileSync(join(dir, 'assets', basename(f))).toString('base64');
  return `url(data:font/woff2;base64,${data})`;
});
const js = readFileSync(join(dir, jsSrc), 'utf8').replace(/<\/script/gi, '<\\/script');
const themeScript = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

const out = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Stundenbuch</title>
<script>${themeScript}</script>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${js}</script>
</body>
</html>
`;
writeFileSync(join(dir, 'stundenbuch.html'), out);
console.log(`dist-einzeln/stundenbuch.html, ${Math.round(out.length / 1024)} KB`);
