import type { Finding } from './analyze';
import type { SnippetRun } from './run';

export interface Autopsy {
  buildingId: string | null; // function (snippet) or file (project) that collapsed
  title: string;
  what: string;
  why: string;
  fix: string;
  line: number | null;
  related: Finding[];
}

const fnLabel = (id: string | null) => (id ? `\`${id.replace(/#\d+$/, '')}\`` : 'The code');

export function explainRun(run: SnippetRun): Autopsy | null {
  const f = run.failure;
  const findings = run.report.findings;

  if (run.outcome === 'syntax') {
    const s = findings[0];
    return { buildingId: null, title: s.title, what: s.why, why: 'Code that does not parse cannot run at all.', fix: s.fix, line: s.line, related: [] };
  }
  if (!f) return null;

  const id = f.id;
  const msg = f.error.message;
  const line = f.error.line;
  const raceFinding = findings.find((x) => x.rule === 'race-rmw');
  const relatedTo = (bid: string | null) => findings.filter((x) => x.fnId === bid && x.severity !== 'info');

  let m: RegExpExecArray | null;

  if (f.kind === 'assert' && raceFinding) {
    return {
      buildingId: raceFinding.fnId,
      title: 'Race condition',
      what: `An invariant broke: “${msg}”. Two concurrent calls both passed the check before either one wrote its result.`,
      why: raceFinding.why,
      fix: raceFinding.fix,
      line: raceFinding.line,
      related: relatedTo(raceFinding.fnId).filter((x) => x !== raceFinding)
    };
  }

  if (f.kind === 'loop' || f.error.name === 'InfiniteLoop') {
    return {
      buildingId: id,
      title: 'Infinite loop',
      what: `${fnLabel(id)} entered a loop that kept spinning for over a second and never finished.`,
      why: 'The loop condition never changes inside the loop body, so the exit is never reached and the thread freezes.',
      fix: 'Make the loop move toward its exit (update the variable the condition checks) and add a max-attempt guard.',
      line,
      related: relatedTo(id)
    };
  }

  if (f.kind === 'hang') {
    return {
      buildingId: id,
      title: 'Never finished',
      what: `${fnLabel(id)} started but was still waiting after 3 seconds.`,
      why: 'It awaits a promise that never resolves or rejects (a missing resolve() call, an event that never fires, or a lock that is never released).',
      fix: 'Make sure every path resolves or rejects the promise, and add a timeout around external waits.',
      line,
      related: relatedTo(id)
    };
  }

  if (f.kind === 'unresponsive') {
    return {
      buildingId: id,
      title: 'Froze the sandbox',
      what: 'The code blocked the thread so hard that even the loop watchdog could not report back.',
      why: 'Usually a tight synchronous loop or a huge allocation.',
      fix: 'Look for loops whose condition never changes and for unbounded data growth.',
      line,
      related: []
    };
  }

  if (f.kind === 'assert') {
    return {
      buildingId: id,
      title: 'Invariant broken',
      what: `An assertion failed in ${fnLabel(id)}: “${msg}”.`,
      why: 'The program reached a state its own checks say should be impossible — the logic that produced this value is wrong.',
      fix: 'Trace back where the asserted value is computed and fix that step.',
      line,
      related: relatedTo(id)
    };
  }

  if ((m = /Cannot read propert(?:y|ies) of (undefined|null) \(reading '([^']+)'\)/.exec(msg))) {
    return {
      buildingId: id,
      title: 'Null dereference',
      what: `${fnLabel(id)} tried to read \`.${m[2]}\` from a value that was ${m[1]}.`,
      why: `Something upstream returned ${m[1]} (a missing field, a failed lookup, an absent argument) and the code assumed it always exists.`,
      fix: `Check the value before using it — \`value?.${m[2]} ?? fallback\`, or return early when it is missing.`,
      line,
      related: relatedTo(id)
    };
  }

  if (f.error.name === 'RangeError' && /call stack/i.test(msg)) {
    return {
      buildingId: id,
      title: 'Infinite recursion',
      what: `${fnLabel(id)} kept calling itself until the call stack overflowed.`,
      why: 'Either there is no base case, or the data loops back on itself (a cycle) so the base case is never reached.',
      fix: 'Add a base case and track visited items (a Set) when walking graphs or trees that may contain cycles.',
      line: run.report.functions.find((fn) => fn.id === id)?.line ?? line,
      related: relatedTo(id)
    };
  }

  if ((m = /(\S+) is not a function/.exec(msg))) {
    return {
      buildingId: id,
      title: 'Called a non-function',
      what: `${fnLabel(id)} called \`${m[1]}\`, but it is not a function.`,
      why: 'The name is misspelled, the import is wrong, or the value is undefined at that moment.',
      fix: 'Check what that name actually holds at runtime (typo, wrong export, or not yet initialised).',
      line,
      related: relatedTo(id)
    };
  }

  if ((m = /(\S+) is not defined/.exec(msg))) {
    return {
      buildingId: id,
      title: 'Missing variable',
      what: `${fnLabel(id)} uses \`${m[1]}\`, which does not exist in scope.`,
      why: 'A typo, a missing import, or a variable declared in a different scope.',
      fix: `Declare or import \`${m[1]}\`, or fix the spelling.`,
      line,
      related: relatedTo(id)
    };
  }

  if (f.error.name === 'ModuleUnavailable') {
    return {
      buildingId: id,
      title: 'Needs a module',
      what: msg,
      why: 'The browser sandbox runs a single self-contained snippet; it cannot install npm packages.',
      fix: 'Inline a small stub for the dependency, or scan the whole project through GitHub / ZIP (static autopsy).',
      line,
      related: []
    };
  }

  return {
    buildingId: id,
    title: `Uncaught ${f.error.name}`,
    what: `${fnLabel(id)} threw: “${msg}”.`,
    why: 'Nothing on the call path caught this error, so it propagated to the top and stopped the program.',
    fix: 'Handle the failing case where it happens, or catch the error at a level that can recover.',
    line,
    related: relatedTo(id)
  };
}

export function explainFinding(f: Finding, buildingId: string, related: Finding[]): Autopsy {
  return { buildingId, title: f.title, what: f.why, why: '', fix: f.fix, line: f.line, related };
}
