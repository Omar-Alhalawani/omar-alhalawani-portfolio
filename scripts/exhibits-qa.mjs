// Test the production build, including real DOM interactions and renderer loss.
import assert from 'node:assert/strict';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';
const server = await startQAServer(),
  browser = await launchQABrowser();
const errors = [];
const groups = process.argv.slice(2);
const use = (id) => groups.length === 0 || groups.includes(id);
async function pageAt(id, width = 1280, noGL = false, script) {
  const p = await browser.newPage({ viewport: { width, height: 1060 }, hasTouch: true });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  if (noGL)
    await p.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...opts) {
        return type.startsWith('webgl') ? null : original.call(this, type, ...opts);
      };
    });
  if (script) await p.addInitScript(script);
  await p.goto(server.url + '/projects/' + id);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.actions a[href="#interactive-model"]').click();
  await p.locator('.demo').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  return p;
}
try {
  if (use('bcd')) {
    const p = await pageAt('bcd-decoder', 390, true);
    const expected = [
      '0000001',
      '1001111',
      '0010010',
      '0000110',
      '1001100',
      '0100100',
      '0100000',
      '0001111',
      '0000000',
      '0000100',
      '0010010',
      '0000110',
      '1001100',
      '0100100',
      '0100000',
      '0001111',
    ];
    const switches = p.locator('[data-decoder] [role=switch]');
    for (const [n, bits] of expected.entries()) {
      for (let i = 0; i < 4; i++) {
        const sw = switches.nth(i);
        if ((await sw.getAttribute('aria-checked')) !== String(Boolean(n & (8 >> i)))) {
          if (n % 2) await sw.press('Space');
          else await sw.tap();
        }
      }
      assert.equal(await p.locator('[data-binary]').textContent(), n.toString(2).padStart(4, '0'));
      assert.equal((await p.locator('[data-output]').allTextContents()).join(''), bits);
      assert.equal(
        await p
          .locator('[data-decoder] rect')
          .evaluateAll((segments) => segments.map((s) => (s.dataset.lit === 'yes' ? '0' : '1')).join('')),
        bits
      );
    }
    await p.locator('[data-decoder] summary').tap();
    assert.equal(await p.locator('tbody tr[aria-current=true] td').first().textContent(), '1111');
    await p.close();
    console.log('PASS BCD 16 vectors, cathodes, display, touch and keyboard');
  }
  if (use('simon')) {
    const p = await pageAt('simon-says', 390, true, () => {
      window.played = [];
      const create = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        const osc = create.call(this),
          start = osc.start.bind(osc);
        osc.start = (...args) => {
          window.played.push(osc.frequency.value);
          return start(...args);
        };
        return osc;
      };
    });
    const ui = p.locator('[data-simon]'),
      key = (i) => p.locator('.key').nth(i);
    const phase = (name) => p.locator('[data-phase="' + name + '"]').waitFor();
    const lives = () => p.locator('.demo dd').nth(1).textContent();
    const sequence = () =>
      p.evaluate(() => {
        let index = 0;
        Math.random = () => [0.01, 0.32, 0.54, 0.81][index++ % 4];
      });
    const reset = async () => {
      await p.locator('[data-restart]').tap();
      await phase('menu');
      await sequence();
    };
    await p.locator('[data-open]').tap();
    assert.equal(await ui.getAttribute('data-opened'), '');
    await p.waitForTimeout(1060);
    await p.locator('.back').tap();
    await p.waitForTimeout(720);
    await p.locator('[data-mute]').tap();
    await sequence();
    await key(0).tap();
    await phase('input');
    assert.equal(await p.evaluate(() => window.played.length), 0);
    await key(0).press('1');
    await phase('correct');
    await p.locator('[data-mute]').tap();
    for (let i = 2; i >= 0; i--) {
      await phase('input');
      await key(3).tap();
      await phase('miss');
      assert.equal(await lives(), String(i));
    }
    await phase('over');
    assert.match(await p.locator('.lcd').textContent(), /Score 3/);
    assert.equal(await p.evaluate(() => localStorage.getItem('omar.simon.best')), '3');
    await p.reload();
    await p.locator('.demo').scrollIntoViewIfNeeded();
    await p.locator('.key:enabled').first().waitFor();
    assert.equal(await p.locator('.demo dd').last().textContent(), '3');
    await reset();
    await key(1).tap();
    await phase('input');
    await p.locator('[data-open]').tap();
    await p.waitForTimeout(3210);
    assert.equal(await lives(), '3');
    await p.locator('[data-open]').tap();
    await phase('miss');
    assert.equal(await lives(), '2');
    await reset();
    await key(2).tap();
    await phase('input');
    await key(0).tap();
    await phase('correct');
    await phase('input');
    await key(1).tap();
    await phase('input');
    await key(0).tap();
    await phase('correct');
    await reset();
    await key(3).tap();
    await phase('learn');
    await phase('playback');
    assert.equal(await p.locator('.lane.on').count(), 0);
    await phase('input');
    const notes = await p.evaluate(() => window.played);
    for (const hz of [196, 262, 330, 784]) assert.ok(notes.includes(hz));
    await key(0).tap();
    await phase('correct');
    await reset();
    assert.equal(await lives(), '3');
    await p.close();
    console.log(
      'PASS Simon case, mode selection, mute, tones, three misses, score, reload, timeout, reverse order, Stealth and restart'
    );
  }
  for (const noGL of [false, true]) {
    if (!use(noGL ? 'fallback' : 'car')) continue;
    const p = await pageAt('robotic-car', noGL ? 390 : 1280, noGL);
    const field = p.locator('.arena');
    await p.locator('.drive button:enabled').first().waitFor();
    assert.equal(await field.getAttribute('data-renderer'), noGL ? 'plan' : '3d');
    const drive = async (key) => {
      await field.focus();
      await p.keyboard.down(key);
    };
    const until = (state) => p.locator('[data-grip="' + state + '"]').waitFor();
    const knob = (name) => p.locator('input[aria-label="' + name + '"]');
    await drive('w');
    await until('aligned');
    await p.keyboard.up('w');
    await knob('Claw').press('End');
    await until('held');
    await knob('Lift').press('End');
    await drive('a');
    await p.keyboard.down('s');
    await p.waitForTimeout(320);
    await p.keyboard.up('s');
    await p.keyboard.up('a');
    await knob('Base').press('End');
    await p.getByText(/Over tray/).waitFor();
    await knob('Claw').press('Home');
    await p.locator('[data-load]').filter({ hasText: '1 / 3' }).waitFor();
    await p.locator('[data-view]').tap();
    assert.equal(await p.locator('[data-view]').textContent(), 'Follow');
    const input = knob('Reach');
    await input.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await input.boundingBox();
    await p.mouse.move(x + width / 2, y + height / 2);
    await p.mouse.down();
    await p.mouse.move(x + width / 2 + 36, y + height / 2, { steps: 3 });
    await p.mouse.up();
    assert.ok(Number(await input.inputValue()) > 110);
    await p.locator('[data-reset]').tap();
    await drive('s');
    await p.locator('[data-blocked=true]').waitFor();
    await p.keyboard.up('s');
    await p.locator('[data-reset]').tap();
    if (!noGL) {
      await field.evaluate((el) =>
        el.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
      );
      await p.locator('[data-renderer=plan]').waitFor();
    }
    await p.locator('.case-back').click();
    await p.waitForURL('**/projects');
    await p.close();
    console.log(
      'PASS',
      noGL ? 'mobile plan' : '3D + context loss',
      'drive, steer, grip, lift, carry, tray, release, drag, camera, wall and navigation'
    );
  }
  if (use('video')) {
    for (const width of [1280, 390]) {
      const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 500 });
      const requests = [];
      p.on('request', (r) => {
        if (r.url().endsWith('/prototype.mp4')) requests.push(r);
      });
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(server.url + '/projects/robotic-car');
      await p.locator('.watch-demo').click();
      await p.waitForURL('**/robotic-car#prototype-video');
      const player = p.locator('#prototype-video video');
      await p.locator('.chapters button').first().waitFor();
      assert.ok(await player.evaluate((v) => v.playsInline && v.paused && v.preload === 'none'));
      assert.equal(requests.length, 0, 'The film should only load on user request');
      const media = p.waitForResponse((r) => r.url().endsWith('/prototype.mp4'));
      if (width >= 500) {
        await p.getByRole('button', { name: 'Play the full demonstration' }).click();
        await p.waitForFunction(() => document.querySelector('video').currentTime > 0);
      }
      for (const seconds of [128, 41, 81]) {
        const jump = p.locator(`[data-seconds="${seconds}"]`);
        if (width < 500) await jump.tap();
        else await jump.press('Enter');
        await p.waitForFunction(
          (time) => {
            const v = document.querySelector('video');
            return v.controls && !v.paused && !v.seeking && v.currentTime > time && v.currentTime < time + 4;
          },
          seconds,
          { timeout: 10000 }
        );
      }
      assert.equal((await media).status(), 206);
      await p.evaluate(() => {
        const v = document.querySelector('video');
        v.pause();
        v.textTracks[0].mode = 'showing';
        v.currentTime = 2;
      });
      await p.waitForFunction(() => document.querySelector('video').textTracks[0].activeCues?.length);
      const playback = await player.evaluate((v) => ({
        duration: Math.round(v.duration),
        size: [v.videoWidth, v.videoHeight],
        intro: v.textTracks[0].activeCues[0].text,
      }));
      assert.equal(playback.duration, 160);
      assert.deepEqual(playback.size, [848, 480]);
      assert.match(playback.intro, /Omar/);
      await p.close();
      console.log(
        'PASS video at',
        width,
        'px: on-demand playback, chapter seeks, duration, resolution and captions'
      );
    }
  }
  if (use('link')) {
    const p = await pageAt('lumalink', 390, true);
    const input = p.locator('#optical-message');
    const long = 'Optical 12 text '.repeat(10);
    assert.equal(long.length, 160);
    await input.fill(long);
    await p.locator('[data-link] button').tap();
    await p.waitForFunction(() => document.querySelector('[data-decoded]').textContent.length >= 6);
    assert.ok((await p.locator('[data-tape] i').count()) <= 36);
    await p.waitForFunction(
      () => document.querySelector('[data-decoded]').textContent === 'OPTICAL 12 TEXT '.repeat(10).trim(),
      null,
      { timeout: 55000 }
    );
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await input.fill('Z'.repeat(160));
    await p.locator('[data-link] button').tap();
    assert.equal(await p.locator('[data-decoded]').textContent(), 'Z'.repeat(160));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.close();
    console.log('PASS long optical playback, 160-character round trip, reduced motion, unbroken text');
  }
  if (use('boat')) {
    const p = await pageAt('cubex');
    const stage = (name) => p.locator('canvas[data-stage="' + name + '"]').waitFor({ timeout: 65000 });
    for (const name of ['printing', 'launch', 'river', 'reset', 'printing']) await stage(name);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await stage('still');
    await p.close();
    console.log('PASS full print, river, reset, repeat, reduced motion');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
