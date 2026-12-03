import { useEffect, useRef } from 'react';

const LINE_H = 19;

interface CodeEditorProps {
  value: string;
  onChange: (v: string) => void;
  errorLine?: number | null;
  readOnly?: boolean;
}

/** Lightweight editor: line numbers, tab key, and a highlighted error line. */
export function CodeEditor({ value, onChange, errorLine, readOnly }: CodeEditorProps) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const hlRef = useRef<HTMLDivElement>(null);
  const lines = value.split('\n').length;

  const sync = () => {
    const top = taRef.current?.scrollTop ?? 0;
    if (gutterRef.current) gutterRef.current.style.transform = `translateY(${-top}px)`;
    if (hlRef.current) hlRef.current.style.transform = `translateY(${-top}px)`;
  };

  useEffect(() => {
    if (!errorLine || !taRef.current) return;
    const ta = taRef.current;
    const target = (errorLine - 1) * LINE_H - ta.clientHeight / 2;
    ta.scrollTop = Math.max(0, target);
    sync();
  }, [errorLine]);

  return (
    <div className="relative flex-1 min-h-0 rounded-md bg-[#0f1012] border border-[#2E3134] overflow-hidden font-mono text-[12px]">
      <div className="absolute inset-y-0 left-0 w-10 bg-[#131416] border-r border-[#202224] overflow-hidden">
        <div ref={gutterRef} className="pt-2.5">
          {Array.from({ length: lines }, (_, i) => (
            <div
              key={i}
              className={`pr-2 text-right ${errorLine === i + 1 ? 'text-[#FF6B42] font-bold' : 'text-[#4B5056]'}`}
              style={{ height: LINE_H, lineHeight: `${LINE_H}px` }}
            >
              {i + 1}
            </div>
          ))}
        </div>
      </div>
      {errorLine ? (
        <div className="absolute inset-0 left-10 overflow-hidden pointer-events-none">
          <div ref={hlRef} className="pt-2.5">
            <div style={{ height: (errorLine - 1) * LINE_H }} />
            <div className="bg-[#D64218]/20 border-l-2 border-[#D64218]" style={{ height: LINE_H }} />
          </div>
        </div>
      ) : null}
      <textarea
        ref={taRef}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        onScroll={sync}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const ta = e.currentTarget;
            const { selectionStart: s, selectionEnd: en } = ta;
            const next = value.slice(0, s) + '  ' + value.slice(en);
            onChange(next);
            requestAnimationFrame(() => ta.setSelectionRange(s + 2, s + 2));
          }
        }}
        className="absolute inset-0 left-10 w-[calc(100%-2.5rem)] h-full resize-none bg-transparent text-[#F2EFE9] caret-[var(--vv-accent)] pl-3 pr-3 pt-2.5 outline-none whitespace-pre overflow-auto"
        style={{ lineHeight: `${LINE_H}px`, tabSize: 2 }}
      />
    </div>
  );
}
