import * as T from 'three';
import { rng, type Course } from './tracks.ts';

export function canvasMap(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  paint(el.getContext('2d')!);
  const texture = new T.CanvasTexture(el);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');
export function radial(soft = false) {
  return canvasMap(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [r, a] of soft
      ? [
          [0, 1],
          [0.48, 0.74],
          [1, 0],
        ]
      : [
          [0, 1],
          [0.09, 0.68],
          [0.28, 0.25],
          [0.65, 0.066],
          [1, 0],
        ])
      grad.addColorStop(r, 'rgba(255,255,255,' + a + ')');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  });
}
export function asphalt(track: Course, road: boolean) {
  const rand = rng(3),
    inside = track.index === 1 || track.index === 3;
  const wet = track.index === 5;
  const s = 768;
  const tex = canvasMap(s, s, (ctx) => {
    const img = ctx.createImageData(s, s),
      d = img.data;
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const i = 4 * (x + y * s);
        const base = road
          ? inside
            ? 109
            : wet
              ? 54
              : 77
          : inside
            ? 72
            : track.index === 2
              ? 116
              : wet
                ? 35
                : 97;
        const noise =
          (rand() + rand() + rand() - 1.5) * (inside ? 10 : 22) + (rand() < 0.015 ? rand() * 54 - 18 : 0);
        const a =
          base + noise + 4 * Math.sin(x * 0.08) * Math.cos(y * 0.024) + 2 * Math.sin(x * 0.24 + y * 0.01);
        d[i] = a + (road ? 0 : track.index === 2 ? 37 : 1);
        d[i + 1] = a + (road || inside ? 5 : 0);
        d[i + 2] = a + (road || inside ? 9 : track.index === 2 ? -34 : 3);
        d[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    if (inside || !road) {
      for (let n = 0; n < s; n += 192) {
        ctx.fillStyle = '#111a253d';
        ctx.fillRect(n, 0, 2, s);
        ctx.fillRect(0, n, s, 2);
        ctx.fillStyle = '#ffffff17';
        ctx.fillRect(n + 2, 0, 1, s);
        ctx.fillRect(0, n + 2, s, 1);
      }
    }
    if (!road) return;
    for (let n = 0; n < 80; n++) {
      const x = rand() * s,
        y = rand() * s;
      ctx.fillStyle = '#dfe4ed12';
      ctx.fillRect(x, y, rand() * 2, rand() * 115);
    }
    for (let i = 0; i < 36; i++) {
      const x = rand() * 620 + 74;
      const dx = rand() * 190 - 95;
      ctx.strokeStyle = 'rgba(10,15,21,' + (0.022 + rand() * 0.063) + ')';
      ctx.lineWidth = 2 + rand() * 5;
      for (const j of [0, 57]) {
        ctx.beginPath();
        ctx.moveTo(x + j, 0);
        ctx.bezierCurveTo(x + j + dx, 256, x + j - dx, 512, x + j, 768);
        ctx.stroke();
      }
    }
    for (let side = 0; side < 2; side++) {
      ctx.save();
      if (side) {
        ctx.translate(s, 0);
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = hex(track.level.edge);
      ctx.fillRect(0, 0, 32, s);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = '#e9ebe6';
        ctx.fillRect(0, 96 * i, 32, 48);
        ctx.fillStyle = '#161d2899';
        ctx.fillRect(0, 96 * i, 32, 2);
        ctx.fillRect(0, 96 * i + 48, 32, 2);
        ctx.fillStyle = '#ffffff9c';
        ctx.fillRect(46, 96 * i, 3, 32);
      }
      ctx.fillStyle = '#f6f4e9';
      ctx.fillRect(33, 0, 7, s);
      ctx.fillStyle = '#03091744';
      ctx.fillRect(10, 0, 2, s);
      ctx.fillStyle = '#fffc';
      ctx.fillRect(4, 0, 2, s);
      ctx.restore();
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#e1e9ee59';
      ctx.fillRect(382, i * 128, 4, 47);
    }
    for (let i = 0; i < 11500; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#14151a38' : '#eae5dc22';
      ctx.fillRect(rand() * s, rand() * s, rand() * 2.8 + 1, rand() * 2 + 1);
    }
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
// A continuous horizon painted on the inside of the sky dome. Hills use a
// periodic profile so there is no visible join as the camera turns.
export function horizon(track: Course) {
  const rand = rng(721),
    night = [3, 5].includes(track.index),
    sky = track.level.sky,
    haze = track.level.haze;
  const pano = canvasMap(3072, 768, (ctx) => {
    const w = 3072,
      h = 768;
    const grad = ctx.createLinearGradient(0, 30, 0, 389);
    grad.addColorStop(0, night ? '#030621' : '#20517f');
    grad.addColorStop(0.58, hex(sky));
    grad.addColorStop(0.88, hex(haze));
    grad.addColorStop(1, night ? '#e57786' : '#fff4d3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    if (night) {
      for (let i = 0; i < 1900; i++) {
        ctx.fillStyle = 'rgba(242,244,255,' + rand() * 0.75 + ')';
        ctx.fillRect(rand() * w, rand() * 300, rand() * 2, 1);
      }
    } else {
      for (let i = 0; i < 150; i++) {
        const x = rand() * w,
          y = rand() * 185 + 138;
        for (let j = 0; j < 14; j++) {
          ctx.fillStyle = 'rgba(255,251,238,' + rand() * 0.036 + ')';
          ctx.beginPath();
          ctx.ellipse(
            x + rand() * 126,
            y + rand() * 12,
            rand() * 110,
            rand() * 5,
            rand() * 0.066,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    }
    const x = night ? 1480 : 1185,
      y = night ? 270 : 303;
    const glow = ctx.createRadialGradient(x, y, 10, x, y, night ? 115 : 245);
    glow.addColorStop(0, night ? '#fff3fdca' : '#fffde6');
    glow.addColorStop(0.25, night ? '#f897e129' : '#ffb56c80');
    glow.addColorStop(1, '#ffdcbc00');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 260, 0, 520, 440);
    ctx.fillStyle = '#fffbe1';
    ctx.beginPath();
    ctx.arc(x, y, night ? 19 : 18, 0, 2 * Math.PI);
    ctx.fill();
    for (let layer = 0; layer < 5; layer++) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= w; i++) {
        const a = (i * Math.PI * 2) / w,
          b = a + layer * 0.64;
        const v =
          38 * Math.sin(b * 7) +
          16 * Math.cos(b * 22) +
          6 * Math.cos(54 * a) +
          3 * Math.sin(117 * b) +
          rand() * 3;
        ctx.lineTo(i, 344 + layer * 11 + v * (track.index === 2 ? 1.42 : 0.63));
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = night
        ? ['#6a4471', '#493766', '#312853', '#211f40', '#131932'][layer]
        : track.index === 2
          ? ['#d59072', '#b67661', '#865245', '#61433d', '#413532'][layer]
          : ['#b0a6a2', '#84909a', '#657885', '#45596a', '#2d4658'][layer];
      ctx.fill();
    }
  });
  const mesh = new T.Mesh(
    new T.SphereGeometry(325, 64, 32),
    new T.MeshBasicMaterial({ map: pano, side: T.BackSide, fog: false, depthWrite: false })
  );
  mesh.rotation.y = track.index === 0 ? -1.12 : -0.66;
  mesh.renderOrder = -8;
  return mesh;
}
export function panel(text: string, accent: number, light = false) {
  return canvasMap(512, 96, (ctx) => {
    ctx.fillStyle = light ? hex(accent) : '#101827';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = light ? '#101827' : hex(accent);
    ctx.save();
    ctx.transform(1, 0, -0.32, 1, 0, 0);
    for (const x of [30, 54, 502, 526]) ctx.fillRect(x, 0, 12, 96);
    ctx.restore();
    ctx.fillStyle = light ? '#111a26' : '#eef6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 57px Arial, sans-serif';
    ctx.fillText(text, 256, 53, 370);
  });
}
export function windows(seed: number) {
  const rand = rng(seed);
  return canvasMap(256, 512, (ctx) => {
    ctx.fillStyle = '#101630';
    ctx.fillRect(0, 0, 256, 512);
    const shades = ['#f8cd98', '#ffd7a2', '#96e2fe', '#5e78af', '#ff7695'];
    for (let y = 0; y < 512; y += 16) {
      const c = shades[Math.floor(rand() * shades.length)];
      for (let x = 0; x < 256; x += 12) {
        ctx.fillStyle = rand() > 0.49 ? c : '#334672';
        ctx.globalAlpha = 0.17 + rand() * 0.72;
        ctx.fillRect(x, y, 10, 9);
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#080f25ac';
    for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 4, 512);
  });
}
