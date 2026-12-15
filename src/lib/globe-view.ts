import earth from '../data/contact-geography.json';
import {
  geographicPosition,
  globeNodes,
  globeRoutes,
  intercontinentalPoint,
  GLOBE_RADIUS as R,
} from './contact-globe';
import type { Vector3 } from 'three';

const world = (p: readonly number[]) => geographicPosition(p[0], p[1]);
const land = earth.dots.medium.map(world);
const coasts = earth.coasts.map((line) => line.map(world));
const meridians = Array.from({ length: 12 }, (_, i) =>
  Array.from({ length: 61 }, (_, n) => geographicPosition(n * 3 - 90, i * 30))
);
const parallels = Array.from({ length: 7 }, (_, i) =>
  Array.from({ length: 121 }, (_, n) => geographicPosition(i * 22.5 - 67.5, n * 3))
);
const arcs = globeRoutes.map(([a, b]) =>
  Array.from({ length: 51 }, (_, i) => intercontinentalPoint(globeNodes[a], globeNodes[b], i / 50, 0.34))
);
const nodes = Object.values(globeNodes).map(world);
const tilt = (23 * Math.PI) / 180;
const round = (v: number) => Math.round(v * 10) / 10;
export function view(degrees: number) {
  const phi = (degrees * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi);
  const project = ({ x, y, z }: Vector3) => {
    const t = z * cos - x * sin;
    const top = y * Math.cos(tilt) - t * Math.sin(tilt);
    const depth = y * Math.sin(tilt) + t * Math.cos(tilt);
    return { x: round(((x * cos + z * sin) * 200) / R), y: round((-top * 200) / R), visible: depth >= 0 };
  };
  const line = (points: Vector3[]) => {
    let pen = 'M',
      d = '';
    for (const p of points) {
      const v = project(p);
      if (!v.visible) {
        pen = 'M';
        continue;
      }
      d += pen + v.x + ' ' + v.y;
      pen = 'L';
    }
    return d;
  };
  return {
    mesh: [...meridians, ...parallels].map(line).join(''),
    coasts: coasts.map(line).join(''),
    dots: land
      .map(project)
      .filter((v) => v.visible)
      .map((v) => 'M' + v.x + ' ' + v.y + 'h.1')
      .join(''),
    arcs: arcs.map(line).join(''),
    nodes: nodes.map(project),
  };
}
