(() => {
  "use strict";

  const section = document.querySelector('#oyunlar');
  const grid = section?.querySelector('.game-grid');
  if (!section || !grid) return;

  const categoryInfo = {
    zeka: { title: '🧠 Zekâ ve Mantık', desc: 'Düşün, çöz ve zihnini çalıştır.' },
    arcade: { title: '⚡ Arcade Klasikleri', desc: 'Kısa, hızlı ve bol aksiyonlu oyunlar.' },
    race: { title: '🏎️ Yarış ve Hız', desc: 'Reflekslerini konuştur, rekorunu kır.' },
    action: { title: '🚀 Aksiyon ve Macera', desc: 'Hareketli mücadelelere katıl.' },
    skill: { title: '🎯 Beceri ve Eğlence', desc: 'Zamanlama ve becerini test et.' },
    social: { title: '⚔️ Çok Oyunculu', desc: 'Arkadaşlarına meydan oku.' },
    other: { title: '✨ Diğer Oyunlar', desc: 'Keşfedilecek daha fazla oyun.' }
  };

  const arcadeGames = [
    ['snake', 'Neon Yılan', '🐍', 'Yemleri topla, büyü ve kendine çarpma.'],
    ['brick', 'Tuğla Kırıcı', '🧱', 'Raketinle topu sektir, bütün tuğlaları kır.'],
    ['reflex', 'Refleks Testi', '⚡', 'Işık yeşile döndüğü anda dokun.'],
    ['drift', 'Neon Drift', '🏎️', 'Neon pistte engellerden kaç.'],
    ['galaxy', 'Galaksi Avcısı', '🚀', 'Meteorları parçala, uzay gemini koru.'],
    ['matrix', 'Refleks Matrisi', '🧠', 'Yanan karelerin sırasını aklında tut.']
  ];

  // Eski tek parça Arcade tanıtım kartını, oynanabilir ayrı kartlarla değiştir.
  grid.querySelector('.game-arcade')?.remove();
  arcadeGames.forEach(([id, title, icon, desc]) => {
    if (grid.querySelector(`[data-arcade-id="${id}"]`)) return;
    const a = document.createElement('a');
    a.className = 'game-card game-arcade-item';
    a.href = `oyunlar.html?game=${encodeURIComponent(id)}`;
    a.dataset.arcadeId = id;
    a.dataset.category = 'arcade';
    a.innerHTML = `<span class="game-ribbon">ARCADE</span><span class="game-illustration">${icon}</span><span class="game-card-title">${title}</span><span class="game-card-desc">${desc}</span><span class="game-play">Hemen oyna <b>↗</b></span>`;
    grid.appendChild(a);
  });

  const categoryById = {
    sudoku: 'zeka', '2048': 'zeka', memory: 'zeka', word: 'zeka',
    minesweeper: 'zeka', nonogram: 'zeka', chess: 'zeka',
    neonracer: 'race', traffic: 'race', drift: 'race',
    tetris: 'arcade', bubbles: 'skill', space: 'action', stack: 'skill',
    duel: 'social'
  };

  const filters = document.createElement('div');
  filters.className = 'pt-game-tools';
  filters.innerHTML = `
    <div class="pt-category-filters" aria-label="Oyun kategorileri">
      <button type="button" class="pt-filter active" data-filter="all">🎮 Tüm oyunlar</button>
      <button type="button" class="pt-filter" data-filter="zeka">🧠 Zekâ</button>
      <button type="button" class="pt-filter" data-filter="arcade">⚡ Arcade</button>
      <button type="button" class="pt-filter" data-filter="race">🏎️ Yarış</button>
      <button type="button" class="pt-filter" data-filter="action">🚀 Aksiyon</button>
      <button type="button" class="pt-filter" data-filter="skill">🎯 Beceri</button>
      <button type="button" class="pt-filter" data-filter="social">⚔️ Çok oyunculu</button>
    </div>
    <label class="pt-search-wrap"><span>⌕</span><input type="search" class="pt-game-search" placeholder="Oyun ara..." aria-label="Oyun ara"></label>
  `;
  section.querySelector('.section-heading')?.insertAdjacentElement('afterend', filters);

  const cards = [...grid.querySelectorAll('.game-card')];
  cards.forEach(card => {
    const id = card.dataset.game;
    const href = card.getAttribute('href') || '';
    let category = card.dataset.category || (id ? categoryById[id] : '');
    if (card.dataset.arcadeId || href.includes('oyunlar.html')) category = 'arcade';
    if (href.includes('duello')) category = 'social';
    card.dataset.category = category || 'other';
    card.dataset.search = card.textContent.toLocaleLowerCase('tr-TR');
  });

  // Tek bir uzun liste yerine her kategori kendi başlığı ve kart ızgarasıyla görünür.
  const groups = new Map();
  Object.keys(categoryInfo).forEach(key => groups.set(key, []));
  cards.forEach(card => (groups.get(card.dataset.category) || groups.get('other')).push(card));
  grid.innerHTML = '';
  Object.entries(categoryInfo).forEach(([key, info]) => {
    const items = groups.get(key) || [];
    if (!items.length) return;
    const block = document.createElement('section');
    block.className = 'pt-category-block';
    block.dataset.group = key;
    const heading = document.createElement('div');
    heading.className = 'pt-category-heading';
    heading.innerHTML = `<div><h3>${info.title}</h3><p>${info.desc}</p></div><span>${items.length} oyun</span>`;
    const inner = document.createElement('div');
    inner.className = 'pt-category-grid';
    items.forEach(card => inner.appendChild(card));
    block.append(heading, inner);
    grid.appendChild(block);
  });

  let active = 'all';
  const search = filters.querySelector('.pt-game-search');
  function applyFilters() {
    const query = search.value.trim().toLocaleLowerCase('tr-TR');
    grid.querySelectorAll('.game-card').forEach(card => {
      card.hidden = !(active === 'all' || card.dataset.category === active) || !card.dataset.search.includes(query);
    });
    grid.querySelectorAll('.pt-category-block').forEach(block => {
      block.hidden = ![...block.querySelectorAll('.game-card')].some(card => !card.hidden);
    });
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    active = button.dataset.filter;
    filters.querySelectorAll('.pt-filter').forEach(item => item.classList.toggle('active', item === button));
    applyFilters();
  });
  search.addEventListener('input', applyFilters);

  // Oyun ekranına ortak ses anahtarı.
  const playTop = document.querySelector('.play-top');
  if (playTop && !document.querySelector('#ptSoundToggle')) {
    const sound = document.createElement('button');
    sound.id = 'ptSoundToggle';
    sound.className = 'pt-sound-toggle';
    sound.type = 'button';
    sound.textContent = '🔊 Ses açık';
    sound.setAttribute('aria-pressed', 'true');
    playTop.appendChild(sound);
    const fullscreen = document.createElement('button');
    fullscreen.id = 'ptFullscreenToggle';
    fullscreen.className = 'pt-sound-toggle';
    fullscreen.type = 'button';
    fullscreen.textContent = '⛶ Tam ekran';
    fullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) document.querySelector('#playSection')?.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });
    playTop.appendChild(fullscreen);
    let soundOn = true;
    let audio;
    let lastTone = 0;
    function playTone(freq = 520, duration = .055) {
      if (!soundOn) return;
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = freq;
        gain.gain.setValueAtTime(.035, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
        oscillator.connect(gain); gain.connect(audio.destination);
        oscillator.start(); oscillator.stop(audio.currentTime + duration);
      } catch (_) {}
    }
    sound.addEventListener('click', () => {
      soundOn = !soundOn;
      sound.textContent = soundOn ? '🔊 Ses açık' : '🔇 Ses kapalı';
      sound.setAttribute('aria-pressed', String(soundOn));
      if (soundOn) playTone(660);
    });
    document.addEventListener('pointerdown', event => {
      if (!document.body.classList.contains('game-is-open')) return;
      if (event.target.closest('#ptSoundToggle, #backBtn')) return;
      const now = performance.now();
      if (now - lastTone < 65) return;
      lastTone = now;
      playTone(460 + Math.random() * 180, .045);
    }, { passive: true });
    document.addEventListener('keydown', event => {
      if (!document.body.classList.contains('game-is-open') || event.repeat) return;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Enter','w','a','s','d'].includes(event.key)) playTone(500, .04);
    });
  }

  // Ana sayfadaki oyunlar açıldığında görünümü tam ekran kapla; destekleniyorsa tarayıcı tam ekranını da iste.
  document.addEventListener('click', event => {
    const card = event.target.closest('#oyunlar .game-card[data-game]');
    if (!card) return;
    const play = document.querySelector('#playSection');
    if (play?.requestFullscreen && !document.fullscreenElement) {
      play.requestFullscreen().catch(() => {});
    }
  }, true);

  const playSection = document.querySelector('#playSection');
  const observer = new MutationObserver(() => {
    const opened = playSection && !playSection.classList.contains('hidden');
    document.body.classList.toggle('game-is-open', !!opened);
  });
  document.addEventListener('click', event => {
    if (event.target.closest('#backBtn') && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, true);
  if (playSection) observer.observe(playSection, { attributes: true, attributeFilter: ['class'] });

  const themeButton = document.querySelector('#themeBtn');
  if (themeButton) {
    const update = () => themeButton.textContent = document.body.classList.contains('light') ? '🌙' : '☀️';
    update();
    themeButton.addEventListener('click', () => setTimeout(update, 0));
  }
})();
