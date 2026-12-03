import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { createBuildingFacadeTexture } from './proceduralTextures';
import type { BuildingStyle, Theme } from '../themes';
import type { BuildingVisual } from '../engine/schedule';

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
  /** Construction / collapse state from sceneAt. When absent the building renders exactly as before. */
  visual?: BuildingVisual;
  /** With isual: show the label only while true (hover, focus or selected, decided by the caller). */
  showLabel?: boolean;
  /** With isual: already-translated stage name or healed label, shown under the name while showLabel is true. */
  stageLabel?: string;
}

const NUM_CRACKS = 12;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Wireframe scaffold: 4 corner posts, floor rings and X braces on each face. */
function latticeGeometry(w: number, h: number) {
  const hw = w / 2;
  const pts: number[] = [];
  const seg = (a: number[], b: number[]) => pts.push(...a, ...b);
  const corners = [
    [-hw, -hw],
    [hw, -hw],
    [hw, hw],
    [-hw, hw]
  ];
  for (const [x, z] of corners) seg([x, 0, z], [x, h, z]);
  for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = corners[i];
      const [x2, z2] = corners[(i + 1) % 4];
      seg([x1, h * f, z1], [x2, h * f, z2]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const [x1, z1] = corners[i];
    const [x2, z2] = corners[(i + 1) % 4];
    seg([x1, 0, z1], [x2, h, z2]);
    seg([x2, 0, z2], [x1, h, z1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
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
  onSelect,
  visual,
  showLabel: showLabelProp,
  stageLabel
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

  // --- Construction / collapse values (identity when isual is absent) ---
  const vStatus = visual?.status;
  const vStage = visual?.stage ?? null;
  const vT = visual ? clamp01(visual.stageT) : 0;
  const finished = vStatus === 'built' || vStatus === 'healed';
  const failed = vStatus === 'collapsing' || vStatus === 'collapsed';
  // Reduced motion shows the final collapsed model and a full crack overlay at once.
  const staticFinal = !!visual && reducedMotion && failed;
  const effCrumble = visual ? (staticFinal ? 1 : visual.crumble) : crumble;
  const effCrack = visual ? (staticFinal ? 1 : visual.crack) : 0;
  const rise = !visual || finished ? 1 : vStage === 'scaffold' || vStage === null ? 0 : vStage === 'floors' ? vT : 1;
  const lightK = !visual || finished ? 1 : vStage === 'lights' ? vT : vStage === null || vStage === 'scaffold' || vStage === 'floors' ? 0 : 1;
  const crownK = !visual || finished ? 1 : vStage === 'lights' ? clamp01(vT * 1.5) : 0;
  const latticeH = !visual || finished || vStage === null ? 0 : vStage === 'scaffold' ? vT : 1;
  const latticeOpacity = !visual || finished ? 0 : vStage === 'lights' ? 1 - vT : 0.9;
  const latticeOn = !!visual && !finished && vStage !== null && latticeOpacity > 0.01 && latticeH > 0.01;
  const bodyOn = !visual || rise > 0.01;
  const crownOn = !visual || crownK > 0.01;
  const lattice = useMemo(() => latticeGeometry(width + 0.08, bodyH), [width, bodyH]);
  const cracks = useMemo(
    () =>
      Array.from({ length: NUM_CRACKS }, (_, i) => ({
        face: i % 4,
        x: (((i * 37) % 10) / 10 - 0.5) * width * 0.6,
        y: Math.max(0.08, 0.85 - Math.floor(i / 4) * 0.27 - (i % 4) * 0.04),
        angle: (i % 2 ? 1 : -1) * (0.5 + (i % 3) * 0.35),
        len: Math.min(bodyH * 0.3, width * 0.7) * (0.7 + (i % 3) * 0.2)
      })),
    [width, bodyH]
  );
  const baseRepeatY = Math.max(0.6, height / 2.2);
  const showBeacon = !!visual && (finished || vStatus === 'collapsed');
  const crownH = style === 'cyber' ? 0.9 : style === 'gothic' ? topH + 0.25 : topH;
  const beaconY = vStatus === 'collapsed' ? bodyH * 0.72 + 0.55 : bodyH + crownH + 0.35;

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const c = THREE.MathUtils.clamp(effCrumble, 0, 1);
    // Reduced motion with a scene state: set final transforms directly, no easing.
    const f1 = visual && reducedMotion ? 1 : 0.12;
    const f2 = visual && (reducedMotion || c < 0.001) ? 1 : 0.1;
    if (visual) tex.repeat.y = baseRepeatY * Math.max(0.05, rise);
    const jitter = c > 0.05 && !reducedMotion ? Math.sin(t * 26 + position[0]) * 0.02 * c : 0;
    if (bodyRef.current) {
      bodyRef.current.rotation.z = THREE.MathUtils.lerp(bodyRef.current.rotation.z, -c * 0.12 + jitter, f1);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, c * 0.05, f1);
      bodyRef.current.scale.y = THREE.MathUtils.lerp(bodyRef.current.scale.y, Math.max(0.001, rise) * (1 - c * 0.28), f2);
    }
    if (topRef.current) {
      const targetY = bodyH * rise * (1 - c * 0.28);
      topRef.current.position.y = THREE.MathUtils.lerp(topRef.current.position.y, targetY - c * 0.25, f2);
      topRef.current.position.x = THREE.MathUtils.lerp(topRef.current.position.x, c * width * 0.45, f2);
      topRef.current.rotation.z = THREE.MathUtils.lerp(topRef.current.rotation.z, c * 0.55, f2);
      if (visual) topRef.current.scale.setScalar(Math.max(0.001, crownK));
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

  const glow = ((health === 'error' ? 2.2 : health === 'warning' ? 1.4 : 0.55) + activity * 0.9) * lightK;
  const showLabel = visual ? !!showLabelProp : alwaysShowLabel || hovered || selected;
  const labelSub = visual ? stageLabel ?? sublabel : sublabel;
  const subVisible = visual ? !!labelSub : !!sublabel && (hovered || selected || health === 'error');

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
      {latticeOn && (
        <group position={[0, 0.1, 0]} scale={[1, Math.max(0.001, latticeH), 1]}>
          <lineSegments geometry={lattice}>
            <lineBasicMaterial color={theme.warning} transparent opacity={latticeOpacity} toneMapped={false} />
          </lineSegments>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
          ].map(([sx, sz], i) => (
            <mesh key={i} position={[(sx * (width + 0.08)) / 2, bodyH / 2, (sz * (width + 0.08)) / 2]}>
              <boxGeometry args={[0.04, bodyH, 0.04]} />
              <meshBasicMaterial color={theme.warning} transparent opacity={latticeOpacity} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}

      <group ref={bodyRef} position={[0, 0.1, 0]} visible={bodyOn}>
        {visual &&
          effCrack > 0 &&
          cracks.map((c, i) =>
            i < Math.ceil(effCrack * NUM_CRACKS) ? (
              <group key={i} rotation={[0, (c.face * Math.PI) / 2, 0]}>
                <mesh position={[c.x, bodyH * c.y, width / 2 + 0.015]} rotation={[0, 0, c.angle]}>
                  <boxGeometry args={[c.len, 0.03, 0.012]} />
                  <meshBasicMaterial color={theme.error} transparent opacity={Math.min(1, 0.35 + effCrack * 0.65)} toneMapped={false} />
                </mesh>
              </group>
            ) : null
          )}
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
      <group ref={topRef} position={[0, bodyH, 0]} visible={crownOn}>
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

      {showBeacon && (
        <group position={[0, beaconY, 0]}>
          {health === 'error' ? (
            <>
              {[Math.PI / 4, -Math.PI / 4].map((a) => (
                <mesh key={a} rotation={[0, 0, a]}>
                  <boxGeometry args={[0.5, 0.07, 0.07]} />
                  <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.8} toneMapped={false} />
                </mesh>
              ))}
            </>
          ) : health === 'warning' ? (
            <mesh>
              <coneGeometry args={[0.16, 0.3, 4]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.8} toneMapped={false} />
            </mesh>
          ) : (
            <mesh>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.8} toneMapped={false} />
            </mesh>
          )}
          {vStatus === 'healed' && (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.34, 0.035, 8, 32]} />
              <meshBasicMaterial color={theme.healed} toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {showLabel && (
        <Html position={[0, height + 0.9, 0]} center distanceFactor={12} style={{ pointerEvents: 'none', userSelect: 'none' }}>
          <div
            className="px-2 py-1 rounded border text-center backdrop-blur-md whitespace-nowrap"
            style={{ backgroundColor: 'rgba(17,18,20,0.88)', borderColor: health === 'error' ? theme.error : '#2E3134' }}
          >
            <div className="font-mono text-[11px] font-semibold text-[#F2EFE9]">{label}</div>
            {subVisible && (
              <div className="font-mono text-[9px] uppercase tracking-wider" style={{ color: accent }}>
                {labelSub}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
