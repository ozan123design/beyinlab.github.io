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
  cards.forEach(card=>{const id=card.dataset.game; const href=card.getAttribute('href')||''; card.dataset.category=card.dataset.category||categoryById[id]||(href.includes('duello')?'social':'other'); card.dataset.search=card.textContent.toLocaleLowerCase('tr-TR');});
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
