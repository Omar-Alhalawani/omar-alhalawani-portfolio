// Use a release build. No test hooks, score writes or simulated clock.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';
const dir = process.env.QA_OUTPUT || 'qa-artifacts/drift';
fs.mkdirSync(dir, { recursive: true });
const local = await startQAServer(),
  browser = await launchQABrowser();
const errors = [],
  results = {};
const url = local.url + '/projects/robotic-car/#fast-furious';
async function setup(viewport, mobile = false) {
  const p = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
  p.setDefaultTimeout(30000);
  await p.addInitScript((fallback) => {
    window.audioGraphs = [];
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      constructor(...args) {
        super(...args);
        window.audioGraphs.push(this);
      }
    };
    if (fallback) Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  }, mobile);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(url);
  const root = p.locator('[data-drift]');
  await root.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.evaluate(() => document.fonts.ready);
  const click = async (cmd) =>
    root
      .locator('[data-go="' + cmd + '"]:visible')
      .first()
      .click();
  const state = async (name) => p.locator('[data-drift][data-screen="' + name + '"]').waitFor();
  const shot = async (name) => {
    const { x, y, width, height } = await root.boundingBox();
    await p.screenshot({ path: dir + '/' + name + '.png', clip: { x, y, width, height } });
  };
  const ready = async () => {
    await state('play');
    await p.waitForFunction(() => document.querySelector('[data-road]').width !== 300);
  };
  return { p, root, click, state, shot, ready };
}
async function exercise() {
  const { p, root, click, state, shot, ready } = await setup({ width: 1320, height: 900 });
  const resources = () =>
    p.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()));
  const audio = () => p.evaluate(() => window.audioGraphs.map((a) => a.state));
  const elapsed = () => root.locator('[data-elapsed]').textContent();
  const sleep = (n) => p.waitForTimeout(n);
  const text = (sel) => root.locator(sel).textContent();
  await p.waitForFunction(() => document.querySelector('.dg-cover').naturalWidth > 0);
  assert.deepEqual(await audio(), []);
  assert.ok(!(await resources()).some((s) => /^(game|render|effects)\./.test(s)));
  await shot('cover');
  await click('levels');
  await state('levels');
  assert.equal(await root.locator('.dg-track:disabled').count(), 5);
  await shot('levels');
  await click('back');
  await click('controls');
  await click('back');
  await click('settings');
  const quality = root.locator('select');
  await quality.selectOption('Low');
  await root.locator('[name=reduced]').check();
  await root.locator('[name=volume]').press('ArrowLeft');
  await click('back');
  assert.ok(!(await resources()).some((s) => /^(render|effects)\./.test(s)));
  console.log('PASS lazy loading and menu options');
  await click('play');
  await ready();
  await p.waitForFunction(() => window.audioGraphs[0]?.state === 'running');
  await p.keyboard.down('w');
  await p.waitForFunction(() => Number(document.querySelector('[data-speed]').textContent) > 42);
  await p.keyboard.down('a');
  await p.keyboard.down('Space');
  await sleep(330);
  await p.keyboard.up('Space');
  await p.waitForFunction(() => Number(document.querySelector('[data-points]').textContent) > 0);
  await p.keyboard.up('a');
  await p.keyboard.up('w');
  await p.keyboard.press('p');
  await state('pause');
  const frozen = await elapsed();
  await sleep(350);
  assert.equal(await elapsed(), frozen);
  assert.deepEqual(await audio(), ['suspended']);
  await click('settings');
  assert.equal(await quality.inputValue(), 'Low');
  assert.equal(await root.locator('[name=volume]').inputValue(), '30');
  await root.locator('[name=reduced]').uncheck();
  await click('back');
  await click('resume');
  await ready();
  await p.keyboard.press('r');
  await p.waitForFunction(() => document.querySelector('[data-speed]').textContent === '0');
  const before = await elapsed();
  await p.keyboard.press('f');
  await p.waitForFunction(() => document.fullscreenElement === document.querySelector('[data-drift]'));
  await p.waitForFunction(() => document.querySelector('[data-road]').clientWidth === innerWidth);
  assert.ok((await elapsed()) >= before);
  await click('full');
  await p.waitForFunction(() => !document.fullscreenElement);
  assert.ok((await elapsed()) >= before);
  await p.keyboard.press('c');
  await p.waitForFunction(() => document.querySelector('.dg-tip').textContent === 'Trackside');
  await p.keyboard.press('c');
  await p.waitForFunction(() => document.querySelector('.dg-tip').textContent === 'Overhead');
  await click('pause');
  await click('restart');
  await ready();
  await p.waitForFunction(() => document.querySelector('[data-elapsed]').textContent === '0:00.0');
  console.log('PASS pause audio, fullscreen, recovery, camera and restart');
  await sleep(5500);
  await shot('low');
  await p.keyboard.down('w');
  // Warmed-up browser frame callbacks while driving with the HUD and audio active.
  results.frames = await p.evaluate(
    () =>
      new Promise((done) => {
        const stamps = [];
        const step = (now) => {
          stamps.push(now);
          if (stamps.length < 51) {
            requestAnimationFrame(step);
            return;
          }
          const c = document.querySelector('[data-road]'),
            gl = c.getContext('webgl2');
          const times = stamps
            .slice(1)
            .map((v, i) => v - stamps[i])
            .sort((a, b) => a - b);
          done({
            renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
            frames: 50,
            fps: Math.round(500000 / (now - stamps[0])) / 10,
            median: times[24],
            p95: times[47],
            buffer: [c.width, c.height],
            css: [c.clientWidth, c.clientHeight],
          });
        };
        requestAnimationFrame(step);
      })
  );
  console.log(results.frames);
  await p.keyboard.up('w');
  await root.locator('[data-road]').click({ position: { x: 500, y: 200 } });
  await p.keyboard.down('w');
  await p.waitForFunction(() => document.querySelector('[data-speed]').textContent !== '0');
  await p.keyboard.up('w');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await state('pause');
  await root.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await click('home');
  await click('practice');
  assert.equal(await root.locator('.dg-track:enabled').count(), 6);
  await click('free4');
  await ready();
  const road = root.locator('[data-road]');
  await road.hover({ position: { x: 420, y: 235 } });
  await p.mouse.down();
  await p.mouse.up();
  await p.waitForFunction(() => document.querySelector('.dg-tip').textContent.includes('Open claw'));
  await road.click({ button: 'right', position: { x: 505, y: 225 } });
  await p.waitForFunction(() => !document.querySelector('.dg-tip').textContent.includes('Open claw'));
  await p.keyboard.down('q');
  await p.keyboard.down('w');
  await p.waitForFunction(() => Number(document.querySelector('[data-speed]').textContent) > 20);
  await p.keyboard.up('w');
  await p.keyboard.up('q');
  assert.match(await text('.dg-lap'), /Free Drift/);
  await road.evaluate((canvas) =>
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
  );
  await state('error');
  await click('retry');
  await ready();
  assert.match(await text('.dg-lap'), /Free Drift/);
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await state('pause');
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await click('resume');
  await ready();
  await p.keyboard.press('r');
  await p.waitForFunction(() => document.querySelector('[data-speed]').textContent === '0');
  // Inject the standard API shape in Chromium, never into the release bundle.
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [
        {
          mapping: 'standard',
          axes: [0.35, 0, 0.8, 0],
          buttons: Array.from({ length: 10 }, (_, i) => ({ value: i === 7 ? 1 : 0, pressed: i === 7 })),
        },
      ],
    });
  });
  await p.waitForFunction(() => Number(document.querySelector('[data-speed]').textContent) > 15);
  await p.evaluate(() => {
    delete navigator.getGamepads;
  });
  console.log('PASS context loss and retry, simulated hidden tab and standard controller input');
  await click('pause');
  await click('settings');
  await quality.selectOption('Medium');
  await click('back');
  await click('resume');
  await ready();
  await root.locator('[data-road]').evaluate((c) => {
    window.oldGameGL = c.getContext('webgl2');
  });
  await p.locator('.case-back').click();
  await p.waitForURL('**/projects');
  assert.equal(await p.locator('[data-road]').count(), 0);
  await p.waitForFunction(() => window.oldGameGL?.isContextLost());
  assert.ok((await audio()).every((a) => a === 'closed'));
  await p.goto(url);
  await click('settings');
  assert.equal(await quality.inputValue(), 'Medium');
  await p.close();
  console.log(
    'PASS lazy loading, campaign, keyboard, pointer, sound, pause, recovery, camera, native fullscreen, settings, restart, practice, Astro cleanup'
  );
}
async function mobile() {
  const { p, root, click, state, shot, ready } = await setup({ width: 390, height: 844 }, true);
  await click('settings');
  await root.locator('select').selectOption('Low');
  await click('back');
  await click('practice');
  await click('free3');
  await ready();
  const cdp = await p.context().newCDPSession(p);
  const point = async (button, id) => {
    const b = await root.locator(button).boundingBox();
    return { id, x: b.x + b.width * 0.5, y: b.y + b.height * 0.5 };
  };
  const key = (v, id) => point('[data-hold="' + v + '"]', id);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await shot('touch');
  const gas = await key('gas', 1),
    aim = await key('aim', 2),
    left = await key('left', 3);
  await send('touchStart', [gas]);
  await send('touchStart', [gas, aim]);
  await p.waitForFunction(() => Number(document.querySelector('[data-speed]').textContent) > 24);
  await send('touchStart', [gas, aim, left]);
  assert.equal(await root.locator('[data-down]').count(), 3);
  await send('touchEnd', []);
  assert.equal(await root.locator('[data-down]').count(), 0);
  const road = await point('[data-road]', 4);
  await send('touchStart', [road]);
  await send('touchMove', [{ ...road, x: road.x + 84, y: road.y - 62 }]);
  await send('touchEnd', []);
  for (const cmd of ['grab', 'release', 'stow', 'brake', 'lock'])
    await root.locator('[data-hold="' + cmd + '"]').tap();
  const elapsed = await root.locator('[data-elapsed]').textContent();
  await click('full');
  await p.setViewportSize({ width: 844, height: 390 });
  await p.waitForFunction(
    () =>
      document.querySelector('[data-drift]').hasAttribute('data-wide') &&
      document.querySelector('[data-road]').clientWidth === 844
  );
  await shot('landscape');
  await click('full');
  await state('play');
  assert.equal(await p.locator('html.drift-expanded').count(), 0);
  assert.ok((await root.locator('[data-elapsed]').textContent()) >= elapsed);
  await click('pause');
  await click('home');
  await p.close();
  console.log('PASS touch emulation, simultaneous inputs, drag, landscape expanded fallback and exit');
}
try {
  if (!process.argv.includes('touch')) await exercise();
  if (!process.argv.includes('desktop')) await mobile();
  assert.deepEqual(errors, []);
  fs.writeFileSync(dir + '/drift-results.json', JSON.stringify(results, null, 2));
} finally {
  await browser.close();
  await local.close();
}
