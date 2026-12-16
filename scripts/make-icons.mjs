// Renders the app icon SVG to PNGs: public/icons (web app), and if android/ exists, the Android
// launcher icons and splash screens. Run: node scripts/make-icons.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

// Full-bleed background so it also works as a maskable icon (safe zone is the inner 80%).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f6b"/><stop offset="1" stop-color="#ff8f6b"/></linearGradient>
    <linearGradient id="seal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#38bdf8"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <circle cx="256" cy="230" r="120" fill="#ffd27a" opacity="0.9"/>
  <path d="M0 400 Q256 350 512 400 V512 H0Z" fill="#1d2033"/>
  <g transform="translate(256 290)">
    <path d="M-170 -150 Q0 -190 170 -150 L164 -122 Q0 -158 -164 -122Z" fill="#1d2033"/>
    <rect x="-150" y="-124" width="300" height="30" rx="6" fill="#e0442b"/>
    <rect x="-128" y="-72" width="256" height="24" rx="6" fill="#e0442b"/>
    <rect x="-112" y="-124" width="34" height="200" rx="10" fill="#e0442b"/>
    <rect x="78" y="-124" width="34" height="200" rx="10" fill="#e0442b"/>
    <rect x="-16" y="-98" width="32" height="30" fill="#e0442b"/>
    <rect x="-78" y="-48" width="156" height="112" rx="8" fill="url(#seal)" opacity="0.92"/>
    <text x="0" y="36" text-anchor="middle" font-family="Arial Black, Impact, sans-serif" font-size="88" font-weight="900" fill="#fff" stroke="#1d2033" stroke-width="10" paint-order="stroke">×2</text>
  </g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon.svg', svg);
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: false });
  await page.close();
}

// Android: launcher icons, adaptive-icon foreground (art scaled into the 66% safe zone), splashes.
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const pngSize = (file) => {
    const b = readFileSync(file);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  };
  const inner = svg.replace('<g transform="translate(256 290)">', '<g transform="translate(256 262) scale(0.66) translate(0 28)">');
  const render = async (markup, w, h, file, bg = 'transparent') => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<html><body style="margin:0;background:${bg};display:grid;place-items:center;height:100vh">${markup}</body></html>`);
    await page.screenshot({ path: file, omitBackground: bg === 'transparent' });
    await page.close();
  };
  for (const dir of readdirSync(res)) {
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'splash.png']) {
      const file = `${res}/${dir}/${name}`;
      if (!existsSync(file)) continue;
      const [w, h] = pngSize(file);
      if (name === 'splash.png') {
        const s = Math.round(Math.min(w, h) * 0.42);
        await render(svg.replace('<svg ', `<svg width="${s}" height="${s}" style="border-radius:${s * 0.22}px" `), w, h, file, '#1d2033');
      } else if (name === 'ic_launcher_foreground.png') {
        await render(inner.replace('<svg ', `<svg width="${w}" height="${h}" `), w, h, file);
      } else {
        const round = name.includes('round') ? 'border-radius:50%;' : `border-radius:${w * 0.18}px;`;
        await render(svg.replace('<svg ', `<svg width="${w}" height="${h}" style="${round}overflow:hidden" `), w, h, file);
      }
    }
  }
  console.log('android icons and splash screens written');
}
await browser.close();
console.log('icons written to public/icons');
