// Text files read into the bundle at build time (Vite's ?raw).
declare module '*.md?raw' {
  const text: string;
  export default text;
}
