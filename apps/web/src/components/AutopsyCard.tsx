import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Autopsy } from '../engine/explain';
import type { TraceEvent } from '../engine/run';
import { clampToViewport, type Box } from '../engine/anchor';
import { useSettings } from '../settings';

export interface AutopsyCardProps {
  autopsy: Autopsy;
  /** Building name shown above the title. */
  subject: string;
  tone: 'error' | 'warning' | 'info';
  /** Card center target in canvas pixels (from CardAnchor). */
  anchor: { x: number; y: number };
  /** Size of the container the card is positioned in. */
  viewport: Box;
  /** Text copied by "Fix with Kiro" (output of kiroPrompt()). */
  fixPrompt: string;
  /** True for GitHub/ZIP scans: scan wording, findings instead of trace events. */
  isScan?: boolean;
  /** Snippet runs: recorded trace events (the card filters to this building's enter/throw). */
  events?: TraceEvent[];
  /** Text of the failing source line, if known. */
  failingLineText?: string | null;
  /** Scans: findings of the file, already localized. */
  scanFindings?: Array<{ line: number; title: string }>;
  onGoToCode: () => void;
  onClose: () => void;
  /** Optional notifications. The card handles copy and the proof view itself. */
  onFixWithKiro?: (copied: boolean) => void;
  onProof?: (open: boolean) => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

const BTN =
  'rounded border border-white/20 px-2.5 py-1 font-mono text-[11px] tracking-wide text-white/90 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

/** Autopsy card anchored above a collapsed building. Presentational: data and callbacks come via props. */
export function AutopsyCard({
  autopsy,
  subject,
  tone,
  anchor,
  viewport,
  fixPrompt,
  isScan = false,
  events = [],
  failingLineText = null,
  scanFindings = [],
  onGoToCode,
  onClose,
  onFixWithKiro,
  onProof,
}: AutopsyCardProps) {
  const { t, theme } = useSettings();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Box>({ w: 320, h: 220 });
  const [proofOpen, setProofOpen] = useState(false);
  const [copy, setCopy] = useState<CopyState>('idle');

  const color = tone === 'error' ? theme.error : tone === 'warning' ? theme.warning : 'var(--vv-accent)';
  const focusStyle = { outlineColor: 'var(--vv-accent)' };

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
  }, []);

  useLayoutEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  // Reset transient state when the card shows a different building.
  useEffect(() => {
    setCopy('idle');
    setProofOpen(false);
  }, [autopsy.buildingId]);

  // The card sits above the anchor point: its bottom-center touches the anchor.
  const pos = clampToViewport({ x: anchor.x, y: anchor.y - size.h / 2 }, size, viewport);

  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(fixPrompt);
      setCopy('copied');
      onFixWithKiro?.(true);
    } catch {
      setCopy('failed');
      onFixWithKiro?.(false);
    }
  };

  const toggleProof = () => {
    const next = !proofOpen;
    setProofOpen(next);
    onProof?.(next);
  };

  const traceRows = events.filter(
    (e) => (e.k === 'enter' || e.k === 'throw') && (autopsy.buildingId === null || e.id === autopsy.buildingId),
  );
  const proofEmpty = isScan ? scanFindings.length === 0 : traceRows.length === 0 && !failingLineText;

  return (
    <>
      {/* Mounted with the card so the title is announced when it appears. */}
      <div aria-live="polite" role="status" className="sr-only">
        {t('card.announce', { title: autopsy.title })}
      </div>
      <div
        ref={ref}
        role="dialog"
        aria-label={autopsy.title}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        className="pointer-events-auto absolute z-20 w-[min(22rem,calc(100%-16px))] max-h-[calc(100%-16px)] overflow-y-auto rounded-lg border bg-black/85 p-3.5 text-white backdrop-blur-md shadow-[0_18px_60px_rgba(0,0,0,0.6)]"
        style={{ left: pos.x, top: pos.y, transform: 'translate(-50%, -50%)', borderColor: color }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[10px] tracking-widest truncate" style={{ color }}>
              {subject}
              {autopsy.line ? ` · ${t('card.line')} ${autopsy.line}` : ''}
            </div>
            <div className="font-display-tight text-xl leading-tight mt-0.5">{autopsy.title}</div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-white/60 hover:text-white focus-visible:outline focus-visible:outline-2"
            style={focusStyle}
            aria-label={t('card.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isScan && <div className="mt-1.5 font-mono text-[10px] text-white/60">{t('card.scanNote')}</div>}

        <div className="mt-3 space-y-2.5 text-[13px] leading-relaxed">
          <section aria-label={t('card.evidence')} className="border-l-2 pl-2" style={{ borderColor: color }}>
            <h3 className="font-mono text-[10px] tracking-widest text-white/60">{t('card.evidence')}</h3>
            <p className="text-white/90">{autopsy.what}</p>
          </section>
          {autopsy.why && (
            <section aria-label={t('card.cause')} className="border-l-2 border-dashed border-white/30 pl-2">
              <h3 className="font-mono text-[10px] tracking-widest text-white/60">{t('card.cause')}</h3>
              <p className="text-white/80">{autopsy.why}</p>
            </section>
          )}
          <section aria-label={t('card.fix')}>
            <h3 className="font-mono text-[10px] tracking-widest" style={{ color: theme.healed }}>
              {t('card.fix')}
            </h3>
            <p className="text-white/90">{autopsy.fix}</p>
          </section>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={onGoToCode} className={BTN} style={focusStyle}>
            {t('card.goToCode')}
          </button>
          <button onClick={doCopy} className={BTN} style={focusStyle}>
            {t('card.fixWithKiro')}
          </button>
          <button onClick={toggleProof} aria-expanded={proofOpen} className={BTN} style={focusStyle}>
            {t('card.proof')}
          </button>
          <span role="status" className="font-mono text-[11px]" style={{ color: copy === 'failed' ? theme.error : theme.healed }}>
            {copy === 'copied' ? t('card.copied') : copy === 'failed' ? t('card.copyFailed') : ''}
          </span>
        </div>

        {proofOpen && (
          <section aria-label={t('card.proofTitle')} className="mt-3 rounded border border-white/15 p-2 border-l-2" style={{ borderLeftColor: color }}>
            <h3 className="font-mono text-[10px] tracking-widest text-white/60">{t('card.proofTitle')}</h3>
            <div className="font-mono text-[10px] tracking-widest text-white/60 mt-1">{t('card.evidence')}</div>
            {isScan && <div className="font-mono text-[10px] text-white/50">{t('card.scanNote')}</div>}
            {proofEmpty ? (
              <p className="mt-1 text-[12px] text-white/70">{t('card.proofEmpty')}</p>
            ) : (
              <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-white/85">
                {isScan
                  ? scanFindings.map((f, i) => (
                      <li key={i}>
                        {t('card.line')} {f.line}: {f.title}
                      </li>
                    ))
                  : traceRows.map((e, i) => (
                      <li key={i} style={e.k === 'throw' ? { color: theme.error } : undefined}>
                        {e.k} {e.id} · {e.t}ms
                      </li>
                    ))}
                {!isScan && failingLineText && (
                  <li className="mt-1 whitespace-pre-wrap break-words text-white/90">
                    {autopsy.line ? `${t('card.line')} ${autopsy.line}: ` : ''}
                    {failingLineText}
                  </li>
                )}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}

export default AutopsyCard;
