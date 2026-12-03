/// <reference lib="webworker" />
/* Sandboxed executor: runs instrumented user code and reports a trace + outcome. */

interface Ev {
  t: number;
  k: 'enter' | 'exit' | 'throw';
  id: string;
}

interface ErrInfo {
  name: string;
  message: string;
  line: number | null;
}

const MAX_EVENTS = 4000;
const LOOP_LIMIT_MS = 1000;
const SETTLE_LIMIT_MS = 3000;

function lineFromStack(err: unknown): number | null {
  const stack = err && typeof err === 'object' && 'stack' in err ? String((err as Error).stack) : '';
  const m = /user-code\.js:(\d+):(\d+)/.exec(stack);
  return m ? Number(m[1]) : null;
}

function errInfo(err: unknown): ErrInfo {
  if (err instanceof Error) return { name: err.name, message: err.message, line: lineFromStack(err) };
  return { name: 'Thrown value', message: String(err), line: null };
}

function fmt(v: unknown): string {
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

self.onmessage = async (msg: MessageEvent<{ code: string }>) => {
  const t0 = performance.now();
  const now = () => Math.round((performance.now() - t0) * 100) / 100;
  const events: Ev[] = [];
  const stack: string[] = [];
  const throwSites = new WeakMap<object, { id: string; stack: string[] }>();
  const primitiveThrows: Array<{ value: unknown; id: string; stack: string[] }> = [];
  const logs: string[] = [];
  // Advances whenever the event loop gets control; a loop that spins while this stays frozen is synchronous.
  let tick = 0;
  const ticker = setInterval(() => tick++, 5);
  const loops = new Map<number, { first: number; tick: number }>();
  let failure: null | { kind: string; error: ErrInfo; id: string | null; stack: string[] } = null;

  const push = (e: Ev) => {
    if (events.length < MAX_EVENTS) events.push(e);
  };

  const siteOf = (err: unknown) => {
    if (err && typeof err === 'object') return throwSites.get(err);
    return primitiveThrows.find((p) => p.value === err);
  };

  const recordFailure = (kind: string, err: unknown) => {
    if (failure) return;
    if ((err as Error)?.name === 'InfiniteLoop') kind = 'loop';
    const site = siteOf(err);
    failure = { kind, error: errInfo(err), id: site?.id ?? stack[stack.length - 1] ?? null, stack: site?.stack ?? stack.slice() };
  };

  const vv = {
    enter(id: string) {
      stack.push(id);
      push({ t: now(), k: 'enter', id });
    },
    exit(id: string) {
      const i = stack.lastIndexOf(id);
      if (i >= 0) stack.splice(i, 1);
      push({ t: now(), k: 'exit', id });
    },
    fail(id: string, err: unknown) {
      if (err && typeof err === 'object') {
        if (throwSites.has(err)) return;
        throwSites.set(err, { id, stack: stack.slice() });
      } else {
        if (primitiveThrows.some((p) => p.value === err)) return;
        primitiveThrows.push({ value: err, id, stack: stack.slice() });
      }
      push({ t: now(), k: 'throw', id });
    },
    loop(line: number) {
      const t = performance.now();
      const s = loops.get(line);
      if (!s || s.tick !== tick) {
        loops.set(line, { first: t, tick });
        return;
      }
      if (t - s.first > LOOP_LIMIT_MS) {
        loops.delete(line);
        const e = new Error(`Loop at line ${line} kept spinning for over ${LOOP_LIMIT_MS / 1000}s without finishing`);
        e.name = 'InfiniteLoop';
        (e as Error & { loopLine: number }).loopLine = line;
        throw e;
      }
    }
  };

  const sandboxConsole = {
    log: (...a: unknown[]) => logs.length < 200 && logs.push(a.map(fmt).join(' ')),
    info: (...a: unknown[]) => logs.length < 200 && logs.push(a.map(fmt).join(' ')),
    warn: (...a: unknown[]) => logs.length < 200 && logs.push('⚠ ' + a.map(fmt).join(' ')),
    error: (...a: unknown[]) => logs.length < 200 && logs.push('✖ ' + a.map(fmt).join(' ')),
    assert: (cond: unknown, ...a: unknown[]) => {
      if (cond) return;
      const message = a.length ? a.map(fmt).join(' ') : 'Assertion failed';
      logs.push('✖ Assertion failed: ' + message);
      if (!failure) {
        const e = new Error(message);
        e.name = 'AssertionError';
        failure = { kind: 'assert', error: { ...errInfo(e), line: lineFromStack(e) }, id: stack[stack.length - 1] ?? null, stack: stack.slice() };
      }
    }
  };

  const assertMod = Object.assign(
    (c: unknown, m?: string) => sandboxConsole.assert(c, m ?? 'assert(value) failed'),
    {
      ok: (c: unknown, m?: string) => sandboxConsole.assert(c, m ?? 'assert.ok failed'),
      equal: (a: unknown, b: unknown, m?: string) => sandboxConsole.assert(a == b, m ?? `${fmt(a)} == ${fmt(b)}`),
      strictEqual: (a: unknown, b: unknown, m?: string) => sandboxConsole.assert(a === b, m ?? `expected ${fmt(b)}, got ${fmt(a)}`),
      deepStrictEqual: (a: unknown, b: unknown, m?: string) => sandboxConsole.assert(fmt(a) === fmt(b), m ?? `expected ${fmt(b)}, got ${fmt(a)}`)
    }
  );

  const sandboxRequire = (name: string) => {
    if (name === 'assert' || name === 'node:assert' || name === 'assert/strict' || name === 'node:assert/strict') return assertMod;
    if (name === 'timers/promises' || name === 'node:timers/promises')
      return { setTimeout: (ms: number, v?: unknown) => new Promise((r) => setTimeout(() => r(v), ms)) };
    const e = new Error(`The sandbox can't load '${name}'. Paste self-contained code, or scan a whole project via GitHub / ZIP.`);
    e.name = 'ModuleUnavailable';
    throw e;
  };

  self.addEventListener('error', (ev) => {
    ev.preventDefault();
    recordFailure('error', ev.error ?? new Error(ev.message));
  });
  self.addEventListener('unhandledrejection', (ev) => {
    ev.preventDefault();
    recordFailure('error', ev.reason);
  });

  const mod = { exports: {} as Record<string, unknown> };
  try {
    // Prefix stays on line 1 so stack line numbers equal source line numbers.
    const factory = (0, eval)(
      `(async function(__vv,require,module,exports,console){${msg.data.code}\n})\n//# sourceURL=user-code.js`
    ) as (...args: unknown[]) => Promise<unknown>;
    await factory(vv, sandboxRequire, mod, mod.exports, sandboxConsole);
  } catch (err) {
    recordFailure((err as Error)?.name === 'InfiniteLoop' ? 'loop' : 'error', err);
  }

  // Let pending async work finish (or detect promises that never settle).
  const settleStart = performance.now();
  await new Promise((r) => setTimeout(r, 40));
  while (!failure && stack.length > 0 && performance.now() - settleStart < SETTLE_LIMIT_MS) {
    await new Promise((r) => setTimeout(r, 30));
  }
  let outcome: string = failure ? (failure as { kind: string }).kind : 'ok';
  if (!failure && stack.length > 0) {
    outcome = 'hang';
    failure = {
      kind: 'hang',
      error: { name: 'NeverSettled', message: `${stack[stack.length - 1]} is still waiting after ${SETTLE_LIMIT_MS / 1000}s`, line: null },
      id: stack[stack.length - 1],
      stack: stack.slice()
    };
  }

  clearInterval(ticker);
  self.postMessage({
    type: 'result',
    outcome,
    failure,
    events,
    truncated: events.length >= MAX_EVENTS,
    logs,
    durationMs: now()
  });
};
