import * as T from 'three';
import { arm, obstacles } from './rover';
import { workshop, roverModel, poly, steel } from './rover-model';
import type { Driver } from './arena';
const { PI, cos, sin } = Math;
export function buildScene(canvas: HTMLCanvasElement): Driver {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0x10181f);
  const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 55);
  const kit = workshop();
  const { box, cyl, part, bake, group, materials } = kit;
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
  const model = roverModel(scene, kit);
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
      model.pose(car, hand);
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
