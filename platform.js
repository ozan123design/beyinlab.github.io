(() => {
  "use strict";
  const section = document.querySelector('#oyunlar');
  const grid = section?.querySelector('.game-grid');
  if (!section || !grid) return;

  const categories = {
    zeka: ['🧠 Zekâ ve Mantık', 'Bulmacalar, sayılar ve strateji.'],
    arcade: ['⚡ Arcade', 'Hızlı, eğlenceli ve refleks odaklı oyunlar.'],
    race: ['🏁 Yarış', 'Direksiyon başına geç ve rekor kır.'],
    skill: ['🎯 Beceri', 'Zamanlama ve el becerisi.'],
    board: ['♟️ Klasik Masa Oyunları', 'Satranç ve taş oyunları.'],
    social: ['👥 Çok Oyunculu', 'Arkadaşlarınla mücadele et.'],
    other: ['✨ Diğer Oyunlar', 'Yeni keşifler seni bekliyor.']
  };
  const arcade = [
    ['snake','Neon Yılan','🐍','Yemleri topla, büyü ve kendine çarpma.'],
    ['brick','Tuğla Kırıcı','🧱','Topu sektir, tuğlaları temizle.'],
    ['reflex','Refleks Testi','⚡','Doğru anda dokun ve hızını ölç.'],
    ['matrix','Refleks Matrisi','🧠','Işık sırasını hatırla ve tekrar et.'],
    ['tetris','Blok Ustası','🧩','Blokları yerleştir, satırları tamamla.'],
    ['bubbles','Balon Patlatma','🫧','Aynı renkteki balonları eşleştir.']
  ];
  grid.querySelector('.game-arcade')?.remove();
  arcade.forEach(([id,title,emoji,desc]) => {
    if (grid.querySelector(`[data-arcade-id="${id}"]`)) return;
    const card=document.createElement('a'); card.href=`oyunlar.html?game=${encodeURIComponent(id)}`; card.className='game-card game-arcade-item';
    card.dataset.arcadeId=id; card.dataset.category='arcade';
    card.innerHTML=`<span class="game-ribbon">ARCADE</span><span class="game-illustration">${emoji}</span><span class="game-card-title">${title}</span><span class="game-card-desc">${desc}</span><span class="game-play">Hemen oyna <b>↗</b></span>`;
    grid.appendChild(card);
  });
  const boardGames = [
    ['chess','Satranç','♟️','İki kişilik klasik satranç.','board'],
    ['okey','Okey','🀄','Taşlarını diz, serini tamamla.','board']
  ];
  boardGames.forEach(([id,title,emoji,desc,cat])=>{
    if(grid.querySelector(`[data-game="${id}"]`)) return;
    const card=document.createElement('button'); card.type='button'; card.className='game-card'; card.dataset.game=id; card.dataset.category=cat;
    card.innerHTML=`<span class="game-ribbon">YENİ</span><span class="game-illustration">${emoji}</span><span class="game-card-title">${title}</span><span class="game-card-desc">${desc}</span><span class="game-play">Oyna <b>↗</b></span>`;
    grid.appendChild(card);
  });
  const categoryById={sudoku:'zeka','2048':'zeka',memory:'zeka',word:'zeka',minesweeper:'zeka',nonogram:'zeka',chess:'board',okey:'board',snake:'arcade',brick:'arcade',reflex:'arcade',matrix:'arcade',tetris:'arcade',bubbles:'arcade',traffic:'race',drift:'race',stack:'skill',duel:'social'};
  const cards=[...grid.querySelectorAll('.game-card')];
  cards.forEach(card=>{const id=card.dataset.game; const href=card.getAttribute('href')||''; const raw=card.dataset.category||card.dataset.cat||''; card.dataset.category=raw==='masa'?'board':(raw||categoryById[id]||(href.includes('duello')?'social':'other')); card.dataset.search=card.textContent.toLocaleLowerCase('tr-TR');});

  // Üretilen kartlara kategoriye uygun, hafif SVG oyun illüstrasyonu ekle.
  function makeGameArtwork(category, id) {
    const commonStart='<svg viewBox="0 0 400 180" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice">';
    const art={
      zeka:`<rect width="400" height="180" fill="#202b3a"/><rect x="128" y="19" width="144" height="142" rx="18" fill="#293b50" stroke="#647f9d" stroke-width="3"/><path d="M176 19v142M224 19v142M128 66h144M128 113h144" stroke="#7893ad" stroke-width="3"/><g fill="#e5aa68"><circle cx="152" cy="43" r="10"/><circle cx="248" cy="43" r="10"/><circle cx="200" cy="90" r="10"/><circle cx="152" cy="137" r="10"/></g><g fill="#9db9d2"><circle cx="200" cy="43" r="7"/><circle cx="248" cy="90" r="7"/><circle cx="152" cy="90" r="7"/></g>`,
      arcade:`<rect width="400" height="180" fill="#242a35"/><g stroke="#f0b36f" stroke-width="2"><rect x="74" y="28" width="70" height="22" rx="6" fill="#a96843"/><rect x="154" y="28" width="70" height="22" rx="6" fill="#657e9e"/><rect x="234" y="28" width="70" height="22" rx="6" fill="#a96843"/><rect x="114" y="58" width="70" height="22" rx="6" fill="#657e9e"/><rect x="194" y="58" width="70" height="22" rx="6" fill="#a96843"/></g><circle cx="204" cy="112" r="10" fill="#f3e6d2"/><path d="M148 148h104" stroke="#e5aa68" stroke-width="13" stroke-linecap="round"/>`,
      race:`<rect width="400" height="180" fill="#26313a"/><path d="M0 24h400M0 156h400" stroke="#71808c" stroke-width="3"/><path d="M0 90h400" stroke="#e7e0d3" stroke-width="4" stroke-dasharray="25 20"/><g transform="translate(125 51)"><path d="M15 54 31 24q7-13 22-13h55q15 0 24 14l17 29 14 8v28H0V65z" fill="#c47d49" stroke="#f0c08e" stroke-width="4"/><path d="M53 17h54l17 25H39z" fill="#9fb8c9"/><circle cx="35" cy="91" r="14" fill="#171d24" stroke="#cbd2d7" stroke-width="5"/><circle cx="140" cy="91" r="14" fill="#171d24" stroke="#cbd2d7" stroke-width="5"/></g>`,
      skill:`<rect width="400" height="180" fill="#25323a"/><circle cx="200" cy="90" r="65" fill="none" stroke="#6e8991" stroke-width="12"/><circle cx="200" cy="90" r="43" fill="none" stroke="#c18b5d" stroke-width="12"/><circle cx="200" cy="90" r="20" fill="#e7b477"/><path d="m200 90 65-48" stroke="#f2e4cf" stroke-width="7" stroke-linecap="round"/><path d="m252 37 20 1-7 19" fill="none" stroke="#f2e4cf" stroke-width="7" stroke-linecap="round"/>`,
      board:`<rect width="400" height="180" fill="#2b2927"/><g transform="translate(128 18)"><rect width="144" height="144" rx="9" fill="#b98b61"/><path d="M0 0h36v36H0zm72 0h36v36H72zM36 36h36v36H36zm108 0h-36v36h36zM0 72h36v36H0zm72 0h36v36H72zM36 108h36v36H36zm108 0h-36v36h36z" fill="#e7d7bd"/><text x="72" y="104" text-anchor="middle" font-size="75" fill="#26313a">♞</text></g>`,
      social:`<rect width="400" height="180" fill="#29313b"/><circle cx="160" cy="65" r="28" fill="#d7a36e"/><circle cx="240" cy="65" r="28" fill="#8ca8bb"/><path d="M104 151q4-52 56-52t56 52" fill="#b8794e"/><path d="M184 151q4-52 56-52t56 52" fill="#68869e"/><path d="M190 57h20" stroke="#f1e5d4" stroke-width="6" stroke-linecap="round"/>`,
      other:`<rect width="400" height="180" fill="#282f37"/><path d="m200 22 18 43 47 5-35 32 10 47-40-24-40 24 10-47-35-32 47-5z" fill="#d69b61" stroke="#f1d4ad" stroke-width="4"/><circle cx="200" cy="90" r="14" fill="#fff0d8"/>`
    };
    const inner=art[category]||art.other;
    return `<div class="game-art-box game-art-generated">${commonStart}${inner}</svg></div>`;
  }
  cards.forEach(card=>{
    if(!card.querySelector('.game-art-box')){
      const art=makeGameArtwork(card.dataset.category,card.dataset.game||card.dataset.arcadeId||'');
      card.insertAdjacentHTML('afterbegin',art);
    }
  });

  const groups=new Map(Object.keys(categories).map(k=>[k,[]]));
  cards.forEach(card=>(groups.get(card.dataset.category)||groups.get('other')).push(card));
  grid.innerHTML='';
  Object.entries(categories).forEach(([key,info])=>{const items=groups.get(key); if(!items.length)return; const block=document.createElement('section'); block.className='pt-category-block'; block.dataset.group=key; block.innerHTML=`<div class="pt-category-heading"><div><h3>${info[0]}</h3><p>${info[1]}</p></div><span>${items.length} oyun</span></div><div class="pt-category-grid"></div>`; const inner=block.querySelector('.pt-category-grid'); items.forEach(c=>inner.appendChild(c)); grid.appendChild(block);});

  const tools=document.createElement('div'); tools.className='pt-game-tools';
  tools.innerHTML=`<div class="pt-category-filters" aria-label="Oyun kategorileri">${[['all','Tümü'],...Object.entries(categories).map(([k,v])=>[k,v[0]])].map(([k,v])=>`<button type="button" class="pt-filter ${k==='all'?'active':''}" data-filter="${k}">${v}</button>`).join('')}</div><label class="pt-search-wrap"><span>⌕</span><input class="pt-game-search" type="search" placeholder="Oyun ara..." aria-label="Oyun ara"></label>`;
  section.querySelector('.section-heading')?.insertAdjacentElement('afterend',tools);
  let active='all'; const search=tools.querySelector('input');
  function apply(){const q=search.value.trim().toLocaleLowerCase('tr-TR'); grid.querySelectorAll('.game-card').forEach(c=>c.hidden=!(active==='all'||c.dataset.category===active)||!c.textContent.toLocaleLowerCase('tr-TR').includes(q)); grid.querySelectorAll('.pt-category-block').forEach(b=>b.hidden=!b.querySelector('.game-card:not([hidden])'));}
  tools.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;active=b.dataset.filter;tools.querySelectorAll('.pt-filter').forEach(x=>x.classList.toggle('active',x===b));apply();}); search.addEventListener('input',apply);

  // Kategori kısayolları profil/giriş alanının hemen yanında görünür.
  const header=document.querySelector('.topbar');
  if(header&&!header.querySelector('.pt-header-cats')){const nav=document.createElement('nav');nav.className='pt-header-cats';nav.setAttribute('aria-label','Hızlı kategoriler');nav.innerHTML=`<a href="#oyunlar" data-jump="all">Tümü</a><a href="#oyunlar" data-jump="arcade">Arcade</a><a href="#oyunlar" data-jump="zeka">Zekâ</a><a href="#oyunlar" data-jump="race">Yarış</a><a href="#oyunlar" data-jump="board">Masa oyunları</a>`;header.querySelector('.top-actions')?.insertAdjacentElement('afterend',nav);nav.addEventListener('click',e=>{const a=e.target.closest('[data-jump]');if(!a)return;const b=tools.querySelector(`[data-filter="${a.dataset.jump}"]`);b?.click();});}
  // Ortak ses anahtarı.
  const top=document.querySelector('.play-top');
  if(top&&!document.querySelector('#ptSoundToggle')){const b=document.createElement('button');b.id='ptSoundToggle';b.className='pt-sound-toggle';b.type='button';b.textContent='🔊 Ses açık';b.setAttribute('aria-pressed','true');top.appendChild(b);let enabled=true,ctx;window.ptPlayTone=(f=520,d=.07)=>{if(!enabled)return;try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.setValueAtTime(.035,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+d);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+d);}catch(_){}};b.addEventListener('click',()=>{enabled=!enabled;b.textContent=enabled?'🔊 Ses açık':'🔇 Ses kapalı';b.setAttribute('aria-pressed',String(enabled));if(enabled)window.ptPlayTone(660);});}
  const play=document.querySelector('#playSection'); if(play){const obs=new MutationObserver(()=>document.body.classList.toggle('game-is-open',!play.classList.contains('hidden')));obs.observe(play,{attributes:true,attributeFilter:['class']});}
})();
