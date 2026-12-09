import React, { useEffect, useRef, useState } from 'react';

/** ~170 px at 1280x800, up to 220 px on a big screen; smaller on a phone so it leaves the bottom centre free. */
function autoSize() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  const small = Math.min(window.innerWidth, window.innerHeight) < 500;
  return Math.round(Math.max(small ? 104 : 150, Math.min(220, 172 * Math.pow(s, 0.6))));
}
import { HudTelemetry } from '../game/GameEngine';
import { CHINATOWN_SPOTS, MAXWELL_CENTER_X, MAXWELL_CENTER_Z, gpsToLocalXZ } from '../game/chinatownGps';
import { gameEvents } from '../game/gameEvents';
import { correctBuildingLines } from '../game/buildingLines';

/** Extra blip drawn on the radar (activities, fares). */
export interface MapBlip {
  x: number;
  z: number;
  label: string;
  color: string;
  /** Bigger and pinned to the ring edge when off-screen. */
  big?: boolean;
  /** A place name drawn under the blip (taxi and mission destinations). */
  caption?: string;
  /** Diamond instead of a circle (side-mission starts). */
  diamond?: boolean;
}

interface ViceMiniMapProps {
  telemetry: HudTelemetry;
  blips?: MapBlip[];
  size?: number;
  /** metres visible from centre to ring edge */
  radiusMeters?: number;
}

type Pt = [number, number];
interface MapData {
  roads: { p: Pt[]; w: number; k: string }[];
  buildings: { p: Pt[]; c: Pt; h?: number }[];
  parks: Pt[][];
  heroes?: Record<string, { p: Pt[] }>;
}

// Offscreen pre-render: pixels per metre and bounds (E = -x, N = z). Only a window around the player
// is painted (WIN metres square, 4.4 MB instead of 18 MB for the whole town, plus its copy on the
// GPU): it is painted again once the player is MOVE metres from its centre, which still leaves more
// than the display's corner (radius x sqrt 2) inside it.
const S = 1.5;
const WIN = 700;
const MOVE = 140;
interface Baked {
  canvas: HTMLCanvasElement;
  eMin: number;
  nMax: number;
  /** world x, z of the window's centre */
  cx: number;
  cz: number;
  v: MapVariant;
}

// A quiet map: ground, roads, buildings one step off the ground. The only colour is the accent, on
// landmarks and on where you are going. Three palettes while the look is being chosen:
//   dark   the current one
//   a      the same, roads a step lighter (and lanes with them), so streets read at a glance
//   b      a light map: pale ground, darker roads, buildings lighter than the ground; ink for you
// Pick with ?map=a|b|dark (remembered in localStorage 'zb.map'), or window.__map.set('a') live.
const ACC = '#f2b33d';
const INK = '#151413';
interface Palette {
  ground: string;
  park: string;
  block: string;
  road: string;
  lane: string;
  hero: string;
  /** the player arrow, and blips that are neither the goal nor done */
  mark: string;
  /** small dots for stalls */
  dot: string;
  done: string;
  rim: string;
  /** the dot on the goal carries its label in this */
  onAcc: string;
}
const PALETTES: Record<MapVariant, Palette> = {
  dark: { ground: '#1f1e1c', park: '#2a2f26', block: '#34322f', road: '#6b6862', lane: '#4a4844', hero: 'rgba(242,179,61,0.45)', mark: '#ffffff', dot: 'rgba(255,255,255,0.7)', done: '#8d8a84', rim: INK, onAcc: INK },
  a: { ground: '#1c1b19', park: '#263023', block: '#2f2d2a', road: '#a8a49c', lane: '#6e6b65', hero: 'rgba(242,179,61,0.6)', mark: '#ffffff', dot: 'rgba(255,255,255,0.8)', done: '#8d8a84', rim: INK, onAcc: INK },
  b: { ground: '#e6e2d8', park: '#cbd6bd', block: '#f4f1ea', road: '#8e897f', lane: '#b4afa5', hero: 'rgba(226,150,20,0.7)', mark: INK, dot: 'rgba(21,20,19,0.55)', done: '#9a958b', rim: INK, onAcc: INK },
};
export type MapVariant = 'dark' | 'a' | 'b';
const isVariant = (v: unknown): v is MapVariant => v === 'dark' || v === 'a' || v === 'b';
let variant: MapVariant = 'dark';
if (typeof window !== 'undefined') {
  try {
    const q = new URLSearchParams(location.search).get('map');
    if (isVariant(q)) localStorage.setItem('zb.map', q);
    const saved = localStorage.getItem('zb.map');
    if (isVariant(saved)) variant = saved;
  } catch {
    /* private mode: the default map */
  }
  (window as unknown as { __map: unknown }).__map = {
    get: () => variant,
    set: (v: string) => {
      if (isVariant(v)) variant = v;
      return variant;
    },
  };
}
const MAP_FONT = "'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', sans-serif";

let dataPromise: Promise<MapData> | null = null;
const mapData = () =>
  (dataPromise ??= fetch('/data/chinatown_real.json')
    .then((r) => r.json())
    .then((d: MapData) => {
      // the same street-front corrections the 3D world applies, so the map outlines match the buildings
      correctBuildingLines(d.buildings);
      return d;
    }));

/** Bounds of each polygon and line (E, N), worked out once: a window paints only what it touches. */
const boxes = new WeakMap<Pt[], [number, number, number, number]>();
function boxOf(pts: Pt[]) {
  let b = boxes.get(pts);
  if (!b) {
    b = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of pts) {
      const e = -p[0];
      if (e < b[0]) b[0] = e;
      if (e > b[1]) b[1] = e;
      if (p[1] < b[2]) b[2] = p[1];
      if (p[1] > b[3]) b[3] = p[1];
    }
    boxes.set(pts, b);
  }
  return b;
}

function bake(v: MapVariant, cx: number, cz: number): Promise<Baked> {
  const P = PALETTES[v];
  return mapData()
    .then((d: MapData) => {
      const eMin = -cx - WIN / 2, eMax = -cx + WIN / 2, nMin = cz - WIN / 2, nMax = cz + WIN / 2;
      const near = (pts: Pt[], m = 20) => {
        const b = boxOf(pts);
        return b[1] >= eMin - m && b[0] <= eMax + m && b[3] >= nMin - m && b[2] <= nMax + m;
      };
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((eMax - eMin) * S);
      canvas.height = Math.ceil((nMax - nMin) * S);
      const ctx = canvas.getContext('2d')!;
      const tx = (p: Pt) => [(-p[0] - eMin) * S, (nMax - p[1]) * S] as const;
      const poly = (pts: Pt[]) => {
        ctx.beginPath();
        pts.forEach((p, i) => {
          const [x, y] = tx(p);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      };
      const line = (pts: Pt[]) => {
        ctx.beginPath();
        pts.forEach((p, i) => {
          const [x, y] = tx(p);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
      };

      // ground
      ctx.fillStyle = P.ground;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // parks
      ctx.fillStyle = P.park;
      (d.parks || []).forEach((p) => {
        if (!near(p)) return;
        poly(p);
        ctx.fill();
      });
      // buildings first, then the streets on top of them
      d.buildings.forEach((b) => {
        if (!near(b.p)) return;
        poly(b.p);
        ctx.fillStyle = P.block;
        ctx.fill();
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const roadW = (r: { w: number; k: string }) => Math.max(r.w || 6, r.k === 'pedestrian' ? 3 : 5) * S;
      d.roads.forEach((r) => {
        if (!near(r.p)) return;
        ctx.strokeStyle = r.k === 'pedestrian' || r.k === 'service' ? P.lane : P.road;
        ctx.lineWidth = roadW(r);
        line(r.p);
        ctx.stroke();
      });
      // landmarks, in the accent
      Object.values(d.heroes || {}).forEach((h) => {
        if (!near(h.p)) return;
        poly(h.p);
        ctx.fillStyle = P.hero;
        ctx.fill();
      });
      return { canvas, eMin, nMax, cx, cz, v };
    });
}

const STALLS = CHINATOWN_SPOTS.filter((s) => s.kind === 'stall').map((s) => ({
  id: s.id,
  name: s.name,
  ...gpsToLocalXZ(s.lat, s.lng),
}));

function objectiveTarget(): { x: number; z: number } | null {
  const obj = gameEvents.latest('objective');
  if (obj && obj.target !== undefined) return obj.target;
  const key = (obj?.highlight || obj?.text || '').toLowerCase();
  if (key) {
    const words = key.replace(/^the\s+/, '').split(/\s+/).filter((w) => w.length > 3);
    const hit = CHINATOWN_SPOTS.find((s) => words.some((w) => s.name.toLowerCase().includes(w)));
    if (hit) return gpsToLocalXZ(hit.lat, hit.lng);
  }
  const tt = STALLS.find((s) => s.id === 'stall-tiantian');
  return tt ? { x: tt.x, z: tt.z } : { x: MAXWELL_CENTER_X, z: MAXWELL_CENTER_Z };
}

export const ViceMiniMap: React.FC<ViceMiniMapProps> = ({ telemetry, blips, size: sizeProp, radiusMeters = 130 }) => {
  const blipsRef = useRef<MapBlip[] | undefined>(blips);
  blipsRef.current = blips;
  const [auto, setAuto] = useState(autoSize);
  useEffect(() => {
    const on = () => setAuto(autoSize());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const size = sizeProp ?? auto;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const telRef = useRef(telemetry);
  telRef.current = telemetry;

  useEffect(() => {
    let raf = 0;
    let baked: Baked | null = null;
    let baking = false;
    let alive = true;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t0 = telRef.current;
      if (!baking && (!baked || baked.v !== variant || Math.max(Math.abs(t0.x - baked.cx), Math.abs(t0.z - baked.cz)) > MOVE)) {
        // the old window shows until the new one is painted, then its backing store is freed
        baking = true;
        bake(variant, t0.x, t0.z)
          .then((b) => {
            if (!alive) return;
            if (baked) baked.canvas.width = baked.canvas.height = 0;
            baked = b;
          })
          .catch(() => undefined)
          .finally(() => {
            baking = false;
          });
      }
      const P = PALETTES[variant];
      const cv = canvasRef.current;
      if (!cv) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.round(size * dpr);
      if (cv.width !== px) {
        cv.width = px;
        cv.height = px;
      }
      const ctx = cv.getContext('2d')!;
      const t = telRef.current;
      const r = size / 2;
      const k = r / radiusMeters; // display px per metre
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(r, r, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = P.ground;
      ctx.fillRect(0, 0, size, size);

      // world -> rotated display frame
      const yaw = t.yaw || 0;
      const toDisp = (x: number, z: number) => {
        const e = -(x - t.x) * k; // east offset px
        const n = (z - t.z) * k;
        // rotate so heading (clockwise from north = -yaw) points up: rotate by yaw
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const sx = e, sy = -n;
        return [r + sx * c - sy * s, r + sx * s + sy * c] as const;
      };

      ctx.save();
      ctx.translate(r, r);
      ctx.rotate(yaw);
      if (baked) {
        const ppx = (-t.x - baked.eMin) * S;
        const ppy = (baked.nMax - t.z) * S;
        ctx.scale(k / S, k / S);
        ctx.translate(-ppx, -ppy);
        ctx.drawImage(baked.canvas, 0, 0);
      }
      ctx.restore();

      const blip = (x: number, z: number, fill: string, rad: number, clamp = false, label?: string, caption?: string, diamond?: boolean) => {
        let [bx, by] = toDisp(x, z);
        const dx = bx - r, dy = by - r;
        const dist = Math.hypot(dx, dy);
        const lim = r - rad - 4;
        if (dist > lim) {
          if (!clamp) return;
          bx = r + (dx / dist) * lim;
          by = r + (dy / dist) * lim;
        }
        ctx.beginPath();
        if (diamond) {
          const q = rad * 1.25;
          ctx.moveTo(bx, by - q);
          ctx.lineTo(bx + q, by);
          ctx.lineTo(bx, by + q);
          ctx.lineTo(bx - q, by);
          ctx.closePath();
        } else ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (caption) {
          ctx.font = `600 12px ${MAP_FONT}`;
          const w = ctx.measureText(caption).width + 10;
          const cy = by + rad + 11;
          ctx.fillStyle = 'rgba(17,16,15,0.9)';
          ctx.beginPath();
          ctx.roundRect(bx - w / 2, cy - 9, w, 18, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(caption, bx, cy + 0.5);
        }
        if (label) {
          ctx.fillStyle = fill === P.mark && P.mark === INK ? '#ffffff' : P.onAcc;
          ctx.font = `700 ${Math.round(rad * 1.2)}px ${MAP_FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx, by + 0.5);
        }
      };
      // One accent: where you are going is amber, everything else you could do is white, done things grey.
      // Police keep the red and blue they flash in the street.
      const tone = (b: MapBlip) => (b.label === '警' ? b.color : b.big ? ACC : /^#(a3a3a3|9a9a9a)$/i.test(b.color) ? P.done : P.mark);
      STALLS.forEach((s) => blip(s.x, s.z, P.dot, 3));
      const extra = blipsRef.current;
      if (extra) {
        extra.filter((b) => !b.big).forEach((b) => blip(b.x, b.z, tone(b), 7, b.diamond, b.label, b.caption, b.diamond));
        extra.filter((b) => b.big).forEach((b) => blip(b.x, b.z, tone(b), 10, true, b.label, b.caption, b.diamond));
      } else {
        const obj = objectiveTarget();
        if (obj) blip(obj.x, obj.z, ACC, 7, true);
      }

      // player arrow, fixed pointing up
      ctx.save();
      ctx.translate(r, r);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 7);
      ctx.lineTo(0, 3);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fillStyle = P.mark;
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // a thin rim, and north as a small letter on it
      ctx.beginPath();
      ctx.arc(r, r, r - 1.5, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.rim;
      ctx.stroke();
      const [nx, ny] = toDisp(t.x, t.z + 1000);
      const na = Math.atan2(ny - r, nx - r);
      const mx = r + Math.cos(na) * (r - 11);
      const my = r + Math.sin(na) * (r - 11);
      ctx.beginPath();
      ctx.arc(mx, my, 8, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `600 10px ${MAP_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', mx, my + 0.5);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [size, radiusMeters]);

  return (
    <canvas
      ref={canvasRef}
      className="select-none pointer-events-none block"
      style={{ width: size, height: size, borderRadius: '50%' }}
    />
  );
};
