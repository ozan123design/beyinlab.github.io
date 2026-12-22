
const $ = (selector) => document.querySelector(selector);

const playSection = $("#playSection");
const gamePanel = $("#gamePanel");
const gameTitle = $("#gameTitle");

let currentGame = null;
let gameCompleted = false;
let gameTimer = null;
let memoryTimer = null;
let memoryFlipTimeout = null;
let touchStart = null;
// Ana sayfada oyuna girilen konumu koru.
let homeScrollPosition = 0;

// Sayfa başlangıcı
const yearElement = $("#year");
if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}

// Tema
const themeButton = $("#themeBtn");

if (themeButton) {
  themeButton.addEventListener("click", () => {
    document.body.classList.toggle("light");
  });
}

// Oyuna geri dön
const backButton = $("#backBtn");

if (backButton) {
  backButton.addEventListener("click", () => {
    stopGameTimer();
    if (playSection) playSection.classList.add("hidden");
    document.body.classList.remove("game-is-open");
    // Tam ekran kapatılırken ana sayfanın eski kaydırma konumuna dön.
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    requestAnimationFrame(() => window.scrollTo({ top: homeScrollPosition, behavior: "instant" }));
  });
}

// Oyun kartları
document.querySelectorAll(".game-card[data-game]").forEach((card) => {
  card.addEventListener("click", () => {
    openGame(card.dataset.game);
  });
});

// Bütün zamanlayıcıları durdur
function stopGameTimer() {
  if (gameTimer) {
    clearInterval(gameTimer);
    gameTimer = null;
  }

  if (memoryTimer) {
    clearInterval(memoryTimer);
    memoryTimer = null;
  }

  if (memoryFlipTimeout) {
    clearTimeout(memoryFlipTimeout);
    memoryFlipTimeout = null;
  }

  touchStart = null;
}

// Oyun tamamlandı
function completeGame(message) {
  if (gameCompleted) return;

  gameCompleted = true;
  stopGameTimer();

  const feedback = $("#gameFeedback");

  if (feedback) {
    feedback.textContent = message;
  }

  // Her tamamlanan oyun için benzersiz kimlik
  const completionId =
    currentGame + "-" + Date.now() + "-" +
    Math.random().toString(36).slice(2);

  // XP sistemine oyun tamamlandı bilgisini gönder
  document.dispatchEvent(
    new CustomEvent("playtroop:game-complete", {
      detail: {
        game: currentGame,
        xp: 10,
        completionId: completionId
      }
    })
  );
}

// Oyun aç
function openGame(name) {
  homeScrollPosition = window.scrollY || window.pageYOffset || 0;
  stopGameTimer();

  const titles = {
    sudoku: "Mini Sudoku",
    "2048": "2048",
    memory: "Hafıza Kartları",
    word: "Kelime Bul"
  };

  if (!titles[name]) return;

  currentGame = name;
  gameCompleted = false;

  playSection.classList.remove("hidden");
  document.body.classList.add("game-is-open");
  if (playSection.requestFullscreen && !document.fullscreenElement) playSection.requestFullscreen().catch(() => {});
  gameTitle.textContent = titles[name];

  if (name === "sudoku") renderSudoku();
  if (name === "2048") render2048();
  if (name === "memory") renderMemory();
  if (name === "word") renderWord();

  window.scrollTo({ top: 0, behavior: "instant" });
}

// =====================================================
// SUDOKU
// =====================================================

const sudokuPuzzle = [
  [5, 3, 0, 0, 7, 0, 0, 0, 0],
  [6, 0, 0, 1, 9, 5, 0, 0, 0],
  [0, 9, 8, 0, 0, 0, 0, 6, 0],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 0, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [0, 6, 0, 0, 0, 0, 2, 8, 0],
  [0, 0, 0, 4, 1, 9, 0, 0, 5],
  [0, 0, 0, 0, 8, 0, 0, 7, 9]
];

let sudokuBoard = [];
let sudokuSelected = -1;

function renderSudoku() {
  sudokuBoard = sudokuPuzzle.map(row => row.slice());
  sudokuSelected = -1;

  gamePanel.innerHTML = `
    <div class="game-toolbar">
      <span class="status">Boş hücreleri 1–9 arasında doldur.</span>
      <button type="button" id="sudokuReset">Yeniden başlat</button>
    </div>

    <div class="sudoku-wrap">
      <div class="sudoku-board" id="sudokuBoard"></div>

      <div class="number-pad">
        ${[1,2,3,4,5,6,7,8,9].map(n =>
          `<button type="button" data-number="${n}">${n}</button>`
        ).join("")}

        <button type="button" data-number="0">⌫</button>
      </div>

      <p class="feedback" id="gameFeedback" aria-live="polite">
        Bir hücre seç ve sayı gir.
      </p>
    </div>
  `;

  drawSudoku();

  $("#sudokuBoard").addEventListener("click", (event) => {
    const cell = event.target.closest("[data-index]");
    if (!cell || gameCompleted) return;

    const index = Number(cell.dataset.index);
    const row = Math.floor(index / 9);
    const col = index % 9;

    if (sudokuPuzzle[row][col] !== 0) return;

    sudokuSelected = index;
    drawSudoku();
  });

  $(".number-pad").addEventListener("click", (event) => {
    const button = event.target.closest("[data-number]");

    if (!button || sudokuSelected < 0 || gameCompleted) return;

    const number = Number(button.dataset.number);
    const row = Math.floor(sudokuSelected / 9);
    const col = sudokuSelected % 9;

    sudokuBoard[row][col] = number;

    drawSudoku();

    if (isSudokuSolved()) {
      completeGame("Tebrikler! Sudoku'yu tamamladın. +10 XP kazandın!");
    } else if (sudokuBoard.flat().every(value => value !== 0)) {
      $("#gameFeedback").textContent =
        "Bazı sayılar hatalı. Kontrol edip tekrar dene.";
    } else {
      $("#gameFeedback").textContent = "Devam et, doğru yoldasın!";
    }
  });

  $("#sudokuReset").addEventListener("click", renderSudoku);
}

function drawSudoku() {
  const board = $("#sudokuBoard");
  if (!board) return;

  board.innerHTML = sudokuBoard.map((row, r) =>
    row.map((value, c) => {
      const index = r * 9 + c;
      const fixed = sudokuPuzzle[r][c] !== 0;
      const selected = sudokuSelected === index;

      return `
        <button
          type="button"
          class="sudoku-cell ${fixed ? "fixed" : ""} ${selected ? "selected" : ""}"
          data-index="${index}"
          ${fixed ? "disabled" : ""}
          aria-label="${r + 1}. satır ${c + 1}. sütun"
        >${value || ""}</button>
      `;
    }).join("")
  ).join("");
}

function isSudokuSolved() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const value = sudokuBoard[r][c];

      if (!value) return false;

      for (let i = 0; i < 9; i++) {
        if (i !== c && sudokuBoard[r][i] === value) return false;
        if (i !== r && sudokuBoard[i][c] === value) return false;
      }

      const startRow = Math.floor(r / 3) * 3;
      const startCol = Math.floor(c / 3) * 3;

      for (let y = startRow; y < startRow + 3; y++) {
        for (let x = startCol; x < startCol + 3; x++) {
          if ((y !== r || x !== c) && sudokuBoard[y][x] === value) {
            return false;
          }
        }
      }
    }
  }

  return true;
}

// Sudoku klavye kontrolü
document.addEventListener("keydown", (event) => {
  if (
    currentGame !== "sudoku" ||
    playSection.classList.contains("hidden")
  ) return;

  if (event.target.matches("input, textarea")) return;

  if (event.key >= "1" && event.key <= "9") {
    const button = document.querySelector(
      `.number-pad [data-number="${event.key}"]`
    );

    if (button) button.click();
  }

  if (event.key === "Backspace" || event.key === "Delete") {
    const button = $('.number-pad [data-number="0"]');
    if (button) button.click();
  }
});

// =====================================================
// 2048
// =====================================================

let grid2048 = [];
let score2048 = 0;
let best2048 = 0;
let gameOver2048 = false;

function render2048() {
  grid2048 = Array(16).fill(0);
  score2048 = 0;
  gameOver2048 = false;

  try {
    best2048 = Number(
      localStorage.getItem("playtroop_2048_best")
    ) || 0;
  } catch {
    best2048 = 0;
  }

  add2048();
  add2048();

  gamePanel.innerHTML = `
    <div class="game-toolbar">
      <div class="game-scores">
        <span>Skor: <b id="score2048">0</b></span>
        <span>Rekor: <b id="best2048">${best2048}</b></span>
      </div>

      <button type="button" id="reset2048">Yeni oyun</button>
    </div>

    <div class="board2048" id="board2048" aria-label="2048 oyun alanı"></div>

    <p class="feedback" id="gameFeedback" aria-live="polite">
      Aynı sayıları birleştirerek 2048'e ulaş!
    </p>

    <div class="game-controls">
      <button type="button" data-direction="left" aria-label="Sola">←</button>

      <div>
        <button type="button" data-direction="up" aria-label="Yukarı">↑</button>
        <button type="button" data-direction="down" aria-label="Aşağı">↓</button>
      </div>

      <button type="button" data-direction="right" aria-label="Sağa">→</button>
    </div>
  `;

  draw2048();

  $("#reset2048").addEventListener("click", render2048);

  $(".game-controls").addEventListener("click", (event) => {
    const button = event.target.closest("[data-direction]");
    if (button) move2048(button.dataset.direction);
  });

  const board = $("#board2048");

  board.addEventListener("touchstart", (event) => {
    const touch = event.touches[0];

    touchStart = {
      x: touch.clientX,
      y: touch.clientY
    };
  }, { passive: true });

  board.addEventListener("touchend", (event) => {
    if (!touchStart) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;

    touchStart = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      move2048(dx > 0 ? "right" : "left");
    } else {
      move2048(dy > 0 ? "down" : "up");
    }
  }, { passive: true });
}

function add2048() {
  const empty = grid2048
    .map((value, index) => value === 0 ? index : -1)
    .filter(index => index !== -1);

  if (!empty.length) return;

  const index = empty[Math.floor(Math.random() * empty.length)];

  grid2048[index] = Math.random() < 0.9 ? 2 : 4;
}

function draw2048() {
  const board = $("#board2048");
  if (!board) return;

  board.innerHTML = grid2048.map(value => `
    <div class="tile2048 ${value ? "v" + value : ""}">
      ${value || ""}
    </div>
  `).join("");

  $("#score2048").textContent = score2048;
  $("#best2048").textContent = best2048;
}

function move2048(direction) {
  if (gameOver2048 || gameCompleted) return;

  const previous = grid2048.slice();
  let gained = 0;

  for (let line = 0; line < 4; line++) {
    const indexes = Array.from({ length: 4 }, (_, i) => {
      if (direction === "left") return line * 4 + i;
      if (direction === "right") return line * 4 + 3 - i;
      if (direction === "up") return i * 4 + line;
      return (3 - i) * 4 + line;
    });

    let values = indexes
      .map(index => grid2048[index])
      .filter(Boolean);

    for (let i = 0; i < values.length - 1; i++) {
      if (values[i] === values[i + 1]) {
        values[i] *= 2;
        gained += values[i];
        values.splice(i + 1, 1);
      }
    }

    while (values.length < 4) values.push(0);

    indexes.forEach((index, i) => {
      grid2048[index] = values[i];
    });
  }

  if (previous.join(",") === grid2048.join(",")) return;

  score2048 += gained;

  if (score2048 > best2048) {
    best2048 = score2048;

    try {
      localStorage.setItem(
        "playtroop_2048_best",
        String(best2048)
      );
    } catch {}
  }

  add2048();
  draw2048();

  if (grid2048.includes(2048)) {
    gameOver2048 = true;
    completeGame("Muhteşem! 2048'e ulaştın. +10 XP kazandın!");
    return;
  }

  if (!canMove2048()) {
    gameOver2048 = true;

    $("#gameFeedback").textContent =
      "Oyun bitti! Skorun: " + score2048 +
      ". Yeni oyun başlatabilirsin.";
  }
}

function canMove2048() {
  if (grid2048.includes(0)) return true;

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const index = r * 4 + c;

      if (
        c < 3 &&
        grid2048[index] === grid2048[index + 1]
      ) return true;

      if (
        r < 3 &&
        grid2048[index] === grid2048[index + 4]
      ) return true;
    }
  }

  return false;
}

// 2048 klavye kontrolü
document.addEventListener("keydown", (event) => {
  if (
    currentGame !== "2048" ||
    playSection.classList.contains("hidden")
  ) return;

  const directions = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down"
  };

  const direction = directions[event.key];

  if (direction) {
    event.preventDefault();
    move2048(direction);
  }
});

// =====================================================
// HAFIZA KARTLARI
// =====================================================

function renderMemory() {
  stopGameTimer();

  const symbols = [
    "🐱", "🐶", "🦊", "🐼",
    "🐸", "🦁", "🐵", "🐧"
  ];

  const cards = [...symbols, ...symbols];

  // Kartları karıştır
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  let firstCard = null;
  let locked = false;
  let matches = 0;
  let moves = 0;
  let seconds = 0;
  let started = false;

  gamePanel.innerHTML = `
    <div class="game-toolbar">
      <div class="game-scores">
        <span>Hamle: <b id="memoryMoves">0</b></span>
        <span>Eşleşme: <b id="memoryMatches">0/8</b></span>
        <span>Süre: <b id="memoryTime">00:00</b></span>
      </div>

      <button type="button" id="memoryReset">Yeniden başlat</button>
    </div>

    <div class="memory-grid" id="memoryGrid">
      ${cards.map((symbol, index) => `
        <button
          type="button"
          class="memory-card"
          data-index="${index}"
          aria-label="Kapalı kart"
        >?</button>
      `).join("")}
    </div>

    <p class="feedback" id="gameFeedback" aria-live="polite">
      Aynı sembolleri bul. Toplam 8 çift var!
    </p>
  `;

  const grid = $("#memoryGrid");

  function updateStats() {
    $("#memoryMoves").textContent = moves;
    $("#memoryMatches").textContent = matches + "/8";

    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;

    $("#memoryTime").textContent =
      String(minutes).padStart(2, "0") + ":" +
      String(remaining).padStart(2, "0");
  }

  function startTimer() {
    if (started) return;

    started = true;

    memoryTimer = setInterval(() => {
      seconds++;
      updateStats();
    }, 1000);
  }

  grid.addEventListener("click", (event) => {
    const card = event.target.closest(".memory-card");

    if (!card || locked || gameCompleted) return;
    if (card.classList.contains("flipped")) return;
    if (card.classList.contains("matched")) return;

    startTimer();

    const index = Number(card.dataset.index);

    card.textContent = cards[index];
    card.classList.add("flipped");
    card.setAttribute("aria-label", "Açık kart");

    if (!firstCard) {
      firstCard = card;
      return;
    }

    moves++;

    const previousCard = firstCard;
    const previousIndex = Number(previousCard.dataset.index);

    if (cards[previousIndex] === cards[index]) {
      previousCard.classList.add("matched");
      card.classList.add("matched");

      previousCard.disabled = true;
      card.disabled = true;

      firstCard = null;
      matches++;

      if (matches === 8) {
        completeGame(
          `Tebrikler! 8 çifti ${moves} hamlede buldun. +10 XP kazandın!`
        );
      } else {
        $("#gameFeedback").textContent =
          "Harika! Bir çift daha buldun.";
      }
    } else {
      locked = true;

      $("#gameFeedback").textContent =
        "Eşleşmedi. Tekrar dene!";

      memoryFlipTimeout = setTimeout(() => {
        previousCard.textContent = "?";
        card.textContent = "?";

        previousCard.classList.remove("flipped");
        card.classList.remove("flipped");

        previousCard.setAttribute("aria-label", "Kapalı kart");
        card.setAttribute("aria-label", "Kapalı kart");

        firstCard = null;
        locked = false;
        memoryFlipTimeout = null;
      }, 750);
    }

    updateStats();
  });

  $("#memoryReset").addEventListener("click", renderMemory);
}

// =====================================================
// KELİME BUL
// =====================================================

const words = [
  "BULMACA", "MERAK", "OYUN", "BEYİN",
  "MANTIK", "HAFIZA", "KİTAP", "KALEM",
  "DÜNYA", "YILDIZ", "ROBOT", "BİLİM",
  "UZAY", "GEZEGEN", "PENCERE", "BİLGİ",
  "HAYAL", "MACERA", "ÇİÇEK", "DENİZ"
];

let currentWord = "";
let wordAttempts = 0;

function shuffleWord(word) {
  const letters = word.split("");

  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }

  let result = letters.join("");

  if (result === word && letters.length > 1) {
    result = letters.slice(1).join("") + letters[0];
  }

  return result.split("").join(" ");
}

function renderWord() {
  currentWord = words[Math.floor(Math.random() * words.length)];
  wordAttempts = 0;

  gamePanel.innerHTML = `
    <div class="word-box">
      <div class="status">
        Karışık harfleri çöz ve kelimeyi bul!
      </div>

      <div class="word-letters" id="wordLetters">
        ${shuffleWord(currentWord)}
      </div>

      <input
        id="wordInput"
        type="text"
        placeholder="Cevabını yaz..."
        autocomplete="off"
        maxlength="15"
        aria-label="Kelime tahminin"
      >

      <div class="word-actions">
        <button type="button" class="action-btn" id="wordCheck">
          Kontrol et
        </button>

        <button type="button" class="action-btn" id="wordNew">
          Yeni kelime
        </button>
      </div>

      <p class="feedback" id="gameFeedback" aria-live="polite">
        Hadi bakalım, bulabilecek misin?
      </p>
    </div>
  `;

  $("#wordCheck").addEventListener("click", checkWord);
  $("#wordNew").addEventListener("click", renderWord);

  $("#wordInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter") checkWord();
  });

  $("#wordInput").focus();
}

function checkWord() {
  if (gameCompleted) return;

  const input = $("#wordInput");

  const guess = input.value
    .trim()
    .toLocaleUpperCase("tr-TR");

  if (!guess) {
    $("#gameFeedback").textContent =
      "Önce bir tahmin yazmalısın.";
    return;
  }

  wordAttempts++;

  if (guess === currentWord) {
    completeGame(
      `Doğru cevap! ${wordAttempts} denemede buldun. +10 XP kazandın!`
    );
  } else {
    $("#gameFeedback").textContent =
      "Bu sefer olmadı. Tekrar dene! Deneme: " +
      wordAttempts;

    input.select();
  }
}
