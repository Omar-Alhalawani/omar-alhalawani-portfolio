import { decode, transmit } from './optical';

export function playLink(root: HTMLElement, signal: AbortSignal) {
  const form = root.querySelector('form')!,
    input = root.querySelector('input')!,
    button = root.querySelector('button')!;
  const tape = root.querySelector<HTMLElement>('[data-tape]')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  const output = root.querySelector<HTMLElement>('[data-decoded]')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let sequence = transmit(input.value),
    index = 0,
    visible = false,
    playing = false;
  let timer: number | undefined;
  const display = (label: string) => {
    const { text, marks } = decode(sequence, index);
    output.textContent = text || '—';
    status.textContent = label + ' · ' + (marks || decode(sequence).marks || 'Enter letters or digits');
    root.dataset.pulse = playing && sequence[index]?.on ? 'on' : 'off';
    for (const [i, bar] of [...tape.children].entries()) {
      (bar as HTMLElement).dataset.progress = i < index ? 'done' : playing && i === index ? 'now' : 'next';
    }
  };
  const stop = (label: string) => {
    window.clearTimeout(timer);
    playing = false;
    button.textContent = 'Transmit';
    input.readOnly = false;
    display(label);
  };
  function tick() {
    window.clearTimeout(timer);
    if (!playing) return;
    if (reduced.matches) index = sequence.length;
    if (index === sequence.length) {
      stop('Received');
      return;
    }
    if (document.hidden || !visible) {
      root.dataset.pulse = 'off';
      return;
    }
    display('Receiving');
    // Schedule only the next transition. A resumed tab replays the interrupted
    // mark at its normal duration instead of catching up with rapid flashes.
    timer = window.setTimeout(() => {
      index++;
      tick();
    }, sequence[index].units * 220);
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    tick();
  });
  observer.observe(root.querySelector('.instrument')!);
  document.addEventListener('visibilitychange', tick, { signal });
  reduced.addEventListener('change', tick, { signal });
  function prepare() {
    sequence = transmit(input.value);
    index = 0;
    button.disabled = !sequence.length;
    tape.replaceChildren(
      ...sequence.map((p) => {
        const bar = document.createElement('i');
        bar.dataset.lit = String(p.on);
        bar.style.flex = String(p.units);
        return bar;
      })
    );
    stop(sequence.length ? 'Ready' : 'Check message');
  }
  input.disabled = false;
  prepare();
  input.addEventListener('input', prepare, { signal });
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (playing) {
        stop('Stopped');
        return;
      }
      prepare();
      if (button.disabled) return;
      playing = true;
      button.textContent = 'Stop';
      input.readOnly = true;
      tick();
    },
    { signal }
  );
  signal.addEventListener(
    'abort',
    () => {
      playing = false;
      observer.disconnect();
      window.clearTimeout(timer);
    },
    { once: true }
  );
}
