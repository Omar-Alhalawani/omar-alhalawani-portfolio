import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';

const local = process.env.QA_BASE_URL ? null : await startQAServer();
const base = process.env.QA_BASE_URL || local.url;
const output = process.env.QA_OUTPUT || 'qa-artifacts';
fs.mkdirSync(output, { recursive: true });
const browser = await launchQABrowser();
const result = {
  date: new Date().toISOString(),
  applicationCommit: process.env.QA_SOURCE_COMMIT || null,
  base,
  pointer: false,
  nativeTabSwitch: false,
  physicalDeviceBenchmark: false,
  delayedControls: [],
  errors: [],
};
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  const toggle = page.locator('.package button');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  result.pointer = true;
  await page.goto(base + '/contact', { waitUntil: 'networkidle' });
  const surface = page.locator('.map svg');
  await surface.scrollIntoViewIfNeeded();
  await page.waitForSelector('.map svg[tabindex="0"]');
  const original = await surface.locator('.arcs').getAttribute('d'),
    rect = await surface.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 + 100, rect.y + rect.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(d => document.querySelector('.map path.arcs').getAttribute('d') !== d, original);
  assert.equal(await page.locator('.map input, .map button').count(), 0);
  assert.equal(await surface.evaluate(el => document.activeElement === el), false, 'Dragging must not focus the globe');
  assert.equal(await surface.evaluate(el => getComputedStyle(el).userSelect), 'none');
  const afterDrag = await surface.locator('.arcs').getAttribute('d');
  await surface.click({ position: { x: rect.width * .75, y: rect.height / 2 } });
  await page.waitForFunction(d => document.querySelector('.map path.arcs').getAttribute('d') !== d, afterDrag);
  // Hold each model's code in flight to reproduce the first-click race under
  // network latency. Controls must wait, then accept exactly the first action.
  for (const [path, id, chunk, button, key, expected] of [
    ['/projects/fifo', 'fifo-demo', 'FifoDemo', 'Clock one cycle', 'count', 1],
    ['/projects/fpga-arithmetic', 'fpga-demo', 'FpgaDemo', 'Load A', 'a', 21],
  ]) {
    const modelPage = await context.newPage();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await modelPage.route(`**/${chunk}.*.js`, async (route) => {
      await gate;
      await route.continue();
    });
    // The demo may already intersect the viewport at first paint. Network
    // idle cannot occur while its deliberately intercepted import is held.
    const requested = modelPage.waitForRequest(`**/${chunk}.*.js`);
    await modelPage.goto(base + path, { waitUntil: 'domcontentloaded' });
    const model = modelPage.locator(`#${id}`);
    await model.scrollIntoViewIfNeeded();
    await requested;
    assert.equal(await model.getAttribute('data-ready'), 'false');
    assert.ok(
      await model
        .locator('input,button')
        .evaluateAll((elements) => elements.every((el) => el.matches(':disabled')))
    );
    release();
    await modelPage.waitForFunction((id) => document.getElementById(id)?.dataset.ready === 'true', id);
    await modelPage.getByRole('button', { name: button, exact: button === 'Load A' }).click();
    await modelPage.waitForFunction(
      ({ id, key, expected }) => JSON.parse(document.getElementById(id).dataset.state)[key] === expected,
      { id, key, expected }
    );
    result.delayedControls.push({ route: path, disabledWhileLoading: true, firstActionAccepted: true });
    await modelPage.close();
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  result.errors.push(error.stack || error.message);
  process.exitCode = 1;
  console.error(error);
} finally {
  fs.writeFileSync(`${output}/interaction-results.json`, JSON.stringify(result, null, 2));
  await browser.close();
  await local?.close();
}
