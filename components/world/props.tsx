"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

export type P3 = [number, number, number];
export const M = ({ c, r = 0.85, m = 0 }: { c: string; r?: number; m?: number }) => <meshStandardMaterial color={c} roughness={r} metalness={m} />;
export const Box = ({ p, s, c, ry = 0 }: { p: P3; s: P3; c: string; ry?: number }) => <mesh position={p} rotation={[0, ry, 0]} castShadow receiveShadow><boxGeometry args={s} /><M c={c} /></mesh>;
export const Cyl = ({ p, a, c, seg = 24, m = 0 }: { p: P3; a: [number, number, number]; c: string; seg?: number; m?: number }) => <mesh position={p} castShadow receiveShadow><cylinderGeometry args={[a[0], a[1], a[2], seg]} /><M c={c} r={m ? 0.3 : 0.85} m={m} /></mesh>;
const Ball = ({ p, r, c, m = 0 }: { p: P3; r: number; c: string; m?: number }) => <mesh position={p} castShadow><sphereGeometry args={[r, 24, 18]} /><M c={c} r={m ? 0.3 : 0.8} m={m} /></mesh>;
const Pyramid = ({ p, w, h, c, seg = 4 }: { p: P3; w: number; h: number; c: string; seg?: number }) => <mesh position={p} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[w, h, seg]} /><M c={c} /></mesh>;

function windowTexture(wall: string, glass: string, lit: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = wall; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x * 7 + y * 5) % 11 === 0 ? lit : glass; g.fillRect(x * 16 + 4, y * 16 + 3, 8, 10); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A building block with a real window grid. */
export function Tower({ p, s, wall, glass = "#2f4a5c", lit = "#ffd983", roof }: { p: P3; s: P3; wall: string; glass?: string; lit?: string; roof?: string }) {
  const [w, h, d] = s;
  const [mx, mz] = useMemo(() => {
    const make = (wide: number) => { const t = windowTexture(wall, glass, lit); t.repeat.set(Math.max(1, Math.round(wide / 1.4)), Math.max(1, Math.round(h / 1.6))); return t; };
    return [make(d), make(w)];
  }, [w, h, d, wall, glass, lit]);
  return <group position={p}>
    <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={s} />
      {[mx, mx, null, null, mz, mz].map((t, i) => <meshStandardMaterial key={i} attach={`material-${i}`} map={t ?? undefined} color={t ? "#ffffff" : roof ?? wall} roughness={0.7} />)}
    </mesh>
    <Box p={[0, h + 0.1, 0]} s={[w * 0.5, 0.2, d * 0.5]} c={roof ?? "#6c6a66"} />
  </group>;
}

export function Tree({ p, s = 1, c = "#5f8a3f" }: { p: P3; s?: number; c?: string }) {
  return <group position={p} scale={s}><Cyl p={[0, 0.5, 0]} a={[0.12, 0.18, 1]} c="#7a5236" seg={8} />{([[0, 1.35, 0, 0.7], [0.4, 1.1, 0.2, 0.45], [-0.35, 1.15, -0.2, 0.5]] as const).map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} castShadow><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={c} flatShading /></mesh>)}</group>;
}
const Palm = ({ p, s = 1 }: { p: P3; s?: number }) => <group position={p} scale={s}><mesh position={[0.1, 1.1, 0]} rotation={[0, 0, -0.1]} castShadow><cylinderGeometry args={[0.1, 0.17, 2.2, 8]} /><M c="#9a7048" /></mesh>{[0, 1, 2, 3, 4, 5].map((i) => <group key={i} position={[0.22, 2.2, 0]} rotation={[0, (i * Math.PI) / 3, -0.35]}><mesh position={[0.55, 0, 0]} castShadow><boxGeometry args={[1.15, 0.05, 0.32]} /><M c="#3f8a4c" /></mesh></group>)}</group>;
export const Lamp = ({ p }: { p: P3 }) => <group position={p}><Cyl p={[0, 0.8, 0]} a={[0.05, 0.07, 1.6]} c="#3a3f45" seg={8} /><mesh position={[0, 1.7, 0]}><sphereGeometry args={[0.16, 12, 12]} /><meshStandardMaterial color="#ffe7a8" emissive="#ffcf5a" emissiveIntensity={0.9} /></mesh></group>;
const Road = ({ p, s }: { p: V2; s: V2 }) => <group><Box p={[p[0], 0.03, p[1]]} s={[s[0], 0.04, s[1]]} c="#4c4f55" />{Array.from({ length: Math.floor(Math.max(...s) / 2) }, (_, i) => { const along = s[0] > s[1]; const k = -Math.max(...s) / 2 + 1 + i * 2; return <Box key={i} p={[p[0] + (along ? k : 0), 0.06, p[1] + (along ? 0 : k)]} s={along ? [0.8, 0.02, 0.1] : [0.1, 0.02, 0.8]} c="#f2d65c" />; })}</group>;
type V2 = [number, number];

function Taxi({ z, speed, offset }: { z: number; speed: number; offset: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (g.current) { const t = (clock.elapsedTime * speed + offset) % 18; g.current.position.x = speed > 0 ? -9 + t : 9 + t; } });
  return <group ref={g} position={[0, 0.3, z]}><Box p={[0, 0, 0]} s={[1.2, 0.34, 0.62]} c="#f5b81f" /><Box p={[-0.05, 0.3, 0]} s={[0.62, 0.28, 0.56]} c="#f8cc52" /><Box p={[-0.05, 0.5, 0]} s={[0.22, 0.1, 0.16]} c="#222" />{[[-0.38, 0.33], [0.38, 0.33], [-0.38, -0.33], [0.38, -0.33]].map(([x, w]) => <mesh key={`${x}${w}`} position={[x, -0.17, w]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.14, 0.14, 0.08, 12]} /><M c="#222" /></mesh>)}</group>;
}

/** Empire State style tower: the agent's office, with a live beacon. */
function AgentTower({ p }: { p: P3 }) {
  const beacon = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (beacon.current) beacon.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.25); });
  return <group position={p}>
    <Tower p={[0, 0, 0]} s={[4.4, 4, 3.8]} wall="#d8cbb0" /><Tower p={[0, 4, 0]} s={[3.2, 4.5, 2.8]} wall="#d8cbb0" /><Tower p={[0, 8.5, 0]} s={[2.1, 3, 1.9]} wall="#d8cbb0" />
    <Cyl p={[0, 12.1, 0]} a={[0.45, 0.8, 1.2]} c="#c9d2d8" seg={8} m={0.7} /><Cyl p={[0, 13.7, 0]} a={[0.04, 0.16, 2.2]} c="#c9d2d8" m={0.8} />
    <mesh ref={beacon} position={[0, 14.9, 0]}><sphereGeometry args={[0.2, 16, 16]} /><meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={2.5} /></mesh>
  </group>;
}

export function Manhattan() {
  return <group>
    <Road p={[0, 6.2]} s={[20, 2.6]} /><Road p={[4, -2]} s={[2, 13.4]} />
    <Taxi z={5.6} speed={3} offset={0} /><Taxi z={5.6} speed={3} offset={9} /><Taxi z={6.9} speed={-2.4} offset={4} />
    <AgentTower p={[-3.6, 0, -3.6]} />
    <Tower p={[-8.2, 0, -6.8]} s={[2.6, 7, 2.6]} wall="#9a5b47" /><Tower p={[-8.3, 0, -2.6]} s={[2.4, 5, 2.4]} wall="#7d8b99" glass="#b8d8e8" />
    <Tower p={[0.8, 0, -7]} s={[2.6, 9, 2.4]} wall="#5f7f99" glass="#a9d3e6" roof="#3f5566" /><Tower p={[7.8, 0, -6.8]} s={[3, 6, 3]} wall="#c28f5c" />
    <Tower p={[7.9, 0, -2.4]} s={[2.4, 8, 2.4]} wall="#44505c" glass="#8fc4d8" /><Tower p={[7.9, 0, 1.2]} s={[2.4, 3.2, 2.2]} wall="#b36a55" />
    <Lamp p={[-7, 0, 4.6]} /><Lamp p={[2.4, 0, 4.6]} /><Lamp p={[6, 0, 4.6]} /><Tree p={[-7.5, 0, 2]} s={0.8} /><Tree p={[1.2, 0, 8.3]} s={0.7} /><Tree p={[-4, 0, 8.3]} s={0.7} c="#d99a2b" />
  </group>;
}

function BurjKhalifa({ p }: { p: P3 }) {
  const tiers: [number, number][] = [[1.9, 3.4], [1.55, 3], [1.22, 2.8], [0.94, 2.6], [0.68, 2.4], [0.46, 2.1], [0.28, 1.8]];
  let y = 0;
  return <group position={p}>
    <Cyl p={[0, 0.2, 0]} a={[2.7, 2.9, 0.4]} c="#d9d2c4" />
    {tiers.map(([r, h], i) => { const at = y + h / 2; y += h; return <group key={i}>
      {[0, 1, 2].map((k) => { const a = (k * Math.PI * 2) / 3 + i * 0.5; return <Cyl key={k} p={[Math.cos(a) * r * 0.45, at - k * 0.22, Math.sin(a) * r * 0.45]} a={[r * 0.5, r * 0.56, h]} c={i % 2 ? "#dcebf3" : "#c6dcea"} seg={14} m={0.15} />; })}
      <Cyl p={[0, y, 0]} a={[r * 0.62, r * 0.62, 0.12]} c="#ffffff" seg={14} m={0.1} /></group>; })}
    <Cyl p={[0, 19.4, 0]} a={[0.03, 0.16, 2.8]} c="#eef3f6" m={0.3} />
  </group>;
}
const SailHotel = ({ p }: { p: P3 }) => <group position={p}><Cyl p={[0, 0.2, 0]} a={[1.5, 1.7, 0.4]} c="#d9d2c4" /><mesh position={[0, 0.4, 0]} castShadow><cylinderGeometry args={[0.05, 1.5, 7, 3, 1]} /><M c="#f6f4ee" r={0.4} /></mesh><mesh position={[0, 3.6, 0]} rotation={[0, -0.5, 0]} scale={[1, 1, 0.45]} castShadow><coneGeometry args={[1.35, 7, 32, 1, false, 0, Math.PI]} /><meshStandardMaterial color="#f6f4ee" side={THREE.DoubleSide} /></mesh><Box p={[-0.7, 4, 0.1]} s={[0.18, 8, 0.18]} c="#c9d2d8" /></group>;

export function Dubai() {
  const plane = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { const t = clock.elapsedTime * 0.28; const g = plane.current; if (g) { g.position.set(-27 + Math.cos(t) * 13, 12 + Math.sin(t * 2) * 0.5, 1 + Math.sin(t) * 9); g.rotation.set(0, -t - Math.PI / 2, 0.18); } });
  return <group>
    <BurjKhalifa p={[-30.5, 0, -2.5]} /><SailHotel p={[-22, 0, -4]} />
    <Tower p={[-34, 0, 3]} s={[2, 5.5, 2]} wall="#c9a86a" glass="#6fb6c9" /><Tower p={[-26, 0, -5.4]} s={[1.8, 7, 1.8]} wall="#8fb0c2" glass="#dff2f8" />
    <Box p={[-28, 0.05, 7.4]} s={[14, 0.06, 2]} c="#565b61" />{[-33, -31, -29, -27, -25, -23].map((x) => <Box key={x} p={[x, 0.1, 7.4]} s={[0.9, 0.02, 0.12]} c="#f4efe4" />)}
    <group ref={plane}><mesh rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.34, 1.9, 8, 16]} /><M c="#f7f4ee" r={0.4} /></mesh><Box p={[0.1, 0, 0]} s={[0.7, 0.08, 3.4]} c="#0f766e" /><Box p={[-1.05, 0.38, 0]} s={[0.45, 0.65, 0.08]} c="#c4553a" /><Box p={[-1.1, 0.08, 0]} s={[0.4, 0.06, 1.2]} c="#0f766e" /></group>
    <Palm p={[-34.5, 0, -5]} /><Palm p={[-20.5, 0, 1.5]} s={0.9} /><Palm p={[-33, 0, 5.4]} s={0.8} /><Palm p={[-19.8, 0, -6]} s={1.1} /><Palm p={[-26, 0, 2]} s={0.75} />
  </group>;
}

function Pagoda({ p, tiers = 5 }: { p: P3; tiers?: number }) {
  return <group position={p}><Box p={[0, 0.3, 0]} s={[4.2, 0.6, 4.2]} c="#b9ab93" />
    {Array.from({ length: tiers }, (_, i) => { const w = 2.6 - i * 0.34, y = 0.6 + i * 1.45; return <group key={i}><Box p={[0, y + 0.5, 0]} s={[w, 1, w]} c="#b5332a" /><Box p={[0, y + 0.5, w / 2 + 0.01]} s={[w * 0.35, 0.65, 0.05]} c="#f2c56b" /><Pyramid p={[0, y + 1.22, 0]} w={w * 1.12} h={0.5} c="#2f4a45" />{[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[sx * w * 0.76, y + 1.12, sz * w * 0.76]} s={[0.18, 0.18, 0.18]} c="#e8b730" />))}</group>; })}
    <Cyl p={[0, 0.6 + tiers * 1.45 + 0.5, 0]} a={[0.05, 0.12, 1]} c="#e8b730" m={0.8} /></group>;
}
const PearlTower = ({ p }: { p: P3 }) => <group position={p}>{[0, 1, 2].map((k) => { const a = (k * Math.PI * 2) / 3; return <mesh key={k} position={[Math.cos(a) * 0.9, 1.5, Math.sin(a) * 0.9]} rotation={[Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]} castShadow><cylinderGeometry args={[0.18, 0.22, 3.4, 10]} /><M c="#d9d2c8" /></mesh>; })}<Cyl p={[0, 4.4, 0]} a={[0.3, 0.3, 9]} c="#d9d2c8" /><Ball p={[0, 3.2, 0]} r={1.35} c="#c2477a" m={0.45} /><Ball p={[0, 7.6, 0]} r={0.95} c="#c2477a" m={0.45} /><Ball p={[0, 9.7, 0]} r={0.45} c="#c2477a" m={0.45} /><Cyl p={[0, 11.4, 0]} a={[0.03, 0.1, 3]} c="#e9e4da" m={0.7} /></group>;
const Gate = ({ p }: { p: P3 }) => <group position={p}>{[-1.4, 1.4].map((x) => <Cyl key={x} p={[x, 1.3, 0]} a={[0.18, 0.2, 2.6]} c="#b5332a" seg={12} />)}<Box p={[0, 2.5, 0]} s={[3.8, 0.28, 0.4]} c="#b5332a" /><Box p={[0, 2.95, 0]} s={[4.4, 0.2, 0.75]} c="#2f4a45" /><Box p={[0, 2.18, 0]} s={[1.3, 0.34, 0.16]} c="#e8b730" />{[-0.8, 0.8].map((x) => <mesh key={x} position={[x, 1.85, 0]}><sphereGeometry args={[0.24, 16, 12]} /><meshStandardMaterial color="#e4442f" emissive="#c8301c" emissiveIntensity={0.8} /></mesh>)}</group>;

export function MoneyQuarter() {
  return <group>
    <Pagoda p={[22.5, 0, -2.5]} /><PearlTower p={[31.5, 0, -3.5]} />
    <Tower p={[27, 0, -5.4]} s={[2.4, 10, 2.4]} wall="#56788c" glass="#b5dbe6" roof="#354d5c" /><Tower p={[33.8, 0, 2.4]} s={[2.4, 4.5, 2.4]} wall="#a8433a" glass="#f2c56b" /><Tower p={[19.6, 0, -6]} s={[1.8, 5, 1.8]} wall="#d6c19a" />
    <Gate p={[22, 0, 3.5]} /><Road p={[28, 7]} s={[15, 1.8]} />
    {([[29.4, 2.4], [30.1, 2.9], [29.5, 3.5]] as const).map(([x, z], i) => <Cyl key={i} p={[x, 0.12 + i * 0.01, z]} a={[0.36, 0.36, 0.24]} c="#e8b730" m={0.6} />)}
    <Tree p={[34.5, 0, -6]} c="#d97a8e" /><Tree p={[19.5, 0, 0.5]} c="#d97a8e" s={0.85} /><Tree p={[32, 0, 5]} c="#d97a8e" s={0.7} />
  </group>;
}

export function Brooklyn() {
  const hand = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (hand.current) hand.current.rotation.z = -clock.elapsedTime * 0.6; });
  return <group>
    <group position={[0, 0, -29]}>
      <Tower p={[0, 0, 0]} s={[2.8, 6, 2.8]} wall="#a95f45" lit="#ffe2a0" /><Box p={[0, 7, 0]} s={[3.2, 2, 3.2]} c="#e9dfcc" /><Pyramid p={[0, 9, 0]} w={2.5} h={2} c="#2f4a52" />
      <mesh position={[0, 7, 1.63]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.8, 0.8, 0.06, 32]} /><M c="#fbf7ee" /></mesh>
      <group position={[0, 7, 1.7]}><mesh ref={hand}><boxGeometry args={[0.09, 1.3, 0.04]} /><M c="#0f766e" /></mesh><Box p={[0.2, 0, 0]} s={[0.46, 0.1, 0.04]} c="#2b2b2b" /></group>
    </group>
    {[-7, -4.4, 4.4, 7].map((x, i) => <Tower key={x} p={[x, 0, -31]} s={[2.4, 3 + (i % 2), 2.4]} wall={["#9a4f3c", "#b8795a", "#7e463a", "#c09070"][i]} />)}
    <Tower p={[-7.2, 0, -26]} s={[2.4, 2.6, 2.2]} wall="#8c6a55" /><Tower p={[7.2, 0, -26]} s={[2.4, 3.4, 2.2]} wall="#a35a46" />
    <Tree p={[-4, 0, -22]} c="#d99a2b" /><Tree p={[5, 0, -22]} /><Lamp p={[-2, 0, -22]} /><Lamp p={[3, 0, -26]} />
  </group>;
}

export function Liberty({ p }: { p: P3 }) {
  const g = "#6fbfae";
  return <group position={p}><Cyl p={[0, -0.9, 0]} a={[2.2, 2.5, 1.2]} c="#9d8f78" seg={10} /><Box p={[0, 0.4, 0]} s={[1.8, 1.4, 1.8]} c="#c9b99a" /><Box p={[0, 1.4, 0]} s={[1.2, 0.7, 1.2]} c="#c9b99a" /><Cyl p={[0, 2.9, 0]} a={[0.28, 0.65, 2.4]} c={g} seg={12} /><Ball p={[0, 4.4, 0]} r={0.28} c={g} />{[-2, -1, 0, 1, 2].map((i) => <mesh key={i} position={[i * 0.14, 4.75 - Math.abs(i) * 0.05, 0]} rotation={[0, 0, -i * 0.35]}><coneGeometry args={[0.05, 0.34, 6]} /><M c={g} /></mesh>)}<mesh position={[0.46, 4.4, 0]} rotation={[0, 0, -0.45]} castShadow><cylinderGeometry args={[0.09, 0.11, 1.3, 8]} /><M c={g} /></mesh><mesh position={[0.76, 5.15, 0]}><sphereGeometry args={[0.2, 12, 12]} /><meshStandardMaterial color="#ffd25a" emissive="#ffb120" emissiveIntensity={1.6} /></mesh></group>;
}

/** Suspension bridge with towers and cables. */
export function Bridge({ a, b }: { a: V2; b: V2 }) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) + 1.2;
  const cables = useMemo(() => [-1.25, 1.25].map((z) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.5, 0.5], [-0.27, 3.6], [0, 1.1], [0.27, 3.6], [0.5, 0.5]].map(([x, y]) => new THREE.Vector3(x * len, y, z))), 60, 0.05, 6)), [len]);
  return <group position={[(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
    <Box p={[0, -0.13, 0]} s={[len, 0.22, 2.5]} c="#6b6e74" /><Box p={[0, 0, 0]} s={[len, 0.03, 0.1]} c="#f2d65c" />
    {cables.map((g, i) => <mesh key={i} geometry={g} castShadow><M c="#4a4f57" r={0.4} m={0.6} /></mesh>)}
    {[-0.27, 0.27].map((k) => <group key={k} position={[k * len, 0, 0]}>{[-1.25, 1.25].map((z) => <Box key={z} p={[0, 1, z]} s={[0.55, 5.4, 0.34]} c="#a2563f" />)}<Box p={[0, 3.55, 0]} s={[0.55, 0.45, 2.8]} c="#a2563f" /><Box p={[0, 2.4, 0]} s={[0.4, 0.22, 2.5]} c="#a2563f" /></group>)}
    {Array.from({ length: Math.floor(len) }, (_, i) => { const x = -len / 2 + 0.6 + i; const u = Math.abs(x / len); const h = u < 0.27 ? 1.1 + (u / 0.27) ** 2 * 2.5 : 0.5 + ((0.5 - u) / 0.23) ** 2 * 3.1; return [-1.25, 1.25].map((z) => <Box key={`${i}${z}`} p={[x, h / 2, z]} s={[0.04, h, 0.04]} c="#4a4f57" />); })}
  </group>;
}

function Boat({ r, speed, phase, c }: { r: number; speed: number; phase: number; c: string }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { const t = clock.elapsedTime * speed + phase; g.current?.position.set(Math.cos(t) * r, -1.15 + Math.sin(t * 20) * 0.04, -8 + Math.sin(t) * r * 0.8); if (g.current) g.current.rotation.y = -t - (speed > 0 ? Math.PI / 2 : -Math.PI / 2); });
  return <group ref={g}><Box p={[0, 0, 0]} s={[2, 0.4, 0.8]} c={c} /><Box p={[-0.3, 0.4, 0]} s={[0.8, 0.4, 0.55]} c="#f4efe4" /><mesh position={[-1.7, -0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.8, 0.5]} /><meshBasicMaterial color="#e6f4f2" transparent opacity={0.45} /></mesh></group>;
}

export function Water() {
  const tex = useMemo(() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const g = cv.getContext("2d")!; g.fillStyle = "#3f7f95"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { g.strokeStyle = i % 3 ? "rgba(190,230,235,0.28)" : "rgba(25,80,105,0.35)"; g.lineWidth = 2; const x = (i * 83) % 256, y = (i * 47) % 256; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y - 4, x + 18, y); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  useFrame(({ clock }) => { tex.offset.set(clock.elapsedTime * 0.006, Math.sin(clock.elapsedTime * 0.3) * 0.01); });
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.35, 0]} receiveShadow><planeGeometry args={[420, 420]} /><meshStandardMaterial map={tex} roughness={0.45} metalness={0.1} /></mesh>
    <Boat r={16} speed={0.09} phase={0} c="#c4553a" /><Boat r={21} speed={-0.06} phase={2.4} c="#2f4a52" /><Boat r={38} speed={0.035} phase={4} c="#e8b730" />
  </>;
}
