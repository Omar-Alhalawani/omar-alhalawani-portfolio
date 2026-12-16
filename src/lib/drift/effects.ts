import * as T from 'three';
import { workshop } from '../rover-model';
import { panel, radial } from './paint.ts';
import { offset, rng } from './tracks.ts';
import type { Race } from './race.ts';
import type { Feedback, Kind } from './arm.ts';
import { distance, type Pose } from './drive.ts';

const { PI } = Math;
export function effects(scene: T.Scene, s: Race) {
  const { car, hand, track } = s,
    rand = rng(241);
  const { group, box, cyl, bake, materials } = workshop();
  const root = group(scene);
  const steel = 0x253743,
    orange = 0xfc6321,
    ice = 0xeefbff;
  const bright = new T.MeshBasicMaterial({ color: 0x6cffee });
  const red = new T.MeshBasicMaterial({ color: 0xff544b });
  const yellow = new T.MeshBasicMaterial({ color: 0xffbd43 });
  const ring = new T.RingGeometry(0.82, 1, 28).rotateX(-PI / 2);
  function light(p: T.Object3D, geom: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const mesh = new T.Mesh(geom, m);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  }
  function outline(p: T.Object3D, r: number, y: number, m: T.Material) {
    const o = light(p, ring, m, 0, y, 0);
    o.scale.setScalar(r);
    return o;
  }
  const templates = new Map<Kind, T.Group>();
  function shape(kind: Kind) {
    if (templates.has(kind)) return templates.get(kind)!;
    const g = new T.Group();
    if (kind === 'cone') {
      box(g, 0, -0.369, 0, 0.62, 0.095, 0.62, steel);
      const cone = new T.Mesh(
        new T.CylinderGeometry(0.066, 0.29, 0.75, 9),
        new T.MeshLambertMaterial({ color: orange })
      );
      g.add(cone);
      light(
        g,
        new T.CylinderGeometry(0.13, 0.17, 0.12, 9),
        new T.MeshBasicMaterial({ color: ice }),
        0,
        0.112,
        0
      );
    } else if (kind === 'box') {
      box(g, 0, 0, 0, 1.15, 1.16, 1.15, 0xc08a50, 0.027);
      box(g, 0, 0.003, 0, 1.162, 1.174, 0.17, 0xe1bb89);
      for (const d of [-1, 1]) {
        box(g, d * 0.583, 0.14, 0.29, 0.02, 0.31, 0.32, 0xecdecb);
        for (let i = 0; i < 4; i++) box(g, d * 0.6, 0.13, 0.19 + 0.052 * i, 0.015, 0.14, 0.024, steel);
        box(g, 0, 0, d * 0.575, 0.78, 0.05, 0.02, 0x77523e, 0.003).rotation.z = 0.71;
        box(g, 0, 0, d * 0.575, 0.78, 0.05, 0.02, 0x77523e, 0.003).rotation.z = -0.71;
      }
    } else if (kind === 'post' || kind === 'slider') {
      const w = kind === 'post' ? 0.89 : 1.35,
        h = kind === 'post' ? 2.55 : 1.52;
      cyl(g, 0, 0, 0, w, h, steel, 14);
      for (const e of [-1, 1]) {
        cyl(g, 0, h * 0.315 * e, 0, w + 0.02, 0.24, orange, 14);
        light(g, new T.CylinderGeometry(w + 0.027, w + 0.027, 0.067, 14), red, 0, h * 0.19 * e, 0);
      }
      cyl(g, 0, h / 2, 0, w * 0.83, 0.11, 0x4b6371);
      if (kind === 'slider') light(g, new T.BoxGeometry(0.55, 0.17, 0.55), red, 0, h / 2 + 0.09, 0);
    } else if (kind === 'bar') {
      for (const d of [-1, 1]) {
        box(g, 0, -0.52, d * 4.9, 0.21, 2.46, 0.21, steel);
        light(g, new T.BoxGeometry(0.23, 0.55, 0.23), yellow, 0, -0.2, d * 4.9);
      }
      for (let i = -8; i <= 8; i++)
        light(
          g,
          new T.BoxGeometry(0.13, 0.12, 0.58),
          i % 2 ? yellow : new T.MeshBasicMaterial({ color: steel }),
          0,
          0.15,
          i * 0.58
        );
    } else if (kind === 'disc') {
      cyl(g, 0, -0.64, 0, 0.061, 1.15, steel, 8);
      cyl(g, 0, -1.14, 0, 0.46, 0.09, steel, 12);
      for (let j = 0; j < 4; j++)
        light(
          g,
          new T.CylinderGeometry(0.676 - j * 0.159, 0.676 - j * 0.159, 0.14, 24),
          j % 2 ? red : new T.MeshBasicMaterial({ color: ice }),
          -0.048 * j,
          0,
          0
        ).rotation.z = PI / 2;
      outline(g, 0.88, -1.131, red);
    } else {
      box(g, 0, 0, 0, 0.68, 0.68, 0.68, 0x008abc, 0.065);
      for (const k of [-1, 1]) light(g, new T.BoxGeometry(0.693, 0.065, 0.693), bright, 0, k * 0.21, 0);
      light(g, new T.BoxGeometry(0.22, 0.73, 0.22), bright, 0, 0, 0);
    }
    bake(g);
    templates.set(kind, g);
    return g;
  }
  // A single set of GPU buffers per prop shape, with a compacted prefix
  // of nearby instances. Moving an object never allocates geometry.
  const batches = Array.from(new Set(s.items.map((o) => o.kind)), (kind) => {
    const members = s.items.map((item, id) => ({ item, id })).filter(({ item }) => item.kind === kind);
    const template = shape(kind);
    if (kind === 'cube') outline(template, 0.93, -0.3, bright);
    const parts = template.children.map((node) => {
      const part = node as T.Mesh;
      part.updateMatrix();
      const mesh = new T.InstancedMesh(part.geometry, part.material, members.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      root.add(mesh);
      return { mesh, local: part.matrix };
    });
    return { parts, members };
  });
  const world = new T.Matrix4();
  for (const m of materials.values()) m.dispose();
  // Render a single gate and a moving set of route arrows. The physical
  // crossing test is separate and always uses the same track normal.
  const gate = group(root);
  const beam = new T.MeshBasicMaterial({ color: 0x47ffd3, transparent: true, opacity: 0.87 });
  const floor = new T.MeshBasicMaterial({ color: 0x59ffdc, transparent: true, opacity: 0.38 });
  const span = track.level.width;
  for (const d of [-1, 1]) {
    light(gate, new T.BoxGeometry(0.19, 4.65, 0.22), beam, 0, 2.35, d * (span - 0.55));
    light(gate, new T.BoxGeometry(0.28, 0.22, 1.38), beam, 0, 4.61, d * (span - 1.11));
    const base = outline(gate, 1.03, 0.055, beam);
    base.position.z = d * (span - 0.55);
  }
  light(gate, new T.BoxGeometry(0.31, 0.018, span * 2 - 1), floor, 0, 0.041, 0);
  const label = light(
    gate,
    new T.PlaneGeometry(6.2, 1.17),
    new T.MeshBasicMaterial({ map: panel('CHECKPOINT', 0x54ffd1) }),
    0,
    5,
    0
  );
  label.rotation.y = -PI / 2;
  const arrows = Array.from({ length: 7 }, () => {
    const g = group(root);
    for (const d of [-1, 1]) {
      const bar = light(g, new T.BoxGeometry(0.98, 0.016, 0.19), floor, 0, 0.044, d * 0.363);
      bar.rotation.y = d * 0.886;
    }
    return g;
  });
  const aim = outline(root, 0.54, 0.049, yellow);
  const heldLight = new T.PointLight(0x23ffed, 0, 4, 2);
  root.add(heldLight);
  // Persistent rubber ribbons, overwritten in a fixed circular buffer.
  const count = 440,
    vertices = new Float32Array(count * 18);
  const surface = new T.BufferGeometry(),
    position = new T.BufferAttribute(vertices, 3);
  position.setUsage(T.DynamicDrawUsage);
  surface.setAttribute('position', position);
  const tracks = new T.Mesh(
    surface,
    new T.MeshBasicMaterial({
      color: 0x050910,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    })
  );
  tracks.frustumCulled = false;
  root.add(tracks);
  let cursor = 0,
    prev: Pose | undefined,
    lastLap = s.lap;
  function mark(p: Pose, q: Pose) {
    for (const d of [-0.75, 0.75]) {
      const a = offset(p, d - 0.155, -0.91),
        b = offset(p, d + 0.155, -0.91),
        c = offset(q, d - 0.155, -0.91),
        e = offset(q, d + 0.155, -0.91);
      let i = (cursor++ % count) * 18;
      for (const v of [a, b, c, c, e, b]) {
        vertices[i++] = v.x;
        vertices[i++] = 0.021;
        vertices[i++] = v.z;
      }
    }
    position.needsUpdate = true;
  }
  const dust = new T.SpriteMaterial({
    map: radial(true),
    transparent: true,
    depthWrite: false,
    color: 0xd4e1ee,
  });
  const puffs = Array.from({ length: 25 }, () => {
    const sprite = new T.Sprite(dust.clone());
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, age: 1, side: 0 };
  });
  dust.dispose();
  const chips = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 64);
  chips.frustumCulled = false;
  root.add(chips);
  const parts = Array.from({ length: 64 }, () => ({ p: new T.Vector3(), v: new T.Vector3(), life: 0 }));
  let particle = 0,
    puff = 0,
    smokeT = 0,
    quiet = false;
  const temp = new T.Object3D(),
    col = new T.Color();
  const emit: Feedback = (event, p, y) => {
    if (quiet || !['stow', 'break', 'hit', 'pass', 'finish'].includes(event)) return;
    const num = event === 'finish' ? 48 : event === 'break' ? 12 : 6;
    for (let k = 0; k < num; k++) {
      const j = particle++ % parts.length,
        b = parts[j];
      b.p.set(p.x, y || 0.4, p.z);
      b.life = 0.46 + rand() * 0.4;
      b.v.set(rand() * 8 - 4, rand() * 5 + 1, rand() * 8 - 4);
      if (event === 'break') {
        b.v.x += car.vx * 0.34;
        b.v.z += car.vz * 0.34;
      }
      chips.setColorAt(
        j,
        col.setHex(event === 'break' ? (k % 2 ? 0xf9b755 : 0xcd8854) : event === 'hit' ? orange : 0x64ffe4)
      );
    }
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
  };
  function update(dt: number, reduced: boolean) {
    quiet = reduced;
    for (const { members, parts } of batches) {
      let count = 0;
      for (const { item: p, id } of members) {
        if ((p.gone && p.kind !== 'cone') || distance(p, car) > 86) continue;
        temp.position.set(p.x, p.y, p.z);
        temp.rotation.set(p.tumble * (p.vz < 0 ? -1 : 1), -p.angle, 0);
        temp.scale.setScalar(p.stowed ? 0.51 : hand.held === id ? 0.62 : 1);
        temp.updateMatrix();
        for (const { mesh, local } of parts) {
          world.multiplyMatrices(temp.matrix, local);
          if (mesh.geometry === ring && p.kind === 'cube') {
            if (p.stowed || id === hand.held) world.makeScale(0, 0, 0);
            else world.elements[13] = 0.052;
          }
          mesh.setMatrixAt(count, world);
        }
        count++;
      }
      for (const { mesh } of parts) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (lastLap !== s.lap) {
      lastLap = s.lap;
      vertices.fill(0);
      position.needsUpdate = true;
    }
    gate.visible = !s.free;
    label.visible = distance(car, s.next) > 12;
    gate.position.set(s.next.x, 0, s.next.z);
    gate.rotation.y = -s.next.angle;
    const start = s.nearest;
    arrows.forEach((a, i) => {
      const p = track.at(start + 5 + i * 4);
      a.visible = !s.free && i < 6;
      a.position.set(p.x, 0, p.z);
      a.rotation.y = -p.angle;
    });
    aim.visible = track.index >= 3 || s.free || hand.ready;
    aim.position.set(hand.x, 0.052, hand.z);
    aim.material = hand.ready ? bright : yellow;
    heldLight.intensity = hand.held < 0 ? 0 : 2.6;
    heldLight.position.set(hand.x, hand.y + 0.49, hand.z);
    const sliding = (s.slide || (car.brake && Math.abs(car.slip) > 0.055)) && car.speed > 5;
    if (!sliding) prev = undefined;
    else {
      if (prev && distance(prev, car) < 4) mark(prev, car);
      prev = { x: car.x, z: car.z, angle: car.angle };
    }
    smokeT -= dt;
    if (!reduced && (sliding || (s.rough && car.speed > 5)) && smokeT <= 0) {
      smokeT = 0.075 - Math.min(0.046, Math.abs(car.slip) * 0.1);
      for (const d of [-1, 1]) {
        const cloud = puffs[puff++ % puffs.length],
          p = offset(car, 0.78 * d, -1.06);
        cloud.sprite.position.set(p.x, 0.25, p.z);
        cloud.sprite.material.color.setHex(s.rough ? 0xddb991 : 0xc2d3e6);
        cloud.age = 0.04;
        cloud.side = d;
      }
    }
    for (const a of puffs) {
      const sprite = a.sprite;
      a.age += dt * 1.48;
      sprite.visible = a.age < 1 && !reduced;
      if (!sprite.visible) continue;
      sprite.position.y += dt * 1.35;
      sprite.position.x += dt * 0.42 * a.side;
      sprite.scale.setScalar(0.7 + 2.4 * a.age);
      sprite.material.opacity = 0.36 * (1 - a.age);
    }
    let active = false;
    for (let i = 0; i < parts.length; i++) {
      const v = parts[i];
      if (v.life > 0) {
        active = true;
        v.life -= dt;
        v.p.addScaledVector(v.v, dt);
        v.v.y -= dt * 17;
        if (v.p.y < 0.06) {
          v.p.y = 0.06;
          v.v.y *= -0.44;
        }
        temp.position.copy(v.p);
        temp.rotation.set(v.life * 6, i, v.life * 12);
        temp.scale.set(0.22, 0.1, 0.15).multiplyScalar(Math.min(1, v.life * 4));
      } else temp.scale.setScalar(0);
      temp.updateMatrix();
      chips.setMatrixAt(i, temp.matrix);
    }
    chips.visible = active && !reduced;
    chips.instanceMatrix.needsUpdate = active;
  }
  return { update, emit };
}
