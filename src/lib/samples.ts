/** Reproducible illustrations in normalized units. No recordings or device API. */
const indices = Array.from({ length: 420 }, (_, i) => i);
const peak = (i: number, mid: number, width: number) => Math.exp(-(((i - mid) / width) ** 2));
export function emgSamples() {
  let seed = 738;
  return indices.map((i) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const gain = 0.065 + 0.6 * peak(i, 84, 28) + 0.9 * peak(i, 223, 46) + 0.44 * peak(i, 353, 18);
    return gain * (seed / 2147483648 - 1);
  });
}

export function processSamples(raw: number[], threshold: number) {
  // Corresponds to the Python experiment after centering and normalization.
  let sum = 0,
    power = 0,
    active = false;
  return raw.map((sample, i) => {
    sum += Math.abs(sample);
    power += sample * sample;
    if (i >= 30) sum -= Math.abs(raw[i - 30]);
    if (i >= 100) power -= raw[i - 100] ** 2;
    const mean = sum / Math.min(30, i + 1),
      rms = Math.sqrt(Math.max(0, power) / Math.min(100, i + 1));
    if (mean >= threshold) active = true;
    else if (mean <= threshold * 0.7) active = false;
    return { mean, rms, active };
  });
}

export function soilSamples() {
  return indices.map((i) => ({
    load: 0.13 + 0.54 * peak(i, 127, 64) + 0.72 * peak(i, 302, 62) + 0.013 * Math.cos(i * 0.44),
    displacement:
      0.08 +
      0.28 / (1 + Math.exp((97 - i) / 16)) +
      0.37 / (1 + Math.exp((278 - i) / 18)) +
      0.005 * Math.cos(i * 0.27),
  }));
}

export const pathFor = (values: number[], baseline: number, gain: number) =>
  values
    .map(
      (value, i) =>
        (i === 0 ? 'M' : 'L') +
        ((i * 720) / (values.length - 1)).toFixed(1) +
        ' ' +
        (baseline - gain * value).toFixed(1)
    )
    .join('');
export const windowsFor = (samples: { active: boolean }[]) =>
  samples
    .map(({ active }, i) =>
      active
        ? 'M' + ((i * 720) / samples.length).toFixed(2) + ' 296h' + (720 / samples.length).toFixed(2)
        : ''
    )
    .join('');
