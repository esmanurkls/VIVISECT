import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Code2, Github, FileArchive, FlaskConical, PanelTopOpen } from 'lucide-react';
import { useSettings } from '../settings';
import type { StringKey } from '../i18n';

export type InputTab = 'paste' | 'github' | 'zip' | 'samples';

export const INPUT_TABS: readonly InputTab[] = ['paste', 'github', 'zip', 'samples'];

const TAB_KEY: Record<InputTab, StringKey> = {
  paste: 'panel.tab.paste',
  github: 'panel.tab.github',
  zip: 'panel.tab.zip',
  samples: 'panel.tab.samples'
};

const TAB_ICON: Record<InputTab, typeof Code2> = {
  paste: Code2,
  github: Github,
  zip: FileArchive,
  samples: FlaskConical
};

export interface InputPanelProps {
  collapsed: boolean;
  activeTab: InputTab;
  onTabChange: (tab: InputTab) => void;
  /** Called when the user collapses (Esc) or reopens the panel. */
  onCollapsedChange: (collapsed: boolean) => void;
  /** Content for each tab. All four stay mounted so text state survives tab switches and collapse. */
  content: Record<InputTab, ReactNode>;
}

const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[var(--vv-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-black/60';

function WebCorner({ flip }: { flip?: boolean }) {
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 64 64"
      aria-hidden
      className={`absolute top-0 ${flip ? 'right-0 -scale-x-100' : 'left-0'} opacity-40 pointer-events-none`}
      data-testid="panel-spider-decor"
    >
      <g stroke="currentColor" strokeWidth="0.8" fill="none">
        <path d="M0 0 L64 0 M0 0 L0 64 M0 0 L46 46 M0 0 L58 24 M0 0 L24 58" />
        <path d="M14 0 Q12 12 0 14 M30 0 Q26 26 0 30 M46 0 Q40 40 0 46" />
      </g>
    </svg>
  );
}

export function InputPanel({ collapsed, activeTab, onTabChange, onCollapsedChange, content }: InputPanelProps) {
  const { theme, spiders, reducedMotion, t } = useSettings();
  const tabRefs = useRef<Record<InputTab, HTMLButtonElement | null>>({ paste: null, github: null, zip: null, samples: null });
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const wasCollapsed = useRef(collapsed);

  // Move focus to the reopen button after collapse and back into the tablist after reopen.
  useEffect(() => {
    if (wasCollapsed.current === collapsed) return;
    wasCollapsed.current = collapsed;
    if (collapsed) {
      if (document.activeElement && document.activeElement !== document.body && !document.querySelector('[data-input-panel]')?.contains(document.activeElement)) return;
      reopenRef.current?.focus();
    } else {
      tabRefs.current[activeTab]?.focus();
    }
  }, [collapsed, activeTab]);

  const move = (tab: InputTab) => {
    onTabChange(tab);
    tabRefs.current[tab]?.focus();
  };

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = INPUT_TABS.indexOf(activeTab);
    let next: InputTab | null = null;
    if (e.key === 'ArrowRight') next = INPUT_TABS[(i + 1) % INPUT_TABS.length];
    else if (e.key === 'ArrowLeft') next = INPUT_TABS[(i - 1 + INPUT_TABS.length) % INPUT_TABS.length];
    else if (e.key === 'Home') next = INPUT_TABS[0];
    else if (e.key === 'End') next = INPUT_TABS[INPUT_TABS.length - 1];
    if (next) {
      e.preventDefault();
      move(next);
    }
  };

  const onPanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && !collapsed) {
      e.stopPropagation();
      onCollapsedChange(true);
    }
  };

  const transition = reducedMotion ? 'none' : 'opacity 300ms ease, transform 300ms ease, visibility 0s linear 300ms';
  const transitionOpen = reducedMotion ? 'none' : 'opacity 300ms ease, transform 300ms ease, visibility 0s';

  return (
    <>
      <div className="absolute inset-0 z-30 flex items-center justify-center p-4 pointer-events-none" data-spiders>
        <div
          data-input-panel
          role="region"
          aria-label={t('panel.title')}
          aria-hidden={collapsed}
          onKeyDown={onPanelKeyDown}
          className="relative pointer-events-auto w-full max-w-3xl max-h-full flex flex-col rounded-xl border backdrop-blur-md text-neutral-100 shadow-2xl overflow-hidden"
          style={{
            background: `${theme.ground}F2`,
            borderColor: theme.grid[0],
            opacity: collapsed ? 0 : 1,
            visibility: collapsed ? 'hidden' : 'visible',
            transform: collapsed && !reducedMotion ? 'translateY(-24px) scale(0.97)' : 'none',
            transition: collapsed ? transition : transitionOpen
          }}
        >
          {spiders && (
            <>
              <WebCorner />
              <WebCorner flip />
            </>
          )}
          <h2 className="font-display-tight text-2xl tracking-wider px-6 pt-5 pb-3 text-center">{t('panel.title')}</h2>

          <div role="tablist" aria-label={t('panel.title')} className="flex gap-1 px-4 border-b" style={{ borderColor: theme.grid[0] }}>
            {INPUT_TABS.map((tab) => {
              const selected = tab === activeTab;
              const Icon = TAB_ICON[tab];
              return (
                <button
                  key={tab}
                  ref={(el) => {
                    tabRefs.current[tab] = el;
                  }}
                  id={`input-tab-${tab}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`input-tabpanel-${tab}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onTabChange(tab)}
                  onKeyDown={onTabKeyDown}
                  className={`flex items-center gap-2 px-4 py-2.5 font-mono text-xs tracking-wide border-b-2 -mb-px transition-colors ${FOCUS_RING} ${
                    selected ? 'border-[var(--vv-accent)] text-[var(--vv-accent)]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden />
                  {t(TAB_KEY[tab])}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-4">
            {INPUT_TABS.map((tab) => (
              <div key={tab} id={`input-tabpanel-${tab}`} role="tabpanel" aria-labelledby={`input-tab-${tab}`} hidden={tab !== activeTab} tabIndex={0} className={FOCUS_RING}>
                {content[tab]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {collapsed && (
        <button
          ref={reopenRef}
          type="button"
          onClick={() => onCollapsedChange(false)}
          title={t('panel.reopen')}
          aria-label={t('panel.reopen')}
          className={`absolute top-4 left-4 z-30 flex items-center gap-2 px-3 py-2 rounded-md border font-mono text-xs text-neutral-100 hover:brightness-125 ${FOCUS_RING}`}
          style={{ background: theme.ground, borderColor: theme.accent }}
        >
          <PanelTopOpen className="w-4 h-4" aria-hidden />
          {t('panel.reopen')}
        </button>
      )}
    </>
  );
}
