// The crowd check (2026-12-14): every crowd form, move and size over a few seconds: does anybody stand inside anybody?
// Each person is a box turned the way they face: a blocky body is about 1.6 wide arms and all and 0.5 deep (more
// while walking, the legs swing), a kid 0.72 of that. Run: npx tsx scripts/crowd-check.ts
import { townCrowdPlan } from '../src/render/town3d';
import { hash } from '../src/render/blox3d';

type Box = { x: number; z: number; yaw: number; hw: number; hd: number };
const corners = (b: Box): Array<[number, number]> => {
  const s = Math.sin((b.yaw * Math.PI) / 180);
  const c = Math.cos((b.yaw * Math.PI) / 180);
  // Facing (s, c): across is (c, -s).
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [b.x + c * u * b.hw + s * v * b.hd, b.z - s * u * b.hw + c * v * b.hd]);
};
const overlap = (a: Box, b: Box): number => {
  const pa = corners(a);
  const pb = corners(b);
  let least = 99;
  for (const poly of [pa, pb])
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % 4];
      const nx = -(z2 - z1);
      const nz = x2 - x1;
      const l = Math.hypot(nx, nz);
      const A = pa.map(([x, z]) => (x * nx + z * nz) / l);
      const B = pb.map(([x, z]) => (x * nx + z * nz) / l);
      const o = Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B));
      if (o <= 0) return 0;
      least = Math.min(least, o);
    }
  return least;
};

const forms = ['fan', 'line', 'pairs', 'ring', 'rows'] as const;
// Out in the open, by a house (tight: no room behind), and in a room (tight and indoor).
const places = [
  { name: 'open', tight: false, indoor: false },
  { name: 'home', tight: true, indoor: false },
  { name: 'room', tight: true, indoor: true },
] as const;
const moves = ['idle', 'cheer', 'walk', 'run', 'pull'] as const;
let bad = 0;
for (const place of places)
for (const form of place.tight ? (['fan'] as const) : forms)
  for (const move of moves)
    for (const n of place.indoor ? [6, 12, 24] : [6, 12, 24, 40, 60]) {
      if (move === 'pull' && form !== 'fan') continue;
      let worst = 0;
      let at = '';
      let hits = 0;
      let samples = 0;
      for (let local = 0; local <= 6; local += 0.25) {
        const c = { n, form, move, face: '', held: '', x: 0, z: 0, seed: 15, local } as never;
        const plan = townCrowdPlan(c, n, place.tight, place.indoor);
        const boxes: Box[] = Array.from({ length: n }, (_, k) => {
          const p = plan(k, local);
          const s = hash(k * 5 + 2) < 0.22 ? 0.72 : 1;
          const yaw = p.packed || move === 'pull' ? p.yaw : Number.isNaN(p.yaw) ? (Math.atan2(0 - p.x, 0.6 - p.z) * 180) / Math.PI : p.yaw;
          return { x: p.x, z: p.z, yaw, hw: 0.8 * s, hd: (move === 'walk' || move === 'run' ? 0.38 : 0.25) * s };
        });
        samples++;
        let any = false;
        for (let a = 0; a < n; a++)
          for (let b = a + 1; b < n; b++) {
            const o = overlap(boxes[a], boxes[b]);
            if (o > 0.04) any = true;
            if (o > worst) {
              worst = o;
              at = `t=${local} #${a}-#${b}`;
            }
          }
        if (any) hits++;
      }
      const flag = worst > 0.04;
      if (flag) bad++;
      console.log(`${flag ? 'OVERLAP' : 'ok     '} ${place.name.padEnd(4)} ${form.padEnd(5)} ${move.padEnd(5)} n=${String(n).padEnd(2)} deepest ${worst.toFixed(2)} (${at})${flag ? `, in ${hits}/${samples} moments` : ''}`);
    }
console.log(bad ? `\n${bad} cases with people inside each other` : '\nno overlaps');
