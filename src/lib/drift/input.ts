import { clamp, neutral, step } from './drive.ts';
import { armInput } from './arm.ts';
import type { Preferences } from './progress.ts';

const keys: Record<string, string> = {
  KeyW: 'gas',
  ArrowUp: 'gas',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'lock',
  KeyQ: 'aim',
  KeyZ: 'grab',
  KeyX: 'release',
  KeyE: 'stow',
  KeyJ: 'west',
  KeyL: 'east',
  KeyI: 'up',
  KeyK: 'down',
  KeyC: 'view',
  KeyF: 'full',
  KeyR: 'recover',
  Escape: 'pause',
  KeyP: 'pause',
};
export function inputs(
  root: HTMLElement,
  signal: AbortSignal,
  settings: Preferences,
  playing: () => boolean,
  dispatch: (cmd: string) => void
) {
  const held = new Set<string>(),
    touches = new Map<number, HTMLElement>();
  const arm = armInput(),
    pedals = neutral();
  let controller = false,
    buttons: boolean[] = [];
  function pulse(cmd: string) {
    if (cmd === 'grab' || cmd === 'release' || cmd === 'stow') arm[cmd] = true;
    if (cmd === 'lock') tap = true;
    if (['full', 'view', 'recover', 'pause'].includes(cmd)) dispatch(cmd);
  }
  function clear() {
    held.clear();
    touches.forEach((b) => b.removeAttribute('data-down'));
    touches.clear();
    buttons = [];
    tap = false;
    Object.assign(pedals, neutral());
    arm.assist = arm.grab = arm.release = arm.stow = false;
  }
  let tap = false;
  root.addEventListener(
    'keydown',
    (e) => {
      if (!playing() || !keys[e.code] || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
      e.preventDefault();
      held.add(e.code);
      if (!e.repeat) pulse(keys[e.code]);
    },
    { signal }
  );
  root.addEventListener('keyup', (e) => held.delete(e.code), { signal });
  const aim = (e: PointerEvent) => {
    const box = root.getBoundingClientRect();
    const x = (2 * (e.clientX - box.left)) / box.width - 1,
      y = (e.clientY - box.top) / box.height;
    arm.yaw = clamp((2.68 * x * settings.arm) / 100, -2.98, 2.98);
    arm.height = clamp(1.21 + ((0.5 - y) * 2.85 * settings.arm) / 100, 0.31, 2.4);
  };
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!playing() || !(e.target instanceof HTMLElement)) return;
      const b = e.target.closest<HTMLElement>('[data-hold]');
      if (b) {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        b.setAttribute('data-down', '');
        touches.set(e.pointerId, b);
        pulse(b.dataset.hold!);
      } else if (e.target.matches('[data-road]')) {
        e.preventDefault();
        e.target.focus({ preventScroll: true });
        e.target.setPointerCapture(e.pointerId);
        aim(e);
        if (e.pointerType !== 'touch') {
          if (e.button === 0) pulse('grab');
          if (e.button === 2) pulse('release');
        }
      }
    },
    { signal }
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      if (playing() && e.target instanceof Element && e.target.matches('[data-road]')) aim(e);
    },
    { signal }
  );
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(
      type,
      (e) => {
        const id = (e as PointerEvent).pointerId;
        touches.get(id)?.removeAttribute('data-down');
        touches.delete(id);
      },
      { signal }
    );
  }
  root.addEventListener(
    'contextmenu',
    (e) => {
      if (playing() && e.target instanceof Element && e.target.matches('[data-road],[data-hold]'))
        e.preventDefault();
    },
    { signal }
  );
  const down = (cmd: string) => {
    for (const code of held) if (keys[code] === cmd) return 1;
    for (const b of touches.values()) if (b.dataset.hold === cmd) return 1;
    return 0;
  };
  let pad: Gamepad | undefined;
  function poll() {
    try {
      pad = Array.from(navigator.getGamepads?.() || []).find((p) => p?.mapping === 'standard') || undefined;
    } catch {
      pad = undefined;
    }
    controller = !!pad;
    const face = pad?.buttons || [];
    for (const [i, cmd] of [
      [0, 'lock'],
      [1, 'release'],
      [2, 'grab'],
      [3, 'stow'],
      [5, 'view'],
      [8, 'recover'],
      [9, 'pause'],
    ] as const) {
      const pressed = !!face[i]?.pressed;
      if (pressed && !buttons[i]) pulse(cmd);
      buttons[i] = pressed;
    }
  }
  const axis = (i: number) => {
    const v = pad?.axes[i] || 0;
    return Math.sign(v) * clamp((Math.abs(v) - 0.145) / 0.855);
  };
  function sample() {
    pedals.turn = clamp(((down('right') - down('left') + axis(0)) * settings.steering) / 100, -1.55, 1.55);
    pedals.gas = Math.max(down('gas'), pad?.buttons[7]?.value || 0);
    pedals.stop = Math.max(down('brake'), pad?.buttons[6]?.value || 0);
    pedals.lock = tap || !!down('lock') || !!pad?.buttons[0]?.pressed;
    arm.assist = !!down('aim') || !!pad?.buttons[4]?.pressed;
    const increment = (step * settings.arm) / 100;
    arm.yaw = clamp(arm.yaw + (down('east') - down('west') + axis(2)) * increment * 3.9, -3.1, 3.1);
    arm.height = clamp(arm.height + (down('up') - down('down') - axis(3)) * increment * 2.7, 0.31, 2.4);
  }
  function consume() {
    arm.grab = arm.release = arm.stow = tap = false;
  }
  return { arm, pedals, poll, sample, consume, clear, usingPad: () => controller };
}
