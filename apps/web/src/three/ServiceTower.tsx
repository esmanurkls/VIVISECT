import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { createBuildingFacadeTexture } from './proceduralTextures';

interface ServiceTowerProps {
  name: string;
  subtitle: string;
  position: [number, number, number];
  heightScale?: number;
  healthState: 'healthy' | 'warning' | 'error' | 'healed';
  crumbleLevel: number; // 0 = intact, 1 = fractured/crumbling
  trafficPulse: number; // 0..1 heartbeat intensity
  dimmed?: boolean;
  selected?: boolean;
  reducedMotion?: boolean;
  palette?: { healthy: string; healed: string; warning: string; error: string };
  onSelect?: () => void;
}

const HEALTH_COLORS = {
  healthy: '#8B956E',
  healed: '#A3B18A',
  warning: '#FF6B42',
  error: '#D64218'
};

export function ServiceTower({
  name,
  subtitle,
  position,
  heightScale = 1,
  healthState,
  crumbleLevel,
  trafficPulse,
  dimmed = false,
  selected = false,
  reducedMotion = false,
  palette = HEALTH_COLORS,
  onSelect
}: ServiceTowerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const midTierRef = useRef<THREE.Group>(null);
  const upperTierRef = useRef<THREE.Group>(null);
  const spireRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const shockwaveRef = useRef<THREE.Mesh>(null);
  const healRingRef = useRef<THREE.Mesh>(null);
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const prevHealedRef = useRef(false);
  const healAnimClock = useRef(0);

  const accentHex = palette[healthState];

  const healthyFacade = useMemo(() => createBuildingFacadeTexture(palette.healed), [palette.healed]);
  const crashFacade = useMemo(() => createBuildingFacadeTexture(palette.error), [palette.error]);
  const activeTexture = healthState === 'error' ? crashFacade : healthyFacade;

  const debrisSeeds = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.25;
        const radius = 0.85 + (i % 4) * 0.32;
        return {
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          startY: 1.4 + (i % 5) * 0.65,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.5),
          scale: 0.08 + (i % 3) * 0.04
        };
      }),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const motionFactor = reducedMotion ? 0 : 1;

    // Trigger upward healing sweep when transitioning to healed
    if (healthState === 'healed' && !prevHealedRef.current) {
      healAnimClock.current = 0.001;
      prevHealedRef.current = true;
    } else if (healthState !== 'healed') {
      prevHealedRef.current = false;
    }

    if (healAnimClock.current > 0 && healAnimClock.current < 2.2) {
      healAnimClock.current += delta;
    }

    // Subtle tower breathing with traffic load
    if (groupRef.current) {
      const pulseScale = 1 + trafficPulse * 0.025 * motionFactor;
      groupRef.current.scale.y = THREE.MathUtils.lerp(
        groupRef.current.scale.y,
        heightScale * pulseScale,
        0.12
      );
    }

    // Fracture & tilt architectural tiers when crumbling
    const c = THREE.MathUtils.clamp(crumbleLevel, 0, 1);
    const jitter = c > 0.05 && !reducedMotion ? Math.sin(t * 28) * 0.025 * c : 0;

    if (midTierRef.current) {
      midTierRef.current.position.x = THREE.MathUtils.lerp(midTierRef.current.position.x, c * 0.14 + jitter, 0.14);
      midTierRef.current.position.y = THREE.MathUtils.lerp(midTierRef.current.position.y, 1.55 - c * 0.12, 0.14);
      midTierRef.current.rotation.z = THREE.MathUtils.lerp(midTierRef.current.rotation.z, -c * 0.11, 0.14);
      midTierRef.current.rotation.x = THREE.MathUtils.lerp(midTierRef.current.rotation.x, c * 0.06, 0.14);
    }

    if (upperTierRef.current) {
      upperTierRef.current.position.x = THREE.MathUtils.lerp(upperTierRef.current.position.x, -c * 0.22 - jitter, 0.12);
      upperTierRef.current.position.y = THREE.MathUtils.lerp(upperTierRef.current.position.y, 2.75 - c * 0.34, 0.12);
      upperTierRef.current.rotation.z = THREE.MathUtils.lerp(upperTierRef.current.rotation.z, c * 0.22, 0.12);
      upperTierRef.current.rotation.y = THREE.MathUtils.lerp(upperTierRef.current.rotation.y, c * 0.18, 0.12);
    }

    if (spireRef.current) {
      spireRef.current.position.y = THREE.MathUtils.lerp(spireRef.current.position.y, 3.6 - c * 0.55, 0.12);
      spireRef.current.rotation.z = THREE.MathUtils.lerp(spireRef.current.rotation.z, c * 0.38, 0.12);
    }

    // Core energy crystal rotation
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * (c > 0.1 ? 3.2 : 0.8) * motionFactor;
    }

    // Expanding Pureed Pumpkin shockwave ring on collapse
    if (shockwaveRef.current) {
      if (c > 0.15 && !reducedMotion) {
        const wave = (t * 1.4) % 1;
        const s = 0.8 + wave * 3.4;
        shockwaveRef.current.scale.set(s, s, 1);
        const mat = shockwaveRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - wave) * 0.72 * c;
        shockwaveRef.current.visible = true;
      } else {
        shockwaveRef.current.visible = false;
      }
    }

    // Upward Sage healing sweep ring
    if (healRingRef.current) {
      if (healAnimClock.current > 0 && healAnimClock.current < 1.8 && !reducedMotion) {
        const p = healAnimClock.current / 1.8;
        healRingRef.current.position.y = p * 4.2;
        const s = 1.2 + Math.sin(p * Math.PI) * 0.4;
        healRingRef.current.scale.set(s, s, 1);
        const mat = healRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - p) * 0.9;
        healRingRef.current.visible = true;
      } else {
        healRingRef.current.visible = false;
      }
    }

    // Falling glowing debris shards around damaged tower
    if (debrisRef.current) {
      debrisRef.current.visible = c > 0.08;
      if (c > 0.08) {
        debrisSeeds.forEach((d, i) => {
          const fall = Math.min(1, c * 1.15);
          const y = THREE.MathUtils.lerp(d.startY, 0.08 + (i % 3) * 0.05, fall);
          const spread = 0.7 + fall * 0.65;
          dummy.position.set(d.x * spread, y, d.z * spread);
          dummy.rotation.set(t * d.rotSpeed * motionFactor * (1 - fall * 0.7), t * 0.8 * motionFactor, i);
          dummy.scale.setScalar(d.scale * c);
          dummy.updateMatrix();
          debrisRef.current!.setMatrixAt(i, dummy.matrix);
        });
        debrisRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const baseEmissiveIntensity = dimmed ? 0.25 : healthState === 'error' ? 2.1 : healthState === 'healed' ? 1.35 : 0.9;
  const glassOpacity = dimmed ? 0.28 : 0.55;

  return (
    <group position={position} onClick={onSelect}>
      {/* Ground Base Plinth & Telemetry Ring */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[1.25, 1.42, 0.16, 8]} />
        <meshStandardMaterial color="#1B1D20" metalness={0.85} roughness={0.25} />
      </mesh>

      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.38, 1.5, 48]} />
        <meshBasicMaterial
          color={selected ? '#F2EFE9' : accentHex}
          transparent
          opacity={dimmed ? 0.2 : 0.85}
        />
      </mesh>

      {/* Expanding Shockwave Ring */}
      <mesh ref={shockwaveRef} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.9, 1.12, 48]} />
        <meshBasicMaterial color="#D64218" transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      {/* Healing Sweep Ring */}
      <mesh ref={healRingRef} position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.95, 1.15, 48]} />
        <meshBasicMaterial color="#A3B18A" transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      {/* Falling Debris Shards */}
      <instancedMesh ref={debrisRef} args={[undefined, undefined, debrisSeeds.length]} visible={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#D64218"
          emissive="#FF6B42"
          emissiveIntensity={2.2}
          roughness={0.3}
          metalness={0.6}
        />
      </instancedMesh>

      {/* Scalable Tower Structure */}
      <group ref={groupRef} scale={[1, heightScale, 1]}>
        {/* Internal Bioluminescent Reactor Core */}
        <mesh ref={coreRef} position={[0, 1.85, 0]}>
          <cylinderGeometry args={[0.18, 0.24, 3.1, 6]} />
          <meshStandardMaterial
            color={accentHex}
            emissive={accentHex}
            emissiveIntensity={baseEmissiveIntensity * 1.5}
            toneMapped={false}
          />
        </mesh>

        {/* Tier 1: Lower Atrium */}
        <group position={[0, 0.65, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.35, 1.05, 1.35]} />
            <meshStandardMaterial
              map={activeTexture}
              emissiveMap={activeTexture}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity * 0.75}
              metalness={0.75}
              roughness={0.22}
            />
          </mesh>
          {/* Glass exoskeleton */}
          <mesh>
            <boxGeometry args={[1.45, 1.08, 1.45]} />
            <meshPhysicalMaterial
              color="#22272c"
              transparent
              opacity={glassOpacity}
              roughness={0.12}
              metalness={0.2}
              transmission={0.35}
            />
          </mesh>
          {/* 4 Corner Structural Buttresses */}
          {[
            [-0.72, -0.72],
            [0.72, -0.72],
            [-0.72, 0.72],
            [0.72, 0.72]
          ].map(([bx, bz], idx) => (
            <mesh key={idx} position={[bx, 0, bz]}>
              <boxGeometry args={[0.12, 1.15, 0.12]} />
              <meshStandardMaterial color="#2C3035" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>

        {/* Tier 2: Mid Vault (Separates & Tilts on Error) */}
        <group ref={midTierRef} position={[0, 1.55, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.08, 1.0, 1.08]} />
            <meshStandardMaterial
              map={activeTexture}
              emissiveMap={activeTexture}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity * 0.9}
              metalness={0.78}
              roughness={0.2}
            />
          </mesh>
          <mesh>
            <boxGeometry args={[1.18, 1.04, 1.18]} />
            <meshPhysicalMaterial
              color="#1d2226"
              transparent
              opacity={glassOpacity}
              roughness={0.1}
              metalness={0.25}
            />
          </mesh>
          {/* Mid Floor Glowing Trim */}
          <mesh position={[0, -0.48, 0]}>
            <boxGeometry args={[1.24, 0.05, 1.24]} />
            <meshStandardMaterial
              color={accentHex}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity * 1.4}
              toneMapped={false}
            />
          </mesh>
        </group>

        {/* Tier 3: Upper Crown (Dramatic Fracture on Crash) */}
        <group ref={upperTierRef} position={[0, 2.75, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.82, 1.05, 0.82]} />
            <meshStandardMaterial
              map={activeTexture}
              emissiveMap={activeTexture}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity}
              metalness={0.82}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <boxGeometry args={[0.92, 0.08, 0.92]} />
            <meshStandardMaterial
              color={accentHex}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity * 1.6}
              toneMapped={false}
            />
          </mesh>
        </group>

        {/* Rooftop Spire & Beacon */}
        <group ref={spireRef} position={[0, 3.6, 0]}>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.04, 0.14, 0.75, 6]} />
            <meshStandardMaterial color="#3A3F45" metalness={0.95} roughness={0.15} />
          </mesh>
          <mesh position={[0, 0.65, 0]}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial
              color={accentHex}
              emissive={accentHex}
              emissiveIntensity={baseEmissiveIntensity * 2.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Crisp Floating 3D Architectural Label */}
      <Html
        position={[0, -0.35, 1.15]}
        center
        distanceFactor={12}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div
          className={`px-2.5 py-1 rounded border text-center backdrop-blur-md transition-opacity ${
            dimmed ? 'opacity-40' : 'opacity-100'
          }`}
          style={{
            backgroundColor: 'rgba(23, 24, 25, 0.88)',
            borderColor: healthState === 'error' ? '#D64218' : healthState === 'healed' ? '#A3B18A' : '#2E3134'
          }}
        >
          <div className="font-mono text-[11px] font-semibold tracking-wide text-[#F2EFE9] whitespace-nowrap">
            {name}
          </div>
          <div
            className="font-mono text-[9px] uppercase tracking-wider whitespace-nowrap"
            style={{ color: accentHex }}
          >
            {subtitle}
          </div>
        </div>
      </Html>
    </group>
  );
}
