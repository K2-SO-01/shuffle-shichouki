(async()=>{
document.body.innerHTML=''; 
window.LOG=[]; window.CTL={qDelay:300, hangIds:new Set(), failIds:new Set(), lyrDelay:100, lyrHang:false, plDelay:1500};
const ttml=(n)=>`<tt><body><div begin="0:10" end="0:20" itunes:songPart="Verse"><p begin="0:10" end="0:15">verse line ${n}</p></div><div begin="0:30" end="0:45" itunes:songPart="Chorus"><p begin="0:30" end="0:35">chorus hook la la</p><p begin="0:35" end="0:40">sing again yeah</p></div><div begin="1:30" end="1:45" itunes:songPart="Chorus"><p begin="1:30" end="1:35">chorus hook la la</p><p begin="1:35" end="1:40">sing again yeah</p></div></body></tt>`;
const song=(id,g)=>({id:String(id),type:'songs',attributes:{name:'曲'+id,artistName:'歌手'+(id%13),albumName:'A',genreNames:g,durationInMillis:200000,hasTimeSyncedLyrics:true,artwork:{url:''},releaseDate:(2000+id%25)+'-01-01',previews:[{url:''}]}});
const ofetch=window.fetch;
window.fetch=async(u,o)=>{u=String(u); if(!u.includes('amp-api')) return ofetch(u,o);
  LOG.push('fetch '+u.replace(/^.*?\/v1/,''));
  const J=(x,d=60)=>new Promise((res,rej)=>{const t=setTimeout(()=>res(new Response(JSON.stringify(x),{status:200})),d); o?.signal?.addEventListener('abort',()=>{clearTimeout(t);rej(new DOMException('abort','AbortError'))});});
  if(u.includes('/lyrics')){ const id=+u.match(/songs\/(\d+)/)[1]; if(CTL.lyrHang) return new Promise((res,rej)=>o?.signal?.addEventListener('abort',()=>rej(new DOMException('abort','AbortError')))); return J({data:[{attributes:{ttml:ttml(id)}}]},CTL.lyrDelay);}
  if(u.includes('charts')){ const g=+u.match(/genre=(\d+)/)[1]; const data=[...Array(60)].map((_,i)=>song(g*1000+i, i%5===0?['K-Pop','ミュージック']:i%7===0?['J-Pop','K-Pop']:['J-Pop','ミュージック'])); return J({results:{songs:[{data}]}},400);}
  if(u.includes('/playlists/')&&u.includes('tracks')) { const data=[...Array(80)].map((_,i)=>song(500000+i,['ポップ'])); return J({data},CTL.plDelay);}
  if(u.includes('/search')){ const data=[...Array(25)].map((_,i)=>song(Math.floor(Math.random()*1e6)+900000,['ロック'])); return J({results:{songs:{data}}},200);}
  return J({data:[]});
};
let t=0,playing=false;
const fire=n=>(mk._ev[n]||[]).forEach(f=>f());
const mk=window.mkMock={isAuthorized:false,_v:1,get volume(){return this._v},set volume(v){this._v=v;LOG.push('vol '+v.toFixed(2))},get isPlaying(){return playing},get currentPlaybackTime(){return t},currentPlaybackDuration:200,playbackState:0,restrictedEnabled:false,nowPlayingItem:null,_ev:{},
 addEventListener(n,f){(this._ev[n]=this._ev[n]||[]).push(f)},
 setQueue(q){LOG.push('setQueue '+(q.song||q.station||'songs')); const id=q.song; if(CTL.hangIds.has(id)) return new Promise(()=>{});
  return new Promise((res,rej)=>setTimeout(()=>{ if(CTL.failIds.has(id)) return rej(new Error('drm')); t=q.startTime||0; playing=!!q.startPlaying || !!q.station;
   const cid=id||String(700000+Math.floor(Math.random()*1e5)); this.nowPlayingItem={id:cid,title:'S'+cid,artistName:'x',attributes:{playParams:{catalogId:cid}},playbackDuration:200000}; fire('nowPlayingItemDidChange'); res();},CTL.qDelay));},
 playLater(q){LOG.push('playLater '+q.song);return new Promise(r=>setTimeout(r,200))}, play(){playing=true;return Promise.resolve()}, pause(){playing=false}, seekToTime(x){t=x;return Promise.resolve()},
 skipToNextItem(){LOG.push('skip');return new Promise(r=>setTimeout(()=>{const cid=String(700000+Math.floor(Math.random()*1e5)); this.nowPlayingItem={id:cid,title:'ST'+cid,artistName:'y',attributes:{playParams:{catalogId:cid}},playbackDuration:200000}; t=0; fire('nowPlayingItemDidChange'); r();},CTL.qDelay))}, skipToPreviousItem(){return Promise.resolve()}};
setInterval(()=>{if(playing)t+=0.25*(window.SPEED||1)},250);
window.MusicKit={getInstance:()=>mk,PlaybackStates:{}};
window.ERR=[]; addEventListener('error',e=>ERR.push(e.message)); addEventListener('unhandledrejection',e=>ERR.push('UR '+(e.reason&&e.reason.message)));
localStorage.clear();
const code=await fetch('https://raw.githubusercontent.com/K2-SO-01/shuffle-shichouki/'+window.SHA+'/shichouki.user.js',{cache:'no-store'}).then(r=>r.text());
(0,eval)(code);
window.W=ms=>new Promise(r=>setTimeout(r,ms));
Object.defineProperty(window,"D",{get:()=>window.__shkDbg,configurable:true}); window.NT=()=>document.querySelector('#shk-nt')?.textContent;
window.STATE=()=>({nt:NT(),busy:D.P.busy,gen:D.gen,eng:D.P.engine,cur:D.P.cur?.id,pool:D.P.pool.length,up:D.P.upcoming.length,vol:+mk._v.toFixed(2),t:+t.toFixed(1),station:D.P.station,toast:document.querySelector('#shk-toast')?.textContent});
window.HARNESS_OK=true;
})();
