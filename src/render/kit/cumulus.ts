import * as THREE from 'three';

// Cumulus for the shared sky: soft puffy clouds round the horizon, where a level camera actually looks. Each is a
// picture painted once in code (many overlapping round puffs, lit from above, flat underneath) on a card that faces
// the middle of the dome; the shader colours it with the hour's lit and shaded cloud colours and gives it a silver
// edge towards the sun. They drift slowly round with the time. No files, no tokens.

const h = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** One cloud picture: R = how lit (top bright, underside dark), A = cover. */
function paintCloud(seed: number): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const base = H * 0.78;
  const puffs: Array<[number, number, number]> = [];
  // A row of big puffs along the base, smaller ones climbing the middle into a crown.
  const n = 9 + Math.floor(h(seed) * 6);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const mid = 1 - Math.abs(u - 0.5) * 2;
    const r = H * (0.14 + 0.16 * mid + 0.06 * h(seed + i));
    puffs.push([W * (0.1 + 0.8 * u) + (h(seed + i * 3) - 0.5) * 30, base - r * 0.55 - mid * H * (0.12 + 0.2 * h(seed + i * 5)), r]);
  }
  for (let i = 0; i < 6; i++) {
    const u = 0.3 + 0.4 * h(seed + i * 7);
    const r = H * (0.12 + 0.1 * h(seed + i * 11));
    puffs.push([W * u, base - H * (0.35 + 0.22 * h(seed + i * 13)), r]);
  }
  // Back to front: higher puffs first, so the lower ones overlap them like a real cloud's billows.
  puffs.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r] of puffs) {
    const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.45, r * 0.05, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(205,205,205,1)');
    gr.addColorStop(0.86, 'rgba(150,150,150,0.95)');
    gr.addColorStop(1, 'rgba(110,110,110,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // A flat, darker underside.
  g.globalCompositeOperation = 'destination-out';
  const cut = g.createLinearGradient(0, base - 6, 0, base + 16);
  cut.addColorStop(0, 'rgba(0,0,0,0)');
  cut.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = cut;
  g.fillRect(0, base - 6, W, H);
  g.globalCompositeOperation = 'source-atop';
  const under = g.createLinearGradient(0, base - H * 0.3, 0, base);
  under.addColorStop(0, 'rgba(90,90,90,0)');
  under.addColorStop(1, 'rgba(70,70,70,0.75)');
  g.fillStyle = under;
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const VERT = /* glsl */ `varying vec2 vUv; varying vec3 vDir; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vDir = normalize(wp.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * wp; }`;
const FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 lit; uniform vec3 shade; uniform vec3 sunCol; uniform vec3 sunDir; uniform vec3 haze; uniform float opacity; uniform float fadeLow;
varying vec2 vUv; varying vec3 vDir;
void main(){
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.01) discard;
  float sd = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  vec3 c = mix(shade, lit * 1.08, smoothstep(0.42, 0.9, t.r));
  // Light through the thin edges towards the sun; far clouds sink into the haze.
  c += sunCol * pow(sd, 6.0) * (1.0 - t.a) * 1.5 + sunCol * pow(sd, 3.0) * 0.12;
  c = mix(c, haze, fadeLow);
  gl_FragColor = vec4(c, t.a * opacity);
  #include <colorspace_fragment>
}
`;

export interface Cumulus {
  group: THREE.Group;
  set(o: { lit: THREE.Color; shade: THREE.Color; sun: THREE.Color; sunDir: THREE.Vector3; haze: THREE.Color; cover: number; t: number; wind: number }): void;
}

/** A ring of cumulus round the middle of a dome of this radius. */
export function makeCumulus(radius: number, count = 16): Cumulus {
  const group = new THREE.Group();
  const kinds = Array.from({ length: 6 }, (_, i) => paintCloud(i * 17 + 3));
  const geo = new THREE.PlaneGeometry(1, 0.5);
  const clouds = Array.from({ length: count }, (_, i) => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        map: { value: kinds[i % kinds.length] },
        lit: { value: new THREE.Color() },
        shade: { value: new THREE.Color() },
        sunCol: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        haze: { value: new THREE.Color() },
        opacity: { value: 1 },
        fadeLow: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    const m = new THREE.Mesh(geo, material);
    m.frustumCulled = false;
    m.renderOrder = -9;
    group.add(m);
    // Where it sits: round the ring, low (just over the horizon) to mid sky; near ones bigger.
    const ang = (i / count) * Math.PI * 2 + h(i * 3.3) * 0.35;
    const el = 0.035 + Math.pow(h(i * 5.7), 1.6) * 0.3;
    const size = radius * (0.32 + 0.38 * h(i * 9.1)) * (1.15 - el);
    return { m, material, ang, el, size, rank: h(i * 2.9) };
  });
  return {
    group,
    set(o) {
      // More cloud as the cover rises; none on a clear sky.
      const show = Math.min(1, o.cover * 1.5);
      for (const c of clouds) {
        const on = c.rank < show;
        c.m.visible = on;
        if (!on) continue;
        const a = c.ang + o.t * 0.0016 * o.wind;
        const r = radius * 0.86;
        const ce = Math.cos(c.el);
        c.m.position.set(Math.cos(a) * ce * r, Math.sin(c.el) * r, Math.sin(a) * ce * r);
        c.m.rotation.set(0, Math.atan2(-c.m.position.x, -c.m.position.z), 0);
        c.m.scale.set(c.size, c.size, 1);
        const u = c.material.uniforms;
        (u.lit.value as THREE.Color).copy(o.lit);
        (u.shade.value as THREE.Color).copy(o.shade);
        (u.sunCol.value as THREE.Color).copy(o.sun);
        (u.sunDir.value as THREE.Vector3).copy(o.sunDir);
        (u.haze.value as THREE.Color).copy(o.haze);
        u.fadeLow.value = (1 - Math.min(1, c.el / 0.16)) * 0.3;
        // Overcast: they melt into the grey layer.
        u.opacity.value = o.cover > 0.8 ? 0.55 : 0.97;
      }
    },
  };
}
