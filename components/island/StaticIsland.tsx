// A flat isometric drawing of the island: used on phones, low-power devices, reduced motion,
// and as the small vignette on inner pages. Original shapes, no WebGL.
type Box = { x: number; z: number; w: number; d: number; h: number; c: string; y?: number };
const iso = (x: number, y: number, z: number) => `${((x - z) * 17.3).toFixed(1)},${((x + z) * 10 - y * 20).toFixed(1)}`;
const shade = (hex: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

function Prism({ x, z, w, d, h, c, y = 0 }: Box) {
  const face = (pts: [number, number, number][], k: number) => <polygon points={pts.map((p) => iso(...p)).join(" ")} fill={shade(c, k)} stroke={shade(c, k)} strokeWidth="1.4" strokeLinejoin="round" />;
  return <g>{face([[x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]], 1)}{face([[x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]], 0.82)}{face([[x + w, y, z], [x + w, y, z + d], [x + w, y + h, z + d], [x + w, y + h, z]], 0.66)}</g>;
}
const ART: Record<string, Box[]> = {
  airport: [{ x: -6, z: 3.4, w: 6, d: 1.4, h: 0.1, c: "#8d8177" }, { x: -6, z: 0, w: 3, d: 1.8, h: 1.2, c: "#f4ece0" }, { x: -6.1, z: -0.1, w: 3.2, d: 2, h: 0.25, y: 1.2, c: "#c4704b" }, { x: -2.4, z: 0.4, w: 0.6, d: 0.6, h: 2.2, c: "#f4ece0" }, { x: -2.6, z: 0.2, w: 1, d: 1, h: 0.6, y: 2.2, c: "#2b2320" }, { x: -4.6, z: 3.8, w: 2.2, d: 0.5, h: 0.4, y: 0.2, c: "#fbf6ee" }, { x: -3.9, z: 3, w: 0.5, d: 2.1, h: 0.1, y: 0.35, c: "#c4704b" }],
  money: [{ x: 3.6, z: -6, w: 1.2, d: 12, h: 0.04, c: "#a9c2c9" }, { x: 0.8, z: -2, w: 2, d: 1.7, h: 1.4, c: "#f4ece0" }, { x: 0.7, z: -2.1, w: 2.2, d: 1.9, h: 0.28, y: 1.4, c: "#7a8450" }, { x: 2.8, z: -1, w: 2.8, d: 0.6, h: 0.2, y: 0.1, c: "#8a5a3b" }, { x: 5.1, z: -3.4, w: 0.9, d: 1.1, h: 0.9, c: "#f4ece0" }, { x: 5, z: -3.5, w: 1, d: 1.3, h: 0.4, y: 0.9, c: "#c4704b" }, { x: 5.1, z: 1, w: 0.9, d: 1.1, h: 0.9, c: "#ecd9bd" }, { x: 5, z: 0.9, w: 1, d: 1.3, h: 0.4, y: 0.9, c: "#c4704b" }],
  demo: [{ x: -1.6, z: -6, w: 1.2, d: 1.2, h: 2.8, c: "#cdb99c" }, { x: -1.75, z: -6.15, w: 1.5, d: 1.5, h: 0.9, y: 2.8, c: "#f4ece0" }, { x: -1.6, z: -6, w: 1.2, d: 1.2, h: 0.6, y: 3.7, c: "#8a5a3b" }, { x: -4, z: -5, w: 1.8, d: 1.4, h: 1.1, c: "#f4ece0" }, { x: -4.1, z: -5.1, w: 2, d: 1.6, h: 0.28, y: 1.1, c: "#c4704b" }],
  agent: [{ x: -1.8, z: 0, w: 1, d: 0.9, h: 1.1, c: "#8a5a3b" }, { x: -0.3, z: 0.2, w: 1.2, d: 1.1, h: 1.3, c: "#f4ece0" }, { x: 0, z: 1.31, w: 0.5, d: 0.1, h: 0.4, y: 0.35, c: "#c4704b" }],
};
const tree = (x: number, z: number): Box[] => [{ x, z, w: 0.22, d: 0.22, h: 0.5, c: "#8a5a3b" }, { x: x - 0.3, z: z - 0.3, w: 0.8, d: 0.8, h: 0.8, y: 0.5, c: "#7a8450" }];
const depth = (b: Box) => b.x + b.w / 2 + b.z + b.d / 2 + (b.y ?? 0) * 0.9;

export function IslandArt({ show = ["demo", "airport", "agent", "money"], className }: { show?: string[]; className?: string }) {
  const boxes = [...show.flatMap((k) => ART[k] ?? []), ...tree(-6, -4), ...tree(2, 5), ...tree(-1, 5.4), ...tree(2.4, -6)];
  const flat = boxes.filter((b) => b.h <= 0.1 && !b.y), tall = boxes.filter((b) => !flat.includes(b)).sort((a, b) => depth(a) - depth(b));
  return <svg viewBox="-260 -170 520 330" className={className} aria-hidden><ellipse cx="0" cy="118" rx="210" ry="36" fill="#2b2320" opacity="0.1" /><Prism x={-6} z={-6} w={12} d={12} h={1} y={-1.8} c="#8a5a3b" /><Prism x={-7} z={-7} w={14} d={14} h={0.8} y={-0.8} c="#ded0b5" />{[...flat, ...tall].map((b, i) => <Prism key={i} {...b} />)}</svg>;
}

export function Vignette({ show }: { show: string[] }) {
  return <div className="flex justify-center rounded-[20px] border border-ink/10 bg-sky"><IslandArt show={show} className="h-32 w-full max-w-sm" /></div>;
}
