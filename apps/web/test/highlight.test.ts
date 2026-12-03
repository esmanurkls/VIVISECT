import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { tokenizeLines } from '../src/engine/highlight';
import { RUNS } from './helpers';

const rejoin = (src: string) =>
  tokenizeLines(src).map((line) => line.map((t) => t.text).join('')).join('\n');

describe('tokenizeLines', () => {
  it('line count equals source.split("\\n").length', () => {
    for (const src of ['', '\n', 'a', 'a\nb', 'a\n\n\nb\n', 'const x = 1;\nlet y = 2;']) {
      expect(tokenizeLines(src).length).toBe(src.split('\n').length);
    }
  });

  it('joined tokens equal the source', () => {
    const src = 'const a = "x"; // note\nfunction f() { return 42 }\n';
    expect(rejoin(src)).toBe(src);
  });

  it('classifies keywords, strings, numbers and comments', () => {
    const [line] = tokenizeLines('return "a" + 12; // hi');
    const kinds = Object.fromEntries(line.map((t) => [t.text, t.kind]));
    expect(kinds['return']).toBe('kw');
    expect(kinds['"a"']).toBe('str');
    expect(kinds['12']).toBe('num');
    expect(kinds['// hi']).toBe('com');
  });

  it('multi-line block comment stays "com" on every line', () => {
    const src = 'a\n/* one\n two\n three */ b';
    const lines = tokenizeLines(src);
    expect(lines.length).toBe(4);
    expect(lines[1].every((t) => t.kind === 'com')).toBe(true);
    expect(lines[2].every((t) => t.kind === 'com')).toBe(true);
    expect(lines[3][0]).toEqual({ text: ' three */', kind: 'com' });
    expect(lines[3][lines[3].length - 1].kind).toBe('plain');
    expect(rejoin(src)).toBe(src);
  });

  it('multi-line template literal stays "str" on every line', () => {
    const src = 'const s = `line1\nline2 if\nline3`;\nx';
    const lines = tokenizeLines(src);
    expect(lines.length).toBe(4);
    expect(lines[1]).toEqual([{ text: 'line2 if', kind: 'str' }]);
    expect(lines[2][0]).toEqual({ text: 'line3`', kind: 'str' });
    expect(rejoin(src)).toBe(src);
  });

  it('unterminated comment and template run to the end', () => {
    for (const src of ['/* open\nstill', '`open\nstill']) {
      expect(tokenizeLines(src).length).toBe(2);
      expect(rejoin(src)).toBe(src);
    }
  });

  it('holds for arbitrary text', () => {
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom('a', 'if', '1', '"', "'", '`', '/', '*', '\\', '\n', ' ', '.', '$') } as never), (src) => {
        const s = Array.isArray(src) ? (src as string[]).join('') : (src as string);
        expect(tokenizeLines(s).length).toBe(s.split('\n').length);
        expect(rejoin(s)).toBe(s);
      }),
      RUNS,
    );
  });
});
