import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arm, obstacles, pivot } from './rover';
import type { Driver } from './arena';

const rubber = 0x0c1116,
  poly = 0x242b30,
  steel = 0x98a4ac,
  brass = 0xb99a68,
  wood = 0xeaca90,
  servo = 0x244d9a,
  bronze = 0x896540;
const { PI, cos, sin } = Math;
export function buildScene(canvas: HTMLCanvasElement): Driver {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0x10181f);
  const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 55);
  const materials = new Map<number, T.MeshStandardMaterial>();
  function mat(color: number) {
    if (!materials.has(color)) {
      const metal = [steel, brass, bronze].includes(color);
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, metalness: metal ? 0.43 : 0.06, roughness: metal ? 0.35 : 0.71 })
      );
    }
    return materials.get(color)!;
  }
  function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function part(parent: T.Object3D, geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const mesh = new T.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    r = 0
  ) {
    return part(
      p,
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      mat(color),
      x,
      y,
      z
    );
  }
  function cyl(p: T.Object3D, x: number, y: number, z: number, r: number, h: number, color: number, n = 24) {
    return part(p, new T.CylinderGeometry(r, r, h, n), mat(color), x, y, z);
  }
  function wire(p: T.Object3D, points: number[][], color: number, r = 0.012) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
    return part(p, new T.TubeGeometry(path, 16, r, 5, false), mat(color), 0, 0, 0);
  }
  // Batch stationary subassemblies. Keep joints as separate transforms.
  const combined = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.51, metalness: 0.19 });
  function bake(g: T.Group) {
    const geo: T.BufferGeometry[] = [];
    for (const node of [...g.children]) {
      if (!(node instanceof T.Mesh) || !materials.has(node.material.color?.getHex())) continue;
      node.updateMatrix();
      const src = node.geometry as T.BufferGeometry;
      const geom = src.index ? src.toNonIndexed() : src;
      geom.applyMatrix4(node.matrix);
      const colors = new Float32Array(geom.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) node.material.color.toArray(colors, i);
      geom.setAttribute('color', new T.BufferAttribute(colors, 3));
      geo.push(geom);
      g.remove(node);
      if (src !== geom) src.dispose();
    }
    if (!geo.length) return;
    const final = mergeGeometries(geo);
    part(g, final, combined, 0, 0, 0);
    geo.forEach((item) => item.dispose());
  }
  const key = new T.DirectionalLight(0xffe3bf, 2.46);
  key.position.set(3, 8, 5);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.2, far: 21 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.013;
  key.shadow.bias = -0.0002;
  key.shadow.radius = 2;
  const rim = new T.DirectionalLight(0xb5dbff, 2.14);
  rim.position.set(-4, 4, -5);
  scene.add(key, rim, new T.HemisphereLight(0xe5f2ff, 0x998168, 1.64));
  const stage = group(scene);
  box(stage, 0, -0.104, 0, 12.32, 0.2, 8.32, 0x273641, 0.085);
  for (let i = -5; i <= 5; i++) box(stage, i, 0.001, 0, 0.012, 0.002, 8, 0x3a4954);
  for (let i = -3; i <= 3; i++) box(stage, 0, 0.001, i, 12, 0.002, 0.012, 0x3a4954);
  for (const d of [-1, 1]) {
    box(stage, d * 6.064, 0.072, 0, 0.12, 0.174, 8.16, steel);
    box(stage, 0, 0.072, d * 4.064, 12, 0.174, 0.12, steel);
    for (let i = -19; i <= 19; i++)
      box(stage, i * 0.3, 0.009, d * 3.833, 0.118, 0.011, 0.262, 0xaa8141).rotation.y = 0.57 * d;
    for (let i = -12; i <= 12; i++)
      box(stage, d * 5.829, 0.009, i * 0.3, 0.262, 0.011, 0.118, 0xaa8141).rotation.y = -0.57 * d;
  }
  for (const { x, z, r } of obstacles) {
    cyl(stage, x, 0.039, z, r + 0.092, 0.078, poly);
    cyl(stage, x, 0.32, z, r, 0.625, 0x546470, 40);
    cyl(stage, x, 0.51, z, r + 0.012, 0.094, 0xe5a24b, 40);
    cyl(stage, x, 0.646, z, r * 0.96, 0.045, 0x26343e, 40);
    cyl(stage, x, 0.674, z, r * 0.789, 0.019, 0x35434e, 40);
    for (let i = 0; i < 6; i++)
      cyl(
        stage,
        x + r * 0.87 * cos((i * PI) / 3),
        0.676,
        z + r * 0.87 * sin((i * PI) / 3),
        0.024,
        0.027,
        steel,
        6
      );
  }
  bake(stage);
  const chassis = group(scene);
  box(chassis, 0, 0.484, 0, 2.96, 0.327, 1.06, poly, 0.06);
  box(chassis, 0, 0.699, 0, 2.85, 0.114, 1.131, rubber, 0.02);
  box(chassis, 0.69, 0.936, 0, 1.394, 0.093, 1.104, wood, 0.022);
  box(chassis, 1.14, 0.812, 0, 0.44, 0.222, 0.47, servo, 0.054);
  box(chassis, -0.86, 1.038, 0, 1.365, 0.07, 1.38, 0xd7d9ce, 0.029);
  const glass = new T.MeshStandardMaterial({
    color: 0xcde6ec,
    roughness: 0.19,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (const d of [-1, 1]) {
    cyl(chassis, d * 0.87, 0.434, 0, 0.063, 1.56, steel).rotation.x = PI / 2;
    box(chassis, 0.68, 0.823, d * 0.398, 1.107, 0.215, 0.142, wood);
    box(chassis, -0.86, 0.879, d * 0.377, 1.177, 0.264, 0.104, poly);
    for (const x of [0.141, 1.225]) cyl(chassis, x, 0.99, d * 0.47, 0.042, 0.026, steel, 6);
    box(chassis, 1.44, 0.629, d * 0.324, 0.104, 0.109, 0.224, 0xffbd5d, 0.026);
    part(chassis, new T.BoxGeometry(0.028, 0.38, 1.357), glass, -0.86 + d * 0.66, 1.259, 0).castShadow =
      false;
    part(chassis, new T.BoxGeometry(1.35, 0.38, 0.028), glass, -0.86, 1.259, d * 0.673).castShadow = false;
    box(chassis, -0.86 + d * 0.66, 1.455, 0, 0.052, 0.049, 1.37, 0xdce8e5);
    box(chassis, -0.86, 1.455, d * 0.673, 1.37, 0.049, 0.052, 0xdce8e5);
  }
  box(chassis, 0, 0.527, 0.598, 0.83, 0.35, 0.068, 0xf2ede3);
  box(chassis, 0, 0.526, 0.652, 0.668, 0.302, 0.045, rubber);
  box(chassis, -0.13, 0.512, 0.685, 0.238, 0.198, 0.04, steel);
  for (let i = 0; i < 8; i++) box(chassis, -0.28 + i * 0.082, 0.656, 0.679, 0.021, 0.023, 0.013, brass);
  for (let i = 0; i < 4; i++) {
    wire(
      chassis,
      [
        [i * 0.067, 0.703, 0.601],
        [-0.309 + i * 0.067, 0.847, 0.568],
        [-0.478 + i * 0.03, 0.86, 0.272],
        [0.723, 0.996, 0.129 + i * 0.025],
      ],
      [0xe04e39, 0xdd9922, rubber, 0x386eac][i]
    );
  }
  bake(chassis);
  const wheels: { wheel: T.Group; carrier: T.Group; front: boolean }[] = [];
  for (const x of [-0.873, 0.873])
    for (const d of [-1, 1]) {
      const carrier = group(chassis, x, 0.435, d * 0.741),
        wheel = group(carrier);
      cyl(wheel, 0, 0, 0, 0.399, 0.381, rubber, 36).rotation.x = PI / 2;
      for (let i = 0; i < 21; i++)
        for (const side of [-1, 1]) {
          const a = (i * PI * 2) / 21;
          const tread = box(
            wheel,
            0.403 * cos(a),
            0.403 * sin(a),
            0.092 * side,
            0.065,
            0.091,
            0.217,
            0x1a1e21
          );
          tread.rotation.order = 'ZXY';
          tread.rotation.z = a;
          tread.rotation.x = 0.452 * side;
        }
      for (const [r, thick, color] of [
        [0.31, 0.412, steel],
        [0.26, 0.429, poly],
        [0.11, 0.46, steel],
        [0.067, 0.489, rubber],
      ]) {
        cyl(wheel, 0, 0, 0, r, thick, color).rotation.x = PI / 2;
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3;
        box(wheel, 0.181 * cos(a), 0.181 * sin(a), d * 0.22, 0.172, 0.042, 0.035, steel).rotation.z = a;
      }
      bake(wheel);
      wheels.push({ wheel, carrier, front: x > 0 });
    }
  const turret = group(chassis, pivot, 1.26, 0);
  cyl(turret, 0, -0.224, 0, 0.346, 0.11, bronze);
  cyl(turret, 0, -0.117, 0, 0.229, 0.15, rubber);
  for (const d of [-1, 1]) {
    box(turret, 0, 0, d * 0.158, 0.618, 0.332, 0.074, bronze, 0.035);
    box(turret, d * 0.15, 0.054, d * 0.096, 0.219, 0.269, 0.218, servo, 0.023);
  }
  bake(turret);
  const link = (length: number, width: number) => {
    const g = group(turret);
    for (const s of [-1, 1]) {
      for (const j of [-1, 1])
        box(g, length / 2, j * 0.088, s * width, length + 0.085, 0.066, 0.042, bronze, 0.012);
      for (const x of [0, length]) {
        box(g, x, 0, s * width, 0.145, 0.24, 0.068, bronze, 0.018);
        cyl(g, x, 0, s * (width + 0.043), 0.052, 0.043, steel, 8).rotation.x = PI / 2;
      }
    }
    for (let i = 0; i < 3; i++)
      wire(
        g,
        [
          [0, -0.025, i * 0.028],
          [length * 0.48, -0.145, i * 0.026],
          [length, 0.008, i * 0.03],
        ],
        [0xe9713a, rubber, 0xc92108][i],
        0.011
      );
    bake(g);
    return g;
  };
  const a = 1.46,
    b = 1.56,
    boom = link(a, 0.23),
    stick = link(b, 0.145);
  const wrist = group(turret);
  box(wrist, 0, 0.402, 0, 0.29, 0.286, 0.315, servo, 0.028);
  box(wrist, 0, 0.261, 0, 0.39, 0.087, 0.414, bronze, 0.026);
  const fingers: T.Group[] = [];
  for (const side of [-1, 1]) {
    const finger = group(wrist);
    cyl(finger, 0, 0.208, 0, 0.093, 0.147, brass, 12).rotation.x = PI / 2;
    box(finger, 0, 0.067, side * 0.05, 0.134, 0.232, 0.071, brass).rotation.x = -side * 0.36;
    box(finger, 0, -0.055, side * 0.055, 0.132, 0.159, 0.071, brass).rotation.x = side * 0.41;
    bake(finger);
    fingers.push(finger);
  }
  bake(wrist);
  const ring = part(
    scene,
    new T.RingGeometry(0.311, 0.35, 56),
    new T.MeshBasicMaterial({ color: 0xffc36a, side: T.DoubleSide }),
    0,
    0.012,
    0
  );
  ring.rotation.x = -PI / 2;
  ring.castShadow = false;
  const pieces = Array.from({ length: 3 }, () => {
    const piece = group(scene);
    box(piece, 0, 0, 0, 0.354, 0.35, 0.351, 0x13b67f, 0.032);
    for (let i = 0; i < 3; i++) box(piece, 0, 0.17, (i - 1) * 0.084, 0.281, 0.013, 0.019, 0x67dfab);
    bake(piece);
    return piece;
  });
  let width = 0,
    height = 0;
  return {
    render(car, overview) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (w !== width || h !== height) {
        renderer.setSize(w, h, false);
        width = w;
        height = h;
      }
      const ratio = w / h;
      const hand = arm(car);
      const span = overview ? Math.max(8.85, 12.95 / ratio) : Math.max(4.87, 6.88 / ratio);
      const target = overview
        ? new T.Vector3()
        : new T.Vector3(car.x + 0.24 * (hand.x - car.x), 0.81, car.z + 0.24 * (hand.z - car.z));
      Object.assign(camera, {
        left: (-span * ratio) / 2,
        right: (span * ratio) / 2,
        top: span / 2,
        bottom: -span / 2,
      });
      camera.position.copy(target).add(overview ? new T.Vector3(0, 16, 0.016) : new T.Vector3(3.65, 7, 8.58));
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      chassis.position.set(car.x, 0, car.z);
      chassis.rotation.y = -car.angle;
      for (const { carrier, wheel, front } of wheels) {
        carrier.rotation.y = front ? -car.steering : 0;
        wheel.rotation.z = -car.travel / 0.435;
      }
      turret.rotation.y = -hand.yaw;
      // Solve elbow-up planar IK for two fixed-length links at the selected yaw.
      const x = hand.reach,
        y = hand.y + 0.45 - 1.26,
        r = Math.hypot(x, y);
      const shoulder = Math.atan2(y, x) + Math.acos(Math.min(1, (a * a + r * r - b * b) / (2 * a * r)));
      boom.rotation.z = shoulder;
      stick.position.set(a * cos(shoulder), a * sin(shoulder), 0);
      stick.rotation.z = Math.atan2(y - stick.position.y, x - stick.position.x);
      wrist.position.set(x, hand.y - 1.26, 0);
      fingers.forEach((f, i) => {
        f.position.z = (2 * i - 1) * Math.max(car.held < 0 ? 0.063 : 0.177, 0.319 - car.knobs.claw * 0.00134);
      });
      pieces.forEach((p, i) => {
        const item = car.pieces[i];
        p.position.set(item.x, item.y, item.z);
        p.rotation.y = item.stowed ? -car.angle : car.held === i ? -car.angle - hand.yaw : 0.105 * i;
      });
      ring.position.set(hand.x, hand.inTray ? 1.082 : 0.017, hand.z);
      if (ring.material instanceof T.MeshBasicMaterial)
        ring.material.color.setHex(hand.graspable < 0 ? 0xffba5e : 0x4affb2);
      renderer.render(scene, camera);
    },
    dispose() {
      const used = new Set<T.Material>(materials.values());
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          used.add(o.material);
        }
      });
      for (const material of used) material.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
