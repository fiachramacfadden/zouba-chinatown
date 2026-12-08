import React, { useState } from 'react';
import { useAiAvailable } from '../services/aiStatus';
import { PhrasebookApp } from './learn/PhrasebookApp';
import { TeacherApp } from './lessons/TeacherApp';
import { learnBus } from '../learn/bus';
import { RadioSettings } from './RadioLayer';
import { BookOpen, ChevronLeft, ChevronRight, Compass, Eye, GraduationCap, Mic, Phone, PhoneOff, RotateCcw, RotateCw, Settings, X } from 'lucide-react';
import { K } from '../ui/kit';
import { MasteryState, VOCAB_LIST } from '../data/vocab';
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

const ICON = { size: 19, strokeWidth: 1.75 } as const;

/** What each page is called in its top bar: the hanzi, then a quiet gloss. */
const TITLES: Record<Exclude<PhoneApp, 'home'>, [string, string]> = {
  teacher: ['老师', 'Teacher'],
  passport: ['词典', 'Words'],
  gps: ['地图', 'Map'],
  streetview: ['街景', 'Street View'],
  call: ['通话', 'Live call'],
  settings: ['设置', 'Settings'],
};

/**
 * The phone (Tab): one plain panel in the bottom right (a bottom sheet on a narrow screen). Home is a
 * short list of pages; each page has a back arrow and a close button, and nothing else in its bar.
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
  const aiOn = useAiAvailable();
  const [app, setApp] = useState<PhoneApp>('home');
  const [svHeadingOffset, setSvHeadingOffset] = useState(0);

  if (!isOpen) return null;

  const learnedCount = VOCAB_LIST.filter((v) => mastery[v.id] && mastery[v.id] !== 'unseen').length;
  const headingDeg = (((-yaw * 180) / Math.PI + 180 + svHeadingOffset) % 360 + 360) % 360;
  const live = liveStatus === 'live';
  const apps: { id: Exclude<PhoneApp, 'home'>; icon: React.ReactNode; fig?: string }[] = [
    { id: 'teacher', icon: <GraduationCap {...ICON} /> },
    { id: 'passport', icon: <BookOpen {...ICON} />, fig: `${learnedCount}/${VOCAB_LIST.length}` },
    { id: 'gps', icon: <Compass {...ICON} /> },
    { id: 'streetview', icon: <Eye {...ICON} /> },
    // the live voice call needs the AI service: hidden while it is down
    ...(aiOn || live ? [{ id: 'call' as const, icon: <Phone {...ICON} />, fig: live ? 'On' : undefined }] : []),
    { id: 'settings', icon: <Settings {...ICON} /> },
  ];

  return (
    <div id="phone" data-app={app} className="zb-phone zb-panel" role="dialog" aria-label="Phone">
      <div className="zb-bar">
        {app !== 'home' ? (
          <button type="button" className="zb-tool" aria-label="Back" onClick={() => setApp('home')}>
            <ChevronLeft size={20} strokeWidth={1.75} />
          </button>
        ) : null}
        <div className="zb-bar-title" style={app === 'home' ? { paddingLeft: 14 } : undefined}>
          {app === 'home' ? (
            <>
              <span className="zb-hz" lang="zh-Hans">{zoneCn}</span>
              <span className="zb-en">{zoneName.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}</span>
            </>
          ) : (
            <>
              <span className="zb-hz" lang="zh-Hans">{TITLES[app][0]}</span>
              <span className="zb-en">{TITLES[app][1]}</span>
            </>
          )}
        </div>
        <button type="button" className="zb-tool" aria-label="Close (Tab)" onClick={onClose}>
          <X size={19} strokeWidth={1.75} />
        </button>
      </div>

      {/* HOME: the pages */}
      {app === 'home' && (
        <div className="zb-panel-body">
          {apps.map((a) => (
            <button key={a.id} type="button" className="zb-item" data-app={a.id} onClick={() => setApp(a.id)}>
              <span className="zb-item-icon">{a.icon}</span>
              <span className="zb-item-text">
                <span className="zb-item-hz" lang="zh-Hans">{TITLES[a.id][0]}</span>
                <span className="zb-item-sub">{TITLES[a.id][1]}</span>
              </span>
              {a.fig && <span className="zb-item-fig" style={a.id === 'call' ? { color: 'var(--zb-acc)' } : undefined}>{a.fig}</span>}
              <ChevronRight size={16} strokeWidth={1.75} style={{ color: 'var(--zb-text-3)', flex: 'none' }} />
            </button>
          ))}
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
            <div className="zb-hz" lang="zh-Hans" style={{ fontSize: 22 }}>走 · 跑 · 车 · 你好</div>
            <div className="zb-en" style={{ fontSize: 13, marginTop: 4 }}>{live ? 'Say one. You move.' : liveStatus === 'connecting' ? 'Connecting…' : 'Say a word to move'}</div>
          </div>
          {!aiOn && !live ? (
            <p className="zb-py" style={{ fontSize: 13 }}>Live voice is resting for now. Try again later.</p>
          ) : (
            <button type="button" className="zb-icon" data-state={live ? 'on' : undefined} style={{ width: 64, height: 64, animation: 'none', touchAction: 'manipulation', background: live ? undefined : 'var(--zb-raise-2)' }} aria-label={live ? 'End the call' : 'Start the call'} onClick={onToggleLive}>
              {live ? <PhoneOff size={24} strokeWidth={1.75} /> : <Mic size={24} strokeWidth={1.75} />}
            </button>
          )}
        </div>
      )}

      {/* Street View at your position */}
      {app === 'streetview' && (
        <div className="zb-streetview">
          <img src={`/api/streetview?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&heading=${Math.round(headingDeg)}`} alt={`Street View at ${zoneName}`} />
          <div style={{ display: 'flex', gap: 12 }}>
            <button type="button" className="zb-tool" style={{ background: 'var(--zb-raise)' }} aria-label="Look left" onClick={() => setSvHeadingOffset((h) => h - 90)}>
              <RotateCcw size={19} strokeWidth={1.75} />
            </button>
            <button type="button" className="zb-tool" style={{ background: 'var(--zb-raise)' }} aria-label="Look right" onClick={() => setSvHeadingOffset((h) => h + 90)}>
              <RotateCw size={19} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {/* 我的词典: every word met in the world, with spaced review */}
      {app === 'passport' && (
        <PhrasebookApp
          onReview={() => {
            onClose();
            setTimeout(() => learnBus.startReview(), 200);
          }}
        />
      )}

      {/* Fast travel */}
      {app === 'gps' && (
        <div className="zb-panel-body">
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
            <span>Speak to unlock</span>
            <span className="zb-row-val">{progressionMode === 'free-roam' ? 'Off' : 'On'}</span>
          </button>
          <RadioSettings />
        </div>
      )}
    </div>
  );
};
