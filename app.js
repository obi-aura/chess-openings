import {Chess} from './chess.js';
const $=id=>document.getElementById(id), DAY=864e5;
const OPENINGS={
b:{'Sicilian':'e4 c5','French':'e4 e6','Caro-Kann':'e4 c6','Open Game (1…e5)':'e4 e5','Pirc':'e4 d6 d4 Nf6','Scandinavian':'e4 d5','Alekhine':'e4 Nf6','Queen’s Gambit Declined':'d4 d5 c4 e6','Slav':'d4 d5 c4 c6','King’s Indian':'d4 Nf6 c4 g6 Nc3 Bg7','Nimzo-Indian':'d4 Nf6 c4 e6 Nc3 Bb4','Grünfeld':'d4 Nf6 c4 g6 Nc3 d5','Dutch':'d4 f5'},
w:{'1.e4':'e4','1.d4':'d4','English':'c4','Réti':'Nf3','Ruy Lopez':'e4 e5 Nf3 Nc6 Bb5','Italian':'e4 e5 Nf3 Nc6 Bc4','Scotch':'e4 e5 Nf3 Nc6 d4','Queen’s Gambit':'d4 d5 c4','London':'d4 d5 Bf4','Catalan':'d4 Nf6 c4 e6 g3'}};
function fnv(s){let h=0xcbf29ce484222325n;for(const c of s)h=BigInt.asUintN(64,(h^BigInt(c.charCodeAt(0)))*0x100000001b3n);return h}
const square=i=>'abcdefgh'[i%8]+((i>>3)+1);
const shards=new Map();let store=null;
const shardName=i=>'db/'+i.toString(16).padStart(2,'0')+'.bin';
async function load(u){let r=await store?.match(u);if(r)return r;r=await fetch(u);if(!r.ok)throw 0;try{await store?.put(u,r.clone())}catch{store=null}return r}
// fetch the one piece of the database that holds this position
async function need(fen){const i=Number(fnv(key(fen))>>56n);if(!shards.has(i)){shards.set(i,new DataView(await(await load(shardName(i))).arrayBuffer()));if(shards.size>40)shards.delete(shards.keys().next().value)}}
function moves(fen){const h=fnv(key(fen)),out=[],book=shards.get(Number(h>>56n));let lo=0,hi=book.byteLength/14;
 while(lo<hi){const m=(lo+hi)>>1;if(book.getBigUint64(m*14)<h)lo=m+1;else hi=m}
 for(let o=lo*14;o<book.byteLength&&book.getBigUint64(o)==h;o+=14){const c=book.getUint16(o+8);
  const mv=new Chess(fen).move({from:square(c&63),to:square((c>>6)&63),promotion:' pnbrq'[c>>12].trim()||undefined});out.push([mv.san,book.getUint32(o+10)])}
 return out.sort((a,b)=>b[1]-a[1])}

// ---- board: tap or drag, 0.1 s glide ----
const GLYPH={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}, piece=p=>p?`<span class="${p.color}">${GLYPH[p.type]}\uFE0E</span>`:'';
function render(el,g,side,{sel,hint,anim}={}){el.innerHTML='';
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){const F=side=='w'?f:7-f,R=side=='w'?8-r:r+1,sq='abcdefgh'[F]+R,d=document.createElement('div');
  d.className='sq'+((F+R)%2?' d':'')+(sq==sel?' sel':'')+(hint?.includes(sq)?' hint':'');d.dataset.sq=sq;d.innerHTML=piece(g.get(sq));el.append(d)}
 if(anim){const pairs=[[anim.from,anim.to]],n=anim.to[1];if(anim.san.startsWith('O-O'))pairs.push(anim.san.startsWith('O-O-O')?['a'+n,'d'+n]:['h'+n,'f'+n]);
  for(const [from,to] of pairs){const a=el.querySelector(`[data-sq=${from}]`).getBoundingClientRect(),d=el.querySelector(`[data-sq=${to}]`),b=d.getBoundingClientRect();
   d.firstChild?.animate([{transform:`translate(${a.x-b.x}px,${a.y-b.y}px)`},{transform:'none'}],{duration:100,easing:'linear'})}}}
function control(el,getGame,enabled,onMove,redraw){let sel=null,start=null,ghost=null;
 el.onpointerdown=e=>{const sq=e.target.dataset.sq;if(!sq||!enabled())return;const p=getGame().get(sq);
  if(p&&p.color==getGame().turn()){start={sq,x:e.clientX,y:e.clientY,p};el.setPointerCapture(e.pointerId);sel=sq;redraw({sel})}
  else if(sel){const from=sel;sel=null;onMove(from,sq)}};
 el.onpointermove=e=>{if(!start)return;if(!ghost){if(Math.hypot(e.clientX-start.x,e.clientY-start.y)<8)return;ghost=document.createElement('div');ghost.className='ghost';ghost.innerHTML=piece(start.p);document.body.append(ghost)}
  ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px'};
 el.onpointerup=e=>{if(!start)return;const to=document.elementFromPoint(e.clientX,e.clientY)?.dataset.sq,from=start.sq,dragged=!!ghost;ghost?.remove();ghost=start=null;
  if(dragged&&to&&to!=from){sel=null;onMove(from,to)}};
 el.onpointercancel=()=>{ghost?.remove();ghost=start=null}}
const tryMove=(g,from,to)=>{try{return g.move({from,to,promotion:'q'})}catch{return null}};

const sf=new Worker('stockfish.js');let onLine=()=>{},chain=Promise.resolve();
sf.onmessage=e=>onLine(String(e.data));sf.postMessage('uci');
function search(fen,multi=1,only){const run=()=>new Promise(res=>{const out=[];onLine=l=>{const m=l.match(/ score (cp|mate) (-?\d+).* pv (.+)/);
 if(m&&!/bound/.test(l))out[+(l.match(/multipv (\d+)/)?.[1]||1)-1]={pv:m[3].split(' '),score:m[1]=='cp'?+m[2]:Math.sign(+m[2]||-1)*(10000-Math.abs(+m[2]))};
 if(l.startsWith('bestmove'))res(out.filter(Boolean))};
 sf.postMessage('setoption name MultiPV value '+multi);sf.postMessage('position fen '+fen);sf.postMessage('go depth 14'+(only?' searchmoves '+only.join(' '):''))});
 return chain=chain.then(run)}
function plan(c){const wrong=c.curve=='x',ratio=+S.set[wrong?'wf':'rf'];
 let days=wrong?(c.step?ratio**(c.step-1):1/144):3*ratio**c.step;
 const z=Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random());
 days=Math.min(50,days*Math.max(.6,Math.min(1.4,1+.15*z)));c.t=Date.now();c.due=c.t+days*DAY}
function grade(c,ok){ok?c.r++:c.x++;c.step=Math.max(0,c.step+(ok?1:-1));
 if(c.curve=='r'&&c.x>c.r)c.curve='x';else if(c.curve=='x'&&c.r>c.x)c.curve='r';plan(c);save()}

const TITLES={eval:'Guess the Evaluation',move:'Guess the Move',mix:'Mixed'}, CATS=['Black winning','Black edge','Equal','White edge','White winning'];
const PRESETS={...OPENINGS.w,...OPENINGS.b};
let S={set:{},cards:{},hist:[],filters:{},day:'',added:0};
try{Object.assign(S,JSON.parse(localStorage.cm2||'{}'))}catch{}
S.set={colour:'w',sr:true,wf:'2.2',rf:'2.2',cap:'10',...S.set};
const OLD=Date.now()-60*DAY;S.hist=S.hist.filter(g=>g.t>OLD).slice(0,100);
for(const [id,c] of Object.entries(S.cards))if(c.t<OLD)delete S.cards[id];
const save=()=>{try{localStorage.cm2=JSON.stringify(S)}catch{say('Your progress could not be saved.',true)}};
let book=false,rows=[],game=new Chess(),me='w',mode='move',pz=null,rec=null,stage='wait',first=true,answers=[],gen=0,page='menu';
const key=f=>f.split(' ').slice(0,4).join(' ');
const say=(t,bad)=>{$('msg').textContent=t;$('msg').className='msg'+(bad?' bad':'');if(bad)navigator.vibrate?.(120)};
const endgame=f=>(f.split(' ')[0].match(/[qrbn]/gi)||[]).length<=6;
const sanOf=(fen,u)=>new Chess(fen).move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}).san;
function buttons(list){$('answers').innerHTML='';for(const [t,f] of list){const b=document.createElement('button');b.textContent=t;b.style.flex='1 0 30%';b.onclick=f;$('answers').append(b)}}
const draw=(o={})=>render($('board'),game,me,o);
function record(){if(!rec){rec={start:pz.fen,moves:[],tries:{},note:'',colour:me,t:Date.now()};S.hist.unshift(rec);S.hist.length=Math.min(S.hist.length,100)}rec.moves=game.history();save()}
// schedule one position; bad first attempts alone feed Quick practice
function mark(kind,fen,ok,good,addRight){if(!S.set.sr)return'';const id=kind+key(fen),c=S.cards[id];
 if(c){if(!ok||c.due<=Date.now())grade(c,ok);return''}
 if(ok&&!addRight)return'';
 if(!ok){const d=new Date().toDateString();if(S.day!=d){S.day=d;S.added=0}if(S.added>=+S.set.cap)return'';S.added++}
 const n=S.cards[id]={kind,fen,good,colour:me,moves:pz.moves,bad:!ok&&kind=='move',curve:ok?'r':'x',step:0,r:ok?1:0,x:ok?0:1};plan(n);save();return ok?'':' Added to your reviews.'}

async function judge(fen,mv){
 await need(fen);const list=moves(fen),total=list.reduce((s,x)=>s+x[1],0),names=[...new Set([...list.slice(0,12).map(x=>x[0]),mv.san])],lan=names.map(s=>new Chess(fen).move(s).lan);
 const top=(await search(fen))[0],res=await search(fen,lan.length,lan),score={};
 for(const l of res)score[names[lan.indexOf(l.pv[0])]]=l.score;
 const best=Math.max(top.score,...Object.values(score)),loss=s=>best-score[s],ok=loss(mv.san)<=15;
 const dbGood=list.slice(0,12).map(x=>x[0]).filter(s=>loss(s)<=15);
 const tr=list.filter(([s])=>s==mv.san||loss(s)<=30).map(([s,c])=>`<tr class="${s==mv.san?'me':''}"><td>${s}</td><td>${(100*c/total).toFixed(1)}%</td><td>${loss(s)<=0?'best':'−'+(loss(s)/100).toFixed(2)}</td></tr>`).join('');
 return{ok,dbGood,list,inDb:list.some(x=>x[0]==mv.san),lost:loss(mv.san)>900?'is a decisive error':'loses '+(loss(mv.san)/100).toFixed(2)+' pawns',
  engine:sanOf(fen,top.pv[0]),table:total?`<p>Engine-approved database moves (within 0.30 of best) and yours, from ${total} game${total>1?'s':''}</p><table><tr><th>Move</th><th>Played</th><th>Engine</th></tr>${tr}</table>`:'<p>No database games from this position.</p>'}}

async function turnLoop(prev=''){const g=gen,fen=game.fen();buttons([]);
 if(endgame(fen)||game.isGameOver()){stage='done';return say(prev+(game.isGameOver()?'\nGame over.':'\nThe endgame has started, so this middlegame is complete.'))}
 if(game.turn()==me){stage='move';first=true;return say((prev?prev+'\n':'')+'Your move.')}
 stage='wait';say(prev);await need(fen);if(g!=gen)return;const list=moves(fen);let x=Math.random()*list.reduce((s,v)=>s+v[1],0),san=list.find(v=>(x-=v[1])<0)?.[0];
 if(!san)san=sanOf(fen,(await search(fen))[0].pv[0]);
 setTimeout(()=>{if(g!=gen)return;const mv=game.move(san);if(rec)record();draw({anim:mv});turnLoop((prev?prev+'\n':'')+`Computer played ${san}.`)},400)}

async function play(from,to){const fen=game.fen(),ply=game.history().length,mv=tryMove(game,from,to);if(!mv)return draw();
 stage='wait';draw({anim:mv});buttons([]);say('Checking…');const g=gen,j=await judge(fen,mv);if(g!=gen)return;
 record();let note='';
 if(first){note=mark('move',fen,j.ok,j.dbGood.length?j.dbGood:[j.engine],ply<2);first=false}
 const go_=msg=>{$('table').innerHTML=j.table;record();turnLoop(msg)};
 if(!j.ok){game.undo();record();rec.tries[ply]=mv.san;save();draw();stage='move';
  buttons([['Reveal answers',()=>{buttons([]);say(`Database moves that hold up: ${j.dbGood.join(', ')||'none'}. Engine’s choice: ${j.engine}. Play one.`);$('table').innerHTML=j.table}]]);
  return say(`Wrong: ${mv.san} ${j.lost}. Try another move.${note}`,true)}
 if(j.inDb)return go_(`Right: ${mv.san} was played in the database.`);
 if(j.dbGood.length){stage='choice';say(`${mv.san} is a good move, but it was not played in the database. Try to find the database move.`);
  return buttons([['Continue',()=>go_(`Database move: ${j.dbGood.join(' or ')}.`)],['Keep searching',()=>{game.undo();record();draw();stage='move';buttons([]);say('Find the database move.')}]])}
 go_(j.list.length?`Good: ${mv.san}. The database move ${j.list.map(x=>x[0]).join(', ')} was a mistake.`:`Good: ${mv.san}, judged by the engine (no database games here).`)}

async function askEval(){const g=gen;stage='wait';say('Setting up…');const cp=(await search(pz.fen))[0].score*(game.turn()=='w'?1:-1);if(g!=gen)return;
 const right=cp>200?4:cp>50?3:cp>=-50?2:cp>=-200?1:0;stage='eval';say(`${game.turn()=='w'?'White':'Black'} to move. Who stands better?`);
 buttons(CATS.map((c,i)=>[c,()=>{const ok=i==right;mark('eval',pz.fen,ok,[],true);record();
  const t=`${ok?'Right':'Wrong'}: ${CATS[right]} (${Math.abs(cp)>9000?'forced mate':(cp>0?'+':'')+(cp/100).toFixed(2)}).`;rec.note=`You said ${c}. ${t}`;save();
  if(mode=='mix')return turnLoop(t);stage='done';buttons([]);say(t,!ok)}]).reverse())}

const patterns=f=>[...f.picks.map(n=>PRESETS[n]),...f.custom.split('\n')].map(l=>l.replace(/\d+\.+/g,' ').replace(/[+#!?]/g,'').trim().split(/\s+/)).filter(p=>p[0]);
const filterOf=m=>S.filters[m]||={picks:[],custom:''};
const matches=(line,list)=>{if(!list.length)return true;const h=line.replace(/[+#]/g,'').split(' ');return list.some(p=>p.every((t,i)=>t=='*'?i<h.length:t.split('/').includes(h[i])))};
function start(){gen++;rec=null;stage='wait';$('table').innerHTML='';buttons([]);
 if(!book)return say('Loading the game database. The first time takes a while: stay online.');
 const list=patterns(filterOf(mode)),due=S.set.sr?Object.values(S.cards).filter(c=>c.due<=Date.now()&&(mode=='mix'||c.kind==mode)&&matches(c.moves,list)):[];
 let c=null,row;if(due.length&&Math.random()<.5)c=due[Math.random()*due.length|0];
 else{const pool=rows.filter(r=>matches(r.split('\t')[0],list));if(!pool.length){game=new Chess();draw();return say('No positions match this filter.',true)}row=pool[Math.random()*pool.length|0].split('\t')}
 pz=c?{fen:c.fen,moves:c.moves}:{fen:row[1],moves:row[0]};me=c?c.colour:S.set.colour;game=new Chess(pz.fen);draw();
 if(c?c.kind=='eval':mode!='move')return askEval();turnLoop(c?'Review.':'')}
function enter(m){mode=m;go('play');start()}

// ---- quick practice: the single move you got wrong first time ----
let q=null,qg=new Chess(),qgen=0;
const qsay=(t,bad)=>{$('qmsg').textContent=t;$('qmsg').className='msg'+(bad?' bad':'');if(bad)navigator.vibrate?.(120)};
function qdraw(o={}){const h=q?.shown&&new Chess(qg.fen()).move(q.c.good[0]);render($('qboard'),qg,q?.c.colour||'w',{...o,hint:h&&[h.from,h.to]})}
function quick(){qgen++;$('qtable').innerHTML='';$('qnext').hidden=true;const all=Object.values(S.cards).filter(c=>c.bad),ready=all.filter(c=>c.due<=Date.now()&&c!=q?.c);
 if(!book){q=null;return qsay('The database is still loading. Try again shortly.')}
 if(!ready.length){q=null;qg=new Chess();qdraw();return qsay(all.length?`Nothing is due. Next one: ${new Date(Math.max(Date.now(),Math.min(...all.map(c=>c.due)))).toLocaleString([],{weekday:'short',hour:'2-digit',minute:'2-digit'})}.`:'No wrong moves to practise yet.')}
 q={c:ready[Math.random()*ready.length|0],shown:false,graded:false,busy:false,done:false};qg=new Chess(q.c.fen);qdraw();qsay(`${qg.turn()=='w'?'White':'Black'} to move. Find a good move. (${ready.length} due)`)}
async function qplay(from,to){const fen=qg.fen(),mv=tryMove(qg,from,to);if(!mv)return qdraw();q.busy=true;qdraw({anim:mv});qsay('Checking…');const g=qgen,j=await judge(fen,mv);if(g!=qgen)return;q.busy=false;
 if(!q.graded){q.graded=true;grade(q.c,j.ok)}
 if(j.ok){q.done=true;q.shown=false;$('qnext').hidden=false;$('qtable').innerHTML=j.table;qdraw();return qsay(`Correct.${!j.inDb&&j.dbGood.length?' The database move was '+j.dbGood.join(' or ')+'.':''}`)}
 qg.undo();q.shown=true;qdraw();qsay(`${mv.san} ${j.lost}. Better: ${q.c.good.join(' or ')}. Play it now.`,true)}
// ---- viewer and analysis ----
let v={moves:[],at:0,side:'w',own:[],tries:{},from:'history'},vg=new Chess(),vgen=0;
const at=n=>{const g=new Chess(v.start);v.moves.slice(0,n).forEach(m=>g.move(m));return g};
const number=(sans,ply)=>sans.map((s,i)=>{const [,t,,,,m]=v.start.split(' '),p=(m-1)*2+(t=='b')+ply+i;return (p%2==0?`${p/2+1}. `:i==0?`${(p+1)/2}… `:'')+s}).join(' ');
function vshow(anim){vg=at(v.at);render($('vboard'),vg,v.side,{anim});const t=v.tries[v.at];
 $('vmsg').textContent=(v.note?v.note+'\n':'')+(number(v.moves.slice(0,v.at),0)||'Start position')+(t&&v.moves[v.at]==v.own[v.at]?`\nHere you first tried ${t}.`:'');analyse()}
async function analyse(){const g=++vgen;if($('panel').hidden)return;const fen=vg.fen();$('lines').textContent=vg.isGameOver()?'The game is over.':'Thinking…';if(vg.isGameOver())return;
 const res=await search(fen,3);if(g!=vgen)return;$('lines').innerHTML='';
 for(const l of res){const t=new Chess(fen),sans=[];for(const u of l.pv.slice(0,+$('ahead').value)){const m=tryMove(t,u.slice(0,2),u.slice(2,4));if(!m)break;sans.push(m.san)}
  const white=l.score*(fen.split(' ')[1]=='w'?1:-1),b=document.createElement('button');b.className='line';
  b.textContent=`${Math.abs(white)>9000?(white>0?'White':'Black')+' mates':(white>0?'+':'')+(white/100).toFixed(2)}   ${number(sans,v.at)}`;
  b.onclick=()=>{v.moves=[...v.moves.slice(0,v.at),...sans];v.at++;vshow(at(v.at).history({verbose:true}).at(-1))};$('lines').append(b)}}
const step=async d=>{if(d>0&&v.at==v.moves.length){const g=at(v.at);if(g.isGameOver())return;const n=v.at,u=(await search(g.fen()))[0].pv[0];if(n!=v.at)return;const m=tryMove(g,u.slice(0,2),u.slice(2,4));v.moves.push(m.san)}
 v.at=Math.max(0,Math.min(v.moves.length,v.at+d));vshow(d>0?at(v.at).history({verbose:true}).at(-1):null)};
function open_(r,from){v={start:r.start,note:r.note,moves:[...r.moves],own:r.moves,tries:r.tries||{},side:r.colour,at:r.moves.length,from};$('panel').hidden=from!='play';go('view');vshow()}
function go(p){page=p;for(const s of ['menu','play','history','view','settings','quick'])$(s).hidden=s!=p;document.querySelector('header').hidden=p=='menu';
 $('heading').textContent={play:TITLES[mode],history:'History',view:'Replay',settings:'Settings',quick:'Quick practice'}[p]||'';scrollTo(0,0)}
function history_(){go('history');$('grid').innerHTML=S.hist.length?'':'No games yet.';
 for(const r of S.hist){const g=new Chess(r.start);r.moves.forEach(m=>g.move(m));const d=document.createElement('div');d.className='board';render(d,g,r.colour);d.onclick=()=>open_(r,'history');$('grid').append(d)}}


control($('board'),()=>game,()=>stage=='move',play,draw);
control($('qboard'),()=>qg,()=>q&&!q.busy&&!q.done,qplay,qdraw);
control($('vboard'),()=>vg,()=>true,(f,t)=>{const m=tryMove(vg,f,t);if(!m)return render($('vboard'),vg,v.side);v.moves=[...v.moves.slice(0,v.at),m.san];v.at++;vshow(m)},o=>render($('vboard'),vg,v.side,o));
for(const id of ['wf','rf'])$(id).innerHTML='<option value="1.6">More often</option><option value="2.2">Standard</option><option value="3">Less often</option>';
for(const [k,val] of Object.entries(S.set)){const el=$(k),box=el.type=='checkbox';el[box?'checked':'value']=val;el.onchange=()=>{S.set[k]=box?el.checked:el.value;save()}}
function picks(){const f=filterOf($('fmode').value);$('custom').value=f.custom;$('picks').innerHTML=Object.keys(PRESETS).map(n=>`<label><input type="checkbox" value="${n}"${f.picks.includes(n)?' checked':''}>${n}</label>`).join('')}
$('picks').onchange=$('custom').onchange=()=>{const f=filterOf($('fmode').value);f.custom=$('custom').value;f.picks=[...$('picks').querySelectorAll(':checked')].map(e=>e.value);save()};
$('fmode').onchange=picks;picks();
for(const m of ['eval','move','mix'])$('go_'+m).onclick=()=>enter(m);
$('goHist').onclick=history_;$('goSet').onclick=()=>go('settings');$('goQuick').onclick=()=>{go('quick');quick()};$('qnext').onclick=quick;
$('home').onclick=()=>go('menu');$('new').onclick=start;$('analyse').onclick=()=>{if(rec)open_(rec,'play');else say('Answer or move first.')};
$('engine').onclick=()=>{$('panel').hidden=!$('panel').hidden;analyse()};$('ahead').onchange=analyse;
$('first').onclick=()=>{v.at=0;vshow()};$('prev').onclick=()=>step(-1);$('nxt').onclick=()=>step(1);$('last').onclick=()=>{v.at=v.moves.length;vshow()};
$('mine').onclick=()=>{v.moves=[...v.own];v.at=Math.min(v.at,v.moves.length);vshow()};$('back').onclick=()=>v.from=='play'?go('play'):history_();
save();
// every piece is saved once so the whole database works offline
(async()=>{navigator.storage?.persist?.();try{store=await caches.open('cm-data-3')}catch{}
 try{rows=(await(await load('positions.txt')).text()).split('\n');await load('stockfish.js');await load('stockfish.wasm');book=true;if(page=='play')start();
  for(let i=0;i<256;i++){await load(shardName(i));$('off').textContent=`Saving the database: ${Math.round((i+1)/2.56)}%`}
  $('off').textContent=store?'Saved on this phone. Works offline.':'Could not save for offline use. Free some storage.'}
 catch{say('The database could not be loaded. Check you are online and that “Build app” has finished.',true)}})();
navigator.serviceWorker?.register('sw.js');
