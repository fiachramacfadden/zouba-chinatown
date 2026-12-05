import React, { useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Compass,
  Eye,
  Lock,
  Mic,
  Moon,
  Phone,
  PhoneOff,
  Settings,
  Sun,
  Unlock,
  X,
} from 'lucide-react';
import { MasteryState, VOCAB_LIST } from '../data/vocab';
import { playMandarinPronunciation } from '../services/geminiClient';
import { CameraMode, TimeOfDay } from '../game/GameEngine';
import { FAST_TRAVEL_DESTINATIONS } from '../game/chinatownGps';

interface GtaPhoneProps {
  isOpen: boolean;
  onClose: () => void;
  lat: number;
  lng: number;
  yaw: number;
  zoneName: string;
  zoneCn: string;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  progressionMode: 'free-roam' | 'speak-unlock';
  liveStatus: 'idle' | 'connecting' | 'live' | 'error';
  micVolume: number;
  mastery: Record<string, MasteryState>;
  onToggleLive: () => void;
  onToggleTimeOfDay: () => void;
  onToggleCamera: () => void;
  onToggleProgression: () => void;
  onFastTravel: (lat: number, lng: number, label: string, targetYaw?: number) => void;
  onPracticeWord: (vocabId: string) => void;
}

type PhoneApp = 'home' | 'call' | 'streetview' | 'passport' | 'gps' | 'settings';

/**
 * Pure Rockstar GTA In-Game Smartphone — ZERO typing boxes!
 * Call Gemini 4 Live Coach, browse Mandarin Passport, inspect 2025 Street View, or Fast-Travel GPS.
 */
export const GtaPhone: React.FC<GtaPhoneProps> = ({
  isOpen,
  onClose,
  lat,
  lng,
  yaw,
  zoneName,
  zoneCn,
  timeOfDay,
  cameraMode,
  progressionMode,
  liveStatus,
  micVolume,
  mastery,
  onToggleLive,
  onToggleTimeOfDay,
  onToggleCamera,
  onToggleProgression,
  onFastTravel,
  onPracticeWord,
}) => {
  const [app, setApp] = useState<PhoneApp>('home');
  const [svHeadingOffset, setSvHeadingOffset] = useState(0);

  if (!isOpen) return null;

  const learnedCount = VOCAB_LIST.filter(
    (v) => mastery[v.id] && mastery[v.id] !== 'unseen'
  ).length;
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const headingDeg = (((-yaw * 180) / Math.PI + 180 + svHeadingOffset) % 360 + 360) % 360;

  return (
    <div
      className="fixed bottom-4 right-4 z-40 w-[300px] select-none"
      style={{ filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.85))' }}
    >
      <div className="rounded-[38px] p-[9px] bg-gradient-to-b from-[#52525b] via-[#27272a] to-[#18181b] border border-white/20 shadow-[inset_0_1px_2px_rgba(255,255,255,0.4)]">
        <div className="rounded-[30px] overflow-hidden bg-[#09090b] border border-black flex flex-col h-[515px] relative">
          {/* Status bar */}
          <div className="px-5 pt-2.5 pb-1.5 flex items-center justify-between text-[10px] font-bold text-white/90 bg-black/60 z-10">
            <span>{timeStr}</span>
            <div className="w-20 h-4 rounded-full bg-black border border-white/10 flex items-center justify-center">
              <div className="w-8 h-1 rounded-full bg-zinc-800" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] text-emerald-400">5G</span>
              <button
                onClick={onClose}
                className="p-0.5 rounded-full hover:bg-white/20 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {app !== 'home' && (
            <div className="px-3 py-2 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <button
                onClick={() => setApp('home')}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Home
              </button>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-200">
                {app === 'call'
                  ? 'Gemini 4 Live'
                  : app === 'streetview'
                    ? 'Street View 360'
                    : app === 'passport'
                      ? 'Passport'
                      : app === 'gps'
                        ? 'Chinatown GPS'
                        : 'Settings'}
              </span>
              <span className="w-10" />
            </div>
          )}

          {/* HOME */}
          {app === 'home' && (
            <div
              className="flex-1 p-4 flex flex-col justify-between"
              style={{
                background:
                  'linear-gradient(160deg, #450a0a 0%, #18181b 50%, #0c192c 100%)',
              }}
            >
              <div className="rounded-2xl p-3 bg-black/50 border border-white/15">
                <div className="text-[10px] uppercase tracking-widest text-amber-400 font-extrabold">
                  Chinatown · Singapore
                </div>
                <div className="text-sm font-black text-white mt-0.5 truncate">{zoneName}</div>
                <div className="text-xs font-cn text-amber-200/80">{zoneCn}</div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-300">
                  <span>Mandarin Fluency</span>
                  <span className="font-bold text-emerald-400">
                    {learnedCount} / {VOCAB_LIST.length}
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
                    style={{ width: `${Math.round((learnedCount / VOCAB_LIST.length) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Clean 5-app grid — ZERO typing apps! */}
              <div className="grid grid-cols-3 gap-3 my-auto">
                {[
                  {
                    id: 'call' as PhoneApp,
                    label: liveStatus === 'live' ? 'LIVE ON' : 'Live Call',
                    icon: Phone,
                    bg:
                      liveStatus === 'live'
                        ? 'from-red-500 to-red-700 ring-2 ring-red-300 animate-pulse'
                        : 'from-emerald-400 to-emerald-700',
                  },
                  {
                    id: 'gps' as PhoneApp,
                    label: 'Fast GPS',
                    icon: Compass,
                    bg: 'from-sky-400 to-blue-700',
                  },
                  {
                    id: 'streetview' as PhoneApp,
                    label: 'Street View',
                    icon: Eye,
                    bg: 'from-amber-400 to-orange-600',
                  },
                  {
                    id: 'passport' as PhoneApp,
                    label: 'Passport',
                    icon: BookOpen,
                    bg: 'from-rose-600 to-red-900',
                  },
                  {
                    id: 'settings' as PhoneApp,
                    label: 'World',
                    icon: Settings,
                    bg: 'from-zinc-500 to-zinc-800',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setApp(item.id)}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <div
                        className={`w-14 h-14 rounded-2xl bg-gradient-to-b ${item.bg} shadow-[0_6px_14px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.45)] flex items-center justify-center text-white group-hover:scale-105 active:scale-95 transition`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className="text-[10px] font-bold text-white/90">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-around">
                <button
                  onClick={onToggleTimeOfDay}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/45 text-[10px] font-bold text-amber-200 cursor-pointer"
                >
                  {timeOfDay === 'day' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  {timeOfDay === 'day' ? 'Night' : 'Day'}
                </button>
                <button
                  onClick={onToggleProgression}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/45 text-[10px] font-bold text-emerald-300 cursor-pointer"
                >
                  {progressionMode === 'speak-unlock' ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  {progressionMode === 'speak-unlock' ? 'Unlock Mode' : 'Free Roam'}
                </button>
              </div>
            </div>
          )}

          {/* LIVE VOICE CALL */}
          {app === 'call' && (
            <div className="flex-1 bg-gradient-to-b from-zinc-900 to-black p-5 flex flex-col items-center justify-between text-center">
              <div className="mt-2">
                <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-amber-500 to-red-700 border-2 border-amber-300 flex items-center justify-center font-cn font-black text-3xl text-white">
                  走
                </div>
                <h3 className="text-base font-extrabold text-white mt-3">ZǒuBa Live Coach</h3>
                <p className="text-xs text-emerald-400 font-semibold mt-0.5">
                  {liveStatus === 'live'
                    ? 'Connected · Gemini 4 Live Audio'
                    : liveStatus === 'connecting'
                      ? 'Dialing Gemini 4 Live...'
                      : 'Speak Mandarin live as you explore'}
                </p>
              </div>

              <div className="flex items-center justify-center gap-1.5 h-16">
                {[0.4, 0.7, 1.0, 0.85, 0.55, 0.9, 0.5].map((m, i) => (
                  <div
                    key={i}
                    className={`w-2 rounded-full transition-all duration-75 ${
                      liveStatus === 'live' ? 'bg-emerald-400' : 'bg-zinc-700'
                    }`}
                    style={{
                      height:
                        liveStatus === 'live'
                          ? `${Math.max(14, Math.min(60, micVolume * m * 85))}px`
                          : '12px',
                    }}
                  />
                ))}
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Say <strong className="text-amber-300">走 (zǒu)</strong>,{' '}
                <strong className="text-amber-300">跑 (pǎo)</strong>,{' '}
                <strong className="text-amber-300">车 (chē)</strong>, or{' '}
                <strong className="text-amber-300">你好</strong> — Gemini 4 Live hears your tones and moves your character live!
              </p>

              <button
                onClick={onToggleLive}
                className={`w-16 h-16 rounded-full flex items-center justify-center shadow-2xl transition cursor-pointer ${
                  liveStatus === 'live'
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-stone-950'
                }`}
              >
                {liveStatus === 'live' ? <PhoneOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
              </button>
            </div>
          )}

          {/* REAL 2025 GOOGLE STREET VIEW AT YOUR EXACT GPS POSITION! */}
          {app === 'streetview' && (
            <div className="flex-1 bg-zinc-950 p-3 flex flex-col gap-2.5">
              <div className="text-[11px] text-zinc-300">
                Real Street View at <strong className="text-amber-300">{zoneName}</strong>
              </div>
              <div className="rounded-xl overflow-hidden border border-zinc-700 bg-black flex-1 relative">
                <img
                  src={`/api/streetview?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&heading=${Math.round(headingDeg)}`}
                  alt="Real Street View"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSvHeadingOffset((h) => h - 90)}
                  className="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white cursor-pointer"
                >
                  ↺ Look Left
                </button>
                <button
                  onClick={() => setSvHeadingOffset((h) => h + 90)}
                  className="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white cursor-pointer"
                >
                  Look Right ↻
                </button>
              </div>
            </div>
          )}

          {/* MANDARIN PASSPORT */}
          {app === 'passport' && (
            <div className="flex-1 bg-[#2a0909] p-3 overflow-y-auto space-y-2">
              <div className="rounded-xl p-2 bg-[#7f1d1d] border border-amber-500/50 text-center">
                <div className="text-xs font-extrabold text-amber-100">
                  MANDARIN PASSPORT · {learnedCount}/{VOCAB_LIST.length}
                </div>
              </div>
              {VOCAB_LIST.map((v) => {
                const st = mastery[v.id] || 'unseen';
                return (
                  <div
                    key={v.id}
                    className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/45 border border-amber-500/20"
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => playMandarinPronunciation(v.hanzi, v.pinyin)}
                        className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/35 font-cn font-black text-base text-amber-200 cursor-pointer"
                      >
                        {v.hanzi}
                      </button>
                      <div>
                        <div className="text-xs font-bold text-white">
                          {v.pinyin}{' '}
                          <span className="text-[10px] font-normal text-zinc-400">· {v.english}</span>
                        </div>
                        <div className="text-[9px] uppercase font-bold text-emerald-400">{st}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => onPracticeWord(v.id)}
                      className="px-2 py-1 rounded-lg bg-amber-500/20 text-[10px] font-bold text-amber-200 cursor-pointer"
                    >
                      {st === 'unseen' ? 'Learn' : 'Test'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* CHINATOWN GPS FAST TRAVEL */}
          {app === 'gps' && (
            <div className="flex-1 bg-zinc-950 p-3 space-y-2 overflow-y-auto">
              {FAST_TRAVEL_DESTINATIONS.map((loc) => (
                <button
                  key={loc.name}
                  onClick={() => {
                    onFastTravel(loc.lat, loc.lng, loc.name.toUpperCase(), loc.yaw);
                    onClose();
                  }}
                  className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-400/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{loc.name}</div>
                    <div className="text-[11px] font-cn text-amber-300">{loc.cn}</div>
                  </div>
                  <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* SETTINGS */}
          {app === 'settings' && (
            <div className="flex-1 bg-zinc-950 p-3.5 space-y-3">
              <button
                onClick={onToggleTimeOfDay}
                className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Atmosphere (N)</div>
                  <div className="text-[10px] text-zinc-400">Golden Day / Night</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold">
                  {timeOfDay === 'day' ? 'Day' : 'Night'}
                </span>
              </button>
              <button
                onClick={onToggleProgression}
                className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Progression Mode</div>
                  <div className="text-[10px] text-zinc-400">Lock movement until spoken</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                  {progressionMode === 'free-roam' ? 'Free Roam' : 'Speak-Unlock'}
                </span>
              </button>
              <button
                onClick={onToggleCamera}
                className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Camera (V)</div>
                  <div className="text-[10px] text-zinc-400">Street / Aerial Singapore</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">
                  {cameraMode === 'third-person' ? 'Street' : 'Aerial'}
                </span>
              </button>
            </div>
          )}

          <div className="py-1.5 bg-black flex justify-center">
            <div className="w-24 h-1 rounded-full bg-white/30" />
          </div>
        </div>
      </div>
    </div>
  );
};
