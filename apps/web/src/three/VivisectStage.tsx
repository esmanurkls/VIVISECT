import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { MeshReflectorMaterial, OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { Flame, Wrench, Sparkles, Info } from 'lucide-react';
import { CodeBuilding } from './CodeBuilding';
import { Atmosphere } from './Atmosphere';
import { CrashCard } from '../components/CrashCard';
import type { BuildingStyle, Theme } from '../themes';
import { ServiceTower } from './ServiceTower';
import { ConduitPulses } from './ConduitPulses';
import { KiroLanternPumpkin } from './KiroLanternPumpkin';
import type { CheckpointFrame, RunRecord, ScenePhase } from '../types';

interface VivisectStageProps {
  phase: ScenePhase;
  progress: number;
  fuelLevel: number;
  isPatchedRun: boolean;
  activeFrame: CheckpointFrame | null;
  beforeRun: RunRecord | null;
  afterRun: RunRecord | null;
  selectedService: string;
  onSelectService: (service: string) => void;
  reducedMotion: boolean;
  theme: Theme;
  buildingStyle: BuildingStyle;
  showLegend: boolean;
  onToggleLegend: () => void;
  onExorcise: () => void;
  exorcising: boolean;
}

export function VivisectStage({
  phase,
  progress,
  fuelLevel,
  isPatchedRun,
  activeFrame,
  beforeRun,
  afterRun,
  selectedService,
  onSelectService,
  reducedMotion,
  theme,
  buildingStyle,
  showLegend,
  onToggleLegend,
  onExorcise,
  exorcising
}: VivisectStageProps) {
  // Background architectural silhouettes give deep cyber-city skyline parallax
  const skylineSilhouettes = useMemo(
    () => [
      { pos: [-8.5, 2.2, -6.5] as [number, number, number], size: [1.4, 4.4, 1.4] as [number, number, number] },
      { pos: [-5.2, 3.0, -7.8] as [number, number, number], size: [1.8, 6.0, 1.6] as [number, number, number] },
      { pos: [-1.8, 1.9, -7.2] as [number, number, number], size: [1.3, 3.8, 1.3] as [number, number, number] },
      { pos: [2.1, 2.8, -8.0] as [number, number, number], size: [1.6, 5.6, 1.5] as [number, number, number] },
      { pos: [5.8, 2.3, -6.8] as [number, number, number], size: [1.5, 4.6, 1.4] as [number, number, number] },
      { pos: [8.4, 1.7, -6.0] as [number, number, number], size: [1.2, 3.4, 1.2] as [number, number, number] }
    ],
    []
  );

  const isInventoryError =
    !isPatchedRun &&
    (phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED' || (progress >= 0.45 && phase === 'RUNNING'));

  const crumbleLevel =
    isInventoryError
      ? phase === 'FUEL_DEPLETED'
        ? 1.0
        : 0.78
      : phase === 'EXORCISING'
        ? 0.35
        : 0;

  const inventoryHealth =
    phase === 'HEALED'
      ? 'healed'
      : isInventoryError
        ? 'error'
        : phase === 'RUNNING' && progress > 0.25 && !isPatchedRun
          ? 'warning'
          : 'healthy';

  const checkoutHealth = phase === 'HEALED' ? 'healed' : 'healthy';
  const ordersHealth =
    phase === 'HEALED'
      ? 'healed'
      : isInventoryError
        ? 'warning'
        : 'healthy';

  const fuelPct = Math.round(fuelLevel * 100);

  const towers: Array<{
    name: string;
    subtitle: string;
    position: [number, number, number];
    heightScale: number;
    health: 'healthy' | 'warning' | 'error' | 'healed';
    crumble: number;
    pulse: number;
    dimmed: boolean;
  }> = [
    {
      name: 'CheckoutService',
      subtitle: activeFrame?.service === 'CheckoutService' ? activeFrame.stage : 'entry',
      position: [-4.6, 0, 0],
      heightScale: 0.92,
      health: checkoutHealth,
      crumble: 0,
      pulse: phase === 'RUNNING' ? 0.8 : 0.2,
      dimmed: false
    },
    {
      name: 'InventoryService',
      subtitle: isInventoryError ? 'stock -1' : phase === 'HEALED' ? 'locked · stock 0' : 'stock 1',
      position: [0, 0, 0],
      heightScale: 1.18,
      health: inventoryHealth,
      crumble: crumbleLevel,
      pulse: isInventoryError ? 1.0 : phase === 'RUNNING' ? 0.9 : 0.25,
      dimmed: false
    },
    {
      name: 'OrdersService',
      subtitle: isInventoryError ? '2 accepted' : phase === 'HEALED' ? '1 accepted' : 'ledger',
      position: [4.6, 0, 0],
      heightScale: 0.86,
      health: ordersHealth,
      crumble: 0,
      pulse: phase === 'HEALED' ? 0.5 : 0.15,
      dimmed: isInventoryError
    }
  ];

  return (
    <div className="relative w-full h-full bg-[#131416] rounded-lg border border-[#2E3134] overflow-hidden">
      {/* Before vs After proof — only once both runs exist */}
      {beforeRun && afterRun?.testPassed && (
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#171819]/90 border border-[#2E3134] backdrop-blur-md font-mono text-[11px]">
            <span className="text-[#FF6B42]">before: stock {beforeRun.finalStock}</span>
            <span className="text-[#4B5056]">→</span>
            <span className="text-[#A3B18A]">after: stock {afterRun.finalStock} · test passed</span>
          </div>
        </div>
      )}

      {/* Top-Right Fuel & Telemetry Pill */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2 pointer-events-none">
        <div
          title="Pumpkin fuel = system health"
          className={`flex items-center gap-2 px-3 py-1.5 rounded border backdrop-blur-md font-mono text-[11px] ${
            fuelPct === 0
              ? 'bg-[#D64218]/20 border-[#D64218] text-[#FF6B42]'
              : phase === 'HEALED'
                ? 'bg-[#8B956E]/20 border-[#A3B18A] text-[#A3B18A]'
                : 'bg-[#171819]/90 border-[#2E3134] text-[#F2EFE9]'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>{fuelPct}%</span>
        </div>
      </div>

      {/* Bottom-Left Visual Legend */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2">
        <button
          onClick={onToggleLegend}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#171819]/90 border border-[#2E3134] hover:border-[#8B956E] text-[#9BA09A] hover:text-[#F2EFE9] font-mono text-[10px] transition-colors"
        >
          <Info className="w-3 h-3" />
          Legend
        </button>
        {showLegend && (
          <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 rounded bg-[#171819]/92 border border-[#2E3134] backdrop-blur-md font-mono text-[10px] text-[#9BA09A]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#A3B18A]" />
              Sage = Healthy / Test Passed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FF6B42]" />
              Firecracker = Active Race / Pulse
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D64218]" />
              Pumpkin = Crash / Fracture
            </span>
            <span>Height = Traffic | Trail = Fuel</span>
          </div>
        )}
      </div>

      {/* Why it collapsed */}
      {phase === 'FUEL_DEPLETED' && (
        <div className="absolute inset-x-0 bottom-14 z-30 flex justify-center px-4 pointer-events-none">
          <CrashCard
            subject="INVENTORYSERVICE COLLAPSED"
            tone="error"
            autopsy={{
              buildingId: 'InventoryService',
              title: 'Race condition',
              what: `Two checkouts bought the last item: ${beforeRun?.acceptedCount ?? 2} orders accepted and stock ended at ${beforeRun?.finalStock ?? -1}.`,
              why: 'InventoryService reads the stock, awaits the payment, then writes stock − 1. While the first request waits, the second reads the same stock value — both pass the check.',
              fix: 'Make read → check → write atomic per SKU (withSkuLock), so the second request sees the updated stock and is rejected with 409.',
              line: beforeRun?.firstInconsistency?.line ?? null,
              related: []
            }}
            actions={
              <button
                onClick={onExorcise}
                disabled={exorcising}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#8B956E] hover:bg-[#A3B18A] text-[#171819] font-mono text-xs font-bold transition-colors disabled:opacity-60"
              >
                <Wrench className="w-3.5 h-3.5" />
                {exorcising ? 'Applying patch & running test…' : 'Patch & verify with Kiro MCP'}
              </button>
            }
          />
        </div>
      )}

      {/* Test-Verified Healed Banner */}
      {phase === 'HEALED' && (
        <div className="absolute inset-x-0 bottom-16 z-30 flex justify-center px-4 pointer-events-none">
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#171819]/92 border border-[#A3B18A] shadow-[0_0_30px_rgba(139,149,110,0.35)] font-mono text-xs text-[#A3B18A]">
            <Sparkles className="w-4 h-4" />
            <span>Healed · test passed</span>
          </div>
        </div>
      )}

      {/* Three.js R3F Canvas */}
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 4.6, 10.6], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[theme.sky]} />
        <fogExp2 attach="fog" args={[theme.fog, theme.fogDensity]} />

        {/* Atmospheric Lighting */}
        <ambientLight intensity={theme.ambient} />
        <directionalLight position={[6, 12, 8]} intensity={1.1} color={theme.keyLight} castShadow />
        <pointLight
          position={[0, 5, 2]}
          intensity={isInventoryError ? 2.6 : 1.4}
          color={isInventoryError ? theme.error : theme.healthy}
        />
        <pointLight position={[-6, 3, -3]} intensity={0.8} color={theme.rimLight} />

        {/* Distant Skyline Depth */}
        <Atmosphere theme={theme} reducedMotion={reducedMotion} spread={12} />
        {skylineSilhouettes.map((b, idx) => (
          <mesh key={idx} position={b.pos}>
            <boxGeometry args={b.size} />
            <meshStandardMaterial color={theme.skyline} roughness={0.8} metalness={0.3} />
          </mesh>
        ))}

        {/* Wet Reflective Ground Floor + Subtle Radar Grid */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[48, 48]} />
          <MeshReflectorMaterial
            blur={[300, 90]}
            resolution={512}
            mixBlur={0.9}
            mixStrength={32}
            roughness={0.62}
            depthScale={1.0}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color={theme.ground}
            metalness={0.55}
            mirror={0.45}
          />
        </mesh>
        <gridHelper args={[32, 32, theme.grid[0], theme.grid[1]]} position={[0, 0.015, 0]} />

        {/* 3 service buildings */}
        {towers.map((tw) =>
          buildingStyle === 'cyber' ? (
            <ServiceTower
              key={tw.name}
              name={tw.name}
              subtitle={tw.subtitle}
              position={tw.position}
              heightScale={tw.heightScale}
              healthState={tw.health}
              crumbleLevel={tw.crumble}
              trafficPulse={tw.pulse}
              dimmed={tw.dimmed}
              selected={selectedService === tw.name}
              reducedMotion={reducedMotion}
              palette={theme}
              onSelect={() => onSelectService(tw.name)}
            />
          ) : (
            <CodeBuilding
              key={tw.name}
              position={tw.position}
              height={3.6 * tw.heightScale}
              width={1.3}
              style={buildingStyle}
              theme={theme}
              health={tw.health}
              crumble={tw.crumble}
              activity={tw.pulse}
              selected={selectedService === tw.name}
              label={tw.name}
              sublabel={tw.subtitle}
              alwaysShowLabel
              reducedMotion={reducedMotion}
              onSelect={() => onSelectService(tw.name)}
            />
          )
        )}

        {/* Bezier Conduits & Colliding Request Pulses */}
        <ConduitPulses
          phase={phase}
          progress={progress}
          isPatchedRun={isPatchedRun}
          reducedMotion={reducedMotion}
        />

        {/* Hero 3D Cyber-Pumpkin with Fuel Trail, Wink & Sleep */}
        <KiroLanternPumpkin
          phase={phase}
          fuelLevel={fuelLevel}
          progress={progress}
          reducedMotion={reducedMotion}
        />

        {/* Camera Controls */}
        <OrbitControls
          enablePan={false}
          minDistance={6.5}
          maxDistance={17}
          maxPolarAngle={Math.PI / 2 - 0.06}
          minPolarAngle={0.25}
          target={[0, 1.7, 0]}
        />

        {/* Selective HDR Bloom */}
        <EffectComposer>
          <Bloom mipmapBlur luminanceThreshold={0.78} intensity={reducedMotion ? 0.45 : 0.9} />
          <Vignette eskil={false} offset={0.18} darkness={0.55} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
