// Dev-only lab: draws frames of the Studio's 3D engine in a plain browser page (vite --config scripts/models/lab/vite.config.ts).
// ?mode=person&move=walk&t=1.2  -> one person on the void set
// ?mode=reel&file=/scripts/models/lab/reel.json&t=3  -> a frame of a whole scene reel through drawReel
import * as THREE from 'three';
import { gltfReady } from '../../../src/render/scene3d/assets';
import { lookFiles, makePerson, posePerson } from '../../../src/render/scene3d/people';
import { getStage, renderFrame, setLight, SKY_FILES } from '../../../src/render/scene3d/stage';
import { hdrReady, pictureReady } from '../../../src/render/scene3d/assets';
import { autoLook, personLook, type SceneLight, type SceneMove } from '../../../shared/scene';

declare global {
  interface Window {
    lab: { frame: (q: Record<string, string>) => Promise<string> };
    labReady: boolean;
  }
}

const out = document.getElementById('out') as HTMLCanvasElement;
const ctx = out.getContext('2d')!;

async function person(q: Record<string, string>): Promise<void> {
  const light = (q.light ?? 'day') as SceneLight;
  const look = personLook(q.look ?? '', autoLook(q.name ?? 'me', 'lab'));
  await Promise.all([...lookFiles(look).map(gltfReady), hdrReady(SKY_FILES(light)[0]), pictureReady(SKY_FILES(light)[1])]);
  const st = getStage(q.fast === '1');
  setLight(st, light, { yaw: Number(q.yaw ?? 0) });
  st.world.clear();
  st.cast.clear();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#7C8A6A', roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  st.world.add(ground);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#B85C38' }));
  box.position.set(1.6, 0.5, -1.2);
  box.castShadow = box.receiveShadow = true;
  st.world.add(box);
  const p = makePerson(look);
  if (!p) throw new Error('person not ready');
  st.cast.add(p.root);
  p.root.rotation.y = Number(q.ry ?? 0.3);
  posePerson(p, [{ move: (q.move ?? 'idle') as SceneMove, time: Number(q.t ?? 0), weight: 1 }]);
  // Probe: turn bones from their rest pose, "bones=upperarm_r:0:0:-1,lowerarm_r:0:-1:0".
  for (const spec of (q.bones ?? '').split(',').filter(Boolean)) {
    const [name, x, y, z] = spec.split(':');
    const b = p.bones.get(name);
    const r = p.rest.get(name);
    if (b && r) b.quaternion.copy(r).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Number(x), Number(y), Number(z))));
  }
  const d = Number(q.dist ?? 4.2);
  const cy = Number(q.cy ?? 1.2);
  const canvas = renderFrame(st, { pos: new THREE.Vector3(0, cy + 0.3, d), at: new THREE.Vector3(0, cy, 0), fov: Number(q.fov ?? 35), roll: 0, dof: q.dof === '1' }, { grade: 'film', t: Number(q.t ?? 0) });
  ctx.drawImage(canvas, 0, 0, 1080, 1920);
}

/** ?mode=set&set=village&light=day&cam=wide|mid|high|x,y,z>x,y,z */
async function set(q: Record<string, string>): Promise<void> {
  const { BUILTIN_SETS, buildSet, setKits, KIT_FILE } = await import('../../../src/render/scene3d/sets');
  const def = BUILTIN_SETS[q.set ?? 'village'];
  const light = (q.light ?? def.light) as SceneLight;
  const looks = ['m;outfit=peasant;beard', 'f;outfit=peasant;hair=long:%23A0522D', 'm;skin=brown;hair=buzzed;shirt=%233B82F6'].map((s, i) => personLook(decodeURIComponent(s), autoLook(`p${i}`, 'lab')));
  await Promise.all([...setKits(def).map((k) => gltfReady(KIT_FILE(k))), ...looks.flatMap(lookFiles).map(gltfReady), hdrReady(SKY_FILES(light)[0]), pictureReady(SKY_FILES(light)[1])]);
  const st = getStage(q.fast === '1');
  setLight(st, light, { studio: def.studio, yaw: def.skyYaw });
  st.world.clear();
  st.cast.clear();
  const built = buildSet(def);
  if (!built) throw new Error('set not ready');
  st.world.add(built);
  const marks = Object.values(def.marks);
  looks.forEach((l, i) => {
    const p = makePerson(l)!;
    const [x, z, yaw] = marks[i];
    p.root.position.set(x, 0, z);
    p.root.rotation.y = (yaw * Math.PI) / 180;
    st.cast.add(p.root);
    posePerson(p, [{ move: (['talk', 'idle', 'arms'] as SceneMove[])[i], time: Number(q.t ?? 0.5) + i, weight: 1 }]);
  });
  const [cx, cz] = def.center;
  const cams: Record<string, [THREE.Vector3, THREE.Vector3, number]> = {
    wide: [new THREE.Vector3(cx + 2, 3.2, cz + def.wide), new THREE.Vector3(cx, 2.4, cz - 4), 50],
    full: [new THREE.Vector3(cx + 1.5, 1.9, cz + 6.5), new THREE.Vector3(cx, 1.1, cz), 45],
    mid: [new THREE.Vector3(cx + 0.9, 1.75, cz + 3.4), new THREE.Vector3(cx, 1.5, cz), 40],
    high: [new THREE.Vector3(cx + 4, 12, cz + 12), new THREE.Vector3(cx, 0.5, cz - 2), 45],
    low: [new THREE.Vector3(cx + 0.8, 0.35, cz + 3.2), new THREE.Vector3(cx, 1.8, cz), 55],
  };
  const [pos, at, fov] = cams[q.cam ?? 'wide'];
  const canvas = renderFrame(st, { pos, at, fov, roll: 0, dof: q.dof === '1' }, { grade: (q.grade ?? 'film') as never, t: Number(q.t ?? 0) });
  ctx.drawImage(canvas, 0, 0, 1080, 1920);
}

/** ?mode=voice&backend=webgpu|wasm|  : runs the Kokoro worker once and writes what it found on the canvas. */
async function voice(q: Record<string, string>): Promise<void> {
  const dir = '/kokoro';
  const w = new Worker(new URL('../../../src/render/voice/kokoro/kokoroWorker.ts', import.meta.url), { type: 'module' });
  const t0 = performance.now();
  const lines: string[] = [];
  const audio = await new Promise<Float32Array>((resolve, reject) => {
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'backend') lines.push('backend: ' + m.backend);
      if (m.type === 'status') lines.push('status: ' + m.status);
      if (m.type === 'done') resolve(m.audio);
      if (m.type === 'error') reject(new Error(m.message));
    };
    w.postMessage({ type: 'run', text: 'This is a test of the local voice. It should sound like a person.', speed: 1, modelUrl: dir + '/model.onnx', voiceUrl: dir + '/am_michael.bin', backend: q.backend || undefined });
  });
  w.terminate();
  let z = 0;
  for (let i = 1; i < audio.length; i++) if (audio[i - 1] < 0 !== audio[i] < 0) z++;
  lines.push('seconds: ' + (audio.length / 24000).toFixed(2), 'zcr: ' + (z / audio.length).toFixed(3), 'took ms: ' + Math.round(performance.now() - t0));
  console.log('[voice-test] ' + lines.join(' | '));
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = '#fff';
  ctx.font = '48px sans-serif';
  lines.forEach((l, i) => ctx.fillText(l, 40, 100 + i * 70));
}

async function reel(q: Record<string, string>): Promise<void> {
  const { drawReel, preloadImages, loadFonts } = await import('../../../src/render/engine');
  await import('../../../src/render/presets');
  const { PRESETS, defaultsFor } = await import('@shared/presets');
  const r = q.file ? await (await fetch(q.file)).json() : { preset: q.preset, fields: { ...defaultsFor(PRESETS.find((p) => p.id === q.preset)!), voice_on: false } };
  await loadFonts();
  await preloadImages(r.fields);
  drawReel(ctx, { preset: r.preset, fields: r.fields, t: Number(q.t ?? 0), frame: 0, logo: null });
}

window.lab = {
  async frame(q) {
    const t0 = performance.now();
    if (q.mode === 'reel') await reel(q);
    else if (q.mode === 'set') await set(q);
    else if (q.mode === 'voice') await voice(q);
    else await person(q);
    return `${Math.round(performance.now() - t0)}ms`;
  },
};
window.labReady = true;
