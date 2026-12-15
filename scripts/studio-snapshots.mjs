import fs from 'node:fs';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';

const out = process.env.QA_OUTPUT || 'qa-artifacts/after';
fs.mkdirSync(out, { recursive: true });
const server = await startQAServer(),
  browser = await launchQABrowser();
try {
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1440, 960],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 900,
      hasTouch: width < 900,
    });
    await page.goto(server.url);
    await page.evaluate(() => document.fonts.ready);
    await page
      .waitForFunction(() => !document.querySelector('[data-scene="hero"][data-state="loading"]'), null, {
        timeout: 18000,
      })
      .catch(() => {});
    await page.screenshot({ path: out + '/home-' + width + '.jpg', quality: 90, timeout: 45000 });
    console.log(
      width,
      await page.evaluate(() => ({
        mode: document.querySelector('[data-scene="hero"]')?.getAttribute('data-state') || 'rendered',
        js: performance
          .getEntriesByType('resource')
          .filter((r) => r.name.endsWith('.js'))
          .reduce((t, e) => t + e.encodedBodySize, 0),
        bytes: performance.getEntriesByType('resource').reduce((t, e) => t + e.encodedBodySize, 0),
      }))
    );
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
