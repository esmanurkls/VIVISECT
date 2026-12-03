import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { MeshReflectorMaterial, OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { CodeBuilding, type BuildingHealth } from './CodeBuilding';
import { KiroLanternPumpkin } from './KiroLanternPumpkin';
import { Atmosphere } from './Atmosphere';
import { layoutCity } from '../engine/layout';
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
  autoRotate = false
}: CityStageProps) {
  const { placed, radius } = useMemo(() => layoutCity(buildings), [buildings]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);

  const flight = useMemo(() => {
    const pts = tour
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p) => [p!.x, p!.height + 1.3, p!.z + 0.6] as [number, number, number]);
    if (pts.length < 2) {
      const r = Math.min(radius, 6);
      return [[-r, 3, r * 0.4], ...pts, [r, 3.2, r * 0.3]] as Array<[number, number, number]>;
    }
    return pts;
  }, [tour, byId, radius]);

  const focus = useMemo<[number, number, number]>(() => {
    const p = focusId ? byId.get(focusId) : null;
    return p ? [p.x, Math.max(1.2, p.height * 0.6), p.z] : [0, 1.8, 0];
  }, [focusId, byId]);

  const rest = useMemo<[number, number, number]>(() => [0, 0.58, Math.min(radius * 0.55 + 1.6, radius + 1)], [radius]);
  const camDist = Math.max(10, radius * 2.1);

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

      {placed.map((b) => (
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
      />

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
