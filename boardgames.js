(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const panel = $('#gamePanel'), screen = $('#playSection'), title = $('#gameTitle');
  if (!panel || !screen) return;

  // SUDOKU
  const solution = [
    [5,3,4,6,7,8,9,1,2],[6,7,2,1,9,5,3,4,8],[1,9,8,3,4,2,5,6,7],
    [8,5,9,7,6,1,4,2,3],[4,2,6,8,5,3,7,9,1],[7,1,3,9,2,4,8,5,6],
    [9,6,1,5,3,7,2,8,4],[2,8,7,4,1,9,6,3,5],[3,4,5,2,8,6,1,7,9]
  ];
  let level=1,puzzle=[],board=[],selected=-1,sudokuMistakes=0;
  function startSudoku(next=false){
    if(next)level++; level=Math.min(level,20);
    const holes=Math.min(62,34+Math.floor((level-1)*1.6));
    puzzle=solution.map(r=>r.slice());
    [...Array(81).keys()].sort(()=>Math.random()-.5).slice(0,holes).forEach(i=>puzzle[Math.floor(i/9)][i%9]=0);
    board=puzzle.map(r=>r.slice()); selected=-1;sudokuMistakes=0;drawSudoku();
  }
  function drawSudoku(){
    title.textContent='Sudoku · Seviye '+level;
    panel.innerHTML=`<div class="boardgame-head"><div><span class="boardgame-kicker">ZİHİN ANTRENMANI</span><h2>Sudoku</h2><p>Boş hücreleri doldur, seviyeleri tamamla.</p></div><div class="boardgame-level">SEVİYE <b>${level}</b></div></div><div class="sudoku-pro-layout"><div class="sudoku-board sudoku-board-xl" id="ptSudokuBoard">${board.flat().map((v,i)=>`<button class="sudoku-cell ${puzzle[Math.floor(i/9)][i%9]?'fixed':''} ${selected===i?'selected':''}" data-i="${i}" ${puzzle[Math.floor(i/9)][i%9]?'disabled':''}>${v||''}</button>`).join('')}</div><aside class="sudoku-side"><div class="boardgame-stat"><span>Hata</span><b>${sudokuMistakes}/3</b></div><div class="number-pad number-pad-xl">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-n="${n}">${n}</button>`).join('')}<button data-n="0">⌫</button></div><button class="boardgame-secondary" id="sudokuErase">Seçili hücreyi temizle</button><p class="boardgame-hint" id="ptSudokuMsg">Hücreye dokun, sonra sayı seç.</p></aside></div>`;
    $('#ptSudokuBoard').addEventListener('click',e=>{const c=e.target.closest('[data-i]');if(!c)return;selected=+c.dataset.i;drawSudoku();});
    panel.querySelector('.number-pad').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b||selected<0)return;const n=+b.dataset.n,r=Math.floor(selected/9),c=selected%9;if(puzzle[r][c])return;board[r][c]=n;if(n&&n!==solution[r][c])sudokuMistakes++;if(board.flat().every((v,i)=>v===solution[Math.floor(i/9)][i%9])){drawSudoku();panel.insertAdjacentHTML('beforeend',`<div class="boardgame-win"><h3>Seviye ${level} tamamlandı!</h3><p>Harika iş çıkardın.</p><button id="sudokuNext">Sonraki seviye →</button></div>`);$('#sudokuNext').onclick=()=>startSudoku(true);return;}drawSudoku();});
    $('#sudokuErase').onclick=()=>{if(selected>=0){const r=Math.floor(selected/9),c=selected%9;if(!puzzle[r][c])board[r][c]=0;drawSudoku();}};
  }

  // MEMORY
  const memorySymbols=['🍉','🍋','🍒','🍇','🍓','🥝','🍍','🥥','🍑','🍊','🐱','🐶','🦊','🐼','🐸','🦁','🐵','🐧','🦄','🐙','🚀','🪐','⭐','🌙','⚽','🏀','🎲','🎯','🎸','🎧','💎','👑','🌈','🔥','❄️','🍀','🌻','🌵','🦋','🐢','🦖','🐬','🦩','🍔','🍕','🍩','🧁','🍪','🥑','🥕'];
  let memLevel=1,memTimer=null;
  function startMemory(next=false){
    if(next)memLevel++;memLevel=Math.min(20,memLevel);if(memTimer)clearInterval(memTimer);
    const size=memLevel===1?4:memLevel===2?6:memLevel===3?8:10,pairs=size*size/2;
    const symbols=memorySymbols.slice(0,pairs),cards=[...symbols,...symbols].sort(()=>Math.random()-.5);
    let opened=[],matched=new Set(),moves=0,seconds=0,lock=false;
    title.textContent='Hafıza Kartları · Seviye '+memLevel;
    panel.innerHTML=`<div class="boardgame-head"><div><span class="boardgame-kicker">HAFIZANI GELİŞTİR</span><h2>Hafıza Kartları</h2><p>Eşleşen kartları bul. Her seviyede tahta büyür.</p></div><div class="boardgame-level">SEVİYE <b>${memLevel}</b><small>${size} × ${size}</small></div></div><div class="memory-progress"><span>Hamle <b id="ptMemMoves">0</b></span><span>Eşleşme <b id="ptMemPairs">0/${pairs}</b></span><span>Süre <b id="ptMemTime">00:00</b></span></div><div class="memory-grid memory-grid-level" style="--mem-cols:${size}" id="ptMemoryGrid">${cards.map((v,i)=>`<button class="memory-card" data-i="${i}" aria-label="Kapalı kart">?</button>`).join('')}</div><p class="boardgame-hint" id="ptMemMsg">İki karta dokun, eşlerini bul!</p>`;
    const grid=$('#ptMemoryGrid');const update=()=>{$('#ptMemMoves').textContent=moves;$('#ptMemPairs').textContent=matched.size/2+'/'+pairs;$('#ptMemTime').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');};
    memTimer=setInterval(()=>{seconds++;if($('#ptMemTime'))update();},1000);
    grid.addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(!b||lock||b.classList.contains('matched')||b.classList.contains('flipped'))return;const i=+b.dataset.i;b.textContent=cards[i];b.classList.add('flipped');opened.push(b);if(opened.length===2){moves++;update();const [a,c]=opened;if(cards[+a.dataset.i]===cards[+c.dataset.i]){a.classList.add('matched');c.classList.add('matched');matched.add(+a.dataset.i);matched.add(+c.dataset.i);opened=[];update();if(matched.size===cards.length){clearInterval(memTimer);grid.insertAdjacentHTML('afterend',`<div class="boardgame-win"><h3>Seviye ${memLevel} tamamlandı!</h3><p>${size} × ${size} tahtayı bitirdin.</p><button id="ptMemNext">Sonraki seviye →</button></div>`);$('#ptMemNext').onclick=()=>startMemory(true);}}else{lock=true;setTimeout(()=>{a.textContent='?';c.textContent='?';a.classList.remove('flipped');c.classList.remove('flipped');opened=[];lock=false;},750);}}});
  }

  // CHESS: touch-first legal chess, including check, castling, en-passant and promotion.
  const files='abcdefgh',glyph={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
  const on=i=>i>=0&&i<128&&!(i&0x88),side=p=>!p||p==='.'?0:p===p.toUpperCase()?1:-1;
  const sq=i=>files[i&7]+(8-(i>>4)),idx=s=>(8-Number(s[1]))*16+files.indexOf(s[0]);
  const dirs={n:[-33,-31,-18,-14,14,18,31,33],b:[-17,-15,15,17],r:[-16,-1,1,16],k:[-17,-16,-15,-1,1,15,16,17]};
  const startFen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function parseFen(fen){const f=fen.split(/\s+/),b=Array(128).fill('.');f[0].split('/').forEach((row,r)=>{let c=0;for(const p of row){if(/[1-8]/.test(p))c+=+p;else b[r*16+c++]=p;}});return{b,t:f[1]==='w'?1:-1,c:(f[2].includes('K')?1:0)|(f[2].includes('Q')?2:0)|(f[2].includes('k')?4:0)|(f[2].includes('q')?8:0),ep:f[3]==='-'?-1:idx(f[3]),half:+(f[4]||0),full:+(f[5]||1)};}
  function attacked(s,target,by){for(let f=0;f<128;f++){if(!on(f)||side(s.b[f])!==by)continue;const p=s.b[f].toLowerCase();if(p==='p'){if(target===f-16*by-1||target===f-16*by+1)return true;continue;}for(const d of(dirs[p]||dirs.k)){for(let t=f+d;on(t);t+=d){if(t===target)return true;if(s.b[t]!=='.'||p==='n'||p==='k')break;}}}return false;}
  const checked=(s,color=s.t)=>attacked(s,s.b.indexOf(color===1?'K':'k'),-color);
  function applyMove(s,m){const [f,t,promo,flag]=m,b=s.b.slice(),piece=b[f],capt=b[t];let c=s.c;b[f]='.';b[t]=promo?(s.t===1?promo.toUpperCase():promo):piece;if(flag==='ep')b[t+16*s.t]='.';if(flag==='castle'){const rf=t>f?f+3:f-4,rt=t>f?f+1:f-1;b[rt]=b[rf];b[rf]='.';}if(piece==='K')c&=~3;if(piece==='k')c&=~12;const bits={119:1,112:2,7:4,0:8};if(piece.toLowerCase()==='r')c&=~(bits[f]||0);if(capt.toLowerCase()==='r')c&=~(bits[t]||0);return{b,t:-s.t,c,ep:piece.toLowerCase()==='p'&&Math.abs(t-f)===32?(t+f)/2:-1,half:piece.toLowerCase()==='p'||capt!=='.'||flag==='ep'?0:s.half+1,full:s.full+(s.t===-1?1:0)};}
  function pseudo(s){const out=[];for(let f=0;f<128;f++){if(!on(f)||side(s.b[f])!==s.t)continue;const p=s.b[f].toLowerCase(),add=(t,flag='')=>{if(s.b[t].toLowerCase()==='k')return;if(p==='p'&&(t>>4===0||t>>4===7))for(const q of['q','r','b','n'])out.push([f,t,q,flag]);else out.push([f,t,'',flag]);};if(p==='p'){const t=f-16*s.t;if(on(t)&&s.b[t]==='.'){add(t);const u=t-16*s.t;if(f>>4===(s.t===1?6:1)&&s.b[u]==='.')add(u);}for(const d of[-1,1]){const u=t+d;if(!on(u))continue;if(side(s.b[u])===-s.t)add(u);else if(u===s.ep&&s.b[u]==='.'&&s.b[u+16*s.t]===(s.t===1?'p':'P'))add(u,'ep');}}else{for(const d of(dirs[p]||dirs.k))for(let t=f+d;on(t);t+=d){if(side(s.b[t])===s.t)break;add(t);if(s.b[t]!=='.'||p==='n'||p==='k')break;}const home=s.t===1?116:4,rook=s.t===1?'R':'r',bits=s.t===1?[1,2]:[4,8];if(p==='k'&&f===home&&!checked(s)){if((s.c&bits[0])&&s.b[f+3]===rook&&s.b[f+1]==='.'&&s.b[f+2]==='.'&&!attacked(s,f+1,-s.t)&&!attacked(s,f+2,-s.t))add(f+2,'castle');if((s.c&bits[1])&&s.b[f-4]===rook&&s.b[f-1]==='.'&&s.b[f-2]==='.'&&s.b[f-3]==='.'&&!attacked(s,f-1,-s.t)&&!attacked(s,f-2,-s.t))add(f-2,'castle');}}}return out;}
  const legal=s=>pseudo(s).filter(m=>!checked(applyMove(s,m),s.t));
  let chessHistory=[],chessPick=-1,chessPending=null,chessFlipped=false;
  function chessStatus(){const s=chessHistory.at(-1),moves=legal(s),check=checked(s);if(!moves.length)return check?'ŞAH MAT · '+(s.t===1?'Siyah':'Beyaz')+' kazandı':'PAT · Berabere';return(s.t===1?'Sen (Beyaz) oynuyorsun':'Bilgisayar (Siyah) düşünüyor')+(check?' · ŞAH!':'');}
  function resetChess(){chessHistory=[parseFen(startFen)];chessPick=-1;chessPending=null;chessFlipped=false;drawChess();}
  function drawChess(){const s=chessHistory.at(-1),moves=legal(s),targets=moves.filter(m=>m[0]===chessPick).map(m=>m[1]),status=chessStatus(),done=!moves.length;title.textContent='Satranç';panel.innerHTML=`<div class="boardgame-head"><div><span class="boardgame-kicker">BİLGİSAYARA KARŞI</span><h2>Satranç</h2><p>Sen beyaz taşlarla oyna. Siyah taşları bilgisayar otomatik oynar.</p></div><div class="boardgame-level">${s.t===1?'SENİN SIRAN':'BİLGİSAYAR OYNUYOR'}</div></div><div class="chess-mobile-shell"><div class="chess-turnbar"><span class="chess-turn-dot ${s.t===1?'white':'black'}"></span><b id="ptChessStatus">${status}</b><span class="chess-movenum">Hamle ${s.full}</span></div><div class="chess-board chess-board-touch" id="ptChessBoard">${Array.from({length:64},(_,j)=>{const r=Math.floor(j/8),c=j%8,rr=chessFlipped?7-r:r,cc=chessFlipped?7-c:c,i=rr*16+cc,p=s.b[i],sel=chessPick===i,legalHere=targets.includes(i),last=chessHistory.length>1&&false;return`<button class="chess-square ${(rr+cc)%2?'dark':'light'} ${sel?'chosen':''} ${legalHere?'legal-target':''} ${legalHere&&p!=='.'?'capture-target':''}" data-i="${i}" aria-label="${files[cc]}${8-rr} ${p==='.'?'boş':p}">${p==='.'?'':glyph[p]}${legalHere&&p==='.'?'<i></i>':''}<small>${cc===0?8-rr:''}${rr===7?files[cc]:''}</small></button>`;}).join('')}</div><div class="chess-actionbar"><button class="boardgame-secondary" id="ptChessFlip">↻ Tahtayı çevir</button><button class="boardgame-secondary" id="ptChessUndo" ${chessHistory.length<2?'disabled':''}>↶ Geri al</button><button class="boardgame-primary" id="ptChessReset">Yeni oyun</button></div><div class="chess-help" id="ptChessHelp">${chessPending?'Terfi edecek taşı seç.':done?status:'Hamle yapmak için kendi taşlarından birine dokun.'}</div></div>`;
    $('#ptChessBoard').addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(!b||done||chessPending||chessBotBusy||s.t!==1)return;const i=+b.dataset.i;if(chessPick<0){if(side(s.b[i])===s.t){chessPick=i;drawChess();}return;}const choices=moves.filter(m=>m[0]===chessPick&&m[1]===i);if(choices.length){if(choices.length>1){chessPending=choices;drawChess();return;}commitChess(choices[0]);}else if(side(s.b[i])===s.t){chessPick=i;drawChess();}else{chessPick=-1;drawChess();}});
    $('#ptChessFlip').onclick=()=>{chessFlipped=!chessFlipped;drawChess();};$('#ptChessUndo').onclick=()=>{if(chessBotTimer)clearTimeout(chessBotTimer);chessBotBusy=false;if(chessHistory.length>1){chessHistory.pop();if(chessHistory.length>1&&chessHistory.at(-1).t===-1)chessHistory.pop();chessPick=-1;drawChess();}};$('#ptChessReset').onclick=resetChess;
    if(chessPending){const help=$('#ptChessHelp');help.innerHTML='Piyon terfisi: '+['q','r','b','n'].map(q=>`<button class="chess-promo" data-promo="${q}">${glyph[s.t===1?q.toUpperCase():q]}</button>`).join('');help.querySelectorAll('[data-promo]').forEach(btn=>btn.onclick=()=>{const m=chessPending.find(x=>x[2]===btn.dataset.promo);commitChess(m);});}
  }
  let chessBotTimer=null, chessBotBusy=false;
  function chessMoveScore(state, move){
    const values={p:100,n:320,b:335,r:500,q:900,k:20000};
    const captured=state.b[move[1]], piece=state.b[move[0]], next=applyMove(state,move);
    let score=(captured==='.'?0:values[captured.toLowerCase()]||0);
    if(move[2]) score+=values[move[2]]-100;
    const row=move[1]>>4,col=move[1]&7;
    score+=(3.5-Math.abs(3.5-col))*3+(3.5-Math.abs(3.5-row))*2;
    if(checked(next,next.t)) score+=45;
    // Avoid moves that allow an immediate high-value capture.
    const replies=legal(next); let danger=0;
    for(const reply of replies){if(reply[1]===move[1]){const v=values[next.b[move[1]].toLowerCase()]||0;danger=Math.max(danger,v-(values[next.b[reply[0]].toLowerCase()]||0));}}
    return score-danger*.45+Math.random()*8;
  }
  function chessBotTurn(){
    const state=chessHistory.at(-1); if(!state||state.t!==-1)return;
    const options=legal(state); if(!options.length){drawChess();return;}
    chessBotBusy=true; chessPick=-1; drawChess();
    const ranked=options.map(m=>({m,score:chessMoveScore(state,m)})).sort((a,b)=>b.score-a.score);
    const chosen=ranked[0].m;
    chessBotTimer=setTimeout(()=>{chessHistory.push(applyMove(chessHistory.at(-1),chosen));chessBotBusy=false;drawChess();},650);
  }
  function commitChess(m){
    if(chessHistory.at(-1).t!==1||chessBotBusy)return;
    chessHistory.push(applyMove(chessHistory.at(-1),m));chessPick=-1;chessPending=null;drawChess();
    if(legal(chessHistory.at(-1)).length) chessBotTurn();
  }

  // OKEY 101-style table layout with real touch-sized tiles and three simple CPU turns.
  const colors=['red','blue','black','yellow'];let okey=null;
  function makeTiles(){const a=[];for(let color=0;color<4;color++)for(let n=1;n<=13;n++)for(let copy=0;copy<2;copy++)a.push({color,n,id:a.length});return a.sort(()=>Math.random()-.5);}
  function sortTiles(a){a.sort((x,y)=>x.color-y.color||x.n-y.n);}
  function beginOkey(){const deck=makeTiles(),hands=[[],[],[],[]];for(let r=0;r<14;r++)for(let p=0;p<4;p++)hands[p].push(deck.pop());hands.forEach(sortTiles);okey={deck,hands,discard:[deck.pop()],selected:-1,phase:'draw',round:1,notice:'Sıra sende. Ortadan taş çek veya son atılan taşı al.',busy:false};drawOkey();}
  function okeyTile(t,idx){return`<button class="okey-tile ${colors[t.color]} ${okey.selected===idx?'picked':''}" data-tile="${idx}" aria-label="${t.n} ${colors[t.color]} taş">${t.n}<small>${['●','◆','▲','■'][t.color]}</small></button>`;}
  function drawOkey(){const s=okey;title.textContent='Okey';panel.innerHTML=`<div class="boardgame-head"><div><span class="boardgame-kicker">KLASİK MASA OYUNU</span><h2>Okey</h2><p>Taş çek, ıstakanı düzenle ve elini tamamla.</p></div><div class="boardgame-level">TUR <b>${s.round}</b></div></div><div class="okey-table okey-touch-table"><div class="okey-opponents">${[1,2,3].map((p)=>`<div class="okey-player"><div class="okey-opponent-top"><span>🤖</span><b>${['','Ali','Ayşe','Can'][p]}</b><small>${s.hands[p].length} taş</small></div><div class="okey-opponent-rack" aria-label="Rakibin kapalı ıstakası">${s.hands[p].map(()=>'<i class="okey-back-tile"></i>').join('')}</div></div>`).join('')}</div><div class="okey-center okey-center-touch"><div><span>SON ATILAN</span><div class="okey-tile ${colors[s.discard.at(-1).color]}">${s.discard.at(-1).n}<small>●</small></div><button class="okey-action" id="ptTakeDiscard" ${s.phase!=='draw'?'disabled':''}>Yerden al</button></div><div class="okey-draw-stack"><span>KAPALI TAŞ</span><button class="okey-pile" id="ptDraw" ${s.phase!=='draw'?'disabled':''}>▰<small>${s.deck.length} · ÇEK</small></button><button class="okey-action" id="ptDraw2" ${s.phase!=='draw'?'disabled':''}>Taş çek</button></div></div><div class="okey-status" id="ptOkeyMsg">${s.notice}</div><div class="okey-rack-wrap"><div class="okey-rack-label"><b>ISTAKAN</b><span>${s.hands[0].length} / 15 taş</span></div><div class="okey-rack okey-rack-touch" id="ptOkeyRack">${s.hands[0].map(okeyTile).join('')}</div></div><div class="okey-actions okey-actions-touch"><button class="boardgame-primary" id="ptDiscard" ${s.phase!=='discard'||s.selected<0?'disabled':''}>Seçili taşı at</button><button class="boardgame-secondary" id="ptSort">Taşları sırala</button><button class="boardgame-secondary" id="ptOkeyNew">Yeni oyun</button></div><p class="boardgame-hint">Rakiplerin kapalı ıstakaları masanın üstünde görünür. Her biri otomatik taş çeker ve taş atar. Taş seçmek için dokun; kendi ıstakanı sağa-sola kaydır. Okey kuralları: aynı renkte seri veya farklı renklerde aynı sayı.</p></div>`;
    $('#ptOkeyRack').addEventListener('click',e=>{const b=e.target.closest('[data-tile]');if(!b)return;s.selected=+b.dataset.tile;s.notice=s.phase==='discard'?'Seçili taşı atabilirsin.':'Önce taş çekmelisin.';drawOkey();});
    const take=fromDiscard=>{if(s.phase!=='draw'||s.busy)return;const t=fromDiscard?s.discard.pop():s.deck.pop();if(!t){s.notice='Taş kalmadı. Yeni oyun başlat.';drawOkey();return;}s.hands[0].push(t);sortTiles(s.hands[0]);s.phase='discard';s.selected=-1;s.notice='Bir taş seç ve “Seçili taşı at” düğmesine bas.';drawOkey();};
    $('#ptTakeDiscard').onclick=()=>take(true);$('#ptDraw').onclick=$('#ptDraw2').onclick=()=>take(false);
    $('#ptDiscard').onclick=()=>{if(s.phase!=='discard'||s.selected<0)return;const t=s.hands[0].splice(s.selected,1)[0];s.discard.push(t);s.selected=-1;s.phase='draw';s.notice='Rakipler oynuyor…';drawOkey();setTimeout(cpuTurns,500);};
    $('#ptSort').onclick=()=>{sortTiles(s.hands[0]);s.selected=-1;drawOkey();};$('#ptOkeyNew').onclick=beginOkey;
  }
  function cpuDiscardIndex(hand){
    // Keep same-colour runs and same-number groups; discard the least connected tile.
    let best=0,bestCost=Infinity;
    hand.forEach((t,i)=>{
      let support=0;
      for(let j=0;j<hand.length;j++){if(i===j)continue;const u=hand[j];
        if(u.color===t.color&&Math.abs(u.n-t.n)<=2)support+=Math.abs(u.n-t.n)===1?4:1;
        if(u.n===t.n&&u.color!==t.color)support+=3;
      }
      const cost=support*10+(t.n===1||t.n===13?1:0)+Math.random()*2;
      if(cost<bestCost){bestCost=cost;best=i;}
    });return best;
  }
  function cpuTurns(){
    const s=okey;if(!s||s.phase!=='draw')return;s.busy=true;
    const order=[1,2,3];let at=0;
    const next=()=>{
      if(!okey||okey!==s)return;
      if(at>=order.length){s.round++;s.busy=false;s.notice='Üç rakip de oynadı. Sıra sende!';drawOkey();return;}
      const p=order[at++],name=['','Ali','Ayşe','Can'][p];
      s.notice=name+' taş çekiyor…';drawOkey();
      setTimeout(()=>{
        if(!s.deck.length){s.busy=false;s.notice='Taşlar bitti. Yeni oyun başlat.';drawOkey();return;}
        s.hands[p].push(s.deck.pop());sortTiles(s.hands[p]);s.notice=name+' ıstakasını düzenliyor…';drawOkey();
        setTimeout(()=>{const ix=cpuDiscardIndex(s.hands[p]);const thrown=s.hands[p].splice(ix,1)[0];s.discard.push(thrown);s.notice=name+' taş attı.';drawOkey();setTimeout(next,420);},520);
      },520);
    };next();
  }

  document.addEventListener('click',e=>{const card=e.target.closest('.game-card[data-game]');if(!card)return;const id=card.dataset.game;if(!['sudoku','memory','chess','okey'].includes(id))return;e.preventDefault();e.stopImmediatePropagation();screen.classList.remove('hidden');document.body.classList.add('game-is-open');if(screen.requestFullscreen&&!document.fullscreenElement)screen.requestFullscreen().catch(()=>{});if(id==='sudoku')startSudoku();if(id==='memory')startMemory();if(id==='chess')resetChess();if(id==='okey')beginOkey();},true);
  $('#backBtn')?.addEventListener('click',()=>{if(memTimer)clearInterval(memTimer);document.body.classList.remove('game-is-open');if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});});
})();
