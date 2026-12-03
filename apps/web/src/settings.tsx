import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { THEMES, type BuildingStyle, type Theme, type ThemeId } from './themes';
import { sfx } from './audio/sfx';

export interface Settings {
  themeId: ThemeId;
  buildingStyle: BuildingStyle;
  sound: boolean;
  spiders: boolean;
  reducedMotion: boolean;
}

interface SettingsCtx extends Settings {
  theme: Theme;
  update: (patch: Partial<Settings>) => void;
}

const DEFAULTS: Settings = {
  themeId: 'midnight',
  buildingStyle: 'cyber',
  sound: true,
  spiders: true,
  reducedMotion: false
};

const KEY = 'vivisect.settings.v1';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const parsed = { ...DEFAULTS, ...JSON.parse(raw) } as Settings;
    if (!THEMES[parsed.themeId]) parsed.themeId = DEFAULTS.themeId;
    return parsed;
  } catch {
    return DEFAULTS;
  }
}

const Ctx = createContext<SettingsCtx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings));
    sfx.setEnabled(settings.sound);
    document.documentElement.style.setProperty('--vv-accent', THEMES[settings.themeId].accent);
  }, [settings]);

  // Audio can only start after a user gesture; also give buttons a soft click.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      sfx.unlock();
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, [role="button"]')) sfx.click();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);

  const value = useMemo<SettingsCtx>(
    () => ({
      ...settings,
      theme: THEMES[settings.themeId],
      update: (patch) => setSettings((s) => ({ ...s, ...patch }))
    }),
    [settings]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings(): SettingsCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings outside SettingsProvider');
  return v;
}
