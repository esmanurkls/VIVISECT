import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Trail } from '@react-three/drei';
import * as THREE from 'three';
import type { ScenePhase } from '../types';
import { sfx } from '../audio/sfx';

type V3 = [number, number, number];

const DEFAULT_FLIGHT: V3[] = [
  [-5.6, 2.8, 1.4],
  [-4.2, 3.2, -0.4],
  [-2.1, 2.3, 1.2],
  [0.0, 2.6, 0.9],
  [2.4, 2.9, -0.5],
  [4.6, 3.1, 1.1]
];

/** Ribbed pumpkin body: a sphere pushed in along 10 grooves, squashed, with dimpled poles. */
function usePumpkinGeometry() {
  return useMemo(() => {
    const geo = new THREE.SphereGeometry(0.4, 72, 48);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color('#e0661f');
    const groove = new THREE.Color('#8a2e0c');
    const top = new THREE.Color('#c9541a');
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const r = v.length();
      const phi = Math.atan2(v.z, v.x);
      const lat = v.y / r; // -1..1
      const g = Math.pow(Math.abs(Math.cos(phi * 5)), 14); // narrow grooves at 10 angles
      const equator = 1 - Math.abs(lat);
      const push = 1 - 0.085 * g * (0.4 + equator) + 0.03 * Math.sin(phi * 5 + 0.7) * equator;
      v.multiplyScalar(push);
      v.y *= 0.78;
      // dimple the stem and blossom ends
      const pole = Math.pow(Math.abs(lat), 10);
      v.y -= Math.sign(lat) * pole * 0.06;
      pos.setXYZ(i, v.x, v.y, v.z);
      c.copy(base).lerp(groove, g * 0.75).lerp(top, Math.pow(Math.max(0, lat), 3) * 0.6);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);
}

function useStemGeometry() {
  return useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.26, 0),
      new THREE.Vector3(0.01, 0.36, 0.0),
      new THREE.Vector3(0.05, 0.44, -0.02),
      new THREE.Vector3(0.12, 0.47, -0.03)
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.035, 7, false);
  }, []);
}

/** Jagged carved shapes: two triangle eyes and a toothy grin. */
function useFaceShapes() {
  return useMemo(() => {
    const eye = new THREE.Shape();
    eye.moveTo(-0.06, -0.035);
    eye.lineTo(0.06, -0.035);
    eye.lineTo(0.0, 0.06);
    eye.closePath();
    const mouth = new THREE.Shape();
    const w = 0.17;
    mouth.moveTo(-w, 0.02);
    mouth.quadraticCurveTo(0, -0.03, w, 0.02);
    mouth.lineTo(w * 0.8, -0.04);
    mouth.lineTo(w * 0.45, -0.02);
    mouth.lineTo(w * 0.3, -0.07);
    mouth.lineTo(w * 0.05, -0.05);
    mouth.lineTo(-w * 0.15, -0.08);
    mouth.lineTo(-w * 0.35, -0.05);
    mouth.lineTo(-w * 0.55, -0.075);
    mouth.lineTo(-w * 0.8, -0.04);
    mouth.closePath();
    return {
      eye: new THREE.ExtrudeGeometry(eye, { depth: 0.04, bevelEnabled: false }),
      mouth: new THREE.ExtrudeGeometry(mouth, { depth: 0.04, bevelEnabled: false })
    };
  }, []);
}

interface KiroLanternPumpkinProps {
  phase: ScenePhase;
  fuelLevel: number; // 0..1
  progress: number; // 0..1 normalized timeline progress
  reducedMotion?: boolean;
  /** Path flown while code runs (defaults to the Checkout → Inventory → Orders route). */
  flightPoints?: V3[];
  /** Where it stalls when something collapses. */
  focus?: V3;
  /** Landing pad for the sleep pose. */
  rest?: V3;
  /**
   * Cinematic intro override. When set, phase logic is skipped: the pumpkin goes to `pos`
   * and yaws relative to the real camera. turn01: 0 faces the camera, 1 shows its back to it.
   */
  intro?: { pos: V3; turn01: number } | null;
  /** In RUNNING, fly to this point (above the building under construction) instead of the flight curve. */
  followTarget?: V3 | null;
}

/** Lerp an angle along the shortest arc. */
function lerpAngle(from: number, to: number, k: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * k;
}

/**
 * Kiro-Lantern: 3D sculpted cyber-pumpkin runner with volumetric fuel ribbon trail,
 * distress flicker on error, joyful wink on test-verified healing, and peaceful sleep.
 */
export function KiroLanternPumpkin({
  phase,
  fuelLevel,
  progress,
  reducedMotion = false,
  flightPoints = DEFAULT_FLIGHT,
  focus = [0, 1.85, 0],
  rest = [0, 0.58, 2.35],
  intro = null,
  followTarget = null
}: KiroLanternPumpkinProps) {
  const bodyGeo = usePumpkinGeometry();
  const stemGeo = useStemGeometry();
  const face = useFaceShapes();
  const winkedRef = useRef(false);
  const [sleeping, setSleeping] = useState(false);
  const pumpkinRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const innerCoreRef = useRef<THREE.PointLight>(null);
  const zzzRef = useRef<THREE.Group>(null);
  const healStartTime = useRef<number | null>(null);

  const flightKey = JSON.stringify(flightPoints);
  const flightCurve = useMemo(() => {
    const pts = flightPoints.map((p) => new THREE.Vector3(...p));
    if (pts.length === 1) pts.unshift(pts[0].clone().add(new THREE.Vector3(-2.5, 0.6, 1.2)));
    if (pts.length === 0) pts.push(new THREE.Vector3(-3, 3, 1), new THREE.Vector3(3, 3, 1));
    return new THREE.CatmullRomCurve3(pts, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightKey]);


  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const grp = pumpkinRef.current;
    if (!grp) return;

    if (phase === 'HEALED') {
      if (healStartTime.current === null) healStartTime.current = t;
    } else {
      healStartTime.current = null;
      winkedRef.current = false;
    }

    const motion = reducedMotion ? 0 : 1;
    let targetPos = new THREE.Vector3(0, 3.8, 0.8);
    let targetRotY = 0;
    let targetRotZ = 0;
    let leftEyeScaleY = 1;
    let rightEyeScaleY = 1;
    let isSleeping = false;
    let glowIntensity = 2.4;
    let introYaw: number | null = null;

    if (intro) {
      // Cinematic intro: position from the caller, yaw relative to the real camera (face points along +Z).
      targetPos.set(intro.pos[0], intro.pos[1], intro.pos[2]);
      const cam = state.camera.position;
      introYaw = Math.atan2(cam.x - intro.pos[0], cam.z - intro.pos[2]) + Math.PI * intro.turn01;
      targetRotY = introYaw;
      glowIntensity = 2.4;
    } else if (phase === 'PREVIEW_HEALTHY') {
      // Trailer glide high above intact skyline
      const orbitAngle = t * 0.35 * motion;
      targetPos.set(Math.sin(orbitAngle) * 3.8, 3.9 + Math.sin(t * 1.4) * 0.18 * motion, Math.cos(orbitAngle) * 1.6);
      targetRotY = Math.cos(orbitAngle) * 0.45;
      glowIntensity = 2.2;
    } else if (phase === 'RUNNING') {
      if (followTarget) {
        targetPos.set(followTarget[0], followTarget[1], followTarget[2]);
        targetPos.y += Math.sin(t * 4.5) * 0.14 * motion;
        const dx = targetPos.x - grp.position.x;
        const dz = targetPos.z - grp.position.z;
        // Face the direction of travel; keep the current heading when (nearly) arrived.
        introYaw = Math.hypot(dx, dz) > 0.15 ? Math.atan2(dx, dz) : grp.rotation.y;
        targetRotY = introYaw;
        targetRotZ = -THREE.MathUtils.clamp(dx, -2, 2) * 0.09;
      } else {
        const p = THREE.MathUtils.clamp(progress, 0.02, 0.96);
        flightCurve.getPointAt(p, targetPos);
        targetPos.y += Math.sin(t * 4.5) * 0.14 * motion;
        const tangent = flightCurve.getTangentAt(p);
        targetRotY = Math.atan2(tangent.x, tangent.z);
        targetRotZ = -tangent.x * 0.18;
      }
      glowIntensity = 2.6;
    } else if (phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED') {
      // Stalled next to crumbling Inventory tower with sputtering eyes
      const shake = phase === 'COLLISION_CRUMBLING' && !reducedMotion ? Math.sin(t * 24) * 0.08 : 0;
      targetPos.set(focus[0] - 0.35 + shake, focus[1] + Math.sin(t * 2) * 0.06 * motion, focus[2] + 1.65);
      targetRotY = 0.25;
      targetRotZ = -0.14;
      const flicker = 0.55 + Math.abs(Math.sin(t * 14)) * 0.45;
      leftEyeScaleY = phase === 'FUEL_DEPLETED' ? 0.38 : 0.75;
      rightEyeScaleY = phase === 'FUEL_DEPLETED' ? 0.38 : 0.75;
      glowIntensity = phase === 'FUEL_DEPLETED' ? 0.65 * flicker : 1.5;
    } else if (phase === 'EXORCISING') {
      // Energetic spiral around InventoryService while Kiro runs verification test
      const a = t * 3.2 * motion;
      targetPos.set(focus[0] + Math.cos(a) * 1.8, focus[1] + 0.85 + Math.sin(t * 3) * 0.25, focus[2] + Math.sin(a) * 1.8);
      targetRotY = -a;
      glowIntensity = 3.0;
    } else if (phase === 'HEALED') {
      const elapsed = healStartTime.current !== null ? t - healStartTime.current : 5;
      if (elapsed < 1.9 && !reducedMotion) {
        // Act 4A: Joyful victory swoop across healed city
        const lap = elapsed / 1.9;
        const p = Math.min(1, 0.35 + lap * 0.65);
        flightCurve.getPointAt(p, targetPos);
        targetPos.y += Math.sin(lap * Math.PI) * 1.1;
        targetRotY = Math.sin(lap * Math.PI * 2) * 0.5;
        glowIntensity = 2.8;
      } else if (elapsed < 3.9 && !reducedMotion) {
        // Act 4B: Faces camera and WINKS right eye playfully!
        targetPos.set(rest[0], rest[1] + 2.07 + Math.sin(t * 2) * 0.06, rest[2] + 0.05);
        targetRotY = 0.08;
        targetRotZ = 0.08;
        const winkPhase = (elapsed - 2.35) / 0.55; // winks between 2.35s and 2.90s
        if (winkPhase > 0 && !winkedRef.current) {
          winkedRef.current = true;
          sfx.wink();
        }
        if (winkPhase > 0 && winkPhase < 1) {
          rightEyeScaleY = Math.max(0.06, 1 - Math.sin(winkPhase * Math.PI) * 0.94);
          targetRotZ = 0.16;
        }
        glowIntensity = 2.6;
      } else {
        // Act 4C: Lands on central glowing pad, closes eyes, breathes & sleeps!
        isSleeping = true;
        const breath = Math.sin(t * 1.6) * 0.04 * motion;
        targetPos.set(rest[0], rest[1] + breath, rest[2]);
        targetRotY = 0.12;
        targetRotZ = 0.03 * Math.sin(t * 0.8) * motion;
        leftEyeScaleY = 0.08;
        rightEyeScaleY = 0.08;
        glowIntensity = 0.75 + Math.sin(t * 1.6) * 0.18;
      }
    }

    grp.position.lerp(targetPos, reducedMotion ? 0.25 : 0.1);
    // Camera/travel-relative yaws use the shortest arc; all other paths keep the original lerp.
    grp.rotation.y =
      introYaw !== null
        ? lerpAngle(grp.rotation.y, targetRotY, reducedMotion ? 0.5 : 0.12)
        : THREE.MathUtils.lerp(grp.rotation.y, targetRotY, 0.12);
    grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, targetRotZ, 0.12);

    if (leftEyeRef.current) {
      leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, leftEyeScaleY, 0.22);
    }
    if (rightEyeRef.current) {
      rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, rightEyeScaleY, 0.25);
    }
    if (mouthRef.current) {
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, isSleeping ? 0.35 : 1, 0.15);
    }
    if (innerCoreRef.current) {
      innerCoreRef.current.intensity = glowIntensity;
    }

    if (isSleeping !== sleeping) setSleeping(isSleeping);
    if (zzzRef.current) {
      zzzRef.current.visible = isSleeping;
      if (isSleeping) {
        zzzRef.current.position.y = 0.65 + ((t * 0.45) % 0.7) * motion;
      }
    }
  });

  const trailColor =
    phase === 'HEALED'
      ? '#A3B18A'
      : fuelLevel < 0.25
        ? '#D64218'
        : '#FF6B42';

  const eyeColor =
    phase === 'HEALED'
      ? '#A3B18A'
      : phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED'
        ? '#D64218'
        : '#FF6B42';

  const trailActive = !reducedMotion && fuelLevel > 0.03 && phase !== 'FUEL_DEPLETED';

  const pumpkinBody = (
    <group ref={pumpkinRef} position={[-3.5, 3.2, 1.2]}>
      {/* Inner Warm Lantern Point Light */}
      <pointLight ref={innerCoreRef} color={eyeColor} intensity={2.2} distance={4.5} />

      {/* Ribbed body */}
      <mesh geometry={bodyGeo} castShadow>
        <meshPhysicalMaterial
          vertexColors
          roughness={0.55}
          clearcoat={0.35}
          clearcoatRoughness={0.6}
          sheen={0.4}
          sheenColor="#ffb070"
          emissive="#3a0e02"
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Dark inner cavity behind the carved face */}
      <mesh position={[0, 0, 0.18]} scale={[0.9, 0.7, 0.5]}>
        <sphereGeometry args={[0.32, 24, 16]} />
        <meshBasicMaterial color="#1a0702" />
      </mesh>

      {/* Curved stem */}
      <mesh geometry={stemGeo} castShadow>
        <meshStandardMaterial color="#5b6b3a" roughness={0.85} />
      </mesh>

      {/* Carved eyes (right one winks) */}
      <mesh ref={leftEyeRef} geometry={face.eye} position={[-0.12, 0.06, 0.335]} rotation={[0, -0.28, 0.1]}>
        <meshStandardMaterial
          color={eyeColor}
          emissive={eyeColor}
          emissiveIntensity={phase === 'FUEL_DEPLETED' ? 0.6 : 3.2}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={rightEyeRef} geometry={face.eye} position={[0.12, 0.06, 0.335]} rotation={[0, 0.28, -0.1]}>
        <meshStandardMaterial
          color={eyeColor}
          emissive={eyeColor}
          emissiveIntensity={phase === 'FUEL_DEPLETED' ? 0.6 : 3.2}
          toneMapped={false}
        />
      </mesh>

      {/* Toothy grin */}
      <mesh ref={mouthRef} geometry={face.mouth} position={[0, -0.07, 0.35]}>
        <meshStandardMaterial
          color={eyeColor}
          emissive={eyeColor}
          emissiveIntensity={phase === 'FUEL_DEPLETED' ? 0.4 : 2.6}
          toneMapped={false}
        />
      </mesh>

      {/* Subtle Sleeping Zzz indicator */}
      <group ref={zzzRef} visible={false} position={[0.25, 0.65, 0]}>
        {sleeping && <Html center distanceFactor={10} style={{ pointerEvents: 'none' }}>
          <div className="font-mono text-xs font-bold tracking-widest text-[#A3B18A] drop-shadow-[0_0_8px_rgba(163,177,138,0.8)] animate-pulse">
            Z z z
          </div>
        </Html>}
      </group>
    </group>
  );

  if (!trailActive) {
    return pumpkinBody;
  }

  return (
    <Trail
      width={0.45 + fuelLevel * 1.15}
      length={Math.max(2, Math.round(fuelLevel * 10))}
      color={new THREE.Color(trailColor)}
      attenuation={(w) => w * w}
    >
      {pumpkinBody}
    </Trail>
  );
}
