"use client";
// A flight between two city islands. The plane carries the courier; the camera rides along.
import { useFrame } from "@react-three/fiber";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { spotOf, type PlaceId, type V } from "./map";
import { Box, M } from "./props";

export type Trip = { from: PlaceId; to: PlaceId; t: number; dur: number };

export const tripSeconds = (from: PlaceId, to: PlaceId) => {
  const a = spotOf(from), b = spotOf(to);
  return Math.min(6.5, 2.8 + Math.hypot(b[0] - a[0], b[1] - a[1]) / 32);
};

/** Position along the arc: ease out of the airport, climb, descend, ease in. */
export function flightPoint(trip: Trip, t = trip.t) {
  const a: V = spotOf(trip.from), b: V = spotOf(trip.to);
  const k = t * t * (3 - 2 * t);
  return new THREE.Vector3(a[0] + (b[0] - a[0]) * k, 1.2 + Math.sin(Math.PI * k) * 19, a[1] + (b[1] - a[1]) * k);
}

export function FlightPlane({ state }: { state: MutableRefObject<{ trip: Trip | null }> }) {
  const g = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), trail = useRef<THREE.Group>(null);
  useFrame(() => {
    const trip = state.current.trip;
    if (!g.current || !trail.current) return;
    g.current.visible = trail.current.visible = !!trip;
    if (!trip) return;
    const p = flightPoint(trip), q = flightPoint(trip, Math.min(1, trip.t + 0.015)), d = q.clone().sub(p);
    g.current.position.copy(p);
    if (d.lengthSq() > 1e-6) {
      g.current.rotation.y = Math.atan2(-d.z, d.x);
      if (body.current) body.current.rotation.z = Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.7;
    }
    trail.current.children.forEach((dot, i) => {
      const at = (i + 1) / (trail.current!.children.length + 1);
      dot.position.copy(flightPoint(trip, at));
      dot.visible = at < trip.t;
    });
  });
  return <>
    <group ref={trail} visible={false}>{Array.from({ length: 40 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.2, 8, 8]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.75} /></mesh>)}</group>
    <group ref={g} visible={false} scale={1.7}><group ref={body}>
      <mesh rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.5, 2.8, 10, 20]} /><M c="#f7f4ee" r={0.35} /></mesh>
      <Box p={[0.1, -0.05, 0]} s={[0.95, 0.1, 4.8]} c="#0f766e" /><Box p={[-1.55, 0.6, 0]} s={[0.65, 0.95, 0.12]} c="#c4553a" /><Box p={[-1.6, 0.1, 0]} s={[0.55, 0.08, 1.8]} c="#0f766e" />
      {[-0.9, -0.45, 0, 0.45, 0.9].map((x) => [0.49, -0.49].map((z) => <Box key={`${x}${z}`} p={[x, 0.14, z]} s={[0.2, 0.2, 0.05]} c="#33535c" />))}
      {[-1.4, 1.4].map((z) => <mesh key={z} position={[0.15, -0.35, z]} rotation={[0, 0, -Math.PI / 2]} castShadow><cylinderGeometry args={[0.22, 0.22, 0.7, 14]} /><M c="#cbd5e1" r={0.3} m={0.6} /></mesh>)}
    </group></group>
  </>;
}
