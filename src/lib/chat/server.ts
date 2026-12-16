import { isIP } from 'node:net';
import { acceptedOrigin, limiter, readBody, validate, verify } from './validation.ts';
import { instructions, localReply, recommendedLinks } from './knowledge.ts';
import { streamAnswer } from './stream.ts';
import type { Generate } from './provider.ts';
import type { Code } from './protocol.ts';

const allow = limiter();
type Options = {
  env: NodeJS.ProcessEnv;
  dev?: boolean;
  generate: Generate;
  check?: typeof verify;
  allowed?: typeof allow;
};
function reject(code: Code, status: number) {
  return Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store', Allow: 'GET, POST' } });
}
export async function chat(
  request: Request,
  { env, dev = false, generate, check = verify, allowed = allow }: Options,
) {
  const key = env.GEMINI_API_KEY,
    model = env.GEMINI_MODEL,
    secret = env.TURNSTILE_SECRET_KEY;
  const active = !!(key && secret && env.PUBLIC_TURNSTILE_SITE_KEY && model === 'gemini-3.5-flash-lite');
  if (request.method === 'GET')
    return Response.json({ active }, { headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return reject('invalid', 405);
  if (!acceptedOrigin(request, env, dev)) return reject('verification', 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return reject('invalid', 415);
  if (!active || !key || !model || !secret) return reject('offline', 503);
  let data;
  try {
    data = validate(await readBody(request));
  } catch (e) {
    return reject('invalid', e instanceof Error && e.message === 'size' ? 413 : 400);
  }
  if (!data) return reject('invalid', 400);
  const { turns, token } = data;
  const ip = env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : null;
  if (!allowed(ip && isIP(ip) ? ip : 'shared')) return reject('busy', 429);
  const verified = await check(secret, token, new URL(request.url).hostname, request.signal).catch(
    () => false,
  );
  if (!verified || request.signal.aborted) return reject('verification', 403);
  const reply = localReply(turns.at(-1)!.text);
  if (reply)
    return streamAnswer(request, async function* () {
      yield reply;
    });
  return streamAnswer(
    request,
    (signal) => generate({ key, model, turns, signal, system: instructions(turns) }),
    undefined,
    recommendedLinks(turns),
  );
}
