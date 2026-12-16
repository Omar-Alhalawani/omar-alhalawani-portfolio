// Positions use arbitrary scene units. Only the input / servo ranges are
// hardware values. Left and right are expressed as lift and reach for visitors.
export type Point = { x: number; z: number };
type Piece = Point & { y: number; vy: number; stowed: boolean; slot: number };
export const obstacles = [
  { x: -3.65, z: -2.22, r: 0.65 },
  { x: -0.06, z: -2.28, r: 0.48 },
  { x: 3.62, z: -0.92, r: 0.59 },
  { x: -3.98, z: 1.6, r: 0.44 },
  { x: 1.72, z: 2.21, r: 0.6 },
];
export const bounds = { x: 6, z: 4 },
  pivot = 0.66;
export const limit = (n: number, min = 0, max = 180) => Math.min(max, Math.max(min, n));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const translate = (p: Point, angle: number, d: number) => ({
  x: p.x + d * Math.cos(angle),
  z: p.z + d * Math.sin(angle),
});
export const dials = ['base', 'lift', 'reach', 'claw'] as const;
export type Dial = (typeof dials)[number];
export function createCar() {
  const pieces: Piece[] = [
    [1.22, 0],
    [-1.18, 2.43],
    [3.68, 1.53],
  ].map(([x, z]) => ({ x, z, y: 0.18, vy: 0, stowed: false, slot: 0 }));
  return {
    x: -1.8,
    z: 0,
    angle: 0,
    travel: 0,
    steering: 0,
    pieces,
    held: -1,
    blocked: false,
    knobs: { base: 0, lift: 0, reach: 98, claw: 0 },
  };
}
export type Car = ReturnType<typeof createCar>;
export function tray(car: Car) {
  return translate(car, car.angle, -0.86);
}
export function inside(car: Car, p: Point) {
  const center = tray(car),
    dx = p.x - center.x,
    dz = p.z - center.z;
  return (
    Math.abs(dx * Math.cos(car.angle) + dz * Math.sin(car.angle)) < 0.57 &&
    Math.abs(dz * Math.cos(car.angle) - dx * Math.sin(car.angle)) < 0.59
  );
}
function collision(p: Point, r: number) {
  return (
    Math.abs(p.x) > bounds.x - r ||
    Math.abs(p.z) > bounds.z - r ||
    obstacles.some((o) => distance(p, o) < o.r + r)
  );
}
export function arm(car: Car) {
  const origin = translate(car, car.angle, pivot),
    yaw = (car.knobs.base * Math.PI) / 180;
  const reach = 0.72 + car.knobs.reach * 0.0082;
  const target = translate(origin, car.angle + yaw, reach);
  const inTray = inside(car, target);
  const overBody = Math.abs(pivot + Math.cos(yaw) * reach) < 1.64 && Math.sin(yaw) * reach < 0.98;
  const floor = inTray ? 1.24 : overBody ? 1.72 : collision(target, 0.19) ? 1.01 : 0.18;
  const y = Math.max(floor, 0.18 + car.knobs.lift * 0.012);
  const graspable = car.pieces.findIndex(
    (p) => !p.stowed && distance(target, p) < 0.315 && Math.abs(y - p.y) < 0.24
  );
  return { ...target, y, origin, yaw, reach, inTray, graspable };
}
function syncPayload(car: Car) {
  const grip = arm(car);
  const item = car.pieces[car.held];
  if (item) Object.assign(item, { x: grip.x, z: grip.z, y: grip.y, vy: 0 });
  for (const p of car.pieces) {
    if (p.stowed) Object.assign(p, translate(tray(car), car.angle + Math.PI / 2, p.slot * 0.403));
  }
}
export function dial(car: Car, key: Dial, value: number) {
  const previous = car.knobs.claw;
  // Keep a low payload clear of the car and the lip of the collection tray.
  if (car.held >= 0 && (key === 'base' || key === 'reach') && car.knobs.lift < 128) {
    const trial = { ...car, knobs: { ...car.knobs, [key]: limit(value) } };
    const next = arm(trial);
    if (next.inTray || next.y > 0.18 + car.knobs.lift * 0.012) return;
  }
  car.knobs[key] = limit(Math.round(value));
  if (key === 'claw') {
    const hand = arm(car);
    if (previous < 110 && car.knobs.claw >= 110 && car.held === -1) car.held = hand.graspable;
    if (car.held >= 0 && car.knobs.claw < 68) {
      const piece = car.pieces[car.held];
      piece.stowed = hand.inTray;
      if (piece.stowed) {
        piece.slot = [0, 1, -1].find(
          (slot) => !car.pieces.some((other) => other !== piece && other.stowed && other.slot === slot)
        )!;
      }
      // A release against the body or a rail settles on the nearest clear floor.
      if (!piece.stowed) {
        const dir = Math.atan2(piece.z - car.z, piece.x - car.x);
        let point: Point = piece;
        const occupied = (p: Point) =>
          collision(p, 0.2) ||
          [-0.86, 0, 0.86].some((d) => distance(translate(car, car.angle, d), p) < 1.06) ||
          car.pieces.some((q) => q !== piece && !q.stowed && distance(q, p) < 0.4);
        for (let i = 0; occupied(point) && i < 760; i++)
          point = translate(piece, dir + i * 2.4, 0.092 * Math.sqrt(i));
        piece.x = point.x;
        piece.z = point.z;
      }
      car.held = -1;
    }
  }
  syncPayload(car);
}
export function advance(car: Car, drive: number, turn: number, dt: number) {
  car.steering = (turn * Math.PI) / 6;
  car.blocked = false;
  const n = Math.max(1, Math.ceil(dt * 60));
  for (let i = 0; i < n; i++) {
    const step = dt / n;
    const move = drive * 1.48 * step;
    if (move) {
      const heading = car.angle + (Math.tan(car.steering) * move) / 1.58;
      const next = translate(car, heading, move);
      const hits = [-0.86, 0, 0.86].some((off) => {
        const p = translate(next, heading, off);
        return (
          collision(p, 0.88) ||
          car.pieces.some((q, index) => !q.stowed && car.held !== index && distance(p, q) < 1.028)
        );
      });
      if (hits) car.blocked = true;
      else {
        Object.assign(car, next);
        car.angle = heading;
        car.travel += move;
      }
    }
    for (const [id, p] of car.pieces.entries()) {
      const support = p.stowed ? 1.245 : 0.18;
      if (car.held === id || p.y <= support) continue;
      p.vy -= step * 8;
      p.y = Math.max(support, p.y + p.vy * step);
    }
  }
  syncPayload(car);
  return car.pieces.some((p, i) => i !== car.held && p.y > (p.stowed ? 1.245 : 0.18));
}
export function guidance(car: Car) {
  const a = arm(car);
  if (car.blocked) return 'Path blocked · reverse or steer away';
  if (car.held !== -1) {
    if (a.inTray) return 'Over tray · open the claw';
    return car.knobs.lift < 128 ? 'Gripped · raise Lift above 130°' : 'Raised · rotate Base toward 180°';
  }
  if (car.pieces.every((p) => p.stowed)) return 'All three pieces collected';
  if (car.knobs.claw >= 110) return 'Open the claw to try again';
  if (a.graspable !== -1) return 'Aligned · close Claw past 110°';
  if (a.y > 0.42) return 'Lower Lift above a green piece';
  return 'Line up the ring with a green piece';
}
