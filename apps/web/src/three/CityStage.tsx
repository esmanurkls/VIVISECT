import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { MeshReflectorMaterial, OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { CodeBuilding, type BuildingHealth } from './CodeBuilding';
import { KiroLanternPumpkin } from './KiroLanternPumpkin';
import { Atmosphere } from './Atmosphere';
import { layoutCity } from '../engine/layout';
import { CardAnchor, type AnchorPoint } from './CardAnchor';
import type { BuildingSpec } from '../engine/timeline';
import type { BuildingVisual, IntroPose, SceneState } from '../engine/schedule';
import type { ScenePhase } from '../types';
import type { BuildingStyle, Theme } from '../themes';

export interface CityBuilding {
  id: string;
  label: string;
  sublabel?: string;
  district: string;
  height: number;
  width: number;
  health: BuildingHealth;
  crumble: number;
  activity: number;
}

type V3t = [number, number, number];

/** Optional props that drive the cinematic construction scene (Code Lab). */
export interface ConstructionProps {
  /** All buildings of the run, in creation order. Layout input; layout depends on this only. */
  specs: BuildingSpec[];
  /** From sceneAt. A building is rendered only when its status is not 'unbuilt'. */
  visuals: Map<string, BuildingVisual>;
  /** What the pumpkin follows while running. */
  focus: SceneState['focus'];
  /** Intro pose (from introPoseAt using introAnchors), or null outside the intro. */
  intro: IntroPose | null;
  /** Already translated label text for a building, or null to hide its label. */
  labelFor: (id: string) => string | null;
  /** Failing building id; the card anchor is projected above it. */
  failingId: string | null;
  onAnchor?: (p: AnchorPoint) => void;
}

/** Camera distance used by CityStage for a given layout radius. */
export const camDistFor = (radius: number) => Math.max(10, radius * 2.1);

/** Start and hold points for introPoseAt. The hold point is in front of the default camera. */
export function introAnchors(radius: number): { start: { x: number; y: number; z: number }; hold: { x: number; y: number; z: number } } {
  const d = camDistFor(radius);
  return {
    start: { x: -radius - 3, y: 5, z: -radius * 0.5 },
    hold: { x: 0, y: 1.9, z: d * 0.4 }
  };
}

interface CityStageProps {
  buildings: CityBuilding[];
  phase: ScenePhase;
  progress: number;
  fuelLevel: number;
  tour: string[];
  focusId: string | null;
  selectedId: string | null;
  onSelect?: (id: string | null) => void;
  theme: Theme;
  style: BuildingStyle;
  reducedMotion: boolean;
  alwaysShowLabels?: boolean;
  interactive?: boolean;
  autoRotate?: boolean;
  /** Cinematic construction mode (Code Lab). When absent the stage renders exactly as before. */
  construction?: ConstructionProps;
}

export { layoutCity };

export function CityStage({
  buildings,
  phase,
  progress,
  fuelLevel,
  tour,
  focusId,
  selectedId,
  onSelect,
  theme,
  style,
  reducedMotion,
  alwaysShowLabels = false,
  interactive = true,
  autoRotate = false,
  construction
}: CityStageProps) {
  const specs = construction?.specs;
  // Construction layout depends on specs only, so status changes never move buildings.
  const specLayout = useMemo(() => (specs ? layoutCity(specs) : null), [specs]);
  const legacyLayout = useMemo(() => (specs ? null : layoutCity(buildings)), [specs, buildings]);
  const placedSpecs = specLayout?.placed ?? [];
  const placedLegacy = legacyLayout?.placed ?? [];
  const radius = specLayout?.radius ?? legacyLayout?.radius ?? 4;
  const placed: Array<{ id: string; x: number; z: number; height: number; district: string }> = specLayout ? placedSpecs : placedLegacy;
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);
  const specOrder = useMemo(() => (specs ? specs.map((sp) => sp.id) : null), [specs]);

  const flight = useMemo(() => {
    const ids = specOrder ?? tour;
    const pts = ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p) => [p!.x, p!.height + 1.3, p!.z + 0.6] as [number, number, number]);
    if (pts.length < 2) {
      const r = Math.min(radius, 6);
      return [[-r, 3, r * 0.4], ...pts, [r, 3.2, r * 0.3]] as Array<[number, number, number]>;
    }
    return pts;
  }, [specOrder, tour, byId, radius]);

  const stallId = construction ? construction.failingId : focusId;
  const focus = useMemo<[number, number, number]>(() => {
    const p = stallId ? byId.get(stallId) : null;
    return p ? [p.x, Math.max(1.2, p.height * 0.6), p.z] : [0, 1.8, 0];
  }, [stallId, byId]);

  const cFocus = construction?.focus;
  const followTarget = useMemo<V3t | null>(() => {
    if (!cFocus) return null;
    if (cFocus.kind === 'building') {
      const p = byId.get(cFocus.id);
      return p ? [p.x, p.height + 1.3, p.z] : null;
    }
    if (cFocus.kind === 'district') {
      const ps = placed.filter((p) => p.district === cFocus.district);
      if (ps.length === 0) return null;
      const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length;
      const cz = ps.reduce((a, p) => a + p.z, 0) / ps.length;
      const top = Math.max(...ps.map((p) => p.height));
      return [cx, top + 1.8, cz];
    }
    return null;
  }, [cFocus, byId, placed]);

  const failingId = construction?.failingId ?? null;
  const anchorTarget = useMemo<V3t | null>(() => {
    const p = failingId ? byId.get(failingId) : null;
    return p ? [p.x, p.height + 0.9, p.z] : null;
  }, [failingId, byId]);

  const ci = construction?.intro;
  const introProp = ci ? { pos: [ci.x, ci.y, ci.z] as V3t, turn01: ci.turn01 } : null;

  const rest = useMemo<[number, number, number]>(() => [0, 0.58, Math.min(radius * 0.55 + 1.6, radius + 1)], [radius]);
  const camDist = camDistFor(radius);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, camDist * 0.48, camDist], fov: 42 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onSelect?.(null)}
    >
      <color attach="background" args={[theme.sky]} />
      <fogExp2 attach="fog" args={[theme.fog, theme.fogDensity * Math.min(1, 9 / radius)]} />

      <ambientLight intensity={theme.ambient + Math.min(0.35, radius / 60)} />
      <directionalLight position={[6, 14, 8]} intensity={1.0 + Math.min(0.8, radius / 30)} color={theme.keyLight} castShadow />
      <pointLight position={[-radius, 4, -radius * 0.5]} intensity={1.0} color={theme.rimLight} distance={radius * 4} />
      <pointLight
        position={[focus[0], 4, focus[2] + 1]}
        intensity={phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED' ? 3.2 : 0}
        color={theme.error}
        distance={10}
      />

      <Atmosphere theme={theme} reducedMotion={reducedMotion} spread={Math.max(12, radius * 1.4)} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[radius * 8 + 40, radius * 8 + 40]} />
        <MeshReflectorMaterial
          blur={[300, 90]}
          resolution={512}
          mixBlur={0.9}
          mixStrength={28}
          roughness={0.65}
          depthScale={1.0}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color={theme.ground}
          metalness={0.55}
          mirror={0.4}
        />
      </mesh>
      <gridHelper args={[Math.ceil(radius * 3 + 12), Math.ceil(radius * 3 + 12), theme.grid[0], theme.grid[1]]} position={[0, 0.012, 0]} />

      {construction
        ? placedSpecs.map((b) => {
            const v = construction.visuals.get(b.id);
            if (!v || v.status === 'unbuilt') return null;
            const health: BuildingHealth =
              v.status === 'building'
                ? 'idle'
                : v.status === 'built'
                  ? b.worst === 'error' || b.worst === 'warning'
                    ? 'warning'
                    : 'healthy'
                  : v.status === 'healed'
                    ? 'healed'
                    : 'error';
            const text = construction.labelFor(b.id);
            return (
              <CodeBuilding
                key={b.id}
                position={[b.x, 0, b.z]}
                height={b.height}
                width={b.width}
                style={style}
                theme={theme}
                health={health}
                crumble={v.crumble}
                activity={v.status === 'building' ? 0.6 : 1}
                selected={selectedId === b.id}
                label={b.label ?? text ?? ''}
                alwaysShowLabel={false}
                reducedMotion={reducedMotion}
                onSelect={interactive ? () => onSelect?.(b.id) : undefined}
                visual={v}
                showLabel={text !== null}
                stageLabel={text ?? undefined}
              />
            );
          })
        : null}

      {!construction && placedLegacy.map((b) => (
        <CodeBuilding
          key={b.id}
          position={[b.x, 0, b.z]}
          height={b.height}
          width={b.width}
          style={style}
          theme={theme}
          health={b.health}
          crumble={b.crumble}
          activity={b.activity}
          selected={selectedId === b.id}
          label={b.label}
          sublabel={b.sublabel}
          alwaysShowLabel={alwaysShowLabels}
          reducedMotion={reducedMotion}
          onSelect={interactive ? () => onSelect?.(b.id) : undefined}
        />
      ))}

      <KiroLanternPumpkin
        phase={phase}
        fuelLevel={fuelLevel}
        progress={progress}
        reducedMotion={reducedMotion}
        flightPoints={flight}
        focus={focus}
        rest={rest}
        intro={introProp}
        followTarget={followTarget}
      />

      {construction && <CardAnchor target={anchorTarget} onAnchor={construction.onAnchor} />}

      <OrbitControls
        enablePan={false}
        enableZoom={interactive}
        enableRotate={interactive}
        autoRotate={autoRotate && !reducedMotion}
        autoRotateSpeed={0.35}
        minDistance={5}
        maxDistance={camDist * 1.8}
        maxPolarAngle={Math.PI / 2 - 0.06}
        minPolarAngle={0.25}
        target={[0, 1.4, 0]}
      />

      <EffectComposer>
        <Bloom mipmapBlur luminanceThreshold={0.78} intensity={reducedMotion ? 0.45 : 0.9} />
        <Vignette eskil={false} offset={0.18} darkness={0.6} />
      </EffectComposer>
    </Canvas>
  );
}
