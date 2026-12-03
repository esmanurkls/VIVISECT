import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ScenePhase } from '../types';

interface ConduitPulsesProps {
  phase: ScenePhase;
  progress: number; // 0..1
  isPatchedRun: boolean;
  reducedMotion?: boolean;
}

export function ConduitPulses({
  phase,
  progress,
  isPatchedRun,
  reducedMotion = false
}: ConduitPulsesProps) {
  const pulseARef = useRef<THREE.Group>(null);
  const pulseBRef = useRef<THREE.Group>(null);

  const curveCheckoutToInventory = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.6, 1.5, 0),
        new THREE.Vector3(-2.3, 2.45, 0.35),
        new THREE.Vector3(0, 1.65, 0)
      ]),
    []
  );

  const curveInventoryToOrders = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.65, 0),
        new THREE.Vector3(2.3, 2.45, -0.35),
        new THREE.Vector3(4.6, 1.5, 0)
      ]),
    []
  );

  const tubeGeoA = useMemo(() => new THREE.TubeGeometry(curveCheckoutToInventory, 48, 0.032, 8, false), [curveCheckoutToInventory]);
  const tubeGeoB = useMemo(() => new THREE.TubeGeometry(curveInventoryToOrders, 48, 0.032, 8, false), [curveInventoryToOrders]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pA = pulseARef.current;
    const pB = pulseBRef.current;
    if (!pA || !pB) return;

    if (phase === 'PREVIEW_HEALTHY') {
      pA.visible = false;
      pB.visible = false;
      return;
    }

    pA.visible = true;
    pB.visible = true;

    const anim = reducedMotion ? progress : progress;

    // Map timeline progress 0..1 across Checkout->Inventory (0..0.55) and Inventory->Orders (0.55..1.0)
    if (anim <= 0.55) {
      const uA = THREE.MathUtils.clamp(anim / 0.55, 0, 1);
      const uB = THREE.MathUtils.clamp((anim - 0.04) / 0.51, 0, 1);
      curveCheckoutToInventory.getPointAt(uA, pA.position);
      curveCheckoutToInventory.getPointAt(uB, pB.position);
      pA.position.y += 0.1;
      pB.position.y -= 0.1;
    } else {
      const u2 = THREE.MathUtils.clamp((anim - 0.55) / 0.45, 0, 1);
      if (isPatchedRun) {
        // Patched: req_A proceeds cleanly to OrdersService, req_B is cleanly rejected (409) at Inventory
        curveInventoryToOrders.getPointAt(u2, pA.position);
        const bounce = Math.sin(Math.min(1, u2 * 2) * Math.PI) * 0.65;
        pB.position.set(-0.6 - bounce, 1.75 + Math.sin(t * 2) * 0.05, 0.35);
      } else {
        // Buggy race: BOTH pulses breach Inventory and race into OrdersService!
        curveInventoryToOrders.getPointAt(u2, pA.position);
        curveInventoryToOrders.getPointAt(Math.max(0, u2 - 0.06), pB.position);
        pA.position.y += 0.12;
        pB.position.y -= 0.12;
      }
    }
  });

  const faultOnFirstSegment = phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED';
  const dimSecondSegment = faultOnFirstSegment;

  const firstConduitColor = faultOnFirstSegment
    ? '#D64218'
    : phase === 'HEALED'
      ? '#A3B18A'
      : '#FF6B42';

  const secondConduitColor = dimSecondSegment
    ? '#2E3134'
    : phase === 'HEALED'
      ? '#A3B18A'
      : '#8B956E';

  return (
    <group>
      {/* Conduit 1: Checkout -> Inventory (Highlighted during race divergence) */}
      <mesh geometry={tubeGeoA}>
        <meshStandardMaterial
          color={firstConduitColor}
          emissive={firstConduitColor}
          emissiveIntensity={faultOnFirstSegment ? 1.8 : 1.1}
          transparent
          opacity={0.9}
          toneMapped={false}
        />
      </mesh>

      {/* Conduit 2: Inventory -> Orders (Dimmed when failure isolated upstream) */}
      <mesh geometry={tubeGeoB}>
        <meshStandardMaterial
          color={secondConduitColor}
          emissive={secondConduitColor}
          emissiveIntensity={dimSecondSegment ? 0.1 : 0.95}
          transparent
          opacity={dimSecondSegment ? 0.28 : 0.85}
          toneMapped={false}
        />
      </mesh>

      {/* Request A Glowing Pulse */}
      <group ref={pulseARef}>
        <mesh>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshStandardMaterial
            color={isPatchedRun ? '#A3B18A' : '#FF6B42'}
            emissive={isPatchedRun ? '#A3B18A' : '#FF6B42'}
            emissiveIntensity={2.6}
            toneMapped={false}
          />
        </mesh>
        <Html position={[0, 0.28, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
          <span className="px-1.5 py-0.5 rounded bg-[#171819]/90 border border-[#2E3134] font-mono text-[9px] text-[#F2EFE9] whitespace-nowrap">
            req_A
          </span>
        </Html>
      </group>

      {/* Request B Glowing Pulse */}
      <group ref={pulseBRef}>
        <mesh>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshStandardMaterial
            color={isPatchedRun ? '#8B956E' : '#D64218'}
            emissive={isPatchedRun ? '#8B956E' : '#D64218'}
            emissiveIntensity={2.6}
            toneMapped={false}
          />
        </mesh>
        <Html position={[0, -0.32, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
          <span
            className={`px-1.5 py-0.5 rounded bg-[#171819]/90 border font-mono text-[9px] whitespace-nowrap ${
              isPatchedRun ? 'border-[#8B956E] text-[#A3B18A]' : 'border-[#D64218] text-[#FF6B42]'
            }`}
          >
            {isPatchedRun ? 'req_B (409)' : 'req_B (RACE)'}
          </span>
        </Html>
      </group>
    </group>
  );
}
