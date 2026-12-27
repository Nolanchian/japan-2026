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

const seen = new Map(), away = (a, b) => Math.hypot((a[0] - b[0]) * 0.83, a[1] - b[1]) * 111;
const get = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
// 中文、英文的店名先換成日本招牌上的寫法，地圖資料才對得到
const SIGNS = [['ローソン', '羅森|罗森|lawson'], ['ファミリーマート', '全家|family ?mart'], ['セブン-イレブン', '7[- ]?11|7[- ]?eleven|小七|統一超商|セブンイレブン'], ['ミニストップ', 'mini ?stop'], ['スターバックス', '星巴克|starbucks|スタバ'], ['マクドナルド', "麥當勞|麦当劳|mc ?donald'?s|マック(?!ス)"], ['ケンタッキーフライドチキン', '肯德基|kfc'], ['モスバーガー', '摩斯漢堡|摩斯汉堡|摩斯|mos ?burger'], ['マツモトキヨシ', '松本清'], ['ドン・キホーテ', '唐吉[訶诃柯]德|激安殿堂|驚安殿堂|donki|ドンキホーテ|ドンキ(?!ー)'], ['ダイソー', '大創|大创|daiso'], ['ユニクロ', '優衣庫|优衣库|uniqlo'], ['くら寿司', '藏壽司|藏寿司'], ['スシロー', '壽司郎|寿司郎|sushiro'], ['はま寿司', '濱壽司|滨寿司'], ['サイゼリヤ', '薩莉亞|萨莉亚|saizeriya'], ['コメダ珈琲店', '客美多咖啡|客美多|komeda'], ['丸亀製麺', '丸龜製麵|丸龟制面'], ['ヨドバシカメラ', '友都八喜|yodobashi'], ['ビックカメラ', 'bic ?camera'], ['イオン', '永旺|aeon'], ['ポケモンセンター', '寶可夢中心|宝可梦中心|pokemon center'], ['ユニバーサル・スタジオ・ジャパン', '日本環球影城|環球影城|环球影城|usj'], ['かに道楽', '蟹道樂|蟹道乐'], ['一風堂', '一風堂'], ['一蘭', '一蘭拉麵|一兰拉面|一兰|ichiran'], ['無印良品', '无印良品|muji'], ['すき家', 'すき家'], ['吉野家', '吉野家'], ['松屋', '松屋'], ['鳥貴族', '鳥貴族|鸟贵族'], ['551蓬莱', '551(?:蓬萊|蓬莱)?'], ['ガスト', 'gusto'], ['サンドラッグ', 'sundrug'], ['道頓堀グリコサイン', '固力果(?:看板|招牌|跑跑人)?|グリコ(?:サイン|看板)?']];
const WORDS = [['便利商店|便利店|超商', ''], ['第([一二三123])航[廈厦]', '第$1ターミナル'], ['機場|机场', '空港'], ['火車站|火车站|車站|车站|(?<=.)站(?=$|\\s)', '駅'], ['大飯店|飯店|饭店|酒店', 'ホテル'], ['超級市場|超市', 'スーパー'], ['藥妝店?|药妆店?', 'ドラッグストア'], ['百貨公司|百货公司', '百貨店'], ['纜車|缆车', 'ロープウェイ'], ['港塔', 'ポートタワー'], ['咖啡', 'コーヒー'], ['拉麵|拉面', 'ラーメン'], ['燒肉|烧肉', '焼肉'], ['遊客中心|游客中心', '観光案内所']];
let kanji; const table = async () => kanji ??= fetch('kanji.json').then(r => r.json()).then(([a, b]) => { const x = [...a], y = [...b]; return new Map(x.map((c, i) => [c, y[i]])); }).catch(() => { kanji = undefined; return new Map(); });
export async function toJa(q) {
  const t = await table(); q = q.normalize('NFKC'); let sign = '';
  for (const [ja, re] of SIGNS) { const r = new RegExp(re, 'i'); if (r.test(q) || q.includes(ja)) { sign = ja; q = r.test(q) ? q.replace(r, ' ') : q.replace(ja, ' '); break; } }
  for (const [re, ja] of WORDS) q = q.replace(new RegExp(re, 'g'), ja);
  q = [...q].map(c => t.get(c) || c).join('').replace(/\s+/g, ' ').trim(); return { sign, rest: q, all: [sign, q].filter(Boolean).join(' ') };
}
const photon = async (q, near, scale = 0.1) => (await get(`https://photon.komoot.io/api/?limit=10&lang=default&zoom=16&location_bias_scale=${scale}&bbox=${BOX}&lon=${near[0]}&lat=${near[1]}&q=${encodeURIComponent(q)}`)).features.filter(f => f.properties.name).map(f => ({ name: f.properties.name, sub: [f.properties.state, f.properties.city, f.properties.district, f.properties.street].filter(Boolean).join(' '), ll: f.geometry.coordinates }));
const wiki = async q => Object.values((await get(`https://zh.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=4&prop=coordinates|langlinks&lllang=ja&gsrsearch=${encodeURIComponent(q)}`)).query?.pages || {}).sort((a, b) => a.index - b.index).filter(p => p.coordinates).map(p => ({ name: p.langlinks?.[0]?.['*'] || p.title, sub: p.title, ll: [p.coordinates[0].lon, p.coordinates[0].lat] })).filter(h => h.ll[0] > BOX[0] - 2 && h.ll[0] < BOX[2] + 6 && h.ll[1] > BOX[1] - 2 && h.ll[1] < BOX[3] + 2);
const osm = async q => (await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ja&countrycodes=jp&viewbox=${BOX}&q=${encodeURIComponent(q)}`)).map(x => ({ name: x.name || q, sub: x.display_name.split(', ').slice(1, -2).reverse().join(' '), ll: [+x.lon, +x.lat] }));
const gsi = async q => (await get(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`)).slice(0, 6).map(x => ({ name: x.properties.title, sub: '地址', ll: x.geometry.coordinates }));
const has = (h, w) => (h.name + h.sub).replace(/\s/g, '').includes(w), tidyName = s => s.replace(/(支店|本店|店)$/, '');
export async function search(q, near, quick) { // quick：邊打邊找，只問允許這樣用的 Photon 和維基
  q = q.trim(); const key = quick + q + near.map(v => v.toFixed(2)); if (seen.has(key)) return seen.get(key);
  let failed = 0; const tryIt = async f => { try { return await f(); } catch { await new Promise(ok => setTimeout(ok, 700)); try { return await f(); } catch { failed++; return []; } } }, { sign, rest, all } = await toJa(q);
  // 「店名＋地點」要拆開：先找到地點在哪，再找它旁邊的那家店。整句丟出去找不到時，不能只拿店名亂配
  let shop = sign, spot = tidyName(rest); if (!sign && /\s/.test(rest)) { const w = rest.split(' '); shop = w[0]; spot = tidyName(w.slice(1).join(' ')); } if (sign && !rest) spot = ''; const same = s => s.replace(/[\s・]/g, ''), exact = h => same(h.name) === same(all) ? 0 : h.name.startsWith(all) ? 1 : h.name.includes(all) ? 2 : 3;
  let hits = (await tryIt(() => photon(all, near))).filter(h => !spot || !shop || (has(h, shop) && has(h, spot)) || h.name.replace(/\s/g, '') === all.replace(/\s/g, ''));
  if (!shop && !hits.some(h => !exact(h))) hits = [...hits, ...await tryIt(() => photon(all, near, 0.5))]; // 景點本身要排得上來，不能只有它旁邊的停車場
  if (shop && spot && hits.length < 3) {
    const l = await tryIt(() => photon(spot, near)); let at = l.find(h => h.name.includes(spot)) || (await tryIt(() => wiki(spot)))[0] || l.find(h => away(h.ll, near) < 40); if (!at && !quick) at = (await tryIt(() => osm(spot)))[0] || (await tryIt(() => gsi(spot)))[0];
    if (at) { const by = (await tryIt(() => photon(shop, at.ll, 0))).map(h => ({ ...h, km: away(h.ll, at.ll), by: at.name })).filter(h => h.km < 4 && (!sign || has(h, sign.slice(0, 4)))).sort((a, b) => a.km - b.km); hits = [...hits, ...by]; if (!by.length) { if (failed) throw new Error('網路不穩，沒查完，請再按一次「找地點」'); hits.push({ ...at, only: true }); } }
  }
  if (!hits.length && !shop) hits = await tryIt(() => wiki(q)); if (!hits.length && all !== q) hits = await tryIt(() => photon(q, near));
  if (!hits.length && !quick) for (const go of [() => osm(all), () => wiki(q), () => gsi(rest || q)]) { hits = await tryIt(go); if (hits.length) break; }
  if (!hits.length && failed > 1) throw new Error('現在連不上搜尋服務');
  const names = new Set(); hits = hits.filter(h => { const k = h.name + h.ll.map(v => v.toFixed(4)); return !names.has(k) && names.add(k); }); if (!spot || !shop) hits.sort((a, b) => exact(a) - exact(b) || away(a.ll, near) - away(b.ll, near));
  hits = hits.slice(0, 8); if (!failed && (hits.length || !quick)) seen.set(key, hits); return hits;
}
export async function drive(a, b) { const j = await get(`https://router.project-osrm.org/route/v1/driving/${a};${b}?overview=false`); return j.code === 'Ok' ? { how: '開車', min: Math.max(1, Math.round(j.routes[0].duration / 60)) } : null; }
