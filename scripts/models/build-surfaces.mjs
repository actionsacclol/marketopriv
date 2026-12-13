#!/usr/bin/env node
// Dev-only: the shared surface library (src/render/kit/surfaces.ts) into public/models/textures/kit.
// Poly Haven textures (CC0), 1k download -> 512 px WebP: <name>_c (colour, made light grey with a mean of ~191 so a
// material's own colour tints it, like the town's surfaces), <name>_n (normal, OpenGL), <name>_r (roughness).
// Needs ffmpeg on PATH. Usage: node scripts/models/build-surfaces.mjs [name ...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '../../public/models/textures/kit');
const TMP = join(tmpdir(), 'marketo-surfaces');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

// our name = Poly Haven id. Keep in step with SURFACES in src/render/kit/surfaces.ts.
export const LIST = {
  wood: 'fine_grained_wood',
  oak: 'oak_wood_planks',
  darkwood: 'dark_wood',
  oldwood: 'wood_planks_grey',
  painted: 'distressed_painted_planks',
  plywood: 'plywood',
  metal: 'metal_plate',
  rust: 'rusty_metal_02',
  corrugated: 'corrugated_iron',
  grate: 'metal_grate_rusty',
  marble: 'marble_01',
  granite: 'granite_tile',
  sandstone: 'sandstone_blocks_08',
  mossy: 'mossy_stone_wall',
  plaster: 'white_plaster_rough_01',
  stucco: 'painted_plaster_wall',
  clayroof: 'clay_roof_tiles',
  thatch: 'thatch_roof_angled',
  forest: 'forest_ground_04',
  mud: 'brown_mud_02',
  cracked: 'mud_cracked_dry_03',
  snow: 'snow_02',
  gravel: 'gravel_floor',
  pebbles: 'clean_pebbles',
  rockground: 'rock_ground',
  woodchips: 'wood_chips',
  denim: 'denim_fabric',
  fabric: 'fabric_pattern_05',
  velvet: 'velour_velvet',
  leather: 'brown_leather',
  carpet: 'dirty_carpet',
  terrazzo: 'terrazzo_tiles',
  checker: 'checkered_pavement_tiles',
  rubber: 'rubber_tiles',
};

const only = process.argv.slice(2);
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

async function get(url, file) {
  if (existsSync(file)) return;
  const r = await fetch(url, { headers: { 'User-Agent': 'marketo-dev' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

for (const [name, id] of Object.entries(LIST)) {
  if (only.length && !only.includes(name)) continue;
  const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: { 'User-Agent': 'marketo-dev' } });
  if (!r.ok) {
    console.log(`${name}: no files for ${id} (${r.status})`);
    continue;
  }
  const files = await r.json();
  const pick = (k) => files[k]?.['1k']?.jpg?.url ?? files[k]?.['1k']?.png?.url;
  // Some fabrics have colour variants (col_01..) instead of one Diffuse map: the first one.
  if (!files.Diffuse && files.col_01) files.Diffuse = files.col_01;
  const urls = { c: pick('Diffuse'), n: pick('nor_gl'), r: pick('Rough') };
  if (!urls.c || !urls.n || !urls.r) {
    console.log(`${name}: ${id} lacks a map (${Object.entries(urls).filter(([, u]) => !u).map(([k]) => k).join(',')})`);
    continue;
  }
  for (const [k, u] of Object.entries(urls)) await get(u, join(TMP, `${name}_${k}.${u.endsWith('.png') ? 'png' : 'jpg'}`));
  const src = (k) => join(TMP, `${name}_${k}.${urls[k].endsWith('.png') ? 'png' : 'jpg'}`);
  // Colour: grey, moved so its mean is ~191 (the town surfaces' level), its contrast stretched at most 1.4x.
  const stats = ff(['-i', src('c'), '-vf', 'scale=512:512,format=gray,signalstats,metadata=print:file=-', '-f', 'null', '-']);
  const avg = Number(/YAVG=([\d.]+)/.exec(stats)?.[1] ?? 128);
  const k = Math.min(1.4, 191 / Math.max(20, avg));
  ff(['-i', src('c'), '-vf', `scale=512:512:flags=lanczos,format=gray,lutyuv=y=clip(191+(val-${avg.toFixed(1)})*${k.toFixed(3)}\\,0\\,255)`, '-c:v', 'libwebp', '-quality', '82', join(OUT, `${name}_c.webp`)]);
  ff(['-i', src('n'), '-vf', 'scale=512:512:flags=lanczos', '-c:v', 'libwebp', '-quality', '88', join(OUT, `${name}_n.webp`)]);
  ff(['-i', src('r'), '-vf', 'scale=256:256:flags=lanczos,format=gray', '-c:v', 'libwebp', '-quality', '80', join(OUT, `${name}_r.webp`)]);
  console.log(`${name}: ${id} (grey x${k.toFixed(2)})`);
}
