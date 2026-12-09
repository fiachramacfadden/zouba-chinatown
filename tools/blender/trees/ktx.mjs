// KTX2 encoder (Basis Universal, wasm): run from a directory with ktx2-encoder and sharp installed.
// usage: node enc.mjs in.png out.ktx2 [etc1s|uastc] [srgb|linear|normal] [quality]
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
import fs from 'fs';
const [,, inp, out, mode='etc1s', space='srgb', q='160'] = process.argv;
const imageDecoder = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data: new Uint8Array(data) }; };
const t = Date.now();
const r = await encodeToKTX2(new Uint8Array(fs.readFileSync(inp)), { imageDecoder, isUASTC: mode === 'uastc', generateMipmap: true, isSetKTX2SRGBTransferFunc: space === 'srgb', isPerceptual: space === 'srgb', isNormalMap: space === 'normal', qualityLevel: +q, compressionLevel: 2, needSupercompression: true });
fs.writeFileSync(out, r); console.log(out, r.length, Date.now() - t, 'ms');
