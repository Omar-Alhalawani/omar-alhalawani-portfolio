import * as T from 'three';
import { offset, rng, type Course } from './tracks.ts';
import { distance, wrap, type Pose } from './drive.ts';
import { asphalt, radial, horizon, panel, windows } from './paint.ts';

const { sin, cos, PI } = Math;
export type Quality = 'Auto' | 'Low' | 'Medium' | 'High';
type Piece = { matrix: T.Matrix4; color: number };
export function scenery(scene: T.Scene, track: Course, quality: Quality) {
  const { level, at, n, index } = track;
  const night = index === 5,
    inside = index === 1 || index === 3,
    low = quality === 'Low';
  const { accent, width } = level;
  const dark = 0x182333,
    steel = 0x62788a,
    cloud = 0xecf1ee,
    carbon = 0x303e4c;
  const rand = rng(index + 666);
  const world = new T.Group();
  scene.add(world);
  const solid: Piece[] = [],
    lamps: Piece[] = [],
    glares: Piece[] = [],
    shadows: Piece[] = [],
    glow: Piece[] = [];
  const temp = new T.Object3D();
  function add(list: Piece[], p: Pose, y: number, l: number, h: number, w: number, color: number, tilt = 0) {
    temp.position.set(p.x, y, p.z);
    temp.scale.set(l, h, w);
    temp.rotation.set(0, -p.angle, tilt, 'YXZ');
    temp.updateMatrix();
    list.push({ matrix: temp.matrix.clone(), color });
  }
  // Partition rigid structures by location. Small instanced draw calls are
  // surprisingly costly on software GL. Bake each cell once, preserving UVs,
  // face normals and linear colours, then let Three cull entire cells.
  function batch(parts: Piece[], geo: T.BufferGeometry, mat: T.Material, order = 0) {
    const cells = new Map<number, Piece[]>();
    for (const part of parts) {
      const e = part.matrix.elements,
        id = Math.floor(e[12] / 48) * 128 + Math.floor(e[14] / 48);
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(part);
    }
    mat.vertexColors = true;
    const pos = geo.getAttribute('position'),
      norm = geo.getAttribute('normal'),
      uv = geo.getAttribute('uv');
    const v = new T.Vector3(),
      nm = new T.Matrix3(),
      color = new T.Color(),
      src = geo.index;
    const count = src?.count || pos.count;
    for (const pieces of cells.values()) {
      const len = pieces.length * pos.count;
      const xyz = new Float32Array(len * 3),
        normals = new Float32Array(len * 3),
        rgb = new Float32Array(len * 3),
        coords = new Float32Array(len * 2);
      const idx = new (len < 65535 ? Uint16Array : Uint32Array)(pieces.length * count);
      pieces.forEach(({ matrix, color: hex }, i) => {
        nm.getNormalMatrix(matrix);
        color.setHex(hex);
        const start = i * pos.count;
        for (let j = 0; j < pos.count; j++) {
          const off = 3 * (start + j);
          v.fromBufferAttribute(pos, j).applyMatrix4(matrix).toArray(xyz, off);
          v.fromBufferAttribute(norm, j).applyNormalMatrix(nm).toArray(normals, off);
          color.toArray(rgb, off);
          if (low && parts === solid) {
            const bounce = 0.69 + 0.48 * Math.max(0, v.y) + 0.24 * v.x + 0.18 * v.z;
            rgb[off] *= bounce * (night ? 0.69 : 1);
            rgb[off + 1] *= bounce * (night ? 0.59 : 0.98);
            rgb[off + 2] *= bounce;
          }
          coords[(start + j) * 2] = uv.getX(j);
          coords[(start + j) * 2 + 1] = uv.getY(j);
        }
        for (let j = 0; j < count; j++) idx[i * count + j] = start + (src ? src.getX(j) : j);
      });
      const cell = new T.BufferGeometry();
      for (const [name, buf, size] of [
        ['position', xyz, 3],
        ['normal', normals, 3],
        ['color', rgb, 3],
        ['uv', coords, 2],
      ] as const)
        cell.setAttribute(name, new T.BufferAttribute(buf, size));
      cell.setIndex(new T.BufferAttribute(idx, 1));
      const mesh = new T.Mesh(cell, mat);
      mesh.receiveShadow = !low && parts === solid;
      mesh.renderOrder = order;
      world.add(mesh);
    }
    geo.dispose();
  }
  function box(p: Pose, y: number, l: number, h: number, w: number, color: number, tilt = 0) {
    add(solid, p, y, l, h, w, color, tilt);
  }
  function strip(p: Pose, y: number, l: number, h: number, w: number, color: number) {
    add(lamps, p, y, l, h, w, color);
  }
  const flat = (arr: Piece[], p: Pose, y: number, l: number, w: number, color: number) =>
    add(arr, p, y, l, 1, w, color);
  function sign(p: Pose, y: number, l: number, text: string, col: number, light = false) {
    const name = text + col + light;
    if (!signs.has(name)) signs.set(name, new T.MeshBasicMaterial({ map: panel(text, col, light) }));
    const mesh = new T.Mesh(new T.PlaneGeometry(l, l * 0.1875), signs.get(name)!);
    mesh.rotation.y = -p.angle - PI / 2;
    mesh.position.set(p.x, y, p.z);
    world.add(mesh);
  }
  const signs = new Map<string, T.MeshBasicMaterial>();
  const white = night ? 0x9af3ff : inside ? 0xe5ffff : 0xffedc9;
  scene.fog = new T.FogExp2(level.haze, inside ? 0.009 : night ? 0.0068 : 0.006);
  const sky = horizon(track);
  if (low) {
    sky.scale.setScalar(0.33);
    sky.renderOrder = -1;
  }
  scene.add(sky);
  const floorTex = asphalt(track, false);
  floorTex.repeat.set(19, 19);
  const base = inside ? 0x8296ac : night ? 0x585482 : 0xcfcbd0;
  if (low) floorTex.anisotropy = 1;
  const plane = new T.Mesh(
    new T.PlaneGeometry(485, 485),
    low
      ? new T.MeshBasicMaterial({ map: floorTex, color: base })
      : new T.MeshStandardMaterial({ map: floorTex, roughness: 0.91, color: base })
  );
  plane.rotation.x = -PI / 2;
  plane.position.y = -0.025;
  plane.receiveShadow = true;
  world.add(plane);
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    for (const side of [-1, 1]) {
      const p = offset(at(i), side * width);
      pos.push(p.x, index === 0 && i > n * 0.5 && Math.hypot(p.x, p.z) < 22 ? -0.016 : 0, p.z);
      uv.push((1 + side) / 2, (i / n) * Math.round(track.length / 23));
    }
    const k = 2 * i;
    if (i < n) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const roadMap = asphalt(track, true);
  if (low) roadMap.anisotropy = 1;
  const roadMat = low
    ? new T.MeshBasicMaterial({ map: roadMap, color: night ? 0xcfc1ff : 0xffffff, side: T.DoubleSide })
    : new T.MeshStandardMaterial({
        map: roadMap,
        roughness: night ? 0.31 : inside ? 0.45 : 0.77,
        metalness: night ? 0.34 : 0.06,
        side: T.DoubleSide,
      });
  const raceway = new T.Mesh(geom, roadMat);
  raceway.receiveShadow = true;
  world.add(raceway);
  // Bold outer kerbs with gaps across intersections. Rails are set back by a
  // full car radius to leave a strip of uncompensated off-course traction.
  const rail = width + 2;
  for (let i = 0; i < n; i++) {
    if (low && i % 2 === 1) continue;
    const p = at(i),
      q = at(i + (low && i + 1 < n ? 2 : 1));
    for (const d of [-1, 1]) {
      const a = offset(p, d * rail),
        b = offset(q, d * rail);
      if (!track.clear(a, 1.3)) continue;
      const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, angle: Math.atan2(b.z - a.z, b.x - a.x) };
      const len = distance(a, b) + 0.05;
      box(middle, 0.34, len, 0.75, 0.47, i % 12 < 3 ? level.edge : inside ? carbon : night ? dark : 0x949da3);
      box(middle, 0.785, len, 0.11, 0.55, dark);
      strip(offset(middle, -d * 0.245), 0.6, len, 0.067, 0.026, i % 12 < 3 ? cloud : accent);
      if (!low && i % 4 === 0) box(offset(a, d * 0.39), 0.46, 0.19, 1, 0.27, carbon);
      if (i % 5 === 0) flat(shadows, offset(a, -d * 0.24), 0.012, 10, 3, 0x000000);
      const bend = wrap(at(i + 5).angle - at(i - 4).angle);
      if (i % 5 === 0 && bend * d < -0.29) {
        const r = { ...a, angle: a.angle - d * 0.95 };
        box(r, 1.47, 0.12, 1.22, 1.52, dark);
        for (const k of [-0.34, 0.34]) {
          const side = { ...offset(r, k, -0.085), angle: r.angle + PI / 2 };
          for (const u of [-1, 1])
            add(lamps, offset(side, 0, -d * 0.04), 1.47 + u * 0.19, 0.52, 0.14, 0.06, accent, d * u * 0.76);
        }
      }
      if (i % (low ? 16 : 19) === 0 && track.clear(offset(a, d * 2), 2)) {
        const post = offset(a, d * 1.35);
        box(post, 3.6, 0.145, 7.2, 0.145, carbon);
        box(post, 0.6, 0.47, 1.2, 0.47, dark);
        box(offset(post, -d * 1.66), 7.14, 0.13, 0.16, 3.53, steel);
        strip(offset(post, -d * 2.84), 7, 0.42, 0.13, 1.47, white);
        if (night || inside) {
          add(glares, offset(post, -d * 2.84), 6.9, 4, 4, 1, white);
          flat(glow, offset(a, -d * 6), 0.026, 10, 15, i % 2 ? accent : 0x8adfff);
          flat(glow, offset(a, -d * 5), 0.027, 17, 1.95, i % 2 ? accent : 0x67afff);
        }
      }
      if (!low && i % 29 === 0) {
        const flag = offset(a, d * 1.2);
        box(flag, 1.97, 0.06, 4, 0.08, steel);
        box(offset(flag, 0, 0.46), 2.82, 0.9, 2.35, 0.05, level.edge);
        for (const u of [-0.21, 0, 0.21])
          strip(offset(flag, -d * 0.036, 0.46), 3.42 + u, 0.85, 0.094, 0.018, cloud);
      }
    }
  }
  // Start gantry, checker paint and countdown lights.
  const line = track.finish;
  for (let row = 0; row < 2; row++)
    for (let col = -15; col < 15; col++) {
      const tile = width / 16;
      box(
        offset(line, (col + 0.5) * tile, row * tile),
        0.008,
        tile,
        0.01,
        tile,
        (col + row) % 2 ? dark : cloud
      );
    }
  for (const d of [-1, 1]) {
    const a = offset(line, d * (width + 0.72));
    box(a, 3.68, 1.26, 7.4, 0.85, carbon);
    strip(offset(a, 0, -0.64), 3.7, 0.06, 6.7, 0.39, accent);
  }
  box(line, 7.33, 0.49, 1.83, width * 2 + 2.4, dark);
  strip(line, 6.38, 0.57, 0.078, width * 2 + 2.4, accent);
  sign(offset(line, 0, -0.26), 7.3, 9.4, level.name.toUpperCase(), accent);
  sign({ ...offset(line, 0, 0.26), angle: line.angle + PI }, 7.3, 9.4, 'OA   /   CIRCUIT', accent);
  for (let i = -3; i <= 3; i++) strip(offset(line, i * 0.41), 6.18, 0.32, 0.16, 0.27, 0x64ffcb);

  const point = (x: number, z: number, angle = 0) => ({ x, z, angle });
  // Hangars with recessed ribbon windows, sunshades and a painted parapet.
  function loft(p: Pose, l: number, h: number) {
    box(p, h * 0.46, l, h * 0.96, 12, inside ? 0x415262 : 0x94a5b0);
    box(p, h, l + 1, 0.48, 12.9, dark);
    box(p, h + 0.32, l + 1.5, 0.26, 13.2, cloud);
    for (const side of [-1, 1]) {
      const edge = offset(p, 6.1 * side);
      box(edge, h * 0.66, l, 0.39 * h, 0.25, night ? 0x272c4c : 0x294357);
      strip(edge, h * 0.89, l, 0.16, 0.28, accent);
      for (let j = -l / 2; j <= l / 2; j += 3.1) {
        box(offset(edge, side * 0.24, j), h * 0.44, 0.15, h * 0.93, 0.17, steel);
        box(offset(edge, side * 0.12, j + 1.4), h * 0.25, 2.4, 0.44 * h, 0.19, carbon);
      }
    }
    box(offset(p, 0, -l * 0.28), h + 0.81, l * 0.22, 1.4, 4.8, carbon);
  }
  if (inside) {
    // A steel space frame and long skylights define both indoor courses.
    for (let i = -9; i <= 9; i++) {
      const pos = i * 12;
      box(point(pos, 0), 22, 1.05, 0.5, 176, dark);
      box(point(pos, 0), 19.5, 0.44, 0.43, 176, steel);
      for (let k = -85; k < 85; k += 5) {
        box(point(pos, k, PI / 2), 20.8, 5.7, 0.29, 0.32, steel, (k % 2 ? 1 : -1) * 0.47);
      }
      for (const side of [-1, 1]) {
        const p = point(pos, side * 83);
        box(p, 10.8, 12.2, 22, 2, carbon);
        box(p, 14, 12.2, 4, 2.5, level.edge);
        strip(p, 16, 12.2, 0.19, 2.9, accent);
        const gate = offset(p, -side);
        box(gate, 5, 8.3, 10, 0.38, steel);
        for (let j = 0; j < 9; j++) box(offset(gate, -side * 0.21), 1 + j, 8.3, 0.06, 0.23, dark);
      }
      for (let j = -3; j <= 3; j++) {
        const q = point(pos + 5.8, j * 23);
        strip(q, 19.85, 7, 0.24, 1.05, white);
        if (track.clear(q, 6)) {
          box(q, 10, 1.45, 20, 1.45, steel);
          box(q, 1.6, 2.25, 3.2, 2.25, level.edge);
          for (const h of [0.8, 2.1, 3.35, 10]) box(q, h, 2.34, 0.28, 2.34, carbon);
          strip(q, 3.55, 2.26, 0.24, 2.26, accent);
          flat(shadows, q, 0.021, 13, 13, 0x000000);
        }
      }
    }
    for (const d of [-1, 1]) box(point(d * 111, 0), 10, 2, 24, 176, carbon);
    box(point(0, 0), 23, 225, 0.7, 180, 0x233145);
  } else if (night) {
    const buildings: Piece[] = [];
    for (let i = 0; i < 174; i++) {
      const t = rand() * PI * 2,
        r = 112 + rand() * 106;
      const p = point(r * cos(t), r * sin(t), (Math.round(t * 2) * PI) / 6);
      if (!track.clear(p, 17)) continue;
      const h = 16 + rand() ** 2 * 84,
        w = 9 + rand() * 16;
      add(buildings, p, h / 2, w, h, w, 0xffffff);
      box(p, h, w + 0.6, 1, w + 0.8, dark);
      strip(p, h - 1, w + 0.35, 0.65, w + 0.33, i % 3 ? 0x507cff : accent);
      if (i % 3 === 0) {
        box(p, h + 5, 0.18, 10, 0.18, dark);
        strip(p, h + 10, 0.38, 0.49, 0.38, 0xff3d64);
      }
    }
    batch(buildings, new T.BoxGeometry(), new T.MeshBasicMaterial({ map: windows(129) }));
  } else {
    for (const d of [-1, 1]) {
      if (index !== 2) {
        loft(point(0, d * (index === 0 ? 55 : 84)), 65, 11);
        loft(point(d * 112, 0, PI / 2), 62, 16);
        for (const i of [-1, 1]) loft(point(74 * i, d * (index === 0 ? 63 : 89)), 39, 8);
      }
    }
    if (index === 0 || index === 4) {
      for (const d of [-1, 1])
        for (const i of [-1, 1]) {
          const p = point(d * 51, i * (index === 0 ? 45 : 74), (d * PI) / 12);
          box(p, 6, 2, 12, 2, carbon);
          box(p, 13, 9, 2.8, 5, 0x283d4b);
          strip(p, 12, 9.2, 0.19, 5.25, accent);
          box(p, 14.65, 10, 0.5, 6, cloud);
          box(p, 18, 0.13, 7, 0.14, steel);
          strip(p, 21.5, 0.32, 0.33, 0.32, 0xff372b);
        }
    }
  }
  if (index === 2 || index === 0) {
    const pines: Piece[] = [],
      rocks: Piece[] = [];
    for (let j = 0; j < (index === 2 ? 490 : 140); j++) {
      const p = point(rand() * 274 - 137, rand() * 215 - 108, rand() * 6);
      if (!track.clear(p, 9)) continue;
      const h = 3 + rand() * 10;
      if (index === 2 && j % 5 === 0 && track.clear(p, 14)) {
        add(rocks, p, h * 0.24, h * 1.4, h * 2, h, j % 3 ? 0x955946 : 0xae765b);
        continue;
      }
      flat(shadows, p, 0.01, h * 0.89, h * 0.9, 0x030812);
      box(p, h / 4, 0.34, h / 2, 0.35, 0x46372b);
      for (let k = 0; k < 3; k++)
        add(
          pines,
          p,
          h * (0.36 + k * 0.21),
          h * (0.49 - 0.07 * k),
          h * 0.59,
          h * (0.49 - 0.07 * k),
          [0x183437, 0x284844, 0x375752][k]
        );
    }
    batch(pines, new T.ConeGeometry(0.5, 1, 7), new T.MeshLambertMaterial());
    if (rocks.length)
      batch(rocks, new T.DodecahedronGeometry(0.64), new T.MeshStandardMaterial({ flatShading: true }));
  }
  // Container stacks, lift frames and rail-mounted cranes.
  if ([1, 3, 4, 5].includes(index)) {
    for (let j = 0; j < (low ? 58 : 96); j++) {
      const p = point((rand() - 0.5) * 198, (rand() - 0.5) * 156, (Math.round(rand()) * PI) / 2);
      if (!track.clear(p, 9)) continue;
      for (let k = 0; k < 1 + (j % 3); k++) {
        const color = [0x974733, 0x265c79, 0xc87b2d, 0x436568, 0x394459][(k + j) % 5];
        box(p, k * 3.2 + 1.6, 10, 3.1, 3.1, color);
        for (const side of [-1, 1]) {
          const a = offset(p, side * 1.58);
          for (const h of [0.12, 3]) box(a, k * 3.2 + h, 10, 0.17, 0.12, carbon);
          for (let x = -4.9; x < 5; x += low ? 2.4 : 0.78)
            box(offset(a, 0, x), k * 3.2 + 1.62, 0.12, 2.84, 0.19, color);
        }
      }
    }
    if (index === 4 || night)
      for (let i = -2; i <= 2; i++) {
        const p = point(i * 44, -85, -0.2);
        const c = night ? carbon : 0xda6732;
        for (const d of [-1, 1]) {
          box(offset(p, 0, d * 8), 12, 1.2, 26, 2, c, -d * 0.31);
          box(offset(p, 0, d * 5), 28, 0.9, 9, 1, c);
        }
        box(p, 25, 40, 1.83, 2.38, c);
        box(p, 32.55, 12, 1.5, 2, c);
        box(offset(p, 0, 12), 29, 15, 0.26, 0.34, dark, -0.45);
        box(offset(p, 0, 17), 19, 0.17, 12, 0.17, dark);
        strip(offset(p, 0, 19), 25.7, 1, 0.52, 2, white);
      }
  }
  for (let i = 9; i < n; i += 36) {
    const d = i % 5 > 2 ? 1 : -1,
      a = offset(at(i), d * (width + 5));
    if (!track.clear(a, 3.2)) continue;
    a.angle -= d * 1.08;
    box(a, 2.77, 0.28, 2.31, 11.78, dark);
    for (const j of [-3.5, 3.5]) box(offset(a, j), 1, 0.37, 2, 0.38, steel);
    sign(
      offset(a, 0, -0.157),
      2.77,
      11.7,
      ['OA  /  MOTORS', 'SERVO   04', 'T A N D E M', 'OVERSTEER', 'TORQUE  LAB'][i % 5],
      accent,
      i % 2 === 1
    );
  }
  const standard = low ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial();
  batch(solid, new T.BoxGeometry(), standard);
  batch(lamps, new T.BoxGeometry(), new T.MeshBasicMaterial());
  const disc = () => new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
  if (!low)
    batch(
      shadows,
      disc(),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.66, map: radial(true) }),
      1
    );
  if (glow.length && !low) {
    batch(
      glow,
      disc(),
      new T.MeshBasicMaterial({
        map: radial(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        opacity: 0.68,
      }),
      2
    );
    // Crossed light cards, visible from both approaches.
    batch(
      glares,
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: radial(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        opacity: 0.68,
        side: T.DoubleSide,
      }),
      2
    );
  }
  return sky;
}
