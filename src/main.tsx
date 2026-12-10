// First import: every 2D canvas is followed from here on, for its baked copy (canvasBake.ts).
import './game/canvasRecorder';
// the CJK face guard for every canvas (signs/cjk.ts), outside the recorder so the face it sets is part of the hash
import './game/signs/cjk';
// Texture URL rewrites must be in place before any module starts a texture load.
import './game/textureUrls';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { ErrorBoundary, SystemStates } from './ui/states';
import { AttributionSlot, CreditsPage } from './ui/credits';

// Automated test browsers (navigator.webdriver) and every local build (localhost, used only by
// development and tests) stay silent; add ?sound to a local URL to hear it. The browser voice goes
// through the OS speech service, which no browser mute flag reaches.
const localBuild = typeof location !== 'undefined' && /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) && !/[?&]sound\b/.test(location.search);
if (typeof navigator !== 'undefined' && (navigator.webdriver || localBuild)) {
  try {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 300); };
    for (const key of ['AudioContext', 'webkitAudioContext']) {
      const AC = (window as any)[key];
      if (!AC) continue;
      AC.prototype.resume = function () { void this.suspend?.(); return Promise.resolve(); };
      // a context created after a click starts running without resume(): suspend it at birth
      (window as any)[key] = class extends AC { constructor(...a: any[]) { super(...a); void (this as any).suspend?.(); } };
    }
    const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
  } catch { /* ignore */ }
}

((window as any).__zbBoot ||= []).push(['main', Math.round(performance.now())]);
// Script errors and loading stalls go to our own server log (/api/clientlog), so a loader that
// hangs on someone else's machine can be diagnosed. At most 6 reports per page.
let zbReports = 0;
export function reportClientIssue(kind: string, msg: string, stack = '', stage = '') {
  const w = window as any;
  (w.__zbErrors ||= []).push(msg);
  if (zbReports++ >= 6) return;
  const build = Array.from(document.scripts).map((s) => s.src).find((s) => s.includes('/assets/index-')) || '';
  const body = JSON.stringify({ kind, msg, stack, stage, boot: w.__zbBoot || [], build: build.replace(/^.*\/assets\//, '') });
  try {
    if (!navigator.sendBeacon?.('/api/clientlog', new Blob([body], { type: 'application/json' })))
      fetch('/api/clientlog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch {
    /* reporting must never throw */
  }
}
(window as any).__zbReport = reportClientIssue;
window.addEventListener('error', (e) => {
  if (!e.message || /ResizeObserver loop/.test(e.message)) return;
  reportClientIssue('error', e.message, (e.error && e.error.stack) || `${e.filename}:${e.lineno}`);
});
window.addEventListener('unhandledrejection', (e) => {
  const r: any = e.reason;
  reportClientIssue('rejection', String(r?.message ?? r), String(r?.stack ?? ''));
});

// If this page is an old cached copy, reload once onto the current deploy.
fetch('/api/build', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((j: { entry?: string } | null) => {
    const running = Array.from(document.scripts).map((s) => s.src).find((s) => s.includes('/assets/index-'));
    if (!j?.entry || !running || running.endsWith(j.entry)) return;
    if (sessionStorage.getItem('zbBuildReload') === j.entry) return;
    sessionStorage.setItem('zbBuildReload', j.entry);
    const u = new URL(location.href);
    u.searchParams.set('v', j.entry.replace(/^.*index-|\.js$/g, ''));
    location.replace(u.toString());
  })
  .catch(() => {});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <SystemStates />
    <AttributionSlot />
    <CreditsPage />
  </React.StrictMode>
);
