import { parseProgram, walkBody, type AnyNode, type FnInfo, type ParsedProgram } from './parse';

export type Severity = 'error' | 'warning' | 'info';

export interface Finding {
  rule: string;
  severity: Severity;
  title: string;
  why: string;
  fix: string;
  line: number;
  fnId: string | null;
}

export interface FnReport {
  id: string;
  name: string;
  line: number;
  endLine: number;
  loc: number;
  complexity: number;
  isAsync: boolean;
}

export interface FileReport {
  path: string;
  loc: number;
  functions: FnReport[];
  findings: Finding[];
  parseError?: string;
}

function src(p: ParsedProgram, n: AnyNode) {
  return p.code.slice(n.start, n.end).replace(/\s+/g, '');
}

function isLiteralTrue(n: AnyNode | null | undefined) {
  if (!n) return true; // for(;;)
  return n.type === 'Literal' && (n.value === true || n.value === 1);
}

function enclosingFn(p: ParsedProgram, pos: number): FnInfo | null {
  let best: FnInfo | null = null;
  for (const f of p.functions) {
    if (f.start <= pos && pos < f.end && (!best || f.start >= best.start)) best = f;
  }
  return best;
}

function hasExit(body: AnyNode) {
  let found = false;
  walkBody(body, (n) => {
    if (n.type === 'BreakStatement' || n.type === 'ReturnStatement' || n.type === 'ThrowStatement') found = true;
  });
  return found;
}

function localNames(fn: AnyNode): Set<string> {
  const names = new Set<string>();
  const addPattern = (pat: AnyNode | null) => {
    if (!pat) return;
    if (pat.type === 'Identifier') names.add(pat.name);
    else if (pat.type === 'ObjectPattern') pat.properties.forEach((pr: AnyNode) => addPattern(pr.value ?? pr.argument));
    else if (pat.type === 'ArrayPattern') pat.elements.forEach((el: AnyNode | null) => addPattern(el));
    else if (pat.type === 'RestElement') addPattern(pat.argument);
    else if (pat.type === 'AssignmentPattern') addPattern(pat.left);
  };
  fn.params?.forEach((pr: AnyNode) => addPattern(pr));
  walkBody(fn, (n) => {
    if (n.type === 'VariableDeclarator') addPattern(n.id);
    if (n.type === 'FunctionDeclaration' && n.id) names.add(n.id.name);
  });
  return names;
}

/** Read of shared state → await → write back from the stale read. */
function detectRace(p: ParsedProgram, fn: FnInfo, out: Finding[]) {
  if (!fn.isAsync) return;
  const awaits: number[] = [];
  const reads: Array<{ key: string; pos: number }> = [];
  const writes: Array<{ key: string; pos: number; line: number }> = [];
  const locals = localNames(fn.node);
  walkBody(fn.node, (n, parents) => {
    if (n.type === 'AwaitExpression') awaits.push(n.start);
    const parent = parents[parents.length - 1];
    const isWriteTarget =
      parent &&
      ((parent.type === 'AssignmentExpression' && parent.left === n) || (parent.type === 'UpdateExpression' && parent.argument === n));
    if (n.type === 'MemberExpression' && !isWriteTarget) reads.push({ key: src(p, n), pos: n.start });
    if (n.type === 'Identifier' && !isWriteTarget && !locals.has(n.name)) reads.push({ key: n.name, pos: n.start });
    if (n.type === 'AssignmentExpression' && n.operator === '=') {
      const l = n.left;
      if (l.type === 'MemberExpression' || (l.type === 'Identifier' && !locals.has(l.name))) {
        writes.push({ key: src(p, l), pos: n.start, line: p.lineOf(n.start) });
      }
    }
  });
  const flagged = new Set<string>();
  for (const w of writes) {
    if (flagged.has(w.key)) continue;
    const read = reads.find((r) => r.key === w.key && r.pos < w.pos && awaits.some((a) => a > r.pos && a < w.pos));
    if (!read) continue;
    flagged.add(w.key);
    out.push({
      rule: 'race-rmw',
      severity: 'error',
      title: 'Race condition: read → await → write',
      why: `${fn.name} reads \`${w.key}\`, then awaits, then writes it back. While it waits, another call can change \`${w.key}\` — the write silently overwrites it with a stale value.`,
      fix: `Update \`${w.key}\` atomically before the await (e.g. reserve/decrement first, roll back on failure) or guard the section with a lock keyed by the resource.`,
      line: w.line,
      fnId: fn.id
    });
  }
}

export function analyzeSource(source: string, path: string, forRun = false): { report: FileReport; program: ParsedProgram | null } {
  const loc = source.split('\n').filter((l) => l.trim().length > 0).length;
  let p: ParsedProgram;
  try {
    p = parseProgram(source, path, forRun);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const lineMatch = /\((\d+):(\d+)\)/.exec(msg);
    return {
      program: null,
      report: {
        path,
        loc,
        functions: [],
        parseError: msg,
        findings: [
          {
            rule: 'syntax',
            severity: 'error',
            title: 'Does not parse',
            why: `The parser stopped: ${msg}. Nothing in this file can run until the syntax is fixed.`,
            fix: 'Fix the syntax error at the marked line (missing bracket, stray character or unsupported syntax).',
            line: lineMatch ? Number(lineMatch[1]) : 1,
            fnId: null
          }
        ]
      }
    };
  }

  const findings: Finding[] = [];
  const fnIdAt = (pos: number) => enclosingFn(p, pos)?.id ?? null;
  const fnNameAt = (pos: number) => enclosingFn(p, pos)?.name ?? 'top-level code';

  walkBody(
    p.ast,
    (n, parents) => {
      // Loops that can never exit
      if ((n.type === 'WhileStatement' || n.type === 'ForStatement' || n.type === 'DoWhileStatement') && isLiteralTrue(n.test) && !hasExit(n.body)) {
        findings.push({
          rule: 'infinite-loop',
          severity: 'error',
          title: 'Loop with no way out',
          why: `This loop's condition is always true and its body has no break, return or throw, so ${fnNameAt(n.start)} never finishes and freezes the thread.`,
          fix: 'Give the loop a real exit: a condition that changes, a max-attempt counter, or a break.',
          line: p.lineOf(n.start),
          fnId: fnIdAt(n.start)
        });
      }
      // Swallowed errors
      if (n.type === 'CatchClause' && n.body.body.length === 0) {
        findings.push({
          rule: 'swallowed-error',
          severity: 'warning',
          title: 'Error swallowed silently',
          why: 'This catch block is empty: if something fails here, the program continues in a broken state and nobody ever hears about it.',
          fix: 'Log the error, rethrow it, or return an explicit failure value.',
          line: p.lineOf(n.start),
          fnId: fnIdAt(n.start)
        });
      }
      // eval / new Function
      if (
        (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'eval') ||
        (n.type === 'NewExpression' && n.callee.type === 'Identifier' && n.callee.name === 'Function')
      ) {
        findings.push({
          rule: 'unsafe-eval',
          severity: 'warning',
          title: 'Runs strings as code',
          why: 'eval / new Function executes arbitrary text. If any part of that string comes from input, it is a code-injection hole.',
          fix: 'Replace with explicit logic (lookup tables, JSON.parse for data).',
          line: p.lineOf(n.start),
          fnId: fnIdAt(n.start)
        });
      }
      // JSON.parse outside try
      if (
        n.type === 'CallExpression' &&
        n.callee.type === 'MemberExpression' &&
        n.callee.object.type === 'Identifier' &&
        n.callee.object.name === 'JSON' &&
        n.callee.property.name === 'parse' &&
        !parents.some((a) => a.type === 'TryStatement')
      ) {
        findings.push({
          rule: 'unguarded-parse',
          severity: 'warning',
          title: 'JSON.parse can throw',
          why: 'Malformed input makes JSON.parse throw, and there is no try/catch around it — one bad payload crashes the caller.',
          fix: 'Wrap it in try/catch and handle invalid input explicitly.',
          line: p.lineOf(n.start),
          fnId: fnIdAt(n.start)
        });
      }
      // .find(...).prop / querySelector(...).prop
      if (n.type === 'MemberExpression' && n.object.type === 'CallExpression' && !n.optional) {
        const callee = n.object.callee;
        const m = callee.type === 'MemberExpression' ? callee.property.name : null;
        if (m && ['find', 'querySelector', 'getElementById', 'match', 'exec'].includes(m)) {
          findings.push({
            rule: 'maybe-undefined',
            severity: 'warning',
            title: `${m}() result used without a check`,
            why: `${m}() returns undefined/null when nothing matches, and the result is dereferenced immediately — that is a TypeError waiting for the first miss.`,
            fix: `Store the result, check it (or use \`?.\`), and handle the "not found" case.`,
            line: p.lineOf(n.start),
            fnId: fnIdAt(n.start)
          });
        }
      }
    },
    true
  );

  for (const fn of p.functions) {
    detectRace(p, fn, findings);

    // Recursion with no branch at all → no base case
    let selfCall = false;
    let branches = false;
    walkBody(fn.node, (n) => {
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === fn.name) selfCall = true;
      if (/^(IfStatement|ConditionalExpression|LogicalExpression|SwitchStatement|For(?:In|Of)?Statement|WhileStatement|DoWhileStatement)$/.test(n.type)) branches = true;
    });
    if (selfCall && !branches) {
      findings.push({
        rule: 'no-base-case',
        severity: 'error',
        title: 'Recursion without a base case',
        why: `${fn.name} always calls itself and never decides to stop, so the call stack grows until it overflows.`,
        fix: 'Add a condition that returns without recursing (and make sure each call moves toward it).',
        line: fn.line,
        fnId: fn.id
      });
    }

    if (fn.complexity >= 15) {
      findings.push({
        rule: 'complexity',
        severity: fn.complexity >= 25 ? 'warning' : 'info',
        title: `Shaky foundation (complexity ${fn.complexity})`,
        why: `${fn.name} has ${fn.complexity} decision paths. Bugs hide in branches nobody tests.`,
        fix: 'Split it into smaller functions with one job each and cover the branches with tests.',
        line: fn.line,
        fnId: fn.id
      });
    }
  }

  for (const c of p.comments) {
    const m = /\b(TODO|FIXME|HACK|XXX)\b[:\s]*(.{0,80})/.exec(c.value);
    if (m) {
      findings.push({
        rule: 'ghost-note',
        severity: 'info',
        title: `${m[1]} left behind`,
        why: m[2].trim() ? `“${m[2].trim()}”` : 'An unfinished note in the code.',
        fix: 'Resolve it or turn it into a tracked issue.',
        line: p.lineOf(c.start),
        fnId: fnIdAt(c.start)
      });
    }
  }

  findings.sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || a.line - b.line);

  return {
    program: p,
    report: {
      path,
      loc,
      findings,
      functions: p.functions.map((f) => ({
        id: f.id,
        name: f.name,
        line: f.line,
        endLine: f.endLine,
        loc: f.loc,
        complexity: f.complexity,
        isAsync: f.isAsync
      }))
    }
  };
}

export function sevRank(s: Severity) {
  return s === 'error' ? 0 : s === 'warning' ? 1 : 2;
}

export function worstSeverity(findings: Finding[]): Severity | null {
  if (findings.some((f) => f.severity === 'error')) return 'error';
  if (findings.some((f) => f.severity === 'warning')) return 'warning';
  if (findings.length) return 'info';
  return null;
}
