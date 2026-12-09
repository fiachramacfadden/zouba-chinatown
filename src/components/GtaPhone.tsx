import React, { useEffect, useState } from 'react';
import { useAiAvailable } from '../services/aiStatus';
import { PhrasebookApp } from './learn/PhrasebookApp';
import { TeacherApp } from './lessons/TeacherApp';
import { learnBus } from '../learn/bus';
import { RadioSettings } from './RadioLayer';
import { ChevronLeft, Mic, PhoneOff, RotateCcw, RotateCw, X } from 'lucide-react';
import { K } from '../ui/kit';
import { MasteryState } from '../data/vocab';
import { LEXICON } from '../learn/lexicon';
import { phrasebook } from '../learn/phrasebook';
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

type PhoneApp = 'home' | 'call' | 'streetview' | 'passport' | 'gps' | 'settings' | 'teacher';
type AppId = Exclude<PhoneApp, 'home'>;

/** What each page is called: the hanzi (it is also the app's icon), then a quiet gloss. */
const TITLES: Record<AppId, [string, string]> = {
  teacher: ['老师', 'Teacher'],
  passport: ['词典', 'Words'],
  gps: ['地图', 'Map'],
  streetview: ['街景', 'Street View'],
  call: ['通话', 'Live call'],
  settings: ['设置', 'Settings'],
};

const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** The game's own clock, as the HUD shows it (one source: the phone reads what the corner says). */
function useHudClock(on: boolean): string {
  const read = () => document.querySelector('#hud-top-right .zb-num')?.textContent ?? '';
  const [t, setT] = useState('');
  useEffect(() => {
    if (!on) return;
    setT(read());
    const iv = setInterval(() => setT(read()), 1000);
    return () => clearInterval(iv);
  }, [on]);
  return t;
}

/** Street View where you stand. No photo (offline, or none taken here): say so, plainly. */
const StreetView: React.FC<{ lat: number; lng: number; heading: number; zoneName: string; turn: (d: number) => void }> = ({ lat, lng, heading, zoneName, turn }) => {
  const src = `/api/streetview?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&heading=${Math.round(heading)}`;
  const [state, setState] = useState<{ src: string; s: 'load' | 'ok' | 'none' }>({ src, s: 'load' });
  const s = state.src === src ? state.s : 'load';
  return (
    <div className="pn-sv" data-state={s}>
      <img key={src} src={src} alt={`Street View at ${zoneName}`} onLoad={() => setState({ src, s: 'ok' })} onError={() => setState({ src, s: 'none' })} />
      {s === 'none' && (
        <div className="pn-empty" id="streetview-empty">
          <span className="zb-hz" lang="zh-Hans">没有照片</span>
          <span>No photo here right now.</span>
        </div>
      )}
      <div className="pn-sv-turn">
        <button type="button" className="zb-tool" aria-label="Look left" onClick={() => turn(-90)}>
          <RotateCcw size={19} strokeWidth={1.75} />
        </button>
        <button type="button" className="zb-tool" aria-label="Look right" onClick={() => turn(90)}>
          <RotateCw size={19} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
};

/**
 * The phone (Tab): a handset that rises in the bottom right (a bottom sheet on a narrow screen).
 * Home is the place you are standing in and a grid of apps whose icons are their own names in hanzi;
 * each app has a back arrow and a close button, and nothing else in its bar.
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
  onPracticeWord: _onPracticeWord,
}) => {
  const aiOn = useAiAvailable();
  const [app, setApp] = useState<PhoneApp>('home');
  const [svHeadingOffset, setSvHeadingOffset] = useState(0);
  const clock = useHudClock(isOpen);

  if (!isOpen) return null;

  // the same count the Words app opens on: words met in the world (phrasebook), not the old 40-word list
  const words = phrasebook.all();
  const metCount = LEXICON.reduce((n, e) => n + (words[e.id] ? 1 : 0), 0);
  const headingDeg = (((-yaw * 180) / Math.PI + 180 + svHeadingOffset) % 360 + 360) % 360;
  const live = liveStatus === 'live';
  const apps: { id: AppId; fig?: string }[] = [
    { id: 'teacher' },
    { id: 'passport', fig: metCount ? String(metCount) : undefined },
    { id: 'gps' },
    { id: 'streetview' },
    // the live voice call needs the AI service: hidden while it is down
    ...(aiOn || live ? [{ id: 'call' as const, fig: live ? 'On' : undefined }] : []),
    { id: 'settings' },
  ];

  return (
    <div id="phone" data-app={app} className="zb-phone zb-panel" role="dialog" aria-label="Phone">
      {app === 'home' ? (
        <>
          <div className="pn-status">
            <span className="zb-num">{clock}</span>
            <button type="button" className="zb-tool" aria-label="Close (Tab)" onClick={onClose}>
              <X size={19} strokeWidth={1.75} />
            </button>
          </div>
          {/* where you are: the wallpaper is the street's name */}
          <div className="pn-here">
            <span className="zb-hz" lang="zh-Hans">{zoneCn.split(/\s*·\s*/).pop()}</span>
            <span className="zb-en">{title(zoneName)}</span>
          </div>
          <div className="pn-apps">
            {apps.map((a, i) => (
              <button key={a.id} type="button" className="pn-app" data-app={a.id} data-tone={a.id === 'teacher' ? 'acc' : undefined} data-live={a.id === 'call' && live ? '' : undefined} style={{ ['--i' as string]: i }} onClick={() => setApp(a.id)}>
                <span className="pn-app-icon zb-hz" lang="zh-Hans">{TITLES[a.id][0]}</span>
                <span className="pn-app-name">{TITLES[a.id][1]}</span>
                {a.fig && <span className="pn-app-fig zb-num">{a.fig}</span>}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="zb-bar">
          <button type="button" className="zb-tool" aria-label="Back" onClick={() => setApp('home')}>
            <ChevronLeft size={20} strokeWidth={1.75} />
          </button>
          <div className="zb-bar-title">
            <span className="zb-hz" lang="zh-Hans">{TITLES[app][0]}</span>
            <span className="zb-en">{TITLES[app][1]}</span>
          </div>
          <button type="button" className="zb-tool" aria-label="Close (Tab)" onClick={onClose}>
            <X size={19} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* 黄老师: lessons, the walking tour, errands, the course map (src/lessons) */}
      {app === 'teacher' && <TeacherApp onClose={onClose} />}

      {/* LIVE VOICE CALL */}
      {app === 'call' && (
        <div className="zb-call">
          <div className="zb-level" data-live={live ? '' : undefined} aria-hidden>
            {[0.4, 0.7, 1.0, 0.85, 0.55, 0.9, 0.5].map((m, i) => (
              <i key={i} style={{ transform: `scaleY(${live ? Math.max(0.2, Math.min(1, micVolume * m * 1.5)).toFixed(2) : 0.2})` }} />
            ))}
          </div>
          <div>
            <div className="zb-hz" lang="zh-Hans" style={{ fontSize: 28, fontWeight: 700 }}>走 · 跑 · 车</div>
            <div className="zb-en" style={{ fontSize: 13, marginTop: 6 }}>{live ? 'Say one. You move.' : liveStatus === 'connecting' ? 'Connecting…' : 'Say a word to move'}</div>
          </div>
          {!aiOn && !live ? (
            <p className="zb-py" style={{ fontSize: 13 }}>Voice is offline. Try again later.</p>
          ) : (
            <button type="button" className="zb-icon pn-call-btn" data-state={live ? 'on' : undefined} aria-label={live ? 'End the call' : 'Start the call'} onClick={onToggleLive}>
              {live ? <PhoneOff size={24} strokeWidth={1.75} /> : <Mic size={24} strokeWidth={1.75} />}
            </button>
          )}
        </div>
      )}

      {/* Street View at your position */}
      {app === 'streetview' && <StreetView lat={lat} lng={lng} heading={headingDeg} zoneName={zoneName} turn={(d) => setSvHeadingOffset((h) => h + d)} />}

      {/* 我的词典: every word met in the world, with spaced review */}
      {app === 'passport' && (
        <PhrasebookApp
          onReview={() => {
            onClose();
            setTimeout(() => learnBus.startReview(), 200);
          }}
        />
      )}

      {/* Fast travel: tap a place, you are there */}
      {app === 'gps' && (
        <div className="zb-panel-body pn-places">
          {FAST_TRAVEL_DESTINATIONS.map((loc) => (
              <button
                key={loc.name}
                type="button"
                className="zb-item"
                onClick={() => {
                  onFastTravel(loc.lat, loc.lng, loc.name.toUpperCase(), loc.yaw);
                  onClose();
                }}
              >
                <span className="zb-item-text">
                  <span className="zb-item-hz" lang="zh-Hans">{loc.cn}</span>
                  <span className="zb-item-sub">{loc.name}</span>
                </span>
              </button>
          ))}
        </div>
      )}

      {/* SETTINGS */}
      {app === 'settings' && (
        <div className="zb-panel-body">
          <button type="button" className="zb-row-ctl" onClick={onToggleTimeOfDay}>
            <span>Time <K>N</K></span>
            <span className="zb-row-val">{timeOfDay === 'day' ? 'Day' : 'Night'}</span>
          </button>
          <button type="button" className="zb-row-ctl" onClick={onToggleCamera}>
            <span>Camera <K>V</K></span>
            <span className="zb-row-val">{cameraMode === 'third-person' ? 'Street' : 'Aerial'}</span>
          </button>
          <button type="button" className="zb-row-ctl" onClick={onToggleProgression}>
            {/* actions open once their word is taught (speaking is never required): off is free roam */}
            <span>Learn to unlock</span>
            <span className="zb-row-val">{progressionMode === 'free-roam' ? 'Off' : 'On'}</span>
          </button>
          <RadioSettings />
        </div>
      )}
    </div>
  );
};
