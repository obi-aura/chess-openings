import {Chess} from './chess.js';
const $=id=>document.getElementById(id), DAY=864e5;
const OPENINGS={
b:{'Sicilian':'e4 c5','French':'e4 e6','Caro-Kann':'e4 c6','Open Game (1…e5)':'e4 e5','Pirc':'e4 d6 d4 Nf6','Scandinavian':'e4 d5','Alekhine':'e4 Nf6','Queen’s Gambit Declined':'d4 d5 c4 e6','Slav':'d4 d5 c4 c6','King’s Indian':'d4 Nf6 c4 g6 Nc3 Bg7','Nimzo-Indian':'d4 Nf6 c4 e6 Nc3 Bb4','Grünfeld':'d4 Nf6 c4 g6 Nc3 d5','Dutch':'d4 f5'},
w:{'1.e4':'e4','1.d4':'d4','English':'c4','Réti':'Nf3','Ruy Lopez':'e4 e5 Nf3 Nc6 Bb5','Italian':'e4 e5 Nf3 Nc6 Bc4','Scotch':'e4 e5 Nf3 Nc6 d4','Queen’s Gambit':'d4 d5 c4','London':'d4 d5 Bf4','Catalan':'d4 Nf6 c4 e6 g3'}};
function fnv(s){let h=0xcbf29ce484222325n;for(const c of s)h=BigInt.asUintN(64,(h^BigInt(c.charCodeAt(0)))*0x100000001b3n);return h}
const square=i=>'abcdefgh'[i%8]+((i>>3)+1);
function moves(fen){const h=fnv(key(fen)),out=[];let lo=0,hi=book.byteLength/14;
 while(lo<hi){const m=(lo+hi)>>1;if(book.getBigUint64(m*14)<h)lo=m+1;else hi=m}
 for(let o=lo*14;o<book.byteLength&&book.getBigUint64(o)==h;o+=14){const c=book.getUint16(o+8);
  const mv=new Chess(fen).move({from:square(c&63),to:square((c>>6)&63),promotion:' pnbrq'[c>>12].trim()||undefined});out.push([mv.san,book.getUint32(o+10)])}
 return out.sort((a,b)=>b[1]-a[1])}

let S={set:{},cards:{},hist:[],day:'',added:0};
try{Object.assign(S,JSON.parse(localStorage.co||'{}'))}catch{}
S.set={colour:'w',opening:'Any opening',sr:true,weak:true,novel:true,wf:'2.2',rf:'2.2',pop:'5',loss:'60',cap:'10',...S.set};delete S.stats;S.hist||=[];
const OLD=Date.now()-60*DAY;S.hist=S.hist.filter(g=>g.t>OLD).slice(0,100);
for(const [id,c] of Object.entries(S.cards)){c.t||=Date.now();c.curve||='x';c.step||=0;c.r||=0;c.x??=1;if(c.t<OLD)delete S.cards[id]}
const save=()=>{try{localStorage.co=JSON.stringify(S)}catch{say('Your progress could not be saved on this phone.',true)}};
let book,game=new Chess(),me='w',busy=true,over=false,retry=null,lead=null,card=null,rec=null,lastGood=null,gen=0,page='menu';
const key=f=>f.split(' ').slice(0,4).join(' ');
const say=(t,bad)=>{$('msg').textContent=t;$('msg').className='msg'+(bad?' bad':'');if(bad)navigator.vibrate?.(120)};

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

// ---- engine ----
const sf=new Worker('stockfish.js');let onLine=()=>{},chain=Promise.resolve();
sf.onmessage=e=>onLine(String(e.data));sf.postMessage('uci');
function search(fen,multi=1,only){const run=()=>new Promise(res=>{const out=[];onLine=l=>{const m=l.match(/ score (cp|mate) (-?\d+).* pv (.+)/);
 if(m&&!/bound/.test(l))out[+(l.match(/multipv (\d+)/)?.[1]||1)-1]={pv:m[3].split(' '),score:m[1]=='cp'?+m[2]:Math.sign(+m[2]||-1)*(10000-Math.abs(+m[2]))};
 if(l.startsWith('bestmove'))res(out.filter(Boolean))};
 sf.postMessage('setoption name MultiPV value '+multi);sf.postMessage('position fen '+fen);sf.postMessage('go depth 14'+(only?' searchmoves '+only.join(' '):''))});
 return chain=chain.then(run)}
async function judge(fen,mv){
 const list=moves(fen),total=list.reduce((s,x)=>s+x[1],0),i=list.findIndex(x=>x[0]==mv.san),n=i<0?0:list[i][1],pct=total?100*n/total:0;
 const names=[...new Set([...list.slice(0,12).map(x=>x[0]),mv.san])],lan=names.map(s=>new Chess(fen).move(s).lan);
 const top=(await search(fen))[0],res=await search(fen,lan.length,lan),score={};
 for(const l of res)score[names[lan.indexOf(l.pv[0])]]=l.score;
 const best=Math.max(top.score,...Object.values(score)),loss=best-score[mv.san],novel=total>0&&!n;
 let bad=novel||(loss>=+S.set.loss&&pct<+S.set.pop),sound=false;
 if(bad&&total&&score[mv.san]>=score[list[0][0]]-15){bad=false;sound=true}
 let good=list.slice(0,3).map(x=>x[0]).filter(s=>best-score[s]<=30);if(!good.length)good=[new Chess(fen).move({from:top.pv[0].slice(0,2),to:top.pv[0].slice(2,4),promotion:top.pv[0][4]}).san];
 const rows=list.filter(([s])=>s==mv.san||best-score[s]<=30).map(([s,c])=>`<tr class="${s==mv.san?'me':''}"><td>${s}</td><td>${(100*c/total).toFixed(1)}%</td><td>${best-score[s]<=0?'best':'−'+((best-score[s])/100).toFixed(2)}</td></tr>`).join('');
 const pop=!total?'No database games here.':n?`${mv.san} is number ${i+1} of ${list.length} replies: ${pct.toFixed(1)}% of ${total} games.`:`${mv.san} has never been played here in ${total} games.`;
 return{bad,novel,good,table:`<p>Engine-approved database moves (within 0.30 of best), and your move</p><table><tr><th>Move</th><th>Played</th><th>Engine</th></tr>${rows}</table>`,
  text:`${pop}\nEngine: ${loss<15?'as good as the best move':loss>900?'a decisive error':'loses '+(loss/100).toFixed(2)+' pawns'}.${sound?' Accepted: at least as good as the main database move.':''}`}}

// ---- scheduling ----
function plan(c){const wrong=c.curve=='x',ratio=+S.set[wrong?'wf':'rf'];
 let days=wrong?(c.step?ratio**(c.step-1):1/144):3*ratio**c.step;
 const z=Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random());
 days=Math.min(50,days*Math.max(.6,Math.min(1.4,1+.15*z)));c.t=Date.now();c.due=c.t+days*DAY}
function grade(c,ok){ok?c.r++:c.x++;c.step=Math.max(0,c.step+(ok?1:-1));
 if(c.curve=='r'&&c.x>c.r)c.curve='x';else if(c.curve=='x'&&c.r>c.x)c.curve='r';plan(c);save()}
function addCard(pos,good,ok){const id=me+key(pos.fen);if(S.cards[id])return false;
 if(!ok){const d=new Date().toDateString();if(S.day!=d){S.day=d;S.added=0}if(S.added>=+S.set.cap)return false;S.added++}
 const c=S.cards[id]={fen:pos.fen,hist:pos.hist,good,colour:me,curve:ok?'r':'x',step:0,r:ok?1:0,x:ok?0:1};plan(c);save();return true}
const due=()=>Object.values(S.cards).filter(c=>c.due<=Date.now());
function closeLine(){if(S.set.sr&&lastGood)addCard(lastGood,lastGood.good,true);lastGood=null}

// ---- play ----
let marks={};
function draw(o={}){marks=o;const h=retry&&new Chess(game.fen()).move(retry[0]);render($('board'),game,me,{...o,hint:h&&[h.from,h.to]})}
function record(){if(!rec){rec={moves:[],tries:{},colour:me,t:Date.now()};S.hist.unshift(rec);S.hist.length=Math.min(S.hist.length,100)}rec.moves=game.history();save()}
async function play(from,to){const fen=game.fen(),hist=game.history(),mv=tryMove(game,from,to);if(!mv)return draw();
 if(lead){if(mv.san!=lead[hist.length]){game.undo();draw();return say(`In this line you played ${lead[hist.length]}.`,true)}
  record();draw({anim:mv});return advance()}
 if(retry){if(!retry.includes(mv.san)){game.undo();draw();return say(`Not that one. Play ${retry.join(' or ')}.`,true)}
  retry=null;card=null;record();draw({anim:mv});return reply('Correct.')}
 busy=true;draw({anim:mv});say('Checking…');const g=gen,j=await judge(fen,mv);if(g!=gen)return;busy=false;$('table').innerHTML=j.table;
 const c=card||S.cards[me+key(fen)];let ok=!j.bad||!!card?.good.includes(mv.san),note='';
 if(c&&S.set.sr&&(card||!ok||c.due<=Date.now()))grade(c,ok);
 if(card&&!ok)j.good=card.good;
 if(!ok){if(!card&&S.set.sr&&S.set[j.novel?'novel':'weak']&&addCard({fen,hist},j.good,false))note=' Added to your reviews.';
  game.undo();retry=j.good;record();rec.tries[hist.length]=mv.san;save();draw();return say(`${j.text}\nBetter: ${j.good.join(' or ')}. Play it now.${note}`,true)}
 if(!card)lastGood={fen,hist,good:[mv.san]};card=null;record();say(j.text);reply(j.text)}
// replay a review line from the first move
function advance(prev=''){const n=game.history().length;
 if(n>=lead.length){lead=null;return say('Review position. Find a good move.')}
 if(game.turn()==me)return say(prev||'Review: play through your line from the start.');
 busy=true;const g=gen;setTimeout(()=>{if(g!=gen)return;busy=false;const mv=game.move(lead[n]);record();draw({anim:mv});advance(`They played ${mv.san}. Your move.`)},250)}
function reply(prev=''){busy=true;const g=gen;setTimeout(()=>{if(g!=gen)return;busy=false;
 const h=game.history(),path=(OPENINGS[me=='w'?'b':'w'][$('opening').value]||'').split(' ').filter(Boolean),onPath=h.every((m,i)=>i>=path.length||m==path[i]);
 const list=moves(game.fen());let san=onPath&&path[h.length];
 if(!san){let x=Math.random()*list.reduce((s,v)=>s+v[1],0);san=list.find(v=>(x-=v[1])<0)?.[0]}
 if(!san||game.isGameOver()){over=true;closeLine();return say(prev+'\nEnd of the database line. Start a new game.')}
 const mv=game.move(san);record();draw({anim:mv});let t=(prev?prev+'\n':'')+`Computer played ${san}.`;
 if(!moves(game.fen()).length&&!path[h.length+1]){over=true;closeLine();t+=' That is as far as the database goes.'}say(t)},400)}
function start(){closeLine();gen++;retry=lead=card=rec=null;over=busy=false;game=new Chess();$('table').innerHTML='';
 const d=S.set.sr?due().filter(c=>c.hist):[],old=S.set.sr?due().filter(c=>!c.hist):[],all=[...d,...old];
 // half of new games are reviews when something is due, picked at random
 if(all.length&&Math.random()<.5){card=all[Math.random()*all.length|0];me=card.colour;
  if(card.hist){lead=card.hist;draw();return advance()}game=new Chess(card.fen);draw();return say('Review position (saved before lines were recorded). Find a good move.')}
 me=$('colour').value;draw();say('Your move.');if(me=='b')reply()}

// ---- quick practice: only the move you got wrong, from its own position ----
let q=null,qg=new Chess(),qgen=0;
const qsay=(t,bad)=>{$('qmsg').textContent=t;$('qmsg').className='msg'+(bad?' bad':'');if(bad)navigator.vibrate?.(120)};
function qdraw(o={}){const h=q?.answer&&new Chess(qg.fen()).move(q.answer[0]);render($('qboard'),qg,q?.c.colour||'w',{...o,hint:h&&[h.from,h.to]})}
function quick(){qgen++;const wrong=Object.values(S.cards).filter(c=>c.x>0),ready=wrong.filter(c=>c.due<=Date.now()&&c!=q?.c);
 $('qnext').hidden=true;
 if(!book){q=null;return qsay('The database is still loading. Go back and try again shortly.')}
 if(!ready.length){q=null;qg=new Chess();qdraw();const soon=Math.min(...wrong.map(c=>c.due));
  return qsay(wrong.length?`Nothing is due. Next one: ${new Date(Math.max(soon,Date.now())).toLocaleString([],{weekday:'short',hour:'2-digit',minute:'2-digit'})}.`:'No wrong moves to practise yet.')}
 q={c:ready[Math.random()*ready.length|0],answer:null,graded:false,busy:false,done:false};qg=new Chess(q.c.fen);qdraw();
 qsay(`${qg.turn()=='w'?'White':'Black'} to move. Find a good move. (${ready.length} due)`)}
async function qplay(from,to){const fen=qg.fen(),mv=tryMove(qg,from,to);if(!mv)return qdraw();
 const finish=t=>{q.done=true;q.answer=null;$('qnext').hidden=false;qdraw({anim:mv});qsay(t)};
 if(q.answer){if(!q.answer.includes(mv.san)){qg.undo();qdraw();return qsay(`Not that one. Play ${q.answer.join(' or ')}.`,true)}return finish('Correct.')}
 q.busy=true;qdraw({anim:mv});qsay('Checking…');const g=qgen,j=await judge(fen,mv);if(g!=qgen)return;q.busy=false;
 const ok=!j.bad||q.c.good.includes(mv.san);if(!q.graded){q.graded=true;grade(q.c,ok)}
 if(ok)return finish(`Correct. ${j.text}`);
 qg.undo();q.answer=q.c.good;qdraw();qsay(`${j.text}\nBetter: ${q.answer.join(' or ')}. Play it now.`,true)}
control($('qboard'),()=>qg,()=>q&&!q.busy&&!q.done,qplay,qdraw);

// ---- viewer and analysis ----
let v={moves:[],at:0,side:'w',own:[],tries:{},from:'history'},vg=new Chess(),vgen=0;
const at=n=>{const g=new Chess();v.moves.slice(0,n).forEach(m=>g.move(m));return g};
const number=(sans,ply)=>sans.map((s,i)=>{const p=ply+i;return (p%2==0?`${p/2+1}. `:i==0?`${(p+1)/2}… `:'')+s}).join(' ');
function vshow(anim){vg=at(v.at);render($('vboard'),vg,v.side,{anim});const t=v.tries[v.at];
 $('vmsg').textContent=(number(v.moves.slice(0,v.at),0)||'Start position')+(t&&v.moves[v.at]==v.own[v.at]?`\nHere you first tried ${t}.`:'');analyse()}
async function analyse(){const g=++vgen;if($('panel').hidden)return;const fen=vg.fen();$('lines').textContent=vg.isGameOver()?'The game is over.':'Thinking…';if(vg.isGameOver())return;
 const res=await search(fen,3);if(g!=vgen)return;$('lines').innerHTML='';
 for(const l of res){const t=new Chess(fen),sans=[];for(const u of l.pv.slice(0,+$('ahead').value)){const m=tryMove(t,u.slice(0,2),u.slice(2,4));if(!m)break;sans.push(m.san)}
  const white=l.score*(fen.split(' ')[1]=='w'?1:-1),b=document.createElement('button');b.className='line';
  b.textContent=`${Math.abs(white)>9000?(white>0?'White':'Black')+' mates':(white>0?'+':'')+(white/100).toFixed(2)}   ${number(sans,v.at)}`;
  b.onclick=()=>{v.moves=[...v.moves.slice(0,v.at),...sans];v.at++;vshow(at(v.at).history({verbose:true}).at(-1))};$('lines').append(b)}}
const step=async d=>{if(d>0&&v.at==v.moves.length){const g=at(v.at);if(g.isGameOver())return;const n=v.at,u=(await search(g.fen()))[0].pv[0];if(n!=v.at)return;const m=tryMove(g,u.slice(0,2),u.slice(2,4));v.moves.push(m.san)}
 v.at=Math.max(0,Math.min(v.moves.length,v.at+d));vshow(d>0?at(v.at).history({verbose:true}).at(-1):null)};
function open_(r,from){v={moves:[...r.moves],own:r.moves,tries:r.tries||{},side:r.colour,at:r.moves.length,from};$('panel').hidden=from!='play';go('view');vshow()}
function go(p){page=p;for(const s of ['menu','play','history','view','settings','quick'])$(s).hidden=s!=p;document.querySelector('header').hidden=p=='menu';
 $('heading').textContent={play:'Play',history:'History',view:'Replay',settings:'Settings',quick:'Quick practice'}[p]||'';scrollTo(0,0)}
function history_(){go('history');$('grid').innerHTML=S.hist.length?'':'No games yet.';
 for(const r of S.hist){const g=new Chess();r.moves.forEach(m=>g.move(m));const d=document.createElement('div');d.className='board';render(d,g,r.colour);d.onclick=()=>open_(r,'history');$('grid').append(d)}}

function options(){const side=$('colour').value=='w'?'b':'w';$('opening').innerHTML=['Any opening',...Object.keys(OPENINGS[side])].map(n=>`<option>${n}</option>`).join('')}
for(const id of ['wf','rf'])$(id).innerHTML='<option value="1.6">More often</option><option value="2.2">Standard</option><option value="3">Less often</option>';
for(const [k,val] of Object.entries(S.set)){const el=$(k);if(!el)continue;const box=el.type=='checkbox';el[box?'checked':'value']=val;el.onchange=()=>{S.set[k]=box?el.checked:el.value;save()}}
control($('board'),()=>game,()=>book&&!busy&&!over,play,draw);
control($('vboard'),()=>vg,()=>true,(f,t)=>{const m=tryMove(vg,f,t);if(!m)return render($('vboard'),vg,v.side);v.moves=[...v.moves.slice(0,v.at),m.san];v.at++;vshow(m)},o=>render($('vboard'),vg,v.side,o));
let restart=false;
$('colour').value=S.set.colour;options();$('opening').value=S.set.opening;
$('colour').onchange=()=>{S.set.colour=$('colour').value;options();S.set.opening=$('opening').value;restart=true;save()};
$('opening').onchange=()=>{S.set.opening=$('opening').value;restart=true;save()};
$('goSet').onclick=()=>go('settings');$('goQuick').onclick=()=>{go('quick');quick()};$('qnext').onclick=()=>quick();$('new').onclick=start;
$('goPlay').onclick=()=>{go('play');if(restart&&book){restart=false;start()}else draw()};$('goHist').onclick=history_;$('home').onclick=()=>go('menu');
$('analyse').onclick=()=>{if(rec)open_(rec,'play');else say('Make a move first.')};
$('engine').onclick=()=>{$('panel').hidden=!$('panel').hidden;analyse()};$('ahead').onchange=analyse;
$('first').onclick=()=>{v.at=0;vshow()};$('prev').onclick=()=>step(-1);$('nxt').onclick=()=>step(1);$('last').onclick=()=>{v.at=v.moves.length;vshow()};
$('mine').onclick=()=>{v.moves=[...v.own];v.at=Math.min(v.at,v.moves.length);vshow()};
$('back').onclick=()=>v.from=='play'?(go('play'),draw()):history_();
save();
fetch('book.bin').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>{book=new DataView(b);start()})
 .catch(()=>say('The game database is missing. In GitHub, open Actions and check that “Build app” has finished.',true));
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').then(r=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state=='redundant')$('off').textContent='Offline copy not saved. Free some storage and reopen while online.'})});
navigator.serviceWorker?.ready.then(()=>$('off').textContent='Saved on this phone. Works offline.');
