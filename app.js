import * as P from './place.js';
import { LANDMARKS, PHOTOS } from './landmarks.js';
import * as M from './map.js';
import * as S from './store.js';
import * as W from './weather.js';
import * as Snow from './snow.js';
import * as Rail from './rail.js';
import PhotoSwipe from './vendor/photoswipe.esm.min.js';
import confetti from './vendor/confetti.js';
import './vendor/number-flow.js';
/* iPhone 桌面 App 剛開時，系統回報的畫面高度會少掉狀態列那一段，底下就空一條。量出差多少，讓畫面補到底 */
const fillGap = () => {
  const p = document.createElement('i'); p.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)'; document.body.append(p); const top = p.offsetHeight; p.remove();
  const tall = innerHeight > innerWidth ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height), gap = navigator.standalone && top ? tall - innerHeight : 0; document.documentElement.style.setProperty('--gap', (gap > 0 && gap < 100 ? gap : 0) + 'px');
};
fillGap(); addEventListener('resize', fillGap); const fullH = () => document.querySelector('#map').clientHeight;

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// 金額顯示：'' 照付款時的幣別，'TWD' 全部台幣，'JPY' 全部日圓；只記在這支手機
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) || '' : localStorage.setItem(k, v); } catch { return ''; } };
const rawYen = n => '¥' + Math.round(n).toLocaleString(), rawNtd = n => 'NT$' + Math.round(n).toLocaleString();
const yen = n => ls('showcur') === 'TWD' ? rawNtd(n * rate()) : rawYen(n), ntd = n => ls('showcur') === 'JPY' ? rawYen(n / rate()) : rawNtd(n);
const priced = s => ls('showcur') === 'TWD' ? String(s ?? '').replace(/¥([\d,]+)/g, (_, n) => yen(+n.replace(/,/g, ''))) : s; // 說明文字裡的票價
// 刷卡是台幣就原樣記下來：twd.v 是台幣金額，twd.c 是當時換算的日圓；日圓後來被改過，台幣那筆就不算數
const paidTwd = it => it.twd && it.twd.c === it.cost ? it.twd.v : null, cash = (it, c) => paidTwd(it) != null ? ntd(paidTwd(it)) : yen(c);
// 一個人先付兩人份：payer 記是誰，cost 和 twd 一律存每人的份，畫面上才換成兩人一共
const pair = it => it.payer === 'a' || it.payer === 'b', costSay = p => p === 'a' || p === 'b' ? '花了多少（兩人一共）' : '花了多少（每人）';
const costBox = (it, hint = '可以不填') => { const t = paidTwd(it), has = it.cost != null && it.cost !== '', cur = t != null ? 'TWD' : has ? 'JPY' : ls('paycur') || 'JPY', v = t ?? (has ? +it.cost : null); return `<label><span class="cl">${costSay(it.payer)}</span><span class="money"><input name="cost" inputmode="decimal" placeholder="${hint}" value="${v == null ? '' : v * (pair(it) ? 2 : 1)}"><select name="cur" aria-label="幣別"><option value="JPY">日圓</option><option value="TWD" ${cur === 'TWD' ? 'selected' : ''}>台幣</option></select></span></label>`; };
const payBox = it => { const now = it.payer || (it.cost ? '' : 'each'); return `<div class="payer"><h3>誰付的</h3><div class="types three">${[['each', '各付各的'], ['a', nameOf('a') + '先付'], ['b', nameOf('b') + '先付']].map(([k, v]) => `<label><input type="radio" name="payer" value="${k}" ${k === now ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div></div>`; };
const costOf = f => { const all = num(f.get('cost')), cur = f.get('cur'), payer = f.get('payer') || null; if (!all) return { cost: all, twd: null, payer: null }; const v = pair({ payer }) ? all / 2 : all; ls('paycur', cur); if (cur !== 'TWD') return { cost: v, twd: null, payer }; const c = Math.round(v / rate()); return { cost: c, twd: { v, c }, payer }; };
const mapsLink = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
// 只給座標，Google 只會顯示一個點；用店名查、限定在座標附近，才有店家資料，也不會跑到別家分店
const mapsStop = it => { const same = it.ll && it.q && S.items().find(x => x.place && x.title === it.q), name = (same && spot(same.place)?.ja) || it.q || (it.ll ? '' : spot(it.place)?.ja || it.title); if (!it.ll) return mapsLink(name); const at = `${it.ll[1]},${it.ll[0]}`; return name && name !== '地圖上的位置' ? `https://www.google.com/maps/search/${encodeURIComponent(name)}/@${at},17z` : mapsLink(at); };
const MODES = { train: '電車', bus: '巴士', car: '開車', ferry: '渡輪', walk: '走路', plane: '飛機' };
const TYPES = { eat: '吃', see: '逛景點', shop: '購物', spa: '泡湯', rest: '休息', etc: '其他' };
const ICON = {
  eat: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7h3v11"/>', see: '<path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6"/>',
  shop: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>', spa: '<path d="M4 14a8 5 0 0 0 16 0M8 10c-2-2 1-3 0-6M12 10c-2-2 1-3 0-6M16 10c-2-2 1-3 0-6"/>',
  rest: '<path d="M3 18v-9M3 14h18v4M21 14v-1a3 3 0 0 0-3-3H9v4"/>', etc: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2"/>',
  train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l1.500-4M15 21l-1.500-4M9 14h.01M15 14h.01"/>', bus: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="M4 12h16M8 17v2M16 17v2"/>',
  car: '<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2"/>', ferry: '<path d="M4 14h16l-2 5H6zM7 14V9h10v5M12 9V5M3 21c2 0 2-1 4-1s2 1 5 1 3-1 5-1 2 1 4 1"/>',
  walk: '<circle cx="13" cy="4" r="1.500"/><path d="M9 21l3-7-2-3 2-4 3 3 3 1M12 14l3 7"/>', plane: '<path d="M21 4L3 11l6 3 3 6 9-16zM9 14l5-4"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

let trip, view = { level: 'region', city: null, day: null }, tab = 'map', snap = 'half', cloudText = '', urls = {}, tour = null;
const dayOf = n => trip.days.find(d => d.n === n), cityOf = id => trip.cities.find(c => c.id === id);
const md = d => d.date.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
const spot = id => trip.places[id] || trip.stays.find(s => s.id === id) || trip.foods.find(f => f.id === id);
const llOf = it => it.ll || spot(it.place)?.ll;
const typeOf = it => it.type || (/^f/.test(it.place || '') ? 'eat' : /^s\d/.test(it.place || '') ? 'rest' : ['arima', 'dogo'].includes(it.place) && !/散步/.test(it.title) ? 'spa' : ['kuromon', 'hirome', 'sunday'].includes(it.place) ? 'eat' : ['shinsai'].includes(it.place) ? 'shop' : ['nissan', 'kcz'].includes(it.place) ? 'etc' : /晚餐|午餐|早餐|蕎麥/.test(it.title) ? 'eat' : 'see');
const srcOf = it => it.kind === 'leg' ? (it.pick === 'own' || it.mine ? 'me' : it.src || 'ai') : it.src || (it.mine ? 'me' : 'ai');
const byTag = it => it.by ? `<i class="src me">${esc(nameOf(it.by))}加的</i>` : tag(srcOf(it));
const tag = s => `<i class="src ${s}">${s === 'me' ? '自己找的' : 'Claude 找的'}</i>`;
const chosen = it => it.pick === 'own' ? { name: it.ownName || '自訂方式', mode: it.ownMode || 'train', dur: it.ownDur || '', cost: null } : it.options.find(o => o.id === it.pick) || it.options.find(o => o.rec) || it.options[0];
const legCost = it => it.cost != null && it.cost !== '' ? +it.cost : chosen(it)?.cost;
const rate = () => +(S.list('set').find(x => x.id === 'set_rate')?.v || trip.budget.rate);
const stopsOf = n => S.items(n).filter(x => x.kind === 'stop' && llOf(x)).map(x => ({ id: x.id, title: x.title, ll: llOf(x), me: srcOf(x) === 'me' }));

/* ---- 票券：同一間住宿、同一次租車共用一組 ---- */
const refOf = it => it.place === 'nissan' && /取車|還車/.test(it.title) ? 'nissan' : /^s\d$/.test(it.place || '') && /飯店|民宿|入住/.test(it.title) ? it.place : it.id;
const tickets = ref => S.list('ticket').filter(t => t.ref === ref);
const ticketStrip = ref => `<div class="tickets"><h3>票券與訂單截圖</h3><div class="strip">${tickets(ref).map(t => `<button type="button" data-photo="${t.id}"><img data-blob="${t.id}" alt="${esc(t.cap || '票券')}"></button>`).join('')}<button type="button" class="addphoto" data-act="pick" data-ref="${ref}">加截圖</button></div></div>`;
const bookings = () => { // 訂好的東西先列出來，旁邊看得到放了沒
  const l = [{ ref: 'l1', name: '去程機票' }, ...trip.stays.map(s => ({ ref: s.id, name: s.name })), { ref: 'nissan', name: '四國租車' }, { ref: 'l19', name: '回程機票' }], known = new Set(l.map(x => x.ref));
  for (const t of S.list('ticket')) if (!known.has(t.ref)) { known.add(t.ref); const it = S.items().find(x => x.id === t.ref); if (it) l.push({ ref: t.ref, name: it.title }); }
  return l.map(x => ({ ...x, list: tickets(x.ref) }));
};
const ticketList = () => { const l = bookings(), have = l.filter(x => x.list.length).length; return `<details class="more tkbox"><summary>票券<span>${have} / ${l.length} 已放</span></summary><ul>${l.map(x => `<li><b>${esc(x.name)}</b>${x.list.length ? `<button type="button" data-photo="${x.list[0].id}">打開${x.list.length > 1 ? ` ${x.list.length} 張` : ''}</button>` : ''}<button type="button" data-act="pick" data-ref="${x.ref}">加截圖</button></li>`).join('')}</ul></details>`; };

/* ---- 行程照片：兩個人各一欄，同一個地方拍的可以比較 ---- */
const shots = id => S.list('photo').filter(p => p.item === id).sort((x, y) => (x.ts || 0) - (y.ts || 0)), whose = (l, k) => l.filter(p => (p.by || 'a') === k);
function duo(id) {
  const l = shots(id), it = S.items().find(x => x.id === id), me = meIs() || 'a';
  return `<div class="duo" data-item="${id}"><h3>照片</h3><div class="cols">${['a', 'b'].map(k => `<div><b>${esc(nameOf(k))}</b>${whose(l, k).map(p => `<button type="button" data-photo="${p.id}"><img data-blob="${p.id}" alt="${esc(nameOf(k))}拍的${esc(it.title)}"></button>`).join('')}${k === me ? `<button type="button" class="addphoto" data-act="pick" data-day="${it.day}" data-item="${id}">加照片</button>` : whose(l, k).length ? '' : '<p>還沒有照片</p>'}</div>`).join('')}</div>${whose(l, 'a').length && whose(l, 'b').length ? `<button type="button" class="addbtn" data-act="compare" data-id="${id}">放大比較</button>` : ''}</div>`;
}
function compareDlg(id) {
  const l = shots(id), it = S.items().find(x => x.id === id);
  openDlg(`<h2>${esc(it.title)}</h2><div class="vs">${['a', 'b'].map(k => `<section><b>${esc(nameOf(k))}</b><div>${whose(l, k).map(p => `<img data-blob="${p.id}" alt="${esc(nameOf(k))}拍的">`).join('')}</div></section>`).join('')}</div>`); dlg.classList.add('tall'); dlg.back = null;
}

/* ---- 現在與下一步 ---- */
const fake = new URLSearchParams(location.search).get('now'), t00 = Date.now(), clock = () => fake ? Date.parse(fake) + Date.now() - t00 : Date.now(); // ?now=2027-01-03T10:00+09:00 可預覽當天畫面
const todayStr = () => new Date(clock()).toLocaleDateString('sv', { timeZone: 'Asia/Tokyo' });
const whenOf = it => { const m = /^(\d+)\/(\d+) (.+)/.exec(it.time); return Date.parse(m ? `${trip.days[0].date.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}T${m[3]}+08:00` : `${dayOf(it.day).date}T${it.time.padStart(5, '0')}${it.id === 'l1' ? '+08:00' : '+09:00'}`); };
const nextItem = () => S.items().filter(x => whenOf(x) > clock()).sort((x, y) => whenOf(x) - whenOf(y))[0];
const until = ms => { const m = Math.max(1, Math.round(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? `${d} 天${h ? ` ${h} 小時` : ''}後` : h ? `${h} 小時${m % 60 ? ` ${m % 60} 分` : ''}後` : `${m} 分鐘後`; };
const goTo = it => it.nav || (it.kind === 'stop' ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(it.ll ? [it.ll[1], it.ll[0]].join(',') : spot(it.place)?.ja || it.q || it.title) : '');
function nextCard() {
  const it = nextItem(); if (!it) return '<section class="next"><p>旅程結束了</p><h2>歡迎回家</h2></section>';
  const o = it.kind === 'leg' ? chosen(it) : null, nav = goTo(it), tk = tickets(refOf(it))[0];
  return `<section class="next"><p>下一步，${until(whenOf(it) - clock())}</p><h2>${esc(it.title)}</h2><p>${it.time.includes('/') ? '' : md(dayOf(it.day)) + ' '}${esc(it.time)}${o ? `，${esc(o.name)}` : ''}</p><div class="cta">${nav ? `<a class="in" href="${nav}" target="_blank" rel="noopener">導航</a>` : ''}<button type="button" data-${it.kind === 'leg' ? 'leg' : 'stop'}="${it.id}">看細節</button></div><div class="acts">${tk ? `<button type="button" data-photo="${tk.id}">打開票券</button>` : ''}<button type="button" data-act="shift" data-id="${it.id}">調整時間</button></div></section>`;
}
const todos = () => { const n = trip.days.find(d => d.date >= todayStr())?.n || 9, before = clock() < whenOf(trip.items[0]); return trip.alerts.map((x, i) => ({ ...x, id: 'todo_' + i })).filter(x => !(x.end && todayStr() > x.end) && (before || (x.day >= n && x.day <= n + 1)) && !S.list('todo').find(r => r.id === x.id)?.done); };

/* ---- 誰付的錢：a、b 兩個人，名字會同步，「我是誰」只記在這支手機 ---- */
const setv = id => S.list('set').find(x => x.id === 'set_' + id)?.v, nameOf = k => setv('n' + k) || trip.people?.[k] || (k === 'a' ? '第一人' : '第二人'), named = () => !!(setv('na') || trip.people);
const VER = 75; // 和 sw.js 的 shell-v 一起加
const meIs = () => { try { return localStorage.getItem('me'); } catch { return null; } }, meSet = k => { try { localStorage.setItem('me', k); S.setWho(k); } catch { /* 無痕模式 */ } }, otherOf = k => k === 'a' ? 'b' : 'a';
const forOf = e => e.for || (e.split ? 'both' : e.paid || 'own');
function settle() { // net：b 欠 a 多少台幣
  let net = 0, blank = 0, paid = { a: 0, b: 0 };
  for (const e of S.list('expense')) {
    if (e.paid === 'each') continue; // 各付各的，金額是每人的份，沒有誰欠誰
    if (!e.paid) { blank++; continue; } const v = e.cur === 'TWD' ? +e.amount : e.amount * rate(), f = forOf(e), owed = f === 'both' ? v / 2 : f === 'part' ? v * partOf(e, otherOf(e.paid)) : f === e.paid || f === 'own' ? 0 : v;
    if (e.cat !== 'settle') paid[e.paid] += v; net += e.paid === 'a' ? owed : -owed;
  }
  for (const it of S.items()) { if (!+it.cost) continue; const v = paidTwd(it) ?? it.cost * rate(); if (pair(it)) { paid[it.payer] += v * 2; net += it.payer === 'a' ? v : -v; } else if (!it.payer) blank++; }
  return { net: Math.round(net), blank, paid };
}

const partOf = (e, k) => k ? (+e.share?.[k] || 0) / e.amount : .5; // 分開填：share 記兩個人各多少，加起來等於 amount
let look = null; // 預算頁正在看誰的帳，離開就回到自己的
const shareOf = (e, me = meIs()) => { const f = forOf(e); return e.cat === 'settle' || f === 'each' ? 1 : f === 'both' ? .5 : f === 'part' ? partOf(e, me) : f !== 'own' && me && f !== me ? 0 : 1; }; // 這筆有多少算我的

// 對方記的帳沒出現時，先看得出來是不是還沒同步
const hm = t => `${new Date(t).toDateString() === new Date().toDateString() ? '' : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()} `}${new Date(t).toTimeString().slice(0, 5)}`;
const syncLine = () => { const { on, at, msg } = S.syncState, me = meIs(), wait = S.pending(), them = me && S.seenAt(otherOf(me)); return on ? `<div class="synced"><p>${esc(at ? `${msg}，${hm(at)}` : '同步中')}${wait ? `，還有 ${wait} 筆沒傳出去` : ''}${me && named() ? `<br>${esc(nameOf(otherOf(me)))}的手機${them ? `上次同步 ${hm(them)}` : '還沒更新到新版'}` : ''}</p><button type="button" data-act="syncnow">立刻同步</button></div>` : ''; };

/* 記帳的一行：預算頁和分類明細共用 */
function entries(me) {
  const money = (e, k) => e.cur === 'TWD' ? ntd(e.amount * k) : yen(e.amount * k), by = k => k ? `${esc(nameOf(k))}付` : '誰付的？', both = v => `，兩人一共 ${v}`;
  const line = e => { const f = forOf(e), k = shareOf(e, me); return `<li><button type="button" class="row" data-exp="${e.id}"><span><b>${esc(e.title)}</b> <em>${e.cat === 'settle' ? `${esc(nameOf(e.paid))}還${esc(nameOf(e.for))}` : f === 'each' ? '各付各的' : by(e.paid) + (f === 'both' || f === 'part' ? both(money(e, 1)) : f === 'own' ? '' : `，算${esc(nameOf(f))}`)}</em></span><strong>${money(e, k)}</strong></button></li>`; };
  const row = it => `<li><button type="button" class="row" data-${it.kind === 'leg' ? 'leg' : 'stop'}="${it.id}"><span><b>${esc(it.title)}</b> <em>${pair(it) ? by(it.payer) + both(cash({ ...it, twd: paidTwd(it) != null && { v: paidTwd(it) * 2, c: it.cost } }, paidTwd(it) != null ? it.cost : it.cost * 2)) : it.payer ? '各付各的' : by()}</em></span><strong>${cash(it, it.cost)}</strong></button></li>`;
  return { line, row };
}
const catOf = it => it.kind === 'leg' ? 'move' : typeOf(it) === 'eat' ? 'eat' : 'fun', worth = (e, me) => (e.cur === 'TWD' ? +e.amount : e.amount * rate()) * shareOf(e, me), twdOf = it => paidTwd(it) ?? (+it.cost || 0) * rate();
/* ---- 預算（只算自己的份，新台幣） ---- */
function budget(me = meIs()) {
  const b = trip.budget, r = rate(), all = S.items(), ex = S.list('expense'), set = id => { const v = S.list('set').find(x => x.id === 'set_' + id)?.v; return v ? +v : null; };
  const byDay = Object.fromEntries(trip.days.map(d => [d.n, 0])), sum = { move: 0, eat: 0, fun: 0 };
  for (const it of all) {
    const v = twdOf(it); if (!v) continue; // 只算自己填的，方案上的票價只當參考
    sum[catOf(it)] += v; byDay[it.day] += v;
  }
  for (const e of ex) { if (e.cat === 'pre' || e.cat === 'settle') continue; const each = worth(e, me); sum[e.cat] += each; byDay[e.day] += each; }
  return { r, byDay, rows: [
    { id: 'flight', name: '機票', used: b.flight / 2, cap: b.flight / 2, paid: true },
    { id: 'stay', name: '住宿', used: b.stay / 2, cap: b.stay / 2, paid: true },
    { id: 'move', name: '交通', used: sum.move + b.car / 2, cap: b.transport / 2 },
    { id: 'eat', name: '吃喝', used: sum.eat, cap: set('eat') },
    { id: 'fun', name: '玩樂購物', used: sum.fun, cap: set('fun') } ] };
}
/* 數字滾動與進度條：從上次的值動到新的值 */
const lastNum = {}, roll = (id, v) => `<number-flow data-roll="${id}" data-v="${Math.round(inCur(v))}">${ntd(v)}</number-flow>`, inCur = v => ls('showcur') === 'JPY' ? v / rate() : v;
function animate(root) {
  for (const el of $$('[data-roll]', root)) { const k = el.dataset.roll, v = +el.dataset.v, from = lastNum[k] ?? 0; el.locales = 'en-US'; el.numberPrefix = ls('showcur') === 'JPY' ? '¥' : 'NT$'; el.update(from); requestAnimationFrame(() => el.update(v)); lastNum[k] = v; }
  for (const el of $$('.track', root)) { const k = 'bar' + el.closest('.gauge').dataset.g, p = el.dataset.p, from = lastNum[k] ?? 0, set = x => { $('i', el).style.width = x + '%'; $('u', el).style.left = x + '%'; }; set(from); void el.offsetWidth; requestAnimationFrame(() => set(p)); lastNum[k] = p; }
}
const party = () => confetti({ particleCount: 70, spread: 80, startVelocity: 34, origin: { y: 0.72 }, colors: ['#f1f5f7', '#bfe0ec', '#f27a62'], disableForReducedMotion: true, zIndex: 70 });
const gauge = x => `<div class="gauge ${x.cap && x.used > x.cap + 1 ? 'over' : ''}" data-g="${x.id}" data-act="cat" data-id="${x.id}"><b><button type="button" data-act="cat" data-id="${x.id}">${x.name}</button></b><span>${roll(x.id, x.used)}</span><em>${x.paid ? '已付清' : x.cap ? `/ ${Math.round(inCur(x.cap)).toLocaleString()}` : `<button type="button" data-act="cap" data-id="${x.id}">設預算</button>`}</em></div>`;

/* 點預算的一類，列出算進去的每一筆，加起來等於那一類的數字 */
let catBack = null; // 從明細點進某一筆，關掉後回到明細
function catDlg(id) {
  const me = look || meIs(), x = budget(me).rows.find(r => r.id === id), { line, row } = entries(me), b = trip.budget, fixed = (n, em, v) => `<li><span><b>${esc(n)}</b> <em>${esc(em)}</em></span><strong>${ntd(v)}</strong></li>`;
  const pre = id === 'flight' ? b.flights.map(f => fixed(f[0], `兩人一共 ${ntd(f[1])}`, f[1] / 2)) : id === 'stay' ? trip.stays.map(s => fixed(s.name, `${s.date}，兩人一共 ${ntd(s.twd)}`, s.twd / 2)) : id === 'move' ? [fixed('四國租車', `${trip.carDate}，兩人一共 ${ntd(b.car)}`, b.car / 2)] : [];
  const ex = S.list('expense').filter(e => e.cat === id && shareOf(e, me)), its = S.items().filter(it => +it.cost && catOf(it) === id), days = trip.days.map(d => ({ d, e: ex.filter(e => e.day === d.n), i: its.filter(it => it.day === d.n) })).filter(g => g.e.length || g.i.length).reverse(), n = ex.length + its.length + pre.length;
  openDlg(`<h2>${x.name}</h2><p>${me && named() ? `${esc(nameOf(me))}的份，` : ''}${n} 筆，一共 <b>${ntd(x.used)}</b>${x.paid || !x.cap ? '' : x.used > x.cap + 1 ? `，超出預算 ${ntd(x.used - x.cap)}` : `，預算還剩 ${ntd(x.cap - x.used)}`}</p><div class="exp catlist">${days.map(g => `<h4>${md(g.d)} 週${g.d.wd}<span>${ntd(g.e.reduce((a, e) => a + worth(e, me), 0) + g.i.reduce((a, it) => a + twdOf(it), 0))}</span></h4><ul>${g.e.map(line).join('')}${g.i.map(row).join('')}</ul>`).join('')}${pre.length ? `${days.length ? '<h4>出發前付的</h4>' : ''}<ul>${pre.join('')}</ul>` : ''}${n ? '' : '<p>還沒有記這一類的花費。</p>'}</div>`);
}
/* ---- 天氣 ---- */
const sky = k => `<img class="wi" src="vendor/weather/${k}.svg" alt="">`;
const chipWx = d => { const w = W.at(d.city, d.date); return w ? `<span class="wx" title="${w.word}">${sky(w.kind)}${w.max}°</span>` : ''; };
function wxDay(d) {
  const w = W.at(d.city, d.date); if (!w) return ''; const tips = W.advice(d);
  const line = `${sky(w.kind)}<b>${w.min}° 到 ${w.max}°</b><span>${w.word}，降雨 ${w.pop ?? 0}%</span>`;
  return tips.length ? `<details class="wxday"><summary>${line}<u>注意</u></summary><ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : `<div class="wxday"><div>${line}</div></div>`;
}
const wxNote = () => W.updated() ? `<p class="hint">天氣預報：<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>，${W.updated()} 更新。越後面的日子越不準，會自動更新。</p>` : '';
const pref = k => { try { return localStorage.getItem(k) !== 'off'; } catch { return true; } };

/* ---- 地圖底頁 ---- */
const dayChips = days => `<div class="days">${days.map(d => `<button type="button" data-day="${d.n}" ${view.day === d.n ? 'aria-current="date"' : ''}><b>${md(d)}</b><span>週${d.wd}</span>${chipWx(d)}</button>`).join('')}</div>`;
const tkMark = it => { const n = tickets(refOf(it)).length, p = shots(it.id).length; return (n ? `<i class="tk">票券 ${n}</i>` : '') + (p ? `<i class="tk">照片 ${p}</i>` : ''); };
const legRow = (it, cls = '') => { const o = chosen(it), c = legCost(it); return `<li class="leg ${o?.mode}${typeof cls === 'string' ? cls : ''}"><time>${timeTag(it.time)}</time><button type="button" data-leg="${it.id}">${icon(o?.mode || 'train')}<span><b>${esc(it.title)}</b><em>${esc([o?.name, o?.dur].filter(Boolean).join('，'))}</em>${srcOf(it) === 'me' ? byTag(it) : ''}${tkMark(it)}</span><strong>${c != null ? cash(it, c) : ''}<small>${it.pick ? '已選' : it.options.length > 1 ? '建議' : ''}</small></strong></button></li>`; };
const srcKey = list => { const me = list.filter(x => srcOf(x) === 'me').length; return `<p class="srckey"><span class="me">自己找的 ${me}</span><span class="ai">Claude 找的 ${list.length - me}</span>${list.length ? `<button type="button" data-act="shift" data-day="${list[0].day}">調整時間</button>` : ''}</p>`; };
function timeline(n) {
  const list = S.items(n), nx = nextItem()?.id, live = dayOf(n).date === todayStr(); let html = '';
  const st = it => live && whenOf(it) < clock() ? ' past' : it.id === nx ? ' nx' : '';
  list.forEach((it, i) => {
    if (i) html += `<li class="gap"><button type="button" data-act="insert" data-day="${n}" data-time="${between(list[i - 1].time, it.time)}" aria-label="在這裡插入行程"><span>＋</span></button></li>`;
    if (it.kind === 'leg') {
      html += legRow(it, st(it));
    } else {
      const p = spot(it.place);
      html += `<li class="stopr ${srcOf(it)}${st(it)}"><time>${esc(it.time)}</time><button type="button" data-stop="${it.id}"><span><b>${esc(it.title)}</b>${wayText(it)}${it.note ? `<em>${esc(priced(it.note))}</em>` : ''}${it.cost ? `<em>每人 ${cash(it, it.cost)}</em>` : ''}${srcOf(it) === 'me' ? byTag(it) : ''}${tkMark(it)}</span>${p?.img ? `<img src="${p.img.u}" alt="" loading="lazy" crossorigin="anonymous">` : `<span class="ti">${icon(typeOf(it))}</span>`}</button></li>`;
    }
  });
  return `${srcKey(list)}<ol class="line">${html}</ol><button type="button" class="addbtn" data-act="insert" data-day="${n}" data-time="${list.length ? between(list.at(-1).time, '23:00') : '10:00'}">新增行程</button>`;
}
const timeTag = t => esc(t).replace(/^(\S+\/\S+) /, '<small>$1</small>');
const toMin = t => { const m = /(\d{1,2}):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : 600; };
const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const between = (a, b) => { const x = /\//.test(a) ? 0 : toMin(a), y = Math.max(toMin(b), x + 30); return toTime(Math.min(1410, Math.round((x + y) / 60) * 30)); };

function photoStrip(n) {
  const ph = S.list('photo').filter(p => p.day === n);
  return `<div class="strip">${ph.map(p => `<button type="button" data-photo="${p.id}"><img data-blob="${p.id}" alt="${esc(p.cap || '旅行照片')}"></button>`).join('')}<button type="button" class="addphoto" data-act="pick" data-day="${n}">加照片</button></div>`;
}
function renderSheet() {
  const el = $('#sheet-body'), top = el.scrollTop, wasOpen = openOnes(el);
  if (view.level === 'region') {
    const l = todos(), today = todayStr();
    el.innerHTML = `${nextCard()}
      ${l.length ? `<h3>先處理</h3><ul class="todos">${l.map(x => `<li><input type="checkbox" data-todo="${x.id}" aria-label="完成：${esc(x.t)}"><details><summary>${esc(x.t)}</summary><p>${esc(x.b)}</p></details></li>`).join('')}</ul>` : ''}
      ${ticketList()}
      <h3>每天</h3><ol class="dlist">${trip.days.map(d => { const w = W.at(d.city, d.date); return `<li><button type="button" data-day="${d.n}" ${d.date === today ? 'aria-current="date"' : ''}><time>${md(d)}</time><b>${esc(d.title)}</b>${w ? `<span>${sky(w.kind)}${w.max}°</span>` : ''}</button></li>`; }).join('')}</ol>`;
  } else {
    const d = dayOf(view.day), c = cityOf(view.city);
    el.innerHTML = `${dayChips(view.wide ? trip.days : trip.days.filter(x => c.days.includes(x.n)))}<header><h2>${esc(d.title)}</h2></header>${wxDay(d)}${timeline(view.day)}${photoStrip(view.day)}`;
    Snow.setLevel(W.snowLevel(view.city, d.date));
  }
  reopen(el, wasOpen);
  el.scrollTop = top; fillBlobs(el); animate(el); $$('.days [aria-current]', el).forEach(x => { const p = x.parentElement; p.scrollLeft = x.offsetLeft - p.offsetLeft - (p.clientWidth - x.offsetWidth) / 2; });
}
async function fillBlobs(root) {
  for (const img of $$('img[data-blob]', root)) {
    const id = img.dataset.blob;
    if (!urls[id]) { const b = await S.blobGet(id); if (b) urls[id] = URL.createObjectURL(b); }
    if (urls[id]) img.src = urls[id];
  }
}
function setSnap(s) { snap = s; document.body.dataset.snap = s; }
const heightOf = { peek: () => 236, half: () => innerHeight * 0.52, full: () => innerHeight * 0.9 };
const syncPad = () => M.setPad(innerWidth >= 900 ? 0 : view.level === 'region' ? fullH() - $('#hero .when').getBoundingClientRect().top : heightOf[snap]() + 64);
let pickCity = null;
function hero(step) {
  const l = trip.cities; pickCity ??= l.find(c => c.id === trip.days.find(d => d.date === todayStr())?.city) || l[0];
  if (step) pickCity = l[(l.indexOf(pickCity) + step + l.length) % l.length];
  const c = pickCity, days = trip.days.filter(d => c.days.includes(d.n)), left = Math.ceil((whenOf(trip.items[1]) - clock()) / 864e5);
  $('#hero').innerHTML = `<p class="when">${c.nights}${left > 0 ? `，還有 ${left} 天出發` : ''}</p><div class="row"><h1>${c.name}</h1><div class="nav"><button type="button" data-act="prev" aria-label="上一個城市"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-act="next" aria-label="下一個城市"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></div><div class="hd" style="--rows:${Math.max(...l.map(x => x.days.length))}">${days.map(d => { const w = W.at(d.city, d.date); return `<span class="${w ? '' : 'nowx'}"><b>${md(d)}</b>${w ? sky(w.kind) + `<i>${w.min}° 到 ${w.max}°，${w.word}</i>` : `<i>${esc(d.title)}</i>`}</span>`; }).join('')}</div>
    <div class="cta"><button type="button" class="in" data-act="fly">飛進${c.name}</button><button type="button" class="ov" data-act="over">下一步</button></div>`;
  $('#hero').classList.add('ready'); M.point(c.id);
}
const over = v => { if (v) hush(); document.body.toggleAttribute('data-over', v); if (v) hud(); if (v) { setSnap('full'); renderSheet(); $('#sheet-body').scrollTop = 0; } };
function hud() {
  $('#back').hidden = view.level === 'region' && !document.body.hasAttribute('data-over'); $('#whole').hidden = view.level === 'region';
  $('#whole').textContent = view.whole ? '看城市' : '看當天全程'; $('#hud').hidden = tab !== 'map';
}
/* ---- 過場：廢話加冷知識 ---- */
const factNo = {}; let saying = 0, hush = () => {};
const nextFact = c => { const l = trip.facts[c]; factNo[c] = ((factNo[c] ?? Math.floor(Math.random() * l.length)) + 1) % l.length; return l[factNo[c]]; };
function say(quip, city, min = 5200) { // 回傳收尾函式；落地後多留一下讓人讀完
  if (document.body.classList.contains('airborne')) return async () => {}; // 飛機或車上已經有一句了
  const el = $('#load'), id = ++saying, f = nextFact(city), q = [...trip.quips[quip]].sort(() => Math.random() - 0.5); let i = 0;
  el.innerHTML = `<b></b><p>${esc(f.t)}</p>`; const b = $('b', el), turn = () => { b.textContent = q[i++ % q.length]; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; };
  hush(); turn(); el.classList.add('on'); document.body.classList.add('busy'); // busy：過場時地圖上不放其他字
  let gone; const over = new Promise(ok => { gone = ok; });
  const t = setInterval(turn, 1700), t0 = Date.now(), hide = () => { clearInterval(t); gone(); if (id === saying) { el.classList.remove('on'); document.body.classList.remove('busy'); M.tidy(); } }; hush = hide; el.onclick = hide;
  return () => { setTimeout(hide, Math.max(900, min - (Date.now() - t0))); return over; };
}

async function goRegion(first, stay) {
  if (!first && !goRegion.keep) hush(); goRegion.keep = false;
  view = { level: 'region', city: null, day: null }; document.body.dataset.level = 'region'; over(false); setSnap('peek'); hud(); hero(); syncPad(); renderSheet(); $('#sheet-body').scrollTop = 0;
  if (stay) return M.here('region', S.items()); await M.toRegion(S.items(), first);
}
const toNow = () => { const b = $('#sheet-body'), n = $('.nx', b); if (n && dayOf(view.day).date === todayStr()) b.scrollTop = n.offsetTop - b.offsetTop - 90; };
let arriving = Promise.resolve();
/* 換城市：兩個人開車沿路線過去；點一下畫面就跳過 */
let lastCity = null, rideArt;
const loadRide = () => rideArt ??= S.openSealed('images/ride.bin').then(async b => { const u = URL.createObjectURL(b); return await art(u) ? u : null; }).catch(() => { rideArt = undefined; return null; });
async function ride(from, to) {
  const u = !M.calm && await Promise.race([loadRide(), wait(900)]); if (!u) return false;
  const el = document.createElement('div'), q = trip.quips[to.id]; el.id = 'ride'; el.innerHTML = `<div><b></b></div><p>${esc(q[Math.floor(Math.random() * q.length)])}</p>`; const car = $('b', el); car.style.backgroundImage = `url(${u})`; document.body.append(el); document.body.classList.add('airborne');
  let cut = false; el.onclick = () => { cut = true; M.halt(); }; requestAnimationFrame(() => el.classList.add('on'));
  await M.drive(from.c, to.c, S.items(), yaw => { car.style.backgroundPositionY = `${Math.max(0, Math.min(12, Math.round((yaw + 14) / 4.5))) / 12 * 100}%`; }, () => cut);
  el.classList.remove('on'); setTimeout(() => el.remove(), 500); document.body.classList.remove('airborne'); return true;
}
async function goCity(id, day, stay) { // stay：使用者自己縮放到這裡，鏡頭不動
  if (document.body.classList.contains('airborne')) return; const from = !stay && lastCity && lastCity !== id && !tour ? cityOf(lastCity) : null; lastCity = id;
  over(false); pickCity = cityOf(id); if (view.city === id) hush();
  const c = cityOf(id), landed = view.city !== id && !from && !stay ? say(id, id) : null; view = { level: 'city', city: id, day: day || c.days[0] }; document.body.dataset.level = 'city'; if (!stay) setSnap('half'); syncPad(); hud(); renderSheet(); $('#sheet-body').scrollTop = 0;
  toNow();
  dispatchEvent(new CustomEvent('tour', { detail: 'city' }));
  if (stay) return M.here('city', S.items(view.day), stopsOf(view.day));
  if (from) { hush(); await ride(from, c); document.body.dataset.level = 'city'; if (view.city !== id || tab !== 'map') return; }
  await (arriving = M.toCity(c, S.items(view.day), stopsOf(view.day), from ? 1700 : 2500).then(() => M.quiet(2500)).then(() => landed?.()));
}
function goDay(n, wide) {
  hush(); over(false);
  const c = dayOf(n).city; pickCity = cityOf(c); lastCity = c; view = { level: 'day', city: c, day: n, wide: wide ?? view.wide ?? view.level === 'region', whole: true };
  document.body.dataset.level = 'day'; if (snap === 'peek') setSnap('half'); syncPad(); hud(); renderSheet(); $('#sheet-body').scrollTop = 0;
  toNow();
  dispatchEvent(new CustomEvent('tour', { detail: 'day' }));
  return M.toDay(S.items(n), stopsOf(n));
}

/* ---- 其他頁 ---- */
const credit = i => i ? `<small class="credit"><a href="${i.src}" target="_blank" rel="noopener">${esc(i.by)}，${esc(i.lic)}</a></small>` : '';
const aerial = ll => { // 住宿沒有可轉載的照片，用空拍圖標出建築位置
  const z = 18, n = 2 ** z, x = (ll[0] + 180) / 360 * n, r = ll[1] * Math.PI / 180, y = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n, X = Math.floor(x), Y = Math.floor(y); let h = '';
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) h += `<img src="https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${X + i}/${Y + j}.jpg" alt="" crossorigin="anonymous" loading="lazy" style="left:calc(50% + ${Math.round((X + i - x) * 256)}px);top:calc(50% + ${Math.round((Y + j - y) * 256)}px)">`;
  return `<div class="aerial">${h}<i></i></div>`;
};
const PAGES = {
  move() {
    return `<h2>交通</h2>` + trip.days.map(d => {
      const legs = S.items(d.n).filter(x => x.kind === 'leg'); if (!legs.length) return '';
      return `<h3>${md(d)} 週${d.wd}</h3><ol class="line flat">${legs.map(legRow).join('')}</ol>`;
    }).join('') + `<button type="button" class="addbtn" data-act="addleg">新增一段交通</button>`;
  },
  stay() {
    return `<h2>住宿</h2><p>兩人共 ${ntd(trip.budget.stay)}，每人每晚約 ${ntd(trip.budget.stay / 2 / 8)}。</p>` + trip.stays.map(s => {
      const own = S.list('photo').find(p => p.stay === s.id);
      return `<article class="stay">${own ? `<img class="cover" data-blob="${own.id}" alt="${esc(s.name)}">` : aerial(s.ll)}<div><h3>${esc(s.name)}</h3>${tag('me')}<p>${s.date}，${s.nights} 晚，兩人 ${ntd(s.twd)}</p><p>${esc(s.addr)}</p><ul>${s.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="acts"><a href="${mapsLink(s.ja)}" target="_blank" rel="noopener">Google 地圖與照片</a><button type="button" data-fly="${s.id}">飛到這裡</button><button type="button" data-act="pick" data-day="${s.day}" data-stay="${s.id}">換成自己的照片</button></div>${ticketStrip(s.id)}</div></article>`;
    }).join('') + `<h2>美食</h2><div class="foods">${trip.foods.map(f => `<article>${`<img src="${f.img.u}" alt="${esc(f.name)}" loading="lazy" crossorigin="anonymous">`}<h3>${esc(f.name)}</h3>${tag('ai')}<p>${esc(f.desc)}</p>${f.gen ? '<small class="credit">示意照片</small>' : ''}${credit(f.img)}<div class="acts"><a href="${mapsLink(f.ja)}" target="_blank" rel="noopener">Google 地圖</a><button type="button" data-fly="${f.id}">飛到這裡</button><button type="button" data-addfood="${f.id}">排進行程</button></div></article>`).join('')}</div>`;
  },
  photo() {
    const ph = S.list('photo').filter(p => !p.stay);
    return `<h2>相簿</h2>${ph.length ? '' : '<p>還沒有照片。從下面任一天加進來，會自動縮小存放。</p>'}` + trip.days.map(d => `<h3>${md(d)} ${cityOf(d.city).name}</h3><div class="grid">${ph.filter(p => p.day === d.n).map(p => `<button type="button" data-photo="${p.id}"><img data-blob="${p.id}" alt="${esc(p.cap || '旅行照片')}">${p.by ? `<i class="by">${esc(nameOf(p.by))}</i>` : ''}</button>`).join('')}<button type="button" class="addphoto" data-act="pick" data-day="${d.n}">加照片</button></div>`).join('');
  },
  budget() {
    const me = look || meIs(), b = budget(me), used = b.rows.reduce((a, x) => a + x.used, 0), due = settle(), ex = S.list('expense').sort((x, y) => y.day - x.day);
    const { line, row } = entries(me), spent = S.items().filter(it => +it.cost);
    const mine = ex.filter(e => shareOf(e, me)), rest = ex.length - mine.length, them = me && otherOf(me);
    return `<h2>預算</h2>${named() ? `<div class="curs whom" role="group" aria-label="看誰的帳">${['a', 'b'].map(k => `<button type="button" data-act="whom" data-id="${k}" aria-pressed="${k === me}">${esc(nameOf(k))}的帳<small>${ntd(budget(k).rows.reduce((a, x) => a + x.used, 0))}</small></button>`).join('')}</div>` : ''}<div class="curs" role="group" aria-label="金額顯示">${[['', '照付款幣別'], ['TWD', '全部台幣'], ['JPY', '全部日圓']].map(([k, v]) => `<button type="button" data-act="showcur" data-id="${k}" aria-pressed="${ls('showcur') === k}">${v}</button>`).join('')}</div>${ls('showcur') ? `<p class="hint">用 1 日圓＝${b.r} 台幣換算，實際刷卡金額會不太一樣。</p>` : ''}<p class="big"><b>${roll('all', used)}</b><span>${me ? `${esc(nameOf(me))}的份` : '一個人的份'}，只算已經記下來的</span></p>${syncLine()}
      <div class="gauges">${b.rows.map(gauge).join('')}</div>
      <button type="button" class="addbtn" data-act="expense">記一筆花費</button>
      ${ex.length || spent.length ? `<h3>結算</h3><p class="owe">${due.net ? `<span><b>${esc(nameOf(due.net > 0 ? 'b' : 'a'))}</b> 給 <b>${esc(nameOf(due.net > 0 ? 'a' : 'b'))}</b></span><strong>${ntd(Math.abs(due.net))}</strong><button type="button" data-act="settle">已還</button>` : '<span>互不相欠</span>'}</p>${due.blank ? `<p class="hint">${due.blank} 筆還沒寫誰付的，沒有算進來。</p>` : ''}
      <h3>記帳${me ? `（${esc(nameOf(me))}的份）` : ''}</h3><div class="exp">${trip.days.filter(d => [...mine, ...spent].some(e => e.day === d.n)).reverse().map(d => `<h4>${md(d)} 週${d.wd}</h4><ul>${mine.filter(e => e.day === d.n).map(e => line(e)).join('')}${spent.filter(it => it.day === d.n).map(row).join('')}</ul>`).join('')}</div>${rest ? `<button type="button" class="other" data-act="whom" data-id="${them}">還有 ${rest} 筆只算${esc(nameOf(them))}的，切過去看</button>` : ''}` : ''}
      <details class="more"><summary>每天花多少</summary><ul class="exp">${trip.days.map(d => `<li><span>${md(d)} 週${d.wd}</span><strong>${ntd(b.byDay[d.n])}</strong></li>`).join('')}</ul></details>
      <details class="more"><summary>匯率與預算設定</summary><form class="fields" data-form="caps"><label>1 日圓換多少台幣<input name="rate" inputmode="decimal" value="${b.r}"></label><label>吃喝預算（每人 NT$）<input name="eat" inputmode="numeric" value="${b.rows[3].cap || ''}"></label><label>玩樂購物預算（每人 NT$）<input name="fun" inputmode="numeric" value="${b.rows[4].cap || ''}"></label>${named() ? `<label>第一個人的名字<input name="na" maxlength="12" value="${esc(nameOf('a'))}"></label><label>第二個人的名字<input name="nb" maxlength="12" value="${esc(nameOf('b'))}"></label><label>這台裝置是誰在用<select name="me"><option value="a">${esc(nameOf('a'))}</option><option value="b" ${meIs() === 'b' ? 'selected' : ''}>${esc(nameOf('b'))}</option></select></label>` : ''}<button type="submit">儲存設定</button></form></details>
      <details class="more"><summary>已付款明細（一人份）</summary><ul class="exp">${trip.budget.flights.map(f => `<li><span><b>${esc(f[0])}</b><em>兩人一共 ${ntd(f[1])}</em></span><strong>${ntd(f[1] / 2)}</strong></li>`).join('')}${trip.stays.map(s => `<li><span><b>${esc(s.name)}</b><em>${s.date}，兩人一共 ${ntd(s.twd)}</em></span><strong>${ntd(s.twd / 2)}</strong></li>`).join('')}<li><span><b>四國租車</b><em>${trip.carDate}，兩人一共 ${ntd(trip.budget.car)}</em></span><strong>${ntd(trip.budget.car / 2)}</strong></li></ul></details>`;
  },
};
function renderPage(force) { const p = $('#page'), t = p.scrollTop; if (!force && p.contains(document.activeElement) && document.activeElement.matches('input, select, textarea')) return; const was = p.dataset.tab === tab ? openOnes(p) : []; p.dataset.tab = tab; if (tab === 'rail') return Rail.show(p, railCtx()); p.innerHTML = `<div class="wrap">${PAGES[tab]()}</div>`; reopen(p, was); p.scrollTop = t; fillBlobs(p); animate(p); }
const railCtx = () => ({ ios: isIOS, guide: n => openDlg(Rail.guide(n)), city: (trip.days.find(d => d.date === todayStr())?.city) || view.city || pickCity.id, stops: id => cityOf(id).days.flatMap(n => stopsOf(n)), beds: id => trip.stays.filter(s => s.city === id).map(s => ({ name: s.name, date: s.date, ll: s.ll, st: s.st || [] })) });
function setTab(t) {
  const same = tab === t; tab = t; if (!same) look = null; $('#toast').classList.remove('on'); document.body.dataset.tab = t; hush(); $$('#tabs button').forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === t));
  $('#page').hidden = t === 'map'; $('#sheet').hidden = t !== 'map'; hud();
  if (t === 'map') renderSheet(); else { renderPage(true); if (!same) $('#page').scrollTop = 0; }
  if (t === 'budget' && !same) S.sync();
  dispatchEvent(new CustomEvent('tour', { detail: 'tab:' + t }));
}
const refresh = () => { if (view.level === 'region') { hero(); syncPad(); M.refit(); } tab === 'map' ? renderSheet() : renderPage(); };
const openOnes = root => $$('details[open] > summary', root).map(s => s.textContent), reopen = (root, l) => $$('summary', root).forEach(s => { if (l.includes(s.textContent)) s.parentElement.open = true; }); // 同步進來重畫時，展開的東西留著

/* ---- 對話框 ---- */
const dlg = $('#dlg');
function openDlg(html, onSubmit) {
  hush();
  dlg.classList.remove('tall'); dlg.back = null;
  dlg.innerHTML = `<form method="dialog"><button type="button" class="x" data-close aria-label="關閉">關閉</button>${html}</form>`;
  dlg.onsubmit = e => { e.preventDefault(); onSubmit?.(new FormData(e.target)); };
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; fillBlobs(dlg);
}
dlg.addEventListener('change', e => { if (e.target.name === 'payer') $('.cl', dlg).textContent = costSay(e.target.value); const k = e.target.dataset.pref; if (k) { (k === 'snow' ? Snow.toggle : M.setRelief)(e.target.checked); try { localStorage.setItem(k, e.target.checked ? 'on' : 'off'); } catch { /* 無痕模式 */ } } });
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
const toast = (t, ms = 2600, undo) => { const el = $('#toast'); el.textContent = t; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '復原'; b.onclick = undo; el.append(b); } el.classList.toggle('undo', !!undo); el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); };
const daySelect = v => `<select name="day">${trip.days.map(d => `<option value="${d.n}" ${d.n === v ? 'selected' : ''}>${md(d)} 週${d.wd} ${cityOf(d.city).name}</option>`).join('')}</select>`;
const num = v => v === '' || v == null ? null : +String(v).replace(/[^\d.]/g, '') || 0;

function legDlg(id, show) {
  const it = S.items().find(x => x.id === id), cur = show || it.pick || it.options.find(o => o.rec)?.id || it.options[0]?.id || 'own';
  openDlg(`<h2>${esc(it.title)}</h2>${byTag(it)}${it.note ? `<p>${esc(priced(it.note))}</p>` : ''}
    <div class="opts">${it.options.map(o => `<label class="opt ${o.mode}"><input type="radio" name="pick" value="${o.id}" ${cur === o.id ? 'checked' : ''}>
      <span class="oh">${icon(o.mode)}<b>${esc(o.name)}</b>${o.rec && it.options.length > 1 ? '<mark>建議</mark>' : ''}</span>
      <span class="om"><b>${esc(o.dur)}</b><b>${o.cost != null ? yen(o.cost) : '費用另計'}</b></span>
      <span class="pc">${o.pros.map(p => `<i class="pro">${esc(priced(p))}</i>`).join('')}${o.cons.map(p => `<i class="con">${esc(priced(p))}</i>`).join('')}</span></label>`).join('')}
      <label class="opt"><input type="radio" name="pick" value="own" ${cur === 'own' ? 'checked' : ''}><span class="oh"><b>自己填</b></span>
      <span class="own"><select name="ownMode" aria-label="方式">${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${it.ownMode === k ? 'selected' : ''}>${v}</option>`).join('')}</select><input name="ownName" placeholder="怎麼去" value="${esc(it.ownName)}"><input name="ownDur" placeholder="多久" value="${esc(it.ownDur)}"></span></label></div>
    ${it.mine ? `<div class="fields two"><label>從哪裡到哪裡<input name="title" required value="${esc(it.title)}"></label><label>哪一天${daySelect(it.day)}</label></div>` : ''}
    <div class="fields two"><label>出發時間<input name="time" value="${esc(it.time)}"></label>${costBox(it)}</div>${payBox(it)}
    <div class="fields"><label>備註、訂位代號<textarea name="memo" rows="2">${esc(it.memo)}</textarea></label></div>${ticketStrip(refOf(it))}
    <div class="acts">${it.nav ? `<a href="${it.nav}" target="_blank" rel="noopener">用 Google 地圖導航</a>` : ''}${it.mine ? '<button type="button" data-act="del" data-id="' + id + '">刪除</button>' : ''}</div>
    <button type="submit" class="go">儲存</button>`, async f => {
    const before = budget().rows[2].used;
    await S.patch(id, 'leg', { ...(it.mine && { title: f.get('title').trim() || it.title, day: +f.get('day') }), pick: f.get('pick'), time: f.get('time') || it.time, ...costOf(f), memo: f.get('memo'), ownMode: f.get('ownMode'), ownName: f.get('ownName'), ownDur: f.get('ownDur') });
    dlg.close(); if (tab === 'map' && view.level !== 'region') M.drawRoute(S.items(view.day), true);
    const m = budget().rows[2], diff = m.used - before, n = settle().net; if (+num(f.get('cost')) && pair({ payer: f.get('payer') })) return toast(`記好了。${n ? `${nameOf(n > 0 ? 'b' : 'a')}給${nameOf(n > 0 ? 'a' : 'b')} ${ntd(Math.abs(n))}` : '互不相欠'}`, 3600); toast(`${Math.abs(diff) > 1 ? `交通${diff > 0 ? '多' : '省'}了 ${ntd(Math.abs(diff))}，` : ''}${m.used > m.cap ? `已超出預算 ${ntd(m.used - m.cap)}` : `預算還剩 ${ntd(m.cap - m.used)}`}`, 3600);
  });
  $$('.own input, .own select', dlg).forEach(x => x.onfocus = () => { $('[value=own]', dlg).checked = true; });
}
function stopView(id) {
  const it = S.items().find(x => x.id === id), p = spot(it.place);
  openDlg(`${p?.img ? `<img class="hero" src="${p.img.u}" alt="${esc(p.cap || p.name)}" crossorigin="anonymous">${p.cap ? `<small class="credit">${esc(p.cap)}</small>` : ''}${p.gen ? '<small class="credit">示意照片</small>' : ''}${credit(p.img)}` : ''}
    <h2>${esc(it.title)}</h2>${byTag(it)}<p>${md(dayOf(it.day))} ${esc(it.time)}</p>${it.note ? `<p>${esc(priced(it.note))}</p>` : ''}${p?.desc ? `<p>${esc(p.desc)}</p>` : ''}${p?.addr ? `<p>${esc(p.addr)}</p>` : ''}
    <div class="acts"><a href="${esc(it.url || mapsStop(it))}" target="_blank" rel="noopener">${it.url?.includes('apple') ? 'Apple' : 'Google'} 地圖</a>${llOf(it) ? `<button type="button" data-flystop="${id}">飛到這裡</button>` : ''}<button type="button" data-act="shift" data-id="${id}">後面的一起延後或提前</button><button type="button" data-act="del" data-id="${id}">刪除</button></div>${duo(id)}${ticketStrip(refOf(it))}<button type="button" class="go" data-act="edit" data-id="${id}">修改行程或時間</button>`); dlg.back = () => stopView(id);

}
const prevOf = it => S.items(it.day).filter(x => x.id !== it.id && !/\//.test(x.time) && x.time <= it.time).at(-1), wayText = it => it.way ? `<em>路上 ${it.way} 分（自己估）</em>` : it.auto && prevOf(it)?.id === it.auto.from ? `<em>路上約 ${it.auto.min} 分（${esc(it.auto.how)}）</em>` : '';
const NOPLACE = '不填也能排，時間照你選的。填了才會出現在地圖上，也才能推估路程。';
function stopDlg(o) { // 新增或修改：先選做什麼，再拉時間
  const edit = !!o.id, m = toMin(o.time), type = o.type || (edit ? typeOf(o) : 'eat'), day = o.day;
  let here = llOf(o) ? { ll: llOf(o), name: o.q || spot(o.place)?.name || o.title || '地圖上的位置', old: true } : null, loose = false;
  const track = n => S.items(n).filter(x => x.kind === 'stop' && x.id !== o.id).map(x => `<i style="left:${(toMin(x.time) - 360) / 1080 * 100}%" title="${esc(x.title)}"></i>`).join('');
  openDlg(`<h2>${edit ? '修改行程' : '新增行程'}</h2>
    <div class="types" role="radiogroup" aria-label="想做什麼">${Object.entries(TYPES).map(([k, v]) => `<label><input type="radio" name="type" value="${k}" ${k === type ? 'checked' : ''}><span>${icon(k)}${v}</span></label>`).join('')}</div>
    <div class="fields"><label>要做什麼<input name="title" required maxlength="60" placeholder="例如：吃霜淇淋" value="${esc(o.title)}"></label></div>
    ${o.practice ? '' : `<div class="fields spot"><label>地點（可以不填）<input name="where" enterkeyhint="search" autocomplete="off" placeholder="例如：羅森 關西機場"></label><p role="status">${here ? `已標好：${esc(here.name)}` : NOPLACE}</p><ul class="hits"></ul><div class="nearby"></div><div class="acts"><button type="button" data-find>找地點</button><button type="button" data-aim>在街道圖上點</button></div></div>`}
    <div class="when"><output>${toTime(m)}</output><div class="ruler"><div class="dots">${track(day)}</div><input type="range" name="min" min="360" max="1440" step="15" value="${Math.max(360, m)}" aria-label="時間"><div class="hrs"><span>6 點</span><span>12 點</span><span>18 點</span><span>24 點</span></div></div><p class="near"></p></div>
    ${o.practice ? '' : `<div class="fields way"><label>從上一站過來要幾分鐘<input name="way" inputmode="numeric" maxlength="3" placeholder="自己估，例如 20" value="${o.way ?? ''}"></label><p class="eta" role="status"></p><div class="which" role="group" aria-label="用哪個時間" hidden></div></div>`}
    <div class="fields two"><label>哪一天${daySelect(day)}</label>${costBox(o)}</div>${o.practice ? '' : payBox(o)}
    <div class="fields"><label>誰找的<select name="src"><option value="me">自己找的</option><option value="ai" ${(edit ? srcOf(o) : o.src) === 'ai' ? 'selected' : ''}>Claude 找的</option></select></label><label>備註<textarea name="note" rows="2">${esc(o.note)}</textarea></label></div>
    <button type="submit" class="go">${edit ? '儲存' : '加進行程'}</button>`, async f => {
    const data = { src: f.get('src'), type: f.get('type'), title: f.get('title').trim(), time: toTime(+f.get('min')), day: +f.get('day'), ...costOf(f), note: f.get('note') };
    const typed = loose ? where.value.trim() : ''; if (loose && !skipped && $('.hits', box).children.length) { skipped = true; box.scrollIntoView({ block: 'center' }); return say('選一個地點。都不是的話，再按一次就先存下來，之後再補。', true); } // 存檔不等搜尋：網路慢或找不到都能先排進去
    if (box && clash()) { $('.way', dlg).scrollIntoView({ block: 'center' }); return which.firstElementChild.focus({ preventScroll: true }); }
    if (box) { data.way = num(f.get('way')) || null; data.auto = auto; } if (typed) data.q = typed; if (o.place) data.place = o.place; const moved = here && !here.old; if (moved) { data.ll = here.ll; data.q = here.name; data.url = here.url || ''; }
    if (o.practice) { dlg.close(); o.practice(data); return; }
    if (edit) await S.patch(o.id, 'stop', data); else { await S.add('stop', { ...data, mine: true }); party(); }
    dlg.close(); if (tab !== 'map') setTab('map');
    if (moved) setSnap('half'); // 讓出地圖，看得到新的點和路線
    if (moved || view.day !== data.day || view.level === 'region') await goDay(data.day, true); else M.setStops(stopsOf(data.day));
    if (data.cost) { const r = budget().rows[data.type === 'eat' ? 3 : 4]; toast(`${r.name}累計 ${ntd(r.used)}${r.cap ? r.used > r.cap ? '，超出預算了' : `，還剩 ${ntd(r.cap - r.used)}` : ''}`); } else toast((edit ? '已儲存' : '已加進行程') + (typed ? `，「${typed.slice(0, 12)}」還沒定位` : ''));
  });
  const box = $('.spot', dlg), where = $('[name=where]', dlg), say = (t, bad) => { const p = $('p', box); p.textContent = t; p.classList.toggle('err', !!bad); };
  // 路上的時間：兩站都有地點就自動算（開車的日子問 OSRM，其他日子比走路和搭車哪個快）；沒有地點，或想自己抓，就填那一格
  let etaNo = 0, auto = null, before = null, settled = o.way && o.auto ? o.auto.min : null; const way = $('[name=way]', dlg), which = $('.which', dlg);
  // 先填了分鐘、後來才有地點可以推估：兩個數字不同就問要用哪個。看著自動值自己改的，不用再問
  const clash = () => { const mine = num(way.value); return !!(before && mine && auto && auto.min !== mine && !(settled != null && Math.abs(settled - auto.min) < 3)); };
  const etaSay = () => { const mine = num(way.value), by = min => `最晚 ${toTime(Math.max(0, +range.value - min))} 從「${before.title}」出發。`; way.placeholder = auto ? `自動：${auto.min} 分` : '自己估，例如 20'; const p = $('.eta', dlg);
    which.hidden = !clash(); if (!which.hidden) { which.innerHTML = `<button type="button" data-use="mine">我填的 ${mine} 分</button><button type="button" data-use="auto">自動推估 ${auto.min} 分</button>`; return p.textContent = `你填了 ${mine} 分，照地點推估是${auto.how} ${auto.min} 分。要用哪個？`; }
    if (!before) return p.textContent = '這是當天第一站，不用填。'; if (mine) return p.textContent = by(mine) + (auto ? `自動推估是${auto.how} ${auto.min} 分。` : '');
    p.textContent = auto ? `自動推估${auto.how}約 ${auto.min} 分，${by(auto.min)}想自己抓就直接填。` : !here ? '填了地點會自動算，沒填就自己估。' : !llOf(before) ? '上一站沒有地點，沒辦法自動算，可以自己估。' : '這段推估不出來，可以自己估。'; };
  const eta = async prev => { const me = ++etaNo, from = prev && llOf(prev), day = +sel.value; before = prev || null; auto = null; etaSay(); if (!from || !here) return; const r = await (day >= 6 ? P.drive(from, here.ll) : Rail.eta(cityOf(dayOf(day).city).id, from, here.ll)).catch(() => null); if (me !== etaNo || !dlg.open) return; auto = r && { ...r, from: prev.id }; etaSay(); };
  const setHere = h => { here = h; loose = false; setTimeout(near); $('.hits', box).innerHTML = ''; say(`已標好：${h.name}`); const t = $('[name=title]', dlg); if (!t.value.trim() && h.name !== '地圖上的位置') t.value = h.name.slice(0, 60); };
  let typing, asked = 0, skipped = false; const metres = ll => { const p = stopsOf(+sel.value).at(-1); if (!p) return ''; const m = Math.hypot((ll[0] - p.ll[0]) * 92000, (ll[1] - p.ll[1]) * 111000); return m > 60000 ? '' : `離${p.title} ${m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' 公尺' : (m / 1000).toFixed(1) + ' 公里'}`; };
  const nearby = () => { const l = stopsOf(+sel.value).filter((s, i, a) => s.id !== o.id && a.findIndex(x => x.title === s.title) === i); $('.nearby', box).innerHTML = l.length ? `<span>就在這裡：</span>${l.map((s, i) => `<button type="button" data-by="${i}">${esc(s.title)}</button>`).join('')}` : ''; $('.nearby', box).onclick = e => { const b = e.target.closest('[data-by]'); if (b) { where.value = ''; const s = l[b.dataset.by]; here = { ll: s.ll, name: s.title }; loose = false; near(); $('.hits', box).innerHTML = ''; say(`已標好：${s.title}`); } }; };
  const read = () => { // 貼上網址或座標就直接認，不用按鈕
    skipped = false; const t = where.value.trim(), p = P.parse(t); loose = !!t; $('.hits', box).innerHTML = '';
    if (p.ll) return setHere({ ll: p.ll, name: p.name || '地圖上的位置', url: p.url });
    if (p.short) return say('短網址讀不到位置。請打開它，複製店名貼過來；或在 Google 地圖長按店家，複製那串座標。', true);
    clearTimeout(typing); if (t) { say('搜尋中'); typing = setTimeout(() => find(true), 450); } else say(here ? `已標好：${here.name}` : NOPLACE);
  };
  async function find(quick) {
    clearTimeout(typing); const p = P.parse(where.value); if (p.ll || p.short) return read(); if (!p.name) return quick === true || where.focus();
    const me = ++asked, day = +sel.value, base = stopsOf(day).at(-1)?.ll || cityOf(dayOf(day).city).c; say('搜尋中'); let hits; try { hits = await P.search(p.name, base, quick === true); } catch (e) { return me === asked && say(quick === true ? '按「找地點」搜尋。' : `${e.message}，或改用「在街道圖上點」。`, quick !== true); }
    if (me !== asked || !loose) return; if (!hits.length) return quick === true ? say('還沒找到。打完整一點，或按「找地點」再找一次。') : say('找不到。可以按「在街道圖上點」，或直接存，地點之後再補。', true);
    say(hits.length > 1 && hits[0].by ? '同一帶有好幾家，不確定是哪家可以按「在街道圖上點」對照。' : '選一個（資料：OpenStreetMap、維基百科、國土地理院）'); $('.hits', box).innerHTML = hits.map((h, i) => `<li><button type="button" data-hit="${i}"><b>${esc(h.name)}</b><span>${esc([h.only ? '附近找不到這家店，先標在這裡' : h.by ? `離${h.by} ${h.km < 0.95 ? Math.max(10, Math.round(h.km * 100) * 10) + ' 公尺' : h.km.toFixed(1) + ' 公里'}` : metres(h.ll), h.sub].filter(Boolean).join('，'))}</span></button></li>`).join('');
    $('.hits', box).onclick = e => { const b = e.target.closest('[data-hit]'); if (b) setHere({ ...hits[b.dataset.hit], url: p.url }); };
  }
  if (box) {
    way.oninput = () => { if (auto) settled = auto.min; etaSay(); }; which.onclick = e => { const u = e.target.closest('[data-use]')?.dataset.use; if (!u) return; settled = auto.min; if (u === 'auto') way.value = ''; etaSay(); }; where.oninput = e => { if (!e.isComposing) read(); }; where.addEventListener('compositionend', read); where.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find(); } }; $('[data-find]', box).onclick = () => find();
    $('[data-aim]', box).onclick = async () => { const d = +sel.value, prev = stopsOf(d).at(-1); const at = await aim(here?.ll || prev?.ll || cityOf(dayOf(d).city).c, stopsOf(d)); if (at) { where.value = ''; setHere(at); } };
  }
  const range = $('[name=min]', dlg), sel = $('[name=day]', dlg), near = () => {
    const v = +range.value, l = S.items(+sel.value).filter(x => x.id !== o.id), prev = l.filter(x => !/\//.test(x.time) && toMin(x.time) <= v).at(-1), next = l.find(x => toMin(x.time) > v && !/\//.test(x.time));
    $('output', dlg).textContent = toTime(v); $('.dots', dlg).innerHTML = track(+sel.value);
    if (box) eta(prev); $('.near', dlg).textContent = [prev && `接在「${prev.title}」之後`, next && `${next.time}「${next.title}」之前`].filter(Boolean).join('，');
  };
  range.oninput = near; sel.onchange = () => { near(); if (box) nearby(); }; near(); if (box) nearby();
}
// 暫時收起表單，讓人把地圖移到要的位置；表單內容留在 dlg 裡，回來時還在
const STREET = 'https://tiles.openfreemap.org/styles/bright', RASTER = { version: 8, sources: { osm: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };
const spotName = p => p['name:ja'] || p['name:nonlatin'] || p.name || '';
function aim(ll, stops = []) { // 選位置用街道圖，看得到路名和店名；衛星圖分不出街道
  return new Promise(ok => {
    const bar = document.createElement('div'); bar.id = 'aim'; bar.innerHTML = '<div class="street"></div><i></i><div class="bar"><p role="status">移動地圖對準十字，或直接點店名。</p><a target="_blank" rel="noopener">用 Google 地圖看這裡</a><button type="button">取消</button><button type="button" class="go">就是這裡</button></div>';
    document.body.classList.add('aiming'); document.body.append(bar); dlg.close();
    const map = new maplibregl.Map({ container: $('.street', bar), style: STREET, center: ll, zoom: 17, minZoom: 5, maxZoom: 20, attributionControl: false, dragRotate: false, pitchWithRotate: false, fadeDuration: 100 }); map.touchZoomRotate.disableRotation(); map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    map.on('load', () => { if (plain) return; for (const l of map.getStyle().layers) if (l.type === 'symbol' && JSON.stringify(l.layout?.['text-field'] || '').includes('nonlatin')) map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:ja'], ['get', 'name:nonlatin'], ['get', 'name']]); for (const [id, z] of [['poi_r20', 15.5], ['poi_r7', 14.5], ['poi_r1', 13.5]]) if (map.getLayer(id)) { map.setLayerZoomRange(id, z, 24); map.setLayoutProperty(id, 'text-padding', 1); } }); // 只寫日文，店家早一點、多一點出現
    let pick = null, plain = false; const fallback = () => { if (!plain) { plain = true; map.setStyle(RASTER); } }, late = setTimeout(() => map.isStyleLoaded() || fallback(), 7000); map.on('error', e => { if (/openfreemap/.test(e.error?.url || e.error?.message || '') && !map.isStyleLoaded()) fallback(); });
    for (const [n, s] of stops.entries()) { const b = document.createElement('div'); b.className = 'stop'; b.innerHTML = `<b>${n + 1}</b><span>${esc(s.title)}</span>`; new maplibregl.Marker({ element: b }).setLngLat(s.ll).addTo(map); }
    const named = pt => { if (plain || !map.isStyleLoaded()) return []; const at = map.project(pt); return map.queryRenderedFeatures([[at.x - 150, at.y - 150], [at.x + 150, at.y + 150]]).filter(f => f.sourceLayer === 'poi' && f.geometry.type === 'Point' && spotName(f.properties)).map(f => { const q = map.project(f.geometry.coordinates); return { name: spotName(f.properties), ll: f.geometry.coordinates, d: Math.hypot(q.x - at.x, q.y - at.y) }; }).sort((x, y) => x.d - y.d); };
    const tell = () => { const c = map.getCenter(); $('a', bar).href = `https://www.google.com/maps/search/?api=1&query=${c.lat.toFixed(6)},${c.lng.toFixed(6)}`; if (pick && Math.hypot(pick.ll[0] - c.lng, pick.ll[1] - c.lat) > 2e-5) pick = null; const near = [...new Set(named(c).map(x => x.name))].slice(0, 2); $('p', bar).textContent = pick ? `選了：${pick.name}` : near.length ? `附近：${near.join('、')}` : '移動地圖對準十字，或直接點店名。'; };
    tell(); map.on('moveend', tell); map.on('idle', tell); map.on('click', e => { const hit = named(e.lngLat).find(x => x.d < 34); pick = hit || null; map.easeTo({ center: hit ? hit.ll : e.lngLat, duration: 300 }); });
    const end = go => { const c = map.getCenter(), out = go && { ll: [+c.lng.toFixed(6), +c.lat.toFixed(6)], name: pick?.name || '地圖上的位置' }; clearTimeout(late); map.remove(); bar.remove(); document.body.classList.remove('aiming'); dlg.showModal(); ok(out || null); };
    const [no, yes] = $$('button', bar).filter(b => b.parentElement.className === 'bar'); no.onclick = () => end(false); yes.onclick = () => end(true);
  });
}
/* 睡過頭或提早出門：從某一項開始，後面一起挪 */
const fixedTime = it => (it.kind === 'leg' && ['plane', 'ferry'].includes(chosen(it)?.mode)) || (it.kind === 'stop' && /取車|還車/.test(it.title));
function shiftDlg(day, from) {
  const list = S.items(day).filter(x => /^\d{1,2}:\d\d$/.test(x.time)); if (!list.length) return toast('這天沒有可以調整的行程');
  const live = dayOf(day).date === todayStr(); let start = from && list.some(x => x.id === from) ? from : (live && list.find(x => whenOf(x) > clock()) || list[0]).id, by = 30; const off = new Set(list.filter(fixedTime).map(x => x.id));
  openDlg(`<h2>調整時間</h2><p>${md(dayOf(day))} 週${dayOf(day).wd}</p><div class="fields"><label>從哪一項開始<select name="from">${list.map(x => `<option value="${x.id}" ${x.id === start ? 'selected' : ''}>${x.time} ${esc(x.title)}</option>`).join('')}</select></label></div>
    <div class="step"><button type="button" data-by="-15" aria-label="提前 15 分">−</button><output></output><button type="button" data-by="15" aria-label="延後 15 分">＋</button></div><ul class="shift"></ul><div class="notes" role="status"></div><button type="submit" class="go">套用</button>`, async () => {
    const p = plan(); if (p.bad || !p.move.length || !by) return;
    const back = p.move.map(x => [x.id, x.kind, { time: x.time }]); await S.patchAll(p.move.map(x => [x.id, x.kind, { time: x.to }])); dlg.close(); redraw(day);
    toast(`${by > 0 ? '延後' : '提前'}了 ${p.move.length} 項`, 9000, async () => { await S.patchAll(back); redraw(day); toast('已復原'); });
  });
  const go = $('.go', dlg);
  const plan = () => {
    const i = list.findIndex(x => x.id === start), tail = list.slice(i), move = tail.filter(x => !off.has(x.id)).map(x => ({ ...x, n: toMin(x.time) + by, to: toTime(toMin(x.time) + by) })), stay = tail.filter(x => off.has(x.id)), notes = []; let bad = false;
    if (move.some(x => x.n > 1439)) { notes.push('有行程會超過午夜，請少延一點，或取消勾選。'); bad = true; }
    if (move.some(x => x.n < 0)) { notes.push('時間會變成前一天，請少提前一點。'); bad = true; }
    for (const s of stay) { const hit = by > 0 ? move.find(x => toMin(x.time) <= toMin(s.time) && x.n >= toMin(s.time) && x.id !== s.id && list.indexOf(x) < list.indexOf(s)) : move.find(x => list.indexOf(x) > list.indexOf(s) && x.n <= toMin(s.time)); if (hit) notes.push(`「${hit.title}」會和 ${s.time} 的「${s.title}」撞在一起。`); }
    const prev = list[i - 1]; if (by < 0 && prev && move[0] && move[0].n <= toMin(prev.time)) notes.push(`「${move[0].title}」會早於前一項「${prev.title}」。`);
    const ride = move.filter(x => x.kind === 'leg' && ['train', 'bus', 'ferry', 'plane'].includes(chosen(x)?.mode)); if (by && ride.length) notes.push(`${ride.map(x => `「${x.title}」`).join('')}要改搭別班，先查時刻表再出發。`);
    return { tail, move, notes, bad };
  };
  const draw = () => {
    const p = plan(), to = new Map(p.move.map(x => [x.id, x.to])); $('.step output', dlg).textContent = by ? `${by > 0 ? '延後' : '提前'} ${Math.abs(by) >= 60 ? `${Math.floor(Math.abs(by) / 60)} 小時${Math.abs(by) % 60 ? ` ${Math.abs(by) % 60} 分` : ''}` : `${Math.abs(by)} 分`}` : '不變';
    $('.shift', dlg).innerHTML = p.tail.map(x => `<li><label><input type="checkbox" value="${x.id}" ${off.has(x.id) ? '' : 'checked'}><span>${to.has(x.id) && by ? `<s>${x.time}</s> <b>${to.get(x.id)}</b>` : `<b>${x.time}</b>`}</span><em>${esc(x.title)}${off.has(x.id) ? '<small>不動</small>' : ''}</em></label></li>`).join('');
    $('.notes', dlg).innerHTML = p.notes.map(n => `<p>${esc(n)}</p>`).join(''); go.disabled = p.bad || !by || !p.move.length;
  };
  $$('[data-by]', dlg).forEach(b => b.onclick = () => { by = Math.max(-240, Math.min(360, by + +b.dataset.by)); draw(); });
  $('[name=from]', dlg).onchange = e => { start = e.target.value; draw(); }; $('.shift', dlg).onchange = e => { e.target.checked ? off.delete(e.target.value) : off.add(e.target.value); draw(); }; draw();
}
{ let p0 = null; // 地圖會把稍微滑動的點擊當成拖曳，所以自己認：按下到放開不超過 14 像素就算點
  $('#map').addEventListener('pointerdown', e => { p0 = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; }, true);
  addEventListener('pointerup', e => {
    const p = p0; p0 = null; if (!p || !trip || tab !== 'map' || view.level !== 'region' || dlg.open || document.body.matches('[data-over], .busy, .aiming, .moving') || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14 || performance.now() - p.t > 700) return;
    const near = $$('.sign').map(s => { const d = r => Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom)); return [Math.min(d($('.board', s).getBoundingClientRect()), d(s.getBoundingClientRect())), s.dataset.city]; }).sort((x, y) => x[0] - y[0])[0];
    if (near?.[0] < 22) goCity(near[1]);
  }, true);
}
const redraw = day => { if (tab === 'map' && view.level !== 'region' && view.day === day) { M.setStops(stopsOf(day)); M.drawRoute(S.items(day), true); } };
function addLegDlg() {
  openDlg(`<h2>新增一段交通</h2><div class="types">${Object.entries(MODES).map(([k, v], i) => `<label><input type="radio" name="ownMode" value="${k}" ${i ? '' : 'checked'}><span>${icon(k)}${v}</span></label>`).join('')}</div>
    <div class="fields"><label>從哪裡到哪裡<input name="title" required placeholder="例如：飯店到水族館"></label><label>怎麼去<input name="ownName" placeholder="例如：地鐵海岸線"></label></div>
    <div class="fields two"><label>哪一天${daySelect(view.day || 1)}</label><label>出發時間<input type="time" name="time" value="10:00" required></label><label>要多久<input name="ownDur"></label>${costBox({})}</div>${payBox({})}<button type="submit" class="go">加進交通</button>`,
    async f => { await S.add('leg', { mine: true, pick: 'own', options: [], title: f.get('title'), ownMode: f.get('ownMode'), ownName: f.get('ownName'), ownDur: f.get('ownDur'), day: +f.get('day'), time: f.get('time'), ...costOf(f) }); dlg.close(); toast('已加進交通'); });
}
async function askWho(then) { // 第一次記帳先問名字；另一支手機已經填過的話，只問這支是誰的
  if (!named() && await S.syncConfig()) await Promise.race([S.sync(), wait(5000)]);
  if (named() && meIs()) return then();
  if (named()) openDlg(`<h2>現在是誰在用</h2><p>之後你加的行程和照片會標上名字，記帳也會先選好你。</p><div class="types two">${['a', 'b'].map((k, i) => `<label><input type="radio" name="me" value="${k}" ${i ? '' : 'checked'}><span>${esc(nameOf(k))}</span></label>`).join('')}</div><button type="submit" class="go">繼續</button>`, f => { meSet(f.get('me')); dlg.close(); then(); });
  else openDlg(`<h2>先填兩個人的名字</h2><p>只要填一次，另一支手機同步後會看到一樣的名字。</p><div class="fields"><label>你的名字<input name="na" required maxlength="12"></label><label>另一個人的名字<input name="nb" required maxlength="12"></label></div><button type="submit" class="go">繼續</button>`, async f => { const [x, y] = [f.get('na').trim(), f.get('nb').trim()]; if (!x || !y) return toast('兩個名字都要填'); meSet('a'); await S.patchAll([['set_na', 'set', { v: x }], ['set_nb', 'set', { v: y }]]); then(); });
}
const CATS = [['eat', '吃喝', 'eat'], ['fun', '玩樂購物', 'shop'], ['move', '交通', 'train'], ['pre', '機票住宿', 'plane']];
function expenseDlg(e = {}) {
  const pick = (name, list, cur) => `<div class="types ${list.length % 2 ? 'three' : 'two'}">${list.map(([k, v]) => `<label><input type="radio" name="${name}" value="${k}" ${k === cur ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`, A = ['a', nameOf('a')], B = ['b', nameOf('b')], back = e.cat === 'settle', f0 = e.id ? forOf(e) : 'both';
  openDlg(`<h2>${back ? '還款' : e.id ? '修改花費' : '記一筆花費'}</h2>${back ? '' : `<div class="types two">${CATS.map(([k, v, i]) => `<label><input type="radio" name="cat" value="${k}" ${k === (e.cat || 'eat') ? 'checked' : ''}><span>${icon(i)}${v}</span></label>`).join('')}</div><p class="hint pre" hidden>機票住宿已經算在預算裡，這裡只用來算誰該給誰。</p>`}
    <div class="fields two"><label><span class="al">${e.paid === 'each' ? '金額（每人）' : '金額'}</span><input name="amount" inputmode="decimal" required value="${e.amount ?? ''}"></label><label>幣別<select name="cur"><option value="JPY">日圓</option><option value="TWD" ${(e.id ? e.cur : ls('paycur')) === 'TWD' ? 'selected' : ''}>台幣</option></select></label></div>
    ${back ? '' : `<div class="fields"><label>買了什麼<input name="title" required value="${esc(e.title)}"></label></div><h3>誰付的</h3>${pick('paid', [['each', '各付各的'], A, B], e.paid || (e.id ? '' : meIs()))}<p class="hint each" hidden>填一個人的金額，兩個人的帳上會各記一份。</p><div class="whose"><h3>算誰的</h3>${pick('for', [['both', '兩人平分'], ['part', '分開填'], ['a', '只算' + nameOf('a')], ['b', '只算' + nameOf('b')]], f0 === 'own' ? '' : f0 === 'each' ? 'both' : f0)}<div class="fields two part" hidden>${[A, B].map(([k, n]) => `<label>${esc(n)}的份<input name="share_${k}" inputmode="decimal" value="${e.share?.[k] ?? ''}"></label>`).join('')}</div><p class="hint part" hidden>先填一共多少，再填其中一個人的，另一個會自動算好。</p></div>`}
    <div class="fields"><label>哪一天${daySelect(e.day || trip.days.find(d => d.date === todayStr())?.n || view.day || 1)}</label></div>${e.id ? `<div class="acts"><button type="button" data-delexp="${e.id}">刪除</button></div>` : ''}<button type="submit" class="go">${e.id ? '儲存' : '記下來'}</button>`,
    async f => {
      const amount = num(f.get('amount')); if (!amount) return toast('金額要填數字'); const day = +f.get('day'), cur = f.get('cur');
      if (back) { await S.patch(e.id, 'expense', { amount, cur, day }); dlg.close(); return toast('已儲存'); }
      const each = f.get('paid') === 'each', whose = each ? 'each' : f.get('for'); if (!f.get('paid')) return toast('選一下誰付的'); if (!whose) return toast('選一下算誰的');
      const share = whose === 'part' ? { a: num(f.get('share_a')) || 0, b: num(f.get('share_b')) || 0 } : null; if (share && (share.a < 0 || share.b < 0 || Math.abs(share.a + share.b - amount) > .01)) return toast('兩個人的份加起來要等於一共的金額', 3200);
      ls('paycur', cur); const data = { cat: f.get('cat'), amount, cur, title: f.get('title').trim(), day, paid: f.get('paid'), for: whose, split: whose === 'both', share };
      e.id ? await S.patch(e.id, 'expense', data) : await S.add('expense', data); dlg.close();
      if (each) return toast(`記好了，兩個人各記 ${cur === 'TWD' ? ntd(amount) : yen(amount)}`, 3600); const n = settle().net, r = budget().rows.find(x => x.id === data.cat); toast(`${r ? `${r.name}累計 ${ntd(r.used)}。` : '記好了。'}${n ? `${nameOf(n > 0 ? 'b' : 'a')}給${nameOf(n > 0 ? 'a' : 'b')} ${ntd(Math.abs(n))}` : '互不相欠'}`, 3600);
    });
  if (!back) { // 交通多半各刷各的卡，新記一筆時先選好，要改再點
    const got = n => $(`[name=${n}]:checked`, dlg)?.value; let touched = !!e.id;
    const show = () => { $('.pre', dlg).hidden = got('cat') !== 'pre'; const each = got('paid') === 'each'; $('.each', dlg).hidden = !each; $('.whose', dlg).hidden = each; $('.al', dlg).textContent = each ? '金額（每人）' : '金額（一共）'; $$('.part', dlg).forEach(x => { x.hidden = got('for') !== 'part'; }); };
    const box = n => $(`[name=${n}]`, dlg), all = box('amount'), one = { a: box('share_a'), b: box('share_b') }, tidy = v => Math.round(v * 100) / 100; let last = e.share ? 'a' : null, typed = !!e.id;
    const fill = k => { const mine = num(one[k].value), other = one[otherOf(k)], sum = num(all.value); if (mine == null) return; if (typed && sum) other.value = mine <= sum ? tidy(sum - mine) : ''; else if (num(other.value) != null) all.value = tidy(mine + num(other.value)); };
    for (const k of ['a', 'b']) one[k].oninput = () => { last = k; fill(k); };
    all.oninput = () => { typed = !!num(all.value); if (last && typed) fill(last); };
    $$('[name=for]', dlg).forEach(x => x.onchange = () => { show(); if (x.value === 'part') $('.fields.part', dlg).scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    $$('[name=paid]', dlg).forEach(x => x.onchange = () => { touched = true; show(); });
    $$('[name=cat]', dlg).forEach(x => x.onchange = () => { if (!touched) { const p = $(`[name=paid][value=${got('cat') === 'move' ? 'each' : meIs() || 'a'}]`, dlg); if (p) p.checked = true; } show(); }); show();
  }
}
function settleDlg() {
  const n = settle().net, from = n > 0 ? 'b' : 'a', to = otherOf(from); if (!n) return toast('目前互不相欠');
  openDlg(`<h2>${esc(nameOf(from))}還給${esc(nameOf(to))}</h2><p>記下來之後，結算會扣掉這筆。</p><div class="fields two"><label>還了多少<input name="amount" inputmode="decimal" required value="${Math.abs(n)}"></label><label>幣別<select name="cur"><option value="TWD">台幣</option><option value="JPY">日圓</option></select></label></div><button type="submit" class="go">記下還款</button>`, async f => {
    const amount = num(f.get('amount')); if (!amount) return toast('金額要填數字');
    await S.add('expense', { cat: 'settle', title: '還款', amount, cur: f.get('cur'), day: trip.days.findLast(d => d.date <= todayStr())?.n || 1, paid: from, for: to, split: false }); dlg.close(); toast('已記下還款');
  });
}
async function gallery(id) {
  const tk = S.list('ticket').find(t => t.id === id), back = dlg.open && dlg.back, one = back && S.list('photo').find(p => p.id === id)?.item, all = tk ? tickets(tk.ref) : one ? shots(one) : S.list('photo').filter(p => !p.stay).sort((a, b) => a.day - b.day || (a.ts || 0) - (b.ts || 0)), data = []; if (dlg.open) dlg.close();
  for (const p of all) { if (!urls[p.id]) { const b = await S.blobGet(p.id); if (!b) continue; urls[p.id] = URL.createObjectURL(b); } const im = new Image(); im.src = urls[p.id]; await im.decode().catch(() => {}); data.push({ id: p.id, src: urls[p.id], msrc: urls[p.id], width: im.naturalWidth, height: im.naturalHeight, cap: p.cap, day: p.day, by: p.by, item: p.item }); }
  let editing = false; const ps = new PhotoSwipe({ dataSource: data, index: Math.max(0, data.findIndex(x => x.id === id)), bgOpacity: 0.95, closeTitle: '關閉', zoomTitle: '放大', arrowPrevTitle: '上一張', arrowNextTitle: '下一張', indexIndicatorSep: ' / ' });
  ps.addFilter('thumbEl', (el, d) => $(`#${tab === 'map' ? 'sheet' : 'page'} [data-photo="${d.id}"] img`) || el);
  ps.on('uiRegister', () => {
    ps.ui.registerElement({ name: 'edit', order: 9, isButton: true, html: '編輯', onClick: () => { const cur = ps.currSlide.data.id; editing = true; ps.close(); photoView(cur); } });
    ps.ui.registerElement({ name: 'cap', order: 9, appendTo: 'root', onInit: el => ps.on('change', () => { const d = ps.currSlide.data, x = dayOf(d.day); el.textContent = x ? `${md(x)} ${S.items().find(i => i.id === d.item)?.title || cityOf(x.city).name}${d.by ? `，${nameOf(d.by)}加的` : ''}${d.cap ? '，' + d.cap : ''}` : d.cap || ''; }) });
  });
  if (back) ps.on('destroy', () => !editing && back()); // 看完回到剛才那個行程
  ps.init();
}
async function photoView(id) {
  const t = S.list('ticket').find(x => x.id === id), p = t || S.list('photo').find(x => x.id === id);
  if (t) return openDlg(`<img class="hero whole" data-blob="${id}" alt="${esc(t.cap || '票券')}"><div class="fields"><label>說明<input name="cap" value="${esc(t.cap)}" placeholder="例如：訂位代號、取車憑證"></label></div><div class="acts"><button type="button" data-act="share" data-id="${id}">存到手機或分享</button><button type="button" data-act="delphoto" data-id="${id}">刪除</button></div><button type="submit" class="go">儲存</button>`, async f => { await S.patch(id, 'ticket', { cap: f.get('cap') }); dlg.close(); });
  openDlg(`<img class="hero whole" data-blob="${id}" alt="${esc(p.cap || '旅行照片')}"><div class="fields two"><label>說明<input name="cap" value="${esc(p.cap)}"></label><label>哪一天${daySelect(p.day)}</label></div><div class="fields"><label>哪個行程<select name="item"><option value="">不指定</option>${trip.days.map(d => `<optgroup label="${md(d)}">${S.items(d.n).filter(x => x.kind === 'stop').map(x => `<option value="${x.id}" ${x.id === p.item ? 'selected' : ''}>${esc(x.time)} ${esc(x.title)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
    <div class="acts"><button type="button" data-act="share" data-id="${id}">存到手機或分享</button><button type="button" data-act="delphoto" data-id="${id}">刪除</button></div><button type="submit" class="go">儲存</button>`,
    async f => { await S.patch(id, 'photo', { cap: f.get('cap'), item: f.get('item') || '', day: S.items().find(x => x.id === f.get('item'))?.day || +f.get('day') }); dlg.close(); });
}
/* ---- 說明：教學與放到 iPhone 桌面 ---- */
const ua = navigator.userAgent, isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const inApp = /Line\/|FBAN|FBAV|Instagram|CriOS|FxiOS|EdgiOS/.test(ua);
function helpDlg() { openDlg(`<h2>需要什麼</h2><ul class="menu"><li><button type="button" data-act="tour">怎麼用這個地圖</button></li><li><button type="button" data-act="install">放到 iPhone 桌面</button></li>${isIOS ? '<li><button type="button" data-act="geo" data-n="0">打開定位，找最近的車站</button></li>' : ''}<li><button type="button" data-act="marks">地標有哪些、照片是誰拍的</button></li></ul>`); }
function marksDlg() { openDlg(`<h2>地圖上的地標</h2><p>照片來自 Wikimedia Commons，只裁下建築本身。開場的飛機用 <a href="https://github.com/Flightradar24/fr24-3d-models" target="_blank" rel="noopener">Flightradar24 的開源 A320 模型</a>（GPL-2.0）重新上色算圖，車子用 <a href="https://github.com/osrf/car_demo" target="_blank" rel="noopener">OSRF 的開源車模</a>（Apache-2.0）。</p><ul class="lic">${LANDMARKS.map(l => { const p = PHOTOS[l.name]; return `<li><b>${esc(l.name)}</b>${p ? `<br><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.t.replace(/ /g, '_'))}" target="_blank" rel="noopener">${esc(p.by)}</a>，${esc(p.lic)}` : ''}</li>`; }).join('')}</ul>`); }
const SH = { dots: '<circle cx="40" cy="40" r="26"/><path d="M29 40h.01M40 40h.01M51 40h.01" stroke-width="5"/>', share: '<path d="M28 34h-6v32h36V34h-6M40 50V14M29 24l11-11 11 11"/>', add: '<rect x="16" y="16" width="48" height="48" rx="11"/><path d="M40 29v22M29 40h22"/>' };
function installDlg() {
  const step = (art, t, d) => `<li>${art}<div><b>${t}</b><p>${d}</p></div></li>`, svg = k => `<svg viewBox="0 0 80 80" aria-hidden="true">${SH[k]}</svg>`;
  openDlg(`<h2>放到 iPhone 桌面</h2>${installed() ? '<p>你已經從桌面開啟了，不用再做一次。</p>' : inApp && isIOS ? '<p class="warn">現在不是在 Safari 裡。先複製網址，再貼到 Safari 開啟。</p><div class="acts"><button type="button" data-act="copyurl">複製網址</button></div>' : ''}
    <ol class="steps">${step(svg('dots'), '點網址列右邊的「⋯」', '一定要用 Safari 開。較舊的 iOS 沒有這顆，直接看下一步。')}${step(svg('share'), '點「分享」', '舊版的分享按鈕在畫面最下面中間。')}${step(svg('add'), '往下滑，點「加入主畫面」', '沒看到就繼續往下滑。')}${step('<img src="icons/icon-180.png" alt="">', '點右上角「加入」', '從桌面打開後，再輸入一次密碼。')}</ol>`);
}
async function settingsDlg() {
  const cfg = await S.syncConfig();
  openDlg(`<h2>設定</h2><label class="check"><input type="checkbox" data-pref="snow" ${pref('snow') ? 'checked' : ''}>地圖上飄雪</label><label class="check"><input type="checkbox" data-pref="relief" ${pref('relief') ? 'checked' : ''}>立體地形（手機發燙時可關掉）</label>
    <h3>同步</h3>${cfg ? `<p>${esc(S.syncState.msg)}</p><div class="acts"><button type="button" data-act="syncnow">立刻同步</button><button type="button" data-act="sharesync">把設定傳給另一支手機或電腦</button></div>` : `
    <details class="more"${matchMedia('(pointer: coarse)').matches ? ' open' : ''}><summary>這是第二支手機</summary><div class="fields"><label>貼上第一支手機傳來的整段文字<textarea name="paste" rows="4" autocapitalize="none"></textarea></label></div></details>
    <details class="more"${matchMedia('(pointer: coarse)').matches ? '' : ' open'}><summary>這是電腦</summary><div class="fields"><label>貼上第一支手機傳來的整段文字<textarea name="paste" rows="4" autocapitalize="none"></textarea></label></div></details>
    <details class="more"><summary>這是第一支手機</summary><ol><li>到 <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">Supabase</a> 註冊，建立免費專案</li><li>打開 SQL Editor，貼上並執行 <button type="button" data-act="copysql">複製 SQL</button></li><li>從專案的 API 設定複製網址和公開金鑰，貼到下面</li></ol>
    <div class="fields"><label>專案網址<input name="url" placeholder="https://xxxx.supabase.co" autocapitalize="none"></label><label>公開金鑰（publishable 或 anon）<input name="key" autocapitalize="none"></label></div></details>
    <p role="alert" class="err"></p><button type="submit" class="go">連線</button>`}${wxNote()}`,
    async f => { const err = $('.err', dlg), t = f.getAll('paste').map(x => x.trim()).find(Boolean) || ''; err.textContent = '連線中'; try {
      const g = k => new RegExp(k + '：(\\S+)').exec(t)?.[1], url = t ? g('專案網址') : f.get('url'), key = t ? g('公開金鑰') : f.get('key');
      if (!url || !key || (t && !g('同步碼'))) throw new Error(t ? '這段文字不完整，請整段重新複製' : '網址和金鑰都要填'); if (/service_role|sb_secret/.test(key)) throw new Error('這是秘密金鑰，請改用公開金鑰');
      await S.connect(url, key, t ? g('同步碼') : ''); dlg.close(); toast(S.syncState.msg); } catch (e) { err.textContent = e.message; } });
}

/* ---- 照片 ---- */
async function shrink(file, max = 1600, quality = 0.82) {
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('這個檔案不是能開啟的照片')); i.src = URL.createObjectURL(file); }); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', quality));
}
document.addEventListener('change', async e => {
  if (e.target.dataset.todo) { const id = e.target.dataset.todo; await S.patch(id, 'todo', { done: true }); return toast('完成了一件'); }
  if (e.target.type !== 'file') return;
  const files = [...e.target.files], { day, stay, ref, item } = e.target.dataset, old = stay ? S.list('photo').filter(p => p.stay === stay) : []; let n = 0;
  for (const f of files) { toast(`正在加入 ${++n} / ${files.length}`, 60000); try { if (ref) await S.addPhoto(await shrink(f, 2200, 0.9), { ref, cap: '', ts: f.lastModified }, 'ticket'); else await S.addPhoto(await shrink(f), { day: +day, ...(stay && { stay }), ...(item && { item }), cap: '', ts: f.lastModified }); } catch (err) { toast(err.message); return; } }
  if (n) { for (const p of old) await S.removePhoto(p.id); toast(ref ? `已放進 ${n} 張票券` : `已加入 ${n} 張照片`); const strip = ref && dlg.open && $('.tickets', dlg); if (strip) { strip.outerHTML = ticketStrip(ref); fillBlobs(dlg); } const d2 = item && dlg.open && $('.duo', dlg); if (d2) { d2.outerHTML = duo(item); fillBlobs(dlg); } }
});

/* ---- 點擊 ---- */
document.addEventListener('click', async e => {
  const b = e.target.closest('button, [data-act]'); if (!b) return; const d = b.dataset;
  if (d.tab) { if (d.tab === 'map' && tab === 'map') return goRegion(); return setTab(d.tab); }
  if (d.day && !d.act) { const n = +d.day; return view.level === 'city' && cityOf(view.city).days.includes(n) ? goCity(view.city, n) : goDay(n); }
  if (b.closest('.catlist')) catBack = $('#dlg h2').textContent;
  if (d.leg) return legDlg(d.leg);
  if (d.stop) return stopView(d.stop);
  if (d.photo) return gallery(d.photo);
  if (d.fly || d.flystop) { const ll = d.fly ? spot(d.fly).ll : llOf(S.items().find(x => x.id === d.flystop)); if (dlg.open) dlg.close(); if (tab !== 'map') setTab('map'); setSnap('peek'); syncPad(); if (d.fly) { view = { level: 'day', city: spot(d.fly).city, day: spot(d.fly).day, wide: true, whole: true }; hud(); renderSheet(); M.setStops([{ id: '', title: spot(d.fly).name, ll }]); } return M.toPlace(ll); }
  if (d.addfood) { const f = spot(d.addfood); return stopDlg({ day: f.day, time: '18:00', type: 'eat', title: f.name, place: f.id, src: 'ai' }); }
  if (d.delexp) { await S.patch(d.delexp, 'expense', { deleted: true }); if (dlg.open) dlg.close(); return toast('已刪除'); }
  if (d.exp) return askWho(() => expenseDlg(S.list('expense').find(x => x.id === d.exp)));
  switch (d.act) {
    // 選擇器固定放在畫面外層，挑照片期間畫面重畫也不會把它換掉
    case 'pick': { const i = $('#picker'); i.value = ''; i.dataset.day = d.day; i.dataset.stay = d.stay || ''; i.dataset.ref = d.ref || ''; i.dataset.item = d.item || ''; i.multiple = !d.stay; return i.click(); }
    case 'insert': return tour?.practice ? tour.practice(d) : stopDlg({ day: +d.day, time: d.time });
    case 'marks': return marksDlg();
    case 'geo': return openDlg(Rail.guide(d.n === undefined ? undefined : +d.n));
    case 'georetry': dlg.close(); if (tab !== 'rail') setTab('rail'); return Rail.retry();
    case 'railnote': return openDlg(Rail.note());
    case 'cars': return openDlg(Rail.cars());
    case 'cash': openDlg(Rail.cars()); return $('#cash', dlg).scrollIntoView({ block: 'start' });
    case 'compare': return compareDlg(d.id);
    case 'shift': return shiftDlg(d.day ? +d.day : S.items().find(x => x.id === d.id).day, d.id);
    case 'edit': return stopDlg(S.items().find(x => x.id === d.id));
    case 'del': { const it = S.items().find(x => x.id === d.id); await S.patch(d.id, it.kind, { deleted: true }); dlg.close(); if (view.day) { M.setStops(stopsOf(view.day)); M.drawRoute(S.items(view.day), false); } return toast(`已刪除「${it.title}」`); }
    case 'delphoto': await S.removePhoto(d.id); dlg.close(); return toast('已刪除');
    case 'share': { const f = new File([await S.blobGet(d.id)], 'trip.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {}); const a = document.createElement('a'); a.href = urls[d.id]; a.download = 'trip.jpg'; return a.click(); }
    case 'fly': return goCity(pickCity.id);
    case 'over': return over(true);
    case 'prev': case 'next': return hero(d.act === 'prev' ? -1 : 1);
    case 'tour': return startTour(true);
    case 'install': return installDlg();
    case 'copyurl': await navigator.clipboard.writeText(location.origin + location.pathname); return toast('已複製網址');
    case 'todo': return $('.alerts').scrollIntoView({ behavior: 'smooth' });
    case 'cat': return catDlg(d.id);
    case 'budget': return setTab('budget');
    case 'showcur': ls('showcur', d.id); for (const k in lastNum) if (!k.startsWith('bar')) delete lastNum[k]; return renderPage(true);
    case 'cap': { const i = $(`[data-form=caps] [name=${d.id}]`); if (i) i.closest('details').open = true; i?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return i?.focus({ preventScroll: true }); }
    case 'expense': return askWho(() => expenseDlg());
    case 'settle': return askWho(settleDlg);
    case 'addleg': return addLegDlg();
    case 'copysql': await navigator.clipboard.writeText(await (await fetch('supabase.sql')).text()); return toast('已複製 SQL');
    case 'whom': look = d.id; renderPage(true); return $('.whom').scrollIntoView({ block: 'center' });
    case 'syncnow': await S.sync(true); return toast(S.syncState.msg);
    case 'sharesync': { const c = await S.syncConfig(), text = `專案網址：${c.url}\n公開金鑰：${c.key}\n同步碼：${await S.syncCode()}`; if (navigator.share) return navigator.share({ text }).catch(() => {}); await navigator.clipboard.writeText(text); return toast('已複製設定'); }
  }
});
document.addEventListener('submit', async e => {
  if (e.target.dataset.form !== 'caps') return; e.preventDefault(); const f = new FormData(e.target);
  for (const k of ['rate', 'eat', 'fun']) await S.patch('set_' + k, 'set', { v: num(f.get(k)) });
  if (f.has('na')) { for (const k of ['na', 'nb']) if (f.get(k).trim()) await S.patch('set_' + k, 'set', { v: f.get(k).trim() }); meSet(f.get('me')); refresh(); }
  document.activeElement?.blur(); renderPage(true); toast('已儲存設定');
});
$('#back').onclick = () => goRegion(); $('#help').onclick = helpDlg; $('#fly').onclick = () => { if (!document.body.classList.contains('airborne')) { hush(); if (M.alive()) return takeoff(9000); try { sessionStorage.setItem('refly', '1'); } catch { /* 無痕模式 */ } location.reload(); } }; /* 手機把地圖的繪圖記憶體收走時，重新載入再飛 */ $('#gear').onclick = settingsDlg;
$('#whole').onclick = () => view.whole ? goCity(view.city, view.day) : goDay(view.day, view.wide || false);
{ // 拖曳底頁
  const grip = $('#grip'), order = ['peek', 'half', 'full']; let y0 = null, h0, moved;
  grip.onpointerdown = e => { y0 = e.clientY; h0 = $('#sheet').offsetHeight; moved = false; grip.setPointerCapture(e.pointerId); };
  grip.onpointermove = e => { if (y0 === null) return; const dy = y0 - e.clientY; if (Math.abs(dy) > 5) { moved = true; $('#sheet').style.transition = 'none'; $('#sheet').style.height = h0 + dy + 'px'; } };
  grip.onpointerup = grip.onpointercancel = () => { if (y0 === null) return; y0 = null; const h = $('#sheet').offsetHeight; $('#sheet').style = ''; setSnap(moved ? order.reduce((a, b) => Math.abs(heightOf[b]() - h) < Math.abs(heightOf[a]() - h) ? b : a) : snap === 'half' ? 'full' : snap === 'full' ? 'peek' : 'half'); if (view.level === 'region' && snap !== 'full') over(false); syncPad(); };
}

/* ---- 沉浸式引導 ---- */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function startTour(manual) {
  if (tour) return; if (dlg.open) dlg.close(); tour = {};
  if (tab !== 'map') setTab('map');
  if (!M.atHome() || document.body.hasAttribute('data-over')) { // 已經在全圖就不重飛；要飛的話先講廢話，說明卡等到了再出來
    const landed = say('start', trip.cities[Math.floor(Math.random() * trip.cities.length)].id); goRegion.keep = true; await goRegion(); await M.quiet(2500); landed(); await wait(700); hush();
  }
  const box = document.createElement('div'); box.id = 'tour'; box.innerHTML = '<div class="hole"></div><div class="card" role="dialog" aria-live="polite"><p></p><div class="demo"></div><div class="tb"><label class="check"><input type="checkbox" checked>下次不再顯示</label><button type="button" class="skip">離開</button><button type="button" class="next">下一步</button></div></div>';
  document.body.append(box); const hole = $('.hole', box), card = $('.card', box); let raf, target, stop;
  let now = null, was, since = 0; // 換目標時用 0.35 秒滑過去，之後每一格都直接貼齊
  const place = () => {
    raf = requestAnimationFrame(place); if (box.hidden) return;
    const el = typeof target === 'function' ? target() : target, b = box.getBoundingClientRect(), q = el?.getBoundingClientRect(), pad = 7, t = performance.now(), on = !!q?.width;
    hole.classList.toggle('none', !on); if (was !== target) { was = target; since = t; }
    const r = on ? { x: q.left - b.left - pad, y: q.top - b.top - pad, w: q.width + pad * 2, h: q.height + pad * 2 } : { x: b.width / 2, y: b.height * 0.4, w: 0, h: 0 }; // 以引導層自己的位置為準，瀏覽器把畫面推移時才不會差一截
    const k = Math.min(1, (t - since) / 350), e = k >= 1 || !now ? 1 : 0.22; now ||= r; for (const c of 'xywh') now[c] += (r[c] - now[c]) * e;
    Object.assign(hole.style, { opacity: 1, left: now.x + 'px', top: now.y + 'px', width: now.w + 'px', height: now.h + 'px' });
    const H = card.offsetHeight, top = r.y, end = r.y + r.h, safe = 'env(safe-area-inset-top)', low = b.height - H - 20; // 說明卡放在不會蓋到目標的那一邊
    if (!on || end + 12 < low - 34) { card.style.top = 'auto'; card.style.bottom = 'calc(20px + env(safe-area-inset-bottom))'; }
    else { card.style.bottom = 'auto'; card.style.top = top - H - 18 > 60 ? `min(${top - H - 18}px, max(60px, ${safe}))` : `max(12px, ${safe})`; }
  };
  const finish = () => { if (!tour) return; tour = null; cancelAnimationFrame(raf); box.remove(); document.body.classList.remove('touring'); try { localStorage.setItem('tour', $('.check input', box).checked ? 'done' : ''); } catch { /* 無痕模式 */ } stop?.(null); };
  // do：等她真的做到才往下；沒有 do 就按下一步
  const step = (text, tgt, o = {}) => new Promise(ok => {
    if (!tour) return ok(null); target = tgt; stop = v => { removeEventListener('tour', on); ok(v); };
    $('p', card).textContent = text; $('.demo', card).innerHTML = o.demo || ''; $('.next', card).hidden = !!o.do; $('.next', card).textContent = o.label || '下一步'; hole.classList.toggle('tap', !!o.do);
    const on = e => { if (e.detail === o.do) stop(e.detail); }; if (o.do) addEventListener('tour', on); $('.next', card).onclick = () => stop('next');
  });
  $('.skip', card).onclick = finish; document.body.classList.add('touring'); place();
  await step('這是我們的旅行地圖。點「高知」，直接飛進城市看看。', () => $('.sign[data-city=kochi] .board'), { do: 'city' }); if (!tour) return;
  target = null; box.hidden = true; await Promise.race([arriving, wait(9000)]); box.hidden = false; if (!tour) return; // 降落時收起暗幕，讓廢話看得到
  await step('線的樣子就是交通方式，數字是當天去的順序。深色數字是我們自己找的，淺色是 Claude 找的。', null, { demo: `<ul class="legend">${['train', 'car', 'ferry', 'bus', 'walk'].map(m => `<li><i class="${m}"></i>${MODES[m]}</li>`).join('')}</ul>` }); if (!tour) return;
  const gap = () => $('#sheet .gap button span'); setSnap('full'); syncPad(); await wait(350); $('#sheet-body').scrollTop = 0; await wait(50);
  const got = new Promise(ok => { tour.practice = d => { tour.practice = null; box.hidden = true; dispatchEvent(new CustomEvent('tour', { detail: 'insert' })); stopDlg({ day: +d.day, time: d.time, type: 'eat', title: '一起吃霜淇淋', cost: 450, note: '', practice: ok }); dlg.addEventListener('close', () => setTimeout(ok, 0, null), { once: true }); }; });
  await step('想加行程，就點兩站中間的「＋」。先試一筆，這是練習，不會存下來。', gap, { do: 'insert' }); if (!tour) return;
  const made = await got; box.hidden = false; if (!tour) return;
  if (made) {
    const li = document.createElement('li'); li.className = 'stopr me fresh'; li.innerHTML = `<time>${made.time}</time><button type="button" tabindex="-1"><span><b>${esc(made.title)}</b>${made.cost ? `<em>每人 ${cash(made, made.cost)}</em>` : ''}</span><span class="ti">${icon(made.type)}</span></button>`;
    const put = () => { const later = $$('#sheet .stopr').find(x => x !== li && toMin($('time', x).textContent) > toMin(made.time)); later ? later.before(li) : $('#sheet .line').append(li); li.scrollIntoView({ block: 'center' }); return li; }; put();
    await step(`就這樣，它排進 ${made.time} 了。填了金額，預算也會自動加上去。`, () => li.isConnected ? li : put()); // 同步進來會重畫清單，被清掉就再放回去
    li.remove(); if (!tour) return;
  }
  await step('再來看錢。點「預算」。', () => $('#tabs [data-tab=budget]'), { do: 'tab:budget' }); if (!tour) return;
  $('[data-g=move]').scrollIntoView({ block: 'center' }); await step('每一類花了多少看這裡，斜線後面是預算。超過時數字會變紅。', () => $('[data-g=move]')); if (!tour) return;
  if (made?.cost) { // 示範這筆花費怎麼推動進度
    const g = $('[data-g=eat]'), add = paidTwd(made) ?? made.cost * rate(), cur = budget().rows[3].used; g.scrollIntoView({ block: 'center' }); g.classList.add('demo-run'); $('number-flow', g).update(Math.round(inCur(cur + add)));
    await step(paidTwd(made) != null || ls('showcur') ? `像剛才那筆 ${cash(made, made.cost)}，會加進「吃喝」。` : `像剛才那筆 ${yen(made.cost)}，換成台幣約 ${ntd(add)}，會加進「吃喝」。`, () => $('[data-g=eat]')); renderPage(); if (!tour) return;
  }
  $('#page [data-act=expense]').scrollIntoView({ block: 'center' });
  await step('買東西時點這裡記一筆，誰該給誰會自動算好。', () => $('#page [data-act=expense]')); if (!tour) return;
  setTab('map'); setSnap('half'); await step('忘記怎麼用，或想放到手機桌面，都點這個問號。', () => $('#help'), { label: '開始用' }); if (tour) party(); finish(); if (isIOS && !installed()) installDlg();
}

/* ---- 啟動 ---- */
/* 開場：鑽進桃園跑道上的飛機，起飛，兩秒到關西。一天只演一次，之後打開直接到地圖 */
const flownKey = 'flown', flown = () => { try { return localStorage.getItem(flownKey) === todayStr(); } catch { return true; } };
const art = u => { const i = new Image(); i.src = u; return i.decode().then(() => true, () => false); }, loadPlane = () => Promise.all([art('images/plane.webp'), art('images/shadow.webp')]).then(l => l.every(Boolean)); let planeArt = flown() ? null : loadPlane();
async function takeoff(patience = 4000) {
  if (M.calm) return goRegion(1200);
  const el = document.createElement('div'); el.id = 'plane'; el.innerHTML = `<div hidden><i></i><b></b></div><p>${esc(trip.quips.start[Math.floor(Math.random() * trip.quips.start.length)])}</p>`; document.body.append(el);
  document.body.classList.add('airborne'); $('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
  if (!await Promise.race([Promise.all([planeArt ??= loadPlane(), M.warm()]).then(l => l.every(Boolean)), wait(patience)])) { el.remove(); document.body.classList.remove('airborne'); return patience > 4000 ? toast('跑道的空照圖抓不到，網路好一點再飛') : goRegion(1200); } // 網路太慢就直接到地圖，下次再飛
  try { localStorage.setItem(flownKey, todayStr()); } catch { /* 無痕模式 */ }
  const craft = $('div', el), [shade, body] = [$('i', el), $('b', el)], cx = innerWidth / 2, cy = fullH() / 2; craft.hidden = false;
  let cut; const skip = new Promise((_, no) => { cut = no; }), on = p => Promise.race([p, skip]); skip.catch(() => {}); let live = true; el.onclick = () => { live = false; cut('skip'); M.halt(); }; // 點一下畫面就跳過
  const pose = (e, nose) => { const h = e * fullH() * 0.16; body.style.backgroundPositionY = `${Math.round(nose) / 7 * 100}%`; body.style.transform = `translateY(${-h * 0.6}px) scale(${1 + e * 0.12})`; shade.style.transform = `translate(${-h * 0.42}px, ${-h * 0.35}px)`; shade.style.opacity = 1 - e * 0.65; shade.style.filter = `blur(${e * 5}px)`; }; // e：離地多高；影子跟著散開
  const play = (ms, f) => new Promise(ok => { const t0 = performance.now(), step = () => { const k = Math.min(1, (performance.now() - t0) / ms); if (live) f(k); if (live && k < 1) requestAnimationFrame(step); else ok(); }; step(); }), ease = k => k * k * (3 - 2 * k);
  try {
    let diving = true; const track = () => { if (!diving || !live) return; const p = M.parked(); craft.style.transform = `translate(${p.x - cx}px, ${p.y - cy}px) scale(${p.k})`; requestAnimationFrame(track); }; track(); // 鏡頭往下鑽時，飛機跟著地面一起變大
    await on(M.toRunway()); diving = false; craft.style.transform = ''; await on(wait(250));
    const T = 1500; play(T * 0.72 + 900, k => { const v = ease(Math.max(0, (k * (T * 0.72 + 900) - T * 0.72) / 900)); pose(v, v * 7); }); // 滑行到最後抬頭離地
    await on(M.roll(T)); const across = M.toKix(2500); await on(wait(500)); el.classList.add('cruise'); await on(wait(1150)); el.classList.remove('cruise'); await on(across);
    play(800, k => { const v = 1 - ease(k); pose(v, v * 3); }); await on(M.touchdown(1700)); await on(wait(250)); // 降落關西：放低、影子合起來、滑行減速
  } catch (e) { if (e !== 'skip') console.warn(e); }
  live = false; M.cruiseOver(); el.classList.add('gone'); const home = goRegion(1700); await wait(500); document.body.classList.remove('airborne'); await home; el.remove();
}
async function enter(t) {
  trip = t; S.setWho(meIs()); S.sync(); setInterval(() => document.visibilityState === 'visible' && S.sync(), 20000); document.body.dataset.tab = 'map'; const any = () => t.cities[Math.floor(Math.random() * t.cities.length)].id;
  let talk; const late = setTimeout(() => { if ($('#gate').hidden) talk = say('start', any(), 2600); }, 700); await mapReady; clearTimeout(late); if (talk) await talk(); $('#gate').hidden = true; document.title = trip.title;
  for (const id of ['sheet', 'tabs', 'tools']) $('#' + id).hidden = false; setSnap('peek');
  M.setTrip(t); S.onChange(refresh); hud(); W.load(t.days, refresh); let again; try { again = sessionStorage.getItem('refly'); sessionStorage.removeItem('refly'); } catch { /* 無痕模式 */ } await (flown() && !again ? goRegion(1100) : takeoff());
  const landed = async () => { while (document.body.classList.contains('airborne')) await wait(200); }; await wait(300); await landed(); // 一落地又按重飛的話，等飛完再量流暢度
  // 落地後才載地形，會頓一下：半秒內好了就直接用，沒好才講廢話等它
  const slow = s => { if (s) { document.body.classList.add('lite'); Snow.toggle(false); } }, still = M.quiet(4000); let read = Promise.resolve();
  if (await Promise.race([still.then(() => 0), wait(600).then(() => 1)])) { const told = say('start', any(), 4200); await still; await landed(); slow(await M.tune()); read = told(); } else M.tune().then(slow);
  let back; try { back = sessionStorage.getItem('tab'); sessionStorage.removeItem('tab'); } catch { /* 無痕模式 */ } if (back && back !== 'map' && tab === 'map') setTab(back);
  const today = trip.days.find(d => d.date === todayStr()); if (today && view.level === 'region' && tab === 'map' && !tour) goCity(today.city, today.n);
  setInterval(() => document.visibilityState === 'visible' && W.load(t.days, refresh), 36e5);
  setTimeout(loadRide, 1500); let seen; try { seen = localStorage.getItem('tour'); } catch { seen = 'done'; }
  if (!seen || !meIs()) await read;
  if (!meIs() && named()) await new Promise(ok => { askWho(ok); dlg.addEventListener('close', () => setTimeout(ok, 60), { once: true }); });
  if (!seen) startTour();
}
addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.open && !tour && !$('.pswp') && tab === 'map' && (view.level !== 'region' || document.body.hasAttribute('data-over'))) goRegion(); });
setInterval(() => trip && tab === 'map' && document.visibilityState === 'visible' && !dlg.open && renderSheet(), 6e4); // 讓「下一步」跟著時間走
addEventListener('syncstate', () => { const el = $('.synced'); if (el) el.outerHTML = syncLine(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; S.sync(); renew(); }); addEventListener('online', () => S.sync());
// 切回來時看有沒有新版，有就重新載入；兩支手機版本不同，金額會算得不一樣
async function renew() {
  if (!trip || dlg.open || tour || $('.pswp') || document.body.classList.contains('airborne')) return;
  const v = await fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => +/shell-v(\d+)/.exec(t)?.[1]).catch(() => 0); if (!(v > VER) || dlg.open) return;
  try { if (sessionStorage.getItem('renewed') === String(v)) return; sessionStorage.setItem('renewed', v); sessionStorage.setItem('tab', tab); } catch { return; }
  location.reload();
}
let sized; addEventListener('resize', () => { if (!trip) return; syncPad(); M.tidy(); clearTimeout(sized); sized = setTimeout(() => { if (dlg.open) return; syncPad(); M.refit(); }, 250); });
dlg.addEventListener('close', () => { const c = catBack; catBack = null; if (c) setTimeout(() => { if (tab === 'budget' && !dlg.open) catDlg(budget().rows.find(r => r.name === c).id); }, 150); });
dlg.addEventListener('close', () => setTimeout(() => { if (trip && !dlg.open) { scrollTo(0, 0); syncPad(); M.refit(); } }, 350));
// 等鍵盤收完、畫面高度穩定再讓地圖起飛
const settled = async () => { scrollTo(0, 0); let h = -1, same = 0; for (let i = 0; i < 14 && same < 3; i++) { const v = (visualViewport?.height || innerHeight) + innerHeight; same = v === h ? same + 1 : 0; h = v; await wait(80); } scrollTo(0, 0); };
navigator.serviceWorker?.register('sw.js'); Snow.start(pref('snow')); Snow.clouds();
const mapReady = M.initMap({ onLost: () => tab === 'map' && !document.body.hasAttribute('data-over') && goRegion(), onZoomOut: () => tab === 'map' && view.level !== 'region' && goRegion(undefined, true), onZoomIn: id => tab === 'map' && view.level === 'region' && !document.body.hasAttribute('data-over') && goCity(id, undefined, true), onAlt: (leg, opt) => legDlg(leg, opt), onCity: id => view.level === 'region' && goCity(id), onStop: id => id && stopView(id), onMark: name => toast(name, 1800) }).then(d => { $('#cloud').textContent = d ? `NASA 衛星雲圖，${+d.slice(5, 7)}/${+d.slice(8)} 拍攝` : ''; });
mapReady.then(() => pref('relief') || M.setRelief(false));
if (!flown()) mapReady.then(M.warm);
const saved = await S.resume();
if (saved) enter(saved);
else {
  $('#gate').hidden = false;
  $('#gate').onsubmit = async e => { e.preventDefault(); const btn = $('#gate button'), msg = $('#gate-msg'); btn.disabled = true; const chat = ['正在翻找鑰匙', '正在跟門口的狸貓對暗號', '正在確認你不是狸貓'], tick = setInterval(() => { chat.push(chat.shift()); msg.textContent = chat[0]; }, 900); msg.textContent = chat[0]; const t = await S.unlock($('#pw').value).catch(() => undefined); if (!t) { btn.disabled = false; clearInterval(tick); msg.textContent = t === null ? '密碼不對，再檢查一次。' : '讀不到行程資料，請確認有連上網路。'; return; } $('#pw').blur(); await settled(); await mapReady; clearInterval(tick); enter(t); };
}
