// 城市地圖上的地標：自己畫的小模型，用來認方位，不寫名字。座標查自 OpenStreetMap
const W = '#fffaf0', B = '#4a352b', O = '#b9794a', G = '#7d9c6c', R = '#c74a33', L = '#7384d8', K = '#33261f';
const roof = (y, w, h = 5) => `<path fill="${B}" d="M${24 - w} ${y}q${w * 0.35} -1 ${w * 0.5} -${h}h${w}q${w * 0.15} ${h - 1} ${w * 0.5} ${h}z"/>`;
const wall = (y, w, h) => `<path fill="${W}" d="M${24 - w} ${y}h${w * 2}v${h}h-${w * 2}z"/>`;
const stone = (y, w) => `<path fill="#a79c90" d="M${24 - w} ${y}h${w * 2}l3 ${46 - y}h-${w * 2 + 6}z"/>`;
const mount = (snow) => `<path fill="${O}" d="M2 46L20 14q3-4 6 0L46 46z"/><path fill="${G}" d="M2 46l9-15 6 6 7-8 7 9 5-5 10 13z"/>${snow ? `<path fill="#fff" d="M14.500 24L20 14q3-4 6 0l5.800 9.500-4.300-2-3.500 4-4-4z"/>` : ''}`;
const ART = {
  castle5: stone(38, 14) + wall(33, 13, 5) + roof(33, 18) + wall(25, 10, 4) + roof(26, 14) + wall(18, 7, 4) + roof(19, 11) + `<path fill="#d9b13b" d="M18 13l1.500-4 1.500 4zM27 13l1.500-4 1.500 4z"/>`,
  castle3: stone(37, 13) + wall(31, 12, 6) + roof(31, 17) + wall(22, 8, 5) + roof(23, 13) + `<path fill="${W}" d="M21 31l3-5 3 5z"/>`,
  tsuten: `<path fill="#d8d3cc" d="M15 46l5-24h8l5 24h-6q-3-9-6 0z"/><path d="M17 38h14M18.500 31h11M20 25h8" /><path fill="${W}" d="M15 16h18l-2 6H17z"/><path fill="${R}" d="M17.500 11h13v5h-13z"/><path fill="${W}" d="M21 7h6v4h-6z"/><path d="M24 7V2"/>`,
  sky: `<path fill="#a9c3dc" d="M9 14h11v32H9zM28 14h11v32H28z"/><path fill="${W}" d="M7 8h34v7H7z"/><circle cx="24" cy="11.500" r="3.200" fill="#a9c3dc"/><path d="M20 26l8 5M20 34l8-5"/>`,
  tall: `<path fill="#a9c3dc" d="M12 30h24v16H12zM15 17h18v13H15zM19 3h11v14H19z"/><path d="M12 36h24M12 41h24M15 23h18M19 10h11"/>`,
  wheel: `<path d="M24 22L15 46M24 22l9 24" stroke-width="2"/><circle cx="24" cy="21" r="17" fill="none" stroke="${R}" stroke-width="2.200"/><path d="M24 4v34M7 21h34M12 9l24 24M36 9L12 33"/><g fill="${W}"><circle cx="24" cy="4" r="2.600"/><circle cx="24" cy="38" r="2.600"/><circle cx="7" cy="21" r="2.600"/><circle cx="41" cy="21" r="2.600"/><circle cx="12" cy="9" r="2.600"/><circle cx="36" cy="33" r="2.600"/><circle cx="36" cy="9" r="2.600"/><circle cx="12" cy="33" r="2.600"/></g>`,
  plane: `<path fill="${W}" d="M4 28l5-1 5 5 11-3L15 15l4-1 16 11 8-2q4 0 3 2t-6 3L14 37q-3 1-5-2z"/><path fill="${L}" d="M4 28l5-1 5 5-5 2z"/>`,
  port: `<path fill="${R}" d="M14 44q7-17 1-32h18q-6 15 1 32z"/><path stroke="#fff" d="M18 44q6-17 1-32M30 44q-6-17-1-32M24 12v32M16.500 20h15M18 28h12M17 36h14"/><path fill="${W}" d="M13 7h22v5H13z"/><path fill="${R}" d="M16 4h16v3H16z"/><path d="M12 45h24" stroke-width="2.400"/>`,
  mount: mount(false), snow: mount(true),
  flat: `<path fill="${O}" d="M2 46l8-23q1-2 4-2h20q3 0 4 2l8 23z"/><path fill="${G}" d="M9 26l1-3q1-2 4-2h20q3 0 4 2l1 3-6 4-5-3-6 4-6-4-4 3z"/>`,
  cone: `<path fill="${G}" d="M3 46q14-6 19-27 2-4 4 0 5 21 19 27z"/><path fill="${O}" d="M18 31q3-6 4-12 2-4 4 0 1 6 4 12l-4-3-2 3-3-3z"/>`,
  bridge: `<path d="M2 36Q8 30 13 12Q24 40 35 12Q40 30 46 36" stroke="${W}" stroke-width="3.400"/><path d="M2 36Q8 30 13 12Q24 40 35 12Q40 30 46 36"/><path d="M18 21v15M24 26v10M30 21v15M8 27v9M40 27v9"/><path fill="${W}" d="M11 9h4v35h-4zM33 9h4v35h-4z"/><path fill="${L}" d="M1 35h46v4H1z"/>`,
  shrine: `<path fill="${R}" d="M4 11q20 5 40 0l-1 6q-19 3-38 0zM11 17h5l-1 29h-5zM32 17h5l1 29h-5zM8 23h32v4H8z"/><path fill="${B}" d="M3 8q21 6 42 0l-1 4q-20 5-40 0z"/>`,
  pine: `<path fill="${B}" d="M22 46q1-12-2-20l4 1q2 8 2 19z"/><g fill="${G}"><ellipse cx="15" cy="26" rx="12" ry="6"/><ellipse cx="33" cy="22" rx="12" ry="6"/><ellipse cx="23" cy="13" rx="12" ry="6.500"/></g>`,
  bath: wall(34, 17, 12) + roof(34, 21, 6) + wall(24, 11, 5) + roof(25, 15, 6) + `<path fill="${W}" d="M20 13h8v6h-8z"/><path fill="${R}" d="M21.500 14.500h5V19h-5z"/>` + roof(13, 7, 4) + `<path fill="${L}" d="M18 38h12v8H18z"/>`,
  house: `<path fill="${O}" d="M8 28h32v18H8z"/><path fill="${B}" d="M5 29l9-11h20l9 11z"/><path fill="${O}" d="M19 16h11v30H19z"/><path fill="${B}" d="M17 17l7.500-11L32 17z"/><path d="M24.500 6V1M22 3h5"/><path fill="${W}" d="M12 33h4v6h-4zM22.500 22h4v6h-4zM33 33h4v6h-4z"/>`,
  gate: `<path fill="${R}" d="M8 21h5v25H8zM35 21h5v25h-5zM8 24h32v5H8z"/><path fill="#3f7f6a" d="M2 22q5-2 7-8h30q2 6 7 8zM13 14q3-1 4-6h14q1 5 4 6z"/>`,
  light: `<path fill="${W}" d="M18 46l2.500-27h7L30 46z"/><path fill="#ffd977" d="M20 12h8v6h-8z"/><path fill="${R}" d="M19 12l5-6 5 6zM17.500 18h13v2.500h-13z"/><path fill="#a79c90" d="M10 46q3-5 8-4h12q5-1 8 4z"/><path stroke="#fff" stroke-width="1.800" d="M31 14l9-3M31 16l9 3M17 14L8 11M17 16l-9 3"/>`,
  statue: `<path fill="#a79c90" d="M15 32h18l2 14H13z"/><path fill="${B}" d="M19 32l1-12q-2-4 1-6h6q3 2 1 6l2 12z"/><circle cx="24" cy="9.500" r="4" fill="${B}"/>`,
  sunk: `<path fill="#8cc4c4" d="M1 34q6-3 11.500 0t11.500 0 11.500 0T47 34v12H1z"/><path fill="${W}" d="M1 26h46v4H1z"/><path fill="#d8d3cc" d="M8 30h4v11H8zM22 30h4v11h-4zM36 30h4v11h-4z"/>`,
  train: `<path fill="#8cc4c4" d="M1 24h46v11H1z"/><path fill="#a79c90" d="M1 38h46v8H1z"/><path fill="${B}" d="M8 14h32l4 5H4z"/><path d="M11 19v19M37 19v19" stroke-width="2.400"/><path fill="${W}" d="M18 26h12v6H18z"/><path fill="${O}" d="M17 34h14v4H17z"/>`,
  olive: `<path d="M9 42Q24 32 40 9" stroke-width="2"/><g fill="${G}"><ellipse cx="15" cy="28" rx="8" ry="3.600" transform="rotate(48 15 28)"/><ellipse cx="25" cy="19" rx="8" ry="3.600" transform="rotate(52 25 19)"/><ellipse cx="29" cy="35" rx="8" ry="3.600" transform="rotate(14 29 35)"/><ellipse cx="38" cy="23" rx="8" ry="3.600" transform="rotate(24 38 23)"/></g><circle cx="19" cy="42" r="4" fill="#5a4a6a"/>`,
};
export const draw = a => `<svg viewBox="0 0 48 48" fill="none" stroke="${K}" stroke-width="1.200" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><g stroke="#fff" stroke-width="4.400">${ART[a]}</g>${ART[a]}</svg>`; // 先描一圈白，在衛星圖上才分得出來
// 名稱、圖、經度、緯度；越前面越優先，擠不下時先藏後面的
export const LANDMARKS = [
  ['大阪城', 'castle5', 135.5259, 34.6874], ['通天閣', 'tsuten', 135.5063, 34.6525], ['天保山摩天輪', 'wheel', 135.4310, 34.6562], ['梅田空中庭園', 'sky', 135.4905, 34.7053], ['關西機場', 'plane', 135.2225, 34.4342], ['阿倍野 HARUKAS', 'tall', 135.5140, 34.6458],
  ['神戶港塔', 'port', 135.1867, 34.6826], ['六甲山', 'mount', 135.2637, 34.7780], ['明石海峽大橋', 'bridge', 135.0209, 34.6166], ['風見雞館', 'house', 135.1895, 34.7014], ['南京町', 'gate', 135.1884, 34.6881],
  ['屋島', 'flat', 134.1019, 34.3573], ['瀨戶大橋', 'bridge', 133.8213, 34.3763], ['飯野山（讚岐富士）', 'cone', 133.8460, 34.2743], ['金刀比羅宮', 'shrine', 133.8094, 34.1840], ['高松城', 'castle3', 134.0520, 34.3488], ['栗林公園', 'pine', 134.0439, 34.3295], ['小豆島橄欖公園', 'olive', 134.2737, 34.4729],
  ['松山城', 'castle3', 132.7657, 33.8457], ['道後溫泉本館', 'bath', 132.7864, 33.8521], ['石鎚山', 'snow', 133.1151, 33.7678], ['下灘站', 'train', 132.5894, 33.6554], ['來島海峽大橋', 'bridge', 132.9846, 34.1153], ['宇和島城', 'castle3', 132.5647, 33.2198], ['佐田岬燈塔', 'light', 132.0149, 33.3431],
  ['高知城', 'castle3', 133.5315, 33.5608], ['坂本龍馬像', 'statue', 133.5755, 33.4986], ['佐田沉下橋', 'sunk', 132.8853, 33.0154], ['足摺岬燈塔', 'light', 133.0203, 32.7240], ['室戶岬燈塔', 'light', 134.1757, 33.2472],
].map(([name, art, lng, lat]) => ({ name, art, ll: [lng, lat] }));
