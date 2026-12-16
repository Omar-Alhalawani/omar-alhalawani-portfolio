const modes = ['Classic', 'Speed', 'Reverse', 'Stealth'];
const hints = [
  'Repeat the lights in order.',
  'Three seconds per button.',
  'Play the sequence backwards.',
  'Listen for the pitches. Repeat the sounds without light cues.',
];
const tones = [196, 262, 330, 784];
const intros = [[262], [392, 784], [523, 440], [330, 0, 330]];
const storageKey = 'omar.simon.best';
export function handheld(root: HTMLElement, signal: AbortSignal) {
  const find = (s: string) => root.querySelector<HTMLElement>(s)!;
  const keys = [...root.querySelectorAll<HTMLButtonElement>('.key')];
  const lanes = [...root.querySelectorAll('.lane')];
  const lcd = [...root.querySelectorAll('.lcd b')];
  const metrics = root.querySelectorAll('dd');
  const face = find('.face'),
    back = find('.back'),
    open = find('[data-open]'),
    restart = find('[data-restart]'),
    mute = find('[data-mute]');
  const state = find('[role=status]'),
    hint = find('[data-hint]');
  const options = { signal };
  let mode = -1,
    lives = 3,
    best = 0,
    pattern: number[] = [],
    index = 0;
  let muted = false,
    visible = false,
    inspecting = false;
  let audio: AudioContext | undefined, oscillator: OscillatorNode | undefined;
  let timer: number | undefined,
    pending: (() => void) | undefined,
    due = 0,
    remaining = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => inspecting || !visible || document.hidden;
  try {
    best = Math.min(98, Math.max(0, Number(localStorage.getItem(storageKey)) || 0));
  } catch {
    /* Session only. */
  }
  function save(n: number) {
    best = n;
    try {
      localStorage.setItem(storageKey, String(n));
    } catch {
      /* Session only. */
    }
  }
  function unlock() {
    if (muted) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      /* Visual modes can still play. */
    }
  }
  function quiet() {
    if (oscillator) {
      oscillator.stop();
      oscillator.disconnect();
      oscillator = undefined;
    }
  }
  function tone(hz: number, ms: number) {
    quiet();
    if (!audio || muted || !hz || paused()) return;
    const a = audio,
      t = a.currentTime,
      osc = a.createOscillator(),
      gain = a.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.007);
    gain.gain.setValueAtTime(0.16, t + ms / 1000 - 0.018);
    gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
    osc.connect(gain).connect(a.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (oscillator === osc) oscillator = undefined;
    };
    osc.start(t);
    osc.stop(t + ms / 1000);
    oscillator = osc;
  }
  function lights(n = -1) {
    lanes.forEach((el, i) => el.classList.toggle('on', n === i || n === 4));
  }
  // Only one pending firmware delay. Pause the deadline and the cue together.
  let playingHz = 0;
  function schedule() {
    window.clearTimeout(timer);
    timer = undefined;
    if (!pending || paused()) return;
    due = performance.now() + remaining;
    if (playingHz && remaining > 22) tone(playingHz, remaining);
    timer = window.setTimeout(() => {
      const fn = pending;
      timer = undefined;
      pending = undefined;
      playingHz = 0;
      fn?.();
    }, remaining);
  }
  function wait(ms: number, fn: () => void, hz = 0) {
    pending = fn;
    remaining = ms;
    playingHz = hz;
    schedule();
  }
  function visibility() {
    if (paused()) {
      if (timer !== undefined) remaining = Math.max(0, due - performance.now());
      window.clearTimeout(timer);
      timer = undefined;
      quiet();
    } else if (timer === undefined) schedule();
  }
  function display(phase: string, a: string, b: string, caption: string) {
    root.dataset.phase = phase;
    lcd[0].textContent = a;
    lcd[1].textContent = b;
    [pattern.length, lives, best].forEach((v, i) => (metrics[i].textContent = String(v)));
    state.textContent = caption;
    hint.textContent =
      hints[mode] ??
      'Yellow starts Classic. Green adds a timer. Red reverses the order. Blue uses sound alone.';
  }
  function reset() {
    window.clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    playingHz = 0;
    quiet();
    lights();
    mode = -1;
    lives = 3;
    pattern = [];
    index = 0;
    display('menu', 'Select game mode', 'Best ' + best, 'Choose a mode');
  }
  function notes(seq: number[], ms: number, done: () => void, light = false, i = 0) {
    if (i === seq.length) {
      lights();
      done();
      return;
    }
    if (light && !reduced.matches) lights(i % 4);
    wait(ms, () => notes(seq, ms, done, light, i + 1), seq[i]);
  }
  function end() {
    const score = pattern.length - 1;
    if (score > best) save(score);
    display('over', 'Game Over!', 'Score ' + score, 'Game over · ' + score);
    notes([622, 587, 554, 0, 622, 587, 554, 0, 622, 587, 554], 150, () => {
      display('over', 'Best ' + best, 'Play again?', 'Choose another mode');
      wait(4000, reset);
    });
  }
  function miss() {
    lives--;
    display('miss', 'Wrong!', 'Lives left: ' + lives, 'Miss · ' + lives + ' left');
    notes([110, 73], 150, () => {
      if (!reduced.matches) lights(4);
      wait(200, () => {
        lights();
        wait(1180, lives ? round : end);
      });
    });
  }
  function ask(seconds = 3) {
    if (seconds === 0) {
      miss();
      return;
    }
    display(
      'input',
      'Your turn!',
      mode === 1 ? 'Time left: ' + seconds + 's' : index + 1 + ' / ' + pattern.length,
      'Your turn · ' + (index + 1) + ' / ' + pattern.length
    );
    if (mode === 1) wait(1000, () => ask(seconds - 1));
  }
  function cue(i: number, done: () => void, teach = false) {
    if (mode !== 3 || teach) lights(i);
    wait(
      teach ? 600 : 300,
      () => {
        lights();
        done();
      },
      tones[i]
    );
  }
  function round() {
    if (pattern.length < 99) pattern.push(Math.floor(Math.random() * 4));
    index = 0;
    display(
      'playback',
      modes[mode],
      (mode === 3 ? 'Listen ' : 'Watch ') + pattern.length,
      modes[mode] + (mode === 3 ? ' · Listen' : ' · Watch')
    );
    const play = (i: number) => {
      if (i === pattern.length) {
        ask();
        return;
      }
      cue(pattern[i], () => wait(Math.max(100, 400 - pattern.length * 10), () => play(i + 1)));
    };
    play(0);
  }
  function teach(i = 0) {
    if (i === 4) {
      wait(900, round);
      return;
    }
    display('learn', 'Memorize sounds', 'Tone ' + (i + 1) + ' / 4', 'Learn the pitches');
    cue(i, () => wait(200, () => teach(i + 1)), true);
  }
  function setSound() {
    quiet();
    const label = muted ? 'Sound off' : 'Sound on';
    mute.textContent = label;
    for (const el of [mute, find('.sound')]) el.setAttribute('aria-pressed', String(!muted));
  }
  function press(i: number) {
    if (paused()) return;
    if (root.dataset.phase === 'over') reset();
    if (mode === -1) {
      if (i === 3) {
        muted = false;
        setSound();
      }
      unlock();
      if (i === 3 && !audio) {
        state.textContent = 'Audio unavailable. Choose 1–3.';
        return;
      }
      mode = i;
      display('intro', modes[i] + ' Mode', i === 2 ? 'Reverse order' : 'Get ready', modes[i]);
      notes(intros[i], [150, 80, 100, 70][i], () => wait(740, i === 3 ? teach : round));
      return;
    }
    if (root.dataset.phase !== 'input') return;
    window.clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    if (i !== pattern[mode === 2 ? pattern.length - 1 - index : index]) {
      miss();
      return;
    }
    index++;
    root.dataset.phase = 'feedback';
    cue(i, () => {
      if (index < pattern.length) {
        ask();
        return;
      }
      display('correct', 'Correct!', 'Lives: ' + lives, 'Correct!');
      notes([330, 392, 659, 523, 587, 784], 150, () => wait(600, round), true);
    });
  }
  let oldText = '',
    oldHint = '';
  function flip() {
    inspecting = !inspecting;
    root.toggleAttribute('data-opened', inspecting);
    face.inert = inspecting;
    back.inert = !inspecting;
    back.setAttribute('aria-hidden', String(!inspecting));
    back.tabIndex = inspecting ? 0 : -1;
    open.setAttribute('aria-expanded', String(inspecting));
    open.textContent = inspecting ? 'Close case' : 'Open case';
    if (inspecting) {
      oldText = state.textContent ?? '';
      oldHint = hint.textContent ?? '';
      state.textContent = 'Inside the handheld';
      hint.textContent =
        'The LCD backpack sits above the Arduino and shield. Follow the wires down to the four button contacts. Close the case to resume.';
    } else {
      state.textContent = oldText;
      hint.textContent = oldHint;
      open.focus({ preventScroll: true });
    }
    visibility();
  }
  root.querySelectorAll('button').forEach((button) => (button.disabled = false));
  let hold: number | undefined,
    held = false;
  function release() {
    window.clearTimeout(hold);
  }
  function startHold() {
    release();
    held = false;
    hold = window.setTimeout(() => {
      held = true;
      save(0);
      if (inspecting) flip();
      reset();
      state.textContent = 'Best cleared';
    }, 2000);
  }
  restart.addEventListener('pointerdown', startHold, options);
  for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur'])
    restart.addEventListener(event, release, options);
  restart.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ' ' && !e.repeat) startHold();
    },
    options
  );
  restart.addEventListener(
    'click',
    () => {
      if (inspecting) flip();
      reset();
      if (held) state.textContent = 'Best cleared';
      held = false;
    },
    options
  );
  for (const btn of [open, back]) btn.addEventListener('click', flip, options);
  for (const btn of [mute, find('.sound')])
    btn.addEventListener(
      'click',
      () => {
        muted = !muted;
        setSound();
        if (!muted) unlock();
        if (muted && mode === 3) {
          if (inspecting) flip();
          reset();
          state.textContent = 'Stealth needs sound';
        }
      },
      options
    );
  keys.forEach((key, i) => key.addEventListener('click', () => press(i), options));
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !/^([1-4])$/.test(e.key)) return;
      if (!inspecting) {
        e.preventDefault();
        keys[Number(e.key) - 1].focus({ preventScroll: true });
        keys[Number(e.key) - 1].classList.add('pressed');
        press(Number(e.key) - 1);
      }
    },
    options
  );
  root.addEventListener('keyup', () => keys.forEach((k) => k.classList.remove('pressed')), options);
  const observer = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    visibility();
  });
  observer.observe(find('.instrument'));
  document.addEventListener('visibilitychange', visibility, options);
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      window.clearTimeout(timer);
      release();
      quiet();
      void audio?.close();
    },
    { once: true }
  );
  reset();
}
