// The states nobody plans for, each as one calm line in the shared system (styles: ./ui-states.css):
//
//   offline        the network dropped: a note that fades; the street carries on
//   online         it came back: a shorter note
//   update         a newer build is out and a piece of this one is gone: a note with Reload
//   gpu            the graphics context was lost: a still screen, one line, Reload (clears itself if it returns)
//   crash          a render error (the error boundary): the same screen
//
// Never a browser alert, a red box or a stack trace: details go to /api/clientlog (src/main.tsx).
// window.__states.show(kind) / .clear() drive it from tests.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export type StateKind = 'offline' | 'online' | 'update' | 'gpu' | 'crash';

const reload = () => location.reload();

/** The reload pill: 再来, "again". Enter works too while a stop screen is up. */
const Again: React.FC<{ auto?: boolean }> = ({ auto }) => (
  <button type="button" className="zb-pill" data-tone="acc" autoFocus={auto} onClick={reload} aria-label="Reload the game">
    <span className="zb-k">↵</span>
    <span className="zb-pill-text">
      <span className="zb-pill-hz" lang="zh-Hans">
        再来
      </span>
      <span className="zb-pill-py">zài lái</span>
    </span>
  </button>
);

/** A full stop: the game cannot go on as it is. One line and the way out. */
export const StopScreen: React.FC<{ kind: 'gpu' | 'crash' }> = ({ kind }) => {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      reload();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, []);
  return (
    <div id="zs-stop" className="zs-stop zb-ui" data-kind={kind} role="alertdialog" aria-label={kind === 'gpu' ? 'Graphics paused' : 'The game stopped'}>
      <div className="zs-stop-hz" lang="zh-Hans">
        哎呀
      </div>
      <p className="zs-stop-line" data-words="note">
        {kind === 'gpu' ? 'The graphics took a break.' : 'Aiya. The game tripped over something.'}
      </p>
      <Again auto />
    </div>
  );
};

/** Catches a render error anywhere below it; the report goes to the server log, the player gets one line. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { dead: boolean }> {
  state = { dead: false };
  componentDidMount() {
    // tests: see the stop screen without breaking anything
    (window as unknown as { __crashTest?: () => void }).__crashTest = () => this.setState({ dead: true });
  }
  static getDerivedStateFromError() {
    return { dead: true };
  }
  componentDidCatch(err: Error, info: React.ErrorInfo) {
    (window as unknown as { __zbReport?: (k: string, m: string, s?: string, st?: string) => void }).__zbReport?.('render', String(err?.message ?? err), String(err?.stack ?? ''), String(info?.componentStack ?? '').slice(0, 600));
  }
  render() {
    return this.state.dead ? <StopScreen kind="crash" /> : this.props.children;
  }
}

const NOTE: Record<'offline' | 'online' | 'update', { hz: string; en: string; ms: number }> = {
  offline: { hz: '断线了', en: 'Offline. The street carries on.', ms: 5000 },
  online: { hz: '好了', en: 'Back online.', ms: 2400 },
  update: { hz: '新版本', en: 'A new version is ready.', ms: 0 },
};

/** Mounted once beside the app: listens for the browser's own signals and shows the matching state. */
export const SystemStates: React.FC = () => {
  const [note, setNote] = useState<{ kind: 'offline' | 'online' | 'update'; key: number } | null>(null);
  const [stop, setStop] = useState<'gpu' | null>(null);
  useEffect(() => {
    let n = 0;
    let wasOff = false;
    const show = (kind: 'offline' | 'online' | 'update') => setNote({ kind, key: ++n });
    const off = () => {
      wasOff = true;
      show('offline');
    };
    const on = () => {
      if (wasOff) show('online');
      wasOff = false;
    };
    // a lazy piece of an older build is gone after a deploy: say so once, offer the reload
    const gone = /dynamically imported module|Importing a module script failed|ChunkLoadError|error loading dynamically imported/i;
    let told = false;
    const rejected = (e: PromiseRejectionEvent) => {
      if (told || !gone.test(String((e.reason as { message?: string })?.message ?? e.reason))) return;
      told = true;
      show('update');
    };
    // context events do not bubble, but they are captured on the way down
    const lost = (e: Event) => {
      if (!(e.target instanceof HTMLCanvasElement) || !e.target.closest('#root')) return;
      setStop('gpu');
    };
    const restored = (e: Event) => {
      if (e.target instanceof HTMLCanvasElement) setStop(null);
    };
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    window.addEventListener('unhandledrejection', rejected);
    document.addEventListener('webglcontextlost', lost, true);
    document.addEventListener('webglcontextrestored', restored, true);
    (window as unknown as { __states: unknown }).__states = {
      show: (k: StateKind) => (k === 'gpu' ? setStop('gpu') : k === 'crash' ? undefined : show(k)),
      clear: () => {
        setNote(null);
        setStop(null);
      },
    };
    return () => {
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
      window.removeEventListener('unhandledrejection', rejected);
      document.removeEventListener('webglcontextlost', lost, true);
      document.removeEventListener('webglcontextrestored', restored, true);
    };
  }, []);
  // a note that fades takes itself away
  useEffect(() => {
    if (!note) return;
    const ms = NOTE[note.kind].ms;
    if (!ms) return;
    const t = setTimeout(() => setNote((c) => (c === note ? null : c)), ms + 400);
    return () => clearTimeout(t);
  }, [note]);
  const n = note ? NOTE[note.kind] : null;
  return createPortal(
    <>
      {note && n && (
        <div className="zs-slot zb-ui">
          <div key={note.key} id="zs-note" data-kind={note.kind} className="zb-toast zs-note" data-stay={n.ms ? undefined : ''} role="status" style={{ ['--life' as string]: `${n.ms}ms` }}>
            <span className="zb-hz" lang="zh-Hans">
              {n.hz}
            </span>
            <span>{n.en}</span>
            {note.kind === 'update' && (
              <button type="button" className="zs-link" onClick={reload}>
                Reload
              </button>
            )}
          </div>
        </div>
      )}
      {stop && <StopScreen kind={stop} />}
    </>,
    document.body
  );
};
