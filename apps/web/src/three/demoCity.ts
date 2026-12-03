import type { CityBuilding } from './CityStage';

const names = ['checkout', 'inventory', 'orders', 'auth', 'payments', 'search', 'cart', 'emails', 'profile', 'ledger', 'cache', 'queue', 'reports', 'billing'];

/** A decorative skyline for the landing page and the empty lab. */
export const DEMO_CITY: CityBuilding[] = names.map((n, i) => ({
  id: n,
  label: n,
  district: i < 5 ? 'core' : i < 10 ? 'edge' : 'ops',
  height: 1.2 + ((i * 37) % 11) * 0.3,
  width: 0.9 + ((i * 13) % 5) * 0.1,
  health: i === 1 ? 'warning' : 'healthy',
  crumble: 0,
  activity: (i * 7) % 3 === 0 ? 1 : 0.3
}));
