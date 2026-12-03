import { useId, useState } from 'react';
import { useSettings } from '../settings';
import type { StringKey } from '../i18n';

export interface LegendOverlayProps {
  /** True for static-analysis scan runs: uses scan wording and shows the scan note. */
  isScan?: boolean;
  /** Initial open state. Hidden by default. */
  defaultOpen?: boolean;
  /** Optional controlled open state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

type LegendKind = 'unbuilt' | 'building' | 'ok' | 'risk' | 'fell' | 'rebuilt';

const ROWS: { kind: LegendKind; label: StringKey; scanLabel: StringKey }[] = [
  { kind: 'unbuilt', label: 'legend.unbuilt', scanLabel: 'legend.unbuilt' },
  { kind: 'building', label: 'legend.building', scanLabel: 'legend.building' },
  { kind: 'ok', label: 'legend.ok', scanLabel: 'state.scan.healthy' },
  { kind: 'risk', label: 'legend.risk', scanLabel: 'state.scan.risky' },
  { kind: 'fell', label: 'legend.fell', scanLabel: 'state.scan.collapsed' },
  { kind: 'rebuilt', label: 'legend.rebuilt', scanLabel: 'legend.rebuilt' }
];

interface ShapeColors {
  healthy: string;
  healed: string;
  warning: string;
  error: string;
  accent: string;
}

/** Shapes mirror the CodeBuilding beacons: sphere, pyramid, crossed bars, halo torus. */
function Shape({ kind, c }: { kind: LegendKind; c: ShapeColors }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;
  switch (kind) {
    case 'unbuilt':
      return (
        <svg {...common}>
          <rect x="5" y="5" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.5" opacity="0.7" />
        </svg>
      );
    case 'building':
      return (
        <svg {...common}>
          <rect x="5" y="5" width="14" height="14" fill="none" stroke={c.accent} strokeWidth="1.6" />
          <path d="M5 12h14M12 5v14M5 5l14 14" stroke={c.accent} strokeWidth="1.2" fill="none" />
        </svg>
      );
    case 'ok':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="6.5" fill={c.healthy} />
        </svg>
      );
    case 'risk':
      return (
        <svg {...common}>
          <path d="M12 4.5L20 19H4z" fill={c.warning} />
        </svg>
      );
    case 'fell':
      return (
        <svg {...common}>
          <path d="M5 5l14 14M19 5L5 19" stroke={c.error} strokeWidth="3.2" strokeLinecap="square" fill="none" />
        </svg>
      );
    case 'rebuilt':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4.8" fill={c.healed} />
          <circle cx="12" cy="12" r="9" fill="none" stroke={c.healed} strokeWidth="1.8" />
        </svg>
      );
  }
}

export function LegendOverlay({ isScan = false, defaultOpen = false, open, onOpenChange, className }: LegendOverlayProps) {
  const { theme, t, reducedMotion } = useSettings();
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const panelId = useId();

  const toggle = () => {
    const next = !isOpen;
    if (open === undefined) setInner(next);
    onOpenChange?.(next);
  };

  const colors: ShapeColors = {
    healthy: theme.healthy,
    healed: theme.healed,
    warning: theme.warning,
    error: theme.error,
    accent: theme.accent
  };
  const transition = reducedMotion ? 'none' : 'border-color 150ms, color 150ms';

  return (
    <div className={`flex flex-col items-start gap-2 font-mono text-[11px] ${className ?? ''}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={t('legend.toggle')}
        title={t('legend.toggle')}
        className="px-2.5 py-1.5 rounded border border-current/40 bg-black/70 text-inherit focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        style={{ transition, ['--tw-ring-color' as string]: theme.accent }}
      >
        {t('legend.title')}
      </button>
      <div
        id={panelId}
        role="region"
        aria-label={t('legend.title')}
        hidden={!isOpen}
        className="rounded border border-current/30 bg-black/80 p-3 backdrop-blur-md"
      >
        {isOpen && (
          <>
            <h3 className="mb-2 uppercase tracking-wider text-[10px] opacity-80">{t('legend.title')}</h3>
            <ul className="flex flex-col gap-1.5 m-0 p-0 list-none">
              {ROWS.map((r) => (
                <li key={r.kind} className="flex items-center gap-2" data-legend={r.kind}>
                  <Shape kind={r.kind} c={colors} />
                  <span>{t(isScan ? r.scanLabel : r.label)}</span>
                </li>
              ))}
            </ul>
            {isScan && <p className="mt-2 mb-0 max-w-[260px] text-[10px] opacity-80">{t('legend.scanNote')}</p>}
          </>
        )}
      </div>
    </div>
  );
}

export default LegendOverlay;
