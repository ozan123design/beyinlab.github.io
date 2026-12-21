
(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const grid = $(".game-grid");
  const playSection = $("#playSection");
  const gameTitle = $("#gameTitle");
  const gamePanel = $("#gamePanel");

  if (!grid || !playSection || !gamePanel) return;

  // Yeni oyun kartlarını ana sayfaya ekle.
  const newCards = [
    {
      id: "minesweeper",
      title: "Mayın Tarlası",
      emoji: "💣",
      description: "Mayınlara basmadan tüm güvenli alanları bul.",
      ribbon: "DİKKAT VE MANTIK"
    },
    {
      id: "nonogram",
      title: "Nonogram",
      emoji: "🧩",
      description: "Sayı ipuçlarını takip et, gizli resmi ortaya çıkar.",
      ribbon: "RESİMLİ BULMACA"
    }
  ];

  newCards.forEach((game) => {
    if (grid.querySelector(`[data-game="${game.id}"]`)) return;

    const card = document.createElement("button");
    card.type = "button";
    card.className = "game-card";
    card.dataset.game = game.id;

    card.innerHTML = `
      <span class="game-ribbon">${game.ribbon}</span>
      <span class="game-illustration">${game.emoji}</span>
      <span class="game-card-title">${game.title}</span>
      <span class="game-card-desc">${game.description}</span>
      <span class="game-play">Oyna <b>↗</b></span>
    `;

    grid.appendChild(card);
  });

  let activeGame = "";
  let completed = false;
  let mineState = null;
  let nonogramState = null;

  function finishGame(message) {
    if (completed) return;

    completed = true;

    const feedback = $("#newGameFeedback");
    if (feedback) feedback.textContent = message;

    const completionId =
      activeGame + "-" + Date.now() + "-" +
      Math.random().toString(36).slice(2);

    document.dispatchEvent(
      new CustomEvent("playtroop:game-complete", {
        detail: {
          game: activeGame,
          xp: 10,
          completionId
        }
      })
    );
  }

  function openGame(name) {
    activeGame = name;
    completed = false;

    playSection.classList.remove("hidden");
    if (playSection.requestFullscreen && !document.fullscreenElement) playSection.requestFullscreen().catch(() => {});
    gameTitle.textContent =
      name === "minesweeper" ? "Mayın Tarlası" : "Nonogram";

    if (name === "minesweeper") renderMinesweeper();
    if (name === "nonogram") renderNonogram();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Yeni oyun kartlarını app.js olayından önce yakala.
  document.addEventListener("click", (event) => {
    const card = event.target.closest(".game-card[data-game]");
    if (!card) return;

    const name = card.dataset.game;

    if (name !== "minesweeper" && name !== "nonogram") return;

    event.preventDefault();
    event.stopImmediatePropagation();
    openGame(name);
  }, true);

  // MAYIN TARLASI
  function renderMinesweeper() {
    const size = 9;
    const mineCount = 10;

    mineState = {
      size,
      mineCount,
      board: Array.from({ length: size * size }, () => ({
        mine: false,
        open: false,
        flag: false,
        count: 0
      })),
      started: false,
      ended: false,
      opened: 0,
      flagMode: false
    };

    gamePanel.innerHTML = `
      <div class="game-toolbar">
        <div class="game-scores">
          <span>💣 Mayın: <b id="mineRemaining">10</b></span>
          <span>🚩 Bayrak: <b id="mineFlags">0</b></span>
        </div>
        <button type="button" id="mineReset">Yeni oyun</button>
      </div>

      <p class="feedback">
        İlk dokunduğun kare güvenlidir. Mayınları bul ve güvenli alanları aç!
      </p>

      <div style="display:flex;justify-content:center;gap:10px;margin:15px 0;">
        <button type="button" id="mineMode"
          style="padding:10px 16px;border:0;border-radius:10px;background:#765cff;color:white;font-weight:bold;">
          🚩 Bayrak modu: Kapalı
        </button>
      </div>

      <div id="mineBoard"
        style="display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:4px;width:min(100%,430px);margin:0 auto;touch-action:manipulation;">
      </div>

      <p class="feedback" id="newGameFeedback" aria-live="polite">
        Hazırsan başlayalım!
      </p>
    `;

    $("#mineReset").addEventListener("click", renderMinesweeper);

    $("#mineMode").addEventListener("click", () => {
      mineState.flagMode = !mineState.flagMode;
      $("#mineMode").textContent = mineState.flagMode
        ? "🚩 Bayrak modu: Açık"
        : "🚩 Bayrak modu: Kapalı";
    });

    drawMines();
  }

  function placeMines(safeIndex) {
    const state = mineState;
    const safeCells = new Set();

    const row = Math.floor(safeIndex / state.size);
    const col = safeIndex % state.size;

    // İlk tıklanan kare ve çevresi güvenli olsun.
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = col - 1; c <= col + 1; c++) {
        if (r >= 0 && r < state.size && c >= 0 && c < state.size) {
          safeCells.add(r * state.size + c);
        }
      }
    }

    const candidates = state.board
      .map((_, index) => index)
      .filter(index => !safeCells.has(index));

    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }

    candidates.slice(0, state.mineCount).forEach(index => {
      state.board[index].mine = true;
    });

    state.board.forEach((cell, index) => {
      if (cell.mine) return;

      const row = Math.floor(index / state.size);
      const col = index % state.size;
      let count = 0;

      for (let r = row - 1; r <= row + 1; r++) {
        for (let c = col - 1; c <= col + 1; c++) {
          if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
            continue;
          }

          if (state.board[r * state.size + c].mine) count++;
        }
      }

      cell.count = count;
    });

    state.started = true;
  }

  function revealMineCell(index) {
    const state = mineState;
    const cell = state.board[index];

    if (!cell || cell.open || cell.flag || state.ended || completed) return;

    if (!state.started) placeMines(index);

    if (cell.mine) {
      state.ended = true;
      state.board.forEach(item => {
        if (item.mine) item.open = true;
      });

      drawMines();
      $("#newGameFeedback").textContent =
        "💥 Mayına bastın! Yeni oyunla tekrar deneyebilirsin.";
      return;
    }

    const queue = [index];

    while (queue.length) {
      const current = queue.pop();
      const target = state.board[current];

      if (!target || target.open || target.flag || target.mine) continue;

      target.open = true;
      state.opened++;

      if (target.count === 0) {
        const row = Math.floor(current / state.size);
        const col = current % state.size;

        for (let r = row - 1; r <= row + 1; r++) {
          for (let c = col - 1; c <= col + 1; c++) {
            if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
              continue;
            }

            const next = r * state.size + c;
            if (!state.board[next].open) queue.push(next);
          }
        }
      }
    }

    drawMines();

    if (state.opened === state.size * state.size - state.mineCount) {
      state.ended = true;
      finishGame("🎉 Harika! Bütün güvenli alanları açtın. +10 XP kazandın!");
    }
  }

  function toggleMineFlag(index) {
    const state = mineState;
    const cell = state.board[index];

    if (!cell || cell.open || state.ended || completed) return;

    cell.flag = !cell.flag;
    drawMines();
  }

  function drawMines() {
    const board = $("#mineBoard");
    if (!board) return;

    const state = mineState;

    const flags = state.board.filter(cell => cell.flag).length;
    $("#mineFlags").textContent = flags;
    $("#mineRemaining").textContent = Math.max(0, state.mineCount - flags);

    board.innerHTML = state.board.map((cell, index) => {
      let content = "";
      let background = "#263653";
      let color = "#fff";

      if (cell.open) {
        background = "#dce5f5";
        color = "#1b2942";

        if (cell.mine) {
          content = "💣";
          background = "#ef7777";
        } else if (cell.count > 0) {
          content = cell.count;
          color = [
            "",
            "#2563eb",
            "#16834b",
            "#dc2626",
            "#6d28d9",
            "#b45309",
            "#0891b2",
            "#111827",
            "#64748b"
          ][cell.count];
        }
      } else if (cell.flag) {
        content = "🚩";
      }

      return `
        <button type="button"
          data-mine="${index}"
          ${cell.open || state.ended ? "disabled" : ""}
          style="aspect-ratio:1;min-width:0;border:1px solid #41516e;border-radius:6px;background:${background};color:${color};font-weight:900;font-size:clamp(12px,3.5vw,19px);padding:0;">
          ${content}
        </button>
      `;
    }).join("");

    board.querySelectorAll("[data-mine]").forEach(button => {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.mine);

        if (state.flagMode) {
          toggleMineFlag(index);
        } else {
          revealMineCell(index);
        }
      });

      button.addEventListener("contextmenu", event => {
        event.preventDefault();
        toggleMineFlag(Number(button.dataset.mine));
      });
    });
  }

  // NONOGRAM
  const nonogramSolution = [
    [0, 1, 1, 1, 0],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0]
  ];

  function getHints(line) {
    const hints = [];
    let count = 0;

    line.forEach(value => {
      if (value) {
        count++;
      } else if (count) {
        hints.push(count);
        count = 0;
      }
    });

    if (count) hints.push(count);

    return hints.length ? hints : [0];
  }

  function renderNonogram() {
    nonogramState = {
      board: Array.from({ length: 25 }, () => false)
    };

    const rowHints = nonogramSolution.map(getHints);
    const colHints = Array.from({ length: 5 }, (_, col) =>
      getHints(nonogramSolution.map(row => row[col]))
    );

    gamePanel.innerHTML = `
      <div class="game-toolbar">
        <span class="status">Sayılar, her satır ve sütunda arka arkaya kaç kare doldurman gerektiğini gösterir.</span>
        <button type="button" id="nonogramReset">Sıfırla</button>
      </div>

      <div style="display:flex;justify-content:center;overflow-x:auto;padding:10px 0;">
        <div>
          <div style="display:grid;grid-template-columns:48px repeat(5,48px);gap:3px;margin-bottom:5px;">
            <div></div>
            ${colHints.map(hints => `
              <div style="min-height:58px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;color:#c6d0e8;font-weight:bold;font-size:13px;">
                ${hints.join("<br>")}
              </div>
            `).join("")}
          </div>

          <div id="nonogramBoard"
            style="display:grid;grid-template-columns:48px repeat(5,48px);gap:3px;">
            ${rowHints.map((hints, row) => `
              <div style="display:flex;align-items:center;justify-content:center;color:#c6d0e8;font-weight:bold;font-size:13px;">
                ${hints.join(" ")}
              </div>
              ${Array.from({ length: 5 }, (_, col) => {
                const index = row * 5 + col;
                return `
                  <button type="button" data-nono="${index}"
                    aria-label="${row + 1}. satır ${col + 1}. sütun"
                    style="width:48px;height:48px;border:1px solid #71809b;border-radius:5px;background:#263653;color:white;font-size:22px;font-weight:bold;">
                  </button>
                `;
              }).join("")}
            `).join("")}
          </div>
        </div>
      </div>

      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:18px;">
        <button type="button" class="action-btn" id="nonogramCheck">Kontrol et</button>
        <button type="button" class="action-btn" id="nonogramClear">Tümünü temizle</button>
      </div>

      <p class="feedback" id="newGameFeedback" aria-live="polite">
        Karelere dokunarak doldur. Tekrar dokunursan boşaltırsın.
      </p>
    `;

    $("#nonogramReset").addEventListener("click", renderNonogram);
    $("#nonogramClear").addEventListener("click", () => {
      nonogramState.board.fill(false);
      drawNonogram();
      $("#newGameFeedback").textContent = "Tahta temizlendi.";
    });

    $("#nonogramCheck").addEventListener("click", checkNonogram);

    $("#nonogramBoard").addEventListener("click", event => {
      const button = event.target.closest("[data-nono]");
      if (!button || completed) return;

      const index = Number(button.dataset.nono);
      nonogramState.board[index] = !nonogramState.board[index];

      drawNonogram();
    });

    drawNonogram();
  }

  function drawNonogram() {
    const board = $("#nonogramBoard");
    if (!board) return;

    board.querySelectorAll("[data-nono]").forEach(button => {
      const index = Number(button.dataset.nono);
      const filled = nonogramState.board[index];

      button.style.background = filled ? "#8b72ff" : "#263653";
      button.textContent = filled ? "■" : "";
    });
  }

  function checkNonogram() {
    if (completed) return;

    const correct = nonogramSolution.every((row, r) =>
      row.every((value, c) =>
        Boolean(nonogramState.board[r * 5 + c]) === Boolean(value)
      )
    );

    if (correct) {
      finishGame("🎉 Tebrikler! Gizli resmi tamamladın. +10 XP kazandın!");
    } else {
      $("#newGameFeedback").textContent =
        "Henüz doğru değil. Satır ve sütun ipuçlarını tekrar kontrol et.";
    }
  }

  console.log("PlayTroop yeni oyunları yüklendi.");
})();
