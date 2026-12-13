// The shared quality kit for every 3D style (2026-12-12): sky (clouds, sun, stars, Milky Way, moon), cumulus, water
// (seas, lakes, rivers, pools), real surfaces for any prop, light presets + rig + film finish, air (dust, leaves,
// snow, rain, mist, embers...), fire / smoke / explosions, plants (grass, trees, bushes, flowers) and props.
// Built in code or from CC0 files: no AI, no tokens.
export { SKY_LOOKS, makeSky, type Sky, type SkyLook } from './sky';
export { makeCumulus, type Cumulus } from './cumulus';
export { WATER, makeWater, setWaterFrame, type Water, type WaterKind, type WaterLight, type WaterOpts } from './water';
export { SURFACES, SURFACE_LOOK, isSurface, loadSurfaces, surface, uvWorld, type Surface } from './surfaces';
export { LIGHTS, applyFog, makeFinish, makeLightRig, type Finish, type LightName, type LightPreset, type LightRig } from './light';
export { AIR, airFor, makeAir, type Air, type AirKind } from './air';
export { makeExplosion, makeFire, makeSmoke, type Explosion, type Fire, type Smoke } from './fx';
export { makeFlowers, makeGrass, makeTree, setWind, type TreeKind } from './foliage';
export { PROPS, prop, type PropKind } from './props';
export { skipCutoutsInAO } from './ao';
export { makeHills, type Hills, type HillsOpts, type LandLook } from './land';
