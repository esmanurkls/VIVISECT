export type ThemeId = 'midnight' | 'bloodmoon' | 'graveyard' | 'toxic';
export type BuildingStyle = 'cyber' | 'gothic' | 'manor';

export interface Theme {
  id: ThemeId;
  name: string;
  sky: string;
  fog: string;
  fogDensity: number;
  ground: string;
  grid: [string, string];
  skyline: string;
  ambient: number;
  keyLight: string;
  rimLight: string;
  moon: string;
  moonGlow: string;
  fireflies: string;
  healthy: string;
  healed: string;
  warning: string;
  error: string;
  /** CSS accent used by overlays (spiders, buttons). */
  accent: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  midnight: {
    id: 'midnight',
    name: 'Midnight Lab',
    sky: '#0f1013',
    fog: '#111214',
    fogDensity: 0.042,
    ground: '#101214',
    grid: ['#2E3134', '#1D2023'],
    skyline: '#16181b',
    ambient: 0.42,
    keyLight: '#F2EFE9',
    rimLight: '#FF6B42',
    moon: '#F2EFE9',
    moonGlow: '#c9c3b5',
    fireflies: '#FF9B6A',
    healthy: '#8B956E',
    healed: '#A3B18A',
    warning: '#FF6B42',
    error: '#D64218',
    accent: '#FF6B42'
  },
  bloodmoon: {
    id: 'bloodmoon',
    name: 'Blood Moon',
    sky: '#140808',
    fog: '#1a0a0a',
    fogDensity: 0.05,
    ground: '#120909',
    grid: ['#3a1a18', '#221010'],
    skyline: '#1d0d0c',
    ambient: 0.35,
    keyLight: '#ffd2c2',
    rimLight: '#ff3b2f',
    moon: '#ff4a2e',
    moonGlow: '#ff2a12',
    fireflies: '#ff6a4a',
    healthy: '#c9a37a',
    healed: '#e8c89a',
    warning: '#ff7a3d',
    error: '#ff2a1a',
    accent: '#ff3b2f'
  },
  graveyard: {
    id: 'graveyard',
    name: 'Graveyard Fog',
    sky: '#0d1114',
    fog: '#1b2228',
    fogDensity: 0.065,
    ground: '#11161a',
    grid: ['#2a343b', '#1a2126'],
    skyline: '#161d22',
    ambient: 0.5,
    keyLight: '#d8e4ea',
    rimLight: '#7fb3c9',
    moon: '#e6eef2',
    moonGlow: '#9fc2d1',
    fireflies: '#bfe6d6',
    healthy: '#7fa99b',
    healed: '#a8e0c8',
    warning: '#e0b25a',
    error: '#e05a4a',
    accent: '#a8e0c8'
  },
  toxic: {
    id: 'toxic',
    name: 'Toxic Swamp',
    sky: '#0c0812',
    fog: '#120c1a',
    fogDensity: 0.048,
    ground: '#0d0a12',
    grid: ['#2c2340', '#1a1426'],
    skyline: '#171024',
    ambient: 0.38,
    keyLight: '#e6dcff',
    rimLight: '#9b5cff',
    moon: '#d9ff7a',
    moonGlow: '#8cff3a',
    fireflies: '#a6ff4d',
    healthy: '#7d6bd6',
    healed: '#a6ff4d',
    warning: '#ffb13d',
    error: '#ff3d7f',
    accent: '#a6ff4d'
  }
};

export const BUILDING_STYLES: Array<{ id: BuildingStyle; name: string }> = [
  { id: 'cyber', name: 'Cyber Tower' },
  { id: 'gothic', name: 'Gothic Spire' },
  { id: 'manor', name: 'Haunted Manor' }
];
