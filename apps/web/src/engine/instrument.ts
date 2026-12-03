import { walkBody, type AnyNode, type ParsedProgram } from './parse';

interface Edit {
  pos: number;
  text: string;
  closer: boolean;
  depth: number;
}

/** Emits a string literal with no raw line break (U+2028/U+2029 and \n, \r are escaped). */
function idLiteral(id: string): string {
  return JSON.stringify(id).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/**
 * Inserts tracing hooks without adding newlines, so runtime line numbers still match the source:
 *  - every named function reports enter / throw / exit
 *  - every loop body gets a watchdog tick that throws if the loop spins without pause
 */
export function instrument(p: ParsedProgram): string {
  const edits: Edit[] = [];
  const depthOf = (start: number, end: number) =>
    p.functions.filter((f) => f.start <= start && end <= f.end).length;

  for (const fn of p.functions) {
    const id = idLiteral(fn.id);
    const body = fn.node.body as AnyNode;
    const depth = depthOf(fn.start, fn.end);
    const open = `__vv.enter(${id});try{`;
    const close = `}catch(__vvE){__vv.fail(${id},__vvE);throw __vvE}finally{__vv.exit(${id})}`;
    if (body.type === 'BlockStatement') {
      edits.push({ pos: body.start + 1, text: open, closer: false, depth });
      edits.push({ pos: body.end - 1, text: close, closer: true, depth });
    } else {
      // Expression body: include wrapping parens, e.g. `() => ({ a: 1 })`
      let s = body.start;
      let e = body.end;
      const arrow = p.code.lastIndexOf('=>', body.start);
      const between = p.code.slice(arrow + 2, body.start);
      const parens = (between.match(/\(/g) ?? []).length;
      if (arrow >= 0 && parens > 0) {
        s = arrow + 2;
        let closed = 0;
        while (closed < parens && e < p.code.length) {
          if (p.code[e] === ')') closed++;
          e++;
        }
      }
      edits.push({ pos: s, text: `{${open}return (`, closer: false, depth });
      edits.push({ pos: e, text: `)${close}}`, closer: true, depth });
    }
  }

  walkBody(
    p.ast,
    (n) => {
      if (!/^(While|DoWhile|For|ForIn|ForOf)Statement$/.test(n.type)) return;
      const line = p.lineOf(n.start);
      const body = n.body as AnyNode;
      const depth = 100 + depthOf(n.start, n.end);
      if (body.type === 'BlockStatement') {
        edits.push({ pos: body.start + 1, text: `__vv.loop(${line});`, closer: false, depth });
      } else {
        edits.push({ pos: body.start, text: `{__vv.loop(${line});`, closer: false, depth });
        edits.push({ pos: body.end, text: `}`, closer: true, depth });
      }
    },
    true
  );

  edits.sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    if (a.closer !== b.closer) return a.closer ? -1 : 1;
    return a.closer ? b.depth - a.depth : a.depth - b.depth;
  });

  let out = '';
  let cursor = 0;
  for (const e of edits) {
    out += p.code.slice(cursor, e.pos) + e.text;
    cursor = e.pos;
  }
  out += p.code.slice(cursor);
  return out;
}
