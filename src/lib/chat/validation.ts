import type { Turn } from './protocol.ts';
export const bodyLimit = 24 * 1024;
export async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > bodyLimit) throw Error('size');
  const stream = request.body?.getReader();
  if (!stream) throw Error('invalid');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '',
    bytes = 0;
  while (true) {
    const { value, done } = await stream.read();
    if (done) break;
    bytes += value.length;
    if (bytes > bodyLimit) {
      void stream.cancel().catch(() => {});
      throw Error('size');
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
export function validate(data: unknown) {
  if (!data || typeof data !== 'object' || !('turns' in data) || !('token' in data)) return;
  const { turns, token } = data;
  if (
    !Array.isArray(turns) ||
    turns.length > 8 ||
    typeof token !== 'string' ||
    !token.trim() ||
    token.length > 2048
  )
    return;
  const clean: Turn[] = [];
  let total = 0;
  for (const t of turns) {
    if (
      !t ||
      !['user', 'assistant'].includes(t.role) ||
      typeof t.text !== 'string' ||
      t.text.length > (t.role === 'user' ? 400 : 900)
    )
      return;
    const text = t.text.trim();
    if (!text) continue;
    total += text.length;
    if (t.role !== (clean.length % 2 ? 'assistant' : 'user') || total > 4300) return;
    clean.push({ role: t.role, text });
  }
  if (clean.at(-1)?.role !== 'user' || !turns.at(-1)?.text.trim()) return;
  return { turns: clean, token };
}
export function limiter(capacity = 2048) {
  const windows = new Map<string, number[]>();
  return (visitor: string, now = Date.now()) => {
    for (const [key, times] of windows) if (times[times.length - 1] <= now - 3600000) windows.delete(key);
    const times = (windows.get(visitor) ?? []).filter((t) => t > now - 3600000);
    if (times.length >= 30 || times.filter((t) => t > now - 60000).length >= 6) return false;
    if (!times.length && windows.size >= capacity) return false;
    windows.set(visitor, [...times, now]);
    return true;
  };
}
export function acceptedOrigin(req: Request, env: NodeJS.ProcessEnv, dev: boolean) {
  const url = new URL(req.url);
  if (req.headers.get('origin') !== url.origin) return false;
  if (dev && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return true;
  return (
    url.protocol === 'https:' &&
    [
      'omaralhalawani.dev',
      'www.omaralhalawani.dev',
      'omar-alhalawani-portfolio.vercel.app',
      env.VERCEL_URL,
      env.VERCEL_BRANCH_URL,
      env.VERCEL_PROJECT_PRODUCTION_URL,
    ].includes(url.host)
  );
}
export async function verify(
  secret: string,
  token: string,
  hostname: string,
  signal: AbortSignal,
  send = fetch,
) {
  const response = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    redirect: 'error',
  });
  if (!response.ok) return false;
  const data = await response.json();
  return data?.success === true && data.hostname === hostname && data.action === 'portfolio_chat';
}
