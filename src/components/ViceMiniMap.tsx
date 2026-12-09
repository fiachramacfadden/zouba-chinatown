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

// Offscreen pre-render: pixels per metre and bounds (E = -x, N = z)
// Only a window around the player is painted (WIN metres square, 4.4 MB instead of 18 MB for the whole
// town, plus its copy on the GPU): it is painted again once the player is MOVE metres from its centre,
// which still leaves more than the display's corner (radius x sqrt 2) inside it.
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
}

// A quiet map: dark ground, streets a clear step lighter (lanes and footways a step below them), so the
// street pattern reads at a glance; buildings one step off the ground. The only colour is the accent,
// on landmarks and on where you are going.
const ACC = '#f2b33d';
const INK = '#151413';
const P = {
  ground: '#1c1b19',
  park: '#263023',
  block: '#2f2d2a',
  road: '#a8a49c',
  lane: '#6e6b65',
  hero: 'rgba(242,179,61,0.6)',
  /** the player arrow, and blips that are neither the goal nor done */
  mark: '#ffffff',
  /** small dots for stalls */
  dot: 'rgba(255,255,255,0.8)',
  done: '#8d8a84',
  rim: INK,
  /** the dot on the goal carries its label in this */
  onAcc: INK,
} as const;

/** The text, shortened with an ellipsis to fit `max` px in the context's current font. */
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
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

function bake(cx: number, cz: number): Promise<Baked> {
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
      return { canvas, eMin, nMax, cx, cz };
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
    let map: Baked | null = null;
    let baking = false;
    let alive = true;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t0 = telRef.current;
      if (!baking && (!map || Math.max(Math.abs(t0.x - map.cx), Math.abs(t0.z - map.cz)) > MOVE)) {
        // the old window shows until the new one is painted, then its backing store is freed
        baking = true;
        bake(t0.x, t0.z)
          .then((b) => {
            if (!alive) return;
            if (map) map.canvas.width = map.canvas.height = 0;
            map = b;
          })
          .catch(() => undefined)
          .finally(() => {
            baking = false;
          });
      }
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
      if (map) {
        const ppx = (-t.x - map.eMin) * S;
        const ppy = (map.nMax - t.z) * S;
        ctx.scale(k / S, k / S);
        ctx.translate(-ppx, -ppy);
        ctx.drawImage(map.canvas, 0, 0);
      }
      ctx.restore();

      // north: a small letter on the rim (drawn last; its place is known now, so nothing is pinned under it)
      const [nx, ny] = toDisp(t.x, t.z + 1000);
      const na = Math.atan2(ny - r, nx - r);
      const mx = r + Math.cos(na) * (r - 11);
      const my = r + Math.sin(na) * (r - 11);
      /** Things pinned to the rim, so a second one never lands on top of the first (or on the N). */
      const pinned: { x: number; y: number; r: number }[] = [{ x: mx, y: my, r: 9 }];
      /** Where a blip goes: inside the ring, pinned to its rim (if `clamp`), or null (off the map). */
      const place = (x: number, z: number, rad: number, clamp: boolean) => {
        let [bx, by] = toDisp(x, z);
        const dx = bx - r, dy = by - r;
        const dist = Math.hypot(dx, dy);
        const lim = r - rad - 4;
        if (dist <= lim) return { x: bx, y: by, pin: false };
        if (!clamp) return null;
        bx = r + (dx / dist) * lim;
        by = r + (dy / dist) * lim;
        return { x: bx, y: by, pin: true };
      };
      const free = (at: { x: number; y: number }, rad: number) => !pinned.some((q) => Math.hypot(q.x - at.x, q.y - at.y) < q.r + rad + 2);
      const draw1 = (at: { x: number; y: number }, fill: string, rad: number, label?: string, caption?: string, diamond?: boolean) => {
        const bx = at.x, by = at.y;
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
          // a label never runs past the ring: under the blip, else over it, slid in towards the middle
          const inner = r - 5;
          const text = fitText(ctx, caption, inner * 2 - 24);
          const w = ctx.measureText(text).width + 10;
          const inRing = (x: number, y: number) =>
            [[x - w / 2, y - 9], [x + w / 2, y - 9], [x - w / 2, y + 9], [x + w / 2, y + 9]].every(([px, py]) => Math.hypot(px - r, py - r) <= inner);
          // under, over, right of, left of the blip: the first that fits the ring whole wins
          const offs: [number, number][] = [[0, rad + 14], [0, -rad - 14], [rad + 7 + w / 2, 0], [-rad - 7 - w / 2, 0]];
          const hit = offs.find(([dx, dy]) => inRing(bx + dx, by + dy));
          let cx = bx + (hit ?? offs[0])[0];
          let cy = by + (hit ?? offs[0])[1];
          // none does (a blip pinned to the rim with a long name): slide it in towards the middle
          for (let k = 0; !hit && k < 24 && !inRing(cx, cy); k++) {
            cx += (r - cx) * 0.15;
            cy += (r - cy) * 0.15;
          }
          ctx.fillStyle = 'rgba(17,16,15,0.9)';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, cy - 9, w, 18, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, cx, cy + 0.5);
        }
        if (label) {
          ctx.fillStyle = P.onAcc;
          ctx.font = `700 ${Math.round(rad * 1.2)}px ${MAP_FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx, by + 0.5);
        }
      };
      // One accent: where you are going is amber, everything else you could do is white, done things grey.
      // Police keep the red and blue they flash in the street.
      const tone = (b: MapBlip) => (b.label === '警' ? b.color : b.big ? ACC : /^#(a3a3a3|9a9a9a)$/i.test(b.color) ? P.done : P.mark);
      STALLS.forEach((s) => {
        const at = place(s.x, s.z, 3, false);
        if (at) draw1(at, P.dot, 3);
      });
      const extra = blipsRef.current;
      if (extra) {
        // the goals first claim their place on the rim; the rest then fill in around them, and
        // anything that would only pile onto a pinned blip is left off until it comes into view
        const bigs = extra.filter((b) => b.big).map((b) => ({ b, at: place(b.x, b.z, 10, true) }));
        for (const g of bigs) if (g.at?.pin) pinned.push({ x: g.at.x, y: g.at.y, r: 12.5 });
        for (const b of extra) {
          if (b.big) continue;
          const at = place(b.x, b.z, 7, Boolean(b.diamond));
          if (!at || (at.pin && !free(at, 8.75))) continue;
          if (at.pin) pinned.push({ x: at.x, y: at.y, r: 8.75 });
          draw1(at, tone(b), 7, b.label, b.caption, b.diamond);
        }
        for (const g of bigs) if (g.at) draw1(g.at, tone(g.b), 10, g.b.label, g.b.caption, g.b.diamond);
      } else {
        const obj = objectiveTarget();
        const at = obj && place(obj.x, obj.z, 7, true);
        if (at) draw1(at, ACC, 7);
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
