import { parse, type Node, type Comment } from 'acorn';
import { ancestor } from 'acorn-walk';
import { transform, type Transform } from 'sucrase';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type AnyNode = Node & Record<string, any>;

export interface FnInfo {
  id: string;
  name: string;
  node: AnyNode;
  start: number;
  end: number;
  line: number;
  endLine: number;
  loc: number;
  isAsync: boolean;
  complexity: number;
}

export interface ParsedProgram {
  code: string; // transformed JS (line numbers preserved by sucrase)
  ast: AnyNode;
  comments: Comment[];
  functions: FnInfo[];
  lineOf: (pos: number) => number;
}

export function transformsFor(path: string, forRun: boolean): Transform[] {
  const lower = path.toLowerCase();
  const t: Transform[] = [];
  if (/\.(tsx?|mts|cts)$/.test(lower) || forRun) t.push('typescript');
  if (/\.(jsx|tsx|js|mjs)$/.test(lower) && !forRun) t.push('jsx');
  if (forRun) t.push('imports');
  return t;
}

export function toJs(source: string, path: string, forRun = false): string {
  const attempts: Transform[][] = [transformsFor(path, forRun)];
  if (!forRun) attempts.push(['typescript'], []);
  let lastErr: unknown;
  for (const transforms of attempts) {
    try {
      if (transforms.length === 0) return source;
      return transform(source, { transforms, disableESTransforms: true, production: true }).code;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

function lineIndex(code: string) {
  const starts = [0];
  for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) starts.push(i + 1);
  return (pos: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

function keyName(key: AnyNode | undefined): string | null {
  if (!key) return null;
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'PrivateIdentifier') return `#${key.name}`;
  if (key.type === 'Literal') return String(key.value);
  return null;
}

/** Same naming rules are used for buildings and for runtime instrumentation, so ids line up. */
export function functionName(node: AnyNode, ancestors: AnyNode[]): string | null {
  const parent = ancestors[ancestors.length - 2];
  if (node.type === 'FunctionDeclaration' && node.id) return node.id.name;
  if (node.type === 'FunctionExpression' && node.id && parent?.type !== 'MethodDefinition') return node.id.name;
  if (!parent) return null;
  if (parent.type === 'VariableDeclarator' && parent.id?.type === 'Identifier') return parent.id.name;
  if (parent.type === 'AssignmentExpression' && parent.right === node) {
    const l = parent.left;
    if (l.type === 'Identifier') return l.name;
    if (l.type === 'MemberExpression' && !l.computed) {
      const obj = l.object.type === 'Identifier' ? l.object.name : l.object.type === 'ThisExpression' ? 'this' : null;
      return obj ? `${obj}.${keyName(l.property)}` : keyName(l.property);
    }
  }
  if ((parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition' || parent.type === 'Property') && parent.value === node) {
    const k = keyName(parent.key);
    if (!k) return null;
    const cls = [...ancestors].reverse().find((a) => a.type === 'ClassDeclaration' || a.type === 'ClassExpression');
    const clsName = cls?.id?.name;
    if (parent.type === 'MethodDefinition' && parent.kind === 'constructor') return clsName ? `${clsName}.constructor` : 'constructor';
    return clsName ? `${clsName}.${k}` : k;
  }
  return null;
}

const BRANCH_TYPES = new Set([
  'IfStatement',
  'ConditionalExpression',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'CatchClause',
  'SwitchCase'
]);

export function complexityOf(fn: AnyNode): number {
  let c = 1;
  const visit = (n: AnyNode, isRoot: boolean) => {
    if (!n || typeof n.type !== 'string') return;
    if (!isRoot && /Function/.test(n.type)) return;
    if (BRANCH_TYPES.has(n.type) && !(n.type === 'SwitchCase' && !n.test)) c++;
    if (n.type === 'LogicalExpression' && (n.operator === '&&' || n.operator === '||' || n.operator === '??')) c++;
    for (const key of Object.keys(n)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
      const v = n[key];
      if (Array.isArray(v)) v.forEach((x) => x && typeof x.type === 'string' && visit(x, false));
      else if (v && typeof v.type === 'string') visit(v, false);
    }
  };
  visit(fn, true);
  return c;
}

export function parseProgram(source: string, path: string, forRun = false): ParsedProgram {
  const code = toJs(source, path, forRun);
  const comments: Comment[] = [];
  const opts = {
    ecmaVersion: 'latest' as const,
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    allowHashBang: true,
    allowImportExportEverywhere: true,
    onComment: comments
  };
  let ast: AnyNode;
  try {
    ast = parse(code, { ...opts, sourceType: 'module' }) as AnyNode;
  } catch {
    comments.length = 0;
    ast = parse(code, { ...opts, sourceType: 'script' }) as AnyNode;
  }
  const lineOf = lineIndex(code);
  const functions: FnInfo[] = [];
  const seen = new Map<string, number>();
  const onFn = (node: AnyNode, _st: unknown, ancestors: AnyNode[]) => {
    const name = functionName(node, ancestors);
    if (!name) return;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    const id = n === 1 ? name : `${name}#${n}`;
    const line = lineOf(node.start);
    const endLine = lineOf(node.end);
    functions.push({
      id,
      name,
      node,
      start: node.start,
      end: node.end,
      line,
      endLine,
      loc: endLine - line + 1,
      isAsync: Boolean(node.async),
      complexity: complexityOf(node)
    });
  };
  ancestor(ast as any, {
    FunctionDeclaration: onFn as any,
    FunctionExpression: onFn as any,
    ArrowFunctionExpression: onFn as any
  });
  functions.sort((a, b) => a.start - b.start);
  return { code, ast, comments, functions, lineOf };
}

/** Walk every descendant without crossing into nested functions (unless includeNested). */
export function walkBody(root: AnyNode, cb: (n: AnyNode, parents: AnyNode[]) => void, includeNested = false) {
  const stack: AnyNode[] = [];
  const visit = (n: AnyNode, isRoot: boolean) => {
    if (!n || typeof n.type !== 'string') return;
    if (!isRoot && !includeNested && /Function/.test(n.type)) return;
    cb(n, stack);
    stack.push(n);
    for (const key of Object.keys(n)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
      const v = n[key];
      if (Array.isArray(v)) v.forEach((x) => x && typeof x.type === 'string' && visit(x, false));
      else if (v && typeof v.type === 'string') visit(v, false);
    }
    stack.pop();
  };
  visit(root, true);
}
