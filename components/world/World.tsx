"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Clock, Plane, Send, Radio } from "lucide-react";
import { BRIDGES, ISLANDS, PLACES, route, type PlaceId, type V } from "./map";
import { Box, Bridge, Brooklyn, Dubai, Liberty, M, Manhattan, MoneyQuarter, Water } from "./props";

export type WorldState = { path: V[]; pos: V; goal: PlaceId | null };
type Props = { state: MutableRefObject<WorldState>; zoom: number; onArrive: (p: PlaceId) => void; onGo: (p: PlaceId) => void; seen: Set<PlaceId> };

function Island({ c, size, ground, onWalk }: { c: V; size: V; ground: string; onWalk: (e: ThreeEvent<MouseEvent>) => void }) {
  const [w, d] = size;
  return <group position={[c[0], 0, c[1]]}>
    <Box p={[0, -0.95, 0]} s={[w + 0.6, 1.7, d + 0.6]} c="#8d8473" />
    <mesh position={[0, -0.12, 0]} receiveShadow onClick={onWalk}><boxGeometry args={[w, 0.24, d]} /><M c={ground} /></mesh>
    {Array.from({ length: Math.floor(w) }, (_, i) => <Box key={i} p={[-w / 2 + 0.5 + i, 0.08, d / 2 + 0.14]} s={[0.8, 0.2, 0.3]} c="#d6cbb4" />)}
    {Array.from({ length: Math.floor(d) }, (_, i) => <Box key={i} p={[w / 2 + 0.14, 0.08, -d / 2 + 0.5 + i]} s={[0.3, 0.2, 0.8]} c="#d6cbb4" />)}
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

const ICON = { air: Plane, post: Send, clock: Clock, plaza: Radio } as const;

export default function World({ state, zoom, onArrive, onGo, seen }: Props) {
  const walk = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); state.current.goal = null; state.current.path = route(state.current.pos, [e.point.x, e.point.z]); };
  return (
    <Canvas orthographic shadows dpr={[1, 1.75]} camera={{ position: [30, 28, 30], zoom: 36, near: -100, far: 300 }}>
      <color attach="background" args={["#3f7f95"]} />
      <fog attach="fog" args={["#a9c6cc", 85, 150]} />
      <hemisphereLight args={["#fdf3df", "#4b6b7a", 1]} />
      <directionalLight position={[18, 30, 10]} intensity={1.9} color="#fff1d6" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-55} shadow-camera-right={55} shadow-camera-top={55} shadow-camera-bottom={-55} shadow-camera-far={150} />
      <Water />
      {Object.values(ISLANDS).map((i) => <Island key={i.c.join()} c={i.c} size={i.size} ground={i.ground} onWalk={walk} />)}
      {Object.values(BRIDGES).map(([a, b]) => <Bridge key={a.join()} a={a} b={b} />)}
      <Manhattan /><Dubai /><MoneyQuarter /><Brooklyn />
      <Liberty p={[-17, 0, 17]} />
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
