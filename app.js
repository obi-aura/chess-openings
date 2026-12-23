import {Chess} from './chess.js';
const $=id=>document.getElementById(id), DAY=864e5;
const OPENINGS={
b:{'Sicilian':'e4 c5','French':'e4 e6','Caro-Kann':'e4 c6','Open Game (1…e5)':'e4 e5','Pirc':'e4 d6 d4 Nf6','Scandinavian':'e4 d5','Alekhine':'e4 Nf6','Queen’s Gambit Declined':'d4 d5 c4 e6','Slav':'d4 d5 c4 c6','King’s Indian':'d4 Nf6 c4 g6 Nc3 Bg7','Nimzo-Indian':'d4 Nf6 c4 e6 Nc3 Bb4','Grünfeld':'d4 Nf6 c4 g6 Nc3 d5','Dutch':'d4 f5'},
w:{'1.e4':'e4','1.d4':'d4','English':'c4','Réti':'Nf3','Ruy Lopez':'e4 e5 Nf3 Nc6 Bb5','Italian':'e4 e5 Nf3 Nc6 Bc4','Scotch':'e4 e5 Nf3 Nc6 d4','Queen’s Gambit':'d4 d5 c4','London':'d4 d5 Bf4','Catalan':'d4 Nf6 c4 e6 g3'}};
let S={set:{sr:true,weak:true,novel:true,adapt:true,first:true,pop:'5',loss:'60',cap:'10'},cards:{},stats:{},day:'',added:0};
try{Object.assign(S,JSON.parse(localStorage.co||'{}'))}catch{}
const save=()=>{try{localStorage.co=JSON.stringify(S)}catch{say('Your progress could not be saved on this phone.',true)}};
let book,game=new Chess(),me='w',sel=null,busy=true,over=false,retry=null,review=null,gen=0;
const key=f=>f.split(' ').slice(0,4).join(' ');
const say=(t,bad)=>{$('msg').textContent=t;$('msg').className=bad?'bad':'';if(bad)navigator.vibrate?.(120)};

const sf=new Worker('stockfish.js');let onLine=()=>{},chain=Promise.resolve();
sf.onmessage=e=>onLine(String(e.data));sf.postMessage('uci');
function evaluate(fen,move){const run=()=>new Promise(res=>{let score=0;onLine=l=>{const m=l.match(/score (cp|mate) (-?\d+)/);
if(m&&!/bound/.test(l))score=m[1]=='cp'?+m[2]:Math.sign(+m[2]||-1)*(10000-Math.abs(+m[2]));
if(l.startsWith('bestmove'))res({score,best:l.split(' ')[1]})};
sf.postMessage('position fen '+fen);sf.postMessage('go depth 14'+(move?' searchmoves '+move:''))});
return chain=chain.then(run)}

function fnv(s){let h=0xcbf29ce484222325n;for(const c of s)h=BigInt.asUintN(64,(h^BigInt(c.charCodeAt(0)))*0x100000001b3n);return h}
const square=i=>'abcdefgh'[i%8]+((i>>3)+1);
function moves(fen){const h=fnv(key(fen)),out=[];let lo=0,hi=book.byteLength/14;
 while(lo<hi){const m=(lo+hi)>>1;if(book.getBigUint64(m*14)<h)lo=m+1;else hi=m}
 for(let o=lo*14;o<book.byteLength&&book.getBigUint64(o)==h;o+=14){const c=book.getUint16(o+8);
  const mv=new Chess(fen).move({from:square(c&63),to:square((c>>6)&63),promotion:' pnbrq'[c>>12].trim()||undefined});out.push([mv.san,book.getUint32(o+10)])}
 return out.sort((a,b)=>b[1]-a[1])}
const uci=(fen,san)=>new Chess(fen).move(san).lan;
function sanOf(fen,lan){return new Chess(fen).move({from:lan.slice(0,2),to:lan.slice(2,4),promotion:lan[4]}).san}
async function judge(fen,mv){
 const list=moves(fen),total=list.reduce((a,x)=>a+x[1],0),i=list.findIndex(x=>x[0]==mv.san),n=i<0?0:list[i][1],pct=total?100*n/total:0;
 const top=await evaluate(fen),played=await evaluate(fen,mv.lan),loss=Math.max(0,top.score-played.score);
 const weak=loss>=+S.set.loss,novel=total>0&&!n;let bad=novel||(weak&&pct<+S.set.pop),sound=false;
 //a move the engine rates level with (within 0.15) or above the most popular database move is never marked wrong
 if(bad&&total&&played.score>=(await evaluate(fen,uci(fen,list[0][0]))).score-15){bad=false;sound=true}
 let good=[];
 if(bad){for(const [s] of list.slice(0,3)){const e=await evaluate(fen,uci(fen,s));if(top.score-e.score<=30)good.push(s)}
  if(!good.length)good=[sanOf(fen,top.best)]}
 const pop=!total?'No database games here.':n?`${mv.san} is number ${i+1} of ${list.length} replies: ${pct.toFixed(1)}% of ${total} games.`:`${mv.san} has never been played here in ${total} games.`;
 return{bad,novel,weak,good,text:`${pop}\nEngine: ${loss<15?'as good as the best move':(loss>900?'a decisive error':'loses '+(loss/100).toFixed(2)+' pawns against the best move')}.${sound?`\nAccepted: it rates at least as well as the main database move, ${list[0][0]}.`:''}`}}

const strong=line=>{const s=S.stats[line];return S.set.adapt&&s&&s.t>=10&&s.r/s.t>=.85};
function schedule(c,ok){if(!ok){c.iv=0;c.due=Date.now()+6e5}else{c.iv=c.iv?c.iv*(strong(c.line)?4:2.3):(strong(c.line)?4:1);c.due=Date.now()+c.iv*DAY}save()}
function addCard(fen,good,line){const id=me+key(fen);if(S.cards[id])return schedule(S.cards[id],false),true;
 const today=new Date().toDateString();if(S.day!=today){S.day=today;S.added=0}
 if(S.added>=+S.set.cap)return false;S.added++;S.cards[id]={fen,good,line,colour:me,iv:0,due:Date.now()+6e5};save();return true}
const due=()=>Object.values(S.cards).filter(c=>c.due<=Date.now()).sort((a,b)=>a.due-b.due);

function draw(){const b=$('board');b.innerHTML='';const targets=sel?game.moves({square:sel,verbose:true}).map(m=>m.to):[];
 const hint=retry?new Chess(game.fen()).move(retry[0]):null;
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){const F=me=='w'?f:7-f,R=me=='w'?8-r:r+1,sq='abcdefgh'[F]+R,p=game.get(sq),d=document.createElement('button');
  d.className='sq'+((F+R)%2?' d':'')+(sq==sel?' sel':'')+(targets.includes(sq)?' to':'')+(hint&&(sq==hint.from||sq==hint.to)?' hint':'');
  d.style.cssText='border:0;border-radius:0;padding:0;aspect-ratio:1;flex:none'+(d.className.includes(' d')?'':';background-color:#e4dfc8');
  if(d.className.includes(' d'))d.style.backgroundColor='#5f8a74';
  d.setAttribute('aria-label',sq+(p?' '+p.color+p.type:''));
  if(p){d.innerHTML=`<span class="${p.color}">${{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}[p.type]}\uFE0E</span>`}
  d.onclick=()=>tap(sq);b.append(d)}
 $('rev').textContent=`Review (${due().length} due)`}

async function tap(sq){if(busy||over)return;const p=game.get(sq);
 if(p&&p.color==game.turn()){sel=sq;return draw()}
 if(!sel)return;const fen=game.fen();let mv;try{mv=game.move({from:sel,to:sq,promotion:'q'})}catch{sel=null;return draw()}
 sel=null;
 if(retry){if(!retry.includes(mv.san)){game.undo();draw();return say(`Not that one. Play ${retry.join(' or ')} (marked in red).`,true)}
  retry=null;draw();if(review)return next('Correct.');return reply()}
 busy=true;draw();const g=gen;say('Checking…');const j=await judge(fen,mv);if(g!=gen)return;busy=false;
 const line=review?review.line:me+game.history().slice(0,6).join(' ');
 if(!review){const s=S.stats[line]||={r:0,t:0};s.t++;if(!j.bad)s.r++;save()}
 const drill=S.set.sr&&((j.novel&&S.set.novel)||(j.bad&&!j.novel&&S.set.weak));
 if(review){const ok=!j.bad||review.good.includes(mv.san);schedule(review,ok);
  if(ok)return next('Correct. '+j.text);j.good=review.good}
 else{const c=S.cards[me+key(fen)];if(c&&!j.bad&&c.due<=Date.now())schedule(c,true)}
 if(j.bad||review){let note='';if(!review&&drill)note=addCard(fen,j.good,line)?' Added to your reviews.':' Daily drill limit reached.';
  game.undo();retry=j.good;draw();return say(`${j.text}\nBetter: ${j.good.join(' or ')}. Play it now.${note}`,true)}
 say(j.text);reply(j.text)}

function reply(prev=''){busy=true;const g=gen;setTimeout(()=>{if(g!=gen)return;busy=false;
 const h=game.history(),path=(OPENINGS[me=='w'?'b':'w'][$('opening').value]||'').split(' ').filter(Boolean);
 const onPath=h.every((m,i)=>i>=path.length||m==path[i]);
 const list=moves(game.fen());let san=onPath&&path[h.length];
 if(!san){let x=Math.random()*list.reduce((a,v)=>a+v[1],0);san=list.find(v=>(x-=v[1])<0)?.[0]}
 if(!san||game.isGameOver()){over=true;return say(prev+'\nEnd of the database line. Start a new game.')}
 game.move(san);draw();
 let t=(prev?prev+'\n':'')+`Computer played ${san}.`+(!onPath&&path.length?' You left the chosen opening, so it now picks freely.':'');
 if(!moves(game.fen()).length&&!path[h.length+1]){over=true;t+=' That is as far as the database goes on this line.'}
 say(t)},500)}

function start(){gen++;sel=retry=review=null;over=false;busy=false;game=new Chess();me=$('colour').value;draw();
 say('Your move.');if(me=='b')reply()}
function next(prev=''){const c=due()[0];if(!c){start();return say((prev?prev+'\n':'')+'Reviews done. New game started.')}
 gen++;review=c;retry=sel=null;over=false;busy=false;me=c.colour;game=new Chess(c.fen);draw();say((prev?prev+'\n':'')+'Review: find a good move.')}

function options(){const side=$('colour').value=='w'?'b':'w';$('opening').innerHTML=['Any opening',...Object.keys(OPENINGS[side])].map(n=>`<option>${n}</option>`).join('')}
for(const [k,v] of Object.entries(S.set)){const el=$(k),box=el.type=='checkbox';el[box?'checked':'value']=v;el.onchange=()=>{S.set[k]=box?el.checked:el.value;save()}}
$('colour').onchange=()=>{options();start()};$('opening').onchange=start;
$('new').onclick=()=>S.set.sr&&S.set.first&&due().length?next():start();
$('rev').onclick=()=>due().length?next():say('Nothing is due yet.');
options();draw();
fetch('book.bin').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>{book=new DataView(b);S.set.sr&&S.set.first&&due().length?next():start()})
 .catch(()=>say('The game database is missing. In GitHub, open Actions and check that “Build app” has finished.',true));
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').then(r=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state=='redundant')$('off').textContent='Offline copy not saved. Free some storage and reopen while online.'})});
navigator.serviceWorker?.ready.then(()=>$('off').textContent='Saved on this phone. Works offline.');
