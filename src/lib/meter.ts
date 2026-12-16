import { emgSamples, processSamples, soilSamples, windowsFor } from './samples';

export function meter(root: HTMLElement, signal: AbortSignal) {
  const input = root.querySelector('input')!,
    readout = root.querySelector<HTMLElement>('[data-value]')!;
  const [first, second] = root.querySelectorAll('dd');
  input.disabled = false;
  if (root.dataset.meter === 'emg') {
    const raw = emgSamples();
    const update = () => {
      const threshold = Number(input.value) / 100;
      const samples = processSamples(raw, threshold);
      input.setAttribute('aria-valuetext', threshold.toFixed(2));
      readout.textContent = threshold.toFixed(2);
      first.textContent = (threshold * 0.7).toFixed(3);
      second.textContent = samples.filter((s) => s.active).length + ' / ' + samples.length;
      root
        .querySelector('[data-threshold]')!
        .setAttribute('transform', 'translate(0 ' + (271 - threshold * 180) + ')');
      root.querySelector('[data-window]')!.setAttribute('d', windowsFor(samples));
    };
    update();
    input.addEventListener('input', update, { signal });
  } else {
    const series = soilSamples(),
      cursor = root.querySelector('[data-cursor]')!;
    const [a, b] = cursor.querySelectorAll('circle');
    const update = () => {
      const i = Number(input.value),
        sample = series[i];
      readout.textContent = input.value;
      first.textContent = sample.load.toFixed(3);
      second.textContent = sample.displacement.toFixed(3);
      input.setAttribute(
        'aria-valuetext',
        'Sample ' + i + ', load ' + first.textContent + ', displacement ' + second.textContent
      );
      cursor.setAttribute('transform', 'translate(' + (720 * i) / (series.length - 1) + ',0)');
      a.setAttribute('cy', String(290 - 264 * sample.load));
      b.setAttribute('cy', String(290 - 264 * sample.displacement));
    };
    update();
    input.addEventListener('input', update, { signal });
    const log = root.querySelector('button')!;
    log.disabled = false;
    log.addEventListener(
      'click',
      () => {
        const time = new Date().toTimeString().slice(0, 8);
        root.querySelector('[role=status]')!.textContent =
          'Latest CSV row · ' + [time, input.value, first.textContent, second.textContent].join(', ');
      },
      { signal }
    );
  }
}
