import * as THREE from 'three';
import { makeFire, makeSmoke } from './kit/fx';
import type { TownDo } from '@shared/town';
import { hash } from './blox3d';
import type { World } from './townWorlds';

// Things that happen in the picture during one row (do= in the row's flags, shared/town.ts), so what the narrator
// says is seen (2026-12-11, the user on "The raft town": "the raft splitting there was no raft split ... its not
// really animated"). Each one has its own meshes, built once and reused, hidden on every other row.

export interface TownEvent {
  kind: TownDo;
  /** arrive: what comes in (rafts or boats). */
  what: string;
  /** Seconds into the row, and the row's length. */
  local: number;
  dur: number;
  /** The place's spot (the people stand around it). */
  x: number;
  z: number;
  /** Where the thing that burns stands, when the row has one. */
  at?: { x: number; z: number } | null;
  /** The ground of a made place (raft, ice ...), or ''. */
  ground: string;
}

const ease = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How far each half of a split ground has moved apart, at this point of the row (the people ride their half). */
export function splitShift(local: number, dur: number): number {
  const crack = 0.35;
  if (local < crack) return Math.sin(local * 60) * 0.03;
  return ease(clamp01((local - crack) / Math.max(1.2, dur - crack))) * 1.9 + Math.min(0.5, (local - crack) * 0.12);
}

/** How far the sea has dropped (drain). */
const drainDrop = (local: number, dur: number): number => ease(clamp01(local / Math.max(1, dur))) * 5;

const basic = (color: string, opacity = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
const std = (color: string, rough = 0.85): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough });

function halfRaft(wood: THREE.Material, deck: THREE.Material, ice: boolean): THREE.Group {
  // One half of the made raft (townMade.ts, ground raft: 15.4 x 12.4, centred on the spot, z -2), its cut edge at x 0.
  const g = new THREE.Group();
  if (ice) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.9, 12.4), deck);
    slab.position.set(3.8, -0.4, -2);
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab);
    return g;
  }
  for (let i = 0; i < 8; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 13, 10), wood);
    log.rotation.x = Math.PI / 2;
    log.position.set(0.45 + i * 0.9, -0.38, -2);
    log.castShadow = log.receiveShadow = true;
    g.add(log);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 12.4), deck);
  top.position.set(3.75, 0.06, -2);
  top.receiveShadow = true;
  // Torn plank ends along the cut.
  for (let i = 0; i < 9; i++) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.5 + hash(i * 3) * 0.6, 0.12, 1.2), deck);
    end.position.set(-0.1, 0.06, -7.4 + i * 1.35);
    end.rotation.y = (hash(i) - 0.5) * 0.5;
    g.add(end);
  }
  g.add(top);
  return g;
}

function smallRaft(wood: THREE.Material, seed: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 5.2, 8), wood);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, -0.15, -1.8 + i * 0.6);
    log.castShadow = true;
    g.add(log);
  }
  const hut = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 1.9), std(['#B58A5A', '#9A7B5A', '#C49A6C'][seed % 3]));
  hut.position.set(-0.8, 0.85, -0.5);
  hut.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.1, 4), std(['#6B4A2E', '#8A3B2E', '#3A4A6A'][(seed + 1) % 3]));
  roof.position.set(-0.8, 2.25, -0.5);
  roof.rotation.y = Math.PI / 4;
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.2, 1.6), std('#EDE6D4', 0.9));
  sail.position.set(1.4, 1.9, 0.4);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 6), wood);
  pole.position.set(1.4, 1.6, 0.4);
  g.add(hut, roof, pole, sail);
  return g;
}

function smallBoat(seed: number): THREE.Group {
  const g = new THREE.Group();
  const hull = std(['#3F6F9F', '#9F3F3F', '#3F8F5F', '#8A5A3A'][seed % 4], 0.6);
  const add = (w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hull);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  add(1.6, 0.14, 3.8, 0, 0.1, 0);
  add(0.14, 0.7, 3.8, -0.75, 0.42, 0);
  add(0.14, 0.7, 3.8, 0.75, 0.42, 0);
  add(1.6, 0.7, 0.14, 0, 0.42, -1.85);
  add(1.6, 0.7, 0.14, 0, 0.42, 1.85);
  return g;
}

export interface TownEvents {
  update(events: TownEvent[], world: World | null, t: number): void;
}

export function townEvents(scene: THREE.Scene): TownEvents {
  const wood = std('#8A5A3A');
  const deck = std('#9A7048');
  const iceMat = std('#EEF6FA', 0.5);

  // split: two halves of the raft (or the floe), the place's own ground hidden while they drift apart.
  const halves = { left: halfRaft(wood, deck, false), right: halfRaft(wood, deck, false), iceL: halfRaft(wood, iceMat, true), iceR: halfRaft(wood, iceMat, true) };
  halves.left.scale.x = -1;
  halves.iceL.scale.x = -1;
  const splash = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 5), basic('#F4FBFF', 0.85), 80);
  splash.frustumCulled = false;
  for (const o of [halves.left, halves.right, halves.iceL, halves.iceR, splash]) {
    o.visible = false;
    scene.add(o);
  }

  // burn: flames that grow, a warm light, embers, and a smoke column that climbs out of the picture.
  const fire = new THREE.Group();
  const flames: THREE.Mesh[] = [];
  const flameCols = ['#FF5A1F', '#FF8A1F', '#FFC53D', '#FFE08A'];
  for (let i = 0; i < 16; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 7), basic(flameCols[i % 4]));
    flames.push(fl);
    fire.add(fl);
  }
  const glow = new THREE.PointLight('#FF8A3A', 0, 26, 1.6);
  glow.position.y = 1.6;
  fire.add(glow);
  fire.visible = false;
  scene.add(fire);
  const SMOKE = 90;
  const smokeMat = new THREE.MeshStandardMaterial({ color: '#4A4644', roughness: 1, transparent: true, opacity: 0.82, depthWrite: false });
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), smokeMat, SMOKE);
  smoke.frustumCulled = false;
  smoke.visible = false;
  scene.add(smoke);
  const embers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), basic('#FFB347'), 60);
  embers.frustumCulled = false;
  embers.visible = false;
  scene.add(embers);
  // The shared fire and smoke (kit/fx.ts, 2026-12-12): noise flames with a hot core, embers and a flickering light,
  // and a column of soft lit puffs. The old cones and balls above stay built but hidden.
  const kFire = makeFire({ scale: 3.2 });
  const kSmoke = makeSmoke({ scale: 3.2, count: 64 });
  kFire.group.visible = false;
  kSmoke.mesh.visible = false;
  scene.add(kFire.group, kSmoke.mesh);
  const kAt = new THREE.Vector3();

  // arrive: a fleet coming in from far out, one after another, bumping to a stop.
  const FLEET = 12;
  const rafts = Array.from({ length: FLEET }, (_, i) => smallRaft(wood, i));
  const boats = Array.from({ length: FLEET }, (_, i) => smallBoat(i));
  for (const o of [...rafts, ...boats]) {
    o.visible = false;
    scene.add(o);
  }

  // wave: a wall of water rising behind the people and breaking over them.
  const wave = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 90, 28, 1, true, 0, Math.PI * 1.25), new THREE.MeshStandardMaterial({ color: '#2E86B5', roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  body.rotation.z = Math.PI / 2;
  const foamLine = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 90, 8), basic('#F4FBFF'));
  foamLine.rotation.z = Math.PI / 2;
  wave.add(body, foamLine);
  wave.visible = false;
  scene.add(wave);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let hidden: THREE.Object3D | null = null;
  let dropped: THREE.Object3D | null = null;

  return {
    update(events, world, t) {
      // Whatever the last row changed on the world goes back.
      if (hidden) hidden.visible = true;
      if (dropped) dropped.position.y = 0;
      hidden = dropped = null;
      for (const o of [halves.left, halves.right, halves.iceL, halves.iceR, splash, fire, smoke, embers, wave, ...rafts, ...boats]) o.visible = false;
      kFire.group.visible = false;
      kFire.light.intensity = 0;
      kSmoke.mesh.visible = false;
      glow.intensity = 0;

      for (const e of events) {
        const p = clamp01(e.local / Math.max(0.5, e.dur));
        if (e.kind === 'split') {
          const ice = e.ground === 'ice';
          const [l, r] = ice ? [halves.iceL, halves.iceR] : [halves.left, halves.right];
          const d = splitShift(e.local, e.dur);
          // The place's own ground (the solid batch: the raft and what stands on it) makes way for the two halves.
          if (world && e.ground) {
            hidden = world.g.children[0] ?? null;
            if (hidden) hidden.visible = false;
          }
          for (const [h, side] of [[l, -1], [r, 1]] as Array<[THREE.Group, number]>) {
            h.visible = true;
            h.position.set(e.x + side * (0.08 + d), Math.sin(t * 1.7 + side) * 0.08, 0);
            h.rotation.set(Math.sin(t * 1.3 + side * 2) * 0.03, side * d * 0.05, side * (0.02 + Math.sin(t * 2.1) * 0.025));
          }
          // White water in the gap.
          splash.visible = true;
          for (let i = 0; i < 80; i++) {
            const k = (t * 1.4 + hash(i)) % 1;
            v.set(e.x + (hash(i + 5) - 0.5) * (0.2 + d * 1.6), -0.35 + Math.sin(k * Math.PI) * (0.25 + hash(i + 9) * 0.5) * (e.local < 1.2 ? 2 : 0.8), -8.4 + hash(i + 2) * 12.8);
            s.setScalar((0.5 + hash(i + 3) * 0.8) * (1 - k * 0.6));
            m4.compose(v, q.identity(), s);
            splash.setMatrixAt(i, m4);
          }
          splash.instanceMatrix.needsUpdate = true;
        } else if (e.kind === 'burn' || e.kind === 'smoke') {
          const at = e.at ?? (e.kind === 'smoke' ? { x: e.x + 5, z: e.z - 34 } : { x: e.x + 2.6, z: e.z - 2.4 });
          const big = e.kind === 'smoke' ? 0 : 0.35 + ease(clamp01(e.local / Math.max(0.8, e.dur * 0.45))) * 1.25;
          if (e.kind === 'burn') {
            kFire.update(t, kAt.set(at.x, 0, at.z), big * 1.7, Math.min(1, 0.4 + big));
          }
          if (e.kind === 'burn' && false) {
            fire.visible = true;
            fire.position.set(at.x, 0, at.z);
            flames.forEach((fl, i) => {
              const a = hash(i * 7) * Math.PI * 2;
              const r = hash(i * 3) * 0.8 * big;
              const h = (0.7 + hash(i + 11) * 1.2) * big * (0.85 + Math.sin(t * 13 + i * 1.7) * 0.18);
              fl.position.set(Math.cos(a) * r, 0.2 + h * 0.5, Math.sin(a) * r);
              fl.scale.set(big * (0.7 + hash(i) * 0.6), h / 1.5, big * (0.7 + hash(i) * 0.6));
              fl.rotation.y = t * 2 + i;
            });
            glow.intensity = 18 * big * (0.85 + Math.sin(t * 17) * 0.15);
            embers.visible = true;
            for (let i = 0; i < 60; i++) {
              const k = (t * (0.5 + hash(i + 4) * 0.6) + hash(i)) % 1;
              v.set(at.x + (hash(i + 8) - 0.5) * 1.6 * big + Math.sin(t * 3 + i) * 0.3 * k, 0.6 + k * 7 * big, at.z + (hash(i + 13) - 0.5) * 1.6 * big);
              s.setScalar(k < 0.9 ? 1 : 0.001);
              m4.compose(v, q.identity(), s);
              embers.setMatrixAt(i, m4);
            }
            embers.instanceMatrix.needsUpdate = true;
          }
          // The column: puffs leave the fire, swell and lean with the wind as they climb.
          const grow = e.kind === 'smoke' ? 1 : ease(clamp01(e.local / Math.max(0.6, e.dur * 0.3)));
          const height = (e.kind === 'smoke' ? 70 : 55) * Math.max(0.15, grow);
          const width = e.kind === 'smoke' ? 3.4 : 1.4 * Math.max(0.5, big);
          kSmoke.update(t, kAt.set(at.x, 1.2, at.z), { height: height / 3.2, width: (width / 3.2) * 1.6, dark: e.kind === 'smoke' ? 0.55 : 0.8, wind: [0.14, -0.02] });
          for (let i = 0; i < SMOKE && false; i++) {
            const k = (t * 0.07 + hash(i)) % 1;
            const y = 1.2 + k * height;
            v.set(at.x + Math.sin(i * 1.3 + t * 0.4) * width * 0.4 + k * k * 9, y, at.z + Math.cos(i * 2.1 + t * 0.3) * width * 0.4);
            s.setScalar(width * (0.35 + k * 2.6) * (0.8 + hash(i + 2) * 0.4));
            m4.compose(v, q.setFromEuler(new THREE.Euler(i, i * 0.7, 0)), s);
            smoke.setMatrixAt(i, m4);
          }
          smoke.instanceMatrix.needsUpdate = true;
        } else if (e.kind === 'arrive') {
          const fleet = e.what === 'boats' ? boats : rafts;
          fleet.forEach((o, i) => {
            const start = (i / FLEET) * 0.55;
            const k = ease(clamp01((p - start) / 0.45));
            if (k <= 0) return;
            o.visible = true;
            const fx = e.x + (i % 2 ? 1 : -1) * (2.5 + hash(i * 5 + 1) * 13);
            const fz = e.z - 6 - hash(i * 3 + 2) * 16 - (i % 3) * 3;
            const bump = k >= 1 ? Math.max(0, 1 - (p - start - 0.45) * 6) : 0;
            o.position.set(fx + (1 - k) * (fx - e.x) * 0.6, (k < 1 ? Math.sin(t * 2 + i) * 0.12 : 0) + bump * 0.15, fz - (1 - k) * 90);
            o.scale.setScalar(1.25);
            o.rotation.set(0, Math.PI + (hash(i) - 0.5) * 0.7, k < 1 ? Math.sin(t * 1.6 + i) * 0.05 : bump * 0.06);
          });
        } else if (e.kind === 'wave') {
          wave.visible = true;
          const k = ease(p);
          const rise = ease(clamp01(p / 0.3));
          wave.position.set(e.x, -7 + rise * 7.5, e.z - 24 + k * 34);
          wave.rotation.x = -0.3 - k * 0.9;
          foamLine.position.set(0, 7 * Math.cos(-0.2), 7 * Math.sin(0.2));
        } else if (e.kind === 'drain') {
          // The sea (the flat batch of a made world) goes down while we watch.
          if (world) {
            dropped = world.g.children[1] ?? null;
            if (dropped) dropped.position.y = -drainDrop(e.local, e.dur);
          }
        }
      }
    },
  };
}
