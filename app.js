
const $ = s => document.querySelector(s);

const playSection = $('#playSection');
const gamePanel = $('#gamePanel');
const gameTitle = $('#gameTitle');

$('#year').textContent = new Date().getFullYear();

$('#themeBtn').addEventListener('click', () => {
  document.body.classList.toggle('light');
});

$('#backBtn').addEventListener('click', () => {
  playSection.classList.add('hidden');
  $('#oyunlar').scrollIntoView({ behavior: 'smooth' });
});

document.querySelectorAll('.game-card').forEach(card => {
  card.addEventListener('click', () => openGame(card.dataset.game));
});

function openGame(name) {
  playSection.classList.remove('hidden');

  const titles = {
    sudoku: 'Sudoku',
    '2048': '2048',
    memory: 'Hafıza Kartları',
    word: 'Kelime Bul'
  };

  gameTitle.textContent = titles[name];

  if (name === 'sudoku') renderSudoku();
  if (name === '2048') render2048();
  if (name === 'memory') renderMemory();
  if (name === 'word') renderWord();

  playSection.scrollIntoView({ behavior: 'smooth' });
}

// SUDOKU

function renderSudoku() {
  const puzzle = [
    [5,3,0,0,7,0,0,0,0],
    [6,0,0,1,9,5,0,0,0],
    [0,9,8,0,0,0,0,6,0],
    [8,0,0,0,6,0,0,0,3],
    [4,0,0,8,0,3,0,0,1],
    [7,0,0,0,2,0,0,0,6],
    [0,6,0,0,0,0,2,8,0],
    [0,0,0,4,1,9,0,0,5],
    [0,0,0,0,8,0,0,7,9]
  ];

  let board = puzzle.map(r => r.slice());
  let selected = -1;

  gamePanel.innerHTML = `
    <div class="game-toolbar">
      <span class="status">Boş hücreleri 1–9 ile doldur.</span>
      <button id="sudokuReset">Yeniden başlat</button>
    </div>
    <div class="sudoku-wrap">
      <div class="sudoku-board" id="sudokuBoard"></div>
      <div class="number-pad">
        ${[1,2,3,4,5,6,7,8,9].map(n =>
          `<button data-n="${n}">${n}</button>`
        ).join('')}
        <button data-n="0">⌫</button>
      </div>
      <p class="feedback" id="sudokuFeedback"></p>
    </div>
  `;

  const draw = () => {
    $('#sudokuBoard').innerHTML = board.flatMap((row, r) =>
      row.map((v, c) => {
        let i = r * 9 + c;
        return `<input class="sudoku-cell ${puzzle[r][c] ? 'fixed' : ''} ${selected === i ? 'selected' : ''}"
          data-i="${i}" value="${v || ''}"
          ${puzzle[r][c] ? 'readonly' : ''}
          inputmode="numeric" maxlength="1">`;
      })
    ).join('');
  };

  draw();

  $('#sudokuBoard').addEventListener('click', e => {
    let cell = e.target.closest('[data-i]');
    if (!cell) return;

    let i = +cell.dataset.i;
    let r = Math.floor(i / 9);
    let c = i % 9;

    if (puzzle[r][c]) return;

    selected = i;
    draw();
  });

  document.querySelectorAll('.number-pad button').forEach(b => {
    b.addEventListener('click', () => {
      if (selected < 0) return;

      let r = Math.floor(selected / 9);
      let c = selected % 9;

      if (!puzzle[r][c]) board[r][c] = +b.dataset.n;

      draw();

      if (board.every((row, ri) =>
        row.every((v, ci) => v !== 0 && validSudoku(board, ri, ci))
      )) {
        $('#sudokuFeedback').textContent =
          'Tebrikler! Bulmacayı tamamladın.';
      }
    });
  });

  $('#sudokuReset').onclick = () => {
    board = puzzle.map(r => r.slice());
    selected = -1;
    draw();
    $('#sudokuFeedback').textContent = '';
  };
}

function validSudoku(b, r, c) {
  let v = b[r][c];
  if (!v) return false;

  for (let i = 0; i < 9; i++) {
    if (i !== c && b[r][i] === v) return false;
    if (i !== r && b[i][c] === v) return false;
  }

  let br = Math.floor(r / 3) * 3;
  let bc = Math.floor(c / 3) * 3;

  for (let y = br; y < br + 3; y++) {
    for (let x = bc; x < bc + 3; x++) {
      if ((y !== r || x !== c) && b[y][x] === v) return false;
    }
  }

  return true;
}

// 2048

let grid2048, score2048;

function render2048() {
  grid2048 = Array(16).fill(0);
  score2048 = 0;

  add2048();
  add2048();

  gamePanel.innerHTML = `
    <div class="game-toolbar">
      <span class="status" id="score2048"></span>
      <button id="reset2048">Yeni oyun</button>
    </div>
    <div class="board2048" id="board2048"></div>
    <p class="feedback" id="feedback2048">
      Aynı sayıları birleştirerek 2048'e ulaş!
    </p>
  `;

  draw2048();

  $('#reset2048').onclick = render2048;
}

function add2048() {
  let empty = grid2048
    .map((v, i) => v ? null : i)
    .filter(v => v !== null);

  if (empty.length) {
    grid2048[empty[Math.floor(Math.random() * empty.length)]] =
      Math.random() < 0.9 ? 2 : 4;
  }
}

function draw2048() {
  $('#board2048').innerHTML = grid2048.map(v =>
    `<div class="tile2048 ${v ? 'v' + v : ''}">${v || ''}</div>`
  ).join('');

  $('#score2048').textContent =
    'Skor: ' + score2048 + ' · Ok tuşları veya kaydırma ile oyna';
}

function move2048(dir) {
  let old = grid2048.join(',');

  for (let line = 0; line < 4; line++) {
    let ids = Array.from({ length: 4 }, (_, i) =>
      dir === 'left' ? line * 4 + i :
      dir === 'right' ? line * 4 + 3 - i :
      dir === 'up' ? i * 4 + line :
      (3 - i) * 4 + line
    );

    let vals = ids.map(i => grid2048[i]).filter(Boolean);

    for (let i = 0; i < vals.length - 1; i++) {
      if (vals[i] === vals[i + 1]) {
        vals[i] *= 2;
        score2048 += vals[i];
        vals.splice(i + 1, 1);
      }
    }

    while (vals.length < 4) vals.push(0);
    ids.forEach((id, i) => grid2048[id] = vals[i]);
  }

  if (old !== grid2048.join(',')) {
    add2048();
    draw2048();

    if (grid2048.includes(2048)) {
      $('#feedback2048').textContent = 'Harika! 2048 taşına ulaştın!';
    }
  }
}

document.addEventListener('keydown', e => {
  if ($('#board2048') && !playSection.classList.contains('hidden')) {
    let d = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down'
    }[e.key];

    if (d) {
      e.preventDefault();
      move2048(d);
    }
  }
});

let touchStart = null;

gamePanel.addEventListener('touchstart', e => {
  touchStart = [
    e.touches[0].clientX,
    e.touches[0].clientY
  ];
}, { passive: true });

gamePanel.addEventListener('touchend', e => {
  if (!touchStart || !$('#board2048')) return;

  let dx = e.changedTouches[0].clientX - touchStart[0];
  let dy = e.changedTouches[0].clientY - touchStart[1];

  if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) {
    touchStart = null;
    return;
  }

  move2048(
    Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up')
  );

  touchStart = null;
}, { passive: true });

// YENİ 10x10 HAFIZA OYUNU

let memoryTimer = null;

function renderMemory() {
  if (memoryTimer) clearInterval(memoryTimer);
  memoryTimer = null;

  const symbols = [
    '◆','●','▲','★','♥','☀','✿','♫','♣','♠',
    '☂','☯','⚽','⚡','☕','♛','♜','♞','✈','🚀',
    '🌙','⭐','🍀','🍎','🍋','🍇','🍉','🍒','🍓','🥝',
    '🐱','🐶','🦊','🐼','🐸','🦁','🐵','🐧','🦋','🐢',
    '🎈','🎁','🎲','🎯','🎸','🎹','🏆','💎','🔔','🌈'
  ];

  let cards = [...symbols, ...symbols];

  // Fisher-Yates karıştırma
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  let first = null;
  let locked = false;
  let matches = 0;
  let moves = 0;
  let seconds = 0;
  let started = false;

  gamePanel.innerHTML = `
    <style>
      .memory-game {
        width: 100%;
        margin: 0 auto;
      }

      .memory-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 12px;
      }

      .memory-stats {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        font-size: 14px;
        font-weight: 700;
      }

      .memory-grid {
        display: grid;
        grid-template-columns: repeat(10, minmax(0, 1fr));
        gap: clamp(2px, 0.7vw, 6px);
        width: min(100%, 560px);
        margin: 12px auto;
      }

      .memory-card {
        aspect-ratio: 1 / 1;
        min-width: 0;
        width: 100%;
        padding: 0;
        border: 1px solid #48536b;
        border-radius: clamp(3px, 0.8vw, 8px);
        background: #252e43;
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(10px, 2.8vw, 25px);
        font-weight: 700;
        cursor: pointer;
        transition: background .15s, transform .15s;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }

      .memory-card:not(.flipped):not(.matched):hover {
        background: #384866;
        transform: scale(.96);
      }

      .memory-card.flipped {
        background: #e7edf9;
        color: #182033;
        border-color: #8da6d5;
      }

      .memory-card.matched {
        background: #167a58;
        color: white;
        border-color: #32c995;
        cursor: default;
        opacity: .85;
      }

      .memory-card:disabled {
        cursor: default;
      }

      .memory-feedback {
        text-align: center;
        font-weight: 700;
        min-height: 25px;
        margin-top: 12px;
      }

      @media (max-width: 400px) {
        .memory-stats {
          font-size: 12px;
          gap: 7px;
        }

        .memory-grid {
          gap: 2px;
        }

        .memory-card {
          border-radius: 3px;
        }
      }
    </style>

    <div class="memory-game">
      <div class="memory-toolbar">
        <div class="memory-stats">
          <span id="memoryMoves">Hamle: 0</span>
          <span id="memoryMatches">Çift: 0/50</span>
          <span id="memoryTime">Süre: 00:00</span>
        </div>

        <button type="button" id="memoryReset">Yeni oyun</button>
      </div>

      <div class="memory-grid" id="memoryGrid">
        ${cards.map((symbol, i) => `
          <button
            type="button"
            class="memory-card"
            data-i="${i}"
            aria-label="Kapalı kart"
          >?</button>
        `).join('')}
      </div>

      <p class="memory-feedback" id="memoryFeedback" aria-live="polite">
        Eşleşen 50 çifti bul!
      </p>
    </div>
  `;

  const grid = $('#memoryGrid');

  function updateStats() {
    $('#memoryMoves').textContent = `Hamle: ${moves}`;
    $('#memoryMatches').textContent = `Çift: ${matches}/50`;

    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;

    $('#memoryTime').textContent =
      `Süre: ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function startTimer() {
    if (started) return;

    started = true;

    memoryTimer = setInterval(() => {
      seconds++;
      updateStats();
    }, 1000);
  }

  grid.addEventListener('click', e => {
    const button = e.target.closest('.memory-card');

    if (!button || locked) return;
    if (button.classList.contains('flipped')) return;
    if (button.classList.contains('matched')) return;

    startTimer();

    const index = Number(button.dataset.i);

    button.textContent = cards[index];
    button.classList.add('flipped');
    button.setAttribute('aria-label', 'Açık kart');

    if (first === null) {
      first = button;
      return;
    }

    moves++;

    const firstIndex = Number(first.dataset.i);

    if (cards[firstIndex] === cards[index]) {
      first.classList.add('matched');
      button.classList.add('matched');

      first.disabled = true;
      button.disabled = true;

      first.setAttribute('aria-label', 'Eşleşen kart');
      button.setAttribute('aria-label', 'Eşleşen kart');

      first = null;
      matches++;

      if (matches === 50) {
        clearInterval(memoryTimer);
        memoryTimer = null;

        $('#memoryFeedback').textContent =
          `Tebrikler! 50 çifti ${moves} hamlede ve ${seconds} saniyede buldun!`;
      } else {
        $('#memoryFeedback').textContent = 'Güzel! Bir çift daha buldun.';
      }

    } else {
      const previous = first;

      locked = true;

      $('#memoryFeedback').textContent = 'Eşleşmedi, tekrar dene.';

      setTimeout(() => {
        previous.textContent = '?';
        button.textContent = '?';

        previous.classList.remove('flipped');
        button.classList.remove('flipped');

        previous.setAttribute('aria-label', 'Kapalı kart');
        button.setAttribute('aria-label', 'Kapalı kart');

        first = null;
        locked = false;
      }, 700);
    }

    updateStats();
  });

  $('#memoryReset').onclick = renderMemory;
}

// KELİME BUL

const words = [
  'BULMACA',
  'ZEKA',
  'DÜŞÜNCE',
  'MERAK',
  'OYUN',
  'BEYİN',
  'MANTIK',
  'HAFIZA'
];

function renderWord() {
  let answer = words[Math.floor(Math.random() * words.length)];

  let scrambled = answer
    .split('')
    .sort(() => Math.random() - 0.5)
    .join(' ');

  gamePanel.innerHTML = `
    <div class="word-box">
      <div class="status">Karışık harfleri çöz ve kelimeyi bul.</div>
      <div class="word-letters">${scrambled}</div>

      <input id="wordInput"
        placeholder="Cevabını yaz"
        autocomplete="off"
        maxlength="12">

      <div>
        <button class="action-btn" id="wordCheck" style="margin-top:12px">
          Kontrol et
        </button>

        <button class="action-btn" id="wordNew" style="margin-top:12px">
          Yeni kelime
        </button>
      </div>

      <p class="feedback" id="wordFeedback" aria-live="polite"></p>
    </div>
  `;

  $('#wordCheck').onclick = () => {
    $('#wordFeedback').textContent =
      $('#wordInput').value.trim().toLocaleUpperCase('tr-TR') === answer
        ? 'Doğru! Harika iş.'
        : 'Tekrar dene, yapabilirsin.';
  };

  $('#wordNew').onclick = renderWord;

  $('#wordInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('#wordCheck').click();
  });
}
