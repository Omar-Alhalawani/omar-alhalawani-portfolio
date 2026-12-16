import * as T from 'three';
import { roverModel } from '../rover-model';
import { rig } from './camera.ts';
import { radial } from './paint.ts';
import { scenery, type Quality } from './scenery.ts';
import type { Course } from './tracks.ts';
import type { Car } from './drive.ts';
export function graphics(canvas: HTMLCanvasElement, track: Course, quality: Quality) {
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: quality !== 'Low',
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    { camera, follow } = rig(track.index === 1 || track.index === 3);
  const low = quality === 'Low',
    night = track.index === 5,
    indoor = track.index === 1 || track.index === 3;
  if (low) camera.far = 128;
  const sky = scenery(scene, track, quality);
  const model = roverModel(scene);
  const {
    chassis,
    kit: { box, cyl, bake, group },
  } = model;
  const details = group(chassis);
  const black = 0x10161f,
    silver = 0x8296aa;
  box(details, -1.5, 0.44, 0, 0.19, 0.23, 1.45, black, 0.04);
  box(details, -1.47, 0.74, 0, 0.11, 0.26, 1.29, 0x39444c, 0.02);
  const tail = new T.MeshBasicMaterial({ color: 0xff3524 });
  for (const side of [-1, 1]) {
    box(details, -1.54, 0.74, side * 0.432, 0.09, 0.18, 0.394, black, 0.023);
    for (const dx of [-0.09, 0, 0.09]) {
      const lens = new T.Mesh(new T.BoxGeometry(0.022, 0.084, 0.069), tail);
      lens.position.set(-1.598, 0.75, side * 0.43 + dx);
      chassis.add(lens);
    }
    for (let i = 0; i < 7; i++) {
      cyl(details, -1.16, 0.74 + i * 0.037, side * 0.49, 0.081, 0.018, i % 2 ? silver : 0xd6742a, 12);
    }
    box(details, 0, 0.288, side * 0.48, 2.55, 0.052, 0.115, track.level.accent);
    box(details, -0.9, 1.48, side * 0.678, 1.35, 0.045, 0.056, black);
    for (const k of [-1, 1]) box(details, -0.86 + k * 0.66, 1.26, side * 0.666, 0.048, 0.4, 0.068, silver);
    box(details, -1.54, 0.51, side * 0.55, 0.12, 0.1, 0.1, silver);
    for (let i = 0; i < 4; i++)
      box(details, -1.59, 0.43, side * (0.07 + i * 0.114), 0.12, 0.216, 0.046, 0x2b333d);
  }
  box(details, -1.545, 0.75, 0, 0.055, 0.135, 0.35, 0xeceef2);
  for (let i = 0; i < 5; i++) box(details, -1.58, 0.75, (i - 2) * 0.055, 0.03, 0.088, 0.03, black);
  bake(details);
  const mat = radial(true);
  function spot(x: number, z: number, w: number, d: number, color: number, opacity: number, glow = false) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: mat,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: glow ? T.AdditiveBlending : T.NormalBlending,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 3;
    m.position.set(x, 0.033, z);
    scene.add(m);
    return m;
  }
  const shade = spot(0, 0, 4.4, 2.84, 0x040508, 0.96);
  const neon = spot(0, 0, 3.52, 3.6, track.level.accent, night ? 0.4 : 0.11, true);
  const brake = spot(0, 0, 2.1, 2.72, 0xff2421, 0.12, true);
  const beam = spot(0, 0, 10, 6.9, 0xffebba, night ? 0.35 : indoor ? 0.17 : 0.04, true);
  const key = new T.DirectionalLight(
    night ? 0x999eff : indoor ? 0xecf4ff : 0xffdeab,
    night ? 1.3 : indoor ? 1.65 : 2.35
  );
  key.castShadow = !low;
  gl.shadowMap.enabled = !low;
  gl.shadowMap.type = T.PCFShadowMap;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 37 });
  key.shadow.mapSize.setScalar(quality === 'High' ? 1024 : 512);
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.011;
  const rim = new T.DirectionalLight(night ? 0xff4075 : 0xb8deff, night ? 2.8 : 1.25);
  rim.position.set(-6, 3, -4);
  scene.add(
    key,
    key.target,
    rim,
    new T.HemisphereLight(night ? 0xc1d8ff : 0xe9f3ff, night ? 0x914987 : 0x9a775f, night ? 1.2 : 1.65)
  );
  let width = 0,
    height = 0,
    scale = low ? 0.73 : quality === 'High' ? 1.55 : quality === 'Medium' ? 1.04 : 1.15;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (width !== w || height !== h) {
      width = w;
      height = h;
      gl.setPixelRatio(
        Math.min(
          devicePixelRatio * 1.1,
          scale,
          Math.sqrt((low ? 222000 * (scale / 0.73) ** 2 : quality === 'High' ? 2700000 : 1350000) / (w * h))
        )
      );
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  function draw(
    c: Car,
    hand: { yaw: number; reach: number; y: number; claw: number },
    held: number,
    view: number,
    dt: number,
    sens = 1,
    reduced = false,
    snap = false
  ) {
    resize();
    follow(c, view, dt, sens, reduced, snap);
    sky.position.copy(camera.position);
    key.position.set(c.x + 7, 12, c.z + 6);
    key.target.position.set(c.x, 0, c.z);
    model.pose(
      { x: c.x, z: c.z, angle: c.angle, held, travel: c.travel, steering: c.steer, knobs: hand },
      hand
    );
    chassis.rotation.set(-c.roll * 0.75, -c.angle, -c.load * 0.036, 'YZX');
    for (const { carrier } of model.wheels)
      carrier.position.y = 0.435 - c.roll * 0.75 * carrier.position.z + c.load * 0.036 * carrier.position.x;
    for (const [p, offset] of [
      [shade, 0],
      [neon, 0],
      [beam, 5.35],
      [brake, -1.65],
    ] as const) {
      p.position.set(c.x + Math.cos(c.angle) * offset, 0.033, c.z + Math.sin(c.angle) * offset);
      p.rotation.set(-Math.PI / 2, -c.angle, 0, 'YXZ');
    }
    tail.color.setHex(c.brake ? 0xff7854 : 0xeb2312);
    brake.material.opacity = c.brake ? 0.63 : night ? 0.25 : 0.065;
    gl.render(scene, camera);
  }
  function reduce() {
    if (low && scale > 0.43) {
      scale = Math.max(0.42, scale - 0.11);
      width = 0;
    }
    if (quality === 'Auto' && scale > 0.6) {
      scale = Math.max(0.56, scale - 0.22);
      width = 0;
      if (scale < 0.79) gl.shadowMap.enabled = false;
    }
  }
  function dispose() {
    const mats = new Set<T.Material>(model.kit.materials.values());
    scene.traverse((node) => {
      if (node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Sprite) {
        if (node instanceof T.InstancedMesh) node.dispose();
        node.geometry.dispose();
        mats.add(node.material);
      }
    });
    for (const m of mats) {
      if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
      m.dispose();
    }
    key.shadow.dispose();
    gl.dispose();
    gl.forceContextLoss();
  }
  return { draw, dispose, reduce, gl, scene, camera, chassis };
}
