"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { EDGES, IDS, PLACES, SIZE, ends, route, spotOf, type PlaceId, type V } from "./map";
import { Box, Bridge, Dubai, Liberty, M, Manhattan, MoneyQuarter, Water } from "./props";
import { Night } from "./night";
import { Flag } from "./Flag";
import { useFeed, fmtRate, shortName } from "../useFeed";
import { MARKETS } from "./map";
import { Clouds, Island, WalkMarker } from "./ground";
import { FlightPlane, flightPoint, type Trip } from "./Flight";
import { Australia, Cannes, Chennai, Malaysia, Portugal, Singapore, Taiwan, Tokyo, Vietnam } from "./cities";

export type WorldState = { path: V[]; pos: V; goal: PlaceId | null; trip: Trip | null; pan: V; turn: number };
type Props = { night: boolean; state: MutableRefObject<WorldState>; zoom: number; overview: boolean; onArrive: (p: PlaceId) => void; onGo: (p: PlaceId) => void; seen: Set<PlaceId> };

function Courier({ state, onArrive, zoom, overview }: { state: MutableRefObject<WorldState>; onArrive: (p: PlaceId) => void; zoom: number; overview: boolean }) {
  const angle = useRef(0);
  const g = useRef<THREE.Group>(null), legs = useRef<(THREE.Group | null)[]>([]), look = useRef(new THREE.Vector3(-1, 0, 0));
  const { camera, size } = useThree();
  useFrame(({ clock }, dt) => {
    const s = state.current, node = g.current;
    if (!node) return;
    const trip = s.trip;
    if (trip) {
      trip.t = Math.min(1, trip.t + Math.min(dt, 0.5) / trip.dur);
      if (trip.t >= 1) {
        s.trip = null; s.path = []; s.goal = null; s.pos = spotOf(trip.to);
        onArrive(trip.to);
      }
    }
    node.visible = !s.trip;
    const next = s.path[0];
    if (next) {
      const dx = next[0] - s.pos[0], dz = next[1] - s.pos[1], d = Math.hypot(dx, dz), step = Math.min(d, dt * 15);
      if (d > 0.001) { s.pos = [s.pos[0] + (dx / d) * step, s.pos[1] + (dz / d) * step]; node.rotation.y = Math.atan2(dx, dz); }
      if (d - step < 0.05) { s.path.shift(); if (!s.path.length && s.goal) { const g0 = s.goal; s.goal = null; onArrive(g0); } }
    }
    const walk = next ? Math.sin(clock.elapsedTime * 13) : 0;
    legs.current.forEach((l, i) => l && (l.rotation.x = walk * (i ? -0.7 : 0.7)));
    node.position.set(s.pos[0], Math.abs(walk) * 0.08, s.pos[1]);
    const air = s.trip ? flightPoint(s.trip) : null;
    if (next || s.trip) s.pan = [s.pan[0] * Math.exp(-dt * 4), s.pan[1] * Math.exp(-dt * 4)];
    const base = air ? air.clone() : overview ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(s.pos[0], 0.5, s.pos[1] - 2);
    base.x += s.pan[0]; base.z += s.pan[1];
    look.current.lerp(base, 1 - Math.exp(-dt * (s.trip ? 7 : 4)));
    angle.current = THREE.MathUtils.damp(angle.current, s.turn * (Math.PI / 2), 5, dt);
    camera.position.copy(look.current).add(new THREE.Vector3(60, 56, 60).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle.current));
    camera.lookAt(look.current);
    const o = camera as THREE.OrthographicCamera;
    const target = s.trip ? Math.min(size.width / 90, 15) : overview ? Math.min(size.width / 150, size.height / 88) : zoom * Math.min(1, size.width / 900 + 0.35);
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

// older scenes were authored around their first positions
const SCENES: Record<PlaceId, React.ReactNode> = {
  newyork: <Manhattan />, dubai: <group position={[27, 0, -1]}><Dubai /></group>, china: <group position={[-27, 0, -1]}><MoneyQuarter /></group>,
  chennai: <Chennai />, singapore: <Singapore />, malaysia: <Malaysia />, tokyo: <Tokyo />, cannes: <Cannes />, portugal: <Portugal />, taiwan: <Taiwan />, vietnam: <Vietnam />, australia: <Australia />,
};

function PinRate({ id }: { id: PlaceId }) {
  const { rows } = useFeed();
  const r = MARKETS[id].map((m) => rows.find((x) => x.id === m)).find((x) => x?.price != null);
  return r ? <span className="mono block text-[10px] font-normal text-[#6b6155]">{shortName(r)} {fmtRate(r.price!)}</span> : null;
}

export default function World({ night, state, zoom, overview, onArrive, onGo, seen }: Props) {
  const walk = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (state.current.trip || e.delta > 6) return; state.current.goal = null; state.current.path = route(state.current.pos, [e.point.x, e.point.z]); };
  return (
    <Canvas orthographic shadows dpr={[1, 1.75]} camera={{ position: [60, 56, 60], zoom: 17, near: -200, far: 600 }}>
      <color attach="background" args={[night ? "#16233f" : "#3f7f95"]} />
      <fog attach="fog" args={[night ? "#1b2a4a" : "#a9c6cc", 170, 320]} />
      <hemisphereLight args={night ? ["#8fa6e0", "#1a2238", 0.55] : ["#fdf3df", "#4b6b7a", 1]} />
      <directionalLight position={[36, 60, 20]} intensity={night ? 0.55 : 1.9} color={night ? "#a9bfff" : "#fff1d6"} castShadow shadow-mapSize={[4096, 4096]} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} shadow-camera-far={220} />
      <Night.Provider value={night}>
      <Water night={night} />
      {IDS.map((id) => <group key={id}>
        <Island c={PLACES[id].c} size={SIZE} ground={PLACES[id].ground} onWalk={walk} />
        <group position={[PLACES[id].c[0], 0, PLACES[id].c[1]]}>{SCENES[id]}</group>
      </group>)}
      {EDGES.map((e) => { const [a, b] = ends(e); return <Bridge key={e.join()} a={a} b={b} />; })}
      <Liberty p={[-28, 0, 13]} />
      {/* drei drops the first Html it mounts in this scene, so an empty one goes first */}
      <Html position={[0, -60, 0]}><span /></Html>
      {IDS.map((id) => (
        <Html key={id} position={[PLACES[id].c[0] + 3, 4.5, PLACES[id].c[1] + 4]} center zIndexRange={[20, 0]}>
          <button onClick={() => onGo(id)} className="flex w-max items-center gap-1.5 whitespace-nowrap rounded-xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] px-2.5 py-1.5 text-xs font-bold text-[#2b2620] shadow-lg transition hover:-translate-y-1 hover:bg-white">
            <Flag id={id} /><span className="text-left">{PLACES[id].name}<PinRate id={id} /></span>{seen.has(id) && <span className="h-1.5 w-1.5 rounded-full bg-lock" />}
          </button>
        </Html>))}
      <FlightPlane state={state} />
      <WalkMarker target={() => (state.current.trip ? undefined : state.current.path.at(-1))} />
      <Clouds />
      </Night.Provider>
      <Courier state={state} onArrive={onArrive} zoom={zoom} overview={overview} />
    </Canvas>
  );
}
