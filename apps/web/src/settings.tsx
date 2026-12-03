import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { THEMES, type BuildingStyle, type Theme, type ThemeId } from './themes';
import { sfx } from './audio/sfx';
import { detectLang, translate, type Lang, type StringKey } from './i18n';

export interface Settings {
  themeId: ThemeId;
  buildingStyle: BuildingStyle;
  sound: boolean;
  spiders: boolean;
  reducedMotion: boolean;
  lang: Lang;
}

interface SettingsCtx extends Settings {
  theme: Theme;
  update: (patch: Partial<Settings>) => void;
  t: (key: StringKey, params?: Record<string, string | number>) => string;
}

const DEFAULTS: Settings = {
  themeId: 'midnight',
  buildingStyle: 'cyber',
  sound: true,
  spiders: true,
  reducedMotion: false,
  lang: 'en'
};

const KEY = 'vivisect.settings.v1';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS, lang: detectLang() };
    const parsed = { ...DEFAULTS, lang: detectLang(), ...JSON.parse(raw) } as Settings;
    if (!THEMES[parsed.themeId]) parsed.themeId = DEFAULTS.themeId;
    return parsed;
  } catch {
    return { ...DEFAULTS, lang: detectLang() };
  }
}

const Ctx = createContext<SettingsCtx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings));
    sfx.setEnabled(settings.sound);
    document.documentElement.style.setProperty('--vv-accent', THEMES[settings.themeId].accent);
    document.documentElement.lang = settings.lang;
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
      update: (patch) => setSettings((s) => ({ ...s, ...patch })),
      t: (key, params) => translate(settings.lang, key, params)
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
