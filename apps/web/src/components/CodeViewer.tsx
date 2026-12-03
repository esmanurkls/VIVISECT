import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import { X } from 'lucide-react';
import { tokenizeLines } from '../engine/highlight';
import type { TokenKind } from '../engine/highlight';
import { useSettings } from '../settings';

export interface CodeViewerProps {
  /** Original, uninstrumented source (pasted text or scanned file content). */
  source: string;
  /** 1-based failing line (snippet autopsy line, or first error finding of a scanned file). Null or undefined: no highlight, start at line 1. */
  line?: number | null;
  /** File path or building name shown in the header. */
  title?: string;
  onClose: () => void;
}

/** Read-only, syntax-highlighted source viewer. Colors come from the active theme. */
export function CodeViewer({ source, line, title, onClose }: CodeViewerProps) {
  const { t, theme, reducedMotion } = useSettings();
  const lines = useMemo(() => tokenizeLines(source), [source]);
  const failingRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const failing =
    typeof line === 'number' && Number.isInteger(line) && line >= 1 && line <= lines.length ? line : null;

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    if (failing !== null && failingRef.current) {
      failingRef.current.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    } else if (scrollerRef.current) {
      scrollerRef.current.scrollTop = 0;
    }
  }, [failing, source, reducedMotion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const colorOf = (kind: TokenKind): string | undefined => {
    switch (kind) {
      case 'kw': return theme.accent;
      case 'str': return theme.healthy;
      case 'num': return theme.warning;
      case 'com': return undefined;
      default: return theme.keyLight;
    }
  };

  const gutterWidth = `${String(lines.length).length + 1}ch`;

  return (
    <div
      className="pointer-events-auto flex flex-col w-full max-w-3xl max-h-[70vh] rounded-lg border backdrop-blur-md shadow-[0_18px_60px_rgba(0,0,0,0.6)]"
      style={{ background: theme.sky, borderColor: theme.grid[0], color: theme.keyLight }}
      role="dialog"
      aria-label={t('viewer.title')}
    >
      <div className="flex items-center justify-between gap-3 px-3 py-2 border-b" style={{ borderColor: theme.grid[0] }}>
        <div className="min-w-0 font-mono text-[11px] tracking-widest truncate">
          <span style={{ color: theme.accent }}>{t('viewer.title')}</span>
          {title ? <span className="opacity-70"> · {title}</span> : null}
        </div>
        <button
          ref={closeRef}
          onClick={onClose}
          className="p-1 rounded opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ outlineColor: theme.accent }}
          aria-label={t('viewer.close')}
          title={t('viewer.close')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div
        ref={scrollerRef}
        className="overflow-auto flex-1 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        style={{ outlineColor: theme.accent }}
        role="region"
        aria-label={t('viewer.region')}
        tabIndex={0}
      >
        <pre className="font-mono text-[12.5px] leading-[1.6] m-0">
          {lines.map((toks, i) => {
            const n = i + 1;
            const isFailing = n === failing;
            const rowStyle: CSSProperties = isFailing
              ? {
                  background: `color-mix(in srgb, ${theme.error} 22%, transparent)`,
                  borderLeft: `3px solid ${theme.error}`
                }
              : { borderLeft: '3px solid transparent' };
            return (
              <div
                key={n}
                ref={isFailing ? failingRef : undefined}
                className="flex"
                style={rowStyle}
                aria-current={isFailing ? 'true' : undefined}
                aria-label={isFailing ? t('viewer.failingLine', { line: n }) : undefined}
              >
                <span
                  className="select-none text-right pr-3 pl-2 shrink-0 opacity-50"
                  style={{ minWidth: gutterWidth }}
                  aria-hidden="true"
                >
                  {n}
                </span>
                <code className="whitespace-pre pr-4">
                  {toks.length === 0
                    ? ' '
                    : toks.map((tok, k) => (
                        <span
                          key={k}
                          style={{ color: colorOf(tok.kind), opacity: tok.kind === 'com' ? 0.55 : undefined, fontStyle: tok.kind === 'com' ? 'italic' : undefined }}
                        >
                          {tok.text}
                        </span>
                      ))}
                </code>
              </div>
            );
          })}
        </pre>
      </div>
    </div>
  );
}
