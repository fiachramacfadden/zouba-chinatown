/** Startup timeline (window.__zbBoot): what the loader was doing and when, for error reports. */
export function bootMark(what: string) {
  const w = window as any;
  (w.__zbBoot ||= []).push([what, Math.round(performance.now())]);
}
