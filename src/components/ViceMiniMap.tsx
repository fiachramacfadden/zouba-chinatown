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
const S = 1.5;
interface Baked {
  canvas: HTMLCanvasElement;
  eMin: number;
  nMax: number;
}
let bakedPromise: Promise<Baked> | null = null;

// A quiet map: dark ground, lighter roads, buildings one step up from the ground. The only colour is the
// accent, on landmarks and on where you are going.
const GROUND = '#1f1e1c';
const PARK = '#2a2f26';
const BLOCK = '#34322f';
const ROAD = '#6b6862';
const LANE = '#4a4844';
const ACC = '#f2b33d';
const INK = '#151413';
const MAP_FONT = "'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', sans-serif";

function bake(): Promise<Baked> {
  if (bakedPromise) return bakedPromise;
  bakedPromise = fetch('/data/chinatown_real.json')
    .then((r) => r.json())
    .then((d: MapData) => {
      // the same street-front corrections the 3D world applies, so the map outlines match the buildings
      correctBuildingLines(d.buildings);
      let eMin = Infinity, eMax = -Infinity, nMin = Infinity, nMax = -Infinity;
      const grow = (p: Pt) => {
        const e = -p[0];
        if (e < eMin) eMin = e;
        if (e > eMax) eMax = e;
        if (p[1] < nMin) nMin = p[1];
        if (p[1] > nMax) nMax = p[1];
      };
      d.buildings.forEach((b) => b.p.forEach(grow));
      d.roads.forEach((r) => r.p.forEach(grow));
      const pad = 200;
      eMin -= pad; eMax += pad; nMin -= pad; nMax += pad;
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
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // parks
      ctx.fillStyle = PARK;
      (d.parks || []).forEach((p) => {
        poly(p);
        ctx.fill();
      });
      // buildings first, then the streets on top of them
      d.buildings.forEach((b) => {
        poly(b.p);
        ctx.fillStyle = BLOCK;
        ctx.fill();
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const roadW = (r: { w: number; k: string }) => Math.max(r.w || 6, r.k === 'pedestrian' ? 3 : 5) * S;
      d.roads.forEach((r) => {
        ctx.strokeStyle = r.k === 'pedestrian' || r.k === 'service' ? LANE : ROAD;
        ctx.lineWidth = roadW(r);
        line(r.p);
        ctx.stroke();
      });
      // landmarks, in the accent
      Object.values(d.heroes || {}).forEach((h) => {
        poly(h.p);
        ctx.fillStyle = 'rgba(242,179,61,0.45)';
        ctx.fill();
      });
      return { canvas, eMin, nMax };
    });
  return bakedPromise;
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
    let alive = true;
    bake().then((b) => {
      if (alive) baked = b;
    }).catch(() => undefined);
    const draw = () => {
      raf = requestAnimationFrame(draw);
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
      ctx.fillStyle = GROUND;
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
          ctx.fillStyle = INK;
          ctx.font = `700 ${Math.round(rad * 1.2)}px ${MAP_FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx, by + 0.5);
        }
      };
      // One accent: where you are going is amber, everything else you could do is white, done things grey.
      // Police keep the red and blue they flash in the street.
      const tone = (b: MapBlip) => (b.label === '警' ? b.color : b.big ? ACC : /^#(a3a3a3|9a9a9a)$/i.test(b.color) ? '#8d8a84' : '#ffffff');
      STALLS.forEach((s) => blip(s.x, s.z, 'rgba(255,255,255,0.7)', 3));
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
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // a thin rim, and north as a small letter on it
      ctx.beginPath();
      ctx.arc(r, r, r - 1.5, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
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
