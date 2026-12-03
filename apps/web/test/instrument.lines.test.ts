import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parse } from 'acorn';
import { parseProgram } from '../src/engine/parse';
import { instrument } from '../src/engine/instrument';
import { RUNS } from './helpers';

/** Characters that stress the id literal: quotes, backslashes, U+2028 / U+2029. */
const arbWeirdKey = fc
  .array(fc.constantFrom('a', 'b', 'Z', '_', '"', "'", '\\', '\u2028', '\u2029', ' ', '$'), { minLength: 1, maxLength: 8 })
  .map((cs) => cs.join(''));

/** A valid JS string literal for any string (JSON, plus raw U+2028/9 which ES2019 allows in strings). */
const lit = (s: string) => JSON.stringify(s);

// Each `@` is replaced by a unique number in `arbProgram`, so generated declarations never collide.
const arbIdent = fc.constantFrom('f@', 'g@', 'run@', 'handle@', 'make@', 'k@');

const indent = (s: string) => s.split('\n').map((l) => '  ' + l).join('\n');
const block = (stmts: string[]) => (stmts.length ? '\n' + stmts.map(indent).join('\n') + '\n' : '\n');

const arbStmts = (depth: number): fc.Arbitrary<string[]> => fc.array(arbStmt(depth), { minLength: 0, maxLength: 3 });

function arbStmt(depth: number): fc.Arbitrary<string> {
  const leaf = fc.constantFrom('x = x + 1;', 'x++;', 'const q@ = [1,\n  2,\n  3];', 'void 0;');
  if (depth <= 0) return leaf;
  const body = arbStmts(depth - 1);
  return fc.oneof(
    { weight: 2, arbitrary: leaf },
    fc.tuple(arbIdent, body).map(([n, b]) => `function ${n}(a) {${block(b)}}`),
    fc.tuple(arbIdent, body).map(([n, b]) => `async function ${n}(a) {${block(b)}}`),
    fc.tuple(arbIdent, body).map(([n, b]) => `const ${n} = async (a) => {${block(b)}};`),
    fc.tuple(arbIdent, body).map(([n, b]) => `const ${n} = function (a) {${block(b)}};`),
    arbIdent.map((n) => `const ${n} = (a) => a + 1;`),
    arbIdent.map((n) => `const ${n} = (a) =>\n  ({ v: a,\n  w: 2 });`),
    arbIdent.map((n) => `const ${n} = (a) =>\n  (a);`),
    fc.tuple(arbIdent, arbIdent, body, arbWeirdKey, body).map(
      ([c, m, b1, k, b2]) => `class ${c} {\n  ${m}() {${block(b1)}  }\n  static async ${lit(k)}() {${block(b2)}  }\n  get g() {${block([])}  }\n}`
    ),
    fc.tuple(arbIdent, arbWeirdKey, body, body).map(
      ([o, k, b1, b2]) => `const ${o} = {\n  ${lit(k)}: function () {${block(b1)}  },\n  [${lit(k)}]: 1,\n  m() {${block(b2)}  }\n};`
    ),
    body.map((b) => `if (x) {${block(b)}} else {\n  x = 0;\n}`),
    body.map((b) => `for (let i = 0; i < 2; i++) {${block(b)}}`),
    body.map((b) => `for (const k of []) {${block(b)}}`),
    body.map((b) => `while (false) {${block(b)}}`),
    body.map((b) => `do {${block(b)}} while (false);`),
    arbIdent.map(() => `for (const k in {}) k;`),
    arbIdent.map(() => `while (false)\n  x++;`),
    arbIdent.map(() => `for (;;) break;`)
  );
}

/** A program is a list of top-level statements joined by newlines (with `let x = 0;` first). */
const arbProgram = fc
  .array(arbStmt(3), { minLength: 1, maxLength: 6 })
  .map((stmts) => {
    let n = 0;
    return ['let x = 0;', ...stmts].join('\n').replace(/@/g, () => String(n++));
  });

const OPTS = {
  ecmaVersion: 'latest' as const,
  allowAwaitOutsideFunction: true,
  allowReturnOutsideFunction: true,
  allowHashBang: true,
  allowImportExportEverywhere: true,
  locations: true
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function topLevelLines(code: string): Array<[number, number]> {
  let ast: any;
  try {
    ast = parse(code, { ...OPTS, sourceType: 'module' });
  } catch {
    ast = parse(code, { ...OPTS, sourceType: 'script' });
  }
  return ast.body.map((n: any) => [n.loc.start.line, n.loc.end.line] as [number, number]);
}

const count = (s: string) => s.split('\n').length;

describe('instrument() line preservation', () => {
  // Feature: cinematic-construction, Property 5: Instrumentation preserves line count
  // Validates: Requirements 10.1, 10.2, 10.3
  it('keeps line count and every top-level statement on its original lines', () => {
    fc.assert(
      fc.property(arbProgram, (src) => {
        const p = parseProgram(src, 'prog.js');
        expect(count(p.code)).toBe(count(src));
        const out = instrument(p);
        expect(count(out)).toBe(count(src));
        expect(topLevelLines(out)).toEqual(topLevelLines(p.code));
      }),
      RUNS
    );
  });

  it('generator exercises line separators in ids', () => {
    const src = 'const o = {\n  "a\u2028b\\"\\\\": function () {\n    x++;\n  }\n};';
    const p = parseProgram(src, 'prog.js');
    expect(p.functions.length).toBe(1);
    expect(count(instrument(p))).toBe(count(src));
  });
});
