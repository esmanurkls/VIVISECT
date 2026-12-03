// Feature: cinematic-construction, Property 13: i18n parity
// **Validates: Requirements 12.9, 12.10**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DICT } from '../src/i18n';
import { RUNS } from './helpers';

const en = DICT.en as Record<string, string>;
const tr = DICT.tr as Record<string, string>;

const params = (s: string): string[] =>
  [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

describe('Property 13: i18n parity', () => {
  it('every en key exists in tr and the reverse', () => {
    const missingInTr = Object.keys(en).filter((k) => !(k in tr));
    const missingInEn = Object.keys(tr).filter((k) => !(k in en));
    expect({ missingInTr, missingInEn }).toEqual({ missingInTr: [], missingInEn: [] });
  });

  it('every value is a string', () => {
    const bad: string[] = [];
    for (const lang of ['en', 'tr'] as const)
      for (const [k, v] of Object.entries(DICT[lang]))
        if (typeof v !== 'string') bad.push(`${lang}:${k}`);
    expect(bad).toEqual([]);
  });

  it('{param} placeholder sets match for every key', () => {
    const mismatched = Object.keys(en)
      .filter((k) => k in tr)
      .filter((k) => params(en[k]).join(',') !== params(tr[k]).join(','))
      .map((k) => `${k}: en=[${params(en[k])}] tr=[${params(tr[k])}]`);
    expect(mismatched).toEqual([]);
  });

  it('sampled keys keep parity (fast-check)', () => {
    const keys = Object.keys(en);
    fc.assert(
      fc.property(fc.constantFrom(...keys), (k) => {
        expect(k in tr).toBe(true);
        expect(params(tr[k])).toEqual(params(en[k]));
      }),
      RUNS,
    );
  });
});
