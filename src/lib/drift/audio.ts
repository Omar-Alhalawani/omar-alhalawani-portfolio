import type { Effect } from './arm.ts';
import { clamp } from './drive.ts';
import type { Race } from './race.ts';

// One gesture-created graph. Continuous voices ramp rather than restarting
// with each frame. Tones, motor, tyre noise and servo are all synthesised.
export function engine(volume: number) {
  const ctx = new AudioContext();
  const bus = ctx.createGain();
  bus.gain.value = volume / 100;
  bus.connect(ctx.destination);
  const channel = () => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(bus);
    return g;
  };
  function voice(wave: OscillatorType) {
    const osc = ctx.createOscillator(),
      g = channel();
    osc.type = wave;
    osc.connect(g);
    osc.start();
    return (pitch: number, gain: number) => {
      osc.frequency.setTargetAtTime(pitch, ctx.currentTime, 0.05);
      g.gain.setTargetAtTime(gain, ctx.currentTime, 0.038);
    };
  }
  const motor = voice('triangle'),
    gears = voice('sine'),
    servo = voice('triangle');
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const a = noise.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    slip = channel();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  filter.Q.value = 1.35;
  src.buffer = noise;
  src.loop = true;
  src.connect(filter);
  filter.connect(slip);
  src.start();
  function tone(hz: number, to: number, duration: number, delay = 0, level = 0.18) {
    const o = ctx.createOscillator(),
      g = channel(),
      t = ctx.currentTime + delay;
    o.type = 'triangle';
    o.connect(g);
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(to, t + duration);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.start(t);
    o.stop(t + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
  function event(e: Effect) {
    switch (e) {
      case 'finish':
        [392, 494, 587, 784].forEach((n, i) => tone(n, n, 0.4, i * 0.105));
        break;
      case 'fail':
        tone(240, 70, 0.52);
        break;
      case 'pass':
        tone(650, 980, 0.14, 0, 0.09);
        break;
      case 'hit':
        tone(144, 32, 0.28, 0, 0.53);
        break;
      case 'break':
        tone(387, 87, 0.11);
        break;
      case 'open':
        tone(430, 274, 0.09);
        break;
      case 'grab':
        tone(384, 740, 0.18);
        break;
      case 'stow':
        tone(560, 670, 0.14);
        tone(880, 980, 0.2, 0.09);
        break;
    }
  }
  function update(s: Race, gas: number) {
    const { car, hand } = s;
    const power = clamp(car.speed / 27),
      speed = 61 + power * 155 + gas * 22;
    motor(speed, 0.019 + power * 0.099 + gas * 0.051);
    gears(speed * 3.04, 0.016 * gas + 0.038 * power);
    servo(420 + hand.motion * 690, clamp(hand.motion * 11) * 0.061);
    const intensity = clamp((Math.abs(car.slip) - 0.07) * 2.7 + (car.pull ? 0.38 : 0)) * power;
    slip.gain.setTargetAtTime(intensity * 0.4, ctx.currentTime, 0.058);
    filter.frequency.setTargetAtTime(800 + power * 1230, ctx.currentTime, 0.045);
  }
  return {
    event,
    update,
    set: (v: number) => bus.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.04),
    pause: () => {
      void ctx.suspend().catch(() => {});
    },
    resume: () => {
      void ctx.resume().catch(() => {});
    },
    dispose: () => {
      void ctx.close().catch(() => {});
    },
  };
}
