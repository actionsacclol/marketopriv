import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

// The Studio's 3D library: models (glTF), animation libraries and skies. Frames are drawn synchronously, so every
// file a reel needs is loaded first (preloadScene) and read from here; something still loading draws without it
// and the frame is drawn again when it lands.
//
// Bundled files live in dist/models (public/models in the repo): the hub loads its page from a file, where fetch
// cannot read files, so they come through marketo://models/. The user's own models come through marketo://media/.

/** Where a bundled library file is served from ("people/body_m.glb"). */
export function modelUrl(rel: string): string {
  if (/^(?:[a-z]:[\\/]|[\\/]{2}|\/)/i.test(rel)) return mediaUrl(rel);
  return typeof location !== 'undefined' && location.protocol === 'file:' ? `marketo://models/${rel.split('/').map(encodeURIComponent).join('/')}` : `/models/${rel}`;
}

const mediaUrl = (p: string): string => (typeof window !== 'undefined' && window.marketo?.app?.mediaUrl ? window.marketo.app.mediaUrl(p) : `marketo://media/${encodeURIComponent(p)}`);

interface Entry<T> {
  value: T | null;
  failed: boolean;
  ready: Promise<void>;
}

const gltfs = new Map<string, Entry<GLTF>>();
const skies = new Map<string, Entry<THREE.DataTexture>>();
const pictures = new Map<string, Entry<THREE.Texture>>();
let loader: GLTFLoader | null = null;
/** Bumped whenever something lands, so a preview knows to draw again. */
let version = 0;
export const assetVersion = (): number => version;
const listeners = new Set<() => void>();
export function onAssetLoad(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const landed = (): void => {
  version++;
  for (const fn of listeners) fn();
};

function entry<T>(map: Map<string, Entry<T>>, key: string, load: () => Promise<T>): Entry<T> {
  let e = map.get(key);
  if (!e) {
    const made: Entry<T> = { value: null, failed: false, ready: Promise.resolve() };
    made.ready = load().then(
      (v) => {
        made.value = v;
        landed();
      },
      (err) => {
        made.failed = true;
        console.warn(`[studio] could not load ${key}: ${(err as Error)?.message ?? err}`);
      },
    );
    map.set(key, made);
    e = made;
  }
  return e;
}

/** A glTF file, once loaded (null while it loads or if it failed). */
export function gltf(rel: string): GLTF | null {
  return entry(gltfs, rel, () => (loader ??= new GLTFLoader()).loadAsync(modelUrl(rel))).value;
}
export const gltfReady = (rel: string): Promise<void> => entry(gltfs, rel, () => (loader ??= new GLTFLoader()).loadAsync(modelUrl(rel))).ready;
export const gltfFailed = (rel: string): boolean => !!gltfs.get(rel)?.failed;

/** An HDR sky for light and reflections (equirectangular). */
export function hdr(rel: string): THREE.DataTexture | null {
  return entry(skies, rel, async () => {
    const t = await new RGBELoader().loadAsync(modelUrl(rel));
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  }).value;
}
export const hdrReady = (rel: string): Promise<void> => (hdr(rel), skies.get(rel)!.ready);

/** A picture (the sky you see, a texture). */
export function picture(rel: string): THREE.Texture | null {
  return entry(pictures, rel, async () => {
    const t = await new THREE.TextureLoader().loadAsync(modelUrl(rel));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }).value;
}
export const pictureReady = (rel: string): Promise<void> => (picture(rel), pictures.get(rel)!.ready);
