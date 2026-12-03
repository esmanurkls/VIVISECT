import { useEffect, useRef } from 'react';
import type { ScenePhase } from '../types';
import { sfx } from './sfx';

/** Plays the matching cue whenever the scene enters a new phase. */
export function usePhaseSounds(phase: ScenePhase) {
  const prev = useRef<ScenePhase>(phase);
  useEffect(() => {
    if (prev.current === phase) return;
    const was = prev.current;
    prev.current = phase;
    if (phase === 'RUNNING' && was !== 'RUNNING') sfx.whoosh();
    else if (phase === 'COLLISION_CRUMBLING') sfx.crash();
    else if (phase === 'FUEL_DEPLETED') sfx.failDrone();
    else if (phase === 'EXORCISING') sfx.whoosh();
    else if (phase === 'HEALED') sfx.heal();
  }, [phase]);
}
