// The day sky exactly as the game lights with it (processDayHdr: rotated, sun clamped, scaled), written as raw
// float RGBA for the Cycles world, plus the game sun direction. Usage: npx tsx tools/bakedpilot/export_sky.ts <outdir>
import * as fs from 'fs';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { processDayHdr, SUN_DIR, SKY_YAW } from '../../src/game/renderPipeline';
const buf = fs.readFileSync(new URL('../../public/textures/env_kloofendal_48d_1k.hdr', import.meta.url));
const L = new RGBELoader(); L.setDataType(1015 as any); // FloatType
const r: any = (L as any).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
console.log(r.width, r.height, r.data.constructor.name);
const out = processDayHdr(r.data, r.width, r.height);
const OUT = process.argv[2] || '/opt/bp'; fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(OUT + '/sky_game.f32', Buffer.from(out.buffer));
fs.writeFileSync(OUT + '/sky_game.json', JSON.stringify({ w: r.width, h: r.height, sun: SUN_DIR.toArray(), yaw: SKY_YAW }));
console.log(JSON.stringify({ sun: SUN_DIR.toArray(), yaw: SKY_YAW }));
