// 本機資料（IndexedDB）、加解密、雙機同步
const DB = 'trip', enc = new TextEncoder(), dec = new TextDecoder();
let db, keys, share, trip, rows = new Map(), listeners = [], syncing = null, again = false;
export const syncState = { on: false, msg: '尚未設定同步', at: 0 };

const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { for (const s of ['kv', 'rows', 'blobs']) r.result.createObjectStore(s); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = (store, mode, fn) => new Promise((ok, no) => {
  const t = db.transaction(store, mode), req = fn(t.objectStore(store));
  t.oncomplete = () => ok(req?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
});
export const kvGet = k => tx('kv', 'readonly', s => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));
export const blobGet = id => tx('blobs', 'readonly', s => s.get(id));

async function derive(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.toLowerCase().replace(/[^a-z0-9]/g, '')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 512));
}
async function useBits(bits) {
  keys = await split(bits); const k = await kvGet('skey'); share = k && await split(k);
}
// 行程檔用密碼解；同步資料另用隨機金鑰，四位數密碼才不會連照片一起賠進去
const split = async b => ({ aes: await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), secret: b64(b.slice(32)) });
export const syncCode = async () => b64(await kvGet('skey'));
async function seal(u8) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, share.aes, u8));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
async function unseal(s) { const u = un64(s); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, share.aes, u.slice(12))); }

async function decryptTrip() {
  const f = await (await fetch('trip-data.json')).json();
  return { f, read: async () => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, keys.aes, un64(f.ct)))) };
}
export async function openSealed(url) { // 和行程檔同一把鑰匙：公開網址上只看得到亂碼
  const u = new Uint8Array(await (await fetch(url)).arrayBuffer()); return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, keys.aes, u.slice(12))], { type: 'image/webp' });
}
async function loadRows() {
  const [ks, vs] = await Promise.all([tx('rows', 'readonly', s => s.getAllKeys()), tx('rows', 'readonly', s => s.getAll())]);
  rows = new Map(ks.map((k, i) => [k, vs[i]]));
}
export async function resume() {
  db = await open();
  navigator.storage?.persist?.();
  const bits = await kvGet('bits');
  if (!bits) return null;
  await useBits(bits);
  try { trip = await (await decryptTrip()).read(); } catch (e) { if (e.name === 'OperationError') return null; throw e; }
  await loadRows();
  return trip;
}
export async function unlock(password) {
  const f = await (await fetch('trip-data.json')).json(), bits = await derive(password, un64(f.salt), f.iter);
  await useBits(bits);
  try { trip = await (await decryptTrip()).read(); } catch { return null; }
  await kvSet('bits', bits); await loadRows();
  return trip;
}

export const onChange = fn => listeners.push(fn);
const emit = () => listeners.forEach(f => f());
const newId = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function writeRow(id, kind, data) {
  const row = { kind, data, t: Math.max(Date.now(), (rows.get(id)?.t || 0) + 1), dirty: true }; // 兩支手機時鐘差幾秒時，後改的也要算新的
  rows.set(id, row); await tx('rows', 'readwrite', s => s.put(row, id));
}
export async function patch(id, kind, change) {
  await writeRow(id, kind, { ...(rows.get(id)?.data || {}), ...change }); emit(); sync();
}
export async function patchAll(list) { for (const [id, kind, change] of list) await writeRow(id, kind, { ...(rows.get(id)?.data || {}), ...change }); emit(); sync(); }
let who = null; export const setWho = k => { who = k; }; // 新增時記下是哪個人加的
export async function add(kind, data) { const id = newId(kind); await patch(id, kind, { ...data, ...(who && { by: who }) }); return id; }

const minutes = t => { const m = /(\d{1,2}):(\d\d)$/.exec(t || ''); return t?.includes('/') ? -1 : m ? m[1] * 60 + +m[2] : 1440; };
export function items(day) {
  const base = new Map(trip.items.map((x, i) => [x.id, { ...x, order: i }]));
  for (const [id, r] of rows) if (r.kind === 'stop' || r.kind === 'leg') base.set(id, { order: 999, ...(base.get(id) || { id, kind: r.kind, options: [] }), ...r.data });
  return [...base.values()].filter(x => x.title && !x.deleted && (!day || x.day === day)).sort((a, b) => a.day - b.day || minutes(a.time) - minutes(b.time) || a.order - b.order);
}
export const list = kind => [...rows].filter(([, r]) => r.kind === kind && !r.data.deleted).map(([id, r]) => ({ id, ...r.data }));

export async function addPhoto(blob, data, kind = 'photo') {
  const id = newId(kind);
  await tx('blobs', 'readwrite', s => s.put(blob, id));
  await writeRow('blob:' + id, 'blob', {}); await writeRow(id, kind, { ...data, ...(who && { by: who }) });
  emit(); sync();
}
export async function removePhoto(id) {
  await tx('blobs', 'readwrite', s => s.delete(id));
  await writeRow('blob:' + id, 'blob', { deleted: true }); await patch(id, rows.get(id)?.kind || 'photo', { deleted: true });
}

/* ---- 同步 ---- */
async function rpc(fn, body, ms = 20000) { // 網路卡住就放棄，下一輪再試，不要讓整個同步停在這裡
  const cfg = await kvGet('sync');
  const headers = { 'Content-Type': 'application/json', apikey: cfg.key };
  if (!cfg.key.startsWith('sb_')) headers.Authorization = 'Bearer ' + cfg.key;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, signal: stop.signal, body: JSON.stringify({ p_secret: share.secret, ...body }) });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    if (e.message === 'bad secret') throw new Error('同步碼不對。請貼上另一支手機傳來的整段設定');
    if (res.status === 404) throw new Error('資料庫還沒建好，請先執行 SQL');
    if (res.status === 401) throw new Error('金鑰不正確');
    throw new Error(e.message || `伺服器回應 ${res.status}`);
  }
  return await res.json();
  } finally { clearTimeout(timer); }
}
export async function connect(url, key, code) {
  url = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  if (!/^https:\/\//.test(url)) throw new Error('網址要以 https:// 開頭');
  const old = await kvGet('sync'), oldKey = await kvGet('skey');
  const k = code ? un64(code) : oldKey || crypto.getRandomValues(new Uint8Array(64)); if (k.length !== 64) throw new Error('同步碼不完整');
  await kvSet('skey', k); share = await split(k);
  await kvSet('sync', { url, key: key.trim() });
  try { await rpc('trip_pull', { p_since: 9e15 }); } catch (e) { await kvSet('sync', old); await kvSet('skey', oldKey); throw e instanceof TypeError ? new Error('連不上這個網址') : e; }
  await kvSet('rev', 0);
  for (const [id, r] of rows) { r.dirty = true; await tx('rows', 'readwrite', s => s.put(r, id)); }
  await sync();
}
const isBig = r => r.kind === 'blob' && !r.data.deleted, dirty = big => [...rows].filter(([, r]) => r.dirty && isBig(r) === big);
const done = async sent => { for (const [id, r] of sent) if (rows.get(id) === r) { r.dirty = false; await tx('rows', 'readwrite', s => s.put(r, id)); } };
async function pushRows() {
  const small = dirty(false);
  for (let i = 0; i < small.length; i += 100) {
    const part = small.slice(i, i + 100);
    await rpc('trip_push', { p_rows: await Promise.all(part.map(async ([id, r]) => ({ id, kind: r.kind, t: r.t, data: await seal(enc.encode(JSON.stringify(r.data))) }))) });
    await done(part);
  }
}
async function pushBlobs() { // 一張傳不上去就先跳過，其他的照傳
  let bad = null;
  for (const [id, r] of dirty(true)) try {
    const blob = await blobGet(id.slice(5));
    if (blob) await rpc('trip_push', { p_rows: [{ id, kind: 'blob', t: r.t, data: await seal(new Uint8Array(await blob.arrayBuffer())) }] }, 90000);
    await done([[id, r]]);
  } catch (e) { bad = e; }
  if (bad) throw bad;
}
async function pullRows() {
  let since = await kvGet('rev') || 0, changed = false, news = false;
  for (;;) {
    const got = await rpc('trip_pull', { p_since: since });
    for (const g of got) {
      since = g.rev; if (g.t <= (rows.get(g.id)?.t ?? -1)) continue;
      let data; try { data = g.kind === 'blob' ? { remote: true } : JSON.parse(dec.decode(await unseal(g.data))); } catch { continue; } // 一筆壞掉不能擋住後面的
      if (g.t <= (rows.get(g.id)?.t ?? -1)) continue; // 解密的時候剛好在這裡改了同一筆
      const row = { kind: g.kind, data, t: g.t, dirty: false };
      rows.set(g.id, row); await tx('rows', 'readwrite', s => s.put(row, g.id)); changed = true; if (!g.id.startsWith('seen_')) news = true;
    }
    if (got.length) await kvSet('rev', since);
    if (got.length < 400) break;
  }
  if (changed) emit();
  return news;
}
// 留下「這支手機幾點收過資料」，另一支才看得出對方更新了沒
const mark = () => writeRow('seen_' + who, 'set', { at: Date.now() });
export const seenAt = k => rows.get('seen_' + k)?.data.at || 0;
export const pending = () => dirty(false).filter(([id]) => !id.startsWith('seen_')).length;
let whole = false; // 整份重新對一次：全部再送、從頭再收，新舊由時間決定，不會蓋掉比較新的
async function pullBlobs() {
  let fetched = 0;
  for (const p of [...list('ticket'), ...list('photo')]) {
    if (await blobGet(p.id)) continue;
    const s = await rpc('trip_get', { p_id: 'blob:' + p.id }, 90000);
    if (!s) continue;
    try { const u = await unseal(s); if (u.length > 100) { await tx('blobs', 'readwrite', st => st.put(new Blob([u], { type: 'image/jpeg' }), p.id)); if (++fetched % 4 === 0) emit(); } } catch { /* 對方剛刪除 */ }
  }
  if (fetched) emit();
}
const say = e => e instanceof TypeError ? '目前離線，連線後會自動同步' : e.name === 'AbortError' ? '網路太慢，等一下會再試' : '同步失敗：' + e.message;
const told = msg => { syncState.msg = msg; dispatchEvent(new Event('syncstate')); };
// 文字和金額一條線、照片另一條線：照片傳很久或傳失敗，都不能擋住記帳
let carrying = null, more = false;
function carry() {
  if (carrying) { more = true; return; }
  carrying = (async () => {
    let bad; do { more = false; bad = null; try { await pushBlobs(); } catch (e) { bad = e; } try { await pullBlobs(); } catch (e) { bad ||= e; } } while (more && !bad);
    carrying = null; if (bad && syncState.msg === '已同步') told('行程和記帳已同步，有照片還沒傳完');
  })();
}
export async function sync(all) {
  if (all) whole = true;
  if (!keys || !share || !await kvGet('sync')) return;
  syncState.on = true;
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    let bad;
    if (!await kvGet('checked')) whole = true; // 以前漏掉的，更新後第一次同步補回來
    do {
      again = false; bad = null; const full = whole; whole = false;
      try {
        if (full) { await kvSet('rev', 0); for (const [, r] of rows) if (!isBig(r)) r.dirty = true; }
        if (who && Date.now() - seenAt(who) > 3e5) await mark();
        await pushRows(); if (await pullRows() && who) { await mark(); await pushRows(); }
        syncState.at = Date.now(); if (full) await kvSet('checked', 1);
      } catch (e) { bad = e; if (full) whole = true; }
    } while (again && !bad);
    syncing = null; told(bad ? say(bad) : '已同步'); if (!(bad instanceof TypeError)) carry();
  })();
  return syncing;
}
export const syncConfig = () => kvGet('sync');
