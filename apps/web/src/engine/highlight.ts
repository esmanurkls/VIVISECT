// Small line-preserving JS/TS tokenizer for the Code_Viewer. Pure module.
// Scans the whole source once (so block comments and template literals can span
// lines), then splits tokens at '\n'. Concatenating the returned lines with '\n'
// gives back the input, and the line count equals source.split('\n').length.

export type TokenKind = 'kw' | 'str' | 'num' | 'com' | 'plain';
export interface Token { text: string; kind: TokenKind }

const KEYWORDS = new Set([
  'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'declare', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false',
  'finally', 'for', 'from', 'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof',
  'interface', 'let', 'new', 'null', 'of', 'private', 'protected', 'public', 'readonly', 'return',
  'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof',
  'undefined', 'var', 'void', 'while', 'with', 'yield',
]);

const IDENT = /[A-Za-z_$][\w$]*/y;
const NUMBER =
  /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)n?/y;

function matchAt(re: RegExp, s: string, i: number): string | null {
  re.lastIndex = i;
  const m = re.exec(s);
  return m ? m[0] : null;
}

/** End index (exclusive) of a quoted string starting at i. Single and double quoted strings stop at a newline. */
function stringEnd(s: string, i: number): number {
  const q = s[i];
  const multiline = q === '`';
  let j = i + 1;
  while (j < s.length) {
    const c = s[j];
    if (c === '\\') { j += 2; continue; }
    if (c === q) return j + 1;
    if (c === '\n' && !multiline) return j;
    j++;
  }
  return s.length;
}

function scan(s: string): Token[] {
  const out: Token[] = [];
  const push = (text: string, kind: TokenKind) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (kind === 'plain' && last && last.kind === 'plain') last.text += text;
    else out.push({ text, kind });
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const n = s[i + 1];
    if (c === '/' && n === '/') {
      let j = s.indexOf('\n', i);
      if (j < 0) j = s.length;
      push(s.slice(i, j), 'com');
      i = j;
    } else if (c === '/' && n === '*') {
      const k = s.indexOf('*/', i + 2);
      const j = k < 0 ? s.length : k + 2;
      push(s.slice(i, j), 'com');
      i = j;
    } else if (c === '"' || c === "'" || c === '`') {
      const j = Math.min(stringEnd(s, i), s.length);
      push(s.slice(i, j), 'str');
      i = j;
    } else if (/[A-Za-z_$]/.test(c)) {
      const w = matchAt(IDENT, s, i) as string;
      push(w, KEYWORDS.has(w) ? 'kw' : 'plain');
      i += w.length;
    } else if (/\d/.test(c) || (c === '.' && n !== undefined && /\d/.test(n))) {
      const w = matchAt(NUMBER, s, i);
      if (w) { push(w, 'num'); i += w.length; }
      else { push(c, 'plain'); i++; }
    } else {
      push(c, 'plain');
      i++;
    }
  }
  return out;
}

/** One token array per source line. Concatenating the lines with '\n' gives back the input. */
export function tokenizeLines(source: string): Token[][] {
  const lines: Token[][] = [[]];
  for (const tok of scan(source)) {
    const parts = tok.text.split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, kind: tok.kind });
    });
  }
  return lines;
}
