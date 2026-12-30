// 鐵道分頁：五座城市的路線圖，點一站，圖上每一站就寫從那裡過來要幾分鐘
const NS = 'http://www.w3.org/2000/svg', esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CHANGE = 4, THROUGH = [['TK', 'YG'], ['G', 'I'], ['O', 'U'], ['TZ', 'GK'], ['KK', 'KY'], ['HK', 'HT'], ['HK', 'HY'], ['HS', 'K'], ['KT', 'HQ'], ['KT', 'HR'], ['KH', 'NN'], ['HD', 'UE'], ['KS', 'HN'], ['KS', 'SY'], ['HK', 'HG'], ['HG', 'SY'], ['HG', 'KS'], ['KB', 'ST'], ['KB', 'AO'], ['PL', 'PQ']], through = (a, b) => THROUGH.some(p => p.includes(a) && p.includes(b)); // 轉一次車加 4 分；這幾組路線的車會直接開過去，不用換
const far = (a, b) => Math.hypot((a[0] - b[0]) * 0.83, a[1] - b[1]) * 111;
const BED = 'M-5.5 4v-7.5M-5.5 2h11M5.5 4V.5a2 2 0 0 0-2-2h-5V2M-3.7 0h.01';
let data, el, ctx, city = null, from = null, to = null, firm = null, reach = null, box = { x: 0, y: 0, k: 1 };
const timed = d => d.timed ||= new Set(d.e.filter(e => e[2] != null).flatMap(e => [e[0], e[1]])); // 班次少的 JR 只畫站，不算分鐘
// JR 四國只有這些站收全國交通卡（JR 四國公告：高松到多度津各站，加上善通寺、琴平、栗林公園北口、栗林、屋島）
const CARD = new Set(['高松', '香西', '鬼無', '端岡', '国分', '讃岐府中', '鴨川', '八十場', '坂出', '宇多津', '丸亀', '讃岐塩屋', '多度津', '善通寺', '琴平', '栗林公園北口', '栗林', '屋島']);
const linesAt = (d, i) => [...new Set(d.e.filter(e => e[0] === i || e[1] === i).map(e => e[3]))], noCard = (d, i) => linesAt(d, i).every(l => d.lines[l].co === 'JR 四國') && !CARD.has(d.st[i].n);
const $ = q => el.querySelector(q), picked = {}, seen = {};

function solve(d, start) { // 狀態是「在哪一站、坐哪條線」，轉車才算得出來
  const n = d.lines.length, id = (s, l) => s * n + l, link = new Map(), add = (a, b, t, l) => (link.get(a) || link.set(a, []).get(a)).push([b, t, l]);
  const at = d.st.map(() => new Set()); for (const [a, b, t, l] of d.e) { if (t == null) continue; add(id(a, l), id(b, l), t, l); add(id(b, l), id(a, l), t, l); at[a].add(l); at[b].add(l); }
  at.forEach((ls, s) => { for (const a of ls) for (const b of ls) if (a !== b) add(id(s, a), id(s, b), through(d.lines[a].id, d.lines[b].id) ? 0 : d.st[s].c ?? CHANGE, -1); });
  for (const [a, b, t] of d.w) if (t != null) for (const [x, y] of [[a, b], [b, a]]) for (const p of at[x]) for (const q of at[y]) add(id(x, p), id(y, q), t, -2);
  const best = new Map(), prev = new Map(), open = [...at[start]].map(l => [0, id(start, l)]); open.forEach(o => best.set(o[1], 0));
  while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [t, u] = open.splice(m, 1)[0]; if (t > best.get(u)) continue; for (const [v, w, how] of link.get(u) || []) if (t + w < (best.get(v) ?? 1e9) - 1e-6) { best.set(v, t + w); prev.set(v, [u, how]); open.push([t + w, v]); } }
  const rank = u => { const s = d.st[Math.floor(u / n)], m = s.m?.[u % n]; return (best.get(u) ?? 1e9) + (s.a && m && !s.n.split('・').includes(m) ? 3 : 0); }; // 差不多快就帶去站名一樣的那條線，不用再走一段
  const end = s => [...at[s]].map(l => id(s, l)).sort((a, b) => rank(a) - rank(b))[0];
  return { min: d.st.map((_, s) => s === start ? 0 : Math.max(1, Math.round(best.get(end(s)) ?? NaN))), path(s) { const out = []; let u = end(s); while (prev.has(u)) { const [p, how] = prev.get(u); out.unshift({ a: Math.floor(p / n), b: Math.floor(u / n), how }); u = p; } return out; } };
}
function legs(d, s) { // 把一站一站併成「哪條線，坐到哪」
  const out = []; for (const x of reach.path(s)) { if (x.how === -1) continue; const last = out.at(-1); if (last && last.how === x.how && x.how >= 0) { last.b = x.b; last.st.push(x.b); } else out.push({ how: x.how, a: x.a, b: x.b, st: [x.a, x.b] }); } return out;
}
const near = (d, ll) => d.st.map((s, i) => [far(s.g, ll), i]).filter(q => timed(d).has(q[1])).sort((a, b) => a[0] - b[0])[0];

// 站體相連的合成一站：s.h 是框的範圍、s.a 是包含的站名、s.m 是各條線自己的站名
const area = s => s.h || [s.p[0][0], s.p[0][1], s.p[0][0], s.p[0][1]], own = (s, l) => s.m?.[l] ?? s.n, code = (s, l) => s.k?.[l] ? ` ${s.k[l]}` : '', called = (s, n) => s.n === n || !!s.a?.includes(n);
// 住宿站：站名和走幾分鐘寫在加密的行程裡，這裡只負責對到圖上；沒寫的就找最近的站
const beds = (d, id) => ctx.beds(id).flatMap(b => b.st.length ? b.st.flatMap(([n, min]) => { const i = d.st.map((s, i) => [far(s.g, b.ll), i]).filter(q => called(d.st[q[1]], n)).sort((x, y) => x[0] - y[0])[0]?.[1]; return i === undefined ? [] : [{ i, min, name: b.name, date: b.date }]; }) : (q => [{ i: q[1], min: Math.max(1, Math.round(foot(q[0]))), name: b.name, date: b.date }])(near(d, b.ll))).filter((b, k, all) => all.findIndex(z => z.i === b.i && z.name === b.name) === k);

function draw() {
  const d = data[city], walk = d.w.filter(w => !w[3]).map(([a, b]) => { let m = 1e9, r; for (const p of d.st[a].p) for (const q of d.st[b].p) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l < m) { m = l; r = [p, q]; } } return `<path class="w" d="M${r[0][0]} ${r[0][1]}L${r[1][0]} ${r[1][1]}"/>`; }).join('');
  $('svg').innerHTML = `<g>${walk}${d.lines.map((l, i) => !l.d ? '' : `<path class="l" data-l="${i}" d="${l.d}" stroke="${l.color}"${l.w ? ` style="stroke-width:${l.w}"` : ''}/>${l.co.startsWith('JR') ? `<path class="l jr" data-l="${i}" d="${l.d}"/>` : ''}`).join('')}${d.x.filter(e => e.b).map(e => `<g class="x"><path style="stroke:${e.c}" d="M${e.l[0]} ${e.l[1]}L${e.l[2]} ${e.l[3]}"/><path class="tip" style="fill:${e.c}" d="M-10-6 1 0-10 6z" transform="translate(${e.l[2]} ${e.l[3]}) rotate(${Math.round(Math.atan2(e.l[3] - e.l[1], e.l[2] - e.l[0]) * 57.3)})"/><rect x="${e.b[0]}" y="${e.b[1]}" width="${e.b[2] - e.b[0]}" height="${e.b[3] - e.b[1]}"/>${(e.v ? e.r.flatMap(([a, b]) => [[a, ''], ['', b]]) : e.r).map(([a, b], i) => `<text x="${e.b[0] + 7}" y="${e.b[1] + 14 + i * 14}"><tspan>${esc(a)}</tspan> ${esc(b)}</text>`).join('')}</g>`).join('')}${d.k.map(([l, n, x, y, w, dark, k]) => `<g class="tag" data-l="${l}" transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-8" width="${w}" height="16" rx="3" fill="${d.lines[l].color}"/>${k ? `<circle cx="${10 - w / 2}" r="6"/><text class="id" x="${10 - w / 2}" y="3.4">${k}</text>` : ''}<text class="${dark ? 'dark' : ''}" x="${k ? 7.5 : 0}" y="3.7">${esc(n)}</text></g>`).join('')}${d.st.map((s, i) => { const [x0, y0, x1, y1] = area(s), on = [...new Set(s.p.flatMap(p => p[2]))], jr = on.every(l => d.lines[l].co.startsWith('JR')), r = timed(d).has(i) ? 12.5 : 8.5, c = s.h || on.length > 1 && !jr ? '#33261f' : d.lines[on[0]].color, name = s.s || [s.n]; return `<g class="s${timed(d).has(i) ? '' : ' few'}${s.h ? ' hub' : ''}${s.i ? ' big' : ''}" data-s="${i}"><rect class="dot" x="${x0 - r}" y="${y0 - r}" width="${x1 - x0 + r * 2}" height="${y1 - y0 + r * 2}" rx="${jr ? 4 : r}" stroke="${c}"/><text class="m" x="${(x0 + x1) / 2}" y="${(y0 + y1) / 2 + (s.i ? 14 : 4.5)}"></text>${name.map((z, q) => `<text class="n" x="${s.t[0]}" y="${s.t[1] + 4 + (q - (name.length - 1) / 2) * 13}" text-anchor="${s.t[2]}">${esc(z)}</text>`).join('')}</g>`; }).join('')}${beds(d, city).map(b => { const s = d.st[b.i], [x0, y0, x1, y1] = area(s), left = s.t[2] === 'end' || s.t[0] < x0, x = left ? x1 + 13 : x0 - 13, y = s.t[2] === 'middle' && s.t[1] < y0 ? y1 + 14 : y0 - 14; return `<g class="bed" transform="translate(${x} ${y})"><circle r="11.5"/><path d="${BED}"/></g>`; }).join('')}</g>`;
}
function place() { $('svg > g')?.setAttribute('transform', `translate(${box.x.toFixed(1)} ${box.y.toFixed(1)}) scale(${box.k.toFixed(4)})`); seen[city] = { ...box }; }
const size = () => { const r = $('svg').getBoundingClientRect(); return [r.width, r.height]; }, fit = () => { const [w, h] = size(), b = data[city].box; return Math.min(w / b[2], h / b[3]); };
function clamp() { const [w, h] = size(), b = data[city].box, one = (v, lo, len, view) => { const a = view * 0.5 - (lo + len) * box.k, z = view * 0.5 - lo * box.k; return Math.max(a, Math.min(z, v)); }; box.x = one(box.x, b[0], b[2], w); box.y = one(box.y, b[1], b[3], h); }
function center(k) { const [w, h] = size(), a = area(data[city].st[from]), p = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2]; box = { k, x: w / 2 - p[0] * k, y: h * 0.45 - p[1] * k }; const b = data[city].box; for (const [ax, i, v] of [['x', 0, w], ['y', 1, h]]) { const len = b[i + 2] * k; box[ax] = len < v ? (v - len) / 2 - b[i] * k : Math.max(v - (b[i] + b[i + 2]) * k, Math.min(-b[i] * k, box[ax])); } place(); } // 開始時不要露出圖外的空白
function zoom(cx, cy, f) { const k = Math.max(fit() * 0.95, Math.min(2.6, box.k * f)), q = k / box.k; box = { k, x: cx - (cx - box.x) * q, y: cy - (cy - box.y) * q }; clamp(); place(); }

function paint() {
  const d = data[city], s = d.st[from]; reach = solve(d, from); picked[city] = from;
  el.querySelectorAll('.s').forEach((g, i) => { g.classList.toggle('from', i === from); g.querySelectorAll('.m').forEach(t => { t.textContent = i === from || Number.isNaN(reach.min[i]) ? '' : reach.min[i]; }); });
  const lines = linesAt(d, from).filter(l => d.lines[l].d);
  const by = Map.groupBy ? Map.groupBy(lines, l => d.lines[l].co) : lines.reduce((m, l) => m.set(d.lines[l].co, [...(m.get(d.lines[l].co) || []), l]), new Map());
  $('.who').innerHTML = `<b>${esc(s.n)}</b>${(a => a.length ? `<small>含 ${esc(a.join('、'))}</small>` : '')((s.a || []).filter(a => !s.n.split('・').includes(a)))}${[...by].map(([co, l]) => `<span><u>${esc(co)}</u>${l.map(i => `<i style="background:${d.lines[i].color}">${esc(d.lines[i].name.replace(/^(JR |琴電|市內電車 |神戶電鐵|地鐵|阪急|阪神|京阪|近鐵)/, ''))}${s.k?.[i] ? `<b>${s.k[i]}</b>` : ''}</i>`).join('')}</span>`).join('')}`;
  const out = d.x.filter(e => e.s.includes(from)).flatMap(e => e.r); { const own = new Set(linesAt(d, from)), by = new Set(d.e.flatMap(e => e[0] === from ? [e[1]] : e[1] === from ? [e[0]] : [])), walk = d.st.map((x, i) => [far(x.g, s.g), i]).filter(([k, i]) => i !== from && k < 1.05 && !by.has(i) && !linesAt(d, i).some(l => own.has(l))).sort((a, b) => a[0] - b[0]).slice(0, 5); $('.near').hidden = !walk.length; $('.near').innerHTML = walk.length ? `<b>走路可到</b>${walk.map(([k, i]) => `<span>${esc(d.st[i].n)}<em>約 ${d.w.find(w => w[2] && w.includes(from) && w[w[0] === from ? 1 : 0] === i && (w[0] === from || w[1] === from))?.[2] ?? Math.max(2, Math.round(foot(k)) + 1)} 分</em></span>`).join('')}` : ''; } // 圖不照比例，走不走得到看真實距離
  $('.out').hidden = !out.length; $('.out').innerHTML = out.length ? `<b>往外</b>${out.map(([a, b]) => `<span>${esc(a)}<em>${esc(b.replace(/・/g, '、'))}</em></span>`).join('')}` : '';
  const bed = beds(d, city), mine = bed.find(b => b.i === from); $('.home').hidden = !mine; $('.home').innerHTML = mine ? `<svg viewBox="-8 -8 16 16" aria-hidden="true"><path d="${BED}"/></svg>${esc(mine.name)}，走路 ${mine.min} 分，${esc(mine.date)}` : '';
  const spots = bed.some(b => b.i === from) ? [] : bed.slice(0, 1).map(b => b.i).filter(i => !Number.isNaN(reach.min[i])); for (const x of ctx.stops(city)) { const i = d.st.map((s, i) => [far(s.g, x.ll), i]).filter(q => q[0] < 1.6 && !Number.isNaN(reach.min[q[1]])).sort((a, b) => a[0] * 13 + reach.min[a[1]] - b[0] * 13 - reach.min[b[1]])[0]?.[1]; if (i !== undefined && i !== from && !spots.includes(i)) spots.push(i); }
  $('.spots').innerHTML = spots.map(i => `<button type="button" data-to="${i}">${bed.some(b => b.i === i) ? `<svg viewBox="-8 -8 16 16" role="img" aria-label="住宿"><path d="${BED}"/></svg>` : ''}${esc(d.st[i].n)}<em>${reach.min[i]} 分</em></button>`).join(''); $('.spots').hidden = !spots.length;
  if (to === from) to = null; route();
}
function route() {
  const d = data[city]; el.querySelectorAll('[data-to]').forEach(b => b.toggleAttribute('aria-current', +b.dataset.to === to)); $('svg').classList.toggle('routed', to !== null); el.classList.toggle('going', to !== null);
  el.querySelectorAll('[data-firm]').forEach(b => b.toggleAttribute('aria-current', to === null && b.dataset.firm === firm));
  if (to === null) { el.querySelectorAll('.on').forEach(g => g.classList.remove('on')); if (firm) { const mine = new Set(d.lines.flatMap((l, i) => l.co === firm ? [i] : [])), st = new Set(d.e.flatMap(e => mine.has(e[3]) ? [e[0], e[1]] : [])); $('svg').classList.add('routed'); el.querySelectorAll('.l, .tag').forEach(p => p.classList.toggle('on', mine.has(+p.dataset.l))); el.querySelectorAll('.s').forEach((g, i) => g.classList.toggle('on', st.has(i))); } const jr = (d.lines.some(l => l.co.startsWith('JR')) ? '方形是 JR 站，' : '') + '床的圖示是你們住的地方。'; const half = !noCard(d, from) && linesAt(d, from).some(l => d.lines[l].co === 'JR 四國' && !CARD.has(own(d.st[from], l))) ? '<b class="stop">這裡的 JR 不能刷 Suica，要先買車票。</b>' : '', card = half + (noCard(d, from) ? '<b class="stop">這站不能刷 Suica，要先買車票。</b>' : linesAt(d, from).some(l => d.lines[l].co === '土佐電交通') ? '<b class="stop">不收 Suica，付現金，市區一趟 230 圓。<button type="button" data-act="cash">怎麼付</button></b>' : ''); if (timed(d).has(from)) $('.trip').innerHTML = `${card}圖上數字是從這站搭過去的分鐘數，點別站可以換起點。${jr}`; else $('.trip').innerHTML = `${card}這條線班次比較少，所以沒寫分鐘，出發前先查時刻。<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((d.st[from].a ? d.st[from].n.split('・')[0] : d.st[from].n) + '駅')}" target="_blank" rel="noopener">在 Google 地圖看發車時間</a>`; return; }
  const l = legs(d, to), on = new Set(l.flatMap(x => x.st)); el.querySelectorAll('.s').forEach((g, i) => g.classList.toggle('on', on.has(i))); el.querySelectorAll('.l, .tag').forEach(p => p.classList.toggle('on', l.some(x => (d.lines[x.how]?.to ?? x.how) === +p.dataset.l)));
  { const p = [...on].flatMap(i => d.st[i].p), x = p.map(q => q[0]), y = p.map(q => q[1]), [w, h] = size(), a = Math.min(...x) - 30, b = Math.min(...y) - 30, W = Math.max(...x) + 90 - a, H = Math.max(...y) + 30 - b, k = Math.max(fit(), Math.min(1.3, w / W, h / H)); box = { k, x: (w - W * k) / 2 - a * k, y: (h - H * k) / 2 - b * k }; place(); } // 整段路線都看得到
  $('.trip').innerHTML = l.map(x => x.how === -2 ? `走到${esc(d.st[x.b].n)}` : `<i style="background:${d.lines[x.how].color}"></i>${esc(d.lines[x.how].name)}到${esc(own(d.st[x.b], x.how) + code(d.st[x.b], x.how))}`).join('，') + `，共約 ${reach.min[to]} 分。` + (() => { const r = l.filter(x => x.how >= 0).map(x => d.lines[x.how]), c = [...new Set(r.map(x => x.co))]; return c.length > 1 ? `<br>會搭到${esc(c.join('、'))}，車資分開算${r.some((x, i) => i && x.co !== r[i - 1].co && !through(x.id, r[i - 1].id)) ? '，換公司要先出站' : ''}。` : ''; })();
}
function open(id) {
  city = id; to = firm = null; const d = data[id], firms = [...new Set(d.lines.map(l => l.co))]; $('.firms').innerHTML = firms.length > 1 ? firms.map(c => `<button type="button" data-firm="${esc(c)}" class="${c.startsWith('JR') ? 'jr' : ''}">${esc(c)}</button>`).join('') : `<span>${esc(firms[0])}</span>`; el.querySelectorAll('[data-c]').forEach(b => b.toggleAttribute('aria-current', b.dataset.c === id));
  from = picked[id] ?? beds(d, id)[0]?.i ?? near(d, d.st[0].g)[1];
  draw(); if (seen[id]) { box = { ...seen[id] }; place(); } else center(Math.max(fit(), 1)); if (me?.say && !busy) me = null; paint(); drawMe();
}
const load = async () => data ||= await (await fetch('rail.json')).json(), foot = km => km * 1.3 / 4.5 * 60; // 走路抓時速 4.5 公里、繞路三成
// 離我最近的站：位置只在這支手機上算，不存也不同步
const RANGE = 3; // 離最近的車站超過 3 公里，就當作離開城市，把按鈕收起來
const beside = (k, s, err) => k * 1000 <= (s[6] ? 40 : 200) + Math.min(err, 100); // 座標只有車站正中央一點，月台和出口常離中心一兩百公尺，太近就不報距離
let stations, me = null, away = false, asked = false, busy = false, again = false;
const metres = km => km < 0.95 ? `${Math.max(10, Math.round(km * 100) * 10)} 公尺` : `${km.toFixed(1)} 公里`;
const where = age => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok(p.coords), no, { enableHighAccuracy: true, timeout: 15000, maximumAge: age }) : no({ code: 2 }));
function drawMe() { // 圖不照比例，畫不出人在哪，所以把最近的站圈起來
  const b = $('.here'), on = !!me?.near && me.city === city; el.querySelector('.me')?.remove(); $('.locate').hidden = away; $('.locate').classList.toggle('small', !!me?.near); b.hidden = !(on || me?.say); if (b.hidden) return; if (me.say) { b.innerHTML = esc(me.say) + (me.how ? '<button type="button" class="how" data-act="geo">看怎麼打開</button>' : '') + (me.map ? '<a href="https://www.google.com/maps/search/?api=1&query=%E9%A7%85" target="_blank" rel="noopener">先用 Google 地圖找附近的車站</a>' : ''); return; }
  const [k, s] = me.near, i = s[4], d = data[city], q = i < 0 ? me.drawn : null, kind = s[6] ? '停留場' : '駅', go = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${s[5]} ${s[0]}${kind}`)}&travelmode=walking`;
  b.innerHTML = `${beside(k, s, me.err) ? '' : '離你最近的站'}<b>${esc(s[0])}</b>${beside(k, s, me.err) ? '站就在附近<span class="rest">。' : `走路約 ${Math.max(1, Math.round(foot(k)))} 分<span class="rest">，到車站中心直線 ${metres(k)}。`}<a href="${esc(go)}" target="_blank" rel="noopener">帶我走過去</a>${i < 0 ? `<br>這站在${esc(s[5])}上，圖上沒畫。圖上最近的是${esc(q[1][0])}，走路約 ${Math.max(1, Math.round(foot(q[0])))} 分。` : !d.st[i].n.split('・').includes(s[0].replace(/駅$/, '')) ? `<br>圖上和${esc(d.st[i].n)}畫在一起。` : ''}${me.next.length ? `<br>附近還有${me.next.map(([k, s]) => `${esc(s[0])} ${Math.max(1, Math.round(foot(k)))} 分`).join('、')}。` : ''}${me.err ? `<br>iPhone 回報的定位誤差約 ${metres(me.err / 1000)}${me.err > 150 ? '，最近的站可能不準' : ''}。` : ''}</span>`;
  const at = i < 0 ? q?.[1][4] : i; if (at === undefined) return; const [x0, y0, x1, y1] = area(d.st[at]), r = 18, g = document.createElementNS(NS, 'rect'); for (const [a, v] of Object.entries({ class: 'me', x: x0 - r, y: y0 - r, width: x1 - x0 + r * 2, height: y1 - y0 + r * 2, rx: r })) g.setAttribute(a, v); $('svg > g').append(g);
}
async function locate(tap) { // tap：自己按的，會把圖帶到那一站；不是的話只更新文字
  if (!data) return; if (busy) { again ||= tap; return; } busy = true; const label = $('.locate span'); if (tap) { label.textContent = '定位中'; me = null; drawMe(); }
  try {
    const p = await where(tap ? 0 : 10000); asked = true; try { localStorage.removeItem('geotry'); } catch { /* 沒關係 */ } stations ||= await (await fetch('stops.json')).json(); const ll = [p.longitude, p.latitude], all = stations.map(s => [far([s[1], s[2]], ll), s]).sort((a, b) => a[0] - b[0]), near = all[0], err = p.accuracy || 0;
    if (err > 1000) { if (tap) me = { say: `定位太模糊，誤差約 ${metres(err / 1000)}。到 iPhone 的設定打開「精確位置」再試一次。` }; }
    else if (near[0] > RANGE) { away = true; me = tap ? { say: `你離最近的車站有 ${metres(near[0])}，已經在城市外面，這個功能先收起來。回到城市再開鐵道頁就會出現。` } : null; }
    else {
      away = false; const c = near[1][3], had = new Set([near[1][0], c + near[1][4]]), next = []; for (const x of all) { if (next.length === 2 || x[0] > Math.min(1.5, near[0] + 0.8)) break; const id = x[1][3] + x[1][4]; if (had.has(x[1][0]) || x[1][4] >= 0 && had.has(id)) continue; had.add(x[1][0]); had.add(id); next.push(x); }
      me = { near, next, err, city: c, drawn: all.find(x => x[1][3] === c && x[1][4] >= 0) }; if (tap) { picked[c] = near[1][4] >= 0 ? near[1][4] : me.drawn[1][4]; delete seen[c]; open(c); }
    }
  } catch (e) { if (tap) { const no = e?.code === 1; me = { map: !!e?.code, how: no && ctx.ios, say: no ? ctx.ios ? 'iPhone 沒有給定位。' : '瀏覽器擋掉了定位。點網址列旁邊的圖示，把位置改成允許，再按一次。' : e?.code ? '抓不到位置，走到空曠一點的地方再按一次。' : '車站資料還沒下載好，連上網路再按一次。' }; if (me.how) ctx.guide(); } }
  busy = false; label.textContent = '離我最近的站'; drawMe(); if (again) { again = false; locate(true); } // 自動更新到一半時他按了，做完補跑一次
}
async function recheck() { // 已經允許過才自動更新，不會突然跳出詢問
  if (!el?.isConnected || document.visibilityState !== 'visible') return; if (!asked) try { asked = (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { /* 舊版 Safari 查不到，就等他自己按 */ } if (asked) locate(false);
}
document.addEventListener('visibilitychange', recheck); setInterval(recheck, 60000);
export const retry = () => locate(true);
// 打開定位的教學：一次只講一步，畫成 iPhone 設定裡看到的樣子
const row = (t, on) => `<li class="${on ? 'yes' : ''}">${t}${on ? '<svg viewBox="0 0 20 16" aria-label="選這個"><path d="M2 8l5 6L18 2"/></svg>' : ''}</li>`, trail = (...p) => `<p class="trail">${p.map(x => `<span>${x}</span>`).join('')}</p>`;
const safari = (q = '') => 'x-safari-' + new URL('near.html' + q, location.href).href;
const GUIDE = [
  ['用 Safari 打開這個網站', () => `<svg class="art" viewBox="0 0 200 150" aria-hidden="true"><rect x="14" y="52" width="172" height="46" rx="23"/><path d="M66 75h84"/><circle class="hot" cx="38" cy="75" r="17"/><path class="hot thin" d="M30 69h16M30 76h16M30 83h9"/></svg><p>位置要在 Safari 裡允許，主畫面上的旅行地圖才拿得到。打開後，點網址列旁邊的選單圖示，舊版是「aA」。</p><p class="alt"><a href="${esc(safari('?setup'))}">用 Safari 打開</a></p><p>沒反應的話，自己在 Safari 輸入 nolanchian.github.io/japan-2026</p>`],
  ['把位置改成允許', () => `${trail('網址列的選單', '網站設定', '位置')}<ul class="mock">${row('詢問')}${row('拒絕')}${row('允許', 1)}</ul><p>只會放行這個網站，其他網站不受影響。</p>`],
  ['把旅行地圖關掉重開', () => `<svg class="art" viewBox="0 0 200 150" aria-hidden="true"><rect x="62" y="38" width="76" height="104" rx="10"/><path d="M74 58h52M74 72h34"/><path class="hot" d="M100 122V12M86 26l14-14 14 14"/></svg><p>從螢幕最下面往上滑，停一下，再把旅行地圖的卡片往上滑掉。</p><p>只是切出去再切回來沒有用，iPhone 會記得剛才被拒絕。重開後回到鐵道頁，再按一次「離我最近的站」。</p>`],
  ['iPhone 問的時候選允許', () => `<div class="ask"><b>想要使用你目前的位置</b><div><span>不允許</span><span class="yes">允許</span></div></div><p>按下面的按鈕再試一次。沒有跳出詢問、直接出現車站，也是成功了。</p>`]
];
export function guide(n) {
  const redo = +localStorage.getItem('geotry'); n = Math.max(0, Math.min(3, n ?? (redo ? 3 : 0))); if (n === 2) localStorage.setItem('geotry', 1); const [t, body] = GUIDE[n]; // 做完前三步又被擋，就直接從最後一步開始
  return `<p class="nth">第 ${n + 1} 步，共 ${GUIDE.length} 步</p><h2>${t}</h2><div class="geo">${body()}${n === 3 ? `<p class="else">還是不行，到「設定 → 隱私權與安全性 → 定位服務」，確認有打開，「Safari 網站」選「使用 App 期間」。急著找車站就先用：</p><p class="alt"><a href="${esc(safari())}">用 Safari 找最近的站</a><a href="https://www.google.com/maps/search/?api=1&query=%E9%A7%85" target="_blank" rel="noopener">用 Google 地圖找車站</a></p>` : ''}</div><div class="turn">${n ? `<button type="button" data-act="geo" data-n="${n - 1}">上一步</button>` : ''}<button type="button" class="on" data-act="${n < 3 ? 'geo' : 'georetry'}" data-n="${n + 1}">${n < 3 ? '下一步' : '再試一次'}</button></div>`;
}
export async function eta(id, a, b) {
  const d = (await load())[id], walk = Math.max(1, Math.round(foot(far(a, b)))), by = ll => d.st.map((s, i) => [far(s.g, ll), i]).filter(q => q[0] < 1.8 && timed(d).has(q[1])).sort((x, y) => x[0] - y[0]).slice(0, 4); let best = null;
  for (const [ka, i] of by(a)) { const r = solve(d, i); for (const [kb, j] of by(b)) { if (i === j || Number.isNaN(r.min[j])) continue; const t = foot(ka) + foot(kb) + r.min[j] + 4; if (!best || t < best.t) best = { t, i, j }; } } // 4 分是進站和等車
  if (!best || walk <= best.t + 3) return walk < 90 ? { how: '走路', min: walk } : null;
  return { how: `從${d.st[best.i].n}搭到${d.st[best.j].n}，含走路`, min: Math.round(best.t) };
}
export function cars() { // 站在乘客的角度：這台車刷卡就能搭，還是要多買一張
  return `<h2>刷 Suica 能搭哪些車</h2><p>上車前看月台螢幕的「種別」。一般車刷卡就好；JR 寫「特急」要多買一張券；新幹線不能只刷 Suica。</p>
  <dl class="cars">
  <dt class="ok">只刷 Suica 就能搭</dt><dd><b>JR</b>普通（各停）每站都停，快速停得少一點，新快速停最少、最快。三種車資一樣，不用加錢。關空快速也是。</dd><dd><b>地鐵、路面電車</b>全部都可以，高知除外，看下面。</dd><dd><b>私鐵</b>普通、準急、急行、快速急行都不用加錢。阪急、阪神、山陽、京阪的「特急」也不用。</dd>
  <dt class="plus">刷 Suica，再多買一張</dt><dd><b>特急券</b>JR 特急（例如往關西機場的 Haruka）、南海 Rapi:t、近鐵特急。車資刷 Suica，特急券在售票機或櫃台另外買。</dd><dd><b>指定座位</b>有些一般車掛了一節要付費的車廂，例如新快速的 A Seat、京阪 Premium Car、阪急 PRiVACE、往高松的 Marine Liner 1 號車。坐別節車廂就不用買。</dd>
  <dt class="no">不能只刷 Suica</dt><dd><b>新幹線</b>要買車票和特急券，或用 smartEX 訂票再綁 Suica 進站。</dd><dd><b>JR 長途</b>一趟超過 200 公里原則上不能刷，例如神戶到高松。買一張從頭到尾的車票，中途不要刷卡進出。</dd>
  <dt>四國要特別小心</dt><dd><b>高松</b>琴電全線可以。JR 只有高松到多度津各站、善通寺、琴平、栗林公園北口、栗林、屋島可以，其他站（例如志度、金藏寺）不行。</dd><dd><b>松山</b>伊予鐵的市內電車和郊外電車可以，JR 不行。市內電車刷 Suica 一趟 230 圓，付現金是 250 圓。</dd><dd><b>高知</b>JR 和路面電車都不行，付現金，看下面。</dd><dd><b>要另外辦卡嗎</b>不用。當地的 IruCa 和ですか都只能在當地用，短期旅行用 Suica 加現金就夠。</dd>
  <dt id="cash">付現金怎麼搭</dt><dd><b>高知路面電車</b>市區不管坐幾站都是 230 圓。<ol><li>從後門上車，機器有吐整理券就抽一張。</li><li>快到站時按下車鈴，沒人按可能不停。</li><li>走到前門，把 230 圓和整理券投進司機旁邊的箱子。</li></ol></dd><dd><b>高知一日券</b>市區版 500 圓，車上就能買，一天搭三趟以上比較划算。下車時給司機看日期那面。</dd><dd><b>JR 小站（沒有站員）</b>整理券上的號碼代表你從哪一站上車。<ol><li>上車時抽一張整理券。</li><li>看車廂最前面的螢幕，你的號碼下面就是車資。</li><li>下車時把錢和整理券投進司機旁邊的箱子。</li></ol>大站有售票機，先買好票就不用這樣做。</dd><dd><b>零錢</b>箱子通常不找錢。千圓鈔先在車上的兌幣機換開，趁停車時換。</dd>
  <dt>不要上錯車</dt><dd><b>先看種別</b>快車可能不停你要去的站。沒把握就搭「普通」，每站都停。</dd><dd><b>再看行先</b>那是終點站，確認方向對。同一個月台會來不同方向或不同種類的車。</dd><dd><b>往關西機場</b>關空快速和紀州路快速常連在一起開，到日根野才分開。上車前看車廂外寫的是不是「関西空港」。</dd><dd><b>從關西機場出來</b>關空快速過了天王寺會直接開進大阪環狀線，所以車上常寫「大阪環状線」。要去堺東，在三国ヶ丘下車，換南海高野線往難波，下一站就是。</dd>
  <dt>刷卡</dt><dd><b>一人一張</b>進站和出站要用同一張。餘額不夠，出站前在補票機加值。琴電車站的加值機只能加 IruCa，去高松前先加好，或在便利商店加。</dd><dd><b>刷進去卻出不來</b>到了不收卡的站，找站員或司機付現金，再請他告訴你怎麼取消進站紀錄。</dd></dl>
  <p class="hint">2026 年 12 月 28 日查的，以車站公告為準。參考 <a href="https://www.jr-odekake.net/icoca/area/" target="_blank" rel="noopener">JR 西日本 ICOCA 使用範圍</a>、<a href="https://tetsudo-ch.com/9330028.html" target="_blank" rel="noopener">JR 四國導入車站</a>、<a href="https://trafficnews.jp/post/131207" target="_blank" rel="noopener">伊予鐵</a>、<a href="https://trafficnews.jp/post/79509" target="_blank" rel="noopener">琴電</a>、<a href="https://transit-mall.com/blog/181112_tosaden/" target="_blank" rel="noopener">高知路面電車</a>、<a href="https://www.tosaden.co.jp/train/oneday.php" target="_blank" rel="noopener">高知一日券</a>。高知的 230 圓是 2024 到 2025 年的資料，上車再看一次標示。</p>`;
}
export function note() {
  const d = data[city], est = d.lines.filter(l => l.est).map(l => l.name);
  return `<h2>時間怎麼算的</h2><p>圖保留方向、相對位置和路線交叉，站距不照比例。真正走不走得到，看點站後的「走路可到」。</p>${d.st.some(s => s.k) ? '<p>路線名稱後面的編號（例如 M20）是站號，和車站看板上的一樣。</p>' : ''}<p>主要車站之間用時刻表上實際的發車和到站時間，中間的小站按距離分配，會有一兩分鐘的誤差。</p><p>轉一次車加 ${CHANGE} 分，站外走路轉車另外算。沒有算等車的時間，郊外的車有些 15 到 30 分才一班。</p>${d.lines.some(l => l.id === 'HA') ? '<p>往機場的南海空港急行、JR 關空快速，還有往神戶的阪神快速急行，只畫這班車有停的站，中間的小站沒畫。</p>' : ''}${d.lines.some(l => l.id === 'KJ') ? '<p>JR 神戶線的小站用每站停的普通車算；三之宮、神戶、明石之間會用新快速算。</p>' : ''}${d.st.some((_, i) => !timed(d).has(i)) ? '<p>小一號的站是班次比較少的線，只畫位置，不寫分鐘。</p>' : ''}${est.length ? `<p>${esc(est.join('、'))}查不到完整時刻，是按距離和同類路線的速度估的。</p>` : ''}<p>「離我最近的站」用直線距離比，走路時間是估的。距離算到車站正中央，大站的出口可能差一兩百公尺；在地下收不到衛星訊號，也會再偏一些。位置只在這支手機上算，不會存起來，也不會傳給對方。離最近的車站超過 ${RANGE} 公里，按鈕會先收起來。</p><p class="hint">時刻參考 JR 西日本、NAVITIME、ジョルダン、駅探；車站資料來自 <a href="https://github.com/Seo-4d696b75/station_database" target="_blank" rel="noopener">station_database</a>（CC BY-SA 4.0）。</p>`;
}
function fold(v) { // 收起來只留站名，地圖才看得清楚；記在這支手機，下次開一樣
  el.classList.toggle('folded', v); $('.fold').setAttribute('aria-expanded', !v); $('.fold span').textContent = v ? '展開' : '收起'; try { localStorage.setItem('railfold', v ? 1 : ''); } catch { /* 存不了就只記這次 */ }
  if (data && to !== null) route(); // 地圖變大了，路線跟著放大
}
function swipe(info) { // 整塊都能上下滑，左右滑留給車站那一排
  let from = null, slid = false; info.addEventListener('pointerdown', e => { slid = false; from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; });
  info.addEventListener('pointermove', e => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (Math.abs(dy) > 26 && Math.abs(dy) > Math.abs(dx) * 1.4) { from = null; slid = true; fold(dy > 0); } });
  for (const k of ['pointerup', 'pointercancel']) info.addEventListener(k, () => { from = null; }); info.addEventListener('click', e => { if (slid) { slid = false; e.stopPropagation(); e.preventDefault(); } }, true); // 滑完放手不要變成按到按鈕
}
function gestures(svg) {
  const pts = new Map(); let moved = 0, gap = 0, v = [0, 0], then = 0, glide = 0;
  const xy = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  svg.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); cancelAnimationFrame(glide); if (e.isPrimary) pts.clear(); // 第一根手指按下就重新算，不留上一次沒放乾淨的
    try { svg.setPointerCapture(e.pointerId); } catch { /* 手指已經離開 */ } if (!pts.size) moved = 0; pts.set(e.pointerId, xy(e)); v = [0, 0]; then = e.timeStamp; if (pts.size === 2) { gap = spread(); moved = 99; }
  });
  svg.addEventListener('pointermove', e => { const was = pts.get(e.pointerId); if (!was) return; if (e.pointerType === 'mouse' && !e.buttons) return up(e); const now = xy(e), dx = now[0] - was[0], dy = now[1] - was[1]; pts.set(e.pointerId, now);
    if (pts.size === 1) { moved += Math.hypot(dx, dy); if (moved > 7) { box.x += dx; box.y += dy; clamp(); place(); const dt = Math.max(1, e.timeStamp - then); v = [v[0] * 0.6 + dx / dt * 0.4, v[1] * 0.6 + dy / dt * 0.4]; } then = e.timeStamp; }
    else if (pts.size === 2) { const [a, b] = [...pts.values()], g = spread(); box.x += dx / 2; box.y += dy / 2; zoom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g / (gap || g)); gap = g; } });
  function up(e) {
    if (!pts.delete(e.pointerId)) return; if (pts.size) { gap = 0; v = [0, 0]; return; }
    if (moved > 7) { if (e.timeStamp - then < 60 && Math.hypot(...v) > 0.15 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { let t0 = performance.now(); const fast = Math.min(1, 1.2 / Math.hypot(...v)); v = v.map(x => x * fast); const step = t => { const dt = Math.min(40, Math.max(0, t - t0)); t0 = t; box.x += v[0] * dt; box.y += v[1] * dt; const f = Math.exp(-dt / 220); v = [v[0] * f, v[1] * f]; clamp(); place(); if (Math.hypot(...v) > 0.02 && !pts.size) glide = requestAnimationFrame(step); }; glide = requestAnimationFrame(step); } return; }
    if (e.type !== 'pointerup') return; const [x, y] = xy(e), q = [(x - box.x) / box.k, (y - box.y) / box.k]; let m = 26 / Math.min(1, box.k), hit = null; // 手指粗，找最近的站
    data[city].st.forEach((s, i) => { { const z = area(s), l = Math.hypot(Math.max(z[0] - q[0], 0, q[0] - z[2]), Math.max(z[1] - q[1], 0, q[1] - z[3])); if (l < m) { m = l; hit = i; } } const w = Math.max(...(s.s || [s.n]).map(z => z.length)) * 11, a = s.t[2] === 'start' ? 0 : s.t[2] === 'end' ? w : w / 2; if (q[0] > s.t[0] - a - 4 && q[0] < s.t[0] - a + w + 4 && Math.abs(q[1] - s.t[1]) < 9 && m > 9) { m = 9; hit = i; } }); if (hit !== null && hit !== from) { from = hit; to = null; paint(); }
  }
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(k, up); addEventListener('blur', () => pts.clear()); svg.addEventListener('dragstart', e => e.preventDefault());
  svg.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = xy(e); if (e.ctrlKey || !e.deltaX && Math.abs(e.deltaY) >= 1) zoom(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022))); else { box.x -= e.deltaX; box.y -= e.deltaY; clamp(); place(); } }, { passive: false });
}
export async function show(page, c) { // 換頁或同步重畫都不重建，圖停在原來的位置
  ctx = c; if (el && el.parentElement === page) { if (data) paint(); return; }
  if (!el) {
    el = document.createElement('div'); el.className = 'rail'; el.innerHTML = `<div class="cities" role="group" aria-label="城市"></div><div class="firms" role="group" aria-label="鐵路公司"></div><svg xmlns="${NS}" role="img" aria-label="鐵道路線圖"></svg><div class="float"><button type="button" class="locate" aria-label="離我最近的站"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg><span>離我最近的站</span></button></div><div class="info"><button type="button" class="fold"><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M4 3l8 6 8-6"/></svg><span></span></button><p class="here" role="status" hidden></p><p class="who"></p><p class="home"></p><p class="out"></p><p class="out near"></p><div class="spots"></div><p class="trip"></p><div class="asks"><button type="button" class="why" data-act="cars">刷 Suica 能搭哪些車</button><button type="button" class="why" data-act="railnote">時間怎麼算的</button></div></div>`;
    gestures($('svg')); swipe($('.info')); { let v = ''; try { v = localStorage.getItem('railfold'); } catch { /* 讀不到就先展開 */ } fold(!!v); } el.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.classList.contains('fold')) fold(!el.classList.contains('folded')); else if (b?.classList.contains('locate')) locate(true); else if (b?.dataset.c) open(b.dataset.c); else if (b?.dataset.firm) { firm = firm === b.dataset.firm ? null : b.dataset.firm; to = null; route(); } else if (b?.dataset.to) { firm = null; to = +b.dataset.to === to ? null : +b.dataset.to; route(); } }); new ResizeObserver(() => { if (data && city && el.isConnected) { clamp(); place(); } }).observe($('svg'));
  }
  page.replaceChildren(el); if (!data) try { await load(); } catch { $('.trip').textContent = '路線圖還沒下載好，連上網路再開一次。'; return; }
  if (!$('.cities').children.length) $('.cities').innerHTML = Object.entries(data).map(([id, d]) => `<button type="button" data-c="${id}">${d.name}</button>`).join('');
  if (el.isConnected) { open(city || c.city); recheck(); }
}
