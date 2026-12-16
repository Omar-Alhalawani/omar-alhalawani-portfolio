import assert from 'node:assert/strict';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';

const server = await startQAServer(),
  browser = await launchQABrowser();
const errors = [];
const sizes = [
  [320, 568],
  [375, 812],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390],
  [1024, 600],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];
const models = ['fifo', 'fpga-arithmetic', 'lumalink', 'emg', 'mini-lysimeter', 'cubex'];
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  page.setDefaultTimeout(40000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (/webgl/.test(type)) return null;
      return original.call(this, type, ...args);
    };
  });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const model = page.locator('.demo');
  const state = async () => JSON.parse(await model.getAttribute('data-state'));
  const center = async (loc) =>
    loc.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const load = async (id) => {
    await page.goto(server.url + '/projects/' + id, { waitUntil: 'load' });
    await page.getByText('Try the model', { exact: true }).tap();
    await model.locator('input:enabled').first().waitFor({ state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
  };
  for (const id of models) {
    await load(id);
    if (id === 'fifo') {
      const step = btn('Clock one cycle');
      for (let i = 0; i < 8; i++) {
        await model.locator('[type=number]').fill(String(160 + i));
        await step.tap();
      }
      assert.equal((await state()).count, 8);
      assert.equal((await state()).wrPtr, 0);
      await page.getByLabel('rd_ready').tap();
      await step.tap();
      assert.equal((await state()).count, 7);
      assert.equal((await state()).output, 160);
      assert.match(await page.locator('.demo-message').textContent(), /blocked at full/);
      await step.tap();
      assert.equal((await state()).count, 7);
      assert.equal((await state()).output, 161);
      const words = model.locator('.flight');
      assert.deepEqual(await words.allTextContents(), ['A7', 'A1']);
      assert.deepEqual(
        await words.evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).animationName)),
        ['write-word', 'read-word']
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.ok(
        await words.evaluateAll((nodes) => nodes.every((n) => getComputedStyle(n).animationName === 'none'))
      );
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await btn('Reset + clock').tap();
      const cell = page.getByRole('button', { name: /^Slot 1\b/ });
      await center(cell);
      await cell.tap();
      assert.match(await page.locator('.inspection').textContent(), /10100001Inactive/);
      await model.locator('summary').tap();
      assert.equal(await model.locator('tbody tr').count(), 8);
      await model.locator('summary').tap();
    }
    if (id === 'fpga-arithmetic') {
      await btn('Load A').tap();
      await center(page.locator('.zed'));
      await page.getByLabel('SW7').tap();
      await btn('Load B').tap();
      await btn('Subtract').tap();
      assert.equal((await state()).a, 21);
      assert.equal((await state()).b, 149);
      assert.match(await page.locator('.demo-message').textContent(), /128 .*0x80/);
      assert.equal(await page.locator('.led.on').count(), 1);
      await btn('Clear').tap();
      assert.equal((await state()).switches, 149);
      assert.equal((await state()).subtract, false);
    }
    if (id === 'lumalink') {
      const input = page.locator('#optical-message');
      await input.fill('T E');
      await btn('Transmit').tap();
      await page.locator('[data-pulse="on"]').waitFor();
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await page.locator('[data-pulse="off"]').waitFor();
      await page.waitForTimeout(700);
      const old = await page.locator('[data-tape] [data-progress=done]').count();
      await page.waitForTimeout(750);
      assert.equal(await page.locator('[data-tape] [data-progress=done]').count(), old);
      await center(page.locator('.instrument'));
      await page.waitForFunction(() => document.querySelector('[data-decoded]').textContent === 'T E');
      await input.fill('SOS');
      await btn('Transmit').tap();
      await btn('Stop').tap();
      assert.equal(await model.getAttribute('data-pulse'), 'off');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await btn('Transmit').tap();
      assert.equal(await page.locator('[data-decoded]').textContent(), 'SOS');
      assert.equal(await model.getAttribute('data-pulse'), 'off');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
    if (id === 'emg' || id === 'mini-lysimeter') {
      const slider = page.getByRole('slider');
      const before = await model.locator('dl').textContent();
      await slider.press('End');
      assert.notEqual(await model.locator('dl').textContent(), before);
      if (id === 'mini-lysimeter') {
        await btn('Log sample').tap();
        assert.match(await page.locator('.demo-message').textContent(), /\d\d:\d\d:\d\d, 419, /);
      } else assert.equal(await model.locator('[data-window]').getAttribute('d'), '');
    }
    if (id === 'cubex') {
      const range = model.getByRole('slider');
      const tool = model.locator('.tool');
      await center(range);
      const start = await tool.boundingBox();
      await range.tap({ position: { x: 15, y: 26 } });
      assert.ok((await tool.boundingBox()).x < start.x);
      await range.press('End');
      assert.equal(await range.inputValue(), '100');
      assert.ok((await tool.boundingBox()).x > start.x);
    }
    const oldSize = page.viewportSize();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );
      const outcome = await model.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        const clipped = [...el.querySelectorAll('input,button,summary')].filter((node) => {
          const r = node.getBoundingClientRect();
          return r.width > 0 && (r.left < bounds.left - 1 || r.right > bounds.right + 1);
        });
        return [document.documentElement.scrollWidth <= innerWidth, clipped.length];
      });
      assert.deepEqual(outcome, [true, 0], id + ' at ' + width + 'x' + height);
    }
    await page.setViewportSize(oldSize);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    console.log('PASS', id, 'touch, WebGL disabled, 10 layouts');
  }
  await page.goto(server.url);
  await page.locator('.package button').tap();
  assert.equal(await page.locator('.package button').getAttribute('aria-pressed'), 'false');
  await btn('Results').tap();
  await page.getByLabel('Inject a one-bit error').tap();
  assert.match(await page.locator('[data-check]').textContent(), /0xA0. Fail/);
  await page.getByLabel('Inject a one-bit error').press('Space');
  assert.match(await page.locator('[data-check]').textContent(), /0xA1. Pass/);
  // Navigate away mid-pulse. The old DOM must stop changing after Astro swaps.
  await load('lumalink');
  await btn('Transmit').tap();
  const detached = await model.elementHandle();
  await page.locator('.case-back').click();
  await page.waitForURL('**/projects');
  const count = await detached.evaluate((el) => el.querySelectorAll('[data-progress=done]').length);
  await page.waitForTimeout(800);
  assert.equal(await detached.evaluate((el) => el.querySelectorAll('[data-progress=done]').length), count);
  await page.goBack();
  await page.waitForURL('**/projects/lumalink*');
  await page.locator('#optical-message:enabled').waitFor();
  await page.goForward();
  await page.waitForURL('**/projects');
  assert.deepEqual(errors, []);
  console.log('PASS ASIC tap, example scoreboard, link cleanup and history navigation');
} finally {
  await browser.close();
  await server.close();
}
