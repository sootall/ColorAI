export const KEY='colorverse-v1';
const clone=x=>JSON.parse(JSON.stringify(x));
export const fresh=()=>({version:2,nickname:'色彩探索者',xp:0,coins:0,unlocked:[1,2,3],favorites:[],characterFavorites:[],lessons:[],scores:{},claims:[],works:[],settings:{motion:true,sound:false},furniture:[],onboard:false,editor:null,commissionDraft:null,gameSession:null,room:{wall:'#FCE8EF',floor:'#D8C7B1',positions:{}},gameHistory:[],achievements:[],unlockHistory:{}});
export const validColors=c=>Array.isArray(c)&&c.length>=2&&c.length<=5&&c.every(v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v));
export function defaultRatios(n){return n===2?[70,30]:n===3?[60,30,10]:n===4?[60,25,10,5]:[60,20,10,5,5];}
const text=(v,max=200)=>typeof v==='string'&&v.length<=max;
const id=v=>Number.isInteger(v)&&v>=1&&v<=1500;
const ratios=(r,n)=>Array.isArray(r)&&r.length===n&&r.every(v=>Number.isFinite(v)&&v>0&&v<=100);
export function normalizePalette(p){if(!p||!validColors(p.colors))throw Error('配色格式錯誤。');return {colors:p.colors.map(c=>c.toUpperCase()),ratios:ratios(p.ratios,p.colors.length)?p.ratios:defaultRatios(p.colors.length),locks:p.colors.map((_,i)=>p.locks?.[i]===true)};}
export function completeGenesis(s){const ids=new Set(s.unlocked);if(Array.from({length:1499},(_,i)=>i+1).every(i=>ids.has(i)))ids.add(1500);else ids.delete(1500);s.unlocked=[...ids].sort((a,b)=>a-b);return s;}
export function validateState(x){
 if(!x||![1,2].includes(x.version)||!text(x.nickname,40))throw Error('不是有效的 COLORVERSE 備份。');
 for(const k of ['xp','coins'])if(!Number.isSafeInteger(x[k])||x[k]<0||x[k]>1e9)throw Error('進度數值無效。');
 for(const k of ['unlocked','favorites','characterFavorites','lessons','claims','works','furniture'])if(!Array.isArray(x[k])||x[k].length>100000)throw Error('進度資料格式錯誤。');
 if(x.unlocked.some(i=>!id(i))||x.characterFavorites.some(i=>!id(i)))throw Error('圖鑑編號無效。');
 if(x.lessons.some(i=>!/^lesson-(?:[0-9]|1[0-3])$/.test(i))||x.claims.some(i=>!text(i,200))||x.furniture.some(i=>!['plant','lamp','poster','shelf','rug','clock'].includes(i)))throw Error('任務紀錄格式錯誤。');
 const favorites=x.favorites.map(p=>{if(!p||!text(p.id,180)||!text(p.name,180)||!validColors(p.colors))throw Error('收藏色票格式錯誤。');return {id:p.id,name:p.name,en:text(p.en)?p.en:'',relation:text(p.relation)?p.relation:'自由創作',...normalizePalette(p)};});
 if(!x.scores||Array.isArray(x.scores)||typeof x.scores!=='object'||Object.entries(x.scores).some(([k,v])=>!/^\d$/.test(k)||Number(k)>7||!Number.isFinite(v)||v<0||v>100))throw Error('遊戲紀錄格式錯誤。');
 const works=x.works.map(w=>{if(!w||!text(w.name,180)||!/^brief-(?:[0-9]|1[0-5])$/.test(w.id)||!validColors(w.colors)||!['poster','pack','web','card','cup','social','room','logo'].includes(w.template)||!Number.isFinite(w.score)||w.score<0||w.score>100||!Number.isFinite(Date.parse(w.date)))throw Error('作品格式錯誤。');return {id:w.id,name:w.name,...normalizePalette(w),template:w.template,score:w.score,date:w.date,revised:w.revised===true};});
 const s={...fresh(),nickname:x.nickname,xp:x.xp,coins:x.coins,unlocked:[...new Set(x.unlocked)],favorites:[...new Map(favorites.map(p=>[p.id,p])).values()],characterFavorites:[...new Set(x.characterFavorites)].filter(i=>x.unlocked.includes(i)),lessons:[...new Set(x.lessons)],scores:{...x.scores},claims:[...new Set(x.claims)],works:[...new Map(works.map(w=>[w.id,w])).values()],furniture:[...new Set(x.furniture)],onboard:x.onboard===true,settings:{motion:x.settings?.motion!==false,sound:x.settings?.sound===true}};
 if(x.editor)s.editor=normalizePalette(x.editor);
 if(x.commissionDraft){const d=x.commissionDraft;if(!/^brief-(?:[0-9]|1[0-5])$/.test(d.id)||!Number.isFinite(d.started)||d.started<0)throw Error('委託草稿無效。');s.commissionDraft={id:d.id,started:d.started,revised:d.revised===true,...normalizePalette(d)};}
 if(x.gameSession){const g=x.gameSession;if(!Number.isInteger(g.game)||g.game<0||g.game>7||![1,2,3].includes(g.difficulty)||!Number.isInteger(g.round)||g.round<0||g.round>4||!Number.isFinite(g.points)||g.points<0||g.points>100||!Number.isInteger(g.correct)||g.correct<0||g.correct>5||!text(g.run,100)||!Array.isArray(g.explanations)||g.explanations.some(v=>!text(v,1500))||![3,5,8].includes(g.memoryTime))throw Error('遊戲續玩資料無效。');s.gameSession={game:g.game,difficulty:g.difficulty,round:g.round,points:g.points,correct:g.correct,run:g.run,explanations:[...g.explanations],memoryTime:g.memoryTime};}
 if(x.room){if(!/^#[\da-f]{6}$/i.test(x.room.wall)||!/^#[\da-f]{6}$/i.test(x.room.floor))throw Error('工作室配色無效。');s.room.wall=x.room.wall;s.room.floor=x.room.floor;for(const k of s.furniture){const p=x.room.positions?.[k];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))s.room.positions[k]={x:Math.max(0,Math.min(85,p.x)),y:Math.max(0,Math.min(75,p.y))};}}
 s.gameHistory=(Array.isArray(x.gameHistory)?x.gameHistory:[]).filter(g=>g&&Number.isInteger(g.game)&&g.game>=0&&g.game<=7&&Number.isFinite(g.score)&&g.score>=0&&g.score<=100&&text(g.date,50)).slice(-100);
 s.achievements=['first-lesson','academy','first-work','collector','all-games'].filter(k=>Array.isArray(x.achievements)&&x.achievements.includes(k));
 s.unlockHistory=Object.fromEntries(s.unlocked.map(id=>[id,typeof x.unlockHistory?.[id]==='string'&&Number.isFinite(Date.parse(x.unlockHistory[id]))?x.unlockHistory[id]:null]));return completeGenesis(s);
}
export function createProgressStore(storage){
 let error='',raw=null,s=fresh(),committed=clone(s);
 function load(){try{raw=storage.getItem(KEY);s=raw?validateState(JSON.parse(raw)):fresh();committed=clone(s);error='';}catch{error='儲存資料無法讀取；原資料已保留，請下載原始備份後再匯入修復檔。';s=fresh();}return s;}
 load();
 function save({replace=false}={}){try{if(error.startsWith('儲存資料無法讀取')&&!replace)return false;const latest=storage.getItem(KEY);if(!replace&&latest!==raw){load();error='另一個分頁已更新進度，已載入最新資料；本次操作未儲存，請重試。';return false;}const clean=validateState(s);for(const id of clean.unlocked)if(!committed.unlocked.includes(id))clean.unlockHistory[id]=new Date().toISOString();const next=JSON.stringify(clean);if(replace&&latest)storage.setItem(KEY+'-recovery',latest);storage.setItem(KEY,next);raw=next;s=clean;committed=clone(s);error='';return true;}catch(e){s=clone(committed);error='無法儲存：'+e.message+'。本次變更未套用，請匯出備份或釋放瀏覽器空間。';return false;}}
 return {get state(){return s;},get error(){return error;},load,save,replace(v){const previous=s;try{s=validateState(v);}catch(e){s=previous;throw e;}return save({replace:true});},mutate(fn){fn(s);return save();},rawBackup(){try{return storage.getItem(KEY)||JSON.stringify(s);}catch{return JSON.stringify(s);}}};
}
const unavailable={getItem(){throw Error('瀏覽器未提供本機儲存');},setItem(){throw Error('瀏覽器未提供本機儲存');}};
let storage;try{storage=globalThis.localStorage||unavailable;}catch{storage=unavailable;}
const store=createProgressStore(storage);
export let state=store.state;
function sync(ok){state=store.state;if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('colorverse-storage',{detail:{ok,error:store.error}}));return ok;}
export const getStorageError=()=>store.error;
export const rawBackup=()=>store.rawBackup();
export function load(){state=store.load();return state;}
export function save(){return sync(store.save());}
export function replaceState(value){return sync(store.replace(value));}
export function reward(key,xp=30,coins=15){if(state.claims.includes(key))return false;return sync(store.mutate(s=>{s.claims.push(key);s.xp+=xp;s.coins+=coins;const next=Array.from({length:1490},(_,i)=>i+1).find(id=>!s.unlocked.includes(id));if(next)s.unlocked.push(next);}));}
export function unlock(id){if(!Number.isInteger(id)||id<1||id>1499||state.unlocked.includes(id))return false;return sync(store.mutate(s=>s.unlocked.push(id)));}
export function purchaseCharacter(id,cost){if(!Number.isInteger(id)||id<1||id>1490||state.unlocked.includes(id)||!Number.isInteger(cost)||cost<0||state.coins<cost)return false;return sync(store.mutate(s=>{s.coins-=cost;s.unlocked.push(id);}));}
export function level(){return Math.min(6,1+Math.floor(state.xp/250));}
