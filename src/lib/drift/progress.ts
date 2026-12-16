import { clamp } from './drive.ts';
import { levels } from './tracks.ts';
import { medal, total, type Race } from './race.ts';
import type { Quality } from './scenery.ts';

export const key = 'oa:drift:v1';
export const qualities: Quality[] = ['Auto', 'Low', 'Medium', 'High'];
export function defaults(reduced = false) {
  return {
    quality: 'Auto' as Quality,
    volume: 35,
    steering: 100,
    arm: 100,
    camera: 100,
    reduced,
    touch: false,
  };
}
export type Preferences = ReturnType<typeof defaults>;
const clean = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
function record() {
  return { time: 0, score: 0, medal: 0, practice: 0 };
}
type RecordEntry = ReturnType<typeof record>;
export const ranks = ['Unrated', 'Bronze', 'Silver', 'Gold'];
export function read(raw: string | null, reduced = false) {
  const options = defaults(reduced);
  const records = levels.map(record);
  try {
    const stored = JSON.parse(raw || '{}');
    const o = stored?.options;
    if (o) {
      if (qualities.includes(o.quality)) options.quality = o.quality;
      for (const k of ['reduced', 'touch'] as const) if (typeof o[k] === 'boolean') options[k] = o[k];
      if (typeof o.volume === 'number') options.volume = clamp(clean(o.volume), 0, 100);
      for (const k of ['steering', 'arm', 'camera'] as const)
        if (typeof o[k] === 'number') options[k] = clamp(clean(o[k]), 55, 155);
    }
    records.forEach((entry, i) => {
      const v = stored?.records?.[i] as RecordEntry | undefined;
      if (!v) return;
      entry.medal = Math.floor(clamp(clean(v.medal), 0, 3));
      entry.score = Math.floor(clean(v.score));
      entry.time = clean(v.time);
      entry.practice = Math.floor(clean(v.practice));
    });
  } catch {
    /* Corrupted or outdated data starts a fresh local season. */
  }
  return { options, records };
}
export type Profile = ReturnType<typeof read>;
export function unlocked(p: Profile) {
  const i = p.records.findIndex((v) => !v.medal);
  return i === -1 ? levels.length - 1 : i;
}
export function saveRun(p: Profile, s: Race) {
  const r = p.records[s.track.index];
  if (s.free) {
    r.practice = Math.max(r.practice, total(s));
    return;
  }
  if (!medal(s)) return;
  r.score = Math.max(r.score, total(s));
  r.medal = Math.max(r.medal, medal(s));
  r.time = Math.min(r.time || Infinity, s.elapsed);
}
