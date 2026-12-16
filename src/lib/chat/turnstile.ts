interface Widget {
  render(node: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Widget;
  }
}
let script: Promise<Widget> | undefined;
function load() {
  if (!script)
    script = new Promise<Widget>((resolve, reject) => {
      const tag = document.createElement('script');
      const fail = () => {
        tag.remove();
        script = undefined;
        reject(Error('verification'));
      };
      const timer = setTimeout(fail, 10000);
      tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      tag.async = true;
      tag.onerror = () => {
        clearTimeout(timer);
        fail();
      };
      tag.onload = () => {
        clearTimeout(timer);
        const api = window.turnstile;
        if (api?.render) resolve(api);
        else fail();
      };
      document.head.append(tag);
    });
  return script;
}
export async function challenge(node: HTMLElement, signal: AbortSignal, reveal: () => void) {
  const sitekey = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey) throw Error('offline');
  signal.throwIfAborted();
  delete node.dataset.failure;
  // A visitor can stop while the external script is still downloading.
  const api = await Promise.race([
    load(),
    new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
    ),
  ]);
  signal.throwIfAborted();
  // Interactive widgets can acquire their height after the initial callback.
  // Keep the checkbox above the pinned composer, even in a long transcript.
  const resize = new ResizeObserver(() => {
    if (node.offsetHeight > 1) reveal();
  });
  resize.observe(node);
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = (code?: string) => {
        if (code === '110200') node.dataset.failure = 'hostname';
        reject(Error('verification'));
        return true;
      };
      signal.addEventListener('abort', () => fail(), { once: true });
      id = api.render(node, {
        sitekey,
        action: 'portfolio_chat',
        theme: 'dark',
        size: 'flexible',
        appearance: 'interaction-only',
        retry: 'never',
        callback: resolve,
        'error-callback': fail,
        'expired-callback': fail,
        'timeout-callback': fail,
        'before-interactive-callback': reveal,
      });
    });
  } finally {
    resize.disconnect();
    if (id !== undefined) api.remove(id);
    node.replaceChildren();
  }
}
