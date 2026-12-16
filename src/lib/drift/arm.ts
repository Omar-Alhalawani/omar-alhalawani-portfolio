import { clamp, damp, distance, step, wrap, type Car, type Pose } from './drive.ts';
import { offset, type Course } from './tracks.ts';
export type Kind = 'box' | 'cone' | 'cube' | 'disc' | 'post' | 'slider' | 'bar';
export type Item = Pose & {
  kind: Kind;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  tumble: number;
  gone: boolean;
  stowed: boolean;
  home: Pose;
};
export type Effect = 'hit' | 'break' | 'grab' | 'stow' | 'open' | 'pass' | 'finish' | 'fail' | 'slide';
export type Feedback = (event: Effect, p: Pose, y?: number) => void;
export function props(track: Course, free: boolean) {
  const items: Item[] = [];
  const { sample, index, n, at, level } = track;
  function add(kind: Kind, p: Pose, y: number) {
    items.push({ ...p, home: p, kind, y, vx: 0, vz: 0, vy: 0, tumble: 0, gone: false, stowed: false });
  }
  const every = free ? 5 : 8;
  for (let i = 0; i < n; i += every * 3) {
    const d = i % 2 ? 1 : -1;
    for (const side of [d, -d]) add('cone', offset(at(i + 12), side * (level.width - 1.35)), 0.43);
  }
  const all = free || index >= 3;
  if (all) {
    const targetCount = index === 3 ? 10 : 6;
    for (let i = 0; i < targetCount; i++) {
      const p = sample((i + 0.53) / targetCount);
      add('disc', offset(p, (i % 2 ? -1 : 1) * 2.35), 1.19);
    }
    for (const f of [0.24, 0.66]) add('bar', sample(f), 1.73);
  }
  if (index >= 4 || free || index === 3) {
    for (const f of [0.028, 0.19, 0.41, 0.61, 0.8, 0.94])
      add('cube', offset(sample(f), f === 0.028 ? 0 : f > 0.5 ? -1.6 : 1.6), 0.35);
  }
  if (index !== 0 || free) {
    for (let i = 0; i < (index === 1 ? 13 : 7); i++) {
      const p = sample((i + 0.65) / (index === 1 ? 13 : 7));
      const side = i % 2 ? 1 : -1;
      const shift = index === 1 || free ? 0 : side * (level.width - 3.4);
      for (let j = 0; j < (index === 1 ? 3 : 2); j++) add('box', offset(p, shift + side * j * 1.22), 0.59);
      if (index === 1) add('box', offset(p, side * 1.3), 1.77);
    }
  }
  if ([1, 4, 5].includes(index)) {
    for (let i = 0; i < 7; i++) {
      const p = sample((i + 0.83) / 7);
      for (const d of [-1, 1]) add('post', offset(p, d * (i % 2 ? 5.2 : 4.45)), 1.27);
    }
  }
  if (index === 5) for (const t of [0.14, 0.32, 0.54, 0.75]) add('slider', sample(t), 0.78);
  return items;
}

export const armInput = () => ({
  yaw: 0,
  height: 1.1,
  grab: false,
  release: false,
  assist: false,
  stow: false,
});
export type ArmInput = ReturnType<typeof armInput>;
export function armState() {
  return {
    yaw: 0.72,
    y: 1.05,
    reach: 2.13,
    claw: 0,
    x: 0,
    z: 0,
    closed: false,
    grace: 0,
    held: -1,
    stored: 0,
    phase: 0,
    ready: false,
    motion: 0,
  };
}
export type Hand = ReturnType<typeof armState>;
const canGrab = (o: Item) => o.kind === 'cube' && !o.stowed && !o.gone;
export function moveArm(hand: Hand, c: Car, items: Item[], pad: ArmInput, emit: Feedback) {
  const dt = step;
  const pivot = offset(c, 0, 0.66);
  let yaw = pad.yaw,
    h = pad.height,
    reach = 2.23;
  let nearest = -1,
    best = 6.2;
  const auto = pad.assist || pad.grab || hand.grace > 0;
  if (auto && hand.held < 0) {
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (p.gone || p.stowed || (!canGrab(p) && (!pad.assist || p.kind !== 'disc'))) continue;
      const d = distance(p, pivot);
      if (d < best) {
        best = d;
        nearest = i;
      }
    }
  }
  if (nearest !== -1) {
    const p = items[nearest];
    yaw = wrap(Math.atan2(p.z - pivot.z, p.x - pivot.x) - c.angle);
    h = p.y;
    reach = clamp(best, 1.2, 2.82);
  }
  if (pad.stow && hand.held >= 0 && !hand.phase) hand.phase = 1;
  if (hand.phase) {
    h = 2.03;
    reach = 1.54;
    yaw = hand.phase === 1 ? hand.yaw : Math.PI;
    if (hand.phase === 1 && hand.y > 1.93) hand.phase = 2;
  }
  const old = hand.yaw,
    prior = hand.y;
  hand.yaw = wrap(hand.yaw + clamp(wrap(yaw - hand.yaw), -dt * 6.9, dt * 6.9));
  hand.reach = damp(hand.reach, Math.min(reach, Math.sqrt(8.98 - (h - 0.81) ** 2)), 13, dt);
  const across =
    Math.abs(0.66 + Math.cos(hand.yaw) * hand.reach) < 1.67 &&
    Math.abs(Math.sin(hand.yaw) * hand.reach) < 1.04;
  hand.y = Math.max(across ? 1.85 : 0.31, damp(hand.y, h, 12, dt));
  hand.motion = Math.abs(wrap(old - hand.yaw)) + Math.abs(prior - hand.y);
  hand.x = pivot.x + Math.cos(c.angle + hand.yaw) * hand.reach;
  hand.z = pivot.z + Math.sin(c.angle + hand.yaw) * hand.reach;
  const tip = { x: hand.x, z: hand.z, angle: c.angle + hand.yaw };
  hand.ready = items.some((o) => canGrab(o) && distance(o, hand) < 0.87 && Math.abs(o.y - hand.y) < 0.72);
  if (pad.grab && hand.held < 0) {
    hand.grace = 0.63;
    hand.closed = true;
  }
  if (pad.release || (hand.phase === 2 && Math.abs(wrap(Math.PI - hand.yaw)) < 0.055)) {
    const held = items[hand.held];
    hand.grace = 0;
    hand.closed = false;
    if (held) {
      if (hand.phase === 2 && distance(hand, offset(c, 0, -0.86)) < 0.61) {
        held.stowed = true;
        hand.stored++;
        emit('stow', tip, hand.y);
      } else {
        held.vx = c.vx * 0.46;
        held.vz = c.vz * 0.46;
        held.vy = 0.35;
        emit('open', tip, hand.y);
      }
    } else emit('open', tip, hand.y);
    hand.held = -1;
    hand.phase = 0;
  }
  hand.grace = Math.max(0, hand.grace - dt);
  if (hand.ready && hand.grace > 0) {
    hand.held = items.findIndex(
      (o) => canGrab(o) && distance(o, hand) < 0.87 && Math.abs(o.y - hand.y) < 0.72
    );
    hand.grace = 0;
    emit('grab', tip, hand.y);
  }
  hand.claw = damp(hand.claw, hand.closed ? 180 : 0, 24, dt);
  let stored = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind !== 'cube') continue;
    if (item.stowed) {
      Object.assign(item, offset(c, ((stored % 3) - 1) * 0.39, -0.86 + (stored < 3 ? 0.23 : -0.23)));
      item.y = 1.265;
      stored++;
    } else if (i === hand.held) {
      Object.assign(item, tip);
      item.y = hand.y;
    } else if (item.y > 0.35 || item.vy !== 0 || item.vx !== 0 || item.vz !== 0) {
      item.vy -= dt * 15;
      item.y += item.vy * dt;
      item.x += item.vx * dt;
      item.z += item.vz * dt;
      if (item.y <= 0.35) {
        item.y = 0.35;
        item.vy = item.vy < -1.8 ? -item.vy * 0.25 : 0;
        item.vx *= 0.91;
        item.vz *= 0.91;
        if (Math.hypot(item.vx, item.vz) < 0.04) item.vx = item.vz = 0;
      }
    }
  }
}
