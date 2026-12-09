// Credits and attribution, in the game.
//
// The page is the project's own CREDITS.md and public/data/open/SOURCES.md, read at build time
// (Vite ?raw), so what the game shows cannot drift from what the repository records. Nothing here is
// retyped: add a source to those files and it appears on the page.
//
//   <CreditsPage />       the page (mounted once; opened with openCredits())
//   <AttributionSlot />   one quiet line at the screen edge: the map data credit, always; and the
//                         Google Maps mark with the tiles' own attribution while 3D tiles are on screen
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import creditsMd from '../../CREDITS.md?raw';
import sourcesMd from '../../public/data/open/SOURCES.md?raw';

// ---------------------------------------------------------------- a small markdown reader (headings, lists, tables, quotes)
type Block = { kind: 'p'; text: string } | { kind: 'quote'; text: string } | { kind: 'list'; items: { depth: number; text: string }[] } | { kind: 'table'; head: string[]; rows: string[][] };
export interface Section {
  title: string;
  blocks: Block[];
}

const cells = (line: string) => line.replace(/^\s*\||\|\s*$/g, '').split('|').map((c) => c.trim());

export function parseSections(md: string): { lead: Block[]; sections: Section[] } {
  const lines = md.replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const lead: Block[] = [];
  const sections: Section[] = [];
  let into = lead;
  let para: string[] = [];
  const flush = () => {
    if (para.length) into.push({ kind: 'p', text: para.join(' ') });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (/^#\s/.test(line)) continue; // the file's own title
    const h = /^#{2,3}\s+(.*)$/.exec(line);
    if (h) {
      flush();
      sections.push({ title: h[1].replace(/\s*\(.*\)\s*$/, ''), blocks: [] });
      into = sections[sections.length - 1].blocks;
    } else if (/^\|/.test(line)) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      i--;
      const body = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
      if (body.length) into.push({ kind: 'table', head: body[0], rows: body.slice(1) });
    } else if (/^[-*]\s+/.test(line)) {
      flush();
      const last = into[into.length - 1];
      const list = last?.kind === 'list' ? last : (into.push({ kind: 'list', items: [] }), into[into.length - 1] as Extract<Block, { kind: 'list' }>);
      list.items.push({ depth: Math.floor((raw.length - raw.trimStart().length) / 2), text: line.replace(/^[-*]\s+/, '') });
    } else if (/^>/.test(line)) {
      flush();
      const t = line.replace(/^>\s?/, '');
      const last = into[into.length - 1];
      if (last?.kind === 'quote') last.text = `${last.text} ${t}`.trim();
      else if (t) into.push({ kind: 'quote', text: t });
    } else if (!line) flush();
    else para.push(line);
  }
  flush();
  return { lead, sections };
}

/** inline marks: [text](url), bare links, **bold**, `code` */
const Inline: React.FC<{ text: string }> = ({ text }) => {
  const out: React.ReactNode[] = [];
  const re = /\[([^\]]+)\]\((https?:[^)\s]+)\)|(https?:\/\/[^\s)|]+[^\s).,;|])|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let at = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const k = out.length;
    if (m[1]) out.push(<a key={k} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>);
    else if (m[3]) out.push(<a key={k} href={m[3]} target="_blank" rel="noopener noreferrer">{m[3].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>);
    else if (m[4]) out.push(<strong key={k}>{m[4]}</strong>);
    else out.push(<code key={k}>{m[5]}</code>);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
};

const Blocks: React.FC<{ blocks: Block[] }> = ({ blocks }) => (
  <>
    {blocks.map((b, i) =>
      b.kind === 'p' ? (
        <p key={i}><Inline text={b.text} /></p>
      ) : b.kind === 'quote' ? (
        <blockquote key={i}><Inline text={b.text} /></blockquote>
      ) : b.kind === 'list' ? (
        <ul key={i}>
          {b.items.map((it, k) => (
            <li key={k} data-depth={it.depth || undefined}><Inline text={it.text} /></li>
          ))}
        </ul>
      ) : (
        // a table reads as rows of "what: where it is from, licence": the count columns are left to the file
        <ul key={i} className="cr-rows">
          {b.rows.map((r, k) => {
            const keep = b.head.map((h, c) => ({ h, v: r[c] ?? '' })).filter((x) => x.v && !/^(window|disc)$/i.test(x.h));
            return (
              <li key={k}>
                <strong><Inline text={keep[0]?.v ?? ''} /></strong>
                {keep.slice(1).map((x, c) => (
                  <span key={c}> · <Inline text={x.v} /></span>
                ))}
              </li>
            );
          })}
        </ul>
      )
    )}
  </>
);

const CREDITS = parseSections(creditsMd);
const SOURCES = parseSections(sourcesMd);
/** what the licences ask to be seen, not merely reachable: open without a tap */
const OPEN = /open map data|crowd and player|libraries/i;

// ---------------------------------------------------------------- open / close
let shown = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  shown = v;
  subs.forEach((f) => f());
};
export const openCredits = () => set(true);
export const closeCredits = () => set(false);
const useShown = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => shown
  );

export const CreditsPage: React.FC = () => {
  const on = useShown();
  useEffect(() => {
    if (!on) return;
    const down = (e: KeyboardEvent) => {
      // the page owns the keyboard while it is up: nothing behind it moves or answers
      if (e.code === 'Escape') closeCredits();
      if (!e.metaKey && !e.ctrlKey && e.code !== 'Tab') e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [on]);
  if (!on) return null;
  return (
    <div id="credits" className="cr-page" role="dialog" aria-modal="true" aria-label="Credits" data-words="skip">
      <div className="cr-col">
        <header className="cr-head">
          <h2>
            <span className="zb-hz" lang="zh-Hans">鸣谢</span> Credits
          </h2>
          <button type="button" className="zb-icon" data-size="s" data-quiet="" aria-label="Close (Esc)" onClick={closeCredits} autoFocus>
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>
        {CREDITS.sections.map((s) => (
          <details key={s.title} open={OPEN.test(s.title)}>
            <summary>{s.title}</summary>
            <Blocks blocks={s.blocks} />
          </details>
        ))}
        <details>
          <summary>Open data, file by file</summary>
          {SOURCES.sections.map((s) => (
            <section key={s.title}>
              <h3>{s.title}</h3>
              <Blocks blocks={s.blocks} />
            </section>
          ))}
        </details>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- the attribution line
interface TilesLike {
  getAttributions?: (target?: unknown[]) => { type?: string; value?: unknown }[];
  group?: { visible?: boolean; parent?: unknown };
}
/** the Google 3D tiles, when the engine is streaming them and they are in the scene */
function tilesOnScreen(): { text: string } | null {
  const t = (window as unknown as { __zb?: { tiles?: TilesLike | null } }).__zb?.tiles;
  if (!t || t.group?.visible === false || (t.group && !t.group.parent)) return null;
  let text = '';
  try {
    text = (t.getAttributions?.([]) ?? []).filter((a) => a.type === 'string' && typeof a.value === 'string').map((a) => a.value as string).join('; ');
  } catch {
    /* an older renderer: the mark alone */
  }
  return { text };
}

/**
 * One line at the top left, straight on the world. Always: the map data credit (a tap opens the
 * credits). While Google's photorealistic tiles are on screen: the Google Maps mark first, then the
 * data providers the tiles themselves name, as the Map Tiles terms require.
 */
export const AttributionSlot: React.FC = () => {
  const [tiles, setTiles] = useState<{ text: string } | null>(null);
  useEffect(() => {
    const read = () => {
      const now = tilesOnScreen();
      setTiles((was) => (was?.text === now?.text && Boolean(was) === Boolean(now) ? was : now));
    };
    read();
    const iv = setInterval(read, 2000);
    return () => clearInterval(iv);
  }, []);
  return (
    <div id="attribution" className="cr-slot" data-tiles={tiles ? '' : undefined} data-words="skip">
      {tiles && (
        <span className="cr-google" translate="no">
          Google Maps
        </span>
      )}
      {tiles?.text && <span className="cr-data">{tiles.text}</span>}
      <button type="button" onClick={openCredits} aria-label="Map data: OpenStreetMap contributors. Open the credits">
        © OpenStreetMap
      </button>
    </div>
  );
};

if (typeof window !== 'undefined') {
  (window as unknown as { __credits: unknown }).__credits = { open: openCredits, close: closeCredits, sections: () => [...CREDITS.sections.map((s) => s.title), ...SOURCES.sections.map((s) => s.title)] };
}
