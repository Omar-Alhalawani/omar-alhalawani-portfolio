// Orthographic compositor. Sample the rendered hull once, then follow each
// layer's occupied span instead of sending the tool through a fixed rectangle.
const W = 1120,
  H = 680,
  waterline = 524;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
function smooth(t: number) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
function shade(c: CanvasRenderingContext2D, y: number, h: number, stops: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, ratio = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, ratio);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}
function landscape() {
  const sky = document.createElement('canvas');
  sky.width = W;
  sky.height = H;
  const c = sky.getContext('2d')!;
  c.fillStyle = shade(c, 0, 306, ['#102133', '#365465', '#9e8d7b', '#f8b263']);
  c.fillRect(0, 0, W, 320);
  glow(c, 803, 185, 180, '#ffe6af85');
  c.fillStyle = '#ffdea5';
  c.beginPath();
  c.arc(803, 185, 25, 0, Math.PI * 2);
  c.fill();
  let seed = 473;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let layer = 0; layer < 5; layer++) {
    c.fillStyle = ['#6d777b', '#475b67', '#284454', '#183444', '#0f222c'][layer];
    c.beginPath();
    c.moveTo(0, 340);
    for (let x = 0; x < W + 4; x += 2) {
      const dist = Math.pow(Math.abs(x - 790) / 810, 0.65);
      const y =
        217 +
        layer * 20 -
        (155 + 26 * Math.sin(x * 0.019 + layer * 4) + 35 * Math.sin(x * 0.012 + layer)) * dist +
        Math.cos(x / 23) * 4 +
        rand() * 3;
      c.lineTo(x, y);
      if (layer > 1 && rand() < 0.24) {
        const h = (rand() * 31 + 7) * dist * layer * 0.52;
        c.lineTo(x + 3, y - h);
        c.lineTo(x + 7, y + 1);
      }
    }
    c.lineTo(W, 340);
    c.fill();
  }
  c.fillStyle = shade(c, 270, 410, ['#829397', '#396073', '#21475b', '#102d40', '#091c29']);
  c.fillRect(0, 291, W, H - 291);
  glow(c, 801, 293, 236, '#ffd492ae', 1.16);
  for (let i = 0; i < 4800; i++) {
    const y = 291 + rand() * 390,
      x = rand() * W;
    c.fillStyle = rand() < 0.54 ? '#09253827' : '#d9f1ff19';
    c.fillRect(x, y, rand() * (y - 260) * 0.189 + 1, 0.65 + rand() * 0.81);
  }
  // Two overlapping reaches frame a narrow, bright outlet.
  for (const [left, distance, base, depth] of [
    [1, 730, 294, 130],
    [-1, 208, 294, 147],
    [1, 275, 428, 192],
    [-1, 167, 491, 170],
  ]) {
    c.beginPath();
    const start = left > 0 ? 0 : W;
    c.moveTo(start, H);
    for (let n = 0; n <= 150; n++) {
      const t = n / 150,
        x = start + left * distance * Math.sin(Math.PI * t);
      c.lineTo(x, base + t * depth + Math.cos(t * 33) * 2 + rand() * 3);
    }
    c.lineTo(start, H);
    c.fillStyle = shade(c, base, depth, ['#0e2026', '#13282e', '#081a23']);
    c.fill();
  }
  return sky;
}
function profile(boat: HTMLImageElement) {
  const copy = document.createElement('canvas');
  copy.width = 520;
  copy.height = 416;
  const c = copy.getContext('2d')!;
  c.drawImage(boat, 0, 0, 520, 416);
  const pixels = c.getImageData(0, 0, 520, 416).data;
  const rows = [];
  for (let y = 415; y >= 0; y--) {
    let min = 520,
      max = 0;
    for (let x = 0; x < 520; x++)
      if (pixels[4 * (y * 520 + x) + 3] > 110) {
        min = Math.min(x, min);
        max = x;
      }
    if (min < max) rows.push({ y, min, max });
  }
  return rows;
}
export async function launch(root: HTMLElement, signal: AbortSignal) {
  const canvas = root.querySelector('canvas')!,
    c = canvas.getContext('2d');
  if (!c) return;
  const poster = root.querySelector('img')!;
  const [guide, tool] = ['guide-bench', 'carriage-bench'].map((file) => {
    const image = new Image();
    image.src = '/studio/' + file + '.webp';
    return image;
  });
  try {
    await Promise.all([poster, guide, tool].map((image) => image.decode()));
  } catch {
    return;
  }
  if (signal.aborted) return;
  const rows = profile(poster);
  if (!rows.length) return;
  const river = landscape(),
    bottom = rows[0].y;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.hidden = false;
  poster.hidden = true;
  function paint(ctx: CanvasRenderingContext2D, time: number) {
    const t = reduced.matches ? 13.4 : time % 22;
    // Home behind the dissolve. The rig reappears at the same XY and Z
    // as the first frame, well before the clock wraps.
    const print = t >= 20.52 ? 0 : clamp((t - 0.62) / 12.6);
    const launch = smooth((t - 13.48) / 1.75) * (1 - smooth((t - 20.6) / 1.4));
    const depart = smooth((t - 15) / 5.93);
    const fade = 1 - smooth((t - 19.2) / 1.32);
    const rise = smooth((t - 13.22) / 1.16) * (1 - smooth((t - 20.52) / 1.48));
    const stage = reduced.matches
      ? 'still'
      : t < 13.5
        ? 'printing'
        : t < 15.21
          ? 'launch'
          : t < 20.6
            ? 'river'
            : 'reset';
    if (canvas.dataset.stage !== stage) canvas.dataset.stage = stage;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = shade(ctx, 0, H, ['#0b1016', '#26313a', '#080e13']);
    ctx.fillRect(0, 0, W, H);
    glow(ctx, 600, 390, 440, '#59788970');
    ctx.fillStyle = shade(ctx, 420, 208, ['#1a252e', '#2b3b47', '#111a23']);
    ctx.beginPath();
    ctx.moveTo(176, 420);
    ctx.lineTo(944, 420);
    ctx.lineTo(1107, 610);
    ctx.lineTo(13, 610);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#779bb533';
    for (let i = 0; i <= 20; i++) {
      const x = i - 10;
      ctx.beginPath();
      ctx.moveTo(560 + x * 38.4, 420);
      ctx.lineTo(560 + x * 54.7, 610);
      ctx.stroke();
    }
    for (let i = 0; i <= 10; i++) {
      const q = (i / 10) ** 1.28;
      ctx.beginPath();
      ctx.moveTo(176 - 163 * q, 420 + 190 * q);
      ctx.lineTo(944 + 163 * q, 420 + 190 * q);
      ctx.stroke();
    }
    ctx.fillStyle = shade(ctx, 610, 24, ['#9cabb4', '#1d2a36', '#11151a', '#1f2b36']);
    ctx.fillRect(13, 610, 1094, 24);
    if (launch > 0) {
      ctx.save();
      ctx.globalAlpha = launch;
      ctx.drawImage(river, 0, 0);
      for (let i = 0; i < 232; i++) {
        const y = 294 + ((i * 53.54 + t * 5) % 383),
          d = (y - 288) / 390;
        const x = 805 + Math.sin(i * 123.98) * (18 + d * 117) + Math.sin(i + t) * 13 - 97 * d;
        ctx.fillStyle = 'rgba(255,212,147,' + (0.15 + 0.125 * Math.sin(i + t * 2)) + ')';
        ctx.fillRect(x, y, 3 + Math.abs(Math.cos(i + t * 0.71)) * d * 70, 1 + d);
      }
      ctx.restore();
    }
    const n = print * 42,
      step = Math.floor(n),
      progress = n - step;
    const level = (n: number) => rows[Math.min(rows.length - 1, Math.floor((n * rows.length) / 42))];
    const from = level(step),
      to = level(step + 1);
    const scan = 0.5 - 0.5 * Math.cos(Math.PI * progress);
    const leftToRight = step % 2 === 0;
    const start = leftToRight ? from.min : from.max;
    const end = leftToRight ? to.max : to.min;
    const headX = 300 + start + (end - start) * scan;
    const headY = waterline - bottom + to.y;
    const size = 1 - 0.771 * depart;
    const x = 560 + 244 * depart,
      y = waterline - 204 * depart + launch * Math.sin(t * 2.76) * 3.3;
    if (print > 0 && fade > 0) {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      ctx.scale(size, size);
      glow(ctx, -12, 0, 314, '#000c', 0.129);
      ctx.save();
      ctx.beginPath();
      // Expose only the part of this layer already crossed by the nozzle.
      ctx.rect(-265, from.y - bottom, 530, bottom - from.y + 3);
      const cursor = headX - 560;
      ctx.rect(
        leftToRight ? -265 : cursor,
        to.y - bottom,
        leftToRight ? cursor + 265 : 265 - cursor,
        from.y - to.y + 0.5
      );
      ctx.clip();
      ctx.drawImage(poster, -260, -bottom, 520, 416);
      ctx.restore();
      if (launch > 0) {
        ctx.save();
        ctx.globalAlpha = launch * fade * 0.26;
        // Distort a short reflection in the wake.
        for (let i = 0; i < 90; i += 2) {
          ctx.drawImage(
            poster,
            0,
            ((bottom - 3 - i * 2) * 840) / 416,
            1050,
            8,
            -260 + Math.sin(i * 5 + t * 3) * 6,
            i,
            520,
            2
          );
        }
        ctx.restore();
        ctx.globalAlpha = launch * fade;
        ctx.strokeStyle = '#c4eaff73';
        ctx.lineWidth = 1.7;
        for (let i = 0; i < 6; i++) {
          const dt = (t * 1.1 + i) % 6;
          ctx.beginPath();
          ctx.ellipse(-38 - dt * 12, -10 + dt * 3, 203 + dt * 22, 11 + dt * 4, 0, 0.12, 2.95);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (rise < 1) {
      const park = smooth((t - 13.22) / 0.8) * (1 - smooth((t - 20.54) / 1.46));
      // Keep both rails aligned with the roller mount.
      const nozzle = headX + (838 - headX) * park;
      const tip = headY - 5 - rise * 198;
      ctx.save();
      ctx.globalAlpha = 1 - rise;
      ctx.drawImage(guide, 0, tip - 402, 1120, 560);
      ctx.drawImage(tool, nozzle - 430, tip - 375, 860, 430);
      if (print > 0 && print < 1) {
        glow(ctx, nozzle, headY - 1, 32, '#ffac3999');
        glow(ctx, nozzle, headY - 1, 9, '#fff4bb');
      }
      ctx.restore();
    }
  }
  let frame = 0,
    elapsed = 0,
    last = 0,
    visible = false;
  function render(now: number) {
    if (now - last >= 32) {
      elapsed += last ? Math.min(70, now - last) * 0.001 : 0;
      last = now;
      paint(c!, elapsed);
    }
    frame = requestAnimationFrame(render);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (!visible || document.hidden) return;
    if (reduced.matches) paint(c!, elapsed);
    else frame = requestAnimationFrame(render);
  }
  const observer = new IntersectionObserver((es) => {
    visible = es.at(-1)!.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  reduced.addEventListener('change', sync, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true }
  );
}
