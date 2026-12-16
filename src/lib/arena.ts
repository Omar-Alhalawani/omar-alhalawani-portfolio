import {
  advance,
  arm,
  bounds,
  createCar,
  dial,
  dials,
  guidance,
  obstacles,
  type Car,
  type Point,
} from './rover';
export type Driver = { render: (car: Car, overview: boolean) => void; dispose: () => void };

function plan(canvas: HTMLCanvasElement): Driver | undefined {
  const c = canvas.getContext('2d');
  if (!c) return;
  return {
    render(car, overview) {
      const w = (canvas.width = canvas.clientWidth * 1.6),
        h = (canvas.height = canvas.clientHeight * 1.6);
      const scale = overview ? Math.min(w / 12.6, h / 8.54) : Math.min(w / 6.69, h / 4.15);
      c.translate(w / 2, h / 2);
      c.scale(scale, scale);
      if (!overview) c.translate(-car.x, -car.z);
      c.fillStyle = '#263441';
      c.fillRect(-bounds.x, -bounds.z, 12, 8);
      c.lineWidth = 0.014;
      c.strokeStyle = '#40505f';
      for (let i = -6; i < 6; i++) for (let j = -4; j < 4; j++) c.strokeRect(i, j, 1, 1);
      const disk = (p: Point, r: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(p.x, p.z, r, 0, Math.PI * 2);
        c.fill();
      };
      for (const o of obstacles) {
        disk(o, o.r, '#ebb274');
        disk(o, o.r * 0.88, '#12191e');
      }
      c.save();
      c.translate(car.x, car.z);
      c.rotate(car.angle);
      c.fillStyle = '#0a0f14';
      c.fillRect(-1.51, -0.55, 3.02, 1.1);
      for (const d of [-1, 1])
        for (const side of [-1, 1]) {
          c.save();
          c.translate(d * 0.85, side * 0.72);
          if (d === 1) c.rotate(car.steering);
          c.fillRect(-0.38, -0.21, 0.76, 0.42);
          c.restore();
        }
      c.fillStyle = '#c39866';
      c.fillRect(0.06, -0.56, 1.34, 1.12);
      c.fillStyle = '#9cb9ce';
      c.fillRect(-1.5, -0.67, 1.28, 1.34);
      c.fillStyle = '#465963';
      c.fillRect(-1.426, -0.598, 1.14, 1.196);
      c.restore();
      for (const p of car.pieces) {
        c.fillStyle = '#41e1a5';
        c.fillRect(p.x - 0.17, p.z - 0.17, 0.34, 0.34);
      }
      const a = arm(car);
      c.strokeStyle = '#ffbe6a';
      c.lineWidth = 0.12;
      c.beginPath();
      c.moveTo(a.origin.x, a.origin.z);
      c.lineTo(a.x, a.z);
      c.stroke();
      disk(a.origin, 0.22, '#172034');
      c.strokeStyle = a.graspable < 0 ? '#ffe8c2' : '#65ffbb';
      c.lineWidth = 0.043;
      c.beginPath();
      c.arc(a.x, a.z, 0.346, 0, Math.PI * 2);
      c.stroke();
      c.save();
      c.translate(a.x, a.z);
      c.rotate(car.angle + a.yaw);
      c.fillStyle = '#e4ad76';
      for (const d of [-1, 1]) c.fillRect(-0.18, d * (0.36 - car.knobs.claw * 0.0011) - 0.04, 0.36, 0.08);
      c.restore();
    },
    dispose() {},
  };
}
export async function arena(root: HTMLElement, signal: AbortSignal) {
  let canvas = root.querySelector('canvas')!;
  const view = root.querySelector<HTMLButtonElement>('[data-view]')!;
  const field = root.querySelector<HTMLElement>('.arena')!;
  const switches = [...root.querySelectorAll<HTMLInputElement>('input')];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-key]')];
  const feedback = root.querySelector('[role=status]')!,
    score = root.querySelector('[data-load]')!;
  const opts = { signal };
  let car = createCar(),
    overview = false,
    live = false,
    frame = 0,
    last = 0;
  const active = new Set<string>();
  let driver: Driver | undefined;
  function draw() {
    if (!driver || !live || document.hidden) return;
    driver.render(car, overview);
    const text = guidance(car);
    if (text !== feedback.textContent) feedback.textContent = text;
    const count = car.pieces.filter((p) => p.stowed).length + ' / 3';
    if (count !== score.textContent) score.textContent = count;
    root.dataset.grip = car.held !== -1 ? 'held' : arm(car).graspable === -1 ? 'free' : 'aligned';
    root.dataset.blocked = String(car.blocked);
  }
  function fallback() {
    driver?.dispose();
    const replacement = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(replacement);
    canvas = replacement;
    driver = plan(canvas);
    field.dataset.renderer = 'plan';
    if (!driver) {
      field.querySelector('img')!.hidden = false;
      canvas.hidden = true;
      return;
    }
    draw();
  }
  if (canvas.getContext('webgl2', { alpha: false, antialias: true })) {
    try {
      const { buildScene } = await import('./rover-scene');
      if (signal.aborted) return;
      driver = buildScene(canvas);
      field.dataset.renderer = '3d';
      canvas.addEventListener('webglcontextlost', fallback, { ...opts, once: true });
    } catch {
      fallback();
    }
  } else fallback();
  if (signal.aborted || !driver) return;
  field.querySelector('img')!.hidden = true;
  canvas.hidden = false;
  root.querySelectorAll('input,button').forEach((el) => el.removeAttribute('disabled'));
  function request() {
    if (live && !document.hidden && !frame) frame = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    frame = 0;
    const delta = last ? Math.min(0.065, (now - last) / 1000) : 0.016;
    last = now;
    const drive = Number(active.has('W')) - Number(active.has('S'));
    const steering = Number(active.has('D')) - Number(active.has('A'));
    const falling = advance(car, drive, steering, delta);
    draw();
    if ((drive && !car.blocked) || falling) request();
    else last = 0;
  }
  function pressed(key: string, down: boolean) {
    if (down) active.add(key);
    else active.delete(key);
    buttons.find((btn) => btn.dataset.key === key)?.toggleAttribute('data-down', down);
    request();
  }
  function stop() {
    active.clear();
    buttons.forEach((b) => b.removeAttribute('data-down'));
    car.steering = 0;
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function refresh() {
    if (!live || document.hidden) stop();
    else request();
  }
  const observer = new IntersectionObserver((entries) => {
    live = entries.at(-1)!.isIntersecting;
    refresh();
  });
  observer.observe(field);
  const resizer = new ResizeObserver(request);
  resizer.observe(field);
  document.addEventListener('visibilitychange', refresh, opts);
  window.addEventListener(
    'blur',
    () => {
      stop();
      request();
    },
    opts
  );
  root.addEventListener(
    'focusout',
    (e) => {
      if (!root.contains(e.relatedTarget as Node | null)) {
        stop();
        request();
      }
    },
    opts
  );
  for (const btn of buttons) {
    btn.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        pressed(btn.dataset.key!, true);
      },
      opts
    );
    for (const event of ['pointercancel', 'pointerup', 'lostpointercapture'])
      btn.addEventListener(event, () => pressed(btn.dataset.key!, false), opts);
    btn.addEventListener(
      'click',
      (e) => {
        if (!e.detail) {
          const key = btn.dataset.key!;
          pressed(key, true);
          window.setTimeout(() => {
            if (!signal.aborted) pressed(key, false);
          }, 120);
        }
      },
      opts
    );
  }
  root.addEventListener(
    'keydown',
    (e) => {
      const k = e.key.toUpperCase();
      if (!/^[WASD]$/.test(k) || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      if (!e.repeat) pressed(k, true);
    },
    opts
  );
  window.addEventListener(
    'keyup',
    (e) => {
      const k = e.key.toUpperCase();
      if (active.has(k)) pressed(k, false);
    },
    opts
  );
  function setKnob(input: HTMLInputElement, i: number, v: number) {
    dial(car, dials[i], v);
    input.value = String(car.knobs[dials[i]]);
    input.setAttribute('aria-valuetext', input.value + ' degrees');
    const label = input.parentElement!;
    label.style.setProperty('--rotation', (Number(input.value) / 180) * 274 - 137 + 'deg');
    label.querySelector('output')!.textContent = input.value + '°';
    request();
  }
  switches.forEach((input, i) => {
    let drag: { id: number; x: number; y: number; start: number } | undefined;
    setKnob(input, i, car.knobs[dials[i]]);
    input.addEventListener('input', () => setKnob(input, i, Number(input.value)), opts);
    input.addEventListener(
      'pointerdown',
      (event) => {
        event.preventDefault();
        input.focus({ preventScroll: true });
        input.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: Number(input.value) };
      },
      opts
    );
    input.addEventListener(
      'pointermove',
      (e) => {
        if (drag?.id !== e.pointerId) return;
        const dx = e.clientX - drag.x,
          dy = drag.y - e.clientY;
        setKnob(input, i, drag.start + 1.6 * (Math.abs(dx) > Math.abs(dy) ? dx : dy));
      },
      opts
    );
    input.addEventListener(
      'lostpointercapture',
      () => {
        drag = undefined;
      },
      opts
    );
  });
  view.addEventListener(
    'click',
    () => {
      overview = !overview;
      view.textContent = overview ? 'Follow' : 'Overhead';
      request();
    },
    opts
  );
  root.querySelector('[data-reset]')!.addEventListener(
    'click',
    () => {
      stop();
      overview = false;
      view.textContent = 'Overhead';
      car = createCar();
      switches.forEach((input, i) => setKnob(input, i, car.knobs[dials[i]]));
      request();
    },
    opts
  );
  signal.addEventListener(
    'abort',
    () => {
      stop();
      observer.disconnect();
      resizer.disconnect();
      driver?.dispose();
    },
    { once: true }
  );
}
