// 旅程天氣：Open-Meteo，每 3 小時更新，離線時沿用上次結果
import { kvGet, kvSet } from './store.js';
const SPOTS = [ // 山區點用國道 194 號與祖谷的實際高度，不用山頂
  ['osaka', 34.68, 135.50, 10], ['kobe', 34.69, 135.19, 14], ['kagawa', 34.34, 134.05, 13], ['ehime', 33.84, 132.77, 39], ['kochi', 33.56, 133.53, 27], ['pass', 33.80, 133.21, 750], ['iya', 33.88, 133.84, 450]];
let data = null;
const kind = c => c <= 1 ? 'sun' : c === 2 ? 'partly' : c === 3 ? 'cloud' : c < 50 ? 'fog' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'storm' : 'rain';
const word = c => ({ 0: '晴', 1: '晴時多雲', 2: '多雲時晴', 3: '陰', 45: '霧', 48: '霧', 61: '小雨', 63: '雨', 65: '大雨', 66: '凍雨', 67: '凍雨', 71: '小雪', 73: '雪', 75: '大雪', 77: '雪粒', 80: '短暫陣雨', 81: '陣雨', 82: '強陣雨', 85: '陣雪', 86: '強陣雪' })[c] || (c >= 95 ? '雷雨' : '毛毛雨');
export async function load(days, done) {
  data = await kvGet('weather') || null; if (data) done();
  if (data && Date.now() - data.at < 108e5) return;
  const q = i => SPOTS.map(s => s[i]).join(','), url = `https://api.open-meteo.com/v1/forecast?latitude=${q(1)}&longitude=${q(2)}&elevation=${q(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_speed_10m_max&timezone=Asia%2FTokyo&start_date=${days[0].date}&end_date=${days.at(-1).date}`;
  try {
    const res = await fetch(url); if (!res.ok) return;
    const json = await res.json();
    data = { at: Date.now(), spots: Object.fromEntries(SPOTS.map((s, i) => [s[0], json[i].daily])) };
    await kvSet('weather', data); done();
  } catch { /* 離線 */ }
}
export function at(spot, date) {
  const d = data?.spots[spot], i = d ? d.time.indexOf(date) : -1;
  if (i < 0 || d.weather_code[i] == null) return null;
  return { kind: kind(d.weather_code[i]), word: word(d.weather_code[i]), min: Math.round(d.temperature_2m_min[i]), max: Math.round(d.temperature_2m_max[i]), pop: d.precipitation_probability_max[i], rain: d.precipitation_sum[i], snow: d.snowfall_sum[i], wind: Math.round(d.wind_speed_10m_max[i] / 3.6) };
}
export const updated = () => data ? new Date(data.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
export function advice(day) {
  const w = at(day.city, day.date), out = []; if (!w) return out;
  const pass = at('pass', day.date), iya = at('iya', day.date);
  if (day.n === 6 && pass && pass.snow > 0) out.push(`四國山區預報 ${pass.min}° 到 ${pass.max}°、降雪約 ${pass.snow.toFixed(1)} 公分。不要走國道 194 號，走高速公路，出發前查封路。`);
  if (day.n === 8 && iya) out.push(iya.snow > 0 || iya.min <= 0 && iya.rain > 1 ? '祖谷可能下雪或結冰，走宇和島和四萬十川那條比較安全。' : '祖谷目前沒有預報積雪，兩條路線都可以考慮。');
  if (day.n === 5 && w.wind >= 8) out.push(`風速約每秒 ${w.wind} 公尺，海面會晃。出門前先查渡輪有沒有停航，並備好暈船藥。`);
  else if (w.wind >= 9) out.push(`風大，約每秒 ${w.wind} 公尺，港邊和高處體感會更冷。`);
  if (w.rain >= 5 && w.pop >= 60) out.push('雨量不小，帶傘和防水鞋，戶外景點留時間躲雨。');
  if (w.min <= 0) out.push(`清晨約 ${w.min}°，路面和橋上可能結冰。`);
  return out;
}
export const snowLevel = (city, date) => { const w = at(city, date), p = at('pass', date); return w?.kind === 'snow' ? 2.2 : p?.snow > 1 && ['ehime', 'kochi'].includes(city) ? 1.6 : 1; };
