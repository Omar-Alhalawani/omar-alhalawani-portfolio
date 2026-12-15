import fs from 'node:fs';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';

const server = await startQAServer();
const browser = await launchQABrowser();
try {
  const assets = fs.readdirSync('dist/_astro');
  const font = assets.find(
    (file) => file.startsWith('space-grotesk-latin-600-normal') && file.endsWith('.woff2')
  );
  const mono = assets.find(
    (file) => file.startsWith('jetbrains-mono-latin-400-normal') && file.endsWith('.woff2')
  );
  if (!font || !mono) throw new Error('Build the portfolio first so the self-hosted fonts are available.');
  const art = ['board', 'carrier', 'die']
    .map(
      (name, i) =>
        `<img src="data:image/webp;base64,${fs.readFileSync('public/studio/' + name + '.webp').toString('base64')}" style="position:absolute;width:100%;top:${[19, -4, -25][i]}%"/>`
    )
    .join('');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(server.url);
  await page.setContent(
    `<!doctype html><html><head><style>@font-face{font-family:Heading;src:url('${server.url}/_astro/${font}')}@font-face{font-family:Mono;src:url('${server.url}/_astro/${mono}')}*{box-sizing:border-box}body{margin:0;background:#07090b;color:#f3f3ed;font-family:Heading;width:1200px;height:630px;overflow:hidden}.art{position:absolute;left:585px;top:62px;width:590px;height:472px;background:radial-gradient(ellipse,#1b2730,transparent 72%)}.copy{position:relative;z-index:2;padding:58px 65px}.brand{font:14px Mono;color:#989fa4;letter-spacing:.06em}h1{font-size:80px;font-weight:600;line-height:1.04;letter-spacing:-5px;margin:85px 0 34px}.accent{color:#ffbd59}.label{font:14px/2 Mono;color:#ffbd59;letter-spacing:.025em}.footer{position:absolute;left:65px;right:65px;bottom:45px;border-top:1px solid #343a3e;padding-top:24px;display:flex;justify-content:space-between;font:11px Mono;color:#989fa4}</style></head><body><div class="art">${art}</div><div class="copy"><div class="brand">OA <span class="accent">//</span> SYSTEMS</div><h1>Omar<br>Alhalawani<span class="accent">.</span></h1><div class="label">ASIC VERIFICATION //<br>COMPUTER SYSTEMS ENGINEERING</div></div><div class="footer"><span>ASIC VERIFICATION · RTL · EMBEDDED SYSTEMS</span><span>OTTAWA, CANADA // CARLETON UNIVERSITY</span></div></body></html>`
  );
  await page.evaluate(() =>
    Promise.all([document.fonts.ready, ...Array.from(document.images, (i) => i.decode())])
  );
  await page.screenshot({ path: 'public/og.png' });
  console.log('Generated original 1200 × 630 social preview.');
} finally {
  await browser.close();
  await server.close();
}
