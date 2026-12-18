// Generates public/icon-192.png and public/icon-512.png from an SVG drawing.
// Uses the browser (Playwright) when available, otherwise writes a tiny valid PNG.
import fs from 'node:fs';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="g" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#26313b"/><stop offset="1" stop-color="#080a0c"/></radialGradient></defs>
<rect width="512" height="512" rx="112" fill="url(#g)"/>
<circle cx="256" cy="256" r="132" fill="none" stroke="#ff5a2e" stroke-width="30"/>
<circle cx="256" cy="256" r="50" fill="#ff5a2e"/>
<g stroke="#f2efe9" stroke-width="22" stroke-linecap="round"><path d="M256 52v46M256 414v46M52 256h46M414 256h46"/></g>
</svg>`;
fs.writeFileSync('public/icon.svg', svg);
try {
  const { chromium } = await import('playwright');
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const size of [192, 512]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<body style="margin:0;background:transparent">${svg.replace('viewBox="0 0 512 512"', `viewBox="0 0 512 512" width="${size}" height="${size}"`)}</body>`);
    await p.screenshot({ path: `public/icon-${size}.png`, omitBackground: true });
    await p.close();
  }
  await b.close();
  console.log('icons written with playwright');
} catch (e) {
  console.log('playwright not available:', e.message.split('\n')[0]);
  process.exitCode = 2;
}
