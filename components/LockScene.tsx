"use client";
// 3D hero: a padlock built from the price ladder. Scrolling opens the rungs.
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Float, RoundedBox } from "@react-three/drei";
import { useRef } from "react";
import type { MotionValue } from "motion/react";
import * as THREE from "three";

const RUNGS = [{ w: 3.0, c: "#0f766e" }, { w: 2.6, c: "#0d9488" }, { w: 2.2, c: "#14b8a6" }, { w: 1.8, c: "#2dd4bf" }, { w: 1.4, c: "#5eead4" }];

function Lock({ progress, still }: { progress: MotionValue<number>; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const shackle = useRef<THREE.Group>(null);
  const rungs = useRef<(THREE.Group | null)[]>([]);
  useFrame((state, dt) => {
    const p = progress.get();
    const g = group.current;
    if (!g) return;
    const targetY = still ? -0.35 : -0.35 + p * Math.PI * 0.9 + state.pointer.x * 0.25;
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, targetY, 4, dt);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, still ? 0.08 : 0.08 - state.pointer.y * 0.15, 4, dt);
    const open = Math.min(1, Math.max(0, (p - 0.15) * 2));
    rungs.current.forEach((r, i) => {
      if (!r) return;
      r.position.y = THREE.MathUtils.damp(r.position.y, 0.35 - i * (0.42 + open * 0.28), 6, dt);
      r.position.x = THREE.MathUtils.damp(r.position.x, open * (i - 2) * 0.22, 6, dt);
    });
    if (shackle.current) shackle.current.position.y = THREE.MathUtils.damp(shackle.current.position.y, 0.75 + open * 0.75, 6, dt);
  });
  return (
    <group ref={group} position={[0, 0.25, 0]}>
      <group ref={shackle} position={[0, 0.75, 0]}>
        <mesh><torusGeometry args={[0.85, 0.2, 24, 64, Math.PI]} /><meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} /></mesh>
        {[-0.85, 0.85].map((x) => <mesh key={x} position={[x, -0.2, 0]}><cylinderGeometry args={[0.2, 0.2, 0.4, 24]} /><meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} /></mesh>)}
      </group>
      {RUNGS.map((r, i) => (
        <group key={i} ref={(el) => { rungs.current[i] = el; }} position={[0, 0.35 - i * 0.42, 0]}>
          <RoundedBox args={[r.w, 0.34, 0.9]} radius={0.09} smoothness={4}><meshStandardMaterial color={r.c} metalness={0.35} roughness={0.32} /></RoundedBox>
        </group>
      ))}
    </group>
  );
}

export default function LockScene({ progress, still }: { progress: MotionValue<number>; still: boolean }) {
  return (
    <Canvas camera={{ position: [0, 0, 7], fov: 38 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 5, 6]} intensity={2.2} />
      <directionalLight position={[-5, -1, 3]} intensity={0.8} color="#99f6e4" />
      <Float speed={still ? 0 : 1.4} rotationIntensity={still ? 0 : 0.15} floatIntensity={still ? 0 : 0.5}>
        <Lock progress={progress} still={still} />
      </Float>
      <ContactShadows position={[0, -2.6, 0]} opacity={0.3} scale={9} blur={2.6} far={4} />
    </Canvas>
  );
}
