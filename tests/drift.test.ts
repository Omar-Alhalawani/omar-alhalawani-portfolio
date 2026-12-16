import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, total, requirements, medal } from '../src/lib/drift/race.ts';
import { course, levels, offset } from '../src/lib/drift/tracks.ts';
import { wrap, clamp, distance, neutral, drive, vehicle, clock, step } from '../src/lib/drift/drive.ts';
import { armInput } from '../src/lib/drift/arm.ts';
import { read, unlocked, saveRun } from '../src/lib/drift/progress.ts';

// Drive the real race using only normal pedal, steering and claw commands.
// The path is a guide. No teleportation, score writes or skipped gates.
function lap(i: number) {
  const t = course(i),
    run1 = run(t, false);
  const s = run1.state,
    c = s.car;
  let lock = 0,
    cool = 0,
    idx = 0;
  const arm = armInput();
  arm.assist = true;
  for (let j = 0; j < 120 * 145 && !s.result; j++) {
    if (j % 6 === 0) {
      let best = 999,
        bidx = idx;
      for (let k = idx - 4; k <= idx + 5; k++) {
        const r = distance(c, t.at(k));
        if (r < best) {
          best = r;
          bidx = k;
        }
      }
      idx = bidx;
    }
    const p = t.at(idx + clamp(c.speed * 0.44, 5, 12));
    const angle = wrap(Math.atan2(p.z - c.z, p.x - c.x) - c.angle);
    const bend = wrap(t.at(idx + 12).angle - t.at(idx).angle);
    const target = Math.abs(bend) > 0.8 ? 12 : Math.abs(bend) > 0.48 ? 15 : 20;
    let turn = clamp(angle * 2.55 - 0.15 * c.yaw, -1, 1);
    if (cool <= 0 && Math.abs(bend) > 0.43 && c.speed > 15 && s.gate > 0) {
      lock = 36;
      cool = 270;
    }
    if (lock > 0) turn = Math.sign(bend) || turn;
    const gas = c.speed < target || lock > 0 ? 1 : 0;
    const stop = c.speed > target + 3 && !gas ? 0.62 : 0;
    arm.grab = s.hand.ready && s.hand.held < 0;
    arm.stow = s.hand.held >= 0;
    run1.tick({ turn, gas, stop, lock: lock > 0 }, arm);
    cool--;
    lock--;
  }
  return s;
}
test('all six challenges finish with standard inputs and unlock in order', () => {
  let profile = read(null);
  for (let i = 0; i < levels.length; i++) {
    assert.equal(unlocked(profile), i);
    const s = lap(i);
    assert.equal(s.result, 'won', levels[i].name);
    assert.ok(s.lap && requirements(s).every((g) => g.met));
    assert.ok(medal(s) > 0 && total(s) > 0);
    saveRun(profile, s);
    profile = read(JSON.stringify(profile));
    assert.equal(profile.records[i].score, total(s));
    assert.equal(profile.records[i].time, s.elapsed);
    assert.equal(profile.records[i].medal, medal(s));
  }
});
test('fixed steps match at 15, 30, 60, 90 and 144 Hz, including linked drift reversals', () => {
  function sample(hz: number) {
    const c = vehicle({ x: 0, z: 0, angle: 0 });
    let n = 0,
      min = 0,
      max = 0;
    const advance = clock(() => {
      const t = n++ * step;
      drive(
        c,
        {
          gas: 1,
          turn: t < 2 ? 0 : t < 3.1 ? 1 : -1,
          lock: (t >= 2 && t < 2.38) || (t > 3.8 && t < 4.04),
          stop: 0,
        },
        false
      );
      min = Math.min(c.slip, min);
      max = Math.max(c.slip, max);
    });
    for (let i = 0; i < hz * 6; i++) advance(1 / hz);
    assert.equal(n, 720);
    assert.ok(min < -0.4 && max > 0.4);
    return c;
  }
  const reference = sample(60);
  for (const hz of [15, 30, 90, 144]) assert.deepEqual(sample(hz), reference);
});
test('parked steering, braking through zero, handbrake, countersteering and reverse', () => {
  const c = vehicle({ x: 0, z: 0, angle: 0 });
  const tick = (n: number, pad: Partial<ReturnType<typeof neutral>>) => {
    for (let i = 0; i < n; i++) drive(c, { ...neutral(), ...pad }, false);
  };
  tick(180, { turn: 1, lock: true });
  assert.equal(c.angle, 0);
  assert.equal(c.speed, 0);
  tick(250, { gas: 1 });
  assert.ok(c.speed > 16);
  const other = { ...c };
  tick(46, { gas: 1, turn: 1, lock: true });
  tick(40, { gas: 1, turn: 1 });
  for (let i = 0; i < 86; i++) drive(other, { gas: 1, turn: 1, lock: false, stop: 0 }, false);
  assert.ok(Math.abs(c.slip) > 0.33 && Math.abs(other.slip) < 0.09);
  tick(82, { gas: 1, turn: -0.75 });
  assert.ok(Math.abs(c.slip) < 0.14);
  tick(85, { stop: 1 });
  assert.ok(c.brake && c.speed < 8);
  tick(220, { stop: 1 });
  assert.ok(c.forward < -4);
});
test('wall contact and recovery cut a combo and cannot skip gates or farm points', () => {
  const t = course(1),
    race = run(t, false),
    s = race.state;
  const input = armInput(),
    pad = neutral();
  Object.assign(s.car, offset(t.at(0), t.level.width + 1), { vz: 12 });
  s.combo = 3;
  s.grace = 3;
  s.started = true;
  race.tick(pad, input);
  assert.equal(s.contacts, 1);
  assert.equal(s.combo, 1);
  const gate = s.gate,
    pts = total(s),
    at = s.elapsed;
  race.recover();
  assert.equal(s.gate, gate);
  assert.equal(s.elapsed, at + 2);
  assert.equal(s.car.speed, 0);
  for (let n = 0; n < 1200; n++) race.tick({ ...pad, turn: 1, lock: true }, input);
  assert.equal(total(s), pts);
  s.elapsed = 90;
  race.tick(pad, input);
  assert.equal(s.result, 'timeout');
});
test('open releases without scoring, stow awards once and practice does not unlock levels', () => {
  const race = run(course(4), true),
    s = race.state,
    arm = armInput();
  const cube = s.items.find((o) => o.kind === 'cube')!;
  const tick = (n = 1) => {
    for (let j = 0; j < n; j++) {
      race.tick(neutral(), arm);
      arm.grab = arm.release = arm.stow = false;
    }
  };
  Object.assign(cube, offset(s.car, 0, 2.85));
  arm.grab = true;
  tick(76);
  assert.ok(s.hand.held >= 0);
  arm.release = true;
  tick(80);
  assert.equal(s.hand.held, -1);
  assert.equal(s.hand.stored, 0);
  assert.equal(total(s), 0);
  arm.grab = true;
  tick(70);
  arm.stow = true;
  tick(165);
  assert.equal(s.hand.stored, 1);
  assert.equal(total(s), 500);
  arm.stow = true;
  tick(150);
  assert.equal(total(s), 500);
  const p = read(null);
  saveRun(p, s);
  assert.equal(p.records[4].practice, 500);
  assert.equal(unlocked(p), 0);
});
test('prop collision and loss limits, including a practice course with no timeout', () => {
  const race = run(course(4), false),
    s = race.state;
  const box = s.items.find((o) => o.kind === 'box')!;
  Object.assign(box, s.car);
  s.car.vx = 6;
  race.tick(neutral(), armInput());
  assert.ok(box.gone && s.boxes === 1);
  s.contacts = 7;
  race.tick(neutral(), armInput());
  assert.equal(s.result, 'damage');
  const free = run(course(5), true);
  free.state.elapsed = 400;
  free.tick(neutral(), armInput());
  assert.equal(free.state.result, '');
});
test('blocked or malformed storage never enables scripts or applies unbounded settings', () => {
  assert.deepEqual(read('bad data'), read(null));
  const p = read(
    JSON.stringify({
      records: [{ score: '<script>', medal: 'Gold' }],
      options: { volume: 300, quality: 'missing', camera: -5 },
    })
  );
  assert.equal(unlocked(p), 0);
  assert.equal(p.records[0].score, 0);
  assert.equal(p.options.quality, 'Auto');
  assert.equal(p.options.volume, 100);
  assert.equal(p.options.camera, 55);
});

test('recovery never replenishes the slide budget of an unpassed gate', () => {
  const race = run(course(0), false);
  const { state: s } = race;
  s.credited = 12;
  race.recover();
  assert.equal(s.credited, 12);
  assert.equal(s.gate, 0);
  const { finish } = s.track;
  assert.deepEqual(s.track.gates.at(-1), finish);
});
