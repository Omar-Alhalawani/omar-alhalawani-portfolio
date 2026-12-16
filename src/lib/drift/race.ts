import { distance, drive, step, vehicle, type Pedals } from './drive.ts';
import { offset, type Course } from './tracks.ts';
import { armState, moveArm, props, type ArmInput, type Feedback, type Item } from './arm.ts';

export function run(track: Course, free: boolean, fx: Feedback = () => {}) {
  const car = vehicle(track.at(0)),
    hand = armState(),
    items = props(track, free);
  const state = {
    track,
    free,
    car,
    hand,
    items,
    elapsed: 0,
    started: false,
    result: '' as '' | 'won' | 'timeout' | 'damage',
    gate: 0,
    drift: 0,
    bonus: 0,
    combo: 1,
    bestCombo: 1,
    streak: 0,
    longest: 0,
    links: 0,
    bestLinks: 0,
    grace: 0,
    dir: 0,
    strikes: 0,
    boxes: 0,
    contacts: 0,
    cooldown: 0,
    rough: false,
    slide: false,
    lap: 0,
    notice: '',
    noticeTime: 0,
    next: track.gates[0],
    nearest: 0,
    missed: false,
    wrong: false,
    progress: 0,
    credited: 0,
    mark: 0,
  };
  const { level, gates, index } = track;
  const notify = (msg: string, seconds = 1.25) => {
    state.notice = msg;
    state.noticeTime = seconds;
  };
  function resetCombo() {
    state.links = 0;
    state.streak = 0;
    state.combo = 1;
    state.grace = 0;
    state.dir = 0;
    state.slide = false;
  }
  function bump(speed: number) {
    resetCombo();
    if (state.cooldown > 0 || speed < 2.7) return;
    state.cooldown = 0.75;
    state.contacts++;
    notify('Impact  /  chain reset');
    fx('hit', car);
  }
  function recover() {
    // Progress follows the last ordered gate. Recovery never advances the course.
    const pose = state.gate ? gates[state.gate - 1] : state.lap ? track.finish : track.at(0);
    Object.assign(car, vehicle(pose));
    state.wrong = false;
    state.missed = false;
    state.nearest = track.nearest(car, car.angle);
    resetCombo();
    state.cooldown = 0.56;
    state.progress = 0;
    if (!free && state.started) state.elapsed += 2;
    notify(free ? 'Back on track' : 'Recovered   +2 s');
  }
  function collide() {
    const p = track.at(track.nearest(car)),
      d = distance(car, p);
    state.rough = d > level.width;
    if (d > level.width + 0.83) {
      const x = (car.x - p.x) / d,
        z = (car.z - p.z) / d;
      const outward = Math.max(0, car.vx * x + car.vz * z);
      car.x = p.x + x * (level.width + 0.8);
      car.z = p.z + z * (level.width + 0.8);
      car.vx = (car.vx - 1.36 * x * outward) * 0.86;
      car.vz = (car.vz - 1.36 * z * outward) * 0.86;
      car.yaw *= 0.55;
      bump(outward);
    }
  }
  function object(o: Item) {
    if (o.gone) {
      if (o.kind === 'cone' && o.tumble < 1.55) {
        o.x += o.vx * step;
        o.z += o.vz * step;
        o.tumble += step * 6.7;
        o.y = 0.12 + 0.31 * Math.cos(o.tumble);
      }
      return;
    }
    if (o.kind === 'cube') return;
    if (o.kind === 'slider') {
      const q = offset(o.home, Math.sin(state.elapsed * 1.26 + o.home.x) * 4.55);
      o.x = q.x;
      o.z = q.z;
    }
    if (Math.abs(o.x - car.x) > 6 || Math.abs(o.z - car.z) > 6) return;
    const dist = distance(o, car),
      touch = distance(o, hand);
    const side = (o.z - car.z) * Math.cos(car.angle) - (o.x - car.x) * Math.sin(car.angle);
    const along = (o.x - car.x) * Math.cos(car.angle) + (o.z - car.z) * Math.sin(car.angle);
    if (o.kind === 'post' || o.kind === 'slider') {
      const radius = o.kind === 'post' ? 2.04 : 2.46;
      if (dist >= radius) return;
      const x = dist ? (o.x - car.x) / dist : 1,
        z = dist ? (o.z - car.z) / dist : 0;
      const impact = Math.max(0, car.vx * x + car.vz * z);
      car.x -= x * (radius - dist + 0.01);
      car.z -= z * (radius - dist + 0.01);
      car.vx -= x * impact * 1.29;
      car.vz -= z * impact * 1.29;
      car.yaw *= 0.5;
      bump(impact);
      return;
    }
    if (o.kind === 'bar') {
      const gap = Math.abs((hand.x - o.x) * Math.cos(o.angle) + (hand.z - o.z) * Math.sin(o.angle));
      if (gap < 0.37 && hand.y > 1.49 && !state.cooldown && car.speed > 3) {
        bump(car.speed);
        notify('Lower the claw under amber beams');
        car.vx *= 0.77;
        car.vz *= 0.77;
      }
      return;
    }
    const claw =
      touch < (o.kind === 'disc' ? 1.12 : 0.87) && Math.abs(hand.y - o.y) < (o.kind === 'cone' ? 0.69 : 0.84);
    const chassis = Math.abs(side) < (o.kind === 'box' ? 1.57 : 1.3) && Math.abs(along) < 1.82;
    if (o.kind === 'disc') {
      if (!claw) return;
      o.gone = true;
      state.strikes++;
      state.bonus += state.slide ? 650 : 320;
      notify(state.slide ? 'Sliding strike  +650' : 'Arm strike  +320');
      fx('break', o, o.y);
      return;
    }
    if (!claw && (!chassis || car.speed < 1.25)) return;
    o.gone = true;
    if (o.kind === 'box') {
      state.boxes++;
      state.bonus += claw ? 140 : 65;
      if (!claw) {
        car.vx *= 0.975;
        car.vz *= 0.975;
      }
      fx('break', o, o.y);
      notify(claw ? 'Claw sweep  +140' : 'Cargo smash  +65', 0.72);
    } else {
      o.vx = car.vx * 0.61 - Math.sin(car.angle) * Math.sign(side) * 3;
      o.vz = car.vz * 0.61 + Math.cos(car.angle) * Math.sign(side) * 3;
      state.bonus += claw ? 55 : 15;
      fx('break', o, 0.32);
    }
  }
  function score() {
    const dir = track.at(state.nearest).angle;
    const advance = Math.cos(dir) * car.vx + Math.sin(dir) * car.vz;
    const slip = Math.abs(car.slip);
    state.wrong = advance < -2;
    state.grace = Math.max(0, state.grace - step);
    if (state.rough || slip > 1.1 || !state.grace || state.wrong) resetCombo();
    const eligible =
      !state.rough &&
      state.cooldown <= 0 &&
      car.forward > 6 &&
      advance > 4 &&
      slip > 0.143 &&
      slip < 1.01 &&
      Math.abs(car.yaw) < 2.4;
    // Only award meaningful forward progress. Sustained donuts cannot farm a gate.
    state.progress += Math.max(0, advance) * step;
    state.slide = eligible && state.credited < (track.length / gates.length) * 1.2;
    // Recovery restores a position, never the scoring allowance of a gate.
    if (state.slide) state.credited += advance * step;
    if (!state.slide) {
      state.streak = 0;
      return;
    }
    if (!state.streak || state.dir !== Math.sign(car.slip)) {
      if (state.grace < 3.75 || state.dir !== Math.sign(car.slip)) {
        state.links++;
        state.bestLinks = Math.max(state.links, state.bestLinks);
      }
      state.dir = Math.sign(car.slip);
      state.streak = 0;
    }
    if (state.streak === 0) fx('slide', car);
    state.grace = 4;
    state.streak += step;
    state.combo = Math.min(5, state.combo + step * (0.32 + slip * 0.81));
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.longest = Math.max(state.longest, state.streak);
    state.drift += step * (28 + Math.min(slip, 0.73) * 245) * Math.min(1.5, car.speed / 13) * state.combo;
  }
  function tick(pad: Pedals, input: ArmInput) {
    if (state.result) return;
    if (pad.gas || pad.stop) state.started = true;
    if (state.started) state.elapsed += step;
    state.cooldown = Math.max(0, state.cooldown - step);
    state.noticeTime = Math.max(0, state.noticeTime - step);
    const gate = state.next;
    const cross = () => Math.cos(gate.angle) * (car.x - gate.x) + Math.sin(gate.angle) * (car.z - gate.z);
    const side = cross();
    drive(car, pad, state.rough);
    collide();
    state.nearest = track.nearest(car, car.angle);
    moveArm(hand, car, items, input, (kind, p, y) => {
      if (kind === 'stow') {
        state.bonus += 500;
        notify('Cube in tray  +500');
      }
      if (kind === 'grab') notify('Cube secured');
      fx(kind, p, y);
    });
    items.forEach(object);
    score();
    if (side <= 0 && cross() > 0 && distance(car, gate) < level.width + 1.05) {
      state.missed = false;
      state.gate++;
      state.bonus += 100;
      state.credited = 0;
      state.progress = 0;
      if (state.gate === gates.length) {
        state.gate = 0;
        state.lap++;
        notify('Lap ' + state.lap + ' complete');
      }
      state.next = gates[state.gate];
      fx('pass', gate);
    }
    if (
      !free &&
      !state.lap &&
      state.progress > (track.length / gates.length + (state.next === track.finish ? 11 : 0)) * 1.38
    )
      state.missed = true;
    if (free) {
      // Replenish used props between laps, away from the current vehicle.
      if (state.lap > state.mark) {
        for (const o of items)
          if (o.gone || o.stowed) {
            Object.assign(o, o.home, {
              gone: false,
              stowed: false,
              tumble: 0,
              y: o.kind === 'cone' ? 0.43 : o.kind === 'cube' ? 0.35 : o.y,
            });
          }
        state.mark = state.lap;
      }
      return;
    }
    if (level.time && state.elapsed >= level.time) state.result = 'timeout';
    else if (index === 4 && state.contacts > 6) state.result = 'damage';
    else if (state.lap && requirements(state).every((g) => g.met)) state.result = 'won';
    if (state.result) fx(state.result === 'won' ? 'finish' : 'fail', car);
  }
  return { state, tick, recover };
}
export type Race = ReturnType<typeof run>['state'];
export function total(s: Race) {
  return Math.floor(s.drift + s.bonus);
}
export function requirements(s: Race) {
  const goals: { text: string; met: boolean }[] = [];
  const goal = (label: string, value: number, need: number) =>
    goals.push({ text: label + '  ' + Math.min(value, need) + ' / ' + need, met: value >= need });
  const i = s.track.index;
  if (i === 0) goals.push({ text: 'Slide for 0.45 s', met: s.longest >= 0.45 });
  if (i === 1) goal('Boxes', s.boxes, 3);
  if (i === 1 || i === 2) goal('Link slides', s.bestLinks, 2);
  if (i === 3 || i === 5) goal('Arm targets', s.strikes, i === 3 ? 3 : 2);
  if (i === 4 || i === 5) goal('Stow cubes', s.hand.stored, i === 4 ? 2 : 1);
  if (i >= 2) goal('Drift points', Math.floor(s.drift), [0, 0, 650, 250, 200, 800][i]);
  if (i === 4) goals.push({ text: 'Impacts  ' + s.contacts + ' / 6 max', met: s.contacts <= 6 });
  return goals;
}
export function medal(s: Race) {
  if (s.result !== 'won' || s.free) return 0;
  const pace = s.elapsed / s.track.level.par;
  return pace <= 1 && s.contacts <= 1 && s.bestCombo >= 1.55 ? 3 : pace <= 1.45 && s.contacts <= 4 ? 2 : 1;
}
