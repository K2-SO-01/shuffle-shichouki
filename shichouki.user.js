// ==UserScript==
// @name         シャッフル試聴機
// @namespace    https://github.com/K2-SO-01/shuffle-shichouki
// @version      2.5.0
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
const VER = '2.5.0';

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
  tm: LS.get('tm', { study: 25, brk: 5, pl: null, phase: null, end: 0 }),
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
// 通信は9秒で打ち切る（返ってこない通信を待ち続けて固まらないように）
const api = (path, opt) => { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 9000); return fetch(API + path, Object.assign({ headers: hdr(), signal: ac.signal }, opt || {})).finally(() => clearTimeout(t)); };
const gnorm = g => String(g || '').toLowerCase().replace(/[-\s・]/g, '');
const conv = x => ({ id: x.id, n: x.attributes.name, a: x.attributes.artistName, al: x.attributes.albumName, p: x.attributes.previews?.[0]?.url, art: x.attributes.artwork?.url || '', dur: (x.attributes.durationInMillis || 0) / 1000, gn: (x.attributes.genreNames || []).find(g => g !== 'ミュージック') || '', gs: (x.attributes.genreNames || []).map(gnorm), y: parseInt((x.attributes.releaseDate || '').slice(0, 4)) || 0, lyr: x.attributes.hasTimeSyncedLyrics, ex: x.attributes.contentRating === 'explicit' });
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
  if (t === 'lp') {
    // 自分のプレイリスト（ライブラリ）: Apple Music のカタログにある曲だけ使う
    const out = []; let url = `/v1/me/library/playlists/${id}/tracks?limit=100`;
    for (let i = 0; i < 10 && url; i++) {
      const j = await api(url).then(r => r.json());
      (j.data || []).forEach(x => { const c = x.attributes?.playParams?.catalogId; if (!c) return; const a = x.attributes; out.push({ id: String(c), n: a.name, a: a.artistName, art: a.artwork?.url || '', dur: (a.durationInMillis || 0) / 1000, gn: (a.genreNames || []).find(g => g !== 'ミュージック') || '', gs: (a.genreNames || []).map(gnorm), y: parseInt((a.releaseDate || '').slice(0, 4)) || 0, ex: a.contentRating === 'explicit', own: true }); });
      url = j.next || null;
    }
    return cache[k] = out;
  }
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
    let r = null, netFail = false;
    try {
      if (s.lyr !== false) {
        const res = await api(`/v1/catalog/${SF}/songs/${s.id}/lyrics`);
        if (res.ok) { const j = await res.json(); const t = j?.data?.[0]?.attributes?.ttml || ''; if (t) r = analyzeTTML(t); }
        else if (res.status >= 500 || res.status === 429) netFail = true;
      }
    } catch (e) { netFail = true; }
    delete pending[s.id];
    if (r) { secMem[s.id] = r.sections; lyrMem[s.id] = r.lines; }
    if (netFail && !r) return null;           // 通信の失敗は「歌詞なし」として覚えない（次の機会にまた調べる）
    st.chorus[s.id] = r ? { start: Math.round(r.start * 10) / 10, len: Math.round(r.len), how: r.how } : null;
    saveChorus();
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
const known = new Set(LS.get('known', []));   // 前回までに調べた「知ってる曲」を先に使う（起動直後から効く）
async function loadKnown() {
  try {
    let url = '/v1/me/library/songs?limit=100';
    for (let i = 0; i < 40 && url; i++) { const j = await api(url).then(r => r.json()); (j.data || []).forEach(x => { const c = x.attributes?.playParams?.catalogId; if (c) known.add(String(c)); }); url = j.next || null; }
    for (const off of [0, 30]) { const j = await api(`/v1/me/recent/played/tracks?limit=30&offset=${off}`).then(r => r.json()).catch(() => ({})); (j.data || []).forEach(x => known.add(String(x.attributes?.playParams?.catalogId || x.id))); }
  } catch (e) {}
  LS.set('known', [...known].slice(-8000));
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
const tasteW = (s, k = 0.3) => Math.max(0.25, Math.min(6, Math.exp(k * ((st.taste.a[primA(s.a)] || 0) + 0.7 * (st.taste.g[s.gn] || 0)))));

/* ---------------- シャッフルの好み設定 ---------------- */
const CFG_DEF = { phrase: true, fade: 'off', year: 'all', taste: 1, noRep: true, lyrOnly: false, noEx: false, top: 0 };
st.cfg = Object.assign({}, CFG_DEF, LS.get('cfg', {}));
const saveCfg = () => LS.set('cfg', st.cfg);
// v2.4.2: 曲間のつなぎは「すぐ次へ」を優先するので、フェードは一度オフに戻す（あとで自分で付け直せる）
if (LS.get('cfgv', 0) < 2) { st.cfg.fade = 'off'; saveCfg(); LS.set('cfgv', 2); }
const FADE = { off: [0, 0], s: [0.9, 0.6], l: [2.2, 1.4], tape: [1.1, 0.6] };   // [フェードアウト秒, フェードイン秒]
// iPhone は音量を動かせない（Safari の決まり）ので、終わり方は「テープが止まるように減速」で代用する
const tapeMode = () => st.cfg.fade === 'tape' || (st.cfg.fade !== 'off' && isIOS);
const THIS_YEAR = new Date().getFullYear();
const YEARS = { all: null, old: [0, 1999], y00: [2000, 2009], y10: [2010, 2019], y20: [2020, 9999], new: [THIS_YEAR - 1, 9999] };
const TASTE_K = [0, 0.3, 0.55];
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// ジャンル棚ごとに「混ざってほしくないジャンル」を落とす（J-Pop の棚に K-Pop が入ってくる対策）
const GX = {
  'g|27': ['kpop'], 'g|14': ['jpop', 'kpop', 'アニメ', '歌謡曲', '演歌'], 'g|18': ['kpop'], 'g|15': ['kpop', 'jpop'],
  'g|21': ['kpop'], 'g|20': ['kpop'], 'g|7': ['kpop'], 'g|17': ['kpop'],
  'pl|pl.7d657a836db14d768accd2e6ffd1b0ad': ['jpop', 'kpop', 'アニメ'], 'pl|pl.c21556629e97453f9672feb9d8f228a3': ['jpop', 'kpop', 'アニメ'],
};
function trimSource(t, id, list) {
  const ng = GX[t + '|' + id] || [];
  const out = ng.length ? list.filter(s => !(s.gs || []).some(g => ng.includes(g))) : list;
  return (t === 'pl' || t === 'g') ? out.map((s, i) => ({ ...s, rk: i })) : out;
}
function passes(s, o) {
  o = o || {};
  if (!s || !s.id || blocked(s)) return false;
  const c = st.cfg;
  if (c.noEx && s.ex) return false;
  if (!o.loose) {
    if (c.lyrOnly && s.lyr === false) return false;
    const yr = YEARS[c.year]; if (yr && s.y && (s.y < yr[0] || s.y > yr[1])) return false;
    if (c.top && s.rk != null && s.rk >= c.top) return false;
  }
  if (st.fresh && !o.keepKnown && !s.own && isKnown(s.id)) return false;
  return true;
}

/* ---------------- 再生エンジン ----------------
   「固まらない」ための決まりごと:
   ・再生の操作は毎回「番号札（gen）」を取る。新しい操作が来たら古い操作は黙って身を引く
   ・Apple Music や通信の待ちには全部タイムアウトを付ける
   ・それでも何かが止まったら、見張り番が気づいて立て直す
   ・ボタンは「読み込み中だから無視」をしない。押したら必ず効く                      */
const P = {
  pool: [], src: [], upcoming: [], infinite: false, played: new Set(), keepKnown: false,
  cur: null, engine: null, busy: false, busySince: 0, full: false, back: [], backCur: null, label: '', station: null,
  sess: 0, failRun: 0, endGen: -1, fadeGen: -1, needTap: null,
};
const audio = new Audio();
let gen = 0;
const claim = () => { const g = ++gen; P.busy = true; P.busySince = Date.now(); resetRate(); clearEndTimer(); return g; };
/* 再生速度（テープ減速用） */
let rateTimer = null, curRate = 1;
function setRate(r) {
  curRate = r;
  try { if (mk) mk.playbackRate = r; } catch (e) {}
  try { audio.playbackRate = r; } catch (e) {}
}
function setPitchFollow(on) {   // テープっぽく音程も一緒に下げる
  for (const el of [document.getElementById('apple-music-player'), audio]) { if (!el) continue; try { el.preservesPitch = !on; el.webkitPreservesPitch = !on; } catch (e) {} }
}
function resetRate() { clearInterval(rateTimer); rateTimer = null; if (curRate !== 1) setRate(1); setPitchFollow(false); }
function tapeOut(ms, g) {
  clearInterval(rateTimer); setPitchFollow(true); const t0 = performance.now();
  rateTimer = setInterval(() => {
    if (!alive(g)) { resetRate(); return; }
    if (!(P.engine === 'pv' ? !audio.paused : mk.isPlaying)) { resetRate(); P.fadeGen = -1; return; }   // 途中で一時停止されたら減速をやめる
    const k = Math.min(1, (performance.now() - t0) / ms);
    setRate(1 - 0.55 * k * k);
    if (k >= 1) { clearInterval(rateTimer); rateTimer = null; if (P.engine === 'pv') audio.pause(); else { try { mk.pause(); } catch (e) {} } autoNext(); }
  }, 70);
}
const alive = g => g === gen;
const release = g => { if (g === gen) P.busy = false; };
const T = (p, ms, what) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(Object.assign(new Error('timeout ' + (what || '')), { name: 'Timeout' })), ms);
  Promise.resolve(p).then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
});
const isGesture = e => !!e && (e.name === 'NotAllowedError' || /not allowed|user gesture|interact/i.test(e.message || ''));
let fadeTimer = null, curVol = st.vol;
function setVol(v, ramp) {
  clearInterval(fadeTimer); fadeTimer = null;
  const target = Math.max(0, Math.min(1, v));
  const apply = x => { curVol = x; try { if (mk) mk.volume = x; } catch (e) {} try { audio.volume = x; } catch (e) {} };
  if (!ramp) { apply(target); return; }
  const from = curVol, t0 = performance.now();
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ramp);
    apply(from + (target - from) * k * (2 - k));          // 最後はふわっと止まるカーブ
    if (k >= 1) { clearInterval(fadeTimer); fadeTimer = null; }
  }, 40);
}
// 確実にサビへ飛ぶ: 再生が始まるのを待ってからシークして、ちゃんと飛べたか確認する
async function seekSure(t, g) {
  for (let k = 0; k < 6; k++) {
    if (g != null && !alive(g)) return false;
    if (k > 0) for (let i = 0; i < 8 && !(mk.isPlaying && (mk.currentPlaybackDuration || 0) > 0); i++) await sleep(80);
    try { await T(mk.seekToTime(t), 2500, 'seek'); } catch (e) {}
    await sleep(110 + k * 60);
    if (Math.abs((mk.currentPlaybackTime || 0) - t) < 3) return true;
  }
  return false;
}
function stopAll() { audio.pause(); try { mk.pause(); } catch (e) {} }
const segLen = s => {
  if (st.mode === 'chorus') return s.seg?.len || 30;
  if (st.mode === 'full') return Math.max(10, (s.dur || 240) - (s.seg?.start || 0));
  return snapEnd(s, st.mode);
};
// 10秒/15秒/30秒のときは、歌詞の行の切れ目まで少し延ばして、言葉の途中でブツッと切らない
function snapEnd(s, len) {
  const L = lyrMem[s.id], sg = s.seg;
  if (!st.cfg.phrase || !L || !sg || sg.how === 'preview') return len;
  const end = sg.start + len;
  const ln = L.find(l => l.e && l.e >= end - 1 && l.e <= end + 4);
  return ln ? ln.e - sg.start + 0.3 : len;
}
const fadeIn = () => ((FADE[st.cfg.fade] || FADE.off)[1] * 1000) || 200;

async function playSong(s) {
  const g = claim();
  audio.pause(); P.cur = s; P.played.add(s.id); P.startedAt = Date.now(); P.needTap = null;
  // 画面の描き替えは後回し（先に Apple Music へ再生の指示を出して、その待ち時間で描く）
  requestAnimationFrame(() => { if (P.cur === s && alive(g)) UI.nowPlaying(s, s.seg || null); });
  const fading = st.cfg.fade !== 'off';
  try {
    if (blocked(s)) throw Object.assign(new Error('blocked'), { name: 'Blocked' });
    let c = null;
    try { c = await T(chorusOf(s), 4500, 'lyrics'); } catch (e) {}
    if (!alive(g)) return;
    if (!c && !s.p) {
      try { const j = await T(api(`/v1/catalog/${SF}/songs/${s.id}`).then(r => r.json()), 4000, 'song'); const x = j.data?.[0]; if (x) Object.assign(s, conv(x)); } catch (e) {}
      if (!alive(g)) return;
    }
    if (c) {
      P.engine = 'mk'; s.seg = { start: c.start, len: c.len, how: c.how, sections: c.sections };
      if (fading) setVol(0);
      await T(mk.setQueue({ song: s.id, startTime: c.start, startPlaying: true }), 7000, 'setQueue');
      if (!alive(g)) return;
      if (!mk.isPlaying) await T(mk.play(), 4000, 'play');
      if (!alive(g)) return;
      if (Math.abs((mk.currentPlaybackTime || 0) - c.start) > 3) await T(seekSure(c.start, g), 5000, 'seek').catch(() => {});
    } else if (s.p) {
      P.engine = 'pv'; s.seg = { start: 0, len: 30, how: 'preview' };
      try { mk.pause(); } catch (e) {}
      if (fading) setVol(0); audio.src = s.p;
      await T(audio.play(), 6000, 'audio');
    } else {
      // 歌詞も試聴音源も無い曲は、曲の3割あたり（だいたい1回目のサビ前後）から流す
      const x = Math.min(60, (s.dur || 200) * 0.3);
      P.engine = 'mk'; s.seg = { start: x, len: 30, how: 'guess' };
      if (fading) setVol(0);
      await T(mk.setQueue({ song: s.id, startTime: x, startPlaying: true }), 7000, 'setQueue');
      if (!alive(g)) return;
      if (!mk.isPlaying) await T(mk.play(), 4000, 'play');
    }
    if (!alive(g)) return;
    setVol(st.vol, fading ? fadeIn() : 0);
    P.failRun = 0; P.endGen = -1; P.fadeGen = -1;
    pushHist(s); UI.nowPlaying(s, s.seg); UI.setPlaying(true);
    release(g); prepUpcoming();
  } catch (e) {
    if (!alive(g)) return;
    release(g);
    if (isGesture(e)) { P.needTap = s; setVol(st.vol); UI.setPlaying(false); UI.nowPlaying(s, s.seg); UI.toast('▶ をタップして再生'); return; }
    P.failRun++;
    if (P.failRun >= 5) { P.failRun = 0; stopAll(); setVol(st.vol); UI.setPlaying(false); UI.toast('流せない曲が続いたので止めた。▶ でもう一度'); return; }
    UI.toast(e.name === 'Timeout' ? '読み込みが遅いので次へ' : e.name === 'Blocked' ? 'コンテンツ制限の曲を飛ばした' : '流せなかった曲を飛ばした');
    next();
  }
}
/* ---- ステーション（Apple Music の「あなたのステーション」など）をサビだけで回す ---- */
async function startStation(id, name) {
  const g = claim(); P.sess++; const sess = P.sess;
  stopAll(); P.pool = []; P.src = []; P.upcoming = []; P.infinite = false; P.back = []; P.backCur = null; P.full = false;
  P.station = id; P.label = name || 'ステーション'; P.engine = 'mk'; P.cur = null; P.skipRun = 0;
  UI.toast(`${P.label} を再生`); UI.queue();
  try {
    setVol(0);
    await T(mk.setQueue({ station: id }), 9000, 'station');
    if (sess !== P.sess) return;
    if (!mk.isPlaying) await T(mk.play(), 5000, 'play');
  } catch (e) {
    if (sess !== P.sess) return;
    P.station = null; release(g); setVol(st.vol); UI.setPlaying(false);
    UI.toast(isGesture(e) ? '▶ をタップしてもう一度選んで' : 'このステーションは再生できなかった'); return;
  }
  if (sess !== P.sess) return;
  release(g); UI.setPlaying(true); onStationItem();
}
async function onStationItem() {
  if (!P.station) return;
  const it = mk.nowPlayingItem; if (!it) return;
  const id = String(it.attributes?.playParams?.catalogId || it.playParams?.catalogId || it.id);
  if (P.cur && P.cur.id === id) return;
  const ex = it.attributes?.contentRating === 'explicit' && (mk.restrictedEnabled || st.cfg.noEx);
  if ((ex || (st.fresh && isKnown(id))) && (P.skipRun || 0) < 8) { P.skipRun = (P.skipRun || 0) + 1; T(mk.skipToNextItem(), 5000).catch(() => {}); return; }
  P.skipRun = 0;
  const g = claim();
  const a = it.attributes || {};
  const s = { id, n: it.title, a: it.artistName, art: a.artwork?.url || '', dur: (it.playbackDuration || 0) / 1000, gn: (a.genreNames || []).find(x => x !== 'ミュージック') || '' };
  P.cur = s; P.startedAt = Date.now(); setVol(0); UI.nowPlaying(s, null);
  let c = null;
  if (st.mode !== 'full') { try { c = await T(chorusOf(s), 4500, 'lyrics'); } catch (e) {} }
  if (!alive(g) || !P.station) return;
  try {
    if (st.mode === 'full') s.seg = { start: 0, len: s.dur, how: 'full' };
    else if (c) { s.seg = { start: c.start, len: c.len, how: c.how, sections: c.sections }; await T(seekSure(c.start, g), 5000); }
    else { const x = Math.min(60, (s.dur || 200) * 0.3); s.seg = { start: x, len: 30, how: 'guess' }; await T(seekSure(x, g), 5000); }
  } catch (e) {}
  if (!alive(g)) return;
  P.endGen = -1; P.fadeGen = -1;
  setVol(st.vol, Math.max(450, fadeIn())); pushHist(s); UI.nowPlaying(s, s.seg); UI.setPlaying(true);
  release(g);
}
function pickOne(pred) {
  const cand = pred ? P.pool.filter(pred) : P.pool; if (!cand.length) return null;
  const k = TASTE_K[st.cfg.taste] ?? 0.3;
  const tail = (P.upcoming.length ? P.upcoming.slice(-2) : [P.cur]).filter(Boolean).map(x => primA(x.a));
  const others = st.cfg.noRep && cand.some(y => !tail.includes(primA(y.a)));
  let x = null;
  for (let tries = 0; tries < 6; tries++) {
    let tot = 0; const w = cand.map(y => (tot += tasteW(y, k)));
    const r = Math.random() * tot; let i = w.findIndex(v => v >= r); if (i < 0) i = cand.length - 1;
    x = cand[i];
    if (!(others && tail.includes(primA(x.a)))) break;
  }
  P.pool.splice(P.pool.indexOf(x), 1);
  return x;
}
function prepUpcoming() {
  while (P.upcoming.length < 6) { const s = pickOne(); if (!s) break; P.upcoming.push(s); }
  P.upcoming.slice(0, 3).forEach(s => chorusOf(s));
  warmNext();
  if (P.infinite && P.pool.length < 30) refill();
  UI.queue();
}
/* 次の曲の「温め」: Apple Music の「後で再生」に次の曲を入れておくと、切り替えのときに
   曲の情報を取りに行く手間が省けて、次の曲が鳴るまでが約0.5秒縮む（Chrome で実測 1.15秒→0.65秒） */
let warmedId = null, endTimer = null;
const clearEndTimer = () => { clearTimeout(endTimer); endTimer = null; };
function warmNext() {
  const s = P.upcoming[0];
  if (!s || !mk || P.full || P.station || P.engine !== 'mk' || P.busy || s.id === warmedId || st.chorus[s.id] === null) return;
  warmedId = s.id;
  T(mk.playLater({ song: s.id }), 5000, 'warm').catch(() => {});
}
const isWarm = s => !!s && s.id === warmedId;
let refilling = false;
async function refill() {
  if (!P.infinite || refilling) return; refilling = true; const sess = P.sess;
  try {
    const b = await T(randomBatch(), 12000, 'refill');
    if (sess !== P.sess) return;
    const have = new Set([...P.pool, ...P.upcoming].map(s => s.id));
    b.forEach(s => { if (!P.played.has(s.id) && !have.has(s.id) && passes(s, { keepKnown: P.keepKnown })) { P.pool.push(s); P.src.push(s); have.add(s.id); } });
  } catch (e) {} finally { refilling = false; }
  UI.queue();
}
// reason: 'user' = 自分で飛ばした / 'end' = 最後まで聴いた / なし = 内部的な曲送り（好みの学習には数えない）
async function next(reason) {
  if (P.cur && P.cur.seg && !P.full && !P.needTap && !P.busy && reason) {
    const p = pos();
    if (reason === 'user' && p) { if (p.c < 4) tasteAdd(P.cur, -1.5); else if (p.c < p.d * 0.5) tasteAdd(P.cur, -0.5); }
    else if (reason === 'end') tasteAdd(P.cur, 0.5);
  }
  if (reason === 'user' && st.cfg.fade !== 'off') setVol(0, 120);
  if (P.station) {
    const g = claim();
    T(mk.skipToNextItem(), 6000, 'skip').catch(() => {}).then(() => setTimeout(() => { if (alive(g)) { release(g); setVol(st.vol, 300); } }, 1500));
    return;
  }
  if (P.full) { T(mk.skipToNextItem(), 6000, 'skip').catch(() => {}).then(() => setVol(st.vol, 300)); return; }
  let s = P.upcoming.shift() || pickOne();
  if (!s && P.infinite) {
    const sess = P.sess; UI.toast('曲を集めてる…');
    await refill(); if (sess !== P.sess) return;
    s = P.upcoming.shift() || pickOne();
  }
  if (!s) { gen++; P.busy = false; stopAll(); setVol(st.vol); UI.setPlaying(false); UI.toast('全部流し終わった'); return; }
  if (P.backCur) P.back.push(P.backCur);
  P.backCur = s;
  return playSong(s);
}
async function prev() {
  if (P.station) { replay(); return; }
  if (P.full) { T(mk.skipToPreviousItem(), 6000).catch(() => {}); return; }
  const s = P.back.pop(); if (!s) { replay(); return; }
  if (P.backCur) P.upcoming.unshift(P.backCur);
  P.backCur = s; return playSong(s);
}
function rearm() { P.endGen = -1; P.fadeGen = -1; clearEndTimer(); resetRate(); setVol(st.vol, 200); }
function seekTo(t) { rearm(); if (P.engine === 'mk') T(mk.seekToTime(t), 3000).catch(() => {}); else audio.currentTime = t; }
function replay() { if (!P.cur?.seg) return; seekTo(P.engine === 'mk' ? P.cur.seg.start : 0); }
function filterList(arr, quiet) {
  let out = arr.filter(s => !P.played.has(s.id) && passes(s, { keepKnown: P.keepKnown }));
  if (!out.length && arr.length) {
    out = arr.filter(s => !P.played.has(s.id) && passes(s, { keepKnown: true, loose: true }));
    if (out.length && !quiet) UI.toast('条件に合う曲がなかったので、条件をゆるめて流す');
  }
  return out;
}
// 設定を変えたら、まだ流してない曲をその場で選び直す
function rebuildPool() {
  if (P.station || P.full || !P.src.length) return;
  P.pool = filterList(P.src.filter(s => s.id !== P.cur?.id), true);
  P.upcoming = []; prepUpcoming();
}
// あとから届いた棚の曲を、流しながら混ぜる
function addToPool(list, sess) {
  if (sess !== P.sess || P.station) return;
  const have = new Set(P.src.map(s => s.id));
  const add = list.filter(s => s && s.id && !have.has(s.id) && have.add(s.id));
  P.src.push(...add);
  if (P.full) return;
  P.pool.push(...add.filter(s => !P.played.has(s.id) && passes(s, { keepKnown: P.keepKnown })));
  P.pool.push(...P.upcoming.splice(2));                 // 先読み済みの2曲だけ残して、残りは混ぜ直す
  prepUpcoming();
}
async function start(list, inf, label, keepKnown) {
  P.sess++; const sess = P.sess;
  const m = new Map(); list.forEach(s => s && s.id && m.set(s.id, s));
  P.src = [...m.values()]; P.keepKnown = !!keepKnown;
  P.station = null; P.full = false; P.upcoming = []; P.played = new Set(); P.infinite = !!inf; P.back = []; P.backCur = null; P.label = label || ''; P.failRun = 0;
  P.pool = filterList(P.src);
  if (!P.pool.length && !inf) { gen++; P.busy = false; stopAll(); setVol(st.vol); UI.setPlaying(false); UI.toast('流せる曲がない'); UI.queue(); return; }
  if (st.mode === 'full') {
    const g = claim(); P.full = true; P.engine = 'mk'; stopAll();
    const ids = P.pool.map(s => s.id).sort(() => Math.random() - .5).slice(0, 300);
    try { await T(mk.setQueue({ songs: ids, startPlaying: true }), 9000, 'queue'); }
    catch (e) { if (alive(g)) { release(g); UI.setPlaying(false); UI.toast(isGesture(e) ? '▶ をタップして再生' : '再生できなかった'); } return; }
    if (!alive(g)) return;
    setVol(st.vol); UI.setPlaying(true); release(g); UI.queue(); return;
  }
  // 最初の1曲は「サビの位置をもう知ってる曲」から選ぶと、歌詞を取りに行かずに即流せる
  const first = Math.random() < 0.85 ? pickOne(s => st.chorus[s.id]) : null;
  if (sess !== P.sess) return;
  if (first) { P.backCur = first; const p = playSong(first); prepUpcoming(); return p; }
  return next();
}
async function playOne(s) {
  if (blocked(s)) { UI.toast('コンテンツ制限で再生できない曲'); return; }
  P.sess++; P.station = null; P.pool = []; P.src = []; P.upcoming = []; P.infinite = false; P.label = '';
  if (st.mode === 'full') {
    const g = claim(); P.full = true; P.engine = 'mk'; stopAll();
    try { await T(mk.setQueue({ song: s.id, startPlaying: true }), 8000); } catch (e) { if (alive(g)) { release(g); UI.toast('再生できなかった'); } return; }
    if (!alive(g)) return;
    setVol(st.vol); P.cur = s; UI.nowPlaying(s, null); UI.setPlaying(true); pushHist(s); release(g); return;
  }
  P.full = false; if (P.backCur) P.back.push(P.backCur); P.backCur = s; UI.queue(); return playSong(s);
}
function toggle() {
  // 読み込みが3秒以上返ってこないときに ▶ を押したら、待つのをやめて立て直す
  if (P.busy && Date.now() - P.busySince > 3000) { recover('▶ で立て直した'); return; }
  if (P.needTap) {
    const s = P.needTap; P.needTap = null; const g = claim();
    const go = P.engine === 'pv' ? audio.play() : mk.play();
    T(go, 5000, 'play').then(async () => {
      if (!alive(g)) return;
      if (P.engine === 'mk' && s.seg) await T(seekSure(s.seg.start, g), 5000).catch(() => {});
      if (!alive(g)) return;
      setVol(st.vol, 300); pushHist(s); UI.setPlaying(true); release(g); prepUpcoming();
    }).catch(() => { if (alive(g)) { release(g); P.needTap = s; UI.toast('もう一度 ▶'); } });
    return;
  }
  if (!P.cur) { if (st.sel.size) UI.shuffleSelected(); else UI.toast('「見つける」で棚を選んでね'); return; }
  if (P.engine === 'pv') { if (audio.paused) { setVol(st.vol); audio.play().catch(() => {}); UI.setPlaying(true); } else { clearEndTimer(); audio.pause(); UI.setPlaying(false); } return; }
  if (mk.isPlaying) { clearEndTimer(); mk.pause(); UI.setPlaying(false); }
  else { setVol(st.vol); T(mk.play(), 5000).catch(() => {}); UI.setPlaying(true); }
}
function recover(msg) {
  gen++; P.busy = false; P.needTap = null; setVol(st.vol);
  UI.toast(msg || '止まってたので立て直した');
  if (P.station) { T(mk.skipToNextItem(), 5000).catch(() => {}); return; }
  if (P.full) { T(mk.play(), 5000).catch(() => {}); return; }
  next();
}
function pos() {
  if (!P.cur) return null;
  if (P.full) return { c: mk.currentPlaybackTime || 0, d: mk.currentPlaybackDuration || 0, abs: mk.currentPlaybackTime || 0, full: true };
  const sg = P.cur.seg; if (!sg) return null;
  const abs = P.engine === 'mk' ? (mk.currentPlaybackTime || 0) : audio.currentTime;
  return { c: abs - sg.start, d: segLen(P.cur), abs };
}
// 最後まで聴いたときの自動送り。同じ曲で二重に発火しないように番号札で守る
function autoNext() { if (P.busy || P.endGen === gen) return; P.endGen = gen; next('end'); }
setInterval(() => {
  if (!mk || !P.cur) return;
  if (P.busy) { if (Date.now() - P.busySince > 20000) recover(); return; }   // 見張り番
  const playing = P.engine === 'pv' ? !audio.paused : mk.isPlaying;
  if (!playing && !UI.isOpen()) return;
  const p = pos(); if (!p) return;
  if (UI.isOpen()) UI.progress(p);
  if (P.full || !playing) return;
  const fo = (FADE[st.cfg.fade] || FADE.off)[0];
  if (fo && tapeMode()) {
    // テープ減速: 減速している間は曲の時間がゆっくり進むので、終わりは時計で決める
    if (P.fadeGen !== gen && p.c >= p.d - fo * 0.7 && p.c > 1) { P.fadeGen = gen; tapeOut(fo * 1000, gen); }
    if (P.fadeGen !== gen && p.c >= p.d - 0.4) autoNext();
    return;
  }
  if (fo && P.fadeGen !== gen && p.c >= p.d - fo && p.c > 1) { P.fadeGen = gen; setVol(0, fo * 1000); }
  if (fo) { if (p.c >= p.d - 0.1) autoNext(); return; }
  // 温めてある次の曲はすぐ鳴るので、区切りぴったりで切り替える。0.2秒ごとの見回りだとズレるので、終わり際はタイマーで狙い撃ち
  const lead = isWarm(P.upcoming[0]) ? 0.05 : 0.35, left = p.d - p.c - lead;
  if (left <= 0) autoNext();
  else if (left < 0.6 && !endTimer) { const g0 = gen; endTimer = setTimeout(() => { endTimer = null; if (alive(g0)) autoNext(); }, left * 1000); }
}, 200);
audio.onended = () => { if (!P.full && P.engine === 'pv') autoNext(); };
window.__shkDbg = { P, st, get gen() { return gen; } };   // 調子が悪いときの診断用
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
#shk-open{position:fixed;right:20px;bottom:96px;z-index:2147483000;height:44px;padding:0 18px 0 14px;border-radius:22px;border:.5px solid #ffffff30;background:linear-gradient(135deg,#fa2d48,#c2185b);color:#fff;font:600 14px -apple-system,BlinkMacSystemFont,"SF Pro Text","Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;box-shadow:0 8px 24px #fa2d4855,0 2px 6px #0004;cursor:pointer;display:inline-flex;align-items:center;gap:7px;letter-spacing:.2px}
#shk-open svg{width:18px;height:18px;fill:currentColor}
#shk-open[hidden],#shk .tmchip[hidden]{display:none!important}
#shk{--bg:#141416;--side:rgba(30,30,33,.72);--panel:#18181b;--card:rgba(255,255,255,.065);--card2:rgba(255,255,255,.1);--line:rgba(255,255,255,.08);--ink:#f5f5f7;--sub:rgba(235,235,245,.55);--red:#fa2d48;--hover:rgba(255,255,255,.06);--glass:rgba(28,28,30,.72);--art:none;
 position:fixed;inset:0;z-index:2147483001;display:grid;grid-template-columns:240px minmax(0,1fr) 360px;grid-template-rows:minmax(0,1fr) 88px;background:var(--bg);color:var(--ink);
 font:14px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:.1px}
@media (prefers-color-scheme:light){#shk{--bg:#fbfbfd;--side:rgba(246,246,248,.8);--panel:#f5f5f7;--card:rgba(0,0,0,.045);--card2:rgba(0,0,0,.07);--line:rgba(0,0,0,.08);--ink:#1d1d1f;--sub:rgba(60,60,67,.6);--hover:rgba(0,0,0,.045);--glass:rgba(250,250,252,.78)}}
#shk[hidden]{display:none}#shk *{box-sizing:border-box;min-width:0}
#shk button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}
#shk svg{display:block;fill:currentColor;flex:none}
#shk ::-webkit-scrollbar{width:10px}#shk ::-webkit-scrollbar-thumb{background:#8885;border-radius:5px;border:3px solid transparent;background-clip:padding-box}
/* サイドバー */
#shk .side{grid-row:1;grid-column:1;background:var(--side);border-right:.5px solid var(--line);padding:22px 12px 14px;display:flex;flex-direction:column;gap:2px;overflow:auto}
#shk .brand{font-weight:700;font-size:16px;padding:0 10px 16px;display:flex;align-items:center;gap:10px;letter-spacing:-.2px}
#shk .brand i{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#fa2d48,#a01b6b);display:grid;place-items:center;box-shadow:0 4px 10px #fa2d4840}
#shk .brand i svg{width:16px;height:16px;fill:#fff}
#shk .sbox{display:flex;align-items:center;gap:8px;height:34px;border-radius:10px;background:var(--card);padding:0 11px;margin-bottom:14px;border:1px solid transparent;transition:border-color .15s,background .15s}
#shk .sbox:focus-within{border-color:var(--red);background:var(--card2)}
#shk .sbox svg{width:15px;height:15px;color:var(--sub)}
#shk .sbox input{flex:1;border:0;background:none;color:var(--ink);font:inherit;outline:0}
#shk .nav{display:flex;align-items:center;gap:11px;height:36px;padding:0 10px;border-radius:9px;color:var(--ink);text-align:left;width:100%;transition:background .12s}
#shk .nav:hover{background:var(--hover)}
#shk .nav.on{background:var(--card2);font-weight:600}
#shk .nav .ic{width:20px;height:20px;color:var(--red);display:grid;place-items:center}#shk .nav .ic svg{width:19px;height:19px}
#shk .nav .ct{margin-left:auto;color:var(--sub);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums}
#shk .sideh{font-size:11px;color:var(--sub);font-weight:700;padding:16px 10px 6px;letter-spacing:.4px}
#shk .keys{margin-top:auto;font-size:11px;color:var(--sub);padding:12px 10px 0;line-height:2}
#shk .ver{margin-top:8px;font-size:10.5px;color:var(--sub);opacity:.7}
#shk .keys b{display:inline-block;min-width:20px;padding:0 5px;border-radius:5px;background:var(--card);color:var(--ink);font-weight:600;text-align:center;margin-right:4px;font-size:10.5px;line-height:18px}
/* メイン */
#shk .main{grid-row:1;grid-column:2;overflow:auto;padding:34px 40px 48px;animation:shkIn .25s ease}
@keyframes shkIn{from{opacity:.4;transform:translateY(4px)}to{opacity:1;transform:none}}
#shk h1{font-size:34px;font-weight:800;margin:0 0 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;white-space:nowrap;letter-spacing:-.6px;line-height:1.1}
#shk h2{font-size:20px;font-weight:700;margin:30px 0 12px;letter-spacing:-.3px}
#shk .pill{flex:none;height:34px;padding:0 16px;border-radius:17px;background:var(--red);color:#fff;font-weight:600;font-size:13.5px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;letter-spacing:0;transition:transform .1s,filter .15s;box-shadow:0 4px 14px #fa2d4833}
#shk .pill:hover{filter:brightness(1.08)}#shk .pill:active{transform:scale(.97)}
#shk .pill svg{width:15px;height:15px}
#shk .pill:disabled{opacity:.35;cursor:default;box-shadow:none}
#shk .pill.ghost{background:var(--card);color:var(--red);box-shadow:none}
#shk .pill.ghost:hover{background:var(--card2);filter:none}
/* タイル */
#shk .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:16px}
#shk .tile{position:relative;aspect-ratio:1.55;border-radius:14px;color:#fff;text-align:left;padding:14px;display:flex;align-items:flex-end;font-weight:800;font-size:16px;line-height:1.2;letter-spacing:-.2px;transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .18s;overflow:hidden;box-shadow:0 6px 18px #0003;isolation:isolate}
#shk .tile::before{content:"";position:absolute;right:-22%;top:-38%;width:78%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 35%,#ffffff40,#ffffff00 70%);z-index:-1}
#shk .tile:hover{transform:translateY(-3px);box-shadow:0 12px 26px #0004}
#shk .tile::after{content:"";position:absolute;inset:0;border-radius:14px;box-shadow:inset 0 0 0 0 #fff;transition:box-shadow .15s}
#shk .tile.on::after{box-shadow:inset 0 0 0 3px #fff}
#shk .tile .ck{position:absolute;top:10px;right:10px;width:24px;height:24px;border-radius:50%;background:#fff;color:#fa2d48;display:none;align-items:center;justify-content:center;box-shadow:0 2px 6px #0004}
#shk .tile .ck svg{width:14px;height:14px}
#shk .tile.on .ck{display:flex}
#shk .tile .sh{position:absolute;inset:0;background:linear-gradient(transparent 30%,#000c);z-index:-1}#shk .tile .nm{position:relative}
#shk .tile.stn,#shk .tile.mine{aspect-ratio:1;align-items:flex-end}
#shk .tile.stn .ck{display:flex;background:#fa2d48;color:#fff;width:34px;height:34px;top:auto;bottom:12px;right:12px;opacity:0;transform:scale(.8);transition:.18s}
#shk .tile.stn:hover .ck{opacity:1;transform:none}
#shk .tile.stn .nm{padding-right:40px}
/* 曲リスト */
#shk table{width:100%;border-collapse:collapse}
#shk tr.r{height:60px;cursor:pointer}
#shk tr.r td{border-bottom:.5px solid var(--line)}
#shk tr.r:hover td{background:var(--hover)}
#shk tr.r:hover td:first-child{border-radius:8px 0 0 8px}#shk tr.r:hover td:last-child{border-radius:0 8px 8px 0}
#shk tr.r.cur .t{color:var(--red)}
#shk td{padding:0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:0}
#shk td.art{width:62px;padding-left:6px;position:relative}
#shk td.art img{width:44px;height:44px;border-radius:6px;display:block;background:var(--card);box-shadow:0 2px 6px #0003}
#shk tr.r.cur td.art::after{content:"";position:absolute;left:6px;top:50%;width:44px;height:44px;transform:translateY(-50%);border-radius:6px;background:#0008 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cg fill='%23fff'%3E%3Crect x='3' y='8' width='3' height='9' rx='1'%3E%3Canimate attributeName='height' values='9;4;12;9' dur='.9s' repeatCount='indefinite'/%3E%3Canimate attributeName='y' values='8;13;5;8' dur='.9s' repeatCount='indefinite'/%3E%3C/rect%3E%3Crect x='8.5' y='4' width='3' height='13' rx='1'%3E%3Canimate attributeName='height' values='13;6;10;13' dur='.8s' repeatCount='indefinite'/%3E%3Canimate attributeName='y' values='4;11;7;4' dur='.8s' repeatCount='indefinite'/%3E%3C/rect%3E%3Crect x='14' y='10' width='3' height='7' rx='1'%3E%3Canimate attributeName='height' values='7;12;5;7' dur='1s' repeatCount='indefinite'/%3E%3Canimate attributeName='y' values='10;5;12;10' dur='1s' repeatCount='indefinite'/%3E%3C/rect%3E%3C/g%3E%3C/svg%3E") center/20px no-repeat}
#shk td.t{width:44%;font-weight:600}#shk td.a{color:var(--sub)}#shk td.x{width:130px;text-align:right;color:var(--sub);font-size:12px;font-variant-numeric:tabular-nums}
#shk td.b{width:96px;text-align:right}
#shk .ib{width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--red);transition:background .12s}
#shk .ib svg{width:17px;height:17px}
#shk .ib:hover{background:var(--card2)}#shk .ib.off{color:var(--sub)}
#shk .empty{color:var(--sub);padding:44px 0;text-align:center}
/* 再生中パネル */
#shk .np{grid-row:1;grid-column:3;position:relative;background:var(--panel);border-left:.5px solid var(--line);padding:26px 24px;overflow:auto;display:flex;flex-direction:column;isolation:isolate}
#shk .np>*{flex:none}
#shk .np::before{content:"";position:absolute;inset:-60px;background:var(--art) center/cover no-repeat;filter:blur(40px) saturate(1.7);opacity:.55;z-index:-1;transform:translateZ(0);will-change:transform}
#shk .np::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent,var(--panel) 85%);z-index:-1}
#shk .np .big{width:100%;aspect-ratio:1;border-radius:12px;background:var(--card) center/cover;box-shadow:0 22px 50px #0008,0 0 0 .5px #ffffff15;flex:none;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
#shk.paused .np .big{transform:scale(.9)}
#shk .np .t{font-size:21px;font-weight:800;margin-top:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-.3px}
#shk .np .a{color:var(--sub);font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shk .tag{display:inline-flex;align-items:center;gap:6px;margin-top:12px;font-size:12px;font-weight:700;padding:4px 10px;border-radius:7px;background:#fa2d481f;color:var(--red);align-self:flex-start;font-variant-numeric:tabular-nums}
#shk .tag.pv{background:var(--card);color:var(--sub)}
#shk .map{position:relative;height:6px;margin-top:16px;border-radius:3px;background:var(--card2);overflow:visible;flex:none}
#shk .map i{position:absolute;top:0;bottom:0;border-radius:3px;background:#fa2d4855}
#shk .map i.sel{background:var(--red);box-shadow:0 0 12px #fa2d4880}
#shk .map b{position:absolute;top:-4px;width:3px;height:14px;border-radius:2px;background:var(--ink);transition:left .2s linear;box-shadow:0 0 0 2px var(--panel)}
#shk .maplab{display:flex;justify-content:space-between;color:var(--sub);font-size:10.5px;margin-top:7px;font-variant-numeric:tabular-nums}
#shk .np h3{font-size:12px;color:var(--sub);font-weight:700;margin:24px 0 6px;letter-spacing:.4px}
#shk .q{display:flex;align-items:center;gap:11px;padding:6px;border-radius:10px;cursor:pointer;transition:background .12s}
#shk .q:hover{background:var(--hover)}
#shk .q img{width:40px;height:40px;border-radius:6px;background:var(--card);flex:none;box-shadow:0 2px 6px #0003}
#shk .q .m{flex:1}#shk .q .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}#shk .q .m div+div{color:var(--sub);font-size:12px;font-weight:400}
#shk .q .w{font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
#shk .alink{text-align:left;max-width:100%}#shk .alink:hover{color:var(--red)}
#shk .dig{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}#shk .dig .pill{height:32px;padding:0 13px;font-size:12.5px}
#shk .lyr{margin-top:20px;min-height:104px}
#shk .lyr div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:all .3s}
#shk .lyr .l0,#shk .lyr .l2{color:var(--sub);font-size:14px;font-weight:700;opacity:.5}
#shk .lyr .l1{font-size:22px;font-weight:800;margin:6px 0;white-space:normal;line-height:1.3;letter-spacing:-.3px;animation:shkLy .35s ease}
@keyframes shkLy{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
#shk .sheetx,#shk .sheetbg,#shk .hdr,#shk .smodes,#shk .lyr .la,#shk .lyr .lb{display:none}
#shk .tl{display:flex;align-items:flex-end;gap:10px}#shk .tl .tt{flex:1;min-width:0}
#shk .lk2{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;color:var(--sub);background:var(--card);flex:none;margin-bottom:2px}
#shk .lk2 svg{width:20px;height:20px}#shk .lk2.on{color:var(--red);animation:shkPop .35s ease}
#shk .qp{position:absolute;right:10px;bottom:10px;width:34px;height:34px;border-radius:50%;background:#ffffffeb;color:#141416;display:grid;place-items:center;opacity:0;transform:scale(.85);transition:.15s;box-shadow:0 4px 12px #0005}
#shk .qp svg{width:15px;height:15px;margin-left:2px}
#shk .tile:hover .qp{opacity:1;transform:none}#shk .qp:hover{transform:scale(1.08)!important}
#shk .tile .nm{padding-right:40px}
#shk .tray{position:fixed;left:240px;right:360px;bottom:104px;margin:0 auto;width:max-content;max-width:calc(100% - 640px);z-index:6;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 16px;border-radius:24px;background:var(--glass);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:.5px solid var(--line);box-shadow:0 12px 34px #0007;animation:shkTray .25s cubic-bezier(.2,.8,.2,1)}
#shk .tray[hidden]{display:none}
#shk .frs{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border-radius:15px;background:var(--card);color:var(--sub);font-size:12px;font-weight:600;white-space:nowrap}
#shk .frs svg{width:13px;height:13px}#shk .frs.on{background:#fa2d4824;color:var(--red)}
@keyframes shkTray{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
#shk .tray .tn{display:flex;align-items:center;gap:8px;min-width:0;max-width:420px}
#shk .tray .tn b{flex:none;width:24px;height:24px;border-radius:50%;background:var(--red);color:#fff;font-size:12px;display:grid;place-items:center}
#shk .tray .tn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--sub);font-size:13px}
#shk.busy #shk-go2{opacity:.6}
/* 再生バー */
#shk .bar{grid-row:2;grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);align-items:center;gap:20px;padding:0 22px;border-top:.5px solid var(--line);background:var(--glass);z-index:3}
#shk .now{display:flex;align-items:center;gap:13px}
#shk .now img{width:56px;height:56px;border-radius:8px;background:var(--card);flex:none;box-shadow:0 4px 12px #0005}
#shk .now .m{flex:1}#shk .now .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}#shk .now .m div+div{color:var(--sub);font-size:13px;font-weight:400}
#shk .lk{width:38px;height:38px;border-radius:50%;color:var(--sub);display:grid;place-items:center;transition:transform .15s}
#shk .lk svg{width:21px;height:21px}
#shk .lk.on{color:var(--red);animation:shkPop .35s ease}#shk .lk:hover{background:var(--hover)}
@keyframes shkPop{40%{transform:scale(1.3)}100%{transform:none}}
#shk .ctr{display:flex;flex-direction:column;align-items:center;gap:7px}
#shk .btns{display:flex;align-items:center;gap:26px}
#shk .btns button{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;transition:transform .1s,background .12s}
#shk .btns button:hover{background:var(--hover)}#shk .btns button:active{transform:scale(.92)}
#shk .btns svg{width:24px;height:24px;fill:var(--ink)}
#shk .btns .pp{width:48px;height:48px;background:var(--ink);box-shadow:0 4px 14px #0005}#shk .btns .pp:hover{background:var(--ink);transform:scale(1.04)}
#shk .btns .pp svg{fill:var(--bg);width:22px;height:22px}
#shk .prog{display:flex;align-items:center;gap:10px;width:100%;max-width:560px;font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
#shk .track{flex:1;height:4px;border-radius:2px;background:var(--card2);overflow:hidden;cursor:pointer;transition:height .12s}
#shk .track:hover{height:6px}
#shk .track i{display:block;height:100%;width:100%;background:var(--red);border-radius:2px;transform:scaleX(0);transform-origin:left center;will-change:transform}
#shk .rt{display:flex;align-items:center;justify-content:flex-end;gap:14px}
#shk .seg{display:flex;background:var(--card);border-radius:9px;padding:2px}
#shk .seg button{height:28px;padding:0 10px;border-radius:7px;font-size:12px;color:var(--sub);font-weight:600;white-space:nowrap;transition:all .15s}
#shk .seg button.on{background:var(--card2);color:var(--ink);box-shadow:0 1px 4px #0003}
#shk input[type=range]{width:92px;accent-color:var(--red)}
#shk .close{width:32px;height:32px;border-radius:9px;color:var(--sub);display:grid;place-items:center}#shk .close svg{width:16px;height:16px}#shk .close:hover{background:var(--hover);color:var(--ink)}
#shk .toast{position:fixed;left:50%;top:22px;transform:translate(-50%,-14px);background:var(--glass);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);color:var(--ink);border:.5px solid var(--line);padding:10px 20px;border-radius:22px;font-weight:600;font-size:13px;opacity:0;pointer-events:none;transition:.25s cubic-bezier(.2,.8,.2,1);z-index:9;box-shadow:0 10px 30px #0006;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis}
#shk .toast.on{opacity:1;transform:translate(-50%,0)}
#shk .imp{display:flex;gap:8px;margin:6px 0 10px}#shk .imp input{flex:1;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 12px;font:inherit}
/* アーティスト */
#shk .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:20px}
#shk .acard{text-align:center;padding:10px;border-radius:14px;transition:background .12s}#shk .acard:hover{background:var(--hover)}
#shk .aimg{width:100%;aspect-ratio:1;border-radius:50%;background:var(--card) center/cover;box-shadow:0 8px 22px #0005}
#shk .aimg.big{width:200px;flex:none}
#shk .an{font-weight:700;margin-top:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shk .lv{color:var(--red);font-size:12px;font-weight:700;margin-top:2px}
#shk .ahead{display:flex;align-items:center;gap:30px;margin-bottom:12px}
#shk .ahead h1{font-size:40px}
/* タイマー */
#shk .tmchip{position:fixed;top:16px;right:376px;z-index:4;height:32px;padding:0 14px 0 12px;border-radius:16px;background:var(--red);color:#fff;font-weight:700;font-variant-numeric:tabular-nums;box-shadow:0 6px 18px #fa2d4855;display:inline-flex;align-items:center;gap:6px}
#shk .tmchip svg{width:15px;height:15px}
#shk .tmchip.brk{background:#1fa37a;box-shadow:0 6px 18px #1fa37a55}
#shk .tmcard{position:relative;overflow:hidden;background:linear-gradient(135deg,#fa2d48,#7a1fa2);color:#fff;border-radius:22px;padding:30px;text-align:center;max-width:480px;box-shadow:0 14px 40px #fa2d4840}
#shk .tmcard.brk{background:linear-gradient(135deg,#1fa37a,#1569c7)}
#shk .tmph{opacity:.85;font-weight:700;letter-spacing:.5px}
#shk .tmclk{font-size:76px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-2px;margin:2px 0 16px;line-height:1.05}
#shk .tmbtns{display:flex;gap:10px;justify-content:center}
#shk .tmcard .pill{background:#fff;color:#141416;box-shadow:none}#shk .tmcard .pill.ghost{background:#ffffff2e;color:#fff}
#shk .exam{margin-top:16px;font-size:15px;color:var(--sub)}#shk .exam b{color:var(--red);font-size:26px;font-variant-numeric:tabular-nums}
#shk .seg.big{display:inline-flex}#shk .seg.big button{height:36px;padding:0 18px;font-size:14px}
#shk .tsel{height:40px;min-width:260px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 12px;font:inherit}
#shk .hint{color:var(--sub)}
#shk .mtabs,#shk .msearch{display:none}
/* シャッフルの好み */
#shk .cfgw{position:fixed;inset:0;z-index:12;background:#0008;display:flex;align-items:center;justify-content:center;animation:shkFade .18s ease}
#shk .cfgw[hidden]{display:none}
@keyframes shkFade{from{opacity:0}}
#shk .cfg{width:min(560px,calc(100vw - 24px));background:var(--panel);border:.5px solid var(--line);border-radius:20px;padding:16px 18px 18px;box-shadow:0 24px 60px #000a;animation:shkPop .22s cubic-bezier(.2,.8,.2,1)}
@keyframes shkPop{from{transform:translateY(18px);opacity:.4}}
#shk .cfgh{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}#shk .cfgh b{font-size:17px}
#shk .cfgx{height:32px;padding:0 18px!important;border-radius:16px;background:var(--red)!important;color:#fff!important;font-weight:700}
#shk .cr{display:flex;align-items:center;gap:12px;padding:7px 0;border-bottom:.5px solid var(--line)}
#shk .cr>span{flex:none;width:78px;font-size:13px;font-weight:700;color:var(--sub)}
#shk .cs{flex:1;display:flex;background:var(--card);border-radius:10px;padding:3px;gap:2px}
#shk .cs button{flex:1;height:30px;border-radius:8px;font-size:12.5px;font-weight:600;color:var(--sub);white-space:nowrap}
#shk .cs button.on{background:var(--red);color:#fff}
#shk .ctg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
#shk .ctg button{height:40px;border-radius:12px;background:var(--card);color:var(--sub);font-weight:600;font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px}
#shk .ctg button.on{background:#fa2d4824;color:var(--red)}
#shk .ctg button svg{width:13px;height:13px;opacity:0}#shk .ctg button.on svg{opacity:1}
#shk .cnote{margin-top:10px;font-size:11.5px;color:var(--sub);line-height:1.5}
#shk .cfgsum{display:flex;align-items:center;gap:10px;width:100%;max-width:680px;height:46px;padding:0 6px 0 14px;border-radius:14px;background:var(--card);color:var(--ink);text-align:left;margin:-4px 0 4px}
#shk .cfgsum svg{color:var(--red)}#shk .cfgsum span{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;color:var(--sub);font-weight:600}
#shk .cfgsum b{flex:none;height:34px;padding:0 15px;border-radius:11px;background:var(--red);color:#fff;display:grid;place-items:center;font-size:13px}
@media (max-width:1180px){#shk{grid-template-columns:230px minmax(0,1fr)}#shk .np{display:none}#shk .tmchip{right:18px}#shk .tray{right:0;left:230px;max-width:calc(100% - 270px)}}
@media (max-width:860px){#shk .bar{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}#shk .rt{display:none}}
/* ---------- スマホ ---------- */
@media (max-width:760px){
 #shk{--glass:rgba(30,30,32,.95)}
 @media (prefers-color-scheme:light){#shk{--glass:rgba(250,250,252,.96)}}
 #shk .tray{backdrop-filter:none;-webkit-backdrop-filter:none}
 #shk .cfgw{align-items:flex-end}#shk .cfg{width:100%;border-radius:22px 22px 0 0;padding:14px 14px calc(16px + env(safe-area-inset-bottom))}#shk .cr>span{width:62px;font-size:12px}#shk .cs button{font-size:11.5px;height:32px}
 #shk .cfgsum{margin:0 0 4px}
 #shk-open{right:12px;bottom:calc(150px + env(safe-area-inset-bottom));height:42px;padding:0 15px 0 12px;font-size:13.5px}
 #shk{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);font-size:15px}
 #shk .side,#shk .keys{display:none}
 #shk .main{grid-row:1;grid-column:1;padding:calc(18px + env(safe-area-inset-top)) 18px calc(170px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
 #shk h1{font-size:32px;gap:8px;margin-bottom:16px;white-space:normal}
 #shk h1.fh{display:none}
 #shk h1.fh+h2{margin-top:4px}
 #shk .frs span{display:none}#shk .frs{width:30px;padding:0;justify-content:center}
 #shk h1 .pill{flex:none}
 #shk h1 .pill{height:32px;padding:0 13px;font-size:13px}
 #shk h2{font-size:21px;margin:26px 0 12px}
 #shk .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 #shk .tile{font-size:15px;padding:12px;border-radius:12px}
 #shk .tile:hover{transform:none}
 #shk .tile.stn .ck{opacity:1;transform:none;width:30px;height:30px}
 #shk .qp{opacity:.92;transform:none;width:30px;height:30px;right:8px;bottom:8px}
 #shk .tray{left:10px;right:10px;bottom:calc(142px + env(safe-area-inset-bottom));max-width:none;width:auto;padding:7px 7px 7px 14px}
 #shk .tray .tn{flex:1}
 #shk.sheet .tray{display:none}
 #shk .agrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
 #shk .acard{padding:4px}#shk .an{font-size:13px}
 #shk .ahead{flex-direction:column;align-items:flex-start;gap:16px}#shk .aimg.big{width:150px}#shk .ahead h1{font-size:32px}
 #shk td.a,#shk td.x{display:none}#shk td.t{width:auto;white-space:normal;line-height:1.25}
 #shk td.b{width:80px}#shk tr.r{height:64px}#shk .ib{width:38px;height:38px}
 #shk .msearch{display:block;margin:0 0 16px}
 #shk .msearch input{width:100%;height:42px;border-radius:12px;border:0;background:var(--card2);color:var(--ink);padding:0 14px 0 38px;font-size:17px;outline:0;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%238e8e93'%3E%3Cpath d='M10 3a7 7 0 015.6 11.2l4.6 4.6a1 1 0 01-1.4 1.4l-4.6-4.6A7 7 0 1110 3zm0 2a5 5 0 100 10 5 5 0 000-10z'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:12px center;background-size:18px}
 #shk .imp{flex-direction:column}
 #shk .tmcard{padding:26px 20px}#shk .tmclk{font-size:64px}
 #shk .tsel{min-width:0;width:100%}
 /* タブバー（ガラス） */
 #shk .mtabs{position:fixed;left:0;right:0;bottom:0;z-index:5;display:flex;background:var(--glass);border-top:.5px solid var(--line);padding:6px 6px calc(4px + env(safe-area-inset-bottom))}
 #shk .mtabs .nav{flex:1;flex-direction:column;justify-content:center;gap:3px;height:50px;padding:0;font-size:10px;font-weight:600;color:var(--sub);background:none;border-radius:0}
 #shk .mtabs .nav svg{width:24px;height:24px}
 #shk .mtabs .nav.on{color:var(--red);background:none}
 /* ミニプレーヤー（浮いてるカプセル） */
 #shk .bar{position:fixed;left:10px;right:10px;bottom:calc(68px + env(safe-area-inset-bottom));z-index:6;display:flex;align-items:center;gap:6px;height:64px;padding:0 8px 0 8px;border:.5px solid var(--line);border-radius:18px;background:var(--glass);box-shadow:0 10px 30px #0006}
 #shk .now{flex:1;gap:11px}#shk .now img{width:46px;height:46px;border-radius:8px}#shk .now .m div{font-size:14.5px}#shk .now .m div+div{font-size:12.5px}
 #shk .ctr{flex:none;gap:0}
 #shk .prog{position:absolute;left:16px;right:16px;bottom:0;width:auto;max-width:none}#shk .prog span{display:none}#shk .track{height:2px;background:transparent}
 #shk .btns{gap:0}#shk #shk-prev{display:none}
 #shk .btns button{width:42px;height:42px}#shk .btns svg{width:26px;height:26px}
 #shk .btns .pp{width:42px;height:42px;background:none;box-shadow:none}#shk .btns .pp:hover{background:none}#shk .btns .pp svg{fill:var(--ink);width:26px;height:26px}
 #shk .rt{display:none}
 #shk .np{display:none}
 #shk .tmchip{top:calc(10px + env(safe-area-inset-top));right:14px;height:30px;font-size:12.5px}
 #shk .toast{top:calc(12px + env(safe-area-inset-top))}
 /* フルスクリーン再生画面 */
 #shk.sheet .sheetbg{display:block;position:fixed;inset:0;z-index:7;background:#111;overflow:hidden;animation:shkUp .35s cubic-bezier(.2,.8,.2,1)}
 #shk.sheet .sheetbg::before{content:"";position:absolute;inset:-25%;background:var(--art) center/cover no-repeat;filter:blur(40px) saturate(1.8) brightness(.62);transform:scale(1.15) translateZ(0);will-change:transform}
 @keyframes shkUp{from{transform:translateY(100%)}to{transform:none}}
 #shk.sheet .np{display:flex;position:fixed;left:0;right:0;top:0;bottom:calc(196px + env(safe-area-inset-bottom));z-index:8;background:none;border:0;padding:calc(6px + env(safe-area-inset-top)) 26px 4px;color:#fff;overflow:auto;animation:shkUp .35s cubic-bezier(.2,.8,.2,1)}
 #shk.sheet .np::before,#shk.sheet .np::after{display:none}
 #shk.sheet .sheetx{display:flex;align-self:center;justify-content:center;width:60px;height:30px;margin-bottom:10px;color:#ffffffb0}
 #shk.sheet .sheetx svg{width:30px;height:30px}
 #shk.sheet .np .big{width:min(100%,44vh);align-self:center;border-radius:14px;box-shadow:0 26px 60px #000a}
 #shk.sheet .np .t{color:#fff;font-size:22px;margin-top:24px}
 #shk.sheet .np .a{color:#ffffffa6;font-size:18px}
 #shk.sheet .tag{background:#ffffff26;color:#fff}
 #shk.sheet .map{background:#ffffff2e}#shk.sheet .map i{background:#ffffff40}#shk.sheet .map i.sel{background:#fff;box-shadow:0 0 12px #fff8}#shk.sheet .map b{background:#fff;box-shadow:none}
 #shk.sheet .maplab{color:#ffffff88}
 #shk.sheet .dig .pill{background:#ffffff2e;color:#fff;box-shadow:none}#shk.sheet .dig .pill:first-child{background:#fff;color:#141416}
 #shk.sheet .lyr .l1{color:#fff;font-size:22px}#shk.sheet .lyr .l0,#shk.sheet .lyr .l2{color:#ffffff99}
 #shk.sheet .np h3{color:#ffffff99}#shk.sheet .q .m div+div,#shk.sheet .q .w{color:#ffffff88}#shk.sheet .empty{color:#ffffff88}
 #shk.sheet .bar{left:0;right:0;bottom:0;height:calc(196px + env(safe-area-inset-bottom));z-index:9;flex-direction:column;align-items:stretch;justify-content:center;gap:14px;padding:4px 26px calc(14px + env(safe-area-inset-bottom));border:0;border-radius:0;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;color:#fff;animation:shkUp .35s cubic-bezier(.2,.8,.2,1)}
 #shk.sheet .now{display:none}
 #shk.sheet .ctr{align-items:stretch;gap:14px;flex-direction:column-reverse}
 #shk.sheet .prog{position:static;width:100%;color:#ffffffa0}#shk.sheet .prog span{display:inline}#shk.sheet .track{height:5px;background:#ffffff40}#shk.sheet .track i{background:#fff}
 #shk.sheet .btns{justify-content:space-evenly;gap:0}#shk.sheet #shk-prev{display:flex}
 #shk.sheet .btns button{width:64px;height:64px}#shk.sheet .btns svg{fill:#fff;width:38px;height:38px}
 #shk.sheet .btns .pp svg{width:46px;height:46px;fill:#fff}
 #shk.sheet .rt{display:flex;justify-content:center}#shk.sheet .rt input,#shk.sheet .rt .close{display:none}
 #shk.sheet .seg{background:#ffffff26}#shk.sheet .seg button{color:#ffffffb0;padding:0 11px}#shk.sheet .seg button.on{background:#ffffff40;color:#fff;box-shadow:none}
 #shk.sheet .mtabs,#shk.sheet .tmchip{display:none}
 #shk.sheet .np{bottom:calc(232px + env(safe-area-inset-bottom))}
 #shk.sheet .bar{height:calc(232px + env(safe-area-inset-bottom))}
 #shk.sheet .smodes{display:flex;justify-content:space-around;order:3}
 #shk.sheet .smodes button{width:46px;height:36px;border-radius:10px;color:#ffffffa0;display:grid;place-items:center;transition:all .15s}
 #shk.sheet .smodes button svg{width:22px;height:22px}
 #shk.sheet .smodes button.on{background:#ffffff33;color:#fff}
 #shk.sheet .rt{order:2}#shk.sheet .ctr{order:1}
 #shk.sheet .lk2{background:#ffffff26;color:#fff}#shk.sheet .lk2.on{color:#fff;background:var(--red)}
 #shk.sheet .np .big{touch-action:none;will-change:transform}
 /* アート表示（初期）: スクロールなしで1画面に収める */
 #shk.sheet:not([data-sm="lyr"]):not([data-sm="q"]) .np{overflow:hidden;justify-content:center}
 #shk.sheet:not([data-sm="lyr"]):not([data-sm="q"]) .np :is(.map,.maplab,.dig,.lyr,h3,#shk-qu){display:none}
 #shk.sheet:not([data-sm="lyr"]):not([data-sm="q"]) .np .big{width:min(100%,calc(100vh - 470px),400px)}
 #shk.sheet:not([data-sm="lyr"]):not([data-sm="q"]) .sheetx{position:absolute;top:calc(4px + env(safe-area-inset-top));left:50%;transform:translateX(-50%)}
 /* 歌詞・深掘り表示: 上に小さいジャケットの見出し */
 #shk.sheet[data-sm] .np .hdr{display:flex;align-items:center;gap:12px;margin-bottom:10px}
 #shk.sheet[data-sm=""] .np .hdr{display:none}
 #shk.sheet .hdr img{width:58px;height:58px;border-radius:8px;box-shadow:0 6px 16px #0006}
 #shk.sheet .hdr .m{flex:1;min-width:0}#shk.sheet .hdr .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;font-size:16px}#shk.sheet .hdr .m div+div{font-weight:400;color:#ffffffa6;font-size:14px}
 #shk.sheet[data-sm="lyr"] .np :is(.big,.tl,.tag,.map,.maplab,.dig,h3,#shk-qu){display:none}
 #shk.sheet[data-sm="lyr"] .np{overflow:hidden}
 #shk.sheet[data-sm="lyr"] .lyr{flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;margin:0}
 #shk.sheet[data-sm="lyr"] .lyr div{white-space:normal;line-height:1.25}
 #shk.sheet[data-sm="lyr"] .lyr .la,#shk.sheet[data-sm="lyr"] .lyr .lb{display:block}
 #shk.sheet[data-sm="lyr"] .lyr :is(.la,.l0,.l2,.lb){font-size:24px;font-weight:800;color:#ffffff4a}
 #shk.sheet[data-sm="lyr"] .lyr .l1{font-size:31px;color:#fff;filter:none;margin:0}
 #shk.sheet[data-sm="q"] .np :is(.big,.tl,.lyr){display:none}
 #shk.sheet .np,#shk.sheet .bar,#shk.sheet .sheetbg{transform:translateY(var(--drag,0px))}
 #shk.sheet .np{overscroll-behavior:contain}
 #shk.sheet .sheetx,#shk.sheet .np .big,#shk.sheet .sheetbg,#shk.sheet .bar{touch-action:none}
 #shk{overscroll-behavior:contain}
 #shk.sheet.dragging .np,#shk.sheet.dragging .bar,#shk.sheet.dragging .sheetbg{animation:none}
 #shk.sheet.anim .np,#shk.sheet.anim .bar,#shk.sheet.anim .sheetbg{transition:transform .26s cubic-bezier(.2,.8,.2,1);animation:none}
 #shk.sheet.dragging .sheetbg,#shk.sheet.anim .sheetbg{border-radius:22px 22px 0 0}
 #shk.sheet .main{visibility:hidden}
}
`;
const ICON = {
  shuffle: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M17 3l4 4-4 4V8h-2.2c-1.4 0-2.2.6-3.1 2l-.6.9-1.2-1.8.3-.5C11.4 6.7 12.7 6 14.8 6H17V3zM3 6h3.2c2.1 0 3.4.7 4.6 2.6l2.4 3.8c.9 1.4 1.7 2 3.1 2H17v-3l4 4-4 4v-3h-.7c-2.1 0-3.4-.7-4.6-2.6l-2.4-3.8C8.4 8.6 7.6 8 6.2 8H3V6zm0 10h3.2c1.4 0 2.2-.6 3.1-2l.6-.9 1.2 1.8-.3.5C9.6 17.3 8.3 18 6.2 18H3v-2z"/></svg>',
  heart: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 20.5c-.3 0-.6-.1-.8-.3C6.4 16.4 3 13.4 3 9.3 3 6.4 5.2 4.2 8 4.2c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.8 0 5 2.2 5 5.1 0 4.1-3.4 7.1-8.2 10.9-.2.2-.5.3-.8.3zM8 6.2c-1.7 0-3 1.3-3 3.1 0 3 2.7 5.6 7 9 4.3-3.4 7-6 7-9 0-1.8-1.3-3.1-3-3.1-1.3 0-2.4.8-2.9 2-.2.4-.6.6-1.1.6s-.9-.2-1.1-.6C10.4 7 9.3 6.2 8 6.2z"/></svg>',
  heartF: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 20.5c-.3 0-.6-.1-.8-.3C6.4 16.4 3 13.4 3 9.3 3 6.4 5.2 4.2 8 4.2c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.8 0 5 2.2 5 5.1 0 4.1-3.4 7.1-8.2 10.9-.2.2-.5.3-.8.3z"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M10 3a7 7 0 015.6 11.2l4.6 4.6a1 1 0 01-1.4 1.4l-4.6-4.6A7 7 0 1110 3zm0 2a5 5 0 100 10 5 5 0 000-10z"/></svg>',
  find: '<svg width="20" height="20" viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2"/><rect x="3" y="13" width="8" height="8" rx="2.2"/><rect x="13" y="13" width="8" height="8" rx="2.2"/></svg>',
  note: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M19 3.5v11.3a3.3 3.3 0 11-2-3V7.6l-7 1.6v7.6a3.3 3.3 0 11-2-3V6.6c0-.5.3-.9.8-1l9-2.1c.6-.1 1.2.3 1.2 1z"/></svg>',
  lib: '<svg width="20" height="20" viewBox="0 0 24 24"><rect x="3" y="3" width="3" height="18" rx="1.2"/><rect x="8.5" y="3" width="3" height="18" rx="1.2"/><path d="M14.4 4.6l2.8-1c.6-.2 1.3.1 1.5.7l4.1 14.8c.2.6-.1 1.3-.7 1.5l-2.8 1c-.6.2-1.3-.1-1.5-.7L13.7 6.1c-.2-.6.1-1.3.7-1.5z"/></svg>',
  artist: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3a4.5 4.5 0 110 9 4.5 4.5 0 010-9zm0 11c4.4 0 8 2.2 8 5v.8c0 .7-.5 1.2-1.2 1.2H5.2C4.5 21 4 20.5 4 19.8V19c0-2.8 3.6-5 8-5z"/></svg>',
  timer: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M9 1.5h6a1 1 0 010 2h-2v1.6a8.5 8.5 0 11-2 0V3.5H9a1 1 0 010-2zm3 5.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zm0 2a1 1 0 011 1v3.6l2.2 2.2a1 1 0 01-1.4 1.4l-2.5-2.5a1 1 0 01-.3-.7V10a1 1 0 011-1z"/></svg>',
  hist: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3a9 9 0 11-8.5 12 1 1 0 011.9-.6A7 7 0 105 9.2V10h1.5a.8.8 0 01.6 1.3l-2.5 3a.8.8 0 01-1.2 0l-2.5-3A.8.8 0 011.5 10H3A9 9 0 0112 3zm0 4a1 1 0 011 1v3.6l2.2 2.2a1 1 0 01-1.4 1.4l-2.5-2.5a1 1 0 01-.3-.7V8a1 1 0 011-1z"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M6.3 6.3a1 1 0 011.4 0L12 10.6l4.3-4.3a1 1 0 111.4 1.4L13.4 12l4.3 4.3a1 1 0 01-1.4 1.4L12 13.4l-4.3 4.3a1 1 0 01-1.4-1.4l4.3-4.3-4.3-4.3a1 1 0 010-1.4z"/></svg>',
  down: '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4.3 9.3a1 1 0 011.4-.1L12 14.2l6.3-5a1 1 0 011.2 1.6l-7 5.5a1 1 0 01-1.2 0l-7-5.5a1 1 0 01-.1-1.5z"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24"><path d="M20.3 5.3a1 1 0 010 1.4l-10.5 10.5a1 1 0 01-1.4 0L3.7 12.5a1 1 0 011.4-1.4l4 4 9.8-9.8a1 1 0 011.4 0z"/></svg>',
  lyrics: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M5 3h14a3 3 0 013 3v9a3 3 0 01-3 3h-6.6l-4.2 3.4c-.7.5-1.7.1-1.7-.8V18H5a3 3 0 01-3-3V6a3 3 0 013-3zm2.5 5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm9 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm-4.5 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3z"/></svg>',
  queue: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M3 5.5A1.5 1.5 0 014.5 4h15a1.5 1.5 0 010 3h-15A1.5 1.5 0 013 5.5zm0 6A1.5 1.5 0 014.5 10h9a1.5 1.5 0 010 3h-9A1.5 1.5 0 013 11.5zM4.5 16h9a1.5 1.5 0 010 3h-9a1.5 1.5 0 010-3zM17 15.4v-4.8c0-.8.9-1.2 1.5-.8l3.6 2.4c.6.4.6 1.2 0 1.6l-3.6 2.4c-.6.4-1.5 0-1.5-.8z"/></svg>',
  sliders: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M4 6h9.2a2.5 2.5 0 014.6 0H20a1 1 0 010 2h-2.2a2.5 2.5 0 01-4.6 0H4a1 1 0 010-2zm0 10h2.2a2.5 2.5 0 014.6 0H20a1 1 0 010 2h-9.2a2.5 2.5 0 01-4.6 0H4a1 1 0 010-2z"/></svg>',
  sparkle: '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2zM19 15l1 2.6 2.6 1-2.6 1L19 22l-1-2.4-2.6-1 2.6-1z"/></svg>',
  play: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M7 4.5v15c0 .8.9 1.3 1.6.9l12.2-7.5c.6-.4.6-1.3 0-1.7L8.6 3.6C7.9 3.2 7 3.7 7 4.5z"/></svg>',
  pause: '<svg width="20" height="20" viewBox="0 0 24 24"><rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/></svg>',
  next: '<svg width="24" height="20" viewBox="0 0 32 24"><path d="M2 5v14c0 .8.9 1.2 1.5.8L14 13.1V19c0 .8.9 1.2 1.5.8l11-7c.6-.4.6-1.2 0-1.6l-11-7C14.9 3.8 14 4.2 14 5v5.9L3.5 4.2C2.9 3.8 2 4.2 2 5z"/></svg>',
  prev: '<svg width="24" height="20" viewBox="0 0 32 24"><g transform="translate(32 0) scale(-1 1)"><path d="M2 5v14c0 .8.9 1.2 1.5.8L14 13.1V19c0 .8.9 1.2 1.5.8l11-7c.6-.4.6-1.2 0-1.6l-11-7C14.9 3.8 14 4.2 14 5v5.9L3.5 4.2C2.9 3.8 2 4.2 2 5z"/></g></svg>',
};
const UI = {};
(function buildUI() {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const open = document.createElement('button'); open.id = 'shk-open'; open.innerHTML = ICON.shuffle + '<span>試聴機</span>'; document.body.append(open);
  const root = document.createElement('div'); root.id = 'shk'; root.hidden = true;
  root.innerHTML = `
  <aside class="side">
    <div class="brand"><i>${ICON.note}</i>シャッフル試聴機</div>
    <label class="sbox">${ICON.search}<input id="shk-q" placeholder="検索（全楽曲）"></label>
    <button class="nav on" data-view="find"><span class="ic">${ICON.find}</span>見つける</button>
    <button class="nav" data-view="search"><span class="ic">${ICON.search}</span>検索結果</button>
    <div class="sideh">ライブラリ</div>
    <button class="nav" data-view="added"><span class="ic">${ICON.heartF}</span>追加した曲<span class="ct" id="shk-ca"></span></button>
    <button class="nav" data-view="artists"><span class="ic">${ICON.artist}</span>アーティスト図鑑<span class="ct" id="shk-cr"></span></button>
    <button class="nav" data-view="timer"><span class="ic">${ICON.timer}</span>勉強タイマー</button>
    <button class="nav" data-view="hist"><span class="ic">${ICON.hist}</span>履歴<span class="ct" id="shk-ch"></span></button>
    <div class="keys"><b>Space</b>再生/停止<br><b>→</b>次 <b>←</b>前の曲<br><b>L</b>プレイリストに追加<br><b>R</b>サビ頭から <b>D</b>この人をもっと<br><b>F</b>初めての曲だけ ON/OFF<br><b>S</b>シャッフルの好み<br><b>1</b>〜<b>5</b>長さ切替<br><b>↑↓</b>音量 <b>/</b>検索 <b>Esc</b>閉じる<div class="ver">v${VER}</div></div>
  </aside>
  <main class="main" id="shk-main"></main>
  <section class="np" id="shk-np"></section>
  <footer class="bar">
    <div class="now"><img id="shk-nart" alt=""><div class="m"><div id="shk-nt">—</div><div id="shk-na"></div></div><button class="lk" id="shk-lk" title="プレイリストに追加 (L)">${ICON.heart}</button></div>
    <div class="ctr">
      <div class="btns"><button id="shk-prev" title="前の曲 (←)">${ICON.prev}</button><button class="pp" id="shk-pp" title="再生/停止 (Space)">${ICON.play}</button><button id="shk-next" title="次 (→)">${ICON.next}</button></div>
      <div class="prog"><span id="shk-c">0:00</span><div class="track" id="shk-track"><i id="shk-pg"></i></div><span id="shk-d">0:00</span></div>
    </div>
    <div class="smodes"><button data-sm="lyr" title="歌詞">${ICON.lyrics}</button><button data-sm="q" title="深掘り・次に再生">${ICON.queue}</button></div><div class="rt"><div class="seg" id="shk-seg"></div><input type="range" id="shk-vol" min="0" max="1" step="0.01" title="音量 (↑↓)"><button class="close" id="shk-close" title="閉じる (Esc)">${ICON.x}</button></div>
  </footer>
  <button class="tmchip" id="shk-tm" hidden></button>
  <div class="tray" id="shk-tray" hidden><div class="tn" id="shk-trayn"></div><button class="frs" id="shk-fresh" title="初めての曲だけ (F)"></button><button class="frs cfgb" id="shk-cfgb" title="シャッフルの好み (S)">${ICON.sliders}<span>調整</span></button><button class="pill ghost" id="shk-clr2">解除</button><button class="pill" id="shk-go2">${ICON.shuffle}シャッフル</button></div>
  <div class="sheetbg"></div>
  <div class="cfgw" id="shk-cfgw" hidden><div class="cfg" id="shk-cfg"></div></div>
  <nav class="mtabs"><button class="nav on" data-view="find">${ICON.find}見つける</button><button class="nav" data-view="search">${ICON.search}検索</button><button class="nav" data-view="added">${ICON.heartF}追加</button><button class="nav" data-view="artists">${ICON.artist}図鑑</button><button class="nav" data-view="timer">${ICON.timer}タイマー</button></nav>
  <div class="toast" id="shk-toast"></div>`;
  document.body.append(root);
  const $ = id => root.querySelector('#shk-' + id);
  $('np').innerHTML = `<button class="sheetx" id="shk-sheetx" aria-label="閉じる">${ICON.down}</button><div class="empty">まだ何も流れてない</div>`;
  // 全画面プレーヤー: 指に吸い付いて動いて、下にシュッと払うか大きく下げると閉じる
  let sw = null;
  const setDrag = (px, anim) => { root.style.setProperty('--drag', px + 'px'); root.classList.toggle('dragging', !anim); };
  UI.closeSheet = () => {
    root.classList.remove('dragging'); root.classList.add('closing'); setDrag(window.innerHeight, true); root.classList.add('anim');
    setTimeout(() => { root.classList.remove('sheet', 'closing', 'anim'); setDrag(0, true); }, 260);
  };
  root.addEventListener('touchstart', e => {
    sw = null;
    if (!root.classList.contains('sheet') || !e.target.closest('.np,.sheetbg,.bar') || e.target.closest('.seg,.track,input')) return;
    if ($('np').scrollTop > 0 && e.target.closest('.np')) return;
    sw = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), dy: 0, dx: 0, on: false, h: false, art: !!e.target.closest('.np .big') };
  }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (!sw) return;
    const dy = e.touches[0].clientY - sw.y, dx = e.touches[0].clientX - sw.x;
    if (!sw.on && !sw.h) {
      if (sw.art && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) sw.h = true;   // ジャケットを横に払う → 曲送り
      else if (dy > 0) sw.on = true;              // 下向きに動き始めた瞬間に、スクロールより先に奪う
      else if (dy < 0) { sw = null; return; }     // 上向きなら普通にスクロールさせる
      else return;
    }
    if (e.cancelable) e.preventDefault();
    if (sw.h) { sw.dx = dx; const b = $('np').querySelector('.big'); if (b) { b.style.transition = 'none'; b.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`; b.style.opacity = String(1 - Math.min(.5, Math.abs(dx) / 500)); } return; }
    sw.dy = Math.max(0, dy); root.classList.remove('anim'); setDrag(sw.dy, false);
  }, { passive: false });
  const resetBig = () => { const b = $('np').querySelector('.big'); if (b) { b.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1), opacity .25s'; b.style.transform = ''; b.style.opacity = ''; } };
  root.addEventListener('touchcancel', () => {
    if (!sw) return; const h = sw.h; sw = null;
    if (h) resetBig(); else { root.classList.add('anim'); setDrag(0, true); setTimeout(() => root.classList.remove('anim'), 260); }
  }, { passive: true });
  root.addEventListener('touchend', () => {
    if (!sw) return;
    const { dy, dx, t, on, h } = sw; sw = null;
    if (h) {
      const b = $('np').querySelector('.big'), v = Math.abs(dx) / Math.max(1, performance.now() - t);
      if (Math.abs(dx) > 90 || (Math.abs(dx) > 30 && v > 0.45)) {
        if (b) { b.style.transition = 'transform .2s ease, opacity .2s'; b.style.transform = `translateX(${dx < 0 ? -420 : 420}px) rotate(${dx < 0 ? -8 : 8}deg)`; b.style.opacity = '0'; }
        setTimeout(() => dx < 0 ? next('user') : prev(), 120);
        setTimeout(() => { if (b && b.isConnected) resetBig(); }, 1500);   // 曲が変わらなかったときにジャケットが消えたままにならないように
      } else resetBig();
      return;
    }
    if (!on) return;
    const v = dy / Math.max(1, performance.now() - t);           // px/ms
    if (dy > 140 || (dy > 30 && v > 0.45)) UI.closeSheet();
    else { root.classList.add('anim'); setDrag(0, true); setTimeout(() => root.classList.remove('anim'), 260); }
  }, { passive: true });
  const isMobile = () => matchMedia('(max-width: 760px)').matches;
  root.addEventListener('submit', e => { if (e.target.id === 'shk-msf') { e.preventDefault(); const v = root.querySelector('#shk-q2').value; root.querySelector('#shk-q2').blur(); doSearch(false, v); } });
  let view = 'find', searchRes = [], lastQ = '', searchOff = 0;
  let recs = { stations: [], playlists: [], mine: LS.get('mine', []) };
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
    // 自分のプレイリスト
    try {
      let all = [], url = '/v1/me/library/playlists?limit=100';
      for (let i = 0; i < 3 && url; i++) { const j = await api(url).then(r => r.json()); all = all.concat(j.data || []); url = j.next || null; }
      const old = Object.fromEntries(recs.mine.map(m => [m.id, m]));
      recs.mine = await Promise.all(all.filter(p => p.attributes?.name).map(async p => {
        const o = { id: p.id, n: p.attributes.name, art: p.attributes.artwork?.url || '', mosaic: old[p.id]?.mosaic || [] };
        const j = await getJ(`/v1/me/library/playlists/${p.id}/tracks?limit=4`);
        o.ok = (j.data || []).some(x => x.attributes?.playParams?.catalogId);
        if (!o.art) o.mosaic = (j.data || []).map(x => x.attributes?.artwork?.url).filter(Boolean);
        return o;
      })).then(l => l.filter(o => o.ok));
      LS.set('mine', recs.mine);
      if (view === 'find') { const y = $('main').scrollTop; render(); $('main').scrollTop = y; }
    } catch (e) {}
  };
  const mineTile = o => {
    const k = 'lp|' + o.id, on = st.sel.has(k) ? ' on' : '';
    let bg;
    if (o.art) bg = `url('${esc(art(o, 400))}') center/cover`;
    else if (o.mosaic.length >= 4) bg = o.mosaic.slice(0, 4).map((u, i) => `url('${esc(u.replace('{w}', 200).replace('{h}', 200))}') ${i % 2 ? '100%' : '0'} ${i > 1 ? '100%' : '0'}/50.5% 50.5% no-repeat`).join(',') + ',#333';
    else if (o.mosaic.length) bg = `url('${esc(o.mosaic[0].replace('{w}', 400).replace('{h}', 400))}') center/cover`;
    else bg = 'linear-gradient(135deg,#fa2d48,#5b2bd6)';
    return `<button class="tile mine${on}" data-k="${esc(k)}" style="background:${bg}"><span class="sh"></span><span class="nm">${esc(o.n)}</span><span class="ck">${ICON.check}</span><span class="qp" title="これだけ流す">${ICON.play}</span></button>`;
  };
  const artTile = (o, cls, extra) => `<button class="tile ${cls}" ${extra} style="background:#333 url('${esc(art(o, 400))}') center/cover"><span class="sh"></span><span class="nm">${esc(o.n)}</span><span class="ck">${cls === 'stn' ? ICON.play : ICON.check}</span></button>`;
  const recsHTML = () => (recs.stations.length ? `<h2>あなたのステーション</h2><div class="grid">${recs.stations.map(o => artTile(o, 'stn', `data-stn="${esc(o.id)}" data-n="${esc(o.n)}"`)).join('')}</div>` : '') +
    (recs.mine.length ? `<h2>あなたのプレイリスト</h2><div class="grid">${recs.mine.map(mineTile).join('')}</div>` : '') +
    (recs.playlists.length ? `<h2>あなたにおすすめ</h2><div class="grid">${recs.playlists.map(o => artTile(o, st.sel.has('pl|' + o.id) ? 'on' : '', `data-k="${esc('pl|' + o.id)}"`)).join('')}</div>` : '');

  UI.toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(UI.toast.t); UI.toast.t = setTimeout(() => e.classList.remove('on'), 1800); };
  UI.setPlaying = v => { $('pp').innerHTML = v ? ICON.pause : ICON.play; root.classList.toggle('paused', !v); };
  UI.likeState = () => { const on = !!(P.cur && st.added[P.cur.id]); $('lk').innerHTML = on ? ICON.heartF : ICON.heart; $('lk').classList.toggle('on', on); root.querySelectorAll('.lk2').forEach(b => { b.innerHTML = on ? ICON.heartF : ICON.heart; b.classList.toggle('on', on); }); };
  UI.counts = () => { $('ca').textContent = Object.keys(st.added).length || ''; $('ch').textContent = st.hist.length || ''; const ar = new Set(Object.keys(st.added).map(id => st.sart[id]?.[0]).filter(Boolean)); $('cr').textContent = ar.size || ''; };

  function drawSeg() { $('seg').innerHTML = MODES.map(([v, l], i) => `<button data-m="${v}" class="${String(v) === String(st.mode) ? 'on' : ''}" title="${i + 1}">${l}</button>`).join(''); }
  function setMode(v) { st.mode = isNaN(+v) ? v : +v; LS.set('mode', st.mode); drawSeg(); UI.queue(); if (P.cur && !P.full) UI.nowPlaying(P.cur, P.cur.seg); }
  $('seg').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };
  drawSeg();
  $('vol').value = st.vol;
  $('vol').oninput = e => { st.vol = +e.target.value; LS.set('vol', st.vol); setVol(st.vol); };

  // ---- 中央 ----
  const rowsHTML = (arr, kind) => arr.length ? `<table>${arr.map((s, i) => `<tr class="r${P.cur?.id === s.id ? ' cur' : ''}" data-i="${i}" data-k="${kind}"><td class="art"><img src="${esc(art(s, 80))}" loading="lazy" alt=""></td><td class="t">${esc(s.n)}</td><td class="a">${esc(s.a)}</td><td class="x">${kind === 'hist' ? esc(new Date(s.t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) : ''}</td><td class="b"><button class="ib" data-act="play" title="サビを再生">${ICON.play}</button><button class="ib${st.added[s.id] ? '' : ' off'}" data-act="add" title="プレイリストに追加">${st.added[s.id] ? ICON.heartF : ICON.heart}</button></td></tr>`).join('')}</table>` : `<div class="empty">${kind === 'search' ? '曲名やアーティスト名で、Apple Music の全楽曲から探せる' : 'まだ何もない'}</div>`;
  const addedArr = () => Object.entries(st.added).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.t || 0) - (a.t || 0));
  function listOf(kind) { return kind === 'search' ? searchRes : kind === 'added' ? addedArr() : kind === 'hist' ? st.hist : kind === 'aliked' ? aLiked : []; }
  function render() {
    const m = $('main');
    root.querySelectorAll('.nav').forEach(n => n.classList.toggle('on', n.dataset.view === (view === 'artist' ? 'artists' : view)));
    UI.counts();
    if (view === 'find') {
      m.innerHTML = `<h1 class="fh">見つける</h1>` + `<button class="cfgsum" id="shk-cfgs">${ICON.sliders}<span>${esc(cfgSummary())}</span><b>調整</b></button>` +
        recsHTML() + SRC.map(s => `<h2>${esc(s.cat)}</h2><div class="grid">${s.items.map(([n, t, id, c1, c2]) => `<button class="tile${st.sel.has(t + '|' + id) ? ' on' : ''}" data-k="${esc(t + '|' + id)}" style="background:linear-gradient(135deg,${c1},${c2})"><span class="nm">${esc(n)}</span><span class="ck">${ICON.check}</span><span class="qp" title="これだけ流す">${ICON.play}</span></button>`).join('')}</div>`).join('');
    } else if (view === 'search') {
      m.innerHTML = `<form class="msearch" id="shk-msf"><input id="shk-q2" type="search" enterkeyhint="search" placeholder="アーティスト、曲名" value="${esc(lastQ)}"></form><h1>${lastQ ? `「${esc(lastQ)}」` : '検索'} ${searchRes.length ? `<button class="pill" id="shk-ss">${ICON.shuffle}シャッフル</button><button class="pill ghost" id="shk-more">もっと読み込む</button>` : ''}</h1>` + rowsHTML(searchRes, 'search');
    } else if (view === 'added') {
      const a = addedArr();
      m.innerHTML = `<h1>追加した曲 ${a.length ? `<button class="pill" id="shk-as">${ICON.shuffle}シャッフル</button>` : ''}</h1>` + rowsHTML(a, 'added');
    } else if (view === 'hist') {
      m.innerHTML = `<h1>履歴 ${st.hist.length ? '<button class="pill ghost" id="shk-hc">消去</button>' : ''}</h1>` + rowsHTML(st.hist, 'hist');
    } else if (view === 'artists') renderArtists();
    else if (view === 'artist') renderArtist();
    else if (view === 'timer') renderTimer();
    UI.tray && UI.tray();
  }
  let libPls = null;
  async function renderTimer() {
    const m = $('main'); const t = st.tm;
    const seg = (id, vals, cur) => `<div class="seg big" data-tset="${id}">${vals.map(v => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${v}分</button>`).join('')}</div>`;
    m.innerHTML = `<h1>勉強タイマー</h1>
      <div class="tmcard"><div class="tmph" id="shk-tph"></div><div class="tmclk" id="shk-tclk"></div>
      <div class="tmbtns">${t.phase ? '<button class="pill" id="shk-tskip">次へ進む</button><button class="pill ghost" id="shk-tstop">やめる</button>' : `<button class="pill" id="shk-tgo">${ICON.play}勉強スタート</button>`}</div></div>
      <div class="exam">共通テストまで あと <b>${examDays()}</b> 日</div>
      <h2>勉強する時間</h2>${seg('study', [15, 25, 50], t.study)}
      <h2>休憩する時間</h2>${seg('brk', [5, 10], t.brk)}
      <h2>勉強中に流す曲</h2><select id="shk-tpl" class="tsel"><option value="">何も流さない</option></select>
      <p class="hint" style="font-size:13px">休憩中は「見つける」で選んだジャンルをサビシャッフルで流す（何も選んでなければ完全ランダム）</p><p class="hint ver">シャッフル試聴機 v${VER}</p>`;
    UI.timerTick();
    if (!libPls) { const j = await getJ('/v1/me/library/playlists?limit=100'); libPls = (j.data || []).map(p => ({ id: p.id, n: p.attributes?.name || '' })).filter(p => p.n); }
    const sel = root.querySelector('#shk-tpl'); if (!sel) return;
    sel.innerHTML = '<option value="">何も流さない</option>' + libPls.map(p => `<option value="${esc(p.id)}" ${p.id === t.pl ? 'selected' : ''}>${esc(p.n)}</option>`).join('');
    sel.onchange = () => { st.tm.pl = sel.value || null; saveTm(); };
  }
  UI.timerTick = () => {
    const t = st.tm, chip = $('tm');
    const left = Math.max(0, t.end - Date.now()), mm = String(Math.floor(left / 60000)).padStart(2, '0'), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
    if (t.phase) { chip.hidden = false; chip.innerHTML = `${ICON.timer}${t.phase === 'study' ? '勉強' : '休憩'} ${mm}:${ss}`; chip.classList.toggle('brk', t.phase === 'break'); }
    else chip.hidden = true;
    const ph = root.querySelector('#shk-tph'), clk = root.querySelector('#shk-tclk');
    const card = root.querySelector('.tmcard'); if (card) card.classList.toggle('brk', t.phase === 'break');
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
    const head = (info) => `<div class="ahead"><div class="aimg big" style="background-image:url('${esc(art(info || a, 400))}')"></div><div><div class="lv">${aLiked.length ? esc(level(aLiked.length)) + ' ・ ♥' + aLiked.length : 'まだ ♥ なし'}</div><h1 style="margin:4px 0 12px">${esc(a.n)}</h1><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="pill" id="shk-adig">${ICON.shuffle}サビで聴く</button><button class="pill ghost" id="shk-asim">似たアーティストを聴く</button><button class="pill ghost" id="shk-ast">ステーション</button></div></div></div>`;
    m.innerHTML = head(null) + '<div class="empty">読み込み中…</div>';
    const [info, sims] = await Promise.all([artistInfo(a.id), similarArtists(a.id)]);
    if (tok !== artTok || view !== 'artist') return;
    m.innerHTML = head(info) + (aLiked.length ? `<h2>♥ した曲</h2>${rowsHTML(aLiked, 'aliked')}` : '') + (sims.length ? `<h2>似たアーティスト</h2><div class="agrid">${sims.map(acard).join('')}</div>` : '');
  }
  // ---- シャッフルの好み（1画面に収まる設定シート） ----
  const CFG_ROWS = [
    ['mode', '長さ', [[10, '10秒'], [15, '15秒'], [30, '30秒'], ['chorus', 'サビ'], ['full', 'フル']]],
    ['fade', 'フェード', [['off', 'なし'], ['s', '短め'], ['l', '長め'], ['tape', 'テープ']]],
    ['year', '年代', [['all', '全部'], ['old', '〜99'], ['y00', '00年代'], ['y10', '10年代'], ['y20', '20年代'], ['new', '最新']]],
    ['top', 'ランキング', [[0, '全部'], [50, '上位50'], [20, '上位20']]],
    ['taste', '好みの反映', [[0, 'オフ'], [1, 'ふつう'], [2, '強め']]],
  ];
  const CFG_TG = [['phrase', '言葉の途中で切らない'], ['fresh', '初めての曲だけ'], ['noRep', '同じ人を続けない'], ['lyrOnly', '歌詞がある曲だけ'], ['noEx', 'Explicitを除く']];
  const cfgVal = k => k === 'mode' ? st.mode : k === 'fresh' ? st.fresh : st.cfg[k];
  const lab = (k, v) => (CFG_ROWS.find(r => r[0] === k)[2].find(o => String(o[0]) === String(v)) || [])[1] || '';
  function cfgSummary() {
    const c = st.cfg;
    return [lab('mode', st.mode), c.fade === 'off' ? '' : tapeMode() ? 'テープ減速' : 'フェード' + lab('fade', c.fade), st.fresh ? '初めてだけ' : '', c.year !== 'all' ? lab('year', c.year) : '', c.top ? lab('top', c.top) : '',
      c.taste === 0 ? '好みオフ' : c.taste === 2 ? '好み強め' : '', c.lyrOnly ? '歌詞あり' : '', c.noEx ? 'Explicitなし' : ''].filter(Boolean).join(' ・ ');
  }
  function drawCfg() {
    $('cfg').innerHTML = `<div class="cfgh"><b>シャッフルの好み</b><button class="cfgx" id="shk-cfgx">完了</button></div>` +
      CFG_ROWS.map(([k, l, opts]) => `<div class="cr"><span>${l}</span><div class="cs" data-ck="${k}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(cfgVal(k)) ? 'on' : ''}">${t}</button>`).join('')}</div></div>`).join('') +
      `<div class="ctg">${CFG_TG.map(([k, l]) => `<button data-tg="${k}" class="${cfgVal(k) ? 'on' : ''}">${ICON.check}${l}</button>`).join('')}</div>` +
      `<div class="cnote">変えた設定は次の曲からすぐ効く。${isIOS ? 'iPhone は Safari の決まりで音量を動かせないので、フェードを選ぶと「テープが止まるみたいに減速して終わる」になる。' : 'テープ = 音量じゃなくて、テープが止まるみたいに減速して終わる。'}</div>`;
  }
  UI.cfgOpen = () => { drawCfg(); $('cfgw').hidden = false; };
  UI.cfgClose = () => { $('cfgw').hidden = true; if (view === 'find') { const y = $('main').scrollTop; render(); $('main').scrollTop = y; } };
  UI.cfgIsOpen = () => !$('cfgw').hidden;
  function cfgSet(k, v) {
    if (k === 'mode') { setMode(v); drawCfg(); return; }
    if (k === 'fresh') { st.fresh = !st.fresh; LS.set('fresh', st.fresh); UI.tray(); }
    else if (CFG_TG.some(t => t[0] === k)) st.cfg[k] = !st.cfg[k];
    else st.cfg[k] = isNaN(+v) ? v : +v;
    saveCfg(); drawCfg();
    if (k === 'fade') return;
    const before = P.pool.length + P.upcoming.length;
    rebuildPool();
    if (P.src.length && !P.station && !P.full) { const n = P.pool.length + P.upcoming.length; UI.toast(n ? `この条件で残り ${n} 曲` : '条件に合う曲がない。ゆるめてみて'); }
    else if (before === 0) UI.toast('次のシャッフルから効く');
  }
  $('cfgw').addEventListener('click', e => {
    if (e.target === e.currentTarget || e.target.closest('#shk-cfgx')) { UI.cfgClose(); return; }
    const sb = e.target.closest('[data-ck] button'); if (sb) { cfgSet(sb.closest('[data-ck]').dataset.ck, sb.dataset.v); return; }
    const tg = e.target.closest('[data-tg]'); if (tg) cfgSet(tg.dataset.tg);
  });
  UI.refreshList = only => { if (!only || only === view) { const y = $('main').scrollTop; render(); $('main').scrollTop = y; } else UI.counts(); };
  // 選んだ棚を全部待たずに、最初に届いた棚から流し始めて、残りは届いた順に混ぜる
  let srcRun = 0;
  async function playSources(keys, label) {
    if (!keys.length) return;
    const run = ++srcRun, inf = keys.includes('rnd|x');
    UI.toast('曲を集めてる…'); root.classList.add('busy');
    let started = false, sess = 0, all = [];
    const done = () => { if (run === srcRun) root.classList.remove('busy'); };
    await Promise.all(keys.map(async k => {
      const [t, id] = k.split('|'); let l = [];
      try { l = trimSource(t, id, await T(load(t, id), 15000, 'load')); } catch (e) {}
      if (run !== srcRun || !l.length) return;
      all = all.concat(l);
      if (started) { addToPool(l, sess); return; }
      if (!l.some(x => passes(x))) return;               // この棚が全部「知ってる曲」なら、次の棚を待つ
      started = true; done(); start(l, inf, label || ''); sess = P.sess;
    }));
    done();
    if (run === srcRun && !started) { if (all.length) start(all, inf, label || ''); else UI.toast('曲を集められなかった。通信を確認して'); }
  }
  UI.shuffleSelected = () => playSources([...st.sel]);
  const labelOf = k => { const tl = [...root.querySelectorAll('.tile[data-k]')].find(t => t.dataset.k === k); return (tl?.querySelector('.nm')?.textContent || '').trim(); };
  UI.tray = () => {
    const t = $('tray'), n = st.sel.size;
    const g = $('go'); if (g) { g.disabled = !n; g.innerHTML = `${ICON.shuffle}シャッフル${n ? `（${n}）` : ''}`; }
    if (!n || view !== 'find') { t.hidden = true; return; }
    t.hidden = false;
    const f = $('fresh'); f.innerHTML = `${ICON.sparkle}<span>初めて${st.fresh ? 'だけ' : 'も既知も'}</span>`; f.classList.toggle('on', st.fresh);
    $('trayn').innerHTML = `<b>${n}</b><span>${[...st.sel].map(labelOf).filter(Boolean).map(esc).join('・')}</span>`;
  };
  async function doSearch(more, term) {
    const t = more ? lastQ : (term ?? $('q').value).trim(); if (!t) return;
    if (!more) { lastQ = t; searchOff = 0; searchRes = []; }
    view = 'search'; render();
    searchRes = searchRes.concat(await search(t, 25, searchOff).catch(() => [])); searchOff += 25; render();
  }
  $('q').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { doSearch(false); e.target.blur(); } if (e.key === 'Escape') e.target.blur(); });
  root.addEventListener('click', async e => {
    if (isMobile() && e.target.closest('.now') && !e.target.closest('button')) { if (P.cur) { root.classList.add('sheet'); root.dataset.sm = ''; root.querySelectorAll('button[data-sm]').forEach(x => x.classList.remove('on')); } else UI.toast('まだ何も流れてない'); return; }
    const nav = e.target.closest('.nav'); if (nav) { root.classList.remove('sheet'); view = nav.dataset.view; render(); $('main').scrollTop = 0; return; }
    const stn = e.target.closest('.tile.stn'); if (stn) { startStation(stn.dataset.stn, stn.dataset.n); return; }
    if (e.target.closest('[data-like]')) { like(); return; }
    const smb = e.target.closest('button[data-sm]'); if (smb) { const m = smb.dataset.sm; const cur = root.dataset.sm || ''; root.dataset.sm = cur === m ? '' : m; root.querySelectorAll('button[data-sm]').forEach(x => x.classList.toggle('on', x.dataset.sm === root.dataset.sm)); $('np').scrollTop = 0; lyrIdx = -2; UI.lyrics(); return; }
    const qp = e.target.closest('.qp'); if (qp) { const k = qp.closest('.tile').dataset.k; playSources([k], qp.closest('.tile').querySelector('.nm')?.textContent || ''); return; }
    const tile = e.target.closest('.tile');
    if (tile && tile.dataset.k) { const k = tile.dataset.k; st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); LS.set('sel', [...st.sel]); tile.classList.toggle('on', st.sel.has(k)); UI.tray(); return; }
    const b = e.target.closest('button');
    const tsb = e.target.closest('[data-tset] button'); if (tsb) { const k = tsb.closest('[data-tset]').dataset.tset; st.tm[k] = +tsb.dataset.v; saveTm(); render(); return; }
    const ac = e.target.closest('.acard'); if (ac) { UI.openArtist({ id: ac.dataset.aid, n: ac.dataset.an }); return; }
    const tr = e.target.closest('tr.r');
    if (tr) {
      const s = listOf(tr.dataset.k)[+tr.dataset.i]; if (!s) return;
      if (b?.dataset.act === 'add') { const r = await addSongs([s]); if (r === 'ok') UI.toast('プレイリストに追加'); UI.refreshList(); UI.likeState(); return; }
      playOne({ ...s }); return;
    }
    const q = e.target.closest('.q'); if (q) { const i = +q.dataset.i; const s = P.upcoming.splice(i, 1)[0]; if (s) { if (P.backCur) P.back.push(P.backCur); P.backCur = s; playSong(s); } return; }
    if (!b) return;
    switch (b.id) {
      case 'shk-go': UI.shuffleSelected(); break;
      case 'shk-clr': case 'shk-clr2': st.sel.clear(); LS.set('sel', []); root.querySelectorAll('.tile.on').forEach(t => t.classList.remove('on')); UI.tray(); break;
      case 'shk-go2': UI.shuffleSelected(); break;
      case 'shk-ss': start(searchRes.slice(), false, `「${lastQ}」`, true); break;
      case 'shk-more': doSearch(true); break;
      case 'shk-as': { const ids = Object.keys(st.added); const out = []; for (let i = 0; i < ids.length; i += 250) { const j = await api(`/v1/catalog/${SF}/songs?ids=${ids.slice(i, i + 250).join(',')}`).then(r => r.json()).catch(() => ({})); (j.data || []).forEach(x => out.push(conv(x))); } start(out, false, '追加した曲', true); break; }
      case 'shk-cfgb': case 'shk-cfgs': UI.cfgOpen(); break;
      case 'shk-hc': st.hist = []; LS.set('hist', []); render(); break;
      case 'shk-fresh': st.fresh = !st.fresh; LS.set('fresh', st.fresh); UI.tray(); rebuildPool(); UI.toast(st.fresh ? '初めての曲だけ流す' : '知ってる曲も流す'); break;
      case 'shk-adig': if (curA) digArtist(curA.id, curA.n); break;
      case 'shk-asim': if (curA) digSimilar(curA.id, curA.n); break;
      case 'shk-ast': if (curA) startStation('ra.' + curA.id, `${curA.n} のステーション`); break;
      case 'shk-dig': { const a = await curArtist(); if (a) digArtist(a.id, a.n); break; }
      case 'shk-sim': { const a = await curArtist(); if (a) digSimilar(a.id, a.n); break; }
      case 'shk-npa': { const a = await curArtist(); if (a) UI.openArtist(a); break; }
      case 'shk-sst': if (P.cur) startStation('ra.' + P.cur.id, `「${P.cur.n}」のステーション`); break;
      case 'shk-sheetx': UI.closeSheet(); break;
      case 'shk-totimer': case 'shk-tm': root.classList.remove('sheet'); view = 'timer'; render(); $('main').scrollTop = 0; break;
      case 'shk-tgo': tmSet('study'); render(); break;
      case 'shk-tskip': tmSet(st.tm.phase === 'study' ? 'break' : 'study'); render(); break;
      case 'shk-tstop': tmSet(null); render(); break;
      case 'shk-pp': toggle(); break;
      case 'shk-next': next('user'); break;
      case 'shk-prev': prev(); break;
      case 'shk-lk': like(); break;
      case 'shk-close': hide(); break;
    }
  });
  $('track').addEventListener('click', e => {
    if (!P.cur) return; const r = e.currentTarget.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
    if (P.full) { T(mk.seekToTime(f * (mk.currentPlaybackDuration || 0)), 3000).catch(() => {}); return; }
    const sg = P.cur.seg; if (!sg) return; const t = sg.start + f * segLen(P.cur);
    seekTo(t);
  });

  // ---- 右パネル ----
  UI.nowPlaying = (s, seg) => {
    if (s.art !== UI.lastArt) { UI.lastArt = s.art; root.style.setProperty('--art', s.art ? `url("${art(s, 100).replace(/"/g, '')}")` : 'none'); }   // ぼかす背景は小さい画像で十分（軽い）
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
    np.innerHTML = `<button class="sheetx" id="shk-sheetx" aria-label="閉じる">${ICON.down}</button><div class="hdr"><img src="${esc(art(s, 120))}" alt=""><div class="m"><div>${esc(s.n)}</div><div>${esc(s.a)}</div></div><button class="lk2 ${st.added[s.id] ? 'on' : ''}" data-like="1">${st.added[s.id] ? ICON.heartF : ICON.heart}</button></div><div class="big" style="background-image:url('${esc(art(s, 600))}')"></div><div class="tl"><div class="tt"><div class="t">${esc(s.n)}</div><button class="a alink" id="shk-npa" title="アーティストのページ">${esc(s.a)}</button></div><button class="lk2 ${st.added[s.id] ? 'on' : ''}" data-like="1" title="プレイリストに追加">${st.added[s.id] ? ICON.heartF : ICON.heart}</button></div>${tag}${map}<div class="dig"><button class="pill" id="shk-dig" title="D">この人をもっと</button><button class="pill ghost" id="shk-sim">似たアーティスト</button><button class="pill ghost" id="shk-sst">似た曲へ</button></div><div class="lyr" id="shk-lyr"></div><h3>次に再生</h3><div id="shk-qu"></div>`;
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
    el.innerHTML = `<div class="la">${line(i - 2)}</div><div class="l0">${line(i - 1)}</div><div class="l1">${i >= 0 ? line(i) : '♪'}</div><div class="l2">${line(i + 1)}</div><div class="lb">${line(i + 2)}</div>`;
  };
  UI.progress = p => {
    UI.lyrics(p.abs);
    $('pg').style.transform = `scaleX(${Math.min(1, Math.max(0, p.c / (p.d || 1)))})`;
    $('c').textContent = fmt(p.c); $('d').textContent = fmt(p.d);
    const ph = root.querySelector('#shk-ph'), dur = P.cur?.dur || mk.currentPlaybackDuration;
    if (ph && dur && p.abs != null) ph.style.left = Math.min(100, p.abs / dur * 100) + '%';
  };

  // ---- 開閉・キー ----
  // 試聴機を開いている間は、裏のApple Musicのページがスクロールしないように固定する
  const lockBg = on => { for (const el of [document.documentElement, document.body]) { el.style.overflow = on ? 'hidden' : ''; el.style.overscrollBehavior = on ? 'none' : ''; } };
  function show() { root.hidden = false; open.hidden = true; lockBg(true); render(); }
  function hide() { root.hidden = true; open.hidden = false; lockBg(false); }
  open.onclick = show;
  document.addEventListener('keydown', e => {
    if (root.hidden) return;
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable) && tg.type !== 'range') return;
    let h = true;
    switch (e.key) {
      case ' ': toggle(); break;
      case 'ArrowRight': case 'n': case 'N': next('user'); break;
      case 'ArrowLeft': case 'p': case 'P': prev(); break;
      case 'l': case 'L': like(); break;
      case 'r': case 'R': replay(); break;
      case 'd': case 'D': curArtist().then(a => a && digArtist(a.id, a.n)); break;
      case 'f': case 'F': st.fresh = !st.fresh; LS.set('fresh', st.fresh); UI.toast(st.fresh ? '初めての曲だけ流す' : '知ってる曲も流す'); UI.tray(); rebuildPool(); break;
      case 's': case 'S': UI.cfgIsOpen() ? UI.cfgClose() : UI.cfgOpen(); break;
      case 'ArrowUp': st.vol = Math.min(1, st.vol + .05); $('vol').value = st.vol; setVol(st.vol); LS.set('vol', st.vol); break;
      case 'ArrowDown': st.vol = Math.max(0, st.vol - .05); $('vol').value = st.vol; setVol(st.vol); LS.set('vol', st.vol); break;
      case '/': $('q').focus(); break;
      case 'Escape': if (UI.cfgIsOpen()) UI.cfgClose(); else hide(); break;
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
    const s = { id: String(it.attributes?.playParams?.catalogId || it.id), n: it.title, a: it.artistName, art: it.attributes?.artwork?.url || it.artworkURL || '', dur: (it.playbackDuration || 0) / 1000, gn: (it.attributes?.genreNames || []).find(g => g !== 'ミュージック') || '' };
    P.cur = s; UI.nowPlaying(s, null); pushHist(s);
  });
  // 曲が最後まで行ってしまったとき（画面ロック中など）も次へ進める
  mk.addEventListener('playbackStateDidChange', () => {
    const S = window.MusicKit?.PlaybackStates || {};
    if ((mk.playbackState === S.ended || mk.playbackState === S.completed) && P.cur && !P.full && !P.station && P.engine === 'mk' && Date.now() - (P.startedAt || 0) > 4000) autoNext();
  });
  // ロック画面・イヤホンの「次へ/前へ」を試聴機の曲送りにする
  const hookMedia = () => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('nexttrack', () => next('user'));
      navigator.mediaSession.setActionHandler('play', () => { if (!mk.isPlaying && audio.paused) toggle(); });
      navigator.mediaSession.setActionHandler('pause', () => { if (mk.isPlaying || !audio.paused) toggle(); });
      navigator.mediaSession.setActionHandler('previoustrack', () => prev());
    } catch (e) {}
  };
  hookMedia(); mk.addEventListener('nowPlayingItemDidChange', () => setTimeout(hookMedia, 300));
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
