"use client";
// Island ground: our own paving texture, a stepped stone quay, planting, and the walk marker.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { V } from "./map";
import { Box } from "./props";

const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function paving(base: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d")!;
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const n = 8, s = 512 / n;
  for (let y = 0; y < n; y++) for (let x = -1; x <= n; x++) {
    const ox = (y % 2) * (s / 2), k = rnd(y * 31 + ((x + n) % n) + 3);
    g.fillStyle = k > 0.5 ? `rgba(255,255,255,${(k - 0.5) * 0.22})` : `rgba(70,50,30,${(0.5 - k) * 0.16})`;
    g.fillRect(x * s + ox + 2, y * s + 2, s - 4, s - 4);
    g.strokeStyle = "rgba(80,62,40,0.28)"; g.lineWidth = 3; g.strokeRect(x * s + ox + 1.5, y * s + 1.5, s - 3, s - 3);
    g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(x * s + ox + 4, y * s + 4, s - 9, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function Planting({ p, s, seed }: { p: [number, number]; s: [number, number]; seed: number }) {
  return <group position={[p[0], 0, p[1]]}>
    <Box p={[0, 0.07, 0]} s={[s[0] + 0.24, 0.14, s[1] + 0.24]} c="#cdbfa3" />
    <Box p={[0, 0.12, 0]} s={[s[0], 0.12, s[1]]} c="#86a653" />
    {Array.from({ length: 14 }, (_, i) => <mesh key={i} position={[(rnd(seed + i) - 0.5) * (s[0] - 0.3), 0.24, (rnd(seed + i + 40) - 0.5) * (s[1] - 0.3)]}><icosahedronGeometry args={[0.1 + rnd(seed + i + 9) * 0.1, 0]} /><meshStandardMaterial color={["#6f9446", "#97b85f", "#e8a6b4", "#f2cf5b", "#5d853c"][i % 5]} flatShading /></mesh>)}
  </group>;
}

export function Island({ c, size, ground, onWalk }: { c: V; size: V; ground: string; onWalk: (e: ThreeEvent<MouseEvent>) => void }) {
  const [w, d] = size;
  const [hover, setHover] = useState(false);
  const rim = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { const m = rim.current?.material as THREE.MeshBasicMaterial | undefined; if (m) m.opacity = THREE.MathUtils.damp(m.opacity, hover ? 0.55 : 0, 8, dt); });
  const tex = useMemo(() => { const t = paving(ground); t.repeat.set(w / 7, d / 7); return t; }, [ground, w, d]);
  const seed = Math.abs(c[0] * 7 + c[1] * 13);
  return <group position={[c[0], 0, c[1]]} onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
    <mesh ref={rim} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.22, 0]}><planeGeometry args={[w + 3.2, d + 3.2]} /><meshBasicMaterial color="#fff6d8" transparent opacity={0} depthWrite={false} /></mesh>
    <Box p={[0, -1.45, 0]} s={[w + 1.3, 0.5, d + 1.3]} c="#7f7665" />
    <Box p={[0, -0.86, 0]} s={[w + 0.5, 0.9, d + 0.5]} c="#a3977f" />
    <Box p={[0, -0.34, 0]} s={[w + 0.8, 0.2, d + 0.8]} c="#d8ccb1" />
    <mesh position={[0, -0.12, 0]} receiveShadow onClick={onWalk}><boxGeometry args={[w, 0.24, d]} /><meshStandardMaterial map={tex} roughness={0.92} /></mesh>
    {Array.from({ length: Math.floor(w) }, (_, i) => <group key={i}><Box p={[-w / 2 + 0.5 + i, 0.08, d / 2 + 0.2]} s={[0.84, 0.24, 0.4]} c={rnd(seed + i) > 0.5 ? "#ded3ba" : "#d2c5a8"} /><Box p={[-w / 2 + 0.5 + i, -0.86, d / 2 + 0.27]} s={[0.07, 0.86, 0.06]} c="#887d68" /></group>)}
    {Array.from({ length: Math.floor(d) }, (_, i) => <group key={i}><Box p={[w / 2 + 0.2, 0.08, -d / 2 + 0.5 + i]} s={[0.4, 0.24, 0.84]} c={rnd(seed + i + 50) > 0.5 ? "#ded3ba" : "#d2c5a8"} /><Box p={[w / 2 + 0.27, -0.86, -d / 2 + 0.5 + i]} s={[0.06, 0.86, 0.07]} c="#887d68" /></group>)}
    <Planting p={[-w / 2 + 0.75, -2.5]} s={[0.8, 5]} seed={seed} /><Planting p={[2.5, -d / 2 + 0.7]} s={[5, 0.7]} seed={seed + 90} /><Planting p={[-w / 2 + 2.2, d / 2 - 0.75]} s={[3, 0.7]} seed={seed + 180} />
  </group>;
}

export function WalkMarker({ target }: { target: () => V | undefined }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = target(), n = g.current;
    if (!n) return;
    n.visible = !!t;
    if (t) { n.position.set(t[0], 0.2, t[1]); n.scale.setScalar(1 + Math.sin(clock.elapsedTime * 7) * 0.14); }
  });
  return <group ref={g} visible={false} rotation={[0, 0, 0]}><mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.38, 0.56, 32]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.9} /></mesh></group>;
}

export function Clouds() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => g.current?.children.forEach((c) => { c.position.x += dt * 0.9; if (c.position.x > 150) c.position.x = -150; }));
  return <group ref={g}>{Array.from({ length: 9 }, (_, i) => <group key={i} position={[(rnd(i) - 0.5) * 300, 34 + rnd(i + 3) * 8, (rnd(i + 7) - 0.5) * 200]} scale={0.55 + rnd(i + 11) * 0.5}>{([[0, 0, 0, 1.4], [1.5, -0.2, 0.3, 1], [-1.4, -0.3, -0.2, 0.9], [0.5, 0.4, -0.4, 0.9]] as const).map(([x, y, z, r], k) => <mesh key={k} position={[x, y, z]} scale={[1, 0.6, 1]}><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color="#fbf6ec" transparent opacity={0.45} flatShading depthWrite={false} /></mesh>)}</group>)}</group>;
}

/** A country that is hidden: just a white slab, nothing built on it. */
export function FogIsland({ c, size }: { c: V; size: V }) {
  const [w, d] = size;
  // unlit material so the cover reads as pure white whatever the light
  return <group position={[c[0], 0, c[1]]}>
    <mesh position={[0, -0.95, 0]}><boxGeometry args={[w + 0.6, 1.7, d + 0.6]} /><meshBasicMaterial color="#eef0ee" /></mesh>
    <mesh position={[0, -0.1, 0]}><boxGeometry args={[w, 0.26, d]} /><meshBasicMaterial color="#ffffff" /></mesh>
  </group>;
}

const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

/**
 * A hidden country: the island is closed over by pale, stacked clay layers with the faint outlines of blocks
 * and towers under them (same soft look as the reference). It rises into place when covered and sinks away
 * when you arrive.
 */
export function CloudCover({ id, c, size, covered }: { id: string; c: V; size: V; covered: boolean }) {
  const root = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const [w, d] = size;
    const out: { p: [number, number, number]; s: [number, number, number]; col: string }[] = [
      { p: [0, 0.5, 0], s: [w + 1.4, 1.6, d + 1.4], col: "#f2e9d8" },
      { p: [0, 1.8, 0], s: [w - 0.6, 1.0, d - 0.6], col: "#f6eee0" },
      { p: [0, 2.7, 0], s: [w - 3.4, 0.8, d - 3.2], col: "#faf4e8" },
    ];
    for (let i = 0; i < 9; i++) {
      const n = hash(id + "blk" + i);
      const bw = 2.2 + (n % 4) * 0.7, bd = 2.2 + ((n >> 3) % 4) * 0.7, bh = 1.4 + ((n >> 6) % 5) * 0.9;
      out.push({ p: [((n % 11) - 5) * (w / 13), 3.1 + bh / 2, (((n >> 4) % 9) - 4) * (d / 11)], s: [bw, bh, bd], col: ["#f7f0e3", "#efe5d2", "#fbf6ec"][n % 3] });
    }
    return out;
  }, [id, size]);
  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    g.children.forEach((m, i) => {
      const target = covered ? 1 : 0;
      const s = m.scale.y + (target - m.scale.y) * (1 - Math.exp(-dt * (covered ? 2.4 : 3.2)));
      m.scale.set(1, Math.max(0.0001, s), 1);
      m.visible = s > 0.01;
      m.position.set(parts[i].p[0], parts[i].p[1] * s + Math.sin(clock.elapsedTime * 0.5 + i) * 0.04 * s - (1 - s) * 1.5, parts[i].p[2]);
    });
  });
  return <group ref={root} position={[c[0], 0, c[1]]}>{parts.map((p, i) => <mesh key={i} scale={[1, 0.0001, 1]} visible={false}><boxGeometry args={p.s} /><meshStandardMaterial color={p.col} roughness={0.95} flatShading /></mesh>)}</group>;
}
