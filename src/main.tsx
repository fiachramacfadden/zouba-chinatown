import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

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
    <App />
  </React.StrictMode>
);
