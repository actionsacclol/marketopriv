// The camera check (2026-12-14): every shot of every town / 2.5D story in a hub's data, scored without drawing it.
// Run: npx tsx scripts/camera-check.ts <path to marketo-db.json> [--flat] [--rows] [--only=reel_id]
//   --flat  also scores every town story as 2.5D (people=flat)
//   --rows  prints every flagged shot
import { readFileSync } from 'node:fs';
import { townCameraCheck } from '../src/render/presets/town';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.log('usage: npx tsx scripts/camera-check.ts <marketo-db.json> [--flat] [--rows] [--only=id]');
  process.exit(1);
}
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const db = JSON.parse(readFileSync(file, 'utf8')) as { reels?: Array<{ id: string; preset: string; title?: string; fields: Record<string, unknown> }> };
const reels = (db.reels ?? []).filter((r) => (r.preset === 'town' || r.preset === 'flat') && String(r.fields?.beats ?? '').split('\n').length >= 10 && (!only || r.id === only));
const total = new Map<string, number>();
let shots = 0;
let leadSum = 0;
let leadN = 0;
const runs: Array<{ id: string; title: string; fields: Record<string, unknown> }> = [];
for (const r of reels) {
  runs.push({ id: r.id, title: r.title ?? '', fields: r.fields });
  if (args.includes('--flat') && r.preset === 'town') runs.push({ id: `${r.id}~flat`, title: r.title ?? '', fields: { ...r.fields, people: 'flat' } });
}
for (const r of runs) {
  const res = townCameraCheck(r.fields as never);
  const per = new Map<string, number>();
  for (const s of res) {
    shots++;
    if (s.lead > 0) {
      leadSum += s.lead;
      leadN++;
    }
    for (const f of s.flags) {
      per.set(f, (per.get(f) ?? 0) + 1);
      total.set(f, (total.get(f) ?? 0) + 1);
    }
    if (args.includes('--rows') && s.flags.length) console.log(`   row ${s.row}${s.half ? 'b' : ''} ${s.shot} @${s.place} lead ${s.lead}: ${s.flags.join(', ')}`);
  }
  const bad = res.filter((s) => s.flags.length).length;
  console.log(`${r.id} ${r.title.slice(0, 40)}: ${res.length} shots, ${bad} flagged (${Math.round((100 * bad) / Math.max(1, res.length))}%) ${[...per].map(([k, v]) => `${k} ${v}`).join(', ')}`);
}
console.log(`\nALL: ${runs.length} stories, ${shots} shots, average lead height ${(leadSum / Math.max(1, leadN)).toFixed(2)} of the frame`);
for (const [k, v] of [...total].sort((p, q) => q[1] - p[1])) console.log(`  ${k}: ${v} (${((100 * v) / shots).toFixed(1)}% of shots)`);
