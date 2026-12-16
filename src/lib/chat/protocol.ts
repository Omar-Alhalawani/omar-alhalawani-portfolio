export type Turn = { role: 'user' | 'assistant'; text: string };
export const errors = {
  offline: 'The portfolio assistant is not configured yet.',
  verification: 'I couldn’t verify this request. Please try again.',
  busy: 'The assistant is receiving several questions right now. Please wait a moment.',
  quota:
    'The portfolio assistant has reached its free usage limit for now. You can still explore Omar’s projects, résumé or contact page.',
  timeout: 'The response took too long. Please try again.',
  network: 'I couldn’t reach the portfolio assistant. Check your connection and try again.',
  refusal: 'I can’t answer that request, but I can help with Omar’s public engineering work.',
  unknown: 'I lost my train of thought. Please try again.',
  invalid: 'Please enter a question of up to 400 characters.',
};
export type Code = keyof typeof errors;
export type EventData =
  | { type: 'text'; delta: string }
  | { type: 'show'; id: string; label: string }
  | { type: 'error'; code: Code; message: string }
  | { type: 'done' };
export function codeOf(value: unknown): Code {
  return typeof value === 'string' && Object.hasOwn(errors, value) ? (value as Code) : 'unknown';
}

// Only complete SSE frames count. A truncated final frame is a failed answer.
export async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (data: EventData) => void) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) throw Error('network');
      buffer += decoder.decode(chunk.value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop()!;
      if (buffer.length > 16384) throw Error('unknown');
      for (const block of blocks) {
        if (!block.startsWith('data:')) continue;
        const event = JSON.parse(block.slice(5));
        if (event?.type === 'done') {
          onEvent(event);
          return;
        }
        if (event?.type === 'text' && typeof event.delta === 'string') onEvent(event);
        if (event?.type === 'show' && typeof event.id === 'string') onEvent(event);
        if (event?.type === 'error') onEvent(event);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
