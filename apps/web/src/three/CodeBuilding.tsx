import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { createBuildingFacadeTexture } from './proceduralTextures';
import type { BuildingStyle, Theme } from '../themes';

export type BuildingHealth = 'healthy' | 'warning' | 'error' | 'healed' | 'idle';

interface CodeBuildingProps {
  position: [number, number, number];
  height: number;
  width: number;
  style: BuildingStyle;
  theme: Theme;
  health: BuildingHealth;
  /** 0 intact … 1 collapsed */
  crumble: number;
  /** 0..1 — how lit the building is (executed / visited) */
  activity: number;
  selected?: boolean;
  label: string;
  sublabel?: string;
  alwaysShowLabel?: boolean;
  reducedMotion?: boolean;
  onSelect?: () => void;
}

const facadeCache = new Map<string, THREE.CanvasTexture>();
function facade(color: string) {
  let t = facadeCache.get(color);
  if (!t) {
    t = createBuildingFacadeTexture(color);
    facadeCache.set(color, t);
  }
  return t;
}

export function CodeBuilding({
  position,
  height,
  width,
  style,
  theme,
  health,
  crumble,
  activity,
  selected = false,
  label,
  sublabel,
  alwaysShowLabel = false,
  reducedMotion = false,
  onSelect
}: CodeBuildingProps) {
  const [hovered, setHovered] = useState(false);
  const bodyRef = useRef<THREE.Group>(null);
  const topRef = useRef<THREE.Group>(null);
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const healClock = useRef(0);
  const wasHealed = useRef(false);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const accent =
    health === 'error'
      ? theme.error
      : health === 'warning'
        ? theme.warning
        : health === 'healed'
          ? theme.healed
          : theme.healthy;

  const tex = useMemo(() => {
    const base = facade(health === 'error' ? theme.error : health === 'idle' ? theme.healthy : accent).clone();
    base.needsUpdate = true;
    base.repeat.set(Math.max(1, Math.round(width * 1.2)), Math.max(0.6, height / 2.2));
    return base;
  }, [accent, health, theme, width, height]);

  const seeds = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r = width * (0.6 + (i % 3) * 0.25);
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: height * (0.4 + (i % 4) * 0.18), s: 0.05 + (i % 3) * 0.035 };
      }),
    [width, height]
  );

  const topH = style === 'gothic' ? height * 0.55 : style === 'manor' ? width * 0.75 : 0.18;
  const bodyH = Math.max(0.3, height - (style === 'cyber' ? 0 : topH * 0.4));

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const c = THREE.MathUtils.clamp(crumble, 0, 1);
    const jitter = c > 0.05 && !reducedMotion ? Math.sin(t * 26 + position[0]) * 0.02 * c : 0;
    if (bodyRef.current) {
      bodyRef.current.rotation.z = THREE.MathUtils.lerp(bodyRef.current.rotation.z, -c * 0.12 + jitter, 0.12);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, c * 0.05, 0.12);
      bodyRef.current.scale.y = THREE.MathUtils.lerp(bodyRef.current.scale.y, 1 - c * 0.28, 0.1);
    }
    if (topRef.current) {
      const targetY = bodyH * (1 - c * 0.28);
      topRef.current.position.y = THREE.MathUtils.lerp(topRef.current.position.y, targetY - c * 0.25, 0.1);
      topRef.current.position.x = THREE.MathUtils.lerp(topRef.current.position.x, c * width * 0.45, 0.1);
      topRef.current.rotation.z = THREE.MathUtils.lerp(topRef.current.rotation.z, c * 0.55, 0.1);
    }
    if (debrisRef.current) {
      debrisRef.current.visible = c > 0.08;
      if (c > 0.08) {
        seeds.forEach((d, i) => {
          const fall = Math.min(1, c * 1.2);
          dummy.position.set(d.x * (0.8 + fall * 0.5), THREE.MathUtils.lerp(d.y, 0.06, fall), d.z * (0.8 + fall * 0.5));
          dummy.rotation.set(i + t * (reducedMotion ? 0 : 0.6), i * 0.7, 0);
          dummy.scale.setScalar(d.s * c);
          dummy.updateMatrix();
          debrisRef.current!.setMatrixAt(i, dummy.matrix);
        });
        debrisRef.current.instanceMatrix.needsUpdate = true;
      }
    }
    // Healing sweep
    if (health === 'healed' && !wasHealed.current) {
      wasHealed.current = true;
      healClock.current = 0.0001;
    } else if (health !== 'healed') wasHealed.current = false;
    if (ringRef.current) {
      if (healClock.current > 0 && healClock.current < 1.6 && !reducedMotion) {
        healClock.current += delta;
        const p = healClock.current / 1.6;
        ringRef.current.visible = true;
        ringRef.current.position.y = p * (height + 0.6);
        (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
      } else ringRef.current.visible = false;
    }
  });

  const glow = (health === 'error' ? 2.2 : health === 'warning' ? 1.4 : 0.55) + activity * 0.9;
  const showLabel = alwaysShowLabel || hovered || selected;

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = '';
      }}
    >
      {/* Plinth + status ring */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[width + 0.35, 0.1, width + 0.35]} />
        <meshStandardMaterial color="#1b1d20" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[width * 0.78, width * 0.86, style === 'cyber' ? 4 : 32, 1, Math.PI / 4]} />
        <meshBasicMaterial color={selected || hovered ? '#F2EFE9' : accent} transparent opacity={health === 'idle' ? 0.25 : 0.85} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[width * 0.75, width * 0.95, 32]} />
        <meshBasicMaterial color={theme.healed} transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <instancedMesh ref={debrisRef} args={[undefined, undefined, seeds.length]} visible={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#2a2522" emissive={theme.error} emissiveIntensity={1.4} roughness={0.8} />
      </instancedMesh>

      {/* Body */}
      <group ref={bodyRef} position={[0, 0.1, 0]}>
        <mesh position={[0, bodyH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[width, bodyH, width]} />
          <meshStandardMaterial
            map={tex}
            emissiveMap={tex}
            emissive={accent}
            emissiveIntensity={glow * 0.6}
            metalness={style === 'cyber' ? 0.75 : 0.25}
            roughness={style === 'cyber' ? 0.25 : 0.75}
            color={style === 'cyber' ? '#ffffff' : style === 'gothic' ? '#b9b2a6' : '#a89d8e'}
          />
        </mesh>
        {style === 'cyber' && (
          <>
            {[0.33, 0.66].map((f) => (
              <mesh key={f} position={[0, bodyH * f, 0]}>
                <boxGeometry args={[width + 0.06, 0.035, width + 0.06]} />
                <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 1.3} toneMapped={false} />
              </mesh>
            ))}
            {[
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1]
            ].map(([sx, sz], i) => (
              <mesh key={i} position={[(sx * width) / 2, bodyH / 2, (sz * width) / 2]}>
                <boxGeometry args={[0.06, bodyH + 0.04, 0.06]} />
                <meshStandardMaterial color="#2C3035" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          </>
        )}
        {style === 'gothic' &&
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
          ].map(([sx, sz], i) => (
            <mesh key={i} position={[(sx * width) / 2, bodyH + 0.12, (sz * width) / 2]}>
              <coneGeometry args={[0.07, 0.38, 4]} />
              <meshStandardMaterial color="#3b3833" roughness={0.9} />
            </mesh>
          ))}
      </group>

      {/* Roof / crown (falls off on collapse) */}
      <group ref={topRef} position={[0, bodyH, 0]}>
        {style === 'cyber' && (
          <>
            <mesh position={[0, 0.12, 0]}>
              <boxGeometry args={[width * 0.7, 0.12, width * 0.7]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 1.6} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.02, 0.05, 0.55, 6]} />
              <meshStandardMaterial color="#3A3F45" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.75, 0]}>
              <sphereGeometry args={[0.06, 12, 12]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 2.4} toneMapped={false} />
            </mesh>
          </>
        )}
        {style === 'gothic' && (
          <>
            <mesh position={[0, topH / 2 + 0.05, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[width * 0.62, topH, 4]} />
              <meshStandardMaterial color="#2b2824" roughness={0.85} />
            </mesh>
            <mesh position={[0, topH + 0.12, 0]}>
              <octahedronGeometry args={[0.07, 0]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 2} toneMapped={false} />
            </mesh>
            <mesh position={[0, topH * 0.25, width * 0.36]}>
              <circleGeometry args={[width * 0.16, 16]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 1.4} toneMapped={false} />
            </mesh>
          </>
        )}
        {style === 'manor' && (
          <>
            <mesh position={[0, topH / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[width * 0.78, topH, 4]} />
              <meshStandardMaterial color="#231f1d" roughness={0.9} />
            </mesh>
            <mesh position={[width * 0.25, topH * 0.55, -width * 0.15]}>
              <boxGeometry args={[0.12, topH * 0.7, 0.12]} />
              <meshStandardMaterial color="#3a2f2a" roughness={0.9} />
            </mesh>
            <mesh position={[0, topH * 0.2, width * 0.42]}>
              <boxGeometry args={[width * 0.2, width * 0.2, 0.02]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={glow * 1.6} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>

      {showLabel && (
        <Html position={[0, height + 0.9, 0]} center distanceFactor={12} style={{ pointerEvents: 'none', userSelect: 'none' }}>
          <div
            className="px-2 py-1 rounded border text-center backdrop-blur-md whitespace-nowrap"
            style={{ backgroundColor: 'rgba(17,18,20,0.88)', borderColor: health === 'error' ? theme.error : '#2E3134' }}
          >
            <div className="font-mono text-[11px] font-semibold text-[#F2EFE9]">{label}</div>
            {sublabel && (hovered || selected || health === 'error') && (
              <div className="font-mono text-[9px] uppercase tracking-wider" style={{ color: accent }}>
                {sublabel}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
