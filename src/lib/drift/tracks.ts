import { distance, wrap, type Point, type Pose } from './drive.ts';

export type Level = {
  name: string;
  site: string;
  accent: number;
  sky: number;
  haze: number;
  edge: number;
  width: number;
  time: number;
  par: number;
  gates: number;
  brief: string;
  points: number[][];
};
export const levels: Level[] = [
  {
    name: 'Drift Academy',
    site: 'Apex proving ground',
    accent: 0xff9f32,
    sky: 0x3678a5,
    haze: 0xffe3bc,
    edge: 0xe45726,
    width: 10,
    time: 0,
    par: 36,
    gates: 12,
    brief: 'Follow the figure eight. Hold a slide for 0.45 s.',
    points: [
      [-32, -21],
      [0, 0],
      [40, 26],
      [64, 22],
      [76, 0],
      [65, -24],
      [39, -27],
      [0, 0],
      [-40, 26],
      [-66, 23],
      [-76, 0],
      [-64, -24],
      [-46, -27],
    ],
  },
  {
    name: 'Warehouse Run',
    site: 'Freight hall 04',
    accent: 0xffb346,
    sky: 0x293740,
    haze: 0x617886,
    edge: 0xe6ad40,
    width: 7.8,
    time: 90,
    par: 42,
    gates: 12,
    brief: 'Knock down 3 boxes and link 2 slides before time runs out.',
    points: [
      [-48, -44],
      [18, -44],
      [52, -43],
      [70, -28],
      [67, -7],
      [46, 3],
      [5, -8],
      [-15, 7],
      [6, 21],
      [58, 25],
      [66, 44],
      [35, 55],
      [-32, 53],
      [-65, 29],
      [-69, -26],
    ],
  },
  {
    name: 'Sideways Precision',
    site: 'Redrock switchbacks',
    accent: 0xff7c42,
    sky: 0x486e87,
    haze: 0xffc489,
    edge: 0xd54325,
    width: 7.5,
    time: 0,
    par: 50,
    gates: 14,
    brief: 'Bank 650 drift points. Link 2 slides through the bends.',
    points: [
      [-65, -52],
      [2, -54],
      [62, -54],
      [87, -39],
      [80, -13],
      [44, -17],
      [14, -28],
      [-2, -8],
      [22, 4],
      [68, 19],
      [71, 49],
      [45, 60],
      [8, 39],
      [-16, 21],
      [-42, 40],
      [-70, 59],
      [-92, 41],
      [-73, 14],
      [-41, -5],
      [-47, -23],
      [-83, -29],
      [-86, -44],
    ],
  },
  {
    name: 'Arm & Drift',
    site: 'Servo arena',
    accent: 0x36f7cc,
    sky: 0x152e44,
    haze: 0x556888,
    edge: 0x25ceb6,
    width: 9.5,
    time: 0,
    par: 58,
    gates: 12,
    brief: 'Strike 3 targets and score 250 drift points. Duck under amber beams.',
    points: [
      [-49, -51],
      [12, -51],
      [60, -50],
      [86, -30],
      [77, 4],
      [52, 13],
      [20, -10],
      [1, 5],
      [16, 35],
      [-10, 54],
      [-62, 53],
      [-83, 27],
      [-62, 3],
      [-45, -13],
      [-68, -34],
    ],
  },
  {
    name: 'Precision Pickup',
    site: 'Pier 07 • cargo terminal',
    accent: 0x88f3ff,
    sky: 0x5a6c94,
    haze: 0xffbe91,
    edge: 0x3278b5,
    width: 8,
    time: 0,
    par: 70,
    gates: 12,
    brief: 'Grab and stow 2 blue cubes. Score 200 drift points with at most 6 impacts.',
    points: [
      [-58, -48],
      [12, -48],
      [65, -49],
      [83, -31],
      [61, -7],
      [30, -11],
      [20, 10],
      [66, 32],
      [58, 54],
      [17, 54],
      [-23, 20],
      [-60, 45],
      [-88, 28],
      [-81, -24],
    ],
  },
  {
    name: 'Midnight Circuit',
    site: 'Riverside • night shift',
    accent: 0xff5485,
    sky: 0x101737,
    haze: 0x44366d,
    edge: 0xff3064,
    width: 8.6,
    time: 135,
    par: 76,
    gates: 16,
    brief: 'Stow 1 cube, hit 2 arm targets and score 800 drift points. Watch the moving barriers.',
    points: [
      [-75, -58],
      [-12, -58],
      [45, -58],
      [85, -34],
      [73, 1],
      [37, -7],
      [24, 14],
      [84, 48],
      [68, 76],
      [24, 72],
      [-11, 38],
      [-52, 72],
      [-90, 60],
      [-86, 18],
      [-37, 2],
      [-17, -16],
      [-55, -28],
      [-86, -33],
      [-97, -48],
    ],
  },
];

export const offset = (p: Pose, side: number, ahead = 0) => ({
  x: p.x + Math.cos(p.angle) * ahead - Math.sin(p.angle) * side,
  z: p.z + Math.sin(p.angle) * ahead + Math.cos(p.angle) * side,
  angle: p.angle,
});
function spline(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
export function course(index: number) {
  const level = levels[index],
    path = level.points;
  // Resample closed cubic curves at nearly uniform arc length for kerbs, gates and recovery.
  const dense: Point[] = [];
  for (let i = 0; i < path.length; i++) {
    const node = (k: number) => path[(i + k + path.length) % path.length];
    for (let j = 0; j < 100; j++) {
      const coord = (a: number) => spline(node(-1)[a], node(0)[a], node(1)[a], node(2)[a], j / 100);
      dense.push({ x: coord(0), z: coord(1) });
    }
  }
  dense.push(dense[0]);
  let length = 0;
  const arc = dense.map((p, i) => (length += i ? distance(p, dense[i - 1]) : 0));
  const n = Math.round(length / 1.2),
    road: Pose[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const s = (i * length) / n;
    while (arc[j] < s) j++;
    const t = (s - arc[j - 1]) / (arc[j] - arc[j - 1]);
    const a = dense[j - 1],
      b = dense[j];
    road.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, angle: 0 });
  }
  const at = (i: number) => road[((Math.round(i) % n) + n) % n];
  const sample = (t: number) => at(t * n);
  road.forEach((p, i) => (p.angle = Math.atan2(at(i + 1).z - at(i - 1).z, at(i + 1).x - at(i - 1).x)));
  function nearest(p: Point, prefer?: number) {
    let best = 0,
      near = Infinity;
    for (let i = 0; i < n; i++) {
      const q = road[i],
        d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2;
      if (d >= near) continue;
      // Prefer the inbound branch at the crossover, but never in wall tests.
      const cost = prefer == null ? d : d + Math.min(8, Math.abs(wrap(q.angle - prefer)) * 5);
      if (cost < near) {
        near = cost;
        best = i;
      }
    }
    return best;
  }
  function clear(p: Point, margin = 0) {
    return distance(p, at(nearest(p))) > level.width + margin;
  }
  const gates = Array.from({ length: level.gates }, (_, i) => sample((i + 1) / level.gates));
  // The car starts on the grid, a short distance behind the timing line.
  const finish = offset(at(0), 0, 11);
  gates[gates.length - 1] = finish;
  return { level, index, road, n, at, sample, nearest, gates, finish, length, clear };
}
export type Course = ReturnType<typeof course>;
export function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
