import { useSettings } from '../settings';
import type { StringKey } from '../i18n';
import type { BuildingSpec } from '../engine/timeline';
import { TOP_ID } from '../engine/timeline';
import type { BuildingVisual } from '../engine/schedule';

export interface BuildingIndexProps {
  /** Every building the run will create, in creation order. */
  buildings: BuildingSpec[];
  /** Current visual state per building id. Buildings missing here or `unbuilt` get no button. */
  visuals: ReadonlyMap<string, BuildingVisual>;
  /** 'scan' uses the `state.scan.*` texts. */
  mode: 'snippet' | 'scan';
  /** Reports the id of the focused button, or null on blur. */
  onFocusId: (id: string | null) => void;
  /** Called on Enter (or click) of a button. */
  onSelect: (id: string) => void;
}

function stateKey(spec: BuildingSpec, v: BuildingVisual, mode: 'snippet' | 'scan'): StringKey | null {
  const risky = spec.worst === 'error' || spec.worst === 'warning';
  switch (v.status) {
    case 'unbuilt':
      return null;
    case 'building':
      return 'state.building';
    case 'healed':
      return 'state.healed';
    case 'collapsing':
    case 'collapsed':
      return mode === 'scan' ? 'state.scan.collapsed' : 'state.collapsed';
    case 'built':
    default:
      if (mode === 'scan') return risky ? 'state.scan.risky' : 'state.scan.healthy';
      return risky ? 'state.risky' : 'state.healthy';
  }
}

/**
 * Keyboard and screen reader entry to the scene. Visually hidden until a button is focused,
 * then the focused button is shown with an outline.
 */
export function BuildingIndex({ buildings, visuals, mode, onFocusId, onSelect }: BuildingIndexProps) {
  const { t } = useSettings();

  const items = buildings
    .map((spec) => {
      const v = visuals.get(spec.id);
      const key = v ? stateKey(spec, v, mode) : null;
      return key ? { spec, key } : null;
    })
    .filter((x): x is { spec: BuildingSpec; key: StringKey } => x !== null);

  return (
    <nav aria-label={t('index.label')} className="sr-only">
      <ul>
        {items.map(({ spec, key }) => {
          const name = spec.label ?? (spec.id === TOP_ID ? t('lab.topLevel') : spec.id);
          return (
            <li key={spec.id}>
              <button
                type="button"
                className="focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:px-2 focus:py-1 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--vv-accent)] focus:bg-black/80 focus:text-white"
                onFocus={() => onFocusId(spec.id)}
                onBlur={() => onFocusId(null)}
                onClick={() => onSelect(spec.id)}
              >
                {`${name}, ${t(key)}`}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default BuildingIndex;
