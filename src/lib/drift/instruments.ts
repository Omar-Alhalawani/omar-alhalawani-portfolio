import { requirements, total, type Race } from './race.ts';
import { clamp } from './drive.ts';
import { num, time } from './menu.ts';

function message(s: Race, touch: boolean, pad: boolean) {
  const { hand, car, track } = s;
  const control = (key: string, tap: string, button: string) => (pad ? button : touch ? tap : key);
  if (hand.phase) return 'Stowing cube…';
  if (hand.held !== -1) return control('E to stow in tray', 'Tap Stow to load the tray', 'Y to stow in tray');
  if (hand.ready) return control('Click or Z to grab cube', 'Tap Grab to collect', 'X to grab cube');
  if (s.missed) return 'Missed gate  ·  ' + control('R', '↻', 'Back') + ' to recover';
  if (s.wrong) return 'Wrong way  ·  ' + control('R', '↻', 'Back') + ' to recover';
  if (s.noticeTime > 0) return s.notice;
  if (s.rough) return 'Off track  ·  ' + control('R', '↻', 'Back') + ' to recover';
  if (!s.started && !hand.closed) {
    if (s.free || track.index >= 3)
      return control(
        'W drive  ·  Mouse to aim  ·  Q assist',
        'Go to drive  ·  Drag to aim',
        'RT drive  ·  LB assist'
      );
    return control(
      'W / S drive  ·  A / D steer  ·  Space drift',
      'Hold Go  ·  Steer with ◀ and ▶',
      'RT / LT drive  ·  Left stick steer  ·  A drift'
    );
  }
  if (s.slide)
    return (
      Math.round((Math.abs(car.slip) * 180) / Math.PI) +
      '°  /  ' +
      s.streak.toFixed(1) +
      ' s  /  ' +
      num(Math.floor(s.drift)) +
      ' drift pts'
    );
  if (track.index === 0 && !s.free && s.longest < 0.45)
    return 'Steer into a turn and tap ' + control('Space', 'Drift', 'A');
  if (s.free || track.index >= 3) {
    if (hand.closed) return control('Right click or X', 'Open', 'B') + '  /  Open claw';
    return control(
      'Q assist  ·  Z grab  ·  E stow',
      'Drag to aim  ·  Hold Aim to assist',
      'LB assist  ·  X grab  ·  Y stow'
    );
  }
  if (!s.free && s.lap) return 'Keep driving to finish the remaining goals';
  return '';
}

export function instruments(root: HTMLElement) {
  const node = (q: string) => root.querySelector<HTMLElement>(q)!;
  const score = node('[data-points]'),
    combo = node('[data-combo]'),
    elapsed = node('[data-elapsed]'),
    speed = node('[data-speed]'),
    bar = node('.dg-dial i');
  const place = node('.dg-place'),
    lap = node('.dg-lap'),
    goals = node('.dg-goals'),
    tip = node('.dg-tip');
  const canvas = root.querySelector<HTMLCanvasElement>('.dg-map')!,
    ctx = canvas.getContext('2d')!;
  function map(s: Race) {
    const { car, track } = s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 342, 232);
    const scale = track.index === 0 ? 1.84 : 1.28;
    ctx.setTransform(scale, 0, 0, scale, 171, 112);
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#a6b8c5';
    ctx.beginPath();
    for (let i = 0; i < track.n; i += 3) ctx.lineTo(track.road[i].x, track.road[i].z);
    ctx.closePath();
    ctx.stroke();
    if (!s.free) {
      ctx.strokeStyle = '#51ffcd';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.next.x, s.next.z, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const o of s.items)
      if (!o.stowed && !o.gone && (o.kind === 'cube' || o.kind === 'disc')) {
        ctx.fillStyle = o.kind === 'cube' ? '#44f7ff' : '#ff7358';
        ctx.fillRect(o.x - 3, o.z - 3, 6, 6);
      }
    ctx.translate(car.x, car.z);
    ctx.rotate(car.angle);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#142233';
    ctx.fillStyle = '#ffb451';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  function show(el: HTMLElement, text: string) {
    if (el.textContent !== text) el.textContent = text;
  }
  function update(s: Race, touch: boolean, pad: boolean, toast: string) {
    const { car, track, free } = s,
      limit = free ? 0 : track.level.time;
    show(score, num(total(s)));
    show(combo, s.combo > 1 ? s.combo.toFixed(1) + '×' : '');
    show(elapsed, time(limit ? Math.max(0, limit - s.elapsed) : s.elapsed));
    elapsed.classList.toggle('dg-urgent', !!limit && limit - s.elapsed <= 12);
    show(speed, (car.forward < -0.5 ? 'R ' : '') + Math.round(car.speed * 3.6));
    bar.style.transform = 'scaleX(' + clamp(car.speed / 26) + ')';
    show(
      lap,
      free
        ? 'Free Drift · Lap ' + (s.lap + 1)
        : s.lap
          ? '✓ Lap complete'
          : 'Gates  ' + s.gate + ' / ' + track.gates.length
    );
    show(place, track.level.name);
    const html = free
      ? ''
      : requirements(s)
          .map(
            (g) => '<span class="' + (g.met ? 'dg-met' : '') + '">' + (g.met ? '✓ ' : '') + g.text + '</span>'
          )
          .join('');
    if (goals.innerHTML !== html) goals.innerHTML = html;
    const msg = toast || message(s, touch, pad);
    show(tip, msg);
    tip.hidden = !msg;
    tip.classList.toggle('dg-chain', s.slide);
    map(s);
  }
  return update;
}
