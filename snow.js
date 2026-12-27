// 飄雪：雪落在地圖上，積在行程面板上緣
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.id = 'snow'; cv.setAttribute('aria-hidden', 'true');
const phone = matchMedia('(pointer: coarse)').matches;
const COL = 7, CAP = 15; let flakes = [], pile = [], W = 0, H = 0, level = 1, on = true, raf = 0, last = 0, edge = null;
const make = top => { const z = Math.random(); return { x: Math.random() * W, y: top ? -8 : Math.random() * H, z, r: 0.9 + z * 2.3, v: 16 + z * 34, p: Math.random() * 6.3 }; };
function size() { const k = Math.min(phone ? 1.5 : 2, devicePixelRatio); W = innerWidth; H = document.querySelector('#map').clientHeight; cv.width = W * k; cv.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); pile = []; fill(); }
function fill() { const n = Math.round(Math.min(phone ? 48 : 150, W * H / 7600) * level); while (flakes.length < n) flakes.push(make(false)); flakes.length = Math.min(flakes.length, n); }
function tick(t) {
  raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (t - last) / 1000); if (dt < (phone ? 0.03 : 0.022) || document.body.matches('.moving, .panning')) return; last = t;
  g.clearRect(0, 0, W, H);
  const el = ['sheet', 'tabs'].map(k => document.getElementById(k)).find(x => x.offsetHeight), r = el?.getBoundingClientRect(), now = r && r.top > 0 ? { x: r.left, y: r.top, w: r.width, el: el.id } : null;
  if (!now || !edge || Math.abs(now.y - edge.y) > 1 || now.el !== edge.el) { if (edge && now && Math.abs(now.y - edge.y) > 1) pile = pile.map(h => h * 0.86); edge = now; } // 面板一動，積雪抖落
  const n = now ? Math.ceil(now.w / COL) + 1 : 0; if (pile.length !== n) pile = Array.from({ length: n }, (_, i) => pile[i] || 0);
  const wind = Math.sin(t / 5200) * 13 + 7; g.fillStyle = '#fff';
  flakes.forEach((f, i) => {
    f.y += f.v * dt * (0.85 + level * 0.15); f.x += (wind * (0.4 + f.z) + Math.sin(t / 900 + f.p) * 9) * dt;
    if (f.x > W + 6) f.x = -5; else if (f.x < -6) f.x = W + 5;
    const c = now ? Math.round((f.x - now.x) / COL) : -1, land = now && c > 1 && c < n - 2 && f.y >= now.y - pile[c];
    if (land) { if (pile[c] < CAP) { pile[c] += 0.9; pile[c - 1] += 0.5; pile[c + 1] += 0.5; } }
    if (land || f.y > H + 8) return flakes[i] = make(true);
    g.globalAlpha = 0.45 + f.z * 0.5; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill();
  });
  if (n > 4) { // 雪往兩旁滑，邊緣才會圓
    for (let i = 1; i < n - 1; i++) { const a = (pile[i - 1] + pile[i + 1]) / 2; if (pile[i] > a) pile[i] += (a - pile[i]) * 0.02; }
    pile[0] = pile[1] = pile[n - 1] = pile[n - 2] = 0;
    g.globalAlpha = 1; g.beginPath(); g.moveTo(now.x + 14, now.y + 3);
    for (let i = 2; i < n - 2; i++) { const x = now.x + i * COL; g.quadraticCurveTo(x, now.y - pile[i], x + COL / 2, now.y - (pile[i] + pile[i + 1]) / 2); }
    g.lineTo(now.x + now.w - 14, now.y + 3); g.closePath(); g.fillStyle = '#f7fbff'; g.fill();
  }
}
const update = () => { cancelAnimationFrame(raf); raf = 0; const run = on && !calm && document.visibilityState === 'visible' && document.querySelector('#page').hidden; cv.style.display = run ? '' : 'none'; if (run) { last = performance.now(); raf = requestAnimationFrame(tick); } };
export function start(enabled) { on = enabled; document.body.append(cv); size(); addEventListener('resize', size); document.addEventListener('visibilitychange', update); new MutationObserver(update).observe(document.querySelector('#page'), { attributes: true, attributeFilter: ['hidden'] }); update(); }
export const setLevel = l => { level = l; fill(); };
export const toggle = v => { on = v; update(); };

// 飄過的雲：用雜訊畫一塊可以無縫拼接的雲，飛進城市時放大穿過去
export function clouds() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), oct = [4, 8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, Math.random) }));
  const at = (o, u, v) => { const X = u * o.n, Y = v * o.n, i = X | 0, j = Y | 0, s = t => t * t * (3 - 2 * t), a = s(X - i), b = s(Y - j), g = (p, q) => o.v[(q % o.n) * o.n + p % o.n]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let h = 0, w = 0.5; for (const o of oct) { h += at(o, i / N, j / N) * w; w *= 0.52; } const k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = 240; img.data[k + 2] = 250; img.data[k + 3] = Math.max(0, Math.min(1, (h - 0.53) * 4.2)) * 235; }
  x.putImageData(img, 0, 0); const d = document.createElement('div'); d.id = 'clouds'; d.innerHTML = '<i></i><i></i>'; for (const e of d.children) e.style.backgroundImage = `url(${c.toDataURL()})`;
  document.getElementById('map').after(d);
}
