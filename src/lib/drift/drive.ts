// Arcade units: metres, seconds, radians. Positive yaw turns from +X towards +Z.
export const step = 1 / 120;
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const damp = (x: number, y: number, k: number, dt: number) => x + (y - x) * (1 - Math.exp(-k * dt));
export type Point = { x: number; z: number };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export type Pose = Point & { angle: number };
export function vehicle(p: Pose) {
  return {
    x: p.x,
    z: p.z,
    angle: p.angle,
    vx: 0,
    vz: 0,
    yaw: 0,
    steer: 0,
    travel: 0,
    load: 0,
    pull: 0,
    slide: 0,
    roll: 0,
    speed: 0,
    forward: 0,
    slip: 0,
    brake: false,
    reverse: 0,
  };
}
export type Car = ReturnType<typeof vehicle>;
export type Pedals = { gas: number; stop: number; turn: number; lock: boolean };
export const neutral = (): Pedals => ({ gas: 0, stop: 0, turn: 0, lock: false });
const axle = 0.873;
// Dynamic bicycle model. Resolve each contact patch in wheel space before
// applying its force and moment in the chassis frame. Velocities remain inertial.
export function drive(c: Car, input: Pedals, rough: boolean, dt = step) {
  const { gas, stop, turn } = input;
  c.pull = input.lock ? Math.max(step, c.pull + step) : c.pull > 0 && c.pull < 0.29 ? c.pull + step : 0;
  const lock = c.pull > 0;
  const ca = Math.cos(c.angle),
    sa = Math.sin(c.angle);
  const u = c.vx * ca + c.vz * sa,
    v = -c.vx * sa + c.vz * ca,
    speed = Math.hypot(u, v);
  const mag = Math.abs(u);
  c.steer = damp(c.steer, clamp(turn, -1.55, 1.55) * (0.58 / (1 + mag * 0.06)), 13, dt);
  const cs = Math.cos(c.steer),
    ss = Math.sin(c.steer);
  const frontSide = (v + axle * c.yaw) * cs - u * ss;
  const rearSide = v - axle * c.yaw;
  // Regularise low-speed slip so the tires can settle at rest.
  const frontSlip = Math.atan2(frontSide, Math.max(3.2, Math.abs(u * cs + (v + axle * c.yaw) * ss)));
  const rearSlip = Math.atan2(rearSide, Math.max(3.4, mag));
  c.reverse = stop > 0.1 && !gas && u < 0.45 ? c.reverse + dt : 0;
  const reverse = c.reverse > 0.19;
  c.brake = lock || (stop > 0.08 && !reverse) || (gas > 0.1 && u < -0.4);
  const thrust =
    gas * (u < -0.4 ? 17 : 12.8 - Math.min(5, mag * 0.22)) -
    stop * (reverse ? clamp(8 + u, 0, 8) : clamp(u * 14, 0, 18));
  const drag = 0.013 * u * mag + Math.tanh(u * 2) * (rough ? 5.5 : 0.95);
  const longitudinal =
    thrust - drag - (lock ? Math.tanh(u) * 5.2 : 0) + c.slide * gas * clamp(u / 10) * (lock ? 2.5 : 5.8);
  c.load = damp(c.load, clamp(-longitudinal / 18, -0.75, 1), 6, dt);
  const surface = rough ? 0.68 : 1;
  const frontGrip = (13.4 + 1.45 * c.load) * surface;
  const over = clamp((Math.abs(rearSlip) - 0.09) * 5.2);
  c.slide = damp(
    c.slide,
    lock ? 1 : over * gas * clamp(-Math.sign(rearSlip) * turn * 1.5),
    lock ? 24 : 4.8,
    dt
  );
  const rearGrip = (14.9 - 1.85 * c.load) * (1 - 0.44 * c.slide) * (lock ? 0.06 : 1) * surface;
  const front = -frontGrip * Math.tanh(frontSlip * 5.6),
    rear = -rearGrip * Math.tanh(rearSlip * 6.6);
  const fx = longitudinal - front * ss,
    fz = front * cs + rear;
  // Yaw damping, plus a limited stability assist at large slip. Steering
  // against the slide transfers the rear wheels back into the grip region.
  const slip = Math.atan2(v, Math.max(2, mag));
  const assist = clamp((Math.abs(slip) - 0.34) * 3, 0, 1) * (u > 1 ? 1 : -1);
  const moment = ((front * cs - rear) * axle) / 1.34 - c.yaw * (0.79 + 0.016 * mag) + assist * slip * 12;
  c.yaw = clamp(c.yaw + moment * dt, -2.45, 2.45);
  c.yaw *= Math.min(1, 0.965 + speed * 0.035);
  c.vx += (ca * fx - sa * fz) * dt;
  c.vz += (sa * fx + ca * fz) * dt;
  if (speed < 0.045 && !thrust) c.vx = c.vz = 0;
  c.angle = wrap(c.angle + c.yaw * dt);
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.travel += u * dt;
  c.speed = speed;
  c.forward = u;
  c.slip = slip;
  c.roll = damp(c.roll, clamp(-fz / 280, -0.085, 0.085), 6, dt);
}
// A capped accumulator prevents hidden tabs and slow frames from creating
// an unbounded backlog. The same 120 Hz steps run on 30, 60 and 144 Hz displays.
export function clock(tick: () => void) {
  let rest = 0;
  return (elapsed: number) => {
    rest += clamp(elapsed, 0, 0.2);
    while (rest >= step - 1e-10) {
      tick();
      rest -= step;
    }
  };
}
