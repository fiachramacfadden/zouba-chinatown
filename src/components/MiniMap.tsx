import React from 'react';
import { HudTelemetry } from '../game/GameEngine';

interface MiniMapProps {
  telemetry: HudTelemetry;
  fluencyRatio: number;
  masteryRatio: number;
}

const HALF_LAT_SPAN = 0.0018;
const HALF_LNG_SPAN = 0.00265;

/**
 * Authentic Rockstar GTA V Rectangular Radar powered by live Google Maps Singapore,
 * framed in a tactile matte gunmetal bezel with recessed status bars underneath.
 */
export const MiniMap: React.FC<MiniMapProps> = ({
  telemetry,
  fluencyRatio,
  masteryRatio,
}) => {
  const w = 228;
  const h = 144;

  const gridLat = Math.round(telemetry.lat / 0.0012) * 0.0012;
  const gridLng = Math.round(telemetry.lng / 0.0012) * 0.0012;

  const toX = (lng: number) => ((lng - (gridLng - HALF_LNG_SPAN)) / (HALF_LNG_SPAN * 2)) * w;
  const toY = (lat: number) => (((gridLat + HALF_LAT_SPAN) - lat) / (HALF_LAT_SPAN * 2)) * h;

  const px = Math.max(10, Math.min(w - 10, toX(telemetry.lng)));
  const py = Math.max(10, Math.min(h - 10, toY(telemetry.lat)));
  const deg = (-telemetry.yaw * 180) / Math.PI;

  return (
    <div
      className="select-none"
      style={{ filter: 'drop-shadow(0 10px 22px rgba(0,0,0,0.72))' }}
    >
      <div className="bg-[#0b0d10]/92 p-[3px] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        <div className="relative overflow-hidden bg-[#181b20]" style={{ width: w, height: h }}>
          <img
            src={`/api/minimap?lat=${gridLat.toFixed(4)}&lng=${gridLng.toFixed(4)}&zoom=17`}
            alt="Radar"
            className="w-full h-full object-cover opacity-90 pointer-events-none"
            draggable={false}
          />

          <svg
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            className="absolute inset-0 pointer-events-none"
          >
            {telemetry.vehicles.map((v) => {
              const vx = toX(v.lng);
              const vy = toY(v.lat);
              if (vx < 0 || vx > w || vy < 0 || vy > h) return null;
              return (
                <circle
                  key={v.id}
                  cx={vx}
                  cy={vy}
                  r="3.2"
                  fill={v.color}
                  stroke="#09090b"
                  strokeWidth="1.2"
                />
              );
            })}

            <g transform={`translate(${px}, ${py}) rotate(${deg})`}>
              <polygon points="0,-20 11,0 -11,0" fill="rgba(255,255,255,0.14)" />
              <polygon
                points="0,-6.5 4.8,5.5 0,2.8 -4.8,5.5"
                fill="#ffffff"
                stroke="#09090b"
                strokeWidth="1.3"
              />
            </g>
          </svg>

          {/* Subtle glass vignette */}
          <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.65)]" />

          {/* Authentic GTA V subtle circular 'N' pin on bottom-left edge */}
          <div className="pointer-events-none absolute bottom-1.5 left-1.5 w-4 h-4 rounded-full bg-black/85 border border-white/30 flex items-center justify-center text-[8px] font-bold text-white leading-none">
            N
          </div>
        </div>

        {/* Classic GTA V 3-segment recessed bar strip */}
        <div className="grid grid-cols-3 gap-[2px] mt-[2px] bg-[#07080a] p-[1px]">
          <div className="h-[5px] bg-[#1c2e22] overflow-hidden" title="Expressions Learned">
            <div
              className="h-full bg-[#5cb874] transition-all duration-500"
              style={{ width: `${Math.max(12, Math.round(fluencyRatio * 100))}%` }}
            />
          </div>
          <div className="h-[5px] bg-[#18293b] overflow-hidden" title="Pronunciation Mastery">
            <div
              className="h-full bg-[#4aa3df] transition-all duration-500"
              style={{ width: `${Math.max(8, Math.round(masteryRatio * 100))}%` }}
            />
          </div>
          <div className="h-[5px] bg-[#362c14] overflow-hidden" title="Stamina">
            <div className="h-full bg-[#e2b93b] w-[92%]" />
          </div>
        </div>
      </div>
    </div>
  );
};
