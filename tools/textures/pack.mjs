// The prebuilt texture pack: every generated file (public/ktx, public/baked) as one tar in a private
// Cloud Storage bucket, so a deploy build downloads it instead of encoding for half an hour.
//
//   ZB_TEXPACK_BUCKET=<bucket name>   where packs live (no default: without it nothing is fetched or sent)
//
//   npm run textures:pack             after `npm run build` (and the bake): upload this tree's pack
//
// The pack's key is a hash of the file names the build wants. Names carry a hash of each texture's
// source and settings, so the key changes exactly when the set of files does. `texpack-latest.tar`
// is the most recent upload: a build whose exact pack is missing starts from it and encodes the rest.
//
// Access: locally the logged-in gcloud account (`gcloud auth print-access-token`); in Cloud Build
// the build's service account through the metadata server (it needs roles/storage.objectViewer on
// the bucket). ZB_TEXPACK_TOKEN overrides both.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HERE, '../../public');
export const BUCKET = process.env.ZB_TEXPACK_BUCKET || '';

/** rels: paths under public/ ('ktx/...', 'baked/...'). */
export function packKey(rels) {
  return crypto.createHash('sha1').update([...rels].sort().join('\n')).digest('hex').slice(0, 16);
}

async function token() {
  if (process.env.ZB_TEXPACK_TOKEN) return process.env.ZB_TEXPACK_TOKEN;
  try {
    const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(1500) });
    if (r.ok) return (await r.json()).access_token;
  } catch { /* not on Google Cloud */ }
  try {
    return execFileSync('gcloud', ['auth', 'print-access-token'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

/** Download and unpack the pack for `key` (or the latest one) into public/. Returns what it got, or null. */
export async function fetchPack(key) {
  if (!BUCKET) return null;
  const t = await token();
  if (!t) { console.log('textures: no credentials for the texture pack, encoding locally'); return null; }
  for (const name of [`texpack-${key}.tar`, 'texpack-latest.tar']) {
    try {
      const r = await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(BUCKET)}/o/${encodeURIComponent(name)}?alt=media`, { headers: { Authorization: `Bearer ${t}` } });
      if (!r.ok) { if (r.status !== 404) console.log(`textures: pack ${name}: HTTP ${r.status}`); continue; }
      const tmp = path.join(HERE, '.texpack.tar');
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(tmp));
      execFileSync('tar', ['-xf', tmp, '-C', PUB]);
      const mb = (fs.statSync(tmp).size / 1048576).toFixed(0);
      fs.unlinkSync(tmp);
      console.log(`textures: unpacked ${name} (${mb} MB)`);
      return name;
    } catch (e) {
      console.log(`textures: pack ${name} failed (${String(e).slice(0, 100)})`);
    }
  }
  return null;
}

// ---- upload (run directly) ----
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!BUCKET) { console.error('pack: set ZB_TEXPACK_BUCKET to the bucket name'); process.exit(1); }
  const list = path.join(HERE, '.texpack.list');
  if (!fs.existsSync(list)) { console.error('pack: run "npm run build" (or "npm run textures") first'); process.exit(1); }
  const rels = fs.readFileSync(list, 'utf8').split('\n').filter(Boolean);
  const missing = rels.filter((r) => !fs.existsSync(path.join(PUB, r)));
  if (missing.length) { console.error(`pack: ${missing.length} files are missing (first: ${missing[0]}): build first`); process.exit(1); }
  const key = packKey(rels.filter((r) => r.endsWith('.ktx2')));
  const tar = path.join(HERE, `.texpack-${key}.tar`);
  execFileSync('tar', ['-cf', tar, '-C', PUB, '-T', list]);
  console.log(`pack: ${rels.length} files, ${(fs.statSync(tar).size / 1048576).toFixed(0)} MB, key ${key}`);
  for (const name of [`texpack-${key}.tar`, 'texpack-latest.tar']) execFileSync('gcloud', ['storage', 'cp', tar, `gs://${BUCKET}/${name}`], { stdio: 'inherit' });
  fs.unlinkSync(tar);
  console.log('pack: uploaded');
}
