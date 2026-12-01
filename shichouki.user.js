// ==UserScript==
// @name         シャッフル試聴機
// @namespace    https://github.com/K2-SO-01/shuffle-shichouki
// @version      1.6.0
// @description  Apple Music のサビだけをシャッフルで聴く。気に入った曲はワンタッチでプレイリストへ。
// @match        https://music.apple.com/*
// @grant        none
// @run-at       document-idle
// @noframes
// @inject-into  content
// @updateURL    https://k2-so-01.github.io/shuffle-shichouki/shichouki.user.js
// @downloadURL  https://k2-so-01.github.io/shuffle-shichouki/shichouki.user.js
// ==/UserScript==

function shkMain() {
'use strict';
if (window.top !== window || window.__shk) return; window.__shk = true;

const API = 'https://amp-api.music.apple.com';
const PL_NAME = 'シャッフルで見つけた曲';
const SF = 'jp';

/* ---------------- データソース ---------------- */
const SRC = [
 {cat:'全曲', items:[['完全ランダム','rnd','x','#fa2d48','#a01b6b']]},
 {cat:'ランキング', items:[['日本 トップ100','pl','pl.043a2c9876114d95a4659988497567be','#e0335a','#7a1fa2'],['グローバル トップ100','pl','pl.d25f5d1181894928af76c85c967f8f31','#2b6cdf','#5b2bd6'],['バイラル J-Pop','pl','pl.371ae001334346db8de533581b510a2a','#16b59b','#1569c7'],['バイラル 世界','pl','pl.3de89e62aa3340038e08fa325c3f3f01','#f29f1b','#e03a2f']]},
 {cat:'カラオケ', items:[['カラオケヒット','pl','pl.f12504b4eea745aabde91807638ef0b4','#ff6b3d','#d6266b'],['盛り上がるカラオケ','pl','pl.9763b91792504d9b8502dbb87e8e755e','#ffb627','#ff5e3a'],['カラオケベスト100','pl','pl.581d8c937862460dac59313fcc8a326b','#c2185b','#6a1b9a'],['ボカロ カラオケ','pl','pl.abf64bf4a67142fdaba5418f6c80095d','#00b8d4','#3949ab']]},
 {cat:'ジャンル', items:[['J-Pop','g','27','#ff4f79','#b3205a'],['洋楽ポップ','g','14','#ff8a3d','#e5463b'],['ヒップホップ','g','18','#4a4a4e','#141414'],['R&B','g','15','#7b4ae2','#3d1f8f'],['ロック','g','21','#c62828','#4a0d0d'],['オルタナ','g','20','#607d8b','#263238'],['アニメ','g','29','#29b6f6','#5c6bc0'],['K-Pop','g','51','#ec407a','#ab47bc'],['エレクトロ','g','7','#00c6ae','#0061a8'],['ダンス','g','17','#ff3d9a','#6a2cff'],['歌謡曲','g','30','#d4a373','#8c5a2b'],['演歌','g','28','#8d6e63','#3e2723'],['ジャズ','g','11','#3f51b5','#1a1f4d'],['クラシック','g','5','#a1887f','#5d4037'],['サントラ','g','16','#455a64','#1c2a30'],['メタル','g','1153','#424242','#000'],['レゲエ','g','24','#43a047','#c49000']]},
 {cat:'プレイリスト', items:[['J-ヒップホップ','pl','pl.6ea72717047f41a08d4c708f2af3449d','#262626','#b71c1c'],['洋楽ヒッツ','pl','pl.7d657a836db14d768accd2e6ffd1b0ad','#1e88e5','#8e24aa'],['懐かしの洋楽','pl','pl.c21556629e97453f9672feb9d8f228a3','#f57c00','#6d4c41'],['覇権アニソン','pl','pl.89d598cd24cb4cf89895085a0fa278ec','#ef5350','#7e57c2'],['ボカロ ベスト','pl','pl.4a530db4d222486b8e1baaa0d4cb22dc','#26c6da','#00897b'],['K-Pop 最新','pl','pl.df64d6dd79a842aebabdd2d20ec85b9e','#f06292','#7c4dff']]}
];
const MODES = [[10,'10秒'],[15,'15秒'],[30,'30秒'],['chorus','サビ丸ごと'],['full','フル']];

/* ---------------- 保存 ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('shk_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('shk_' + k, JSON.stringify(v)); } catch (e) {} }
};
try { ['chorus','chorus2'].forEach(k => localStorage.removeItem('shk_' + k)); } catch (e) {}
const st = {
  sel: new Set(LS.get('sel', [])),
  mode: LS.get('mode', 15),
  vol: LS.get('vol', 0.8),
  added: LS.get('added', {}),
  hist: LS.get('hist', []),
  chorus: LS.get('chorus3', {}),
  pid: LS.get('pid', null),
  fresh: LS.get('fresh', true),
  taste: LS.get('taste', { a: {}, g: {} }),
  tm: LS.get('tm', { study: 25, brk: 5, pl: null, plName: '', phase: null, end: 0 }),
  sart: LS.get('sart', {}),
};

/* ---------------- 小物 ---------------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = t => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; };
const ts = s => s.split(':').reduce((a, b) => a * 60 + parseFloat(b), 0);
const R = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let mk = null;
const hdr = () => ({ Authorization: 'Bearer ' + mk.developerToken, 'Music-User-Token': mk.musicUserToken, 'Content-Type': 'application/json' });
const api = (path, opt) => fetch(API + path, Object.assign({ headers: hdr() }, opt || {}));
const conv = x => ({ id: x.id, n: x.attributes.name, a: x.attributes.artistName, al: x.attributes.albumName, p: x.attributes.previews?.[0]?.url, art: x.attributes.artwork?.url || '', dur: (x.attributes.durationInMillis || 0) / 1000, gn: (x.attributes.genreNames || []).find(g => g !== 'ミュージック') || '', lyr: x.attributes.hasTimeSyncedLyrics, ex: x.attributes.contentRating === 'explicit' });
const art = (s, n) => (s.art || '').replace('{w}', n).replace('{h}', n);

/* ---------------- 曲集め ---------------- */
const cache = {};
async function search(term, limit, offset) {
  const j = await api(`/v1/catalog/${SF}/search?types=songs&limit=${limit}&offset=${offset || 0}&term=${encodeURIComponent(term)}`).then(r => r.json());
  return (j.results?.songs?.data || []).map(conv);
}
const KANA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわがぎぐげござじずぜぞだでどばびぶべぼ', ABC = 'abcdefghijklmnoprstuwy';
const WORDS = 'love night summer dream heart fire blue rain star home life run sky time light dance city moon baby world feel tonight forever young 恋 夜 夢 空 春 夏 雨 花 君 涙 光 風 海 星 心 街 青 愛 雪 桜 未来 世界 東京 さよなら'.split(' ');
async function randomBatch() {
  const terms = [...Array(6)].map(() => { const m = Math.random(); return m < .3 ? R([...KANA]) + R([...KANA]) : m < .55 ? R([...ABC]) + R([...ABC]) : R(WORDS); });
  return (await Promise.all(terms.map(t => search(t, 25, Math.floor(Math.random() * 4) * 25).catch(() => [])))).flat();
}
async function load(t, id) {
  if (t === 'rnd') return randomBatch();
  const k = t + id; if (cache[k]) return cache[k];
  let out = [], url = t === 'g' ? `/v1/catalog/${SF}/charts?types=songs&genre=${id}&limit=50` : `/v1/catalog/${SF}/playlists/${id}/tracks?limit=100`;
  for (let i = 0; i < 4 && url; i++) {
    const j = await api(url).then(r => r.json());
    const d = t === 'g' ? j.results?.songs?.[0] : j;
    out = out.concat((d?.data || []).filter(x => x.type === 'songs'));
    url = d?.next || null;
    if (out.length >= (t === 'g' ? 100 : 300)) break;
  }
  return cache[k] = out.map(conv);
}

/* ---------------- サビ検出 ----------------
   1) Apple Music の歌詞データに人の手で付いている「Chorus」タグ
   2) タグが無い・怪しいときは「曲の中で一番繰り返される歌詞のまとまり」
   3) 歌詞が無い曲は試聴音源                                           */
function analyzeTTML(ttml) {
  if (!/begin="/.test(ttml)) return null;
  const dec = t => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
  const raw = [...ttml.matchAll(/<p([^>]*)>([\s\S]*?)<\/p>/g)].map(x => { const b = (x[1].match(/begin="([^"]+)"/) || [])[1], e = (x[1].match(/end="([^"]+)"/) || [])[1]; return b ? { b: ts(b), e: e ? ts(e) : null, x: dec(x[2]) } : null; }).filter(l => l && l.x);
  const divs = []; const re = /<div([^>]*)>([\s\S]*?)<\/div>/g; let m;
  while ((m = re.exec(ttml))) {
    const at = m[1];
    const part = (at.match(/songPart="([^"]+)"/) || [])[1] || '';
    const lines = [...m[2].matchAll(/<p([^>]*)>([\s\S]*?)<\/p>/g)].map(x => {
      const b = (x[1].match(/begin="([^"]+)"/) || [])[1], e = (x[1].match(/end="([^"]+)"/) || [])[1];
      return { b: b ? ts(b) : null, e: e ? ts(e) : null, t: x[2].replace(/<[^>]+>/g, '').replace(/[\s、。，,.!?！？「」『』'"’“”()（）…・~〜-]/g, '').toLowerCase() };
    }).filter(l => l.b != null && l.t.length >= 2);
    if (!lines.length) continue;
    const b = (at.match(/begin="([^"]+)"/) || [])[1], e = (at.match(/end="([^"]+)"/) || [])[1];
    divs.push({ part, b: b ? ts(b) : lines[0].b, e: e ? ts(e) : (lines[lines.length - 1].e || lines[lines.length - 1].b + 4), lines });
  }
  if (!divs.length) return null;
  const cnt = {}; divs.forEach(d => d.lines.forEach(l => cnt[l.t] = (cnt[l.t] || 0) + 1));
  divs.forEach(d => d.rep = d.lines.reduce((a, l) => a + (cnt[l.t] - 1), 0) / d.lines.length);
  // 連続するサビブロックを1つにまとめる
  const groups = [];
  divs.forEach((d, i) => {
    const isCh = /chorus|hook|refrain/i.test(d.part);
    if (!isCh) return;
    const g = groups[groups.length - 1];
    if (g && g.last === i - 1 && d.b - g.e < 4) { g.e = d.e; g.last = i; g.rep = Math.max(g.rep, d.rep); }
    else groups.push({ b: d.b, e: d.e, last: i, rep: d.rep });
  });
  const maxRep = Math.max(...divs.map(d => d.rep));
  let pick = null, how = '';
  if (groups.length) {
    // タグを信用するが、繰り返しがまったく無いタグ（付け間違い）は避ける
    const good = groups.filter(g => g.rep > 0 || maxRep === 0);
    const list = good.length ? good : groups;
    pick = list.find(g => g.b >= 8) || list[0]; how = 'tag';
  } else if (maxRep >= 0.9) {
    const th = Math.max(0.9, maxRep * 0.75);
    const i = divs.findIndex(d => d.rep >= th);
    let e = divs[i].e, j = i;
    while (divs[j + 1] && divs[j + 1].rep >= th && divs[j + 1].b - e < 4) { j++; e = divs[j].e; }
    pick = { b: divs[i].b, e }; how = 'repeat';
  } else {
    const all = divs.flatMap(d => d.lines); let top = null;
    all.forEach(l => { if (cnt[l.t] >= 3 && (!top || cnt[l.t] > cnt[top.t])) top = l; });
    if (top) { pick = { b: top.b, e: top.b + 20 }; how = 'line'; }
  }
  if (!pick) return null;
  const start = Math.max(0, pick.b - 0.7);           // 歌い出しの少し前（前ノリ・ブレス分）から入る
  const len = Math.min(55, Math.max(10, pick.e - start + 0.8));
  return { start, len, how, lines: raw, sections: divs.map(d => ({ b: d.b, e: d.e, ch: /chorus|hook|refrain/i.test(d.part) })) };
}
const pending = {}, secMem = {};
let chorusSaveT = null;
function saveChorus() {
  clearTimeout(chorusSaveT);
  chorusSaveT = setTimeout(() => { const k = Object.keys(st.chorus); if (k.length > 1500) k.slice(0, k.length - 1200).forEach(x => delete st.chorus[x]); LS.set('chorus3', st.chorus); }, 3000);
}
const lyrMem = {};
const withSec = id => st.chorus[id] ? { ...st.chorus[id], sections: secMem[id] } : null;
async function fetchLyrics(id) {
  if (lyrMem[id]) return lyrMem[id];
  try { const res = await api(`/v1/catalog/${SF}/songs/${id}/lyrics`); if (res.ok) { const j = await res.json(); const r = analyzeTTML(j?.data?.[0]?.attributes?.ttml || ''); if (r) { lyrMem[id] = r.lines; secMem[id] = secMem[id] || r.sections; } } } catch (e) {}
  return lyrMem[id] || null;
}
function chorusOf(s) {
  if (s.id in st.chorus) return Promise.resolve(withSec(s.id));
  if (pending[s.id]) return pending[s.id];
  return pending[s.id] = (async () => {
    let r = null;
    try {
      if (s.lyr !== false) {
        const res = await api(`/v1/catalog/${SF}/songs/${s.id}/lyrics`);
        if (res.ok) { const j = await res.json(); const t = j?.data?.[0]?.attributes?.ttml || ''; if (t) r = analyzeTTML(t); }
      }
    } catch (e) {}
    if (r) { secMem[s.id] = r.sections; lyrMem[s.id] = r.lines; }
    st.chorus[s.id] = r ? { start: Math.round(r.start * 10) / 10, len: Math.round(r.len), how: r.how } : null;
    saveChorus();
    delete pending[s.id];
    return withSec(s.id);
  })();
}

/* ---------------- プレイリスト ---------------- */
async function ensurePlaylist() {
  if (st.pid) return st.pid;
  try {
    let url = '/v1/me/library/playlists?limit=100';
    for (let i = 0; i < 5 && url; i++) {
      const j = await api(url).then(r => r.json());
      const f = (j.data || []).find(p => p.attributes?.name === PL_NAME);
      if (f) { st.pid = f.id; LS.set('pid', st.pid); await syncAdded(); return st.pid; }
      url = j.next || null;
    }
  } catch (e) {}
  return null;
}
async function syncAdded() {
  if (!st.pid) return;
  try {
    let url = `/v1/me/library/playlists/${st.pid}/tracks?limit=100`;
    for (let i = 0; i < 10 && url; i++) {
      const j = await api(url).then(r => r.json());
      (j.data || []).forEach(x => {
        const cid = x.attributes?.playParams?.catalogId || x.id;
        if (!st.added[cid]) st.added[cid] = { n: x.attributes.name, a: x.attributes.artistName, art: x.attributes.artwork?.url || '', t: 0 };
      });
      url = j.next || null;
    }
    LS.set('added', st.added);
  } catch (e) {}
}
async function addSongs(items) {
  items = items.filter(s => s && !st.added[s.id]);
  if (!items.length) return 'already';
  const data = items.map(s => ({ id: s.id, type: 'songs' }));
  await ensurePlaylist();
  let ok = false;
  if (st.pid) ok = (await api(`/v1/me/library/playlists/${st.pid}/tracks`, { method: 'POST', body: JSON.stringify({ data }) })).ok;
  if (!ok) {
    const r = await api('/v1/me/library/playlists', { method: 'POST', body: JSON.stringify({ attributes: { name: PL_NAME, description: 'シャッフル試聴機で見つけた曲' }, relationships: { tracks: { data } } }) });
    if (r.ok) { const j = await r.json(); st.pid = j.data?.[0]?.id; LS.set('pid', st.pid); ok = true; }
  }
  if (ok) { items.forEach(s => st.added[s.id] = { n: s.n, a: s.a, art: s.art, t: Date.now() }); LS.set('added', st.added); }
  return ok ? 'ok' : 'fail';
}

/* ---------------- 出会い用: 知ってる曲・アーティスト ---------------- */
const known = new Set();
async function loadKnown() {
  try {
    let url = '/v1/me/library/songs?limit=100';
    for (let i = 0; i < 40 && url; i++) { const j = await api(url).then(r => r.json()); (j.data || []).forEach(x => { const c = x.attributes?.playParams?.catalogId; if (c) known.add(String(c)); }); url = j.next || null; }
    for (const off of [0, 30]) { const j = await api(`/v1/me/recent/played/tracks?limit=30&offset=${off}`).then(r => r.json()).catch(() => ({})); (j.data || []).forEach(x => known.add(String(x.attributes?.playParams?.catalogId || x.id))); }
  } catch (e) {}
}
let histSet = null;
const blocked = s => !!(s && s.ex && mk && mk.restrictedEnabled);  // コンテンツ制限がオンのとき、Explicit の曲は再生できない
const isKnown = id => { if (!histSet) histSet = new Set(st.hist.map(h => h.id)); return known.has(id) || !!st.added[id] || histSet.has(id); };
async function artistsOf(ids) {
  const need = [...new Set(ids)].filter(i => !st.sart[i]);
  for (let i = 0; i < need.length; i += 200) {
    const j = await api(`/v1/catalog/${SF}/songs?ids=${need.slice(i, i + 200).join(',')}&include=artists`).then(r => r.json()).catch(() => ({}));
    (j.data || []).forEach(x => { const a = x.relationships?.artists?.data?.[0]; if (a) st.sart[x.id] = [a.id, a.attributes?.name || x.attributes.artistName]; });
  }
  if (need.length) LS.set('sart', st.sart);
  return ids.map(i => st.sart[i]);
}
const getJ = u => api(u).then(r => r.ok ? r.json() : {}).catch(() => ({}));
async function artistSongs(aid) { const [a, b] = await Promise.all([getJ(`/v1/catalog/${SF}/artists/${aid}/view/top-songs?limit=20`), getJ(`/v1/catalog/${SF}/artists/${aid}/songs?limit=20`)]); return [...(a.data || []), ...(b.data || [])].map(conv); }
async function similarArtists(aid) { const j = await getJ(`/v1/catalog/${SF}/artists/${aid}/view/similar-artists?limit=12`); return (j.data || []).map(x => ({ id: x.id, n: x.attributes.name, art: x.attributes.artwork?.url || '' })); }
async function artistInfo(aid) { const j = await getJ(`/v1/catalog/${SF}/artists/${aid}`); const x = j.data?.[0]; return x ? { id: x.id, n: x.attributes.name, art: x.attributes.artwork?.url || '' } : null; }
async function digArtist(aid, name) { UI.toast(`${name} を深掘り`); const list = await artistSongs(aid); start(list.filter(x => x.id !== P.cur?.id), false, name, true); }
async function digSimilar(aid, name) {
  UI.toast(`${name} に似たアーティストへ`);
  const sims = (await similarArtists(aid)).slice(0, 8);
  const lists = await Promise.all(sims.map(a => getJ(`/v1/catalog/${SF}/artists/${a.id}/view/top-songs?limit=8`).then(j => (j.data || []).map(conv))));
  start(lists.flat(), false, `${name} に似たアーティスト`);
}
async function curArtist() { if (!P.cur) return null; const r = (await artistsOf([P.cur.id]))[0]; return r ? { id: r[0], n: r[1] } : null; }
const LEVELS = [[5, '推し'], [3, '好き'], [2, '好きかも'], [1, '気になる']];
const level = n => (LEVELS.find(([k]) => n >= k) || [0, ''])[1];

/* ---------------- 好みの学習 ----------------
   ♥ = +3、最後まで聴いた = +0.5、4秒以内に飛ばした = -1.5、途中で飛ばした = -0.5
   アーティストとジャンルごとに点数をためて、次に流す曲を選ぶときの「当たりやすさ」に使う */
const primA = a => (a || '').split(/,|、| & | feat\.| ft\.| x | × /i)[0].trim();
let tasteT = null;
function tasteAdd(s, w) {
  if (!s) return;
  const clamp = v => Math.max(-6, Math.min(12, v));
  const a = primA(s.a); if (a) st.taste.a[a] = clamp((st.taste.a[a] || 0) + w);
  if (s.gn) st.taste.g[s.gn] = clamp((st.taste.g[s.gn] || 0) + w * 0.5);
  clearTimeout(tasteT); tasteT = setTimeout(() => {
    for (const k of ['a', 'g']) { const e = Object.entries(st.taste[k]); if (e.length > 600) { e.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])); st.taste[k] = Object.fromEntries(e.slice(0, 500)); } }
    LS.set('taste', st.taste);
  }, 2000);
}
const tasteW = s => Math.max(0.25, Math.min(6, Math.exp(0.3 * ((st.taste.a[primA(s.a)] || 0) + 0.7 * (st.taste.g[s.gn] || 0)))));

/* ---------------- 再生エンジン ---------------- */
const P = {
  pool: [], upcoming: [], infinite: false, played: new Set(),
  cur: null, engine: null, seg: null, busy: false, full: false, back: [], label: '', station: null,
};
const audio = new Audio();
let fadeTimer = null;
function setVol(v, ramp) {
  clearInterval(fadeTimer);
  const target = Math.max(0, Math.min(1, v));
  if (!ramp) { try { mk.volume = target; } catch (e) {} audio.volume = target; return; }
  const from = P.engine === 'pv' ? audio.volume : mk.volume, steps = 10; let i = 0;
  fadeTimer = setInterval(() => { i++; const x = from + (target - from) * i / steps; try { mk.volume = x; } catch (e) {} audio.volume = x; if (i >= steps) clearInterval(fadeTimer); }, ramp / steps);
}
// 確実にサビへ飛ぶ: 再生が始まるのを待ってからシークして、ちゃんと飛べたか確認する
async function seekSure(t) {
  for (let k = 0; k < 8; k++) {
    if (k > 0) for (let i = 0; i < 10 && !(mk.isPlaying && (mk.currentPlaybackDuration || 0) > 0); i++) await sleep(80);
    try { await mk.seekToTime(t); } catch (e) {}
    await sleep(120 + k * 60);
    if (Math.abs((mk.currentPlaybackTime || 0) - t) < 3) return true;
  }
  return false;
}
function stopAll() { audio.pause(); try { mk.pause(); } catch (e) {} }
const segLen = s => {
  if (st.mode === 'chorus') return s.seg?.len || 30;
  if (st.mode === 'full') return Math.max(10, (s.dur || 240) - (s.seg?.start || 0));
  return st.mode;
};

async function playSong(s, opts) {
  opts = opts || {};
  if (blocked(s)) { P.busy = false; return next(); }
  P.busy = true; audio.pause(); P.cur = s; P.played.add(s.id);
  UI.nowPlaying(s, null);
  const c = await chorusOf(s);
  if (!c && !s.p) { try { const j = await api(`/v1/catalog/${SF}/songs/${s.id}`).then(r => r.json()); const x = j.data?.[0]; if (x) Object.assign(s, conv(x)); } catch (e) {} }
  if (P.cur !== s) { P.busy = false; return; }
  try {
    if (c) {
      P.engine = 'mk'; s.seg = { start: c.start, len: c.len, how: c.how, sections: c.sections };
      await mk.setQueue({ song: s.id, startTime: c.start, startPlaying: true }); if (!mk.isPlaying) await mk.play(); if (Math.abs((mk.currentPlaybackTime || 0) - c.start) > 3) await seekSure(c.start);
    } else if (s.p) {
      P.engine = 'pv'; s.seg = { start: 0, len: 30, how: 'preview' };
      try { mk.pause(); } catch (e) {} audio.src = s.p; await audio.play();
    } else { P.busy = false; return next(); }
    setVol(st.vol, 250);
    pushHist(s);
    UI.nowPlaying(s, s.seg);
  } catch (e) {
    P.busy = false;
    if (e && (e.name === 'NotAllowedError' || /not allowed|user gesture|interact/i.test(e.message || ''))) {
      P.needTap = s; UI.setPlaying(false); UI.nowPlaying(s, s.seg); UI.toast('▶ をタップして再生'); return;
    }
    UI.toast('再生できなかった曲を飛ばした'); return next();
  }
  P.busy = false; UI.setPlaying(true); prepUpcoming();
}
/* ---- ステーション（Apple Music の「あなたのステーション」など）をサビだけで回す ---- */
async function startStation(id, name) {
  stopAll(); P.pool = []; P.upcoming = []; P.infinite = false; P.back = []; P.backCur = null; P.full = false;
  P.station = id; P.label = name || 'ステーション'; P.engine = 'mk'; P.cur = null; P.busy = true;
  UI.toast(`${P.label} を再生`);
  try { setVol(0); await mk.setQueue({ station: id }); await mk.play(); }
  catch (e) { P.station = null; P.busy = false; UI.toast('このステーションは再生できなかった'); return; }
  P.busy = false; UI.setPlaying(true); onStationItem();
}
let stationTok = 0;
async function onStationItem() {
  if (!P.station) return;
  const it = mk.nowPlayingItem; if (!it) return;
  const id = String(it.attributes?.playParams?.catalogId || it.playParams?.catalogId || it.id);
  if (P.cur && P.cur.id === id) return;
  const ex = it.attributes?.contentRating === 'explicit' && mk.restrictedEnabled;
  if ((ex || (st.fresh && isKnown(id))) && (P.skipRun || 0) < 8) { P.skipRun = (P.skipRun || 0) + 1; mk.skipToNextItem().catch(() => {}); return; }
  P.skipRun = 0;
  const tok = ++stationTok;
  const s = { id, n: it.title, a: it.artistName, art: it.attributes?.artwork?.url || '', dur: (it.playbackDuration || 0) / 1000, gn: (it.attributes?.genreNames || []).find(g => g !== 'ミュージック') || '' };
  P.busy = true; P.cur = s; setVol(0); UI.nowPlaying(s, null);
  const c = st.mode === 'full' ? null : await chorusOf(s);
  if (tok !== stationTok || !P.station) return;
  try {
    if (st.mode === 'full') s.seg = { start: 0, len: s.dur, how: 'full' };
    else if (c) { s.seg = { start: c.start, len: c.len, how: c.how, sections: c.sections }; await seekSure(c.start); }
    else { const g = Math.min(60, (s.dur || 200) * 0.3); s.seg = { start: g, len: 30, how: 'guess' }; await seekSure(g); }
  } catch (e) {}
  setVol(st.vol, 450); pushHist(s); UI.nowPlaying(s, s.seg); UI.setPlaying(true);
  P.busy = false;
}
function pickOne() {
  if (!P.pool.length) return null;
  let tot = 0; const w = P.pool.map(x => (tot += tasteW(x)));
  let r = Math.random() * tot, i = w.findIndex(v => v >= r); if (i < 0) i = P.pool.length - 1;
  return P.pool.splice(i, 1)[0];
}
function prepUpcoming() {
  while (P.upcoming.length < 6) { const s = pickOne(); if (!s) break; P.upcoming.push(s); }
  P.upcoming.slice(0, 2).forEach(s => chorusOf(s));
  if (P.infinite && P.pool.length < 30) refill();
  UI.queue();
}
let refilling = false;
async function refill() {
  if (!P.infinite || refilling) return; refilling = true;
  try { const b = await randomBatch(); const have = new Set([...P.pool, ...P.upcoming].map(s => s.id)); b.forEach(s => { if (!P.played.has(s.id) && !have.has(s.id) && !blocked(s) && !(st.fresh && isKnown(s.id))) { P.pool.push(s); have.add(s.id); } }); } catch (e) {}
  refilling = false; UI.queue();
}
async function next(user) {
  if (P.cur && P.cur.seg && !P.full && !P.needTap) {
    const p = pos();
    if (user && p) { if (p.c < 4) tasteAdd(P.cur, -1.5); else if (p.c < p.d * 0.5) tasteAdd(P.cur, -0.5); }
    else if (!user) tasteAdd(P.cur, 0.5);
  }
  if (P.station) { P.busy = true; stationTok++; mk.skipToNextItem().catch(() => { P.busy = false; }); setTimeout(() => { P.busy = false; }, 8000); return; }
  if (P.full) { mk.skipToNextItem().catch(() => {}); return; }
  if (P.busy) return;
  let s = P.upcoming.shift() || pickOne();
  if (!s && P.infinite) { UI.toast('曲を集めてる…'); await refill(); s = P.upcoming.shift() || pickOne(); }
  if (!s) { stopAll(); UI.setPlaying(false); UI.toast('全部流し終わった'); return; }
  if (P.backCur) P.back.push(P.backCur);
  P.backCur = s;
  await playSong(s, { fromBack: true });
}
async function prev() {
  if (P.station) { replay(); return; }
  if (P.full) { mk.skipToPreviousItem().catch(() => {}); return; }
  const s = P.back.pop(); if (!s) { replay(); return; }
  if (P.backCur) P.upcoming.unshift(P.backCur);
  P.backCur = s; await playSong(s, { fromBack: true });
}
function replay() { if (!P.cur?.seg) return; if (P.engine === 'mk') mk.seekToTime(P.cur.seg.start); else audio.currentTime = 0; }
async function start(list, inf, label, keepKnown) {
  const m = new Map(); list.forEach(s => s && m.set(s.id, s));
  let arr = [...m.values()].filter(x => !blocked(x));
  if (st.fresh && !keepKnown && !inf) { const f = arr.filter(x => !isKnown(x.id)); if (f.length) arr = f; else UI.toast('全部聴いたことある曲だった'); }
  stopAll(); P.station = null; P.pool = arr; P.upcoming = []; P.played = new Set(); P.infinite = !!inf; P.back = []; P.backCur = null; P.label = label || '';
  if (!P.pool.length && !inf) { UI.toast('流せる曲がない'); return; }
  if (st.mode === 'full') {
    P.full = true; P.engine = 'mk';
    const ids = P.pool.map(s => s.id).sort(() => Math.random() - .5).slice(0, 300);
    await mk.setQueue({ songs: ids, startPlaying: true }); setVol(st.vol); UI.setPlaying(true); return;
  }
  P.full = false; prepUpcoming(); next();
}
async function playOne(s) {
  if (blocked(s)) { UI.toast('コンテンツ制限で再生できない曲'); return; }
  P.station = null; P.pool = []; P.upcoming = []; P.infinite = false; P.label = '';
  if (st.mode === 'full') { P.full = true; P.engine = 'mk'; stopAll(); await mk.setQueue({ song: s.id, startPlaying: true }); setVol(st.vol); P.cur = s; UI.nowPlaying(s, null); UI.setPlaying(true); pushHist(s); return; }
  P.full = false; if (P.backCur) P.back.push(P.backCur); P.backCur = s; playSong(s, { fromBack: true }); UI.queue();
}
function toggle() {
  if (P.needTap) {
    const s = P.needTap; P.needTap = null;
    const go = P.engine === 'pv' ? audio.play() : mk.play();
    Promise.resolve(go).then(async () => { if (P.engine === 'mk' && s.seg) await seekSure(s.seg.start); setVol(st.vol, 300); pushHist(s); UI.setPlaying(true); prepUpcoming(); }).catch(() => { P.needTap = s; });
    return;
  }
  if (!P.cur) { if (st.sel.size) UI.shuffleSelected(); return; }
  if (P.engine === 'pv') { if (audio.paused) { audio.play(); UI.setPlaying(true); } else { audio.pause(); UI.setPlaying(false); } return; }
  if (mk.isPlaying) { mk.pause(); UI.setPlaying(false); } else { mk.play(); UI.setPlaying(true); }
}
function pos() {
  if (!P.cur) return null;
  if (P.full) return { c: mk.currentPlaybackTime || 0, d: mk.currentPlaybackDuration || 0, abs: mk.currentPlaybackTime || 0, full: true };
  const sg = P.cur.seg; if (!sg) return null;
  const abs = P.engine === 'mk' ? (mk.currentPlaybackTime || 0) : audio.currentTime;
  return { c: abs - sg.start, d: segLen(P.cur), abs };
}
let fading = false;
setInterval(() => {
  if (!mk || !P.cur || P.busy) return;
  const playingNow = P.engine === 'pv' ? !audio.paused : mk.isPlaying;
  if (!playingNow && !UI.isOpen()) return;
  const p = pos(); if (!p) return;
  if (UI.isOpen()) UI.progress(p);
  if (P.full) return;
  const playing = P.engine === 'mk' ? mk.isPlaying : !audio.paused;
  if (!playing) return;
  if (p.c >= p.d - 0.5 && !fading) { fading = true; setVol(0.15, 350); next().finally(() => { fading = false; }); }
}, 200);
audio.onended = () => { if (!P.full) next(); };
function pushHist(s) {
  histSet = null;
  st.hist = st.hist.filter(h => h.id !== s.id);
  st.hist.unshift({ id: s.id, n: s.n, a: s.a, art: s.art, p: s.p, lyr: s.lyr, t: Date.now() });
  if (st.hist.length > 200) st.hist.length = 200;
  LS.set('hist', st.hist); UI.refreshList('hist');
}
async function like() {
  const s = P.cur; if (!s) return;
  artistsOf([s.id]);
  if (st.added[s.id]) { UI.toast('もうプレイリストに入ってる'); return; }
  tasteAdd(s, 3);
  const r = await addSongs([s]);
  UI.toast(r === 'ok' ? `「${s.n}」をプレイリストに追加` : '追加できなかった');
  UI.likeState(); UI.refreshList();
}

/* ---------------- UI ---------------- */
const CSS = `
#shk-open{position:fixed;right:20px;bottom:96px;z-index:2147483000;height:44px;padding:0 18px;border-radius:22px;border:0;background:#fa2d48;color:#fff;font:600 14px -apple-system,"Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;box-shadow:0 6px 20px #0005;cursor:pointer}
#shk{--bg:#1e1e1e;--side:#262626;--panel:#232323;--card:#2c2c2e;--line:#3a3a3c;--ink:#f5f5f7;--sub:#9a9aa0;--red:#fa2d48;--hover:#ffffff12;
 position:fixed;inset:0;z-index:2147483001;display:grid;grid-template-columns:232px minmax(0,1fr) 340px;grid-template-rows:minmax(0,1fr) 84px;background:var(--bg);color:var(--ink);
 font:14px/1.4 -apple-system,BlinkMacSystemFont,"SF Pro Text","Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
@media (prefers-color-scheme:light){#shk{--bg:#fff;--side:#f6f6f6;--panel:#fafafa;--card:#f0f0f2;--line:#e3e3e6;--ink:#1d1d1f;--sub:#86868b;--hover:#0000000a}}
#shk[hidden]{display:none}
#shk *{box-sizing:border-box;min-width:0}
#shk button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
#shk ::-webkit-scrollbar{width:10px}#shk ::-webkit-scrollbar-thumb{background:#8884;border-radius:5px;border:3px solid transparent;background-clip:padding-box}
#shk .side{grid-row:1;grid-column:1;background:var(--side);border-right:1px solid var(--line);padding:18px 12px;display:flex;flex-direction:column;gap:4px;overflow:auto}
#shk .brand{font-weight:700;font-size:15px;padding:2px 10px 14px;display:flex;align-items:center;gap:8px}
#shk .brand i{width:22px;height:22px;border-radius:6px;background:linear-gradient(135deg,#fa2d48,#a01b6b);display:inline-block}
#shk .sbox{display:flex;align-items:center;gap:6px;height:32px;border-radius:8px;background:var(--card);padding:0 10px;margin-bottom:12px;border:1px solid transparent}
#shk .sbox:focus-within{border-color:var(--red)}
#shk .sbox input{flex:1;border:0;background:none;color:var(--ink);font:inherit;outline:0}
#shk .nav{display:flex;align-items:center;gap:10px;height:34px;padding:0 10px;border-radius:8px;color:var(--ink);text-align:left;width:100%}
#shk .nav:hover{background:var(--hover)}
#shk .nav.on{background:var(--hover);color:var(--red);font-weight:600}
#shk .nav .ic{width:18px;text-align:center;color:var(--red)}
#shk .nav .ct{margin-left:auto;color:var(--sub);font-size:12px;font-weight:400}
#shk .sideh{font-size:11px;color:var(--sub);font-weight:600;padding:14px 10px 4px}
#shk .keys{margin-top:auto;font-size:11px;color:var(--sub);padding:10px;line-height:1.9}
#shk .keys b{display:inline-block;min-width:20px;padding:0 5px;border-radius:4px;background:var(--card);color:var(--ink);font-weight:600;text-align:center;margin-right:4px}
#shk .main{grid-row:1;grid-column:2;overflow:auto;padding:28px 36px 40px}
#shk h1{font-size:30px;font-weight:800;margin:0 0 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;white-space:nowrap}
#shk h2{font-size:18px;font-weight:700;margin:26px 0 10px}
#shk .pill{height:36px;padding:0 18px;white-space:nowrap;border-radius:18px;background:var(--red);color:#fff;font-weight:600;font-size:14px;display:inline-flex;align-items:center;gap:6px}
#shk .pill:disabled{opacity:.35;cursor:default}
#shk .pill.ghost{background:var(--card);color:var(--red)}
#shk .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:14px}
#shk .tile{position:relative;aspect-ratio:1.6;border-radius:10px;color:#fff;text-align:left;padding:12px;display:flex;align-items:flex-end;font-weight:700;font-size:15px;line-height:1.2;transition:transform .12s;overflow:hidden}
#shk .tile:hover{transform:translateY(-2px)}
#shk .tile::after{content:"";position:absolute;inset:0;border-radius:10px;box-shadow:inset 0 0 0 0 #fff;transition:box-shadow .12s}
#shk .tile.on::after{box-shadow:inset 0 0 0 3px #fff}
#shk .tile .ck{position:absolute;top:9px;right:9px;width:22px;height:22px;border-radius:50%;background:#fff;color:#fa2d48;font-size:13px;font-weight:900;display:none;align-items:center;justify-content:center}
#shk .tile.on .ck{display:flex}
#shk .tile .sh{position:absolute;inset:0;background:linear-gradient(transparent 35%,#000c)}#shk .tile .nm{position:relative}
#shk .tile.stn .ck{display:flex;background:#fa2d48;font-size:0}#shk .tile.stn .ck::before{content:'▶';font-size:10px;color:#fff}
#shk table{width:100%;border-collapse:collapse}
#shk tr.r{height:56px;border-bottom:1px solid var(--line)}
#shk tr.r:hover{background:var(--hover)}
#shk tr.r.cur{color:var(--red)}
#shk td{padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:0}
#shk td.art{width:56px;padding-left:4px}#shk td.art img{width:40px;height:40px;border-radius:5px;display:block;background:var(--card)}
#shk td.t{width:42%;font-weight:500}#shk td.a{color:var(--sub)}#shk td.x{width:120px;text-align:right;color:var(--sub);font-size:12px}
#shk td.b{width:96px;text-align:right}
#shk .ib{width:32px;height:32px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--red);font-size:15px}
#shk .ib:hover{background:var(--hover)}#shk .ib.off{color:var(--sub)}
#shk .empty{color:var(--sub);padding:40px 0;text-align:center}
#shk .np{grid-row:1;grid-column:3;background:var(--panel);border-left:1px solid var(--line);padding:24px 22px;overflow:auto;display:flex;flex-direction:column}
#shk .np .big{width:100%;aspect-ratio:1;border-radius:10px;background:var(--card) center/cover;box-shadow:0 14px 40px #0006}
#shk .np .t{font-size:19px;font-weight:700;margin-top:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shk .np .a{color:var(--sub);font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shk .tag{display:inline-flex;margin-top:10px;font-size:12px;font-weight:600;padding:3px 9px;border-radius:6px;background:#fa2d4822;color:var(--red);align-self:flex-start}
#shk .tag.pv{background:var(--card);color:var(--sub)}
#shk .map{position:relative;height:26px;margin-top:14px;border-radius:5px;background:var(--card);overflow:hidden}
#shk .map i{position:absolute;top:0;bottom:0;background:#fa2d4840}
#shk .map i.sel{background:#fa2d48aa}
#shk .map b{position:absolute;top:0;bottom:0;width:2px;background:var(--ink);transition:left .2s linear}
#shk .maplab{display:flex;justify-content:space-between;color:var(--sub);font-size:11px;margin-top:4px}
#shk .np h3{font-size:13px;color:var(--sub);font-weight:600;margin:22px 0 6px}
#shk .q{display:flex;align-items:center;gap:10px;padding:6px 4px;border-radius:8px}
#shk .q:hover{background:var(--hover)}
#shk .q img{width:38px;height:38px;border-radius:5px;background:var(--card);flex:none}
#shk .q .m{flex:1}#shk .q .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#shk .q .m div+div{color:var(--sub);font-size:12px}
#shk .q .w{font-size:11px;color:var(--sub)}
#shk .bar{grid-row:2;grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);align-items:center;gap:20px;padding:0 20px;border-top:1px solid var(--line);background:var(--side)}
#shk .now{display:flex;align-items:center;gap:12px}
#shk .now img{width:52px;height:52px;border-radius:6px;background:var(--card);flex:none}
#shk .now .m{flex:1}#shk .now .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#shk .now .m div+div{color:var(--sub);font-size:13px}
#shk .lk{font-size:20px;color:var(--sub);width:36px;height:36px;border-radius:50%}
#shk .lk.on{color:var(--red)}#shk .lk:hover{background:var(--hover)}
#shk .ctr{display:flex;flex-direction:column;align-items:center;gap:6px}
#shk .btns{display:flex;align-items:center;gap:22px}
#shk .btns button{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center}
#shk .btns button:hover{background:var(--hover)}
#shk .btns svg{fill:var(--ink)}
#shk .btns .pp{width:46px;height:46px;background:var(--ink)}#shk .btns .pp svg{fill:var(--bg)}
#shk .prog{display:flex;align-items:center;gap:10px;width:100%;font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
#shk .track{flex:1;height:4px;border-radius:2px;background:var(--line);overflow:hidden;cursor:pointer}
#shk .track i{display:block;height:100%;width:0;background:var(--red)}
#shk .rt{display:flex;align-items:center;justify-content:flex-end;gap:14px}
#shk .seg{display:flex;background:var(--card);border-radius:8px;padding:2px}
#shk .seg button{height:28px;padding:0 10px;border-radius:6px;font-size:12px;color:var(--sub);font-weight:600;white-space:nowrap}
#shk .seg button.on{background:var(--bg);color:var(--ink);box-shadow:0 1px 3px #0003}
#shk input[type=range]{width:90px;accent-color:var(--red)}
#shk .close{width:32px;height:32px;border-radius:8px;color:var(--sub);font-size:16px}#shk .close:hover{background:var(--hover);color:var(--ink)}
#shk .toast{position:fixed;left:50%;top:22px;transform:translate(-50%,-12px);background:var(--ink);color:var(--bg);padding:9px 18px;border-radius:20px;font-weight:600;font-size:13px;opacity:0;pointer-events:none;transition:.2s;z-index:3}
#shk .toast.on{opacity:1;transform:translate(-50%,0)}
#shk .imp{display:flex;gap:8px;margin:6px 0 4px}
#shk .imp input{flex:1;height:36px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 12px;font:inherit}
#shk .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:18px}
#shk .acard{text-align:center;padding:8px;border-radius:12px}#shk .acard:hover{background:var(--hover)}
#shk .aimg{width:100%;aspect-ratio:1;border-radius:50%;background:var(--card) center/cover;box-shadow:0 6px 18px #0004}
#shk .aimg.big{width:180px;flex:none}
#shk .an{font-weight:600;margin-top:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shk .lv{color:var(--red);font-size:12px;font-weight:600;margin-top:2px}
#shk .ahead{display:flex;align-items:center;gap:28px;margin-bottom:10px}
#shk .alink{text-align:left;max-width:100%}#shk .alink:hover{text-decoration:underline;color:var(--ink)}
#shk .dig{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}#shk .dig .pill{height:32px;padding:0 13px;font-size:13px}
@media (max-width:1180px){#shk{grid-template-columns:220px minmax(0,1fr)}#shk .np{display:none}}
@media (max-width:860px){#shk .bar{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}#shk .rt{display:none}}
#shk .lyr{margin-top:16px;min-height:96px}
#shk .lyr div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:all .2s}
#shk .lyr .l0,#shk .lyr .l2{color:var(--sub);font-size:13px;opacity:.7}
#shk .lyr .l1{font-size:19px;font-weight:800;margin:4px 0;white-space:normal;line-height:1.35}
#shk .tmchip{position:fixed;top:14px;right:360px;z-index:4;height:32px;padding:0 14px;border-radius:16px;background:var(--red);color:#fff;font-weight:700;font-variant-numeric:tabular-nums;box-shadow:0 4px 14px #0005}
#shk .tmchip.brk{background:#1fa37a}
#shk .tmcard{background:var(--card);border-radius:16px;padding:24px;text-align:center;max-width:460px}
#shk .tmph{color:var(--sub);font-weight:600}
#shk .tmclk{font-size:64px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:1px;margin:4px 0 14px}
#shk .tmbtns{display:flex;gap:10px;justify-content:center}
#shk .exam{margin-top:14px;font-size:15px;color:var(--sub)}#shk .exam b{color:var(--red);font-size:22px}
#shk .seg.big{display:inline-flex}#shk .seg.big button{height:34px;padding:0 16px;font-size:14px}
#shk .tsel{height:38px;min-width:240px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 10px;font:inherit}
@media (max-width:1180px){#shk .tmchip{right:16px}}
#shk .mtabs,#shk .sheetx,#shk .msearch{display:none}
@media (max-width:760px){
 #shk-open{right:12px;bottom:calc(150px + env(safe-area-inset-bottom));height:40px;padding:0 14px;font-size:13px}
 #shk{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto auto;font-size:15px;padding-top:env(safe-area-inset-top)}
 #shk .side,#shk .keys{display:none}
 #shk .main{grid-row:1;grid-column:1;padding:16px 16px 24px;-webkit-overflow-scrolling:touch}
 #shk h1{font-size:28px;gap:8px;margin-bottom:12px}
 #shk h1 .pill{height:34px;padding:0 14px;font-size:13px}
 #shk h2{font-size:19px;margin:22px 0 10px}
 #shk .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 #shk .tile{font-size:14px;padding:10px}
 #shk .tile:hover{transform:none}
 #shk .agrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
 #shk .acard{padding:4px}#shk .an{font-size:13px}
 #shk .ahead{flex-direction:column;align-items:flex-start;gap:14px}#shk .aimg.big{width:140px}
 #shk td.a,#shk td.x{display:none}#shk td.t{width:auto}#shk td.b{width:84px}
 #shk tr.r{height:60px}#shk .ib{width:38px;height:38px}
 #shk .msearch{display:block;margin:0 0 14px}#shk .msearch input{width:100%;height:40px;border-radius:10px;border:0;background:var(--card);color:var(--ink);padding:0 14px;font-size:16px;outline:0}
 #shk .imp{flex-direction:column}
 #shk .mtabs{grid-row:3;grid-column:1;display:flex;background:var(--side);border-top:1px solid var(--line);padding:4px 4px calc(4px + env(safe-area-inset-bottom))}
 #shk .mtabs .nav{flex:1;flex-direction:column;justify-content:center;gap:0;height:52px;padding:0;font-size:10px;color:var(--sub);background:none;border-radius:0}
 #shk .mtabs .nav b{font-size:20px;line-height:1.1;font-weight:400}
 #shk .mtabs .nav.on{color:var(--red);background:none}
 #shk .bar{grid-row:2;grid-column:1;display:flex;align-items:center;gap:6px;padding:8px 10px;margin:0 8px 6px;border:0;border-radius:14px;background:var(--card);box-shadow:0 4px 18px #0005;position:relative}
 #shk .now{flex:1}#shk .now img{width:44px;height:44px}#shk .now .m div{font-size:14px}#shk .now .m div+div{font-size:12px}
 #shk .ctr{flex:none;gap:0}#shk .prog{position:absolute;left:14px;right:14px;bottom:3px;width:auto}#shk .prog span{display:none}#shk .track{height:2px}
 #shk .btns{gap:2px}#shk #shk-prev{display:none}#shk .btns .pp{width:40px;height:40px;background:none}#shk .btns .pp svg{fill:var(--ink)}
 #shk .rt{display:none}
 #shk .np{display:none}
 #shk.sheet .np{display:flex;position:fixed;inset:0;bottom:auto;height:calc(100% - 252px - env(safe-area-inset-bottom) - env(safe-area-inset-bottom));overflow:auto;z-index:2;border:0;padding:calc(10px + env(safe-area-inset-top)) 24px 10px;background:var(--panel)}
 #shk.sheet .sheetx{display:block;align-self:center;font-size:26px;color:var(--sub);height:32px;margin-bottom:6px}
 #shk.sheet .np .big{width:min(100%,46vh);align-self:center}
 #shk.sheet .main{visibility:hidden}
 #shk.sheet .bar{flex-direction:column;align-items:stretch;margin:0;border-radius:0;background:var(--panel);box-shadow:none;padding:6px 24px 10px;height:190px;justify-content:center;gap:12px;position:relative;z-index:3}
 #shk.sheet .now{display:none}
 #shk.sheet .ctr{align-items:stretch;gap:12px}#shk.sheet .prog{position:static;width:100%}#shk.sheet .prog span{display:inline}#shk.sheet .track{height:4px}
 #shk.sheet .btns{justify-content:center;gap:34px}#shk.sheet #shk-prev{display:flex}#shk.sheet .btns .pp{width:62px;height:62px;background:var(--ink)}#shk.sheet .btns .pp svg{fill:var(--bg)}
 #shk.sheet .rt{display:flex;justify-content:center}#shk.sheet .rt input,#shk.sheet .rt .close{display:none}
 #shk.sheet .seg button{padding:0 9px}
 #shk .toast{top:calc(14px + env(safe-area-inset-top))}
 #shk .tmchip{top:calc(8px + env(safe-area-inset-top));right:12px;height:28px;font-size:12px}
 #shk .tmclk{font-size:54px}
 #shk.sheet .lyr .l1{font-size:20px}
}
`;
const ICON = {
  play: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M7 4.5v15c0 .8.9 1.3 1.6.9l12.2-7.5c.6-.4.6-1.3 0-1.7L8.6 3.6C7.9 3.2 7 3.7 7 4.5z"/></svg>',
  pause: '<svg width="20" height="20" viewBox="0 0 24 24"><rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/></svg>',
  next: '<svg width="24" height="20" viewBox="0 0 32 24"><path d="M2 5v14c0 .8.9 1.2 1.5.8L14 13.1V19c0 .8.9 1.2 1.5.8l11-7c.6-.4.6-1.2 0-1.6l-11-7C14.9 3.8 14 4.2 14 5v5.9L3.5 4.2C2.9 3.8 2 4.2 2 5z"/></svg>',
  prev: '<svg width="24" height="20" viewBox="0 0 32 24"><g transform="translate(32 0) scale(-1 1)"><path d="M2 5v14c0 .8.9 1.2 1.5.8L14 13.1V19c0 .8.9 1.2 1.5.8l11-7c.6-.4.6-1.2 0-1.6l-11-7C14.9 3.8 14 4.2 14 5v5.9L3.5 4.2C2.9 3.8 2 4.2 2 5z"/></g></svg>',
};
const UI = {};
(function buildUI() {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const open = document.createElement('button'); open.id = 'shk-open'; open.textContent = '⤮ 試聴機'; document.body.append(open);
  const root = document.createElement('div'); root.id = 'shk'; root.hidden = true;
  root.innerHTML = `
  <aside class="side">
    <div class="brand"><i></i>シャッフル試聴機</div>
    <label class="sbox"><span style="color:var(--sub)">⌕</span><input id="shk-q" placeholder="検索（全楽曲）"></label>
    <button class="nav on" data-view="find"><span class="ic">◎</span>見つける</button>
    <button class="nav" data-view="search"><span class="ic">⌕</span>検索結果</button>
    <div class="sideh">ライブラリ</div>
    <button class="nav" data-view="added"><span class="ic">♥</span>追加した曲<span class="ct" id="shk-ca"></span></button>
    <button class="nav" data-view="artists"><span class="ic">★</span>アーティスト図鑑<span class="ct" id="shk-cr"></span></button>
    <button class="nav" data-view="timer"><span class="ic">⏱</span>勉強タイマー</button>
    <button class="nav" data-view="hist"><span class="ic">↺</span>履歴<span class="ct" id="shk-ch"></span></button>
    <div class="keys"><b>Space</b>再生/停止<br><b>→</b>次 <b>←</b>前の曲<br><b>L</b>プレイリストに追加<br><b>R</b>サビ頭から <b>D</b>この人をもっと<br><b>F</b>初めての曲だけ ON/OFF<br><b>1</b>〜<b>5</b>長さ切替<br><b>↑↓</b>音量 <b>/</b>検索 <b>Esc</b>閉じる</div>
  </aside>
  <main class="main" id="shk-main"></main>
  <section class="np" id="shk-np"></section>
  <footer class="bar">
    <div class="now"><img id="shk-nart" alt=""><div class="m"><div id="shk-nt">—</div><div id="shk-na"></div></div><button class="lk" id="shk-lk" title="プレイリストに追加 (L)">♡</button></div>
    <div class="ctr">
      <div class="btns"><button id="shk-prev" title="前の曲 (←)">${ICON.prev}</button><button class="pp" id="shk-pp" title="再生/停止 (Space)">${ICON.play}</button><button id="shk-next" title="次 (→)">${ICON.next}</button></div>
      <div class="prog"><span id="shk-c">0:00</span><div class="track" id="shk-track"><i id="shk-pg"></i></div><span id="shk-d">0:00</span></div>
    </div>
    <div class="rt"><div class="seg" id="shk-seg"></div><input type="range" id="shk-vol" min="0" max="1" step="0.01" title="音量 (↑↓)"><button class="close" id="shk-close" title="閉じる (Esc)">✕</button></div>
  </footer>
  <button class="tmchip" id="shk-tm" hidden></button>
  <nav class="mtabs"><button class="nav on" data-view="find"><b>◎</b>見つける</button><button class="nav" data-view="search"><b>⌕</b>検索</button><button class="nav" data-view="added"><b>♥</b>追加</button><button class="nav" data-view="artists"><b>★</b>図鑑</button><button class="nav" data-view="hist"><b>↺</b>履歴</button></nav>
  <div class="toast" id="shk-toast"></div>`;
  document.body.append(root);
  const $ = id => root.querySelector('#shk-' + id);
  const isMobile = () => matchMedia('(max-width: 760px)').matches;
  root.addEventListener('submit', e => { if (e.target.id === 'shk-msf') { e.preventDefault(); const v = root.querySelector('#shk-q2').value; root.querySelector('#shk-q2').blur(); doSearch(false, v); } });
  let view = 'find', searchRes = [], lastQ = '', searchOff = 0;
  let recs = { stations: [], playlists: [] };
  UI.loadRecs = async () => {
    try {
      const j = await api('/v1/me/recommendations?limit=30').then(r => r.json());
      const items = (j.data || []).flatMap(x => x.relationships?.contents?.data || []);
      const seen = new Set();
      recs.stations = items.filter(y => y.type === 'stations' && !seen.has(y.id) && seen.add(y.id)).map(y => ({ id: y.id, n: y.attributes?.name || 'ステーション', art: y.attributes?.artwork?.url || '' }));
      recs.stations.sort((a, b) => (/^ra\.u-/.test(b.id) ? 1 : 0) - (/^ra\.u-/.test(a.id) ? 1 : 0));
      recs.playlists = items.filter(y => y.type === 'playlists' && /^pl\.(pm-|[0-9a-f]{32})/.test(y.id) && !seen.has(y.id) && seen.add(y.id)).slice(0, 12).map(y => ({ id: y.id, n: y.attributes?.name || 'プレイリスト', art: y.attributes?.artwork?.url || '' }));
      if (view === 'find') { const y = $('main').scrollTop; render(); $('main').scrollTop = y; }
    } catch (e) {}
  };
  const artTile = (o, cls, extra) => `<button class="tile ${cls}" ${extra} style="background:#333 url('${esc(art(o, 400))}') center/cover"><span class="sh"></span><span class="nm">${esc(o.n)}</span><span class="ck">✓</span></button>`;
  const recsHTML = () => (recs.stations.length ? `<h2>あなたのステーション</h2><div class="grid">${recs.stations.map(o => artTile(o, 'stn', `data-stn="${esc(o.id)}" data-n="${esc(o.n)}"`)).join('')}</div>` : '') +
    (recs.playlists.length ? `<h2>あなたにおすすめ</h2><div class="grid">${recs.playlists.map(o => artTile(o, st.sel.has('pl|' + o.id) ? 'on' : '', `data-k="${esc('pl|' + o.id)}"`)).join('')}</div>` : '');

  UI.toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(UI.toast.t); UI.toast.t = setTimeout(() => e.classList.remove('on'), 1800); };
  UI.setPlaying = v => { $('pp').innerHTML = v ? ICON.pause : ICON.play; };
  UI.likeState = () => { const on = !!(P.cur && st.added[P.cur.id]); $('lk').textContent = on ? '♥' : '♡'; $('lk').classList.toggle('on', on); };
  UI.counts = () => { $('ca').textContent = Object.keys(st.added).length || ''; $('ch').textContent = st.hist.length || ''; const ar = new Set(Object.keys(st.added).map(id => st.sart[id]?.[0]).filter(Boolean)); $('cr').textContent = ar.size || ''; };

  function drawSeg() { $('seg').innerHTML = MODES.map(([v, l], i) => `<button data-m="${v}" class="${String(v) === String(st.mode) ? 'on' : ''}" title="${i + 1}">${l}</button>`).join(''); }
  function setMode(v) { st.mode = isNaN(+v) ? v : +v; LS.set('mode', st.mode); drawSeg(); UI.queue(); if (P.cur && !P.full) UI.nowPlaying(P.cur, P.cur.seg); }
  $('seg').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };
  drawSeg();
  $('vol').value = st.vol;
  $('vol').oninput = e => { st.vol = +e.target.value; LS.set('vol', st.vol); setVol(st.vol); };

  // ---- 中央 ----
  const rowsHTML = (arr, kind) => arr.length ? `<table>${arr.map((s, i) => `<tr class="r${P.cur?.id === s.id ? ' cur' : ''}" data-i="${i}" data-k="${kind}"><td class="art"><img src="${esc(art(s, 80))}" loading="lazy" alt=""></td><td class="t">${esc(s.n)}</td><td class="a">${esc(s.a)}</td><td class="x">${kind === 'hist' ? esc(new Date(s.t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) : ''}</td><td class="b"><button class="ib" data-act="play" title="サビを再生">▶</button><button class="ib${st.added[s.id] ? '' : ' off'}" data-act="add" title="プレイリストに追加">${st.added[s.id] ? '♥' : '♡'}</button></td></tr>`).join('')}</table>` : `<div class="empty">${kind === 'search' ? '左上の検索窓から探せる' : 'まだ何もない'}</div>`;
  const addedArr = () => Object.entries(st.added).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.t || 0) - (a.t || 0));
  function listOf(kind) { return kind === 'search' ? searchRes : kind === 'added' ? addedArr() : kind === 'hist' ? st.hist : kind === 'aliked' ? aLiked : []; }
  function render() {
    const m = $('main');
    root.querySelectorAll('.nav').forEach(n => n.classList.toggle('on', n.dataset.view === (view === 'artist' ? 'artists' : view)));
    UI.counts();
    if (view === 'find') {
      m.innerHTML = `<h1>見つける <button class="pill" id="shk-go" ${st.sel.size ? '' : 'disabled'}>⤮ シャッフル${st.sel.size ? `（${st.sel.size}）` : ''}</button>${st.sel.size ? '<button class="pill ghost" id="shk-clr">選択解除</button>' : ''}<button class="pill ${st.fresh ? '' : 'ghost'}" id="shk-fresh" title="F">✦ 初めての曲だけ ${st.fresh ? 'ON' : 'OFF'}</button><button class="pill ghost" id="shk-totimer">⏱ 勉強タイマー</button></h1>` +
        recsHTML() + SRC.map(s => `<h2>${esc(s.cat)}</h2><div class="grid">${s.items.map(([n, t, id, c1, c2]) => `<button class="tile${st.sel.has(t + '|' + id) ? ' on' : ''}" data-k="${esc(t + '|' + id)}" style="background:linear-gradient(135deg,${c1},${c2})">${esc(n)}<span class="ck">✓</span></button>`).join('')}</div>`).join('');
    } else if (view === 'search') {
      m.innerHTML = `<form class="msearch" id="shk-msf"><input id="shk-q2" type="search" enterkeyhint="search" placeholder="アーティスト、曲名" value="${esc(lastQ)}"></form><h1>${lastQ ? `「${esc(lastQ)}」` : '検索'} ${searchRes.length ? '<button class="pill" id="shk-ss">⤮ シャッフル</button><button class="pill ghost" id="shk-more">もっと読み込む</button>' : ''}</h1>` + rowsHTML(searchRes, 'search');
    } else if (view === 'added') {
      const a = addedArr();
      m.innerHTML = `<h1>追加した曲 ${a.length ? '<button class="pill" id="shk-as">⤮ シャッフル</button>' : ''}</h1><div class="imp"><input id="shk-imp" placeholder="スマホ版の「PCに送る」で出たコードを貼る"><button class="pill ghost" id="shk-impb">取り込む</button></div>` + rowsHTML(a, 'added');
    } else if (view === 'hist') {
      m.innerHTML = `<h1>履歴 ${st.hist.length ? '<button class="pill ghost" id="shk-hc">消去</button>' : ''}</h1>` + rowsHTML(st.hist, 'hist');
    } else if (view === 'artists') renderArtists();
    else if (view === 'artist') renderArtist();
    else if (view === 'timer') renderTimer();
  }
  let libPls = null;
  async function renderTimer() {
    const m = $('main'); const t = st.tm;
    const seg = (id, vals, cur) => `<div class="seg big" data-tset="${id}">${vals.map(v => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${v}分</button>`).join('')}</div>`;
    m.innerHTML = `<h1>勉強タイマー</h1>
      <div class="tmcard"><div class="tmph" id="shk-tph"></div><div class="tmclk" id="shk-tclk"></div>
      <div class="tmbtns">${t.phase ? '<button class="pill" id="shk-tskip">次へ進む</button><button class="pill ghost" id="shk-tstop">やめる</button>' : '<button class="pill" id="shk-tgo">▶ 勉強スタート</button>'}</div></div>
      <div class="exam">共通テストまで あと <b>${examDays()}</b> 日</div>
      <h2>勉強する時間</h2>${seg('study', [15, 25, 50], t.study)}
      <h2>休憩する時間</h2>${seg('brk', [5, 10], t.brk)}
      <h2>勉強中に流す曲</h2><select id="shk-tpl" class="tsel"><option value="">何も流さない</option></select>
      <p class="hint" style="font-size:13px">休憩中は「見つける」で選んだジャンルをサビシャッフルで流す（何も選んでなければ完全ランダム）</p>`;
    UI.timerTick();
    if (!libPls) { const j = await getJ('/v1/me/library/playlists?limit=100'); libPls = (j.data || []).map(p => ({ id: p.id, n: p.attributes?.name || '' })).filter(p => p.n); }
    const sel = root.querySelector('#shk-tpl'); if (!sel) return;
    sel.innerHTML = '<option value="">何も流さない</option>' + libPls.map(p => `<option value="${esc(p.id)}" ${p.id === t.pl ? 'selected' : ''}>${esc(p.n)}</option>`).join('');
    sel.onchange = () => { st.tm.pl = sel.value || null; st.tm.plName = sel.selectedOptions[0]?.textContent || ''; saveTm(); };
  }
  UI.timerTick = () => {
    const t = st.tm, chip = $('tm');
    const left = Math.max(0, t.end - Date.now()), mm = String(Math.floor(left / 60000)).padStart(2, '0'), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
    if (t.phase) { chip.hidden = false; chip.textContent = `${t.phase === 'study' ? '勉強' : '休憩'} ${mm}:${ss}`; chip.classList.toggle('brk', t.phase === 'break'); }
    else chip.hidden = true;
    const ph = root.querySelector('#shk-tph'), clk = root.querySelector('#shk-tclk');
    if (ph) { ph.textContent = t.phase === 'study' ? '勉強中' : t.phase === 'break' ? '休憩中・サビタイム' : '準備OK'; clk.textContent = t.phase ? `${mm}:${ss}` : `${String(t.study).padStart(2, '0')}:00`; }
  };
  function artistGroups() {
    const g = {};
    Object.entries(st.added).forEach(([id, v]) => { const a = st.sart[id]; if (!a) return; (g[a[0]] = g[a[0]] || { id: a[0], n: a[1], songs: [], art: '' }).songs.push({ id, ...v }); });
    Object.values(g).forEach(x => { x.songs.sort((p, q) => (q.t || 0) - (p.t || 0)); x.art = x.songs[0]?.art || ''; });
    return Object.values(g).sort((p, q) => q.songs.length - p.songs.length || (q.songs[0]?.t || 0) - (p.songs[0]?.t || 0));
  }
  const acard = a => `<button class="acard" data-aid="${esc(a.id)}" data-an="${esc(a.n)}"><div class="aimg" style="background-image:url('${esc(art(a, 300))}')"></div><div class="an">${esc(a.n)}</div>${a.songs ? `<div class="lv">${esc(level(a.songs.length))} ・ ♥${a.songs.length}</div>` : ''}</button>`;
  let artTok = 0;
  async function renderArtists() {
    const m = $('main'), tok = ++artTok;
    if (Object.keys(st.added).some(id => !st.sart[id])) { m.innerHTML = '<h1>アーティスト図鑑</h1><div class="empty">集計中…</div>'; await artistsOf(Object.keys(st.added)); if (tok !== artTok || view !== 'artists') return; }
    const gs = artistGroups(); UI.counts();
    if (!gs.length) { m.innerHTML = '<h1>アーティスト図鑑</h1><div class="empty">♡ を押した曲のアーティストがここに集まる</div>'; return; }
    const sec = (title, list) => list.length ? `<h2>${title}</h2><div class="agrid">${list.map(acard).join('')}</div>` : '';
    m.innerHTML = '<h1>アーティスト図鑑</h1>' + sec('推し', gs.filter(a => a.songs.length >= 5)) + sec('好き', gs.filter(a => a.songs.length >= 3 && a.songs.length < 5)) + sec('好きかも', gs.filter(a => a.songs.length === 2)) + sec('気になる', gs.filter(a => a.songs.length === 1));
  }
  let curA = null, aLiked = [];
  UI.openArtist = a => { if (!a) return; curA = a; view = 'artist'; render(); $('main').scrollTop = 0; };
  async function renderArtist() {
    const m = $('main'), a = curA, tok = ++artTok;
    aLiked = Object.entries(st.added).filter(([id]) => st.sart[id]?.[0] === a.id).map(([id, v]) => ({ id, ...v }));
    const head = (info) => `<div class="ahead"><div class="aimg big" style="background-image:url('${esc(art(info || a, 400))}')"></div><div><div class="lv">${aLiked.length ? esc(level(aLiked.length)) + ' ・ ♥' + aLiked.length : 'まだ ♥ なし'}</div><h1 style="margin:4px 0 12px">${esc(a.n)}</h1><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="pill" id="shk-adig">⤮ サビで聴く</button><button class="pill ghost" id="shk-asim">似たアーティストを聴く</button><button class="pill ghost" id="shk-ast">ステーション</button></div></div></div>`;
    m.innerHTML = head(null) + '<div class="empty">読み込み中…</div>';
    const [info, sims] = await Promise.all([artistInfo(a.id), similarArtists(a.id)]);
    if (tok !== artTok || view !== 'artist') return;
    m.innerHTML = head(info) + (aLiked.length ? `<h2>♥ した曲</h2>${rowsHTML(aLiked, 'aliked')}` : '') + (sims.length ? `<h2>似たアーティスト</h2><div class="agrid">${sims.map(acard).join('')}</div>` : '');
  }
  UI.refreshList = only => { if (!only || only === view) { const y = $('main').scrollTop; render(); $('main').scrollTop = y; } else UI.counts(); };
  UI.shuffleSelected = async () => {
    if (!st.sel.size) return;
    const g = $('go'); if (g) { g.disabled = true; g.textContent = '集めてる…'; }
    let all = [];
    for (const k of st.sel) { const [t, id] = k.split('|'); try { all = all.concat(await load(t, id)); } catch (e) {} }
    if (g) render();
    start(all, st.sel.has('rnd|x'), '');
  };
  async function doSearch(more, term) {
    const t = more ? lastQ : (term ?? $('q').value).trim(); if (!t) return;
    if (!more) { lastQ = t; searchOff = 0; searchRes = []; }
    view = 'search'; render();
    searchRes = searchRes.concat(await search(t, 25, searchOff).catch(() => [])); searchOff += 25; render();
  }
  $('q').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { doSearch(false); e.target.blur(); } if (e.key === 'Escape') e.target.blur(); });
  root.addEventListener('click', async e => {
    if (isMobile() && e.target.closest('.now') && !e.target.closest('button')) { root.classList.add('sheet'); return; }
    const nav = e.target.closest('.nav'); if (nav) { root.classList.remove('sheet'); view = nav.dataset.view; render(); $('main').scrollTop = 0; return; }
    const stn = e.target.closest('.tile.stn'); if (stn) { startStation(stn.dataset.stn, stn.dataset.n); return; }
    const tile = e.target.closest('.tile');
    if (tile) { const k = tile.dataset.k; st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); LS.set('sel', [...st.sel]); const y = $('main').scrollTop; render(); $('main').scrollTop = y; return; }
    const b = e.target.closest('button');
    const tsb = e.target.closest('[data-tset] button'); if (tsb) { const k = tsb.closest('[data-tset]').dataset.tset; st.tm[k] = +tsb.dataset.v; saveTm(); render(); return; }
    const ac = e.target.closest('.acard'); if (ac) { UI.openArtist({ id: ac.dataset.aid, n: ac.dataset.an }); return; }
    const tr = e.target.closest('tr.r');
    if (tr) {
      const s = listOf(tr.dataset.k)[+tr.dataset.i]; if (!s) return;
      if (b?.dataset.act === 'add') { const r = await addSongs([s]); if (r === 'ok') UI.toast('プレイリストに追加'); UI.refreshList(); UI.likeState(); return; }
      playOne({ ...s }); return;
    }
    const q = e.target.closest('.q'); if (q) { const i = +q.dataset.i; const s = P.upcoming.splice(i, 1)[0]; if (s) { if (P.backCur) P.back.push(P.backCur); P.backCur = s; playSong(s, { fromBack: true }); } return; }
    if (!b) return;
    switch (b.id) {
      case 'shk-go': UI.shuffleSelected(); break;
      case 'shk-clr': st.sel.clear(); LS.set('sel', []); render(); break;
      case 'shk-ss': start(searchRes.slice(), false, `「${lastQ}」`, true); break;
      case 'shk-more': doSearch(true); break;
      case 'shk-as': { const ids = Object.keys(st.added); const out = []; for (let i = 0; i < ids.length; i += 250) { const j = await api(`/v1/catalog/${SF}/songs?ids=${ids.slice(i, i + 250).join(',')}`).then(r => r.json()).catch(() => ({})); (j.data || []).forEach(x => out.push(conv(x))); } start(out, false, '追加した曲', true); break; }
      case 'shk-hc': st.hist = []; LS.set('hist', []); render(); break;
      case 'shk-impb': {
        const ids = [...new Set(($('imp').value.match(/\d{6,}/g) || []))]; if (!ids.length) { UI.toast('コードが読めなかった'); break; }
        const j = await api(`/v1/catalog/${SF}/songs?ids=${ids.slice(0, 300).join(',')}`).then(r => r.json()).catch(() => ({}));
        const songs = (j.data || []).map(conv); const r = await addSongs(songs);
        UI.toast(r === 'fail' ? '取り込めなかった' : r === 'already' ? '全部もう入ってた' : `${songs.length}曲を取り込んだ`); $('imp').value = ''; render(); break;
      }
      case 'shk-fresh': st.fresh = !st.fresh; LS.set('fresh', st.fresh); render(); UI.toast(st.fresh ? '初めての曲だけ流す' : '知ってる曲も流す'); break;
      case 'shk-adig': if (curA) digArtist(curA.id, curA.n); break;
      case 'shk-asim': if (curA) digSimilar(curA.id, curA.n); break;
      case 'shk-ast': if (curA) startStation('ra.' + curA.id, `${curA.n} のステーション`); break;
      case 'shk-dig': { const a = await curArtist(); if (a) digArtist(a.id, a.n); break; }
      case 'shk-sim': { const a = await curArtist(); if (a) digSimilar(a.id, a.n); break; }
      case 'shk-npa': { const a = await curArtist(); if (a) UI.openArtist(a); break; }
      case 'shk-sst': if (P.cur) startStation('ra.' + P.cur.id, `「${P.cur.n}」のステーション`); break;
      case 'shk-sheetx': root.classList.remove('sheet'); break;
      case 'shk-totimer': case 'shk-tm': root.classList.remove('sheet'); view = 'timer'; render(); $('main').scrollTop = 0; break;
      case 'shk-tgo': tmSet('study'); render(); break;
      case 'shk-tskip': tmSet(st.tm.phase === 'study' ? 'break' : 'study'); render(); break;
      case 'shk-tstop': tmSet(null); render(); break;
      case 'shk-pp': toggle(); break;
      case 'shk-next': next(true); break;
      case 'shk-prev': prev(); break;
      case 'shk-lk': like(); break;
      case 'shk-close': hide(); break;
    }
  });
  $('track').addEventListener('click', e => {
    if (!P.cur) return; const r = e.currentTarget.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
    if (P.full) { mk.seekToTime(f * (mk.currentPlaybackDuration || 0)); return; }
    const sg = P.cur.seg; if (!sg) return; const t = sg.start + f * segLen(P.cur);
    if (P.engine === 'mk') mk.seekToTime(t); else audio.currentTime = t;
  });

  // ---- 右パネル ----
  UI.nowPlaying = (s, seg) => {
    $('nart').src = art(s, 120); $('nt').textContent = s.n; $('na').textContent = s.a; UI.likeState();
    const np = $('np');
    const dur = s.dur || mk?.currentPlaybackDuration || 0;
    let tag = '', map = '';
    if (P.full && !P.station) tag = '<span class="tag pv">フル再生</span>';
    else if (!seg) tag = '<span class="tag pv">サビを探してる…</span>';
    else if (seg.how === 'preview') tag = '<span class="tag pv">歌詞データなし・試聴音源</span>';
    else if (seg.how === 'guess') tag = `<span class="tag pv">歌詞データなし・${fmt(seg.start)}から</span>`;
    else if (seg.how === 'full') tag = '<span class="tag pv">フル再生</span>';
    else {
      const len = segLen(s);
      tag = `<span class="tag">サビ ${fmt(seg.start)} 〜 ${fmt(seg.start + len)}</span>`;
      if (dur) map = `<div class="map" id="shk-map">${(seg.sections || []).filter(x => x.ch).map(x => `<i style="left:${x.b / dur * 100}%;width:${(x.e - x.b) / dur * 100}%"></i>`).join('')}<i class="sel" style="left:${seg.start / dur * 100}%;width:${len / dur * 100}%"></i><b id="shk-ph" style="left:${seg.start / dur * 100}%"></b></div><div class="maplab"><span>0:00</span><span>サビの位置</span><span>${fmt(dur)}</span></div>`;
    }
    np.innerHTML = `<button class="sheetx" id="shk-sheetx" aria-label="閉じる">⌄</button><div class="big" style="background-image:url('${esc(art(s, 600))}')"></div><div class="t">${esc(s.n)}</div><button class="a alink" id="shk-npa" title="アーティストのページ">${esc(s.a)}</button>${tag}${map}<div class="dig"><button class="pill" id="shk-dig" title="D">この人をもっと</button><button class="pill ghost" id="shk-sim">似たアーティスト</button><button class="pill ghost" id="shk-sst">似た曲へ</button></div><div class="lyr" id="shk-lyr"></div><h3>次に再生</h3><div id="shk-qu"></div>`;
    lyrIdx = -2; UI.lyrics();
    if (seg && seg.how !== 'preview' && !lyrMem[s.id]) fetchLyrics(s.id).then(() => { if (P.cur === s) { lyrIdx = -2; UI.lyrics(); } });
    UI.queue(); UI.refreshList('hist');
    if (view === 'search' || view === 'added') root.querySelectorAll('tr.r').forEach(tr => { const x = listOf(tr.dataset.k)[+tr.dataset.i]; tr.classList.toggle('cur', x?.id === s.id); });
  };
  UI.queue = () => {
    const el = root.querySelector('#shk-qu'); if (!el) return;
    if (P.station) { el.innerHTML = `<div class="empty" style="padding:10px 0">${esc(P.label)}<br>次の曲は Apple Music が選ぶ</div>`; return; }
    if (P.full) { el.innerHTML = '<div class="empty" style="padding:10px 0">Apple Music のキューで再生中</div>'; return; }
    el.innerHTML = P.upcoming.length ? P.upcoming.slice(0, 6).map((s, i) => { const c = st.chorus[s.id]; const w = c === undefined ? '…' : c ? fmt(c.start) + '〜' : '試聴'; return `<div class="q" data-i="${i}"><img src="${esc(art(s, 80))}" alt=""><div class="m"><div>${esc(s.n)}</div><div>${esc(s.a)}</div></div><span class="w">${w}</span></div>`; }).join('') + (P.infinite ? '<div class="empty" style="padding:8px 0;font-size:12px">∞ 全楽曲からどんどん追加</div>' : P.pool.length ? `<div class="empty" style="padding:8px 0;font-size:12px">ほか ${P.pool.length} 曲</div>` : '') : '<div class="empty" style="padding:10px 0">なし</div>';
  };
  let lyrIdx = -2;
  UI.lyrics = abs => {
    const el = root.querySelector('#shk-lyr'); if (!el || !P.cur) return;
    const L = lyrMem[P.cur.id]; if (!L || !L.length || P.engine === 'pv') { if (lyrIdx !== -3) { el.innerHTML = ''; lyrIdx = -3; } return; }
    if (abs == null) abs = P.engine === 'mk' ? (mk.currentPlaybackTime || 0) : 0;
    let i = -1; for (let k = 0; k < L.length; k++) { if (L[k].b <= abs + 0.15) i = k; else break; }
    if (i === lyrIdx) return; lyrIdx = i;
    const line = k => (k >= 0 && k < L.length) ? esc(L[k].x) : '';
    el.innerHTML = `<div class="l0">${line(i - 1)}</div><div class="l1">${i >= 0 ? line(i) : '♪'}</div><div class="l2">${line(i + 1)}</div>`;
  };
  UI.progress = p => {
    UI.lyrics(p.abs);
    $('pg').style.width = Math.min(100, Math.max(0, p.c / (p.d || 1) * 100)) + '%';
    $('c').textContent = fmt(p.c); $('d').textContent = fmt(p.d);
    const ph = root.querySelector('#shk-ph'), dur = P.cur?.dur || mk.currentPlaybackDuration;
    if (ph && dur && p.abs != null) ph.style.left = Math.min(100, p.abs / dur * 100) + '%';
  };

  // ---- 開閉・キー ----
  function show() { root.hidden = false; open.hidden = true; render(); }
  function hide() { root.hidden = true; open.hidden = false; }
  open.onclick = show;
  document.addEventListener('keydown', e => {
    if (root.hidden) return;
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable) && tg.type !== 'range') return;
    let h = true;
    switch (e.key) {
      case ' ': toggle(); break;
      case 'ArrowRight': case 'n': case 'N': next(true); break;
      case 'ArrowLeft': case 'p': case 'P': prev(); break;
      case 'l': case 'L': like(); break;
      case 'r': case 'R': replay(); break;
      case 'd': case 'D': curArtist().then(a => a && digArtist(a.id, a.n)); break;
      case 'f': case 'F': st.fresh = !st.fresh; LS.set('fresh', st.fresh); UI.toast(st.fresh ? '初めての曲だけ流す' : '知ってる曲も流す'); if (view === 'find') render(); break;
      case 'ArrowUp': st.vol = Math.min(1, st.vol + .05); $('vol').value = st.vol; setVol(st.vol); LS.set('vol', st.vol); break;
      case 'ArrowDown': st.vol = Math.max(0, st.vol - .05); $('vol').value = st.vol; setVol(st.vol); LS.set('vol', st.vol); break;
      case '/': $('q').focus(); break;
      case 'Escape': hide(); break;
      case '1': case '2': case '3': case '4': case '5': setMode(MODES[+e.key - 1][0]); break;
      default: h = false;
    }
    if (h) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  UI.show = show; UI.isOpen = () => !root.hidden;
  render();
})();

/* ---------------- 勉強タイマー ----------------
   勉強中は選んだプレイリストをフルで流して、休憩になったらサビシャッフルに切り替える */
const EXAM = new Date('2027-01-16T00:00:00+09:00');
const examDays = () => Math.max(0, Math.ceil((EXAM - new Date()) / 86400000));
let tmTick = null;
const saveTm = () => LS.set('tm', st.tm);
async function playStudy() {
  stopAll(); P.station = null; P.pool = []; P.upcoming = []; P.infinite = false;
  if (!st.tm.pl) { P.cur = null; UI.setPlaying(false); return; }
  try {
    let ids = [], url = `/v1/me/library/playlists/${st.tm.pl}/tracks?limit=100`;
    for (let i = 0; i < 5 && url; i++) { const j = await getJ(url); (j.data || []).forEach(x => { const c = x.attributes?.playParams?.catalogId; if (c) ids.push(String(c)); }); url = j.next || null; }
    ids = ids.sort(() => Math.random() - .5);
    if (!ids.length) { UI.toast('プレイリストが空だった'); return; }
    P.full = true; P.engine = 'mk';
    await mk.setQueue({ songs: ids, startPlaying: true }); setVol(st.vol); UI.setPlaying(true);
  } catch (e) { UI.toast('勉強用の曲を流せなかった'); }
}
async function playBreak() {
  UI.toast('休憩！サビタイム');
  if (st.sel.size) UI.shuffleSelected();
  else { const l = await load('rnd', 'x'); start(l, true, '休憩'); }
}
function tmSet(phase) {
  st.tm.phase = phase;
  st.tm.end = phase ? Date.now() + (phase === 'study' ? st.tm.study : st.tm.brk) * 60000 : 0;
  saveTm();
  if (phase === 'study') playStudy(); else if (phase === 'break') playBreak(); else stopAll();
  tmLoop();
}
function tmLoop() {
  clearInterval(tmTick); tmTick = null;
  UI.timerTick && UI.timerTick();
  if (!st.tm.phase) return;
  tmTick = setInterval(() => {
    if (st.tm.phase && Date.now() >= st.tm.end) tmSet(st.tm.phase === 'study' ? 'break' : 'study');
    UI.timerTick && UI.timerTick();
  }, 1000);
}

/* ---------------- アプリ版に飛ばさない ----------------
   「ミュージックで開く」系のボタンやアプリ用リンクを押しても、ウェブ版にとどまる */
(function stayOnWeb() {
  document.querySelectorAll('meta[name="apple-itunes-app"]').forEach(m => m.remove());
  const appLink = /^(music|musics|itms|itmss|itms-apps|itms-appss):/i;
  window.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('a[href], button, [role="button"]');
    if (!el || el.closest('#shk')) return;
    const href = el.getAttribute('href') || '';
    const label = (el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '');
    if (appLink.test(href) || /で開く|Open in Music|アプリで開く/i.test(label)) {
      e.preventDefault(); e.stopImmediatePropagation();
      UI.toast && UI.toast('アプリには飛ばずにウェブ版のまま使うよ');
    }
  }, true);
})();

/* ---------------- 起動 ---------------- */
(async function boot() {
  for (let i = 0; i < 120; i++) {
    try { if (window.MusicKit && MusicKit.getInstance && MusicKit.getInstance()) { mk = MusicKit.getInstance(); break; } } catch (e) {}
    await sleep(500);
  }
  if (!mk) return;
  mk.addEventListener('nowPlayingItemDidChange', () => {
    if (P.station) { onStationItem(); return; }
    if (!P.full) return; const it = mk.nowPlayingItem; if (!it) return;
    const s = { id: it.id, n: it.title, a: it.artistName, art: it.attributes?.artwork?.url || it.artworkURL || '', dur: (it.playbackDuration || 0) / 1000 };
    P.cur = s; UI.nowPlaying(s, null); pushHist(s);
  });
  for (let i = 0; i < 60 && !mk.isAuthorized; i++) await sleep(1000);
  if (st.tm.phase && st.tm.end < Date.now()) { st.tm.phase = null; saveTm(); }
  tmLoop();
  if (mk.isAuthorized) { ensurePlaylist().then(() => UI.refreshList()); UI.loadRecs(); loadKnown(); }
})();
}

/* ---------------- ページ本体に読み込ませる ----------------
   iPhone の Userscripts など、拡張機能の世界からは Apple Music の再生機能に触れないので、
   ページ側に blob: のスクリプトとして差し込んで動かす（Apple Music のCSPで blob: は許可されている）。
   うまく起動しなかったときは、画面右下に理由を小さく出す */
(function inject() {
  if (window.top !== window) return;
  const de = document.documentElement;
  if (de.dataset.shk) return;
  de.dataset.shk = 'loading';
  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;right:10px;bottom:calc(160px + env(safe-area-inset-bottom));z-index:2147483646;background:#fa2d48;color:#fff;font:600 12px -apple-system,sans-serif;padding:6px 10px;border-radius:12px;box-shadow:0 4px 14px #0006';
  badge.textContent = '試聴機: 起動中…';
  const put = () => (document.body || de).appendChild(badge);
  if (document.body) put(); else addEventListener('DOMContentLoaded', put);
  const code = 'try{(' + shkMain.toString() + ')();document.documentElement.dataset.shk="ok"}catch(e){document.documentElement.dataset.shk="err:"+(e&&e.message)}';
  let sc;
  try {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    sc = document.createElement('script'); sc.src = url;
    sc.onerror = () => { de.dataset.shk = 'blocked'; };
    (document.head || de).appendChild(sc);
  } catch (e) { de.dataset.shk = 'err:' + e.message; }
  let n = 0;
  const t = setInterval(() => {
    n++;
    const v = de.dataset.shk;
    if (v === 'ok') { clearInterval(t); badge.remove(); return; }
    if (v === 'blocked' || (v || '').startsWith('err:') || n > 20) {
      clearInterval(t);
      badge.textContent = '試聴機: 起動失敗（' + (v === 'blocked' ? '差し込みがブロックされた' : v === 'loading' ? '応答なし' : v) + '）';
    }
  }, 500);
})();
