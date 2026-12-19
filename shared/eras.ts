import type { HistHome, HistObject, PeriodItem } from './town';

/** Eras (2026-12-14, the user picked "one-word eras"): one world line, "era: medieval", dresses a story's own places
 *  in that time (its homes behind the people, its things lying about) and puts everyone the cast does not dress in
 *  its clothes: the made-up people, the crowd, the townsfolk. The cast's own looks always win. */
export const ERAS = ['stone', 'egypt', 'greece', 'rome', 'viking', 'medieval', 'japan', 'china', 'arabia', 'renaissance', 'pirate', 'colonial', 'wildwest', 'victorian', 'industrial'] as const;
export type Era = (typeof ERAS)[number];
export const isEra = (v: string): v is Era => (ERAS as readonly string[]).includes(v);

export interface EraSpec {
  /** What it is, for the AI. */
  says: string;
  /** The homes behind the people, in turn. */
  homes: HistHome[];
  /** Things standing about at the sides. */
  props: HistObject[];
  /** What the people the cast does not dress wear (picked by name, so each keeps theirs all video). */
  wear: PeriodItem[];
}

export const ERA_SPEC: Record<Era, EraSpec> = {
  stone: { says: 'the stone age: round huts, fur clothes', homes: ['roundhut'], props: ['cauldron'], wear: ['caveman'] },
  egypt: { says: 'ancient Egypt: mud-brick houses, white linen', homes: ['adobe'], props: ['stall', 'barrels'], wear: ['egyptian'] },
  greece: { says: 'ancient Greece: white villas, togas, hoplites', homes: ['villa'], props: ['stall', 'barrels'], wear: ['toga', 'toga', 'hoplite'] },
  rome: { says: 'ancient Rome: villas, togas, legionaries', homes: ['villa'], props: ['stall', 'barrels', 'cauldron'], wear: ['toga', 'toga', 'toga', 'legionary'] },
  viking: { says: 'the Viking age: longhouses, fur cloaks', homes: ['longhouse'], props: ['barrels', 'anvil', 'rack'], wear: ['viking'] },
  medieval: { says: 'the Middle Ages: thatched cottages and timber houses, peasants, monks, knights', homes: ['cottage', 'tudor'], props: ['haycart', 'barrels', 'stall', 'anvil', 'stocks'], wear: ['peasant', 'peasant', 'peasant', 'monk', 'knight'] },
  japan: { says: 'old Japan: farmhouses and wooden townhouses, kimonos, samurai', homes: ['minka', 'machiya'], props: ['barrels', 'stall'], wear: ['kimono', 'kimono', 'kimono', 'samurai'] },
  china: { says: 'old China: curved-roof halls, robes', homes: ['chinahouse'], props: ['stall', 'barrels'], wear: ['hanfu'] },
  arabia: { says: 'the old Middle East: mud-brick houses, robes and headscarves', homes: ['adobe'], props: ['stall', 'barrels'], wear: ['desert'] },
  renaissance: { says: 'the Renaissance: timber and villa houses, printing presses, nobles', homes: ['tudor', 'villa'], props: ['press', 'desk', 'globe', 'stall'], wear: ['noble', 'peasant', 'peasant'] },
  pirate: { says: 'the age of pirates: harbour houses, barrels and treasure', homes: ['colonial'], props: ['barrels', 'cannonballs', 'treasure'], wear: ['pirate'] },
  colonial: { says: 'the 1700s: brick houses and log cabins, tricorn hats', homes: ['colonial', 'logcabin'], props: ['barrels', 'haycart', 'plow'], wear: ['colonial', 'colonial', 'pioneer', 'dress', 'musketeer'] },
  wildwest: { says: 'the Wild West: saloons and log cabins, cowboys', homes: ['saloon', 'logcabin'], props: ['barrels', 'haycart'], wear: ['cowboy', 'cowboy', 'pioneer', 'dress'] },
  victorian: { says: 'the 1800s: painted houses, top hats and long dresses', homes: ['victorian', 'colonial'], props: ['barrels', 'stall'], wear: ['gentleman', 'lady', 'peasant'] },
  industrial: { says: 'the industrial age: brick houses, workers, top hats', homes: ['colonial', 'victorian'], props: ['barrels', 'anvil'], wear: ['pioneer', 'pioneer', 'gentleman', 'dress'] },
};

/** The era of a world field ('' when it has none). */
export function eraOf(world: unknown): Era | '' {
  const m = /(^|\n|\s\/\s)\s*era\s*:\s*([a-z ]+)/i.exec(String(world ?? ''));
  const v = (m?.[2] ?? '').trim().toLowerCase().replace(/\s+/g, '');
  return isEra(v) ? v : '';
}

export const ERA_HELP = `era: one of ${ERAS.map((e) => `${e} (${ERA_SPEC[e].says})`).join(', ')}. It dresses the story's own places (w1 ... w6) in that time, homes behind the people and things about, and dresses everyone the cast does not (the made-up people, the crowd, the townsfolk) in its clothes; the cast's own looks win, so give the main people their outfits in the cast.`;
