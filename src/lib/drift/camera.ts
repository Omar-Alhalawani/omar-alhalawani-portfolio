import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, wrap, type Car } from './drive.ts';
export function rig(covered = false) {
  const camera = new PerspectiveCamera(54, 1, 0.085, 390);
  let heading = 0,
    lift = 0,
    dist = 0,
    ahead = 0,
    height = 0;
  const look = new Vector3();
  function follow(c: Car, view: number, dt: number, sensitivity: number, reduced: boolean, snap = false) {
    const k = dt * (snap ? 1000 : 1),
      speed = clamp(c.speed / 25);
    const target = c.angle + clamp(c.slip, -0.62, 0.62) * clamp(c.forward / 6) * 0.6;
    heading = snap ? target : heading + wrap(target - heading) * (1 - Math.exp(-k * 8 * sensitivity));
    const up = view === 2,
      low = view === 1,
      zoom = 1 + Math.max(0, 1.25 - camera.aspect) * 0.55;
    const ease = (x: number, y: number) => damp(x, y, snap ? 400 : 5, k);
    lift = ease(lift, up && covered ? 16.55 : (up ? 24 : low ? 2.38 : 4.25 + speed * 0.8) * zoom);
    dist = ease(dist, (up ? 5 : low ? 7.3 : 7.86 + speed * 1.5) * zoom);
    ahead = ease(ahead, up ? 3.5 : low ? 3.25 : 4.5 + speed * 1.15);
    height = ease(height, up ? 0.3 : low ? 1.37 : 0.92);
    camera.fov = ease(camera.fov, up ? 54 : low ? 48 : 54 + (reduced ? 0 : speed * 5));
    camera.updateProjectionMatrix();
    const x = Math.cos(heading),
      z = Math.sin(heading);
    camera.position.set(c.x - dist * x, lift, c.z - dist * z);
    look.set(c.x + ahead * x, height, c.z + ahead * z);
    camera.lookAt(look);
  }
  return { camera, follow };
}
