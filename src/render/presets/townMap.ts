// Map cut-ins (2026-12-14, the user picked "animated maps" for history videos): map=VIEW lit A+B dot CITY from A to B.
// A warm paper map of today's countries (Natural Earth, public domain, through the world-atlas package), the view
// pushing in slowly, lit countries glowing, pins dropping in and a route drawing itself across over the row.
import { FONT, H, W, clamp01, easeOut, font, type Ctx } from '../engine';

interface Country {
  name: string;
  /** Rings of [lon, lat]. */
  rings: Array<Array<[number, number]>>;
  /** The biggest ring's centre (for labels and routes) and the box of every ring. */
  mid: [number, number];
  box: [number, number, number, number];
  /** The box of the biggest ring only (a view on the country leaves its far islands out). */
  main: [number, number, number, number];
}

let countries: Country[] | null = null;
let loading: Promise<void> | null = null;

interface Topo {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: Array<Array<[number, number]>>;
  objects: { countries: { geometries: Array<{ type: string; arcs: unknown; properties?: { name?: string } }> } };
}

function decode(topo: Topo): Country[] {
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]): [number, number] => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty];
    });
  });
  const ring = (ids: number[]): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const id of ids) {
      const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id];
      out.push(...(out.length ? a.slice(1) : a));
    }
    return out;
  };
  const out: Country[] = [];
  for (const g of topo.objects.countries.geometries) {
    const polys = g.type === 'Polygon' ? [g.arcs as number[][]] : g.type === 'MultiPolygon' ? (g.arcs as number[][][]) : [];
    const rings = polys.flatMap((p) => p.map(ring));
    if (!rings.length) continue;
    const boxOf = (rs: Array<Array<[number, number]>>): [number, number, number, number] => {
      let b: [number, number, number, number] = [180, 90, -180, -90];
      for (const r of rs) for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
      return b;
    };
    const area = (r: Array<[number, number]>): number => {
      let s = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
      return Math.abs(s / 2);
    };
    const big = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
    const main = boxOf([big]);
    out.push({ name: g.properties?.name ?? '', rings, mid: [(main[0] + main[2]) / 2, (main[1] + main[3]) / 2], box: boxOf(rings), main });
  }
  return out;
}

/** Loads the map data once (before frames are drawn for good; a preview shows the sea until it is in). */
export function loadMap(): Promise<void> {
  loading ??= import('world-atlas/countries-50m.json').then((m) => {
    countries = decode((m as unknown as { default: Topo }).default ?? (m as unknown as Topo));
  });
  return loading;
}

const VIEWS: Record<string, [number, number, number, number]> = {
  world: [-170, -56, 180, 78],
  europe: [-12, 35, 42, 66],
  westerneurope: [-11, 36, 20, 59],
  easterneurope: [12, 42, 45, 62],
  scandinavia: [3, 54, 32, 71],
  britain: [-11, 49.5, 2.5, 59.5],
  mediterranean: [-8, 29, 38, 47],
  middleeast: [25, 12, 63, 42],
  africa: [-19, -36, 52, 38],
  northafrica: [-18, 18, 36, 38],
  asia: [40, -8, 150, 60],
  eastasia: [95, 18, 148, 50],
  southasia: [60, 5, 98, 36],
  southeastasia: [92, -11, 128, 24],
  centralasia: [45, 33, 90, 55],
  northamerica: [-168, 12, -52, 72],
  southamerica: [-84, -56, -33, 13],
  centralamerica: [-118, 6, -59, 33],
  americas: [-168, -56, -33, 72],
  caribbean: [-88, 9, -59, 27],
  oceania: [110, -48, 180, 0],
  pacific: [120, -30, 240, 50],
  atlantic: [-80, 0, 15, 60],
  balkans: [13, 38, 30, 47],
  arabia: [34, 12, 60, 33],
};

const ALIAS: Record<string, string> = {
  usa: 'united states of america', us: 'united states of america', america: 'united states of america', 'united states': 'united states of america',
  uk: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom',
  holland: 'netherlands', persia: 'iran', burma: 'myanmar', siam: 'thailand', ceylon: 'sri lanka', czech: 'czechia', 'czech republic': 'czechia',
  korea: 'south korea', 'north korea': 'north korea', 'south korea': 'south korea', drc: 'dem. rep. congo', congo: 'dem. rep. congo',
  'ivory coast': "côte d'ivoire", uae: 'united arab emirates', bosnia: 'bosnia and herz.', 'dominican republic': 'dominican rep.',
  'central african republic': 'central african rep.', 'south sudan': 's. sudan', macedonia: 'macedonia', 'north macedonia': 'macedonia', turkiye: 'turkey', 'türkiye': 'turkey',
  rome: 'italy', prussia: 'germany', gaul: 'france', hispania: 'spain', anatolia: 'turkey', mesopotamia: 'iraq', nippon: 'japan',
};

/** Famous places for pins and routes (lat, lon). */
const CITIES: Record<string, [number, number]> = {
  rome: [41.9, 12.5], athens: [37.98, 23.73], sparta: [37.07, 22.43], cairo: [30.04, 31.24], alexandria: [31.2, 29.92], giza: [29.98, 31.13],
  luxor: [25.7, 32.64], thebes: [25.7, 32.64], jerusalem: [31.78, 35.22], babylon: [32.54, 44.42], baghdad: [33.31, 44.36], persepolis: [29.93, 52.89],
  istanbul: [41.01, 28.98], constantinople: [41.01, 28.98], byzantium: [41.01, 28.98], carthage: [36.85, 10.32], troy: [39.96, 26.24],
  london: [51.5, -0.13], paris: [48.86, 2.35], berlin: [52.52, 13.4], vienna: [48.21, 16.37], madrid: [40.42, -3.7], lisbon: [38.72, -9.14],
  venice: [45.44, 12.32], florence: [43.77, 11.26], moscow: [55.76, 37.62], 'st petersburg': [59.93, 30.34], kyiv: [50.45, 30.52], warsaw: [52.23, 21.01],
  stockholm: [59.33, 18.07], oslo: [59.91, 10.75], copenhagen: [55.68, 12.57], amsterdam: [52.37, 4.9], brussels: [50.85, 4.35], waterloo: [50.71, 4.4],
  normandy: [49.2, -0.4], tokyo: [35.68, 139.69], edo: [35.68, 139.69], kyoto: [35.01, 135.77], osaka: [34.69, 135.5], ise: [34.45, 136.73],
  hiroshima: [34.39, 132.46], nagasaki: [32.75, 129.88], beijing: [39.9, 116.4], shanghai: [31.23, 121.47], xian: [34.34, 108.94], nanjing: [32.06, 118.8],
  'hong kong': [22.32, 114.17], seoul: [37.57, 126.98], delhi: [28.61, 77.21], mumbai: [19.08, 72.88], agra: [27.18, 78.01], mecca: [21.39, 39.86],
  medina: [24.47, 39.61], samarkand: [39.65, 66.96], karakorum: [47.2, 102.8], bangkok: [13.76, 100.5], angkor: [13.41, 103.87], jakarta: [-6.2, 106.85],
  sydney: [-33.87, 151.21], 'new york': [40.71, -74.0], washington: [38.9, -77.04], boston: [42.36, -71.06], philadelphia: [39.95, -75.17],
  jamestown: [37.21, -76.78], plymouth: [41.96, -70.67], chicago: [41.88, -87.63], 'new orleans': [29.95, -90.07], 'san francisco': [37.77, -122.42],
  'los angeles': [34.05, -118.24], 'mexico city': [19.43, -99.13], tenochtitlan: [19.43, -99.13], havana: [23.11, -82.37], cusco: [-13.53, -71.97],
  'machu picchu': [-13.16, -72.55], lima: [-12.05, -77.04], rio: [-22.91, -43.17], 'buenos aires': [-34.6, -58.38], 'cape town': [-33.92, 18.42],
  timbuktu: [16.77, -3.01], lagos: [6.52, 3.38], nairobi: [-1.29, 36.82], zanzibar: [-6.17, 39.2], 'addis ababa': [9.03, 38.74], 'pearl harbor': [21.35, -157.95],
  honolulu: [21.31, -157.86], gettysburg: [39.83, -77.23], alamo: [29.43, -98.49], dublin: [53.35, -6.26], edinburgh: [55.95, -3.19], hastings: [50.85, 0.57],
  stonehenge: [51.18, -1.83], pompeii: [40.75, 14.49], naples: [40.85, 14.27], marathon: [38.15, 23.96], thermopylae: [38.8, 22.54], olympia: [37.64, 21.63],
  delphi: [38.48, 22.5], petra: [30.33, 35.44], damascus: [33.51, 36.29], tehran: [35.69, 51.39], kabul: [34.53, 69.17], dubai: [25.2, 55.27],
  quebec: [46.81, -71.21], montreal: [45.5, -73.57], reykjavik: [64.15, -21.94], gibraltar: [36.14, -5.35], panama: [8.98, -79.52], suez: [29.97, 32.55],
  singapore: [1.35, 103.82], manila: [14.6, 120.98], taipei: [25.03, 121.57], hanoi: [21.03, 105.85], saigon: [10.82, 106.63], chernobyl: [51.27, 30.22],
  marseille: [43.3, 5.37], genoa: [44.41, 8.93], seville: [37.39, -5.99], granada: [37.18, -3.6], cordoba: [37.88, -4.78], aachen: [50.78, 6.08],
  jerusalem2: [31.78, 35.22], tyre: [33.27, 35.2], sidon: [33.56, 35.37], ur: [30.96, 46.1], nineveh: [36.36, 43.15], memphis: [29.85, 31.25],
};

const norm = (s: string): string => s.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

function country(name: string): Country | null {
  if (!countries) return null;
  const n = ALIAS[norm(name)] ?? norm(name);
  // No name is no country (every name starts with the empty string).
  if (!n) return null;
  return countries.find((c) => c.name.toLowerCase() === n) ?? countries.find((c) => c.name.toLowerCase().startsWith(n)) ?? (n.length > 4 ? countries.find((c) => c.name.toLowerCase().includes(n)) : undefined) ?? null;
}

/** Where a name is (a city, else a country's middle), as [lon, lat]. */
function where(name: string): [number, number] | null {
  const c = CITIES[norm(name)] ?? CITIES[norm(name).replace(/ /g, '')];
  if (c) return [c[1], c[0]];
  return country(name)?.mid ?? null;
}

interface MapSpec {
  view: [number, number, number, number];
  lit: Array<{ c: Country; label: string }>;
  dots: Array<{ at: [number, number]; label: string }>;
  route: { from: [number, number]; to: [number, number] } | null;
  zoom: boolean;
}

const title = (s: string): string => s.replace(/\b\w/g, (m) => m.toUpperCase());

/** "europe lit france+germany dot paris from spain to mexico zoom" */
function parse(value: string): MapSpec {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const parts: Record<string, string[]> = { view: [], lit: [], dot: [], from: [], to: [] };
  let mode = 'view';
  let zoom = false;
  for (const w of words) {
    const lw = w.toLowerCase();
    if (lw === 'lit' || lw === 'dot' || lw === 'from' || lw === 'to') mode = lw;
    else if (lw === 'zoom') zoom = true;
    else parts[mode].push(w);
  }
  const list = (k: string): string[] => parts[k].join(' ').split(/[+,]/).map((x) => x.trim()).filter(Boolean);
  const lit = list('lit').map((n) => ({ c: country(n), label: title(n) })).filter((x): x is { c: Country; label: string } => !!x.c);
  const dots = list('dot').map((n) => ({ at: where(n), label: title(n) })).filter((x): x is { at: [number, number]; label: string } => !!x.at);
  const from = parts.from.length ? where(parts.from.join(' ')) : null;
  const to = parts.to.length ? where(parts.to.join(' ')) : null;
  const route = from && to ? { from, to } : null;
  // The view: a named region, else a country (its mainland, with room round it), else what the map is about.
  const vName = norm(parts.view.join(' ')).replace(/ /g, '');
  let view: [number, number, number, number] | null = VIEWS[vName] ?? null;
  const fit = (pts: Array<[number, number]>, pad: number): [number, number, number, number] => {
    // Points on both sides of the 180th meridian (Tokyo and Pearl Harbor): the west ones counted past 180 when that
    // makes the view narrower, so it goes across the Pacific and not round the whole world.
    const raw = pts.map((p) => p[0]);
    const east = raw.map((x) => (x < 0 ? x + 360 : x));
    const span = (a: number[]): number => Math.max(...a) - Math.min(...a);
    const xs = span(east) < span(raw) ? east : raw;
    const ys = pts.map((p) => p[1]);
    const b: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const w = Math.max(6, b[2] - b[0]);
    const h = Math.max(4, b[3] - b[1]);
    return [b[0] - w * pad, b[1] - h * pad, b[2] + w * pad, b[3] + h * pad];
  };
  if (!view && parts.view.length) {
    const c = country(parts.view.join(' '));
    if (c) view = fit([[c.main[0], c.main[1]], [c.main[2], c.main[3]]], 0.45);
  }
  if (!view) {
    const pts: Array<[number, number]> = [...lit.flatMap((l) => [[l.c.main[0], l.c.main[1]], [l.c.main[2], l.c.main[3]]] as Array<[number, number]>), ...dots.map((d) => d.at), ...(route ? [route.from, route.to] : [])];
    view = pts.length ? fit(pts, 0.35) : VIEWS.world;
  }
  return { view, lit, dots, route, zoom };
}

// Mercator.
const mercY = (lat: number): number => (Math.log(Math.tan(Math.PI / 4 + (Math.max(-82, Math.min(82, lat)) * Math.PI) / 360)) * 180) / Math.PI;

const SEA_TOP = '#5E93A8';
const SEA_LOW = '#3F6F86';
const LAND = '#EADBB4';
const LAND_DARK = '#D9C493';
const COAST = '#6B5536';
const LIT = '#E0533D';

/** Draws a map cut-in filling the frame. through = how far into the row (0..1). */
export function drawMap(ctx: Ctx, value: string, through: number, i: number): void {
  if (!countries) void loadMap();
  const spec = parse(value);
  // The view grown to the frame's shape (portrait), centred on what it is about.
  const [x0, y0, x1, y1] = [spec.view[0], mercY(spec.view[1]), spec.view[2], mercY(spec.view[3])];
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let w = x1 - x0;
  let h = y1 - y0;
  if (w / h > W / H) h = (w * H) / W;
  else w = (h * W) / H;
  const push = spec.zoom ? 1 + 1.6 * (1 - easeOut(clamp01(through * 1.6))) : 1;
  const scale = (W / w) * (1 + 0.08 * through) / push;
  const proj = (lon: number, lat: number): [number, number] => [W / 2 + (lon - cx) * scale, H / 2 - (mercY(lat) - cy) * scale];
  // A point is drawn on the side of the 180th meridian the view is on (the pacific view runs from 120 to 240).
  const px = (lon: number, lat: number): [number, number] => proj(lon < cx - 180 ? lon + 360 : lon > cx + 180 ? lon - 360 : lon, lat);

  ctx.save();
  // The sea: deep at the bottom, faint wave lines.
  const sea = ctx.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, SEA_TOP);
  sea.addColorStop(1, SEA_LOW);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 3;
  for (let k = 0; k < 26; k++) {
    const yy = ((k * 97 + i * 31) % H) + Math.sin(through * 3 + k) * 6;
    ctx.beginPath();
    ctx.moveTo(((k * 211) % W) - 60, yy);
    ctx.quadraticCurveTo(((k * 211) % W), yy - 10, ((k * 211) % W) + 60, yy);
    ctx.stroke();
  }
  if (!countries) {
    ctx.restore();
    return;
  }
  // The view's box in degrees (with a margin), to skip what is off screen.
  const vx0 = cx - W / 2 / scale - 5;
  const vx1 = cx + W / 2 / scale + 5;
  // Each country where it shows: as it is, or a world round to the east or west when the view crosses 180.
  const shiftsOf = (c: Country): number[] => [0, 360, -360].filter((s) => c.box[2] + s >= vx0 && c.box[0] + s <= vx1);
  const shown = countries.filter((c) => shiftsOf(c).length);
  const path = (c: Country): Path2D => {
    const p = new Path2D();
    for (const s of shiftsOf(c))
      for (const r of c.rings) {
        r.forEach(([lon, lat], k) => {
          const [x, y] = proj(lon + s, lat);
          if (k) p.lineTo(x, y);
          else p.moveTo(x, y);
        });
        p.closePath();
      }
    return p;
  };
  const paths = shown.map((c) => ({ c, p: path(c) }));
  // Land with a soft shadow on the sea, then the borders.
  ctx.save();
  ctx.translate(6, 9);
  ctx.fillStyle = 'rgba(20,40,52,0.35)';
  for (const { p } of paths) ctx.fill(p);
  ctx.restore();
  paths.forEach(({ c, p }, k) => {
    ctx.fillStyle = (c.name.length + k) % 3 ? LAND : LAND_DARK;
    ctx.fill(p);
  });
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(107,85,54,0.55)';
  ctx.lineWidth = 2;
  for (const { p } of paths) ctx.stroke(p);
  // The lit countries: they fill in red over the first part of the row and glow.
  const lit = easeOut(clamp01(through * 2.4));
  for (const l of spec.lit) {
    const p = paths.find((q) => q.c === l.c)?.p ?? path(l.c);
    ctx.save();
    ctx.globalAlpha = lit;
    ctx.shadowColor = 'rgba(255,120,80,0.9)';
    ctx.shadowBlur = 28 * (0.7 + 0.3 * Math.sin(through * 9));
    ctx.fillStyle = LIT;
    ctx.fill(p);
    ctx.restore();
    ctx.strokeStyle = '#7A2418';
    ctx.lineWidth = 3;
    ctx.stroke(p);
  }
  ctx.strokeStyle = COAST;
  ctx.lineWidth = 1;
  // Labels for the lit ones, then the pins, then the route over everything.
  const label = (text: string, x: number, y: number, size: number, a: number): void => {
    ctx.save();
    ctx.globalAlpha = a;
    font(ctx, size, 900, FONT.sans);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.22;
    ctx.strokeStyle = 'rgba(30,22,14,0.9)';
    ctx.strokeText(text.toUpperCase(), x, y);
    ctx.fillStyle = '#FFF7E6';
    ctx.fillText(text.toUpperCase(), x, y);
    ctx.restore();
  };
  for (const l of spec.lit) {
    const [x, y] = px(l.c.mid[0], l.c.mid[1]);
    label(l.label, Math.max(140, Math.min(W - 140, x)), Math.max(200, Math.min(H - 420, y)), 54, lit);
  }
  spec.dots.forEach((d, k) => {
    const a = clamp01((through - 0.1 - k * 0.12) * 5);
    if (a <= 0) return;
    const [x, y] = px(d.at[0], d.at[1]);
    const drop = (1 - easeOut(a)) * 60;
    ctx.save();
    ctx.translate(x, y - drop);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, drop + 4, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LIT;
    ctx.strokeStyle = '#3B140D';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-26, -34, -22, -62, 0, -62);
    ctx.bezierCurveTo(22, -62, 26, -34, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7E6';
    ctx.beginPath();
    ctx.arc(0, -42, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    label(d.label, x, y - drop - 96, 44, a);
  });
  if (spec.route) {
    const [ax, ay] = px(spec.route.from[0], spec.route.from[1]);
    const [bx, by] = px(spec.route.to[0], spec.route.to[1]);
    const len = Math.hypot(bx - ax, by - ay) || 1;
    // A bow to the left of the way, like a route drawn on a chart.
    const mx = (ax + bx) / 2 - ((by - ay) / len) * len * 0.22;
    const my = (ay + by) / 2 + ((bx - ax) / len) * len * 0.22;
    const k = easeOut(clamp01((through - 0.15) / 0.7));
    const at = (u: number): [number, number] => [(1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx, (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by];
    ctx.save();
    ctx.lineCap = 'round';
    for (const [lw, col, dash] of [[16, 'rgba(30,22,14,0.55)', [] as number[]], [9, '#FFF7E6', [26, 18]]] as Array<[number, string, number[]]>) {
      ctx.setLineDash(dash);
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      const n = 60;
      for (let s = 0; s <= n * k; s++) {
        const [x, y] = at(s / n);
        if (s) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (k > 0.02) {
      const [hx, hy] = at(k);
      const [qx, qy] = at(Math.max(0, k - 0.02));
      const ang = Math.atan2(hy - qy, hx - qx);
      ctx.translate(hx, hy);
      ctx.rotate(ang);
      ctx.fillStyle = LIT;
      ctx.strokeStyle = '#3B140D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(-20, -22);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-20, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      ctx.fillStyle = '#FFF7E6';
      ctx.strokeStyle = '#3B140D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // An old-paper edge: a warm vignette.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
  v.addColorStop(0, 'rgba(60,40,20,0)');
  v.addColorStop(1, 'rgba(60,40,20,0.45)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Whether a story has a map in it (so its data loads first). */
export const hasMap = (beats: string): boolean => /(^|[|;]\s*)map\s*=/im.test(beats);
