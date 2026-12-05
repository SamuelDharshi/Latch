"use client";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

type P3 = [number, number, number];
export const M = ({ c, r = 0.85, m = 0 }: { c: string; r?: number; m?: number }) => <meshStandardMaterial color={c} roughness={r} metalness={m} />;
export const Box = ({ p, s, c, ry = 0 }: { p: P3; s: P3; c: string; ry?: number }) => <mesh position={p} rotation={[0, ry, 0]} castShadow receiveShadow><boxGeometry args={s} /><M c={c} /></mesh>;
export const Cyl = ({ p, a, c, seg = 24 }: { p: P3; a: [number, number, number]; c: string; seg?: number }) => <mesh position={p} castShadow receiveShadow><cylinderGeometry args={[a[0], a[1], a[2], seg]} /><M c={c} /></mesh>;
const Roof = ({ p, w, h, c }: { p: P3; w: number; h: number; c: string }) => <mesh position={p} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[w, h, 4]} /><M c={c} /></mesh>;
const Windows = ({ x, z, y, n, gap }: { x: number; z: number; y: number; n: number; gap: number }) => <>{Array.from({ length: n }, (_, i) => <Box key={i} p={[x + i * gap, y, z]} s={[0.45, 0.6, 0.08]} c="#33535c" />)}</>;

export function Tree({ p, s = 1, c = "#5f8a3f" }: { p: P3; s?: number; c?: string }) {
  return <group position={p} scale={s}><Cyl p={[0, 0.5, 0]} a={[0.12, 0.18, 1]} c="#7a5236" seg={8} />{([[0, 1.35, 0, 0.7], [0.4, 1.1, 0.2, 0.45], [-0.35, 1.15, -0.2, 0.5]] as const).map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} castShadow><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={c} flatShading /></mesh>)}</group>;
}
export const Bench = ({ p, ry = 0 }: { p: P3; ry?: number }) => <group position={p} rotation={[0, ry, 0]}><Box p={[0, 0.3, 0]} s={[1.3, 0.12, 0.45]} c="#a8764a" /><Box p={[0, 0.58, -0.2]} s={[1.3, 0.32, 0.08]} c="#a8764a" /><Box p={[-0.5, 0.14, 0]} s={[0.1, 0.28, 0.4]} c="#4a3a2c" /><Box p={[0.5, 0.14, 0]} s={[0.1, 0.28, 0.4]} c="#4a3a2c" /></group>;
export const Lamp = ({ p }: { p: P3 }) => <group position={p}><Cyl p={[0, 0.8, 0]} a={[0.05, 0.07, 1.6]} c="#3a3f45" seg={8} /><mesh position={[0, 1.7, 0]}><sphereGeometry args={[0.16, 12, 12]} /><meshStandardMaterial color="#ffe7a8" emissive="#ffcf5a" emissiveIntensity={0.9} /></mesh></group>;

export function Lighthouse({ p }: { p: P3 }) {
  const beam = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (beam.current) beam.current.rotation.y += dt * 0.7; });
  return <group position={p}>
    <Cyl p={[0, 0.35, 0]} a={[2, 2.2, 0.7]} c="#b9ab93" />
    {[0, 1, 2, 3, 4].map((i) => <Cyl key={i} p={[0, 1.3 + i * 1.15, 0]} a={[1.15 - i * 0.12, 1.27 - i * 0.12, 1.15]} c={i % 2 ? "#f4efe4" : "#0f766e"} />)}
    <Cyl p={[0, 6.55, 0]} a={[0.95, 0.95, 0.18]} c="#3a3f45" />
    <mesh position={[0, 7.1, 0]}><cylinderGeometry args={[0.55, 0.55, 0.9, 12]} /><meshStandardMaterial color="#fff3c4" emissive="#ffd766" emissiveIntensity={1.2} /></mesh>
    <Cyl p={[0, 7.85, 0]} a={[0.05, 0.75, 0.65]} c="#c4553a" />
    <group ref={beam} position={[0, 7.1, 0]}><mesh position={[2.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}><coneGeometry args={[0.75, 4.6, 20, 1, true]} /><meshBasicMaterial color="#ffe9a0" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} /></mesh></group>
  </group>;
}

export function Airfield() {
  const plane = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { const t = clock.elapsedTime * 0.35; const g = plane.current; if (g) { g.position.set(-18 + Math.cos(t) * 8, 8 + Math.sin(t * 2) * 0.4, Math.sin(t) * 6); g.rotation.set(0, -t - Math.PI / 2, 0.18); } });
  return <group>
    <Box p={[-18, 0.04, 3.8]} s={[11, 0.06, 2.2]} c="#565b61" />
    {[-22, -20, -18, -16, -14].map((x) => <Box key={x} p={[x, 0.09, 3.8]} s={[0.9, 0.02, 0.14]} c="#f4efe4" />)}
    <Box p={[-20.8, 1.1, -2.4]} s={[4.6, 2.2, 3.4]} c="#e9dfcc" /><Box p={[-20.8, 2.35, -2.4]} s={[4.9, 0.3, 3.7]} c="#c4553a" />
    <Windows x={-22.4} z={-0.66} y={1.15} n={4} gap={1.05} />
    <Cyl p={[-15.6, 1.9, -2.6]} a={[0.55, 0.75, 3.8]} c="#e9dfcc" /><Cyl p={[-15.6, 4.2, -2.6]} a={[1.25, 0.9, 0.9]} c="#33535c" seg={8} /><Cyl p={[-15.6, 4.85, -2.6]} a={[1.35, 1.35, 0.25]} c="#c4553a" seg={8} /><Cyl p={[-15.6, 5.5, -2.6]} a={[0.04, 0.04, 1.1]} c="#3a3f45" />
    <group ref={plane}><mesh rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.34, 1.9, 8, 16]} /><M c="#f7f4ee" r={0.4} /></mesh><Box p={[0.1, 0, 0]} s={[0.7, 0.08, 3.4]} c="#0f766e" /><Box p={[-1.05, 0.38, 0]} s={[0.45, 0.65, 0.08]} c="#0f766e" /><Box p={[-1.1, 0.08, 0]} s={[0.4, 0.06, 1.2]} c="#0f766e" /></group>
    <Tree p={[-23.6, 0, 1]} /><Tree p={[-13, 0, -4.4]} s={0.8} c="#d99a2b" />
  </group>;
}

export function PostHouse() {
  return <group>
    <Box p={[19, 1.5, -2]} s={[5.4, 3, 3.6]} c="#d7a35f" /><Roof p={[19, 3.9, -2]} w={4.1} h={1.9} c="#7a3b2e" />
    <Box p={[19, 0.8, -0.16]} s={[1, 1.6, 0.1]} c="#4a3a2c" /><Windows x={17} z={-0.16} y={1.7} n={2} gap={0.8} /><Windows x={20.2} z={-0.16} y={1.7} n={2} gap={0.8} />
    <Box p={[19, 2.75, -0.1]} s={[2.4, 0.5, 0.14]} c="#f4efe4" />
    {([[14.2, -2.4], [14.9, -2.9], [14.4, -3.4]] as const).map(([x, z], i) => <Box key={i} p={[x, 0.32 + (i === 2 ? 0.55 : 0), z]} s={[0.65, 0.6, 0.65]} c="#b98a55" ry={i * 0.5} />)}
    <Box p={[22, 0.65, 2]} s={[0.55, 0.75, 0.45]} c="#c4553a" /><Cyl p={[22, 0.15, 2]} a={[0.07, 0.07, 0.3]} c="#3a3f45" />
    {([[15.4, 2.9], [15.9, 3.3], [15.3, 3.8]] as const).map(([x, z], i) => <Cyl key={i} p={[x, 0.12 + i * 0.01, z]} a={[0.34, 0.34, 0.22]} c="#e8b730" />)}
    <Tree p={[23, 0, -4]} c="#d97a8e" /><Tree p={[13.4, 0, 4.2]} s={0.75} />
  </group>;
}

export function ClockTower() {
  const hand = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (hand.current) hand.current.rotation.z = -clock.elapsedTime * 0.6; });
  return <group position={[0, 0, -19.5]}>
    <Box p={[0, 0.4, 0]} s={[4, 0.8, 4]} c="#b9ab93" /><Box p={[0, 3.2, 0]} s={[2.6, 4.8, 2.6]} c="#a95f45" />
    <Box p={[0, 6.4, 0]} s={[3, 1.8, 3]} c="#e9dfcc" /><Roof p={[0, 8.2, 0]} w={2.4} h={1.8} c="#2f4a52" />
    <mesh position={[0, 6.4, 1.53]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.72, 0.72, 0.06, 32]} /><M c="#fbf7ee" /></mesh>
    <group position={[0, 6.4, 1.6]}><mesh ref={hand}><boxGeometry args={[0.08, 1.15, 0.04]} /><M c="#0f766e" /></mesh><Box p={[0.18, 0, 0]} s={[0.42, 0.1, 0.04]} c="#2b2b2b" /></group>
    <Box p={[0, 1.5, 1.33]} s={[0.9, 1.4, 0.1]} c="#4a3a2c" /><Tree p={[-3.8, 0, 2.5]} c="#d99a2b" /><Tree p={[3.9, 0, -2.6]} />
  </group>;
}

export function Plaza() {
  return <group>
    <Lighthouse p={[-3, 0, -3]} />
    <Cyl p={[2.8, 0.2, -2.8]} a={[1.5, 1.6, 0.4]} c="#b9ab93" /><Cyl p={[2.8, 0.42, -2.8]} a={[1.25, 1.25, 0.06]} c="#6fb4b8" />
    <RoundedBox args={[0.9, 0.9, 0.5]} radius={0.1} position={[2.8, 1.1, -2.8]} castShadow><M c="#0f766e" r={0.4} /></RoundedBox>
    <mesh position={[2.8, 1.6, -2.8]} castShadow><torusGeometry args={[0.3, 0.1, 12, 32, Math.PI]} /><M c="#d9dee3" r={0.3} m={0.8} /></mesh>
    <Bench p={[3, 0, 4.2]} ry={Math.PI} /><Bench p={[-3, 0, 4.2]} ry={Math.PI} /><Lamp p={[-5, 0, 3.4]} /><Lamp p={[5, 0, 3.4]} /><Lamp p={[1.4, 0, -5.2]} />
    <Tree p={[4.7, 0, -4.7]} s={1.2} /><Tree p={[-4.9, 0, 5]} s={0.8} c="#d97a8e" />
  </group>;
}
