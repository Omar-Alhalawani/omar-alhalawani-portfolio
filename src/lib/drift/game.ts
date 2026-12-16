import { clock } from './drive.ts';
import { armInput } from './arm.ts';
import { run, total } from './race.ts';
import { course, levels } from './tracks.ts';
import { inputs } from './input.ts';
import { engine } from './audio.ts';
import { instruments } from './instruments.ts';
import { button, title, controlsPage, levelsPage, paused, settingsPage, results } from './menu.ts';
import { key, qualities, read, saveRun, unlocked } from './progress.ts';
import type { Quality } from './scenery.ts';
import type { graphics } from './render.ts';
import type { effects } from './effects.ts';

type Stage = ReturnType<typeof graphics>;
type Simulator = ReturnType<typeof run>;
export function mount(root: HTMLElement, signal: AbortSignal) {
  const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const pane = $('.dg-pane'),
    home = $('.dg-home'),
    hud = $('.dg-hud'),
    full = $('[data-go="full"]');
  const raceTools = Array.from(
    root.querySelectorAll<HTMLElement>('.dg-tools [data-go]:not([data-go="full"])')
  );
  let canvas = $('[data-road]') as HTMLCanvasElement;
  let persistent = true;
  let data = null;
  try {
    data = localStorage.getItem(key);
  } catch {
    persistent = false;
  }
  const profile = read(data, matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settings = profile.options;
  let sim: Simulator | undefined,
    stage: Stage | undefined,
    fx: ReturnType<typeof effects> | undefined,
    audio: ReturnType<typeof engine> | undefined;
  let preferLow = false;
  let view = 0,
    frame = 0,
    last = 0,
    hudTime = 0,
    notice = '',
    until = 0,
    slow = 0,
    frames = 0,
    delay = 0;
  let generation = 0,
    built: Quality | undefined;
  let stepFrame: (dt: number) => void;
  let screen = 'home',
    inView = true,
    snap = true;
  const show = instruments(root);
  const active = () => screen === 'play';
  const controls = inputs(root, signal, settings, active, action);
  const touch = () =>
    settings.touch || navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(profile));
    } catch {
      persistent = false;
    }
  }
  function focus(node: HTMLElement) {
    node.focus({ preventScroll: true });
  }
  function setScreen(next: string, html = '') {
    screen = next;
    root.dataset.screen = next;
    home.hidden = next !== 'home';
    hud.hidden = !active();
    raceTools.forEach((el) => (el.hidden = !active()));
    canvas.hidden = !stage;
    canvas.tabIndex = active() ? 0 : -1;
    pane.hidden = !html;
    pane.innerHTML =
      html + (!persistent && html ? '<small>Storage unavailable. Progress lasts this visit.</small>' : '');
    pane.scrollTop = 0;
    focus(active() ? canvas : html ? pane : home.querySelector('button')!);
  }
  function announce(s: string) {
    notice = s;
    until = performance.now() + 1450;
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(delay);
    controls.clear();
    audio?.pause();
  }
  function release() {
    const prior = canvas;
    canvas = prior.cloneNode(false) as HTMLCanvasElement;
    prior.replaceWith(canvas);
    const old = stage;
    stage = undefined;
    fx = undefined;
    built = undefined;
    old?.dispose();
  }
  function destroy() {
    generation++;
    stop();
    release();
    sim = undefined;
    audio?.dispose();
    audio = undefined;
  }
  function record() {
    if (!sim) return;
    saveRun(profile, sim.state);
    save();
  }
  function pause() {
    if (!active() || !sim) return;
    stop();
    if (sim.state.free) record();
    setScreen('pause', paused(sim.state));
  }
  function error() {
    stop();
    release();
    setScreen(
      'error',
      '<div class="dg-panel">' +
        title('3D view unavailable') +
        'Check WebGL 2 or try again with lighter graphics.<div class="dg-row">' +
        button('retry', 'Retry on Low', true) +
        button('home', 'Main menu') +
        '</div></div>'
    );
  }
  function sound() {
    try {
      if (!audio && settings.volume) audio = engine(settings.volume);
      audio?.set(settings.volume);
      audio?.resume();
    } catch {
      /* Playing silently is always supported. */
    }
  }
  function render(now: number, dt: number) {
    if (!sim || !stage || !fx) return;
    const s = sim.state;
    fx.update(dt, settings.reduced);
    stage.draw(s.car, s.hand, s.hand.held, view, dt, settings.camera / 100, settings.reduced, snap);
    snap = false;
    if (now >= hudTime) {
      show(s, touch(), controls.usingPad(), now < until ? notice : '');
      hudTime = now + 48;
    }
  }
  function loop(now: number) {
    if (!active() || !sim || !stage) return;
    const s = sim.state;
    const dt = last ? Math.min(0.2, (now - last) / 1000) : 1 / 60;
    last = now;
    controls.poll();
    if (!active()) return;
    stepFrame(dt);
    audio?.update(s, controls.pedals.gas);
    render(now, dt);
    if (s.result) {
      const personal = total(s) > profile.records[s.track.index].score;
      record();
      controls.clear();
      setScreen('results', results(s, personal));
      delay = window.setTimeout(() => audio?.pause(), 900);
      return;
    }
    if (settings.quality === 'Auto' || settings.quality === 'Low') {
      frames++;
      slow += dt;
      if (slow >= 1.45) {
        const fps = frames / slow;
        if (fps < 23 && built === 'Auto') {
          // Recreate only the view. Keep the live car, timer and arm.
          preferLow = true;
          void build();
          return;
        }
        if (fps < 42) stage.reduce();
        frames = slow = 0;
      }
    }
    frame = requestAnimationFrame(loop);
  }
  function play() {
    root.toggleAttribute('data-touch', touch());
    setScreen('play');
    if (document.hidden || !inView) {
      pause();
      return;
    }
    last = hudTime = frames = slow = 0;
    frame = requestAnimationFrame(loop);
  }
  function quality() {
    return preferLow && settings.quality === 'Auto' ? 'Low' : settings.quality;
  }
  async function build() {
    if (!sim) return;
    const ticket = ++generation;
    release();
    setScreen(
      'loading',
      '<div class="dg-panel">' +
        title(sim.state.track.level.name) +
        'Preparing the circuit…<div class="dg-row">' +
        button('home', 'Cancel') +
        '</div></div>'
    );
    try {
      const [{ graphics }, { effects }] = await Promise.all([import('./render.ts'), import('./effects.ts')]);
      if (ticket !== generation || signal.aborted || !sim) return;
      const target = canvas;
      target.addEventListener(
        'webglcontextlost',
        () => {
          if (target === canvas && !signal.aborted) error();
        },
        { once: true }
      );
      built = quality();
      stage = graphics(canvas, sim.state.track, built);
      fx = effects(stage.scene, sim.state);
      snap = true;
      play();
    } catch (err) {
      if (ticket === generation) {
        console.warn('Could not start 3D circuit', err);
        error();
      }
    }
  }
  function start(index: number, free: boolean) {
    if (!levels[index] || (!free && index > unlocked(profile))) return;
    stop();
    sound();
    document.querySelector<HTMLVideoElement>('[data-prototype] video')?.pause();
    if (!expanded()) root.scrollIntoView({ block: 'center', behavior: 'instant' });
    view = 0;
    until = 0;
    Object.assign(controls.arm, armInput(), { yaw: 0.85 });
    const race = run(course(index), free, (event, p, y) => {
      fx?.emit(event, p, y);
      audio?.event(event);
    });
    sim = race;
    stepFrame = clock(() => {
      controls.sample();
      race.tick(controls.pedals, controls.arm);
      controls.consume();
    });
    void build();
  }
  const expanded = () => document.fullscreenElement === root || root.hasAttribute('data-wide');
  function syncFull() {
    const on = expanded();
    const caption = on ? 'Exit fullscreen' : 'Fullscreen';
    full.setAttribute('aria-label', caption);
    full.title = caption;
    full
      .querySelector('path')!
      .setAttribute(
        'd',
        on ? 'M4 9h5V4 M15 4v5h5 M20 15h-5v5 M9 20v-5H4' : 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5'
      );
    if (active()) focus(canvas);
  }
  function wide(on: boolean) {
    root.toggleAttribute('data-wide', on);
    document.documentElement.classList.toggle('drift-expanded', on);
    syncFull();
  }
  async function toggleFull() {
    if (document.fullscreenElement === root) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (expanded()) {
      wide(false);
      return;
    }
    if (document.fullscreenEnabled && root.requestFullscreen) {
      try {
        await root.requestFullscreen();
        return;
      } catch {
        /* Embedded browser or permissions policy. */
      }
    }
    if (!signal.aborted) wide(true);
  }
  function action(cmd: string) {
    if (cmd === 'full') {
      void toggleFull();
      return;
    }
    if (cmd === 'pause') {
      pause();
      return;
    }
    if (active() && sim) {
      if (cmd === 'view') {
        view = (view + 1) % 3;
        announce(['Chase', 'Trackside', 'Overhead'][view]);
        focus(canvas);
      }
      if (cmd === 'recover') {
        sim.recover();
        snap = true;
        until = 0;
        focus(canvas);
      }
      return;
    }
    if (cmd === 'home' || (cmd === 'back' && !sim)) {
      destroy();
      setScreen('home');
      return;
    }
    if (cmd === 'play') return start(unlocked(profile), false);
    if (cmd.match(/^(free|start)\d+$/)) return start(Number(cmd.replace(/\D/g, '')), cmd.startsWith('free'));
    if (cmd === 'restart' && sim) return start(sim.state.track.index, sim.state.free);
    if (cmd === 'controls') setScreen(cmd, controlsPage());
    if (cmd === 'settings') setScreen(cmd, settingsPage(settings));
    if (['levels', 'practice', 'bests'].includes(cmd)) {
      if (sim) destroy();
      setScreen(cmd, levelsPage(cmd, profile));
    }
    if (cmd === 'back' && sim) setScreen('pause', paused(sim.state));
    if (cmd === 'resume' || cmd === 'retry') {
      if (cmd === 'retry') {
        settings.quality = 'Low';
        save();
      }
      sound();
      if (built !== quality()) void build();
      else play();
    }
  }
  root.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (el instanceof HTMLSelectElement && qualities.includes(el.value as Quality))
        settings.quality = el.value as Quality;
      if (el instanceof HTMLInputElement) {
        const k = el.name;
        if (k === 'reduced' || k === 'touch') settings[k] = el.checked;
        if (k === 'steering' || k === 'arm' || k === 'camera' || k === 'volume') {
          settings[k] = el.valueAsNumber;
          el.parentElement!.querySelector('output')!.value = el.value + '%';
        }
      }
      save();
    },
    { signal }
  );
  root.addEventListener(
    'keydown',
    (e) => {
      if (active() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        void toggleFull();
      }
      if (e.code !== 'Escape' || e.repeat) return;
      if (expanded()) void toggleFull();
      else if (screen === 'pause') action('resume');
      else if (screen === 'loading' || screen === 'results' || screen === 'error') action('home');
      else if (screen !== 'home') action('back');
    },
    { signal }
  );
  root.addEventListener(
    'focusout',
    (e) => {
      if (e.relatedTarget instanceof Node && !root.contains(e.relatedTarget) && active()) {
        const target = e.relatedTarget;
        pause();
        if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      }
    },
    { signal }
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target instanceof Node && !root.contains(e.target)) pause();
    },
    { signal, capture: true }
  );
  window.addEventListener('blur', pause, { signal });
  window.addEventListener('pagehide', pause, { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        pause();
        audio?.pause();
      }
    },
    { signal }
  );
  document.addEventListener('fullscreenchange', syncFull, { signal });
  const observer = new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    if (!inView) pause();
  });
  observer.observe(root);
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      if (expanded()) void toggleFull();
      wide(false);
      destroy();
    },
    { once: true }
  );
  return { action };
}
