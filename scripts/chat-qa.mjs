import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchQABrowser, startQAServer } from './qa-runtime.mjs';
import { place, ids } from '../src/lib/chat/places.ts';

const server = await startQAServer(),
  browser = await launchQABrowser();
const out = process.env.QA_OUTPUT || 'qa-artifacts/chat';
fs.mkdirSync(out, { recursive: true });
const routes = [...new Set(ids.map((id) => place(id).href.split('#')[0])), '/not-a-page'];
const sizes = [
  [390, 844],
  [1440, 900],
  [320, 568],
  [430, 932],
  [768, 1024],
  [1280, 720],
  [1920, 1080],
  [844, 390],
];
const errors = [];
const mockWidget = `
  window.turnstile = {
    render(node, options) {
      window.checks = (window.checks || 0) + 1;
      if (window.expandWidget) {
        options['before-interactive-callback']();
        requestAnimationFrame(() => {
          const prompt = document.createElement('div');
          prompt.textContent = 'Mock verification';
          prompt.style.height = '80px';
          node.append(prompt);
        });
      } else if (window.failCheck) options['error-callback']('110200');
      else options.callback('XXXX.DUMMY.TOKEN.XXXX');
      return 'test';
    },
    remove() {}
  }
`;
const frame = (data) => 'data: ' + JSON.stringify(data) + '\n\n';
const done = frame({ type: 'done' });
async function setup(width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(7000);
  const counts = { get: 0, post: 0, widget: 0, mode: 'normal', turns: [] };
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname === 'challenges.cloudflare.com') {
      counts.widget++;
      return route.fulfill({ contentType: 'application/javascript', body: mockWidget });
    }
    if (url.origin !== server.url) {
      errors.push('Unexpected connection');
      return route.abort();
    }
    if (url.pathname !== '/api/ask') return route.continue();
    if (req.method() === 'GET') {
      counts.get++;
      return route.fulfill({ json: { active: counts.mode !== 'offline' } });
    }
    counts.post++;
    const data = req.postDataJSON();
    assert.equal(data.token, 'XXXX.DUMMY.TOKEN.XXXX');
    counts.turns = data.turns;
    if (counts.mode === 'network') return route.abort();
    const message =
      counts.mode === 'quota'
        ? frame({ type: 'error', code: 'quota' })
        : frame({ type: 'text', delta: 'Omar uses a queue scoreboard. ' }) +
          frame({ type: 'text', delta: '<img src=x> ' + 'test '.repeat(110) }) +
          frame({ type: 'show', id: 'project-fifo', label: 'untrusted' }) +
          frame({ type: 'show', id: 'https://invalid.example' });
    return route.fulfill({ contentType: 'text/event-stream', body: message + done });
  });
  return { page, counts };
}
async function show(page, keyboard = false) {
  const launch = page.locator('#ask-omar');
  if (keyboard) {
    await launch.focus();
    await launch.press('Enter');
  } else await launch.click();
  await page.waitForSelector('#omar-chat[open]');
  await page.waitForFunction(() => document.querySelector('.chat-state').textContent !== 'Connecting');
  assert.equal(await launch.getAttribute('aria-expanded'), 'true');
}
async function close(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('#omar-chat[open]', { state: 'hidden' });
  assert.ok(await page.evaluate(() => document.activeElement.id === 'ask-omar'));
}
async function checkGeometry(page) {
  assert.ok(
    await page.evaluate(() => {
      const d = document.querySelector('#omar-chat');
      return (
        [d, ...d.querySelectorAll('textarea,[data-close],form')].every((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= -1 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
        }) &&
        document.documentElement.scrollWidth <= innerWidth &&
        d.querySelector('.chat-body').scrollWidth <= d.clientWidth &&
        getComputedStyle(document.documentElement).overflow !== 'hidden' &&
        !d.matches(':modal') && !document.querySelector('main').inert
      );
    }),
    page.url(),
  );
}
try {
  for (const [width, height] of process.env.QA_BEHAVIOR_ONLY ? [] : sizes) {
    const touch = width <= 844;
    const { page, counts } = await setup(width, height, touch);
    for (const path of [390, 1440].includes(width) ? routes : width === 320 ? ['/', '/contact'] : ['/']) {
      await page.goto(server.url + path);
      const previous = counts.get;
      await page.waitForSelector('#ask-omar');
      assert.equal(counts.widget + counts.post, 0);
      assert.ok(
        !(await page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            // Match the chat chunk by basename. The FPGA image is decoder-panel.webp.
            .some((r) => /\/panel\.[^/]+\.js|cloudflare|\/api\/ask|generativelanguage/.test(r.name)),
        )),
      );
      await show(page, width === 1280);
      assert.equal(counts.get, previous + 1);
      assert.equal(counts.widget, 0);
      assert.equal(await page.evaluate(() => document.activeElement.tagName), touch ? 'H2' : 'TEXTAREA');
      assert.equal(
        await page.locator('.chat-starters button:visible').count(),
        width <= 560 || height <= 500 ? 4 : 5,
      );
      assert.ok(await page.locator('.chat-form button').isDisabled());
      await checkGeometry(page);
      if (path === '/') {
        await page.evaluate(() => window.scrollTo(0, 160));
        await page.waitForFunction(() => window.scrollY > 0);
        await page.evaluate(() => window.scrollTo(0, 0));
        if (width === 1440) {
          await page.mouse.move(100, 300);
          await page.mouse.wheel(0, 350);
          await page.waitForFunction(() => window.scrollY > 0);
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.getByLabel('Expand chat').click();
          await checkGeometry(page);
          await page.getByLabel('Restore chat size').click();
        }
        await page.screenshot({ path: out + '/chat-' + width + '.jpg', quality: 85 });
        if ([390, 1440].includes(width)) {
          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
          const violations = await page.evaluate(async () =>
            (
              await window.axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          );
          assert.deepEqual(violations, []);
        }
      }
      await close(page);
      if (path === '/contact') {
        const clear = await page.evaluate(async () => {
          const launcher = document.querySelector('#ask-omar');
          const fields = document.querySelectorAll('main input,main textarea,main button');
          for (let top = 0; top < document.body.scrollHeight - innerHeight; top += 44) {
            window.scrollTo({ top, behavior: 'instant' });
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
            );
            if (getComputedStyle(launcher).visibility === 'hidden') continue;
            const a = launcher.getBoundingClientRect();
            for (const field of fields) {
              const b = field.getBoundingClientRect();
              if (b.width > 2 && b.right > a.left && b.left < a.right && b.top < a.bottom && b.bottom > a.top)
                return false;
            }
          }
          return true;
        });
        assert.ok(clear, 'Contact controls stay clear of the launcher');
      }
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(80);
      assert.ok(
        await page.evaluate(() => {
          const a = document.querySelector('#ask-omar').getBoundingClientRect();
          return [...document.querySelectorAll('footer a')].every((el) => {
            const r = el.getBoundingClientRect();
            return a.bottom <= r.top || a.top >= r.bottom || a.left >= r.right || a.right <= r.left;
          });
        }),
        'footer ' + width + ' ' + path,
      );
    }
    console.log('PASS layout', width, height);
    await page.close();
  }
  for (const mode of ['offline', 'quota', 'network', 'verification', 'expanded', 'normal', 'stop']) {
    const { page, counts } = await setup(1280, 800, false);
    counts.mode = mode;
    await page.goto(server.url);
    await show(page);
    const input = page.locator('#omar-chat textarea');
    if (mode === 'offline')
      await page
        .locator('.chat-notice')
        .filter({ hasText: /not configured/ })
        .waitFor();
    else if (mode === 'verification') {
      await page.evaluate(() => (window.failCheck = true));
      await page.locator('.chat-starters button').first().click();
      await page
        .locator('.chat-notice')
        .filter({ hasText: /verify this request/ })
        .waitFor();
      assert.equal(counts.post, 0);
    } else if (mode === 'expanded') {
      await page.evaluate(() => (window.expandWidget = true));
      await input.fill('w'.repeat(400));
      await input.press('Enter');
      await page.getByText('Mock verification').waitFor();
      await page.waitForFunction(() => {
        const widget = document.querySelector('[data-challenge]');
        const form = document.querySelector('.chat-form');
        return widget.getBoundingClientRect().bottom <= form.getBoundingClientRect().top;
      });
      await page.getByLabel('Stop response').click();
      await page.locator('.chat-notice').filter({ hasText: 'stopped' }).waitFor();
      assert.equal(counts.post, 0);
    } else if (mode === 'stop') {
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = (url, init) =>
          init?.method !== 'POST'
            ? original(url, init)
            : Promise.resolve(
                new Response(
                  new ReadableStream({
                    start(c) {
                      c.enqueue(
                        new TextEncoder().encode('data: {"type":"text","delta":"Partial response"}\n\n'),
                      );
                      init.signal.addEventListener('abort', () => c.error(new Error('stopped')));
                    },
                  }),
                ),
              );
      });
      await page.locator('.chat-starters button').first().click();
      await page.locator('.chat-answer').filter({ hasText: 'Partial response' }).waitFor();
      await page.locator('.desktop-nav a[href="/projects"]').click();
      await page.waitForURL('**/projects');
      await page.waitForSelector('#omar-chat[open]');
      // Keep the response in flight while navigating to and operating the hardware.
      await page.locator('[data-project="fifo"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForURL('**/projects/fifo');
      await page.locator('#fifo-demo').scrollIntoViewIfNeeded();
      const cell = page.getByRole('button', { name: /^Slot 1\b/ });
      await cell.click();
      assert.equal(await cell.getAttribute('aria-pressed'), 'true');
      assert.ok(await page.getByLabel('Stop response').isVisible());
      await page.getByLabel('Minimize chat').click();
      await show(page);
      assert.equal(await page.locator('.chat-answer').textContent(), 'Partial response');
      assert.ok(await page.getByLabel('Stop response').isVisible());
      await page.getByLabel('Stop response').click();
      await page.locator('.chat-notice').filter({ hasText: 'stopped' }).waitFor();
      assert.equal(await page.locator('.chat-answer').textContent(), 'Partial response');
    } else {
      await input.fill('What');
      await input.press('Shift+Enter');
      assert.equal(await input.inputValue(), 'What\n');
      await input.fill('w'.repeat(400));
      await input.press('Enter');
      if (mode === 'quota') {
        await page.locator('.chat-notice').filter({ hasText: 'free usage limit' }).waitFor();
        assert.equal(await page.locator('.chat-links a').count(), 3);
      }
      if (mode === 'network') await page.locator('.chat-notice').filter({ hasText: 'connection' }).waitFor();
      if (mode === 'normal') {
        await page.locator('.chat-links a').waitFor();
        assert.equal(await page.locator('.chat-links a').count(), 1);
        assert.equal(await page.locator('.chat-answer img').count(), 0);
        await checkGeometry(page);
        await page.locator('.chat-links a').click();
        await page.waitForURL('**/projects/fifo');
        await page.goBack();
        await page.waitForURL(server.url + '/');
        await page.goForward();
        await page.waitForURL('**/projects/fifo');
        await page.waitForSelector('#omar-chat[open]');
        assert.equal(await page.locator('.chat-answer').count(), 1);
        await page.getByLabel('Minimize chat').click();
        await show(page);
        assert.equal(await page.locator('.chat-answer').count(), 1);
        assert.equal(counts.get, 1);
        assert.equal(counts.post, 1);
        await page.getByLabel('New conversation').click();
        assert.equal(await page.locator('.chat-answer').count(), 0);
        await page.locator('.chat-starters button').first().click();
        await page.locator('.chat-links a').waitFor();
        assert.equal(counts.turns.length, 1);
        assert.equal(counts.post, 2);
        assert.equal(counts.widget, 1);
        assert.equal(await page.evaluate(() => window.checks), 2);
      }
    }
    console.log('PASS', mode);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
