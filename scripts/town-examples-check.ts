// Checks the town formats' example stories against the hub's own rules (render_reel's townProblems and the
// writers'-room flow notes), with and without the fast narrator. Run: npx tsx scripts/town-examples-check.ts
import { FORMATS } from '../shared/formats';
import { townFlowNotes, townProblems, dealTownSeed, townSeedText, SEED_CARDS } from '../shared/townSeed';

let bad = 0;
for (const f of FORMATS.filter((x) => x.id.startsWith('town-'))) {
  const fields = f.fields as Record<string, unknown>;
  const rows = String(fields.beats).split('\n');
  const words = rows.map((l) => (l.split('|')[1] ?? '').trim()).filter((s) => s && s !== '-').join(' ').split(/\s+/).length;
  for (const fast of [false, true]) {
    const p = townProblems(fast ? { ...fields, voice_rise: 4.5, voice_speed: 1.4 } : fields, []);
    if (p.length) bad++;
    console.log(`${f.id} (${rows.length} rows, ${words} words, ${fast ? 'fast' : 'slow'} voice): ${p.length ? p.join(' | ') : 'OK'}`);
  }
  const notes = townFlowNotes(fields);
  console.log(`  flow notes: ${notes.length ? notes.join(' | ') : 'none'}`);
}
// Every card's places must be real and every made world must parse: deal the first 60 seeds.
const seen = new Set<string>();
for (let n = 0; n < 60; n++) seen.add(dealTownSeed(n, 'test-salt').card.name);
console.log(`cards: ${SEED_CARDS.length}, dealt in 60 seeds: ${seen.size}; seed text length ${townSeedText(dealTownSeed(0, 'x'), []).length}`);
process.exit(bad ? 1 : 0);
