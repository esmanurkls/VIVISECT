import { parseProgram, walkBody, type AnyNode, type FnInfo, type ParsedProgram } from './parse';

export type Severity = 'error' | 'warning' | 'info';

export interface Finding {
  rule: string;
  severity: Severity;
  /** Values the bilingual copy (copy.ts) needs to describe this finding. */
  params: Record<string, string>;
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
      params: { fn: fn.name, key: w.key },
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
            params: { msg },
            line: lineMatch ? Number(lineMatch[1]) : 1,
            fnId: null
          }
        ]
      }
    };
  }

  const findings: Finding[] = [];
  const fnIdAt = (pos: number) => enclosingFn(p, pos)?.id ?? null;
  const fnNameAt = (pos: number) => enclosingFn(p, pos)?.name ?? '';

  walkBody(
    p.ast,
    (n, parents) => {
      // Loops that can never exit
      if ((n.type === 'WhileStatement' || n.type === 'ForStatement' || n.type === 'DoWhileStatement') && isLiteralTrue(n.test) && !hasExit(n.body)) {
        findings.push({
          rule: 'infinite-loop',
          severity: 'error',
          params: { fn: fnNameAt(n.start) },
          line: p.lineOf(n.start),
          fnId: fnIdAt(n.start)
        });
      }
      // Swallowed errors
      if (n.type === 'CatchClause' && n.body.body.length === 0) {
        findings.push({
          rule: 'swallowed-error',
          severity: 'warning',
          params: {},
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
          params: {},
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
          params: {},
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
            params: { m },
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
        params: { fn: fn.name },
        line: fn.line,
        fnId: fn.id
      });
    }

    if (fn.complexity >= 15) {
      findings.push({
        rule: 'complexity',
        severity: fn.complexity >= 25 ? 'warning' : 'info',
        params: { fn: fn.name, n: String(fn.complexity) },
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
        params: { tag: m[1], note: m[2].trim() },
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
