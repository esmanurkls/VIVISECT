import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { Theme } from '../themes';

function Bat({ radius, height, speed, offset }: { radius: number; height: number; speed: number; offset: number }) {
  const ref = useRef<THREE.Group>(null);
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.18, 0.14, 0.36, 0.06);
    s.lineTo(0.3, -0.02);
    s.lineTo(0.24, 0.03);
    s.lineTo(0.17, -0.03);
    s.lineTo(0.1, 0.02);
    s.lineTo(0, -0.04);
    return new THREE.ShapeGeometry(s);
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime * speed + offset;
    if (ref.current) {
      ref.current.position.set(Math.cos(t) * radius, height + Math.sin(t * 2.3) * 0.4, Math.sin(t) * radius - 4);
      ref.current.rotation.y = -t - Math.PI / 2;
    }
    const flap = Math.sin(state.clock.elapsedTime * 14 + offset) * 0.7;
    if (left.current) left.current.rotation.y = flap;
    if (right.current) right.current.rotation.y = Math.PI - flap;
  });
  return (
    <group ref={ref} scale={0.9}>
      <mesh>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
      <mesh ref={left} geometry={wing}>
        <meshBasicMaterial color="#050505" side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={right} geometry={wing}>
        <meshBasicMaterial color="#050505" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Moon, stars, drifting embers and a few bats — shared by every scene. */
export function Atmosphere({ theme, reducedMotion, spread = 14 }: { theme: Theme; reducedMotion: boolean; spread?: number }) {
  return (
    <>
      <Stars radius={60} depth={30} count={reducedMotion ? 250 : 1000} factor={2.4} saturation={0} fade />
      <group position={[-spread * 0.9, spread * 0.75, -spread * 2.2]}>
        <mesh>
          <sphereGeometry args={[1.6, 48, 48]} />
          <meshBasicMaterial color={theme.moon} toneMapped={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[2.6, 32, 32]} />
          <meshBasicMaterial color={theme.moonGlow} transparent opacity={0.12} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[4.2, 32, 32]} />
          <meshBasicMaterial color={theme.moonGlow} transparent opacity={0.05} depthWrite={false} />
        </mesh>
        <pointLight color={theme.moonGlow} intensity={0.6} distance={60} />
      </group>
      {!reducedMotion && (
        <>
          <Sparkles count={60} scale={[spread * 1.6, 5, spread]} position={[0, 2.5, 0]} size={2.2} speed={0.25} color={theme.fireflies} opacity={0.7} />
          <Bat radius={spread * 0.7} height={6.5} speed={0.35} offset={0} />
          <Bat radius={spread * 0.85} height={7.4} speed={0.28} offset={2.1} />
          <Bat radius={spread * 0.6} height={5.8} speed={0.42} offset={4.4} />
        </>
      )}
    </>
  );
}
