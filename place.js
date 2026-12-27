// 把使用者貼的文字變成位置：Google／Apple 地圖網址、座標，或用店名、地址搜尋
const BOX = [132.2, 32.6, 135.9, 35.2];
const ok = (lat, lng) => lat > 20 && lat < 46 && lng > 118 && lng < 154 ? [+(+lng).toFixed(6), +(+lat).toFixed(6)] : null;
const N = '(-?\\d{1,3}(?:\\.\\d+)?)', PAIR = new RegExp(`^[(（\\s]*${N}\\s*[,，\\s]\\s*${N}[)）\\s]*$`);
const plain = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };

export function parse(text) {
  text = text.trim(); const link = /https?:\/\/\S+/.exec(text)?.[0], out = { ll: null, name: '', url: '', short: false };
  if (!link) {
    let m = PAIR.exec(text); if (m) return { ...out, ll: ok(+m[1], +m[2]) };
    m = [...text.matchAll(/(\d+)°\s*(\d+)['′]\s*([\d.]+)["″]\s*[NE]/g)]; if (m.length === 2) { const [a, b] = m.map(x => +x[1] + x[2] / 60 + x[3] / 3600); return { ...out, ll: ok(a, b) }; }
    return { ...out, name: text };
  }
  let u; try { u = new URL(link); } catch { return { ...out, name: text.replace(link, '').trim() }; }
  if (/(^|\.)(google\.[a-z.]+|goo\.gl|apple\.com|maps\.apple)$/.test(u.hostname)) out.url = link;
  out.name = text.replace(link, '').trim().split('\n')[0];
  const pin = [...link.matchAll(new RegExp(`!3d${N}!4d${N}`, 'g'))].at(-1); if (pin) out.ll = ok(+pin[1], +pin[2]); // 店家本身的位置，比 @ 後面的畫面中央準
  for (const k of ['coordinate', 'query', 'q', 'll', 'destination', 'daddr']) {
    const v = u.searchParams.get(k); if (!v) continue; const m = PAIR.exec(v);
    if (m) out.ll ||= ok(+m[1], +m[2]); else if (k !== 'll') out.name ||= v;
  }
  const at = new RegExp(`@${N},${N}`).exec(link); if (at) out.ll ||= ok(+at[1], +at[2]);
  const place = /\/maps\/(?:place|search)\/([^/@?]+)/.exec(link); if (place && !PAIR.test(plain(place[1]))) out.name ||= plain(place[1]);
  out.name ||= u.searchParams.get('name') || '';
  out.short = !out.ll && !out.name && /goo\.gl$|maps\.apple$/.test(u.hostname);
  return out;
}

const seen = new Map(), away = (a, b) => Math.hypot((a[0] - b[0]) * 0.83, a[1] - b[1]);
const get = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
const photon = async (q, near) => (await get(`https://photon.komoot.io/api/?limit=8&zoom=16&location_bias_scale=0.1&bbox=${BOX}&lon=${near[0]}&lat=${near[1]}&q=${encodeURIComponent(q)}`)).features.filter(f => f.properties.name).map(f => ({ name: f.properties.name, sub: [f.properties.state, f.properties.city, f.properties.district, f.properties.street].filter(Boolean).join(' '), ll: f.geometry.coordinates })).sort((a, b) => away(a.ll, near) - away(b.ll, near)).slice(0, 6);
const osm = async q => (await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ja&countrycodes=jp&viewbox=${BOX}&q=${encodeURIComponent(q)}`)).map(x => ({ name: x.name || q, sub: x.display_name.split(', ').slice(1, -2).reverse().join(' '), ll: [+x.lon, +x.lat] }));
const gsi = async q => (await get(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`)).slice(0, 6).map(x => ({ name: x.properties.title, sub: '地址', ll: x.geometry.coordinates }));
export async function search(q, near, quick) { // quick：邊打邊找，只問允許這樣用的 Photon
  q = q.trim(); const key = q + near.map(v => v.toFixed(2)); if (seen.has(key)) return seen.get(key);
  let hits = [], failed = 0; const cut = q.replace(/\s+\S+$/, '');
  for (const go of [() => photon(q, near), ...(quick ? [] : [() => osm(q), () => gsi(q)]), ...(cut !== q ? [() => photon(cut, near)] : [])]) { try { hits = await go(); } catch { failed++; } if (hits.length) break; }
  if (!hits.length && failed > 1) throw new Error('現在連不上搜尋服務');
  const names = new Set(); hits = hits.filter(h => { const k = h.name + h.ll.map(v => v.toFixed(3)); return !names.has(k) && names.add(k); });
  if (hits.length || !quick) seen.set(key, hits); return hits;
}
