import { decode, transmit, messageLimit } from './optical';

export function playLink(root: HTMLElement, signal: AbortSignal) {
  const form = root.querySelector('form')!,
    input = root.querySelector('textarea')!,
    button = root.querySelector('button')!;
  const tape = root.querySelector<HTMLElement>('[data-tape]')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  const output = root.querySelector<HTMLElement>('[data-decoded]')!;
  const progress = root.querySelector<HTMLElement>('[data-progress-line]')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let sequence = transmit(input.value),
    index = 0,
    visible = false,
    playing = false;
  let timer: number | undefined,
    unit = 220,
    total = 0,
    sent = 0,
    offset = -1;
  const width = 36;
  function display(label: string) {
    const { text, marks } = decode(sequence, index);
    if (output.textContent !== (text || '—')) {
      output.textContent = text || '—';
      output.scrollTop = output.scrollHeight;
    }
    const start = Math.min(Math.max(0, sequence.length - width), Math.floor(index / 18) * 18);
    if (start !== offset) {
      offset = start;
      tape.replaceChildren(
        ...sequence.slice(start, start + width).map((p) => {
          const el = document.createElement('i');
          el.dataset.lit = String(p.on);
          el.style.flex = String(p.units);
          return el;
        })
      );
    }
    for (const [i, el] of [...tape.children].entries()) {
      const position = offset + i;
      (el as HTMLElement).dataset.progress =
        position < index ? 'done' : playing && position === index ? 'now' : 'next';
    }
    const pct = total ? Math.floor((sent * 100) / total) : 0;
    progress.style.width = pct + '%';
    const preview = marks || decode(sequence).marks;
    const section = index ? preview.slice(-34) : preview.slice(0, 34);
    status.textContent = sequence.length
      ? label +
        ' · ' +
        pct +
        '% · ' +
        (preview.length > 34 && index ? '…' : '') +
        section +
        (preview.length > 34 && !index ? '…' : '')
      : 'Use letters, digits and spaces.';
    root.dataset.pulse = playing && (unit < 200 || sequence[index]?.on) ? 'on' : 'off';
  }
  function stop(label: string) {
    window.clearTimeout(timer);
    playing = false;
    button.textContent = 'Transmit';
    input.readOnly = false;
    display(label);
  }
  function tick() {
    window.clearTimeout(timer);
    if (!playing) return;
    if (reduced.matches) {
      index = sequence.length;
      sent = total;
    }
    if (index === sequence.length) {
      stop('Received');
      return;
    }
    if (document.hidden || !visible) {
      root.dataset.pulse = 'off';
      return;
    }
    display('Receiving');
    // Group adjacent pulses at high speed. The tape retains their individual
    // durations without strobing the light or updating thousands of DOM nodes.
    let end = index,
      units = 0;
    do {
      units += sequence[end++].units;
    } while (end < sequence.length && units * unit < 105);
    timer = window.setTimeout(() => {
      index = end;
      sent += units;
      tick();
    }, units * unit);
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    tick();
  });
  observer.observe(root);
  document.addEventListener('visibilitychange', tick, { signal });
  reduced.addEventListener('change', tick, { signal });
  function prepare() {
    const text = input.value.replace(/\s/g, ' ');
    root.querySelector('[data-count]')!.textContent = input.value.length + ' / ' + messageLimit;
    sequence = transmit(text);
    index = 0;
    sent = 0;
    offset = -1;
    total = sequence.reduce((n, p) => n + p.units, 0);
    unit = text.length <= 8 ? 220 : Math.min(130, 19000 / Math.max(1, total));
    button.disabled = !sequence.length;
    stop('Ready');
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
