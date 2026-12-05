"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Coins, Plane, Send, Radio } from "lucide-react";
import { BRIDGES, ISLANDS, PLACES, route, type PlaceId, type V } from "./map";
import { Airfield, Box, ClockTower, Cyl, M, Plaza, PostHouse } from "./props";

export type WorldState = { path: V[]; pos: V; goal: PlaceId | null };
type Props = { state: MutableRefObject<WorldState>; zoom: number; onArrive: (p: PlaceId) => void; onGo: (p: PlaceId) => void; seen: Set<PlaceId> };

function Island({ c, size, onWalk }: { c: V; size: V; onWalk: (e: ThreeEvent<MouseEvent>) => void }) {
  const [w, d] = size;
  return <group position={[c[0], 0, c[1]]}>
    <Box p={[0, -0.95, 0]} s={[w + 0.5, 1.7, d + 0.5]} c="#9d8f78" />
    <mesh position={[0, -0.12, 0]} receiveShadow onClick={onWalk}><boxGeometry args={[w, 0.24, d]} /><M c="#e6d6b8" /></mesh>
    {[[0, -d / 2 + 0.7, w - 0.5, 0.9], [-w / 2 + 0.7, 0, 0.9, d - 2.4]].map(([x, z, sx, sz], i) => <Box key={i} p={[x, 0.02, z]} s={[sx, 0.05, sz]} c="#8fae5d" />)}
    {Array.from({ length: Math.floor(w) }, (_, i) => <Box key={i} p={[-w / 2 + 0.5 + i, 0.1, d / 2 + 0.12]} s={[0.8, 0.22, 0.28]} c="#cdbfa3" />)}
    {Array.from({ length: Math.floor(d) }, (_, i) => <Box key={i} p={[w / 2 + 0.12, 0.1, -d / 2 + 0.5 + i]} s={[0.28, 0.22, 0.8]} c="#cdbfa3" />)}
  </group>;
}

function Bridge({ a, b }: { a: V; b: V }) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), n = Math.floor(len / 0.55);
  return <group position={[(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
    {Array.from({ length: n }, (_, i) => <Box key={i} p={[-len / 2 + 0.3 + i * (len / n), -0.08, 0]} s={[0.46, 0.16, 2]} c="#c9a376" />)}
    {[-1.05, 1.05].map((z) => <group key={z}><Box p={[0, 0.5, z]} s={[len, 0.1, 0.1]} c="#7a5236" />{[-0.45, -0.15, 0.15, 0.45].map((k) => <Box key={k} p={[k * len, 0.2, z]} s={[0.14, 0.62, 0.14]} c="#7a5236" />)}</group>)}
  </group>;
}

function Courier({ state, onArrive, zoom }: { state: MutableRefObject<WorldState>; onArrive: (p: PlaceId) => void; zoom: number }) {
  const g = useRef<THREE.Group>(null), legs = useRef<(THREE.Group | null)[]>([]), look = useRef(new THREE.Vector3(-1, 0, 0));
  const { camera, size } = useThree();
  useFrame(({ clock }, dt) => {
    const s = state.current, node = g.current;
    if (!node) return;
    const next = s.path[0];
    if (next) {
      const dx = next[0] - s.pos[0], dz = next[1] - s.pos[1], d = Math.hypot(dx, dz), step = Math.min(d, dt * 7);
      if (d > 0.001) { s.pos = [s.pos[0] + (dx / d) * step, s.pos[1] + (dz / d) * step]; node.rotation.y = Math.atan2(dx, dz); }
      if (d - step < 0.05) { s.path.shift(); if (!s.path.length && s.goal) { const g0 = s.goal; s.goal = null; onArrive(g0); } }
    }
    const walk = next ? Math.sin(clock.elapsedTime * 13) : 0;
    legs.current.forEach((l, i) => l && (l.rotation.x = walk * (i ? -0.7 : 0.7)));
    node.position.set(s.pos[0], Math.abs(walk) * 0.08, s.pos[1]);
    look.current.lerp(new THREE.Vector3(s.pos[0], 0.5, s.pos[1] - 1.5), 1 - Math.exp(-dt * 3));
    camera.position.copy(look.current).add(new THREE.Vector3(30, 28, 30));
    camera.lookAt(look.current);
    const o = camera as THREE.OrthographicCamera;
    const target = zoom * Math.min(1, size.width / 900 + 0.35);
    o.zoom = THREE.MathUtils.damp(o.zoom, target, 4, dt); o.updateProjectionMatrix();
  });
  return <group ref={g} scale={1.15}>
    <mesh position={[0, 1.55, 0]} castShadow><sphereGeometry args={[0.27, 20, 20]} /><M c="#e9bd93" /></mesh>
    <mesh position={[0, 1.7, -0.02]} castShadow><sphereGeometry args={[0.29, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c="#0f766e" /></mesh>
    <mesh position={[0, 0.95, 0]} castShadow><capsuleGeometry args={[0.27, 0.42, 8, 16]} /><M c="#f4efe4" /></mesh>
    <Box p={[0, 1, -0.33]} s={[0.46, 0.52, 0.24]} c="#c4553a" />
    {[-0.15, 0.15].map((x, i) => <group key={x} position={[x, 0.6, 0]} ref={(el) => { legs.current[i] = el; }}><Box p={[0, -0.28, 0]} s={[0.17, 0.56, 0.2]} c="#2f3b45" /></group>)}
  </group>;
}

function Water() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => g.current?.children.forEach((c, i) => { c.position.x += Math.sin(clock.elapsedTime * 0.6 + i) * 0.004; }));
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.35, 0]} receiveShadow><planeGeometry args={[400, 400]} /><M c="#6f9d9c" r={0.6} /></mesh>
    <group ref={g}>{Array.from({ length: 90 }, (_, i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[((i * 37) % 90) - 45, -1.32, ((i * 53) % 80) - 45]}><planeGeometry args={[0.9 + (i % 3) * 0.4, 0.07]} /><meshBasicMaterial color="#cfe4e0" transparent opacity={0.45} /></mesh>)}</group>
    {([[-9, -9], [11, -12], [9, 11], [-14, 12]] as const).map(([x, z], i) => <group key={i} position={[x, -1.2, z]}><Cyl p={[0, 0.1, 0]} a={[0.06, 0.06, 0.7]} c="#7a5236" /><Cyl p={[0, 0.55, 0]} a={[0.18, 0.28, 0.25]} c={i % 2 ? "#c4553a" : "#e8b730"} /></group>)}
  </>;
}

const ICON = { air: Plane, post: Send, clock: Coins, plaza: Radio } as const;

export default function World({ state, zoom, onArrive, onGo, seen }: Props) {
  const walk = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); state.current.goal = null; state.current.path = route(state.current.pos, [e.point.x, e.point.z]); };
  return (
    <Canvas orthographic shadows dpr={[1, 1.75]} camera={{ position: [30, 28, 30], zoom: 36, near: -100, far: 300 }}>
      <color attach="background" args={["#6f9d9c"]} />
      <fog attach="fog" args={["#8fb3ae", 70, 120]} />
      <hemisphereLight args={["#fdf3df", "#4f6f6d", 0.95]} />
      <directionalLight position={[18, 30, 10]} intensity={1.9} color="#fff1d6" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-35} shadow-camera-right={35} shadow-camera-top={35} shadow-camera-bottom={-35} />
      <Water />
      {Object.values(ISLANDS).map((i) => <Island key={i.c.join()} c={i.c} size={i.size} onWalk={walk} />)}
      {Object.values(BRIDGES).map(([a, b]) => <Bridge key={a.join()} a={a} b={b} />)}
      <Plaza /><Airfield /><PostHouse /><ClockTower />
      {(Object.keys(PLACES) as PlaceId[]).map((id) => { const I = ICON[id]; return (
        <Html key={id} position={PLACES[id].pin} center zIndexRange={[20, 0]}>
          <button onClick={() => onGo(id)} className="flex animate-bounce items-center gap-1.5 whitespace-nowrap rounded-xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] px-3 py-2 text-xs font-bold text-[#2b2620] shadow-lg [animation-duration:2.4s] hover:bg-white">
            <I size={15} className={seen.has(id) ? "text-lock" : "text-[#c4553a]"} />{PLACES[id].name}
          </button>
        </Html>); })}
      <Courier state={state} onArrive={onArrive} zoom={zoom} />
    </Canvas>
  );
}
