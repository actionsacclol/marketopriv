import * as THREE from 'three';
import type { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

/** Layer for cut-out meshes the contact shadow must see with their real outline (aoSolid). */
const SOLID_LAYER = 29;

/**
 * Mark a cut-out mesh (a flat person's card) as solid for the contact shadow: it is drawn into the shadow's depth pass
 * with its own alpha test, so what stands behind it does not shade it. Without this the card was left out of that pass
 * and the grass behind a person was shaded onto their face and clothes, which looked see-through (user, 2026-12-12).
 */
export function aoSolid(mesh: THREE.Mesh): void {
  mesh.userData.aoSolid = true;
  mesh.layers.enable(SOLID_LAYER);
}

const normalFor = new WeakMap<THREE.Material, THREE.ShaderMaterial>();
/** What MeshNormalMaterial writes (the view-space normal packed into RGB), cut out by the card's own alpha. */
function cutoutNormal(m: THREE.Material): THREE.ShaderMaterial {
  const src = m as THREE.MeshBasicMaterial;
  let n = normalFor.get(m);
  if (!n) {
    n = new THREE.ShaderMaterial({
      uniforms: { map: { value: src.map }, cut: { value: src.alphaTest } },
      vertexShader: 'varying vec3 vN; varying vec2 vUv; void main() { vN = normalize(normalMatrix * normal); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float cut; varying vec3 vN; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < cut) discard; vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }',
      side: src.side,
      blending: THREE.NoBlending,
    });
    normalFor.set(m, n);
  }
  n.uniforms.map.value = src.map;
  return n;
}

/**
 * Leave cut-out cards (leaf sprays, anything with an alpha test) out of the soft contact shadow (GTAO).
 * Its depth pass draws them as whole squares, which put dark boxes round every leaf card (2026-12-12).
 * Cards marked aoSolid are drawn into that pass afterwards with their own alpha test instead.
 */
export function skipCutoutsInAO(ao: GTAOPass): void {
  const p = ao as unknown as {
    overrideVisibility(): void;
    renderOverride(r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget | null, c?: unknown, a?: number): void;
    scene: THREE.Scene;
    camera: THREE.Camera;
    normalMaterial: THREE.Material;
    _visibilityCache: Map<THREE.Object3D, boolean>;
  };
  const base = p.overrideVisibility.bind(ao);
  p.overrideVisibility = () => {
    base();
    p.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!(o as THREE.Mesh).isMesh || !m || Array.isArray(m)) return;
      if (m.alphaTest > 0) o.visible = false;
      // Nor what never writes depth in the real picture (particles, glows, mist), and never instanced particles: the pass's
      // own material drops their shader, so every particle came out as one 1x1 square at the middle of the world, shaded
      // black: the "black slab" on the pavement (2026-12-14).
      else if (!m.depthWrite || (o as THREE.Mesh).geometry?.type === 'InstancedBufferGeometry') o.visible = false;
    });
  };
  const render = p.renderOverride.bind(ao);
  p.renderOverride = (r, m, t, c, a) => {
    render(r, m, t, c, a);
    if (m !== p.normalMaterial) return;
    // The solid cut-outs, on top of the depth pass, each with its own outline.
    const solid: Array<{ mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }> = [];
    p.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.userData.aoSolid || !p._visibilityCache.get(o) || Array.isArray(mesh.material)) return;
      solid.push({ mesh, mat: mesh.material });
    });
    if (!solid.length) return;
    // Every parent up the chain has to be visible for the card to draw.
    let hiddenUp = false;
    for (const s of solid) {
      for (let o: THREE.Object3D | null = s.mesh.parent; o; o = o.parent) if (!o.visible) hiddenUp = true;
    }
    if (hiddenUp) return;
    const mask = p.camera.layers.mask;
    const bg = p.scene.background;
    const auto = r.autoClear;
    r.setRenderTarget(t);
    r.autoClear = false;
    p.scene.background = null;
    p.camera.layers.set(SOLID_LAYER);
    for (const s of solid) {
      s.mesh.visible = true;
      s.mesh.material = cutoutNormal(s.mat as THREE.Material);
    }
    r.render(p.scene, p.camera);
    for (const s of solid) {
      s.mesh.material = s.mat;
      s.mesh.visible = false;
    }
    p.camera.layers.mask = mask;
    p.scene.background = bg;
    r.autoClear = auto;
  };
}
