import { LANDMARKS, draw, sticker } from './landmarks.js';
// 地圖：衛星雲圖 → 關西四國 → 城市 → 當日路線
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/';
const TW = 'https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}', RUNWAY = [121.23574, 25.070474], LIFTOFF = [121.241963, 25.075345],
  GSI = 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg', KIX = [135.213847, 34.433704], KIX_END = [135.22007, 34.437881];
const REGION = [[132.15, 33.0], [135.75, 35.0]];
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const setLevel = l => { level = l; document.body.dataset.level = l; };
let map, trip, hooks, cityPins = [], stopPins = [], frame = 0, pad = 0, landed = 6, home = null, flight = 0, turn = 0, ready, level = 'world';
export const getLevel = () => level;

const pathCache = {};
function path(key) {
  if (pathCache[key]) return pathCache[key];
  const s = trip.paths[key], out = [];
  for (let i = 0, a = 0, b = 0; i < s.length;) {
    const next = () => { let v = 0, sh = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << sh; sh += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    a += next(); b += next(); out.push([b / 1e5, a / 1e5]);
  }
  return pathCache[key] = out;
}
const dist = (p, q) => Math.hypot((p[0] - q[0]) * 0.83, p[1] - q[1]);

async function cloudDate() {
  // 當天的雲圖還沒拍完，從昨天往前找
  for (let back = 1; back < 5; back++) {
    const d = new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
    const url = `${GIBS}VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/3/3/6.jpg`;
    try { if ((await fetch(url)).ok) return d; } catch { return null; }
  }
  return null;
}

export async function initMap(h) {
  hooks = h;
  const date = await Promise.race([cloudDate(), new Promise(r => setTimeout(r, 2500, null))]);
  const clouds = date
    ? { tiles: [`${GIBS}VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`], maxzoom: 9 }
    : { tiles: [`${GIBS}BlueMarble_NextGeneration/default/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`], maxzoom: 8 };
  const none = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
  const is = (...m) => ['in', ['get', 'mode'], ['literal', m]];
  const w = (a, b) => ['interpolate', ['linear'], ['zoom'], 6, a, 12, b];
  const line = (id, filter, paint, cap = 'round') => ({ id, type: 'line', source: 'route', filter, layout: { 'line-cap': cap, 'line-join': 'round' }, paint });
  maplibregl.Marker.prototype._updateOpacity = () => {}; // 開地形時，引擎每一格都替每個標記向顯示卡讀回遮擋，縮放會一直頓；標記本來就要永遠看得到
  map = new maplibregl.Map({
    container: 'map', center: [130, 14], zoom: innerWidth < 700 ? 1.35 : 2.1, minZoom: 1, maxZoom: 18, maxTileCacheZoomLevels: 3, attributionControl: false, maxPitch: 70, fadeDuration: 200, pixelRatio: Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.75 : 2),
    style: {
      version: 8, projection: { type: 'globe' },
      sources: {
        photo: { type: 'raster', tileSize: 256, minzoom: 2, maxzoom: 18, bounds: [122.5, 20, 154.5, 46.5], tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'], attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">國土地理院 全國最新照片</a>' },
        tw: { type: 'raster', tileSize: 256, minzoom: 11, maxzoom: 17, bounds: [121.0, 24.95, 121.45, 25.2], tiles: [TW], attribution: '<a href="https://maps.nlsc.gov.tw/" target="_blank" rel="noopener">內政部國土測繪中心</a>' }, // 只用在桃園機場起飛那一段
        blue: { type: 'raster', tileSize: 256, maxzoom: 8, tiles: [`${GIBS}BlueMarble_NextGeneration/default/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`] },
        clouds: { type: 'raster', tileSize: 256, ...clouds, attribution: 'NASA EOSDIS GIBS' },
        shade: { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], encoding: 'terrarium', tileSize: 512, maxzoom: 12 },
        dem: { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], encoding: 'terrarium', tileSize: 512, maxzoom: 12, attribution: '<a href="https://mapterhorn.com/attribution/" target="_blank" rel="noopener">© Mapterhorn</a>' },
        head: none,
        route: { ...none, attribution: '路線：<a href="https://nlftp.mlit.go.jp/ksj/" target="_blank" rel="noopener">國土數值情報（鐵道）</a>加工、© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' },
      },
      sky: { 'sky-color': '#8fb9dd', 'horizon-color': '#e6f0f8', 'fog-color': '#e6f0f8', 'fog-ground-blend': 0.75, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.6, 8, 0] },
      layers: [
        { id: 'sea', type: 'background', paint: { 'background-color': '#8fb4cc' } },
{ id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-saturation': ['interpolate', ['linear'], ['zoom'], 5, -0.05, 11, -0.18], 'raster-contrast': 0.12, 'raster-brightness-min': ['interpolate', ['linear'], ['zoom'], 6, 0.07, 9, 0] } },
        { id: 'tw', type: 'raster', source: 'tw', minzoom: 9, paint: { 'raster-fade-duration': 0, 'raster-saturation': -0.05, 'raster-brightness-min': 0.06 } },
        { id: 'blue', type: 'raster', source: 'blue', maxzoom: 9.2, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 7.4, 1, 9, 0], 'raster-saturation': 0.3, 'raster-contrast': 0.05, 'raster-brightness-min': 0.22 } },
        { id: 'relief', type: 'hillshade', source: 'shade', paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 4, 0.15, 5.6, 1, 8, 0.75, 12, 0.35, 15, 0.1], 'hillshade-shadow-color': '#1d4a55', 'hillshade-highlight-color': '#fff6e2', 'hillshade-accent-color': '#4a6b4a', 'hillshade-illumination-direction': 315 } },
        { id: 'tint', type: 'background', paint: { 'background-color': '#63c4c0', 'background-opacity': ['interpolate', ['linear'], ['zoom'], 3.6, 0, 5.2, 0.5, 9, 0.12, 13, 0.02] } }, // 照片裡的海水綠
        { id: 'clouds', type: 'raster', source: 'clouds', paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 1, 4.8, 0.5, 5.9, 0] } },
        line('alt', is('alt'), { 'line-color': '#f1f5f7', 'line-width': w(1.2, 2.2), 'line-opacity': 0.42, 'line-dasharray': [2, 2] }),
        { id: 'alt-hit', type: 'line', source: 'route', filter: is('alt'), paint: { 'line-width': 26, 'line-opacity': 0 } },
        line('base', is('base'), { 'line-color': '#f1f5f7', 'line-width': w(1.4, 2.6), 'line-opacity': 0.4 }),
        line('casing', is('train', 'car', 'bus'), { 'line-color': '#0b1a26', 'line-width': w(4.5, 9), 'line-opacity': 0.75 }),
        line('train', is('train'), { 'line-color': '#f1f5f7', 'line-width': w(2.8, 5.5) }),
        line('train-dash', is('train'), { 'line-color': '#0b1a26', 'line-width': w(1.5, 3.4), 'line-dasharray': [3, 3] }, 'butt'),
        line('car', is('car'), { 'line-color': '#7384d8', 'line-width': w(2.6, 5) }),
        line('bus', is('bus'), { 'line-color': '#e39a4e', 'line-width': w(2.6, 5) }),
        line('ferry', is('ferry'), { 'line-color': '#bfe0ec', 'line-width': w(2.8, 5), 'line-dasharray': [0.1, 1.9] }),
        line('walk', is('walk'), { 'line-color': '#fff1b8', 'line-width': w(2.6, 4.5), 'line-dasharray': [0.1, 1.8] }),
        line('plane', is('plane'), { 'line-color': '#f1f5f7', 'line-width': 1.2, 'line-dasharray': [5, 4], 'line-opacity': 0.9 }),
        { id: 'head', type: 'circle', source: 'head', paint: { 'circle-radius': ['get', 'r'], 'circle-color': '#d8593a', 'circle-stroke-color': '#d8593a', 'circle-stroke-width': 6, 'circle-stroke-opacity': 0.3 } },
      ],
    },
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left');
  ready = new Promise(r => map.once('load', r));
  map.on('idle', tidy);
  map.on('click', 'alt-hit', e => { const p = e.features[0].properties; hooks.onAlt(p.leg, p.opt); });
  for (const [ev, c] of [['mouseenter', 'pointer'], ['mouseleave', '']]) map.on(ev, 'alt-hit', () => { map.getCanvas().style.cursor = c; });
  map.scrollZoom.setWheelZoomRate(1 / 320);
  map.on('movestart', () => document.body.classList.add('panning')); map.on('moveend', () => { document.body.classList.remove('panning'); declutter(); });
  let dodged = 0; map.on('move', () => { const t = performance.now(); if (level !== 'world' && t - dodged > 150) { dodged = t; dodge(); } }); map.on('zoom', grow);
  // 手動縮放直接換頁：拉遠回全圖，拉近進最靠近畫面中央的城市。只換標註和面板，鏡頭留在手停的地方，跟一般地圖一樣
  let settle;
  const decide = () => {
    if (document.body.classList.contains('aiming')) return;
    if (map.isZooming() || map.isMoving()) { settle = setTimeout(decide, 160); return; }
    const z = map.getZoom();
    if (level === 'region') { if (z > 8.9) { const c = map.getCenter(), near = trip.cities.map(x => [dist(x.c, [c.lng, c.lat]), x.id]).sort((p, q) => p[0] - q[0])[0]; if (near[0] < 0.7) hooks.onZoomIn(near[1]); } }
    else if (level !== 'world' && z < Math.min(8.4, landed - 0.6)) hooks.onZoomOut();
  };
  for (const ev of ['wheel', 'touchstart', 'touchmove', 'mousedown']) map.getCanvasContainer().addEventListener(ev, () => { touched = true; }, { passive: true });
  map.on('dragstart', () => { reframe = null; dragged = true; }); map.on('moveend', spring);
  map.on('zoom', () => { if (trip && touched && !document.body.classList.contains('moving')) { reframe = null; // 地形載入也會改縮放值，只認手剛碰過的
    clearTimeout(settle); settle = setTimeout(decide, 260); } });
  map.on('zoom', () => { document.body.classList.toggle('far', map.getZoom() < 4.6); });
  document.body.classList.add('far');
  await ready;
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  return date;
}
export const setPad = px => { pad = px; };
const padding = (extra = 0) => {
  if (level === 'region') { const wide = innerWidth >= 900; const low = innerHeight < 740; return { top: low ? 122 : 150, bottom: (wide ? 130 : pad + (low ? 76 : 100)), left: wide ? 520 : 44, right: wide ? 90 : 44 }; } // 標註上下各佔約 100 像素
  const wide = innerWidth >= 900, bottom = wide ? 40 : Math.min(pad, innerHeight * 0.64) + 18;
  return { top: (wide ? 74 : 62) + extra * (wide ? 1 : 0.4), bottom: bottom + extra * 0.4, left: (wide ? 440 : 52) + extra * 0.3, right: 52 + extra * 0.3 };
};
const offset = () => { const p = padding(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
let relief = true;
export const setRelief = v => { relief = v; if (!v) map.setTerrain(null); else if (level !== 'world') map.setTerrain({ source: 'dem', exaggeration: lift() }); };
const mountains = v => { if (!!map.getTerrain() !== (v && relief)) map.setTerrain(v && relief ? { source: 'dem', exaggeration: lift() } : null); else if (v && relief) map.setTerrain({ source: 'dem', exaggeration: lift() }); };
// 全圖看的是整個四國，山要誇張一點才立體
const lift = () => level === 'region' ? 3.2 : 1.4;
const boundsOf = pts => pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
// 鏡頭傾斜時，平面算出來的取景會讓景點偏到面板底下。先在腦中擺好鏡頭量每個點，再平移、必要時拉遠
function settleIn(cam, opts, pad) {
  const { clientWidth: W, clientHeight: H } = map.getContainer();
  let center = cam.center, zoom = cam.zoom; const tr = map.transform.clone(); tr.resize(W, H); tr.setElevation?.(0);
  const box = { l: innerWidth >= 900 ? pad.left : pad.left * 0.6, r: W - pad.right * 0.6, t: pad.top + (opts.head || 0), b: H - pad.bottom + 14 };
  for (let k = 0; k < 7; k++) {
    tr.setZoom(zoom); tr.setPitch(opts.pitch || 0); tr.setBearing(opts.bearing || 0); tr.setCenter(maplibregl.LngLat.convert(center));
    const s = opts.fit.map(p => tr.locationToScreenPoint(maplibregl.LngLat.convert(p))), x0 = Math.min(...s.map(p => p.x)), x1 = Math.max(...s.map(p => p.x)), y0 = Math.min(...s.map(p => p.y)), y1 = Math.max(...s.map(p => p.y));
    const grow = Math.min((box.r - box.l) / Math.max(1, x1 - x0), (box.b - box.t) / Math.max(1, y1 - y0)); zoom = Math.min(opts.maxZoom || 15, zoom + Math.max(-1.5, Math.min(1, Math.log2(grow) * 0.9)));
    const dx = (x0 + x1) / 2 - (box.l + box.r) / 2, dy = (y0 + y1) / 2 - (box.t + box.b) / 2; center = tr.screenPointToLocation(new maplibregl.Point(W / 2 + dx, H / 2 + dy));
    if (Math.hypot(dx, dy) < 2 && Math.abs(grow - 1) < 0.06) break;
  }
  return { center, zoom };
}
function flyBounds(bounds, opts = {}, again = false) {
  const { clientWidth: W, clientHeight: H } = map.getContainer(), pad = padding(opts.extra), kx = Math.min(1, W * 0.7 / (pad.left + pad.right)), ky = Math.min(1, (H - 90) / (pad.top + pad.bottom)); // 鍵盤開著時畫面很矮，留白不能吃光它
  const cam = map.cameraForBounds(bounds, { padding: { left: pad.left * kx, right: pad.right * kx, top: pad.top * ky, bottom: pad.bottom * ky }, maxZoom: opts.maxZoom || 15, bearing: opts.bearing || 0 });
  if (!cam?.center) return Promise.resolve();
  if (opts.fit) Object.assign(cam, settleIn(cam, opts, pad));
  if (!again) reframe = () => flyBounds(bounds, { ...opts, duration: 600 }, true); framed = size();
  return fly({ center: cam.center, zoom: cam.zoom, pitch: opts.pitch || 0, bearing: opts.bearing || 0, duration: opts.duration || 2600, curve: opts.curve || 1.5 });
}
// 畫面大小變了（收鍵盤、轉向、工具列縮放）就照新的大小重新取景；使用者自己移過地圖就不動
function at(o) { framed = size(); reframe = () => at({ ...o, duration: 600 }); return fly({ ...o, offset: offset() }); }
let reframe = null, framed = '', touched = false, dragged = false, floor = 1;
const size = () => { const c = map.getContainer(); return [c.clientWidth, c.clientHeight, level === 'region' ? Math.round(pad / 6) : 0].join(); };
export async function refit() {
  while (document.body.matches('.moving, .airborne')) await new Promise(r => setTimeout(r, 120));
  if (reframe && framed !== size() && !document.body.classList.contains('aiming')) await reframe();
}
function fly(o) {
  map.stop(); map.setMinZoom(0); landed = o.zoom; touched = dragged = false; home = maplibregl.LngLat.convert(o.center);
  if (calm) { map.jumpTo(o); return Promise.resolve(); }
  return new Promise(ok => { // 手機卡住時計時器會比鏡頭先到，所以時間到了還要確認鏡頭真的停了
    const id = ++flight; let t, tries = 20; const done = () => { clearTimeout(t); map.off('moveend', done); if (id === flight) { document.body.classList.remove('moving'); tidy(); } ok(); }, late = () => { if (id === flight && map.isMoving() && tries--) t = setTimeout(late, 120); else done(); };
    t = setTimeout(late, o.duration + 400); map.on('moveend', done); document.body.classList.add('moving'); map.flyTo({ ...o, essential: true });
  });
}

// 拖出關西四國的範圍就彈回來
function spring() {
  if (!dragged || !home || level === 'world' || document.body.matches('.moving, .aiming') || map.isZooming() || map.dragPan.isActive()) return; dragged = false;
  const c = map.getCenter(), to = [Math.max(131.9, Math.min(136.5, c.lng)), Math.max(32.3, Math.min(35.4, c.lat))];
  if (Math.abs(to[0] - c.lng) + Math.abs(to[1] - c.lat) > 0.002) map.easeTo({ center: to, duration: 420 });
}
/* ---- 換城市：車子沿著行程的路線開過去 ---- */
const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
function between(a, b, items) { // 把整趟的車程、火車、船接成一條長線，剪出兩座城市之間最短的那段
  const pts = segments(items).filter(s => s.mode !== 'plane' && s.mode !== 'walk').flatMap(s => s.pts), len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + dist(pts[i - 1], pts[i]));
  const near = c => pts.flatMap((p, i) => dist(p, c) < 0.13 ? [i] : []), A = near(a), B = near(b); let best = null, d = dist(a, b) * 3;
  for (const i of A) for (const j of B) if (Math.abs(len[i] - len[j]) < d) { d = Math.abs(len[i] - len[j]); best = [i, j]; }
  if (!best) return [a, b];
  const [i, j] = best, cut = pts.slice(Math.min(i, j), Math.max(i, j) + 1); return [a, ...(i > j ? cut.reverse() : cut), b];
}
function evenly(pts, n = 260, soft = 7) { // 等距取點再抹平，車頭才不會抖
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + dist(pts[i - 1], pts[i])); const out = []; let k = 1;
  for (let i = 0; i <= n; i++) { const d = i / n * len.at(-1); while (k < len.length - 1 && len[k] < d) k++; const v = (d - len[k - 1]) / ((len[k] - len[k - 1]) || 1); out.push([0, 1].map(x => pts[k - 1][x] + (pts[k][x] - pts[k - 1][x]) * v)); }
  return { total: len.at(-1), pts: out.map((_, i) => { const r = Math.min(soft, i, n - i), w = out.slice(i - r, i + r + 1); return [0, 1].map(x => w.reduce((a, p) => a + p[x], 0) / w.length); }) };
}
export async function drive(from, to, items, pose, stopped) {
  setLevel('world'); mountains(false); reframe = null; setStops([]);
  const raw = between(from, to, items), { pts, total } = evenly(raw), n = pts.length - 1, km = total * 100, zoom = Math.max(8.4, Math.min(11.3, Math.log2(1700 / km * 64))), ms = Math.max(2600, Math.min(4300, 2300 + km * 7)), FACE = 18; // 鏡頭在車子前方偏一點，擋風玻璃才朝著我們
  const spot = u => { const f = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(f)), v = f - i; return [0, 1].map(x => pts[i][x] + (pts[i + 1][x] - pts[i][x]) * v); };
  const course = u => { const a = spot(u - 0.025), b = spot(u + 0.025); return Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI; };
  let bearing = wrap(course(0) - 180 + FACE); put([feature('car', raw)]); pose(FACE); still(true);
  const ahead = new Set(); for (let i = 0; i <= n; i += 6) for (const z of [Math.floor(zoom) - 1, Math.floor(zoom) + 1]) { const [x, y] = tileOf(pts[i], z), r = z > zoom ? 1 : 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) ahead.add([z, x + a, y + b].join()); }
  for (const s of ahead) { const [z, x, y] = s.split(','); fetch(GSI.replace('{z}', z).replace('{x}', x).replace('{y}', y)).catch(() => {}); } // 沿路的空照圖先抓
  await fly({ center: pts[0], zoom, pitch: 56, bearing, duration: 1200, curve: 1.2 }); if (stopped()) return still(false);
  document.body.classList.add('moving');
  await new Promise(ok => { const t0 = performance.now(); let last = t0; const step = now => {
    const k = Math.min(1, Math.max(0, (now - t0) / ms)), u = k * k * (3 - 2 * k), h = course(u), dt = Math.min(0.1, Math.max(0, now - last) / 1000); last = now;
    if (stopped()) return ok(); bearing += wrap(h - 180 + FACE - bearing) * (1 - Math.exp(-dt / 0.45)); map.jumpTo({ center: spot(u), bearing, zoom: zoom - 0.3 * Math.sin(Math.PI * u) }); pose(wrap(bearing + 180 - h));
    if (k < 1) requestAnimationFrame(step); else ok(); }; requestAnimationFrame(step); });
  document.body.classList.remove('moving'); still(false);
}

/* ---- 開場：鑽進桃園機場跑道上的飛機 ---- */
const tileOf = ([lng, lat], z) => [(lng + 180) / 360 * 2 ** z, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z].map(Math.floor);
const fetched = (url, from, to, z, pad) => { const [a, b] = tileOf(from, z), [c, d] = tileOf(to, z), all = []; for (let x = a - pad; x <= c + pad; x++) for (let y = d - pad; y <= b + pad; y++) all.push(fetch(url.replace('{z}', z).replace('{x}', x).replace('{y}', y)).then(r => r.ok || r.status === 404, () => false)); return Promise.all(all); }; // 海面本來就有幾張沒有圖
let ground;
export const warm = () => ground ??= Promise.all([14, 15, 16, 17].flatMap(z => [fetched(TW, RUNWAY, LIFTOFF, z, 1), fetched(GSI, KIX, KIX_END, z, 1)])).then(l => l.flat()).then(l => l.filter(Boolean).length > l.length * 0.9 || (ground = undefined, false)); // 圖源伺服器有時要等上好幾秒，先抓齊兩座機場的空照圖才起飛，免得地面破洞

const strip = o => fly({ zoom: 16.2, pitch: 48, bearing: -25, curve: 1.25, ...o }); // 兩條跑道方向幾乎一樣，同一架飛機都對得上
export function toRunway() { setLevel('world'); mountains(false); reframe = null; still(true); return strip({ center: RUNWAY, duration: 2000 }).then(() => { if (level === 'world' && map.getZoom() < 15) map.jumpTo({ center: RUNWAY, zoom: 16.2, pitch: 48, bearing: -25 }); }); } // 鏡頭被打斷就直接擺到跑道上
export const alive = () => !map.getCanvas().getContext('webgl2')?.isContextLost();
export const toKix = ms => strip({ center: KIX, duration: ms, curve: 1.3 });
const still = on => { map.setPaintProperty('photo', 'raster-fade-duration', on ? 0 : 300); map.setPaintProperty('sea', 'background-color', on ? '#41646a' : '#8fb4cc'); }; // 鏡頭動得快時圖磚不淡入，底色壓深，邊緣才不會閃
export const cruiseOver = () => still(false);
export const halt = () => map.stop();
const glide = (center, ms, easing) => new Promise(ok => { let t; const done = () => { clearTimeout(t); map.off('moveend', done); ok(); }; t = setTimeout(done, ms + 2500); map.on('moveend', done); map.easeTo({ center, zoom: 16.2, pitch: 48, bearing: -25, duration: ms, easing, essential: true }); });
export const roll = ms => glide(LIFTOFF, ms, k => k * k);
export const touchdown = ms => glide(KIX_END, ms, k => 1 - (1 - k) ** 2.2);
export const parked = () => { const p = map.project(RUNWAY); return { x: p.x, y: p.y, k: Math.min(1, 2 ** (map.getZoom() - 16.2)) }; }; // 停在跑道上的飛機現在該畫在哪、多大

export function setTrip(t) {
  trip = t;
  const side = { osaka: 'd', kobe: 'u', kagawa: 'u', ehime: 'u', kochi: 'd' };
  cityPins = t.cities.map(c => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'sign ' + side[c.id]; el.dataset.city = c.id;
    el.innerHTML = `<span class="board"><b>${c.name}</b><i>${c.en}</i><em>${c.nights}</em></span>`;
    el.onclick = e => { e.stopPropagation(); hooks.onCity(c.id); };
    return new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(c.c).addTo(map);
  });
}

function segments(items) {
  const out = []; let at = null, wheels = false, own = false; // at：目前走到哪；own：上一站是自己加的地點
  const link = to => { const d = dist(at, to); if (d > 0.0012 && d < 0.7) out.push(wheels && roads.get(roadKey(at, to)) ? { mode: 'car', pts: roads.get(roadKey(at, to)) } : { mode: 'walk', pts: [at, to], want: wheels && d > 0.006 && [at, to] }); };
  for (const it of items) if (it.kind === 'leg') {
    const o = it.options?.find(x => x.id === (it.pick || it.options.find(y => y.rec)?.id || it.options[0]?.id));
    if (it.pick === 'own' || !o?.segs?.length) continue;
    const segs = o.segs.map(s => ({ mode: s.mode, pts: path(s.path) }));
    wheels = segs.some(s => s.mode === 'car'); if (own && at) link(segs[0].pts[0]); own = false;
    out.push(...segs); at = segs.at(-1).pts.at(-1);
  } else if (it.kind === 'stop') {
    const ll = it.ll || placeOf(it.place); if (!ll) continue;
    if (at && (it.ll || own)) link(ll); at = ll; own = !!it.ll;
  }
  return out;
}
const placeOf = id => (trip.places[id] || trip.stays.find(s => s.id === id) || trip.foods.find(f => f.id === id))?.ll;
// 自己加的地點沒有現成路線，開車的日子去 OSRM 問一條，問不到就畫虛線
const roads = new Map(), roadKey = (a, b) => [...a, ...b].map(v => v.toFixed(4)).join();
async function learn(items) {
  await Promise.all(segments(items).filter(s => s.want).map(async ({ want: [a, b] }) => {
    try { const j = await (await fetch(`https://router.project-osrm.org/route/v1/driving/${a};${b}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(6000) })).json(); if (j.code === 'Ok') roads.set(roadKey(a, b), [a, ...j.routes[0].geometry.coordinates, b]); } catch { /* 沒網路就用虛線 */ }
  }));
}
const soon = p => Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
const feature = (mode, pts, more) => ({ type: 'Feature', properties: { mode, ...more }, geometry: { type: 'LineString', coordinates: pts } });
const point1 = (p, r) => ({ type: 'Feature', properties: { mode: 'head', r }, geometry: { type: 'Point', coordinates: p } });
const put = features => { map.getSource('route').setData({ type: 'FeatureCollection', features }); dot([]); };
const dot = features => map.getSource('head').setData({ type: 'FeatureCollection', features });
function alternatives(items) {
  const out = [];
  for (const it of items) if (it.kind === 'leg' && it.pick !== 'own') { const now = it.pick || it.options.find(y => y.rec)?.id || it.options[0]?.id, mine = new Set((it.options.find(x => x.id === now)?.segs || []).map(x => x.path)), seen = new Set(mine); for (const o of it.options) if (o.id !== now) for (const s of o.segs) if (s.mode !== 'plane' && !seen.has(s.path)) { seen.add(s.path); out.push(feature('alt', path(s.path), { leg: it.id, opt: o.id })); } }
  return out;
}
const along = (segs, total, u) => { let left = u * total; for (const s of segs) { if (left > s.w) { left -= s.w; continue; } const k = left / s.w * s.len.at(-1); let i = s.len.findIndex(x => x >= k); if (i < 1) i = 1; const a = s.pts[i - 1], b = s.pts[i], v = (k - s.len[i - 1]) / ((s.len[i] - s.len[i - 1]) || 1); return { s, i, p: [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v] }; } const s = segs.at(-1); return { s, i: s.pts.length - 1, p: s.pts.at(-1) }; };
export function drawRoute(items, animate) {
  cancelAnimationFrame(frame);
  const segs = segments(items), alts = level === 'region' ? [] : alternatives(items), done = segs.map(s => feature(s.mode, s.pts));
  if (!animate || calm || !segs.length) return put([...alts, ...done]);
  for (const s of segs) { s.len = [0]; for (let i = 1; i < s.pts.length; i++) s.len.push(s.len[i - 1] + dist(s.pts[i - 1], s.pts[i])); s.w = Math.sqrt(s.len.at(-1)) + 0.08; } // 長短途都看得到動
  const total = segs.reduce((a, s) => a + s.w, 0), ms = Math.min(4200, 1200 + segs.length * 450), t0 = performance.now(), base = segs.map(s => feature('base', s.pts));
  let last = 0, drawn = false;
  const step = now => {
    const t = now - t0;
    if (t < ms && now - last < 40) { /* 每秒 25 格就夠順 */ }
    else if (t < ms) { last = now; const h = along(segs, total, t / ms), n = segs.indexOf(h.s); put([...alts, ...base, ...done.slice(0, n), feature(h.s.mode, [...h.s.pts.slice(0, h.i), h.p])]); dot([point1(h.p, 5)]); }
    else if (!drawn) { drawn = true; put([...alts, ...done]); }
    else if (t - ms > 28000) return dot([]); // 走兩圈就停，不然地圖一直重畫很耗電
    else if (now - last > 50) { last = now; dot([point1(along(segs, total, (t - ms) / 14000 % 1).p, 3.5)]); } // 畫完後，小點繼續沿線走
    if (document.visibilityState === 'visible' && !document.body.matches(':not([data-tab=map])')) frame = requestAnimationFrame(step); else put([...alts, ...done]);
  };
  frame = requestAnimationFrame(step);
}

export function setStops(stops) {
  stopPins.forEach(p => p.remove()); stopPins = [];
  stops.forEach((s, i) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'stop' + (s.me ? ' me' : ''); el.innerHTML = `<b>${i + 1}</b><span></span>`; el.querySelector('span').textContent = s.title;
    el.onclick = e => { e.stopPropagation(); hooks.onStop(s.id); };
    stopPins.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(s.ll).addTo(map));
  });
  declutter();
}
// 標註滑到標題或按鈕底下時先收起來，字才不會疊在一起
function dodge() {
  const boxes = level === 'region' ? [...document.querySelectorAll('#hero > *, #tools, #cloud')].map(e => e.getBoundingClientRect()) : [...document.querySelectorAll('#hud, #tools')].map(e => e.getBoundingClientRect());
  for (const p of level === 'region' ? cityPins : stopPins) { const el = p.getElement(), r = (el.querySelector('.board') || el).getBoundingClientRect(); el.classList.toggle('under', level !== 'region' && boxes.some(b => b.width && r.left < b.right + 6 && r.right > b.left - 6 && r.top < b.bottom + 4 && r.bottom + 22 > b.top)); }
}
export const tidy = () => { if (map) { dodge(); declutter(); } };
// 地標：釘在自己的座標上不挪動，跟著縮放變大變小；兩個疊到時藏掉後面那個，放大就會出現
let markPins; const markSize = () => Math.max(24, Math.min(innerWidth < 900 ? 88 : 108, 31 * 2 ** ((map.getZoom() - 11) * 0.45)));
const grow = () => { if (level === 'city' || level === 'day') map.getContainer().style.setProperty('--mk', (markSize() / 60).toFixed(3)); }; // 只改縮放比例，不觸發重新排版
function marks(words) {
  if (level !== 'city' && level !== 'day') return;
  markPins ||= LANDMARKS.map(l => {
    const el = document.createElement('button'), name = l.name.replace(/（.*/, ''); el.type = 'button'; el.className = 'mark off'; el.setAttribute('aria-label', l.name); el.innerHTML = `<span>${draw(l.art)}</span><small>${name}</small>`; sticker(l).then(u => { if (u) { el.firstChild.innerHTML = `<img src="${u}" alt="">`; el.classList.add('photo'); } }); el.onclick = e => { e.stopPropagation(); hooks.onMark(l.name); };
    return Object.assign(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(l.ll).addTo(map), { wide: [...name].reduce((a, c) => a + (c > '~' ? 10.5 : 6), 4) });
  });
  grow(); const S = markSize(), { clientWidth: W, clientHeight: H } = map.getContainer(), kept = [], hit = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  for (const p of markPins) {
    const c = map.project(p.getLngLat()), r = { left: c.x - S / 2, right: c.x + S / 2, top: c.y - S, bottom: c.y }, on = r.right > 0 && r.left < W && r.bottom > 0 && r.top < H && !kept.some(k => hit(k, r) > S * S * 0.2);
    p.getElement().classList.toggle('off', !on); if (on) kept.push(Object.assign(r, { p, x: c.x, y: c.y }));
  }
  for (const k of kept) { const r = { left: k.x - k.p.wide / 2, right: k.x + k.p.wide / 2, top: k.y, bottom: k.y + 14 }, clear = !words.some(w => hit(w, r)) && !kept.some(o => o !== k && hit(o, r) > 20); k.p.getElement().classList.toggle('mute', !clear); if (clear) words.push(r); } // 小字碰到行程的數字或店名就不寫
}
// 進城市時一定要入鏡的地標，拿來認方位
const ANCHOR = { osaka: ['大阪城'], kobe: ['神戶港塔'], kagawa: ['屋島寺', '高松城'], ehime: ['松山城', '道後溫泉本館'], kochi: ['高知城', '坂本龍馬像'] };
function declutter() {
  // 靠太近的數字互相推開
  const pos = stopPins.map(p => { const c = map.project(p.getLngLat()); return { x: c.x, y: c.y, ox: 0, oy: 0 }; });
  for (let k = 0; k < 14; k++) for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) { const a = pos[i], b = pos[j], dx = b.x + b.ox - a.x - a.ox || 0.01 * (j - i), dy = b.y + b.oy - a.y - a.oy, d = Math.hypot(dx, dy) || 1; if (d < 32) { const m = (32 - d) / 2 / d; a.ox -= dx * m; a.oy -= dy * m; b.ox += dx * m; b.oy += dy * m; } }
  stopPins.forEach((p, i) => p.setOffset([pos[i].ox, pos[i].oy]));
  const used = stopPins.map(p => p.getElement().querySelector('b').getBoundingClientRect()); // 行程的數字最優先，再來是行程的字，最後才是地標的小字
  stopPins.forEach((p, i) => {
    const span = p.getElement().querySelector('span'); span.hidden = false;
    const r = span.getBoundingClientRect();
    if (used.some((u, j) => j !== i && r.left < u.right + 2 && r.right > u.left - 2 && r.top < u.bottom && r.bottom > u.top)) span.hidden = true; else used.push(r);
  });
  marks(used);
}

export async function toWorld() { setLevel('world'); mountains(false); await fly({ center: [130, 14], zoom: innerWidth < 700 ? 1.35 : 2.1, pitch: 0, bearing: 0, duration: 2200 }); }
export async function toRegion(all, first) {
  setLevel('region'); mountains(!first); setStops([]);
  drawRoute(all.filter(x => !['l1', 'l19'].includes(x.id)), false);
  await flyBounds(REGION, { duration: first === true ? 2000 : first || 2400, curve: 1.42, pitch: 42, bearing: -6 });
  if (level === 'region') { mountains(true); map.setMinZoom(floor = Math.max(1, landed - 1.4)); }
}
// 自己滾到那裡時用的：不動鏡頭，只換上那一頁的標註和路線
export function here(l, items, stops = []) {
  setLevel(l); ++turn; landed = map.getZoom(); reframe = null; if (landed > floor) map.setMinZoom(floor);
  if (l === 'region') { setStops([]); drawRoute(items.filter(x => !['l1', 'l19'].includes(x.id)), false); tidy(); } else { setStops(stops); drawRoute(items, false); }
}
export function point(id) { cityPins.forEach(p => p.getElement().classList.toggle('on', p.getElement().dataset.city === id)); }
export async function toCity(city, items, stops, ms = 2500) {
  setLevel('city'); mountains(true); put([]); setStops([]); const known = learn(items), me = ++turn;
  const inCity = stops.filter(s => dist(s.ll, city.c) < 0.42), sights = (ANCHOR[city.id] || []).map(n => LANDMARKS.find(l => l.name === n).ll), all = [...inCity.map(s => s.ll), ...sights], pts = all.length > 1 ? all : null;
  await (pts ? flyBounds(boundsOf(pts), { pitch: innerWidth < 900 ? 38 : 56, bearing: -16, extra: 34, maxZoom: 14.2, duration: ms, fit: pts, head: 16 }) : at({ center: city.c, zoom: city.z, pitch: innerWidth < 900 ? 38 : 56, bearing: -16, duration: ms }));
  await soon(known); if (me !== turn) return;
  setStops(stops); drawRoute(items, true);
}
export async function toDay(items, stops, animate = true) {
  setLevel('day'); mountains(true); setStops(stops); const known = learn(items), me = ++turn;
  const pts = [...segments(items).filter(s => s.mode !== 'plane').flatMap(s => s.pts), ...stops.map(s => s.ll)];
  if (animate) put([]);
  if (pts.length) await flyBounds(boundsOf(pts), { extra: 26, pitch: innerWidth < 900 ? 34 : 42, maxZoom: 14.2, duration: 1900, fit: pts });
  await soon(known); if (me !== turn) return;
  drawRoute(items, animate);
}
export const toPlace = ll => (setLevel('day'), mountains(true), at({ center: ll, zoom: 16.2, pitch: 58, bearing: -20, duration: 2200 }));
// 選位置時正上方往下看；結束後鏡頭回到原來的地方
export function aim(ll) {
  const was = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }, land = landed, tap = e => map.easeTo({ center: e.lngLat, duration: 350 });
  map.stop(); map.jumpTo({ center: ll, zoom: 15.5, pitch: 0, bearing: 0 }); map.on('click', tap);
  return () => { map.off('click', tap); map.stop(); map.jumpTo(was); landed = land; };
}
export const center = () => { const c = map.getCenter(); return [+c.lng.toFixed(5), +c.lat.toFixed(5)]; };
export const resize = () => map?.resize();
export const zoom = () => map.getZoom();

// 等到地形和圖磚載完、連續幾格都順了才算準備好；最多等 max 毫秒
export async function quiet(max) {
  const t0 = performance.now(); let last = t0, good = 0;
  while (good < 6 && last - t0 < max) { await new Promise(requestAnimationFrame); const n = performance.now(); good = n - last < 45 && !document.body.classList.contains('moving') && map.areTilesLoaded() ? good + 1 : 0; last = n; if (document.visibilityState !== 'visible') return; }
}
export const atHome = () => level === 'region' && !!reframe && !map.isMoving();
// 量一秒的流暢度，太慢就降解析度、關地形
export async function tune() {
  let n = 0; const t = performance.now(); while (performance.now() - t < 800) { await new Promise(requestAnimationFrame); n++; if (document.visibilityState !== 'visible') return false; }
  if (n / 0.8 > 32) return false;
  map.setPixelRatio(Math.min(devicePixelRatio, 1.25)); relief = false; map.setTerrain(null); return true;
}
