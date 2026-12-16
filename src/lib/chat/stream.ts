import { place } from './places.ts';
import { errors, type EventData, type Code } from './protocol.ts';

// Hold one unfinished word (including links) or marker, never a whole answer.
export function renderer(emit: (event: EventData) => void, recommended: readonly string[] = []) {
  const markers: string[] = [];
  let pending = '',
    hasText = false;
  function write(final = false) {
    let delta = '';
    while (pending) {
      if (pending.startsWith('<')) {
        if (!final && pending === '<') break;
        const pair = pending.startsWith('<<');
        const end = pending.indexOf(pair ? '>>' : '>');
        if (end < 0) break;
        const marker = pending.slice(0, end + (pair ? 2 : 1));
        pending = pending.slice(marker.length);
        const id = marker.match(/^<<\s*show:\s*([a-z0-9-]+)\s*>>$/i)?.[1];
        const location = id && place(id);
        if (location && markers.length < 2 && !markers.includes(location.id)) markers.push(location.id);
        continue;
      }
      const word = pending.match(/^(?:\s+|[^\s<]+)/)![0];
      if (!final && word === pending && !/^\s/.test(word)) break;
      pending = pending.slice(word.length);
      if (!/(?:[a-z][\w+.-]*:\/|www\.|javascript:|data:|[\w-]+\.[a-z]{2,}\b|\/\/)/i.test(word)) delta += word;
    }
    if (delta.trim()) hasText = true;
    if (delta && hasText) emit({ type: 'text', delta });
    if (pending.length > 4096) throw Error('unknown');
  }
  return {
    push(value: string) {
      pending += value;
      write();
    },
    finish() {
      write(true);
      if (!hasText) throw Error('unknown');
      const seen = new Set<string>();
      for (const id of [...recommended, ...markers]) {
        const location = place(id);
        if (!location || seen.has(location.href) || seen.size >= 2) continue;
        seen.add(location.href);
        emit({ type: 'show', id: location.id, label: location.label });
      }
    },
  };
}
function failure(error: unknown, signal: AbortSignal): Code {
  if (signal.aborted) return 'timeout';
  const e = error as { status?: number; code?: string; message?: string };
  if (e?.status === 429 || e?.code === 'RESOURCE_EXHAUSTED' || /RESOURCE_EXHAUSTED/.test(e?.message ?? ''))
    return 'quota';
  if (e?.message === 'refusal') return 'refusal';
  if (e?.message === 'unknown') return 'unknown';
  return 'network';
}
export function streamAnswer(
  request: Request,
  source: (signal: AbortSignal) => AsyncIterable<string>,
  timeout = 25000,
  recommended: readonly string[] = [],
) {
  const left = new AbortController();
  const signal = AbortSignal.any([left.signal, request.signal, AbortSignal.timeout(timeout)]);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: EventData) => {
        if (!left.signal.aborted && !request.signal.aborted)
          controller.enqueue(encoder.encode('data: ' + JSON.stringify(event) + '\n\n'));
      };
      const output = renderer(emit, recommended);
      try {
        for await (const chunk of source(signal)) {
          signal.throwIfAborted();
          output.push(chunk);
        }
        signal.throwIfAborted();
        output.finish();
      } catch (err) {
        const code = failure(err, signal);
        emit({ type: 'error', code, message: errors[code] });
      } finally {
        emit({ type: 'done' });
        if (!left.signal.aborted) controller.close();
      }
    },
    cancel() {
      left.abort();
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform, no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}
