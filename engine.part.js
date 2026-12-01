/* ---------------- シャッフルの好み設定 ---------------- */
const CFG_DEF = { fade: 's', year: 'all', taste: 1, noRep: true, lyrOnly: false, noEx: false, top: 0 };
st.cfg = Object.assign({}, CFG_DEF, LS.get('cfg', {}));
const saveCfg = () => LS.set('cfg', st.cfg);
const FADE = { off: [0, 0], s: [0.9, 0.6], l: [2.2, 1.4] };          // [フェードアウト秒, フェードイン秒]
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
const claim = () => { const g = ++gen; P.busy = true; P.busySince = Date.now(); return g; };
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
  return st.mode;
};
const fadeIn = () => ((FADE[st.cfg.fade] || FADE.off)[1] * 1000) || 200;

async function playSong(s) {
  const g = claim();
  audio.pause(); P.cur = s; P.played.add(s.id); P.startedAt = Date.now(); P.needTap = null;
  UI.nowPlaying(s, null);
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
      setVol(0);
      await T(mk.setQueue({ song: s.id, startTime: c.start, startPlaying: true }), 7000, 'setQueue');
      if (!alive(g)) return;
      if (!mk.isPlaying) await T(mk.play(), 4000, 'play');
      if (!alive(g)) return;
      if (Math.abs((mk.currentPlaybackTime || 0) - c.start) > 3) await T(seekSure(c.start, g), 5000, 'seek').catch(() => {});
    } else if (s.p) {
      P.engine = 'pv'; s.seg = { start: 0, len: 30, how: 'preview' };
      try { mk.pause(); } catch (e) {}
      setVol(0); audio.src = s.p;
      await T(audio.play(), 6000, 'audio');
    } else throw Object.assign(new Error('nosrc'), { name: 'NoSource' });
    if (!alive(g)) return;
    setVol(st.vol, fadeIn());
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
  if (P.infinite && P.pool.length < 30) refill();
  UI.queue();
}
let refilling = false;
async function refill() {
  if (!P.infinite || refilling) return; refilling = true; const sess = P.sess;
  try {
    const b = await T(randomBatch(), 12000, 'refill');
    if (sess !== P.sess) return;
    const have = new Set([...P.pool, ...P.upcoming].map(s => s.id));
    b.forEach(s => { if (!P.played.has(s.id) && !have.has(s.id) && passes(s, { keepKnown: P.keepKnown })) { P.pool.push(s); have.add(s.id); } });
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
  if (reason === 'user') setVol(0, 120);                  // 飛ばすときもブツッと切らない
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
function rearm() { P.endGen = -1; P.fadeGen = -1; setVol(st.vol, 200); }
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
  if (P.engine === 'pv') { if (audio.paused) { setVol(st.vol); audio.play().catch(() => {}); UI.setPlaying(true); } else { audio.pause(); UI.setPlaying(false); } return; }
  if (mk.isPlaying) { mk.pause(); UI.setPlaying(false); }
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
  if (fo && P.fadeGen !== gen && p.c >= p.d - fo && p.c > 1) { P.fadeGen = gen; setVol(0, fo * 1000); }
  if (p.c >= p.d - (fo ? 0.1 : 0.4)) autoNext();
}, 200);
audio.onended = () => { if (!P.full && P.engine === 'pv') autoNext(); };
