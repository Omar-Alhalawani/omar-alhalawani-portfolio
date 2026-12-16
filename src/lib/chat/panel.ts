import markup from '../../components/chat-panel.html?raw';
import styles from '../../styles/chat.css?inline';
import { readEvents, errors, codeOf, type Turn, type Code } from './protocol.ts';
import { place } from './places.ts';
import { challenge } from './turnstile.ts';

const questions = [
  'Why should I hire Omar?',
  'How do I play Fast & Furious Mode?',
  'What ASIC verification experience does Omar have?',
  'Tell me about Omar’s synchronous FIFO.',
  'What FPGA work has Omar completed?',
  'How does LumaLink work?',
  'Which skills are strongest for a hardware role?',
  'What embedded systems has Omar built?',
  'Where can I view Omar’s résumé?',
];
type Exchange = { question: string; answer: string; ids: string[]; notice: string; complete: boolean };
const memory: Exchange[] = [];
const resumePanels = new WeakMap<HTMLDialogElement, () => void>();
const fallback = ['projects', 'resume', 'contact'];
let ready = false,
  nextSend = 0;
function history(question: string) {
  const turns: Turn[] = [];
  for (const pair of memory.filter((e) => e.complete).slice(-3)) {
    turns.push({ role: 'user', text: pair.question }, { role: 'assistant', text: pair.answer.slice(0, 900) });
  }
  turns.push({ role: 'user', text: question });
  return turns;
}
function links(container: HTMLElement, ids: string[]) {
  for (const id of ids) {
    const route = place(id);
    if (!route) continue;
    const link = document.createElement('a');
    link.href = route.href;
    link.textContent = route.label;
    container.append(link);
  }
}
export function open(panel: HTMLDialogElement, launcher: HTMLButtonElement) {
  if (panel.open) return;
  const resume = resumePanels.get(panel);
  if (resume) {
    resume();
    return;
  }
  // Only immutable build-time markup is parsed. All dynamic content uses text nodes.
  if (!panel.childElementCount) {
    const template = document.createElement('template');
    template.innerHTML = markup;
    const css = document.createElement('style');
    css.textContent = styles;
    panel.append(css, template.content);
  }
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const body = get('.chat-body'),
    log = get('[role=log]'),
    announce = get('[data-announce]'),
    state = get('.chat-state');
  const form = get<HTMLFormElement>('form'),
    input = get<HTMLTextAreaElement>('textarea'),
    send = get<HTMLButtonElement>('[type=submit]');
  const starters = get('.chat-starters'),
    widget = get('[data-challenge]');
  // The assistant persists across Astro route swaps; only a full document exit ends its session.
  const session = new AbortController(),
    signal = session.signal;
  const desktop = matchMedia('(hover:hover) and (pointer:fine)').matches;
  let active: AbortController | undefined,
    cooldown = 0,
    checking = false;
  function viewport() {
    const v = window.visualViewport;
    panel.style.setProperty('--height', (v?.height ?? innerHeight) + 'px');
    panel.style.setProperty(
      '--inset',
      Math.max(0, innerHeight - (v?.height ?? innerHeight) - (v?.offsetTop ?? 0)) + 'px',
    );
  }
  function hint(message: string) {
    state.textContent = message;
    state.classList.toggle('online', ready && navigator.onLine);
  }
  function sync() {
    clearTimeout(cooldown);
    const wait = nextSend - Date.now();
    const blocked = !ready || !navigator.onLine || wait > 0;
    send.disabled = !active && (blocked || !input.value.trim());
    send.setAttribute('aria-label', active ? 'Stop response' : 'Send question');
    send.classList.toggle('stop', !!active);
    starters.querySelectorAll('button').forEach((b) => (b.disabled = blocked || !!active));
    if (!active) {
      hint(
        !navigator.onLine
          ? 'Offline'
          : checking
            ? 'Connecting'
            : !ready
              ? 'Unavailable'
              : wait > 0
                ? 'Ready in a moment'
                : 'Ready',
      );
      if (wait > 0) cooldown = window.setTimeout(sync, wait + 10);
    }
  }
  function append(pair: Exchange) {
    const question = document.createElement('p'),
      answer = document.createElement('p'),
      notice = document.createElement('p'),
      routes = document.createElement('div');
    question.className = 'chat-question';
    question.textContent = pair.question;
    answer.className = 'chat-answer';
    answer.textContent = pair.answer;
    notice.className = 'chat-notice';
    notice.textContent = pair.notice;
    routes.className = 'chat-links';
    links(routes, pair.ids);
    log.append(question, answer, notice, routes);
    return { answer, notice, routes };
  }
  function redraw() {
    log.replaceChildren();
    for (const pair of memory) append(pair);
    starters.hidden = !!memory.length;
  }
  function scroll() {
    body.scrollTop = body.scrollHeight;
  }
  function resize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 94) + 'px';
  }
  function fail(code: Code) {
    const note = document.createElement('p');
    note.className = 'chat-notice';
    note.textContent = errors[code];
    const routes = document.createElement('div');
    routes.className = 'chat-links';
    links(routes, fallback);
    log.append(note, routes);
    announce.textContent = errors[code];
    starters.hidden = true;
  }
  async function status() {
    if (checking || signal.aborted) return;
    checking = true;
    redraw();
    sync();
    try {
      if (!navigator.onLine) throw Error('network');
      if (ready) return;
      const res = await fetch('/api/ask', {
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      });
      if (!res.ok) throw Error('network');
      if ((await res.json()).active !== true) throw Error('offline');
      ready = true;
    } catch (err) {
      if (!signal.aborted) fail(err instanceof Error && err.message === 'offline' ? 'offline' : 'network');
    } finally {
      checking = false;
      if (!signal.aborted) {
        sync();
        if (memory.length) scroll();
      }
    }
  }
  async function submit(value: string) {
    const question = value.trim();
    if (!question || active || !ready || Date.now() < nextSend || !navigator.onLine) return;
    const turns = history(question);
    const work = new AbortController();
    active = work;
    const stop = AbortSignal.any([work.signal, signal]);
    const pair: Exchange = { question, answer: '', ids: [], notice: '', complete: false };
    memory.push(pair);
    if (memory.length > 24) {
      memory.shift();
      for (let i = 0; i < 4; i++) log.firstElementChild?.remove();
    }
    const { answer, notice, routes } = append(pair);
    starters.hidden = true;
    announce.textContent = '';
    input.value = '';
    resize();
    sync();
    hint('Verifying…');
    scroll();
    let timer = 0,
      problem: Code | undefined;
    const arm = (ms = 12000) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => work.abort('timeout'), ms);
    };
    try {
      arm(90000);
      const token = await challenge(widget, stop, scroll).catch((e) => {
        if (!stop.aborted) problem = e?.message === 'offline' ? 'offline' : 'verification';
        throw e;
      });
      stop.throwIfAborted();
      hint('Thinking…');
      arm();
      nextSend = Date.now() + 5000;
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turns, token }),
        signal: stop,
      });
      if (!res.ok) {
        problem = codeOf((await res.json()).code);
        throw Error();
      }
      if (!res.body) throw Error();
      await readEvents(res.body, (e) => {
        stop.throwIfAborted();
        arm();
        if (e.type === 'error') {
          problem = codeOf(e.code);
          return;
        }
        if (problem) return;
        if (e.type === 'show' && place(e.id) && pair.ids.length < 2 && !pair.ids.includes(e.id))
          pair.ids.push(e.id);
        if (e.type === 'text') {
          const follow = body.scrollHeight - body.scrollTop - body.clientHeight < 70;
          if (!pair.answer) hint('Answering…');
          pair.answer += e.delta;
          answer.append(e.delta);
          if (follow) scroll();
        }
      });
      stop.throwIfAborted();
      if (!problem && !pair.answer.trim()) problem = 'unknown';
      pair.complete = !problem;
    } catch {
      if (stop.aborted && stop.reason !== 'timeout') pair.notice = 'Response stopped.';
      else problem ??= stop.aborted ? 'timeout' : 'network';
    } finally {
      clearTimeout(timer);
      if (problem) pair.notice = errors[problem];
      if (!pair.complete) pair.ids = problem === 'quota' || problem === 'offline' ? fallback : [];
      if (active === work && !signal.aborted) {
        const follow = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
        active = undefined;
        notice.textContent = pair.notice;
        links(routes, pair.ids);
        announce.textContent = pair.notice || pair.answer;
        if (follow) scroll();
        sync();
        if (desktop && document.activeElement === send) input.focus();
      }
    }
  }
  function reset() {
    active?.abort();
    active = undefined;
    memory.length = 0;
    input.value = '';
    announce.textContent = '';
    resize();
    body.scrollTop = 0;
    void status();
    if (desktop) input.focus();
  }
  function close() {
    // Minimizing is not cancellation: an active answer may finish in the background.
    launcher.setAttribute('aria-expanded', 'false');
    if (panel.open) panel.close();
    launcher.focus({ preventScroll: true });
  }
  function restore() {
    viewport();
    launcher.setAttribute('aria-expanded', 'true');
    panel.show();
    (desktop ? input : get('#ask-title')).focus({ preventScroll: true });
    resize();
    if (!ready && !active) void status();
    else {
      sync();
      if (memory.length) scroll();
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(cooldown);
      active?.abort();
      if (panel.open) panel.close();
    },
    { once: true },
  );
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) session.abort();
  }, { signal });
  starters.replaceChildren();
  const suggestions = [
    ...questions.slice(0, 4),
    questions[
      4 +
        (['about', 'contact', 'resume'].includes(location.pathname.slice(1))
          ? 2
          : location.pathname.includes('projects')
            ? 1
            : 0)
    ],
  ];
  for (const q of suggestions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = q;
    button.addEventListener('click', () => void submit(q), { signal });
    starters.append(button);
  }
  get('[data-reset]').addEventListener('click', reset, { signal });
  get('[data-close]').addEventListener('click', close, { signal });
  panel.addEventListener(
    'cancel',
    (e) => {
      e.preventDefault();
      close();
    },
    { signal },
  );
  // Native non-modal dialogs do not automatically handle Escape in every browser.
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      close();
    }
  }, { signal });
  const expand = get<HTMLButtonElement>('[data-expand]');
  expand.addEventListener('click', () => {
    const expanded = panel.toggleAttribute('data-expanded');
    expand.setAttribute('aria-pressed', String(expanded));
    expand.setAttribute('aria-label', expanded ? 'Restore chat size' : 'Expand chat');
    expand.title = expanded ? 'Restore chat size' : 'Expand chat';
  }, { signal });
  input.addEventListener(
    'input',
    () => {
      resize();
      sync();
    },
    { signal },
  );
  input.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!active) void submit(input.value);
      }
    },
    { signal },
  );
  form.addEventListener(
    'submit',
    (e) => {
      e.preventDefault();
      if (active) active.abort();
      else void submit(input.value);
    },
    { signal },
  );
  window.addEventListener(
    'offline',
    () => {
      if (!active) void status();
    },
    { signal },
  );
  window.addEventListener(
    'online',
    () => {
      if (!active) void status();
    },
    { signal },
  );
  window.visualViewport?.addEventListener('resize', viewport, { signal });
  window.visualViewport?.addEventListener('scroll', viewport, { signal });
  resumePanels.set(panel, restore);
  restore();
}
