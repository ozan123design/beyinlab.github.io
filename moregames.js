(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const grid = $(".game-grid");
  const section = $("#playSection");
  const panel = $("#gamePanel");
  const title = $("#gameTitle");

  if (!grid || !section || !panel || !title) return;

  const games = [
    { id: "neonracer", title: "Neon Racer", emoji: "🏎️", category: "race", desc: "Neon pistte araçlara çarpmadan ilerle." },
    { id: "traffic", title: "Trafik Kaçışı", emoji: "🚗", category: "race", desc: "Yoğun trafikte boşlukları bul ve ilerle." },
    { id: "drift", title: "Drift Ustası", emoji: "🏁", category: "race", desc: "Doğru anda drift yap, puanları topla." },
    { id: "tetris", title: "Tetris", emoji: "🧱", category: "arcade", desc: "Blokları yerleştir, satırları tamamla." },
    { id: "bubbles", title: "Balon Patlatma", emoji: "🫧", category: "skill", desc: "Aynı renkteki balonları eşleştir." },
    { id: "space", title: "Uzay Savunması", emoji: "🚀", category: "action", desc: "Uzay gemini yönet, düşmanları vur." },
    { id: "stack", title: "Kule Ustası", emoji: "🏗️", category: "skill", desc: "Blokları üst üste koy, en yüksek kuleyi yap." }
  ];

  const categoryNames = {
    all: "🎮 Tümü",
    zeka: "🧠 Zekâ ve Mantık",
    race: "🏎️ Yarış ve Hız",
    arcade: "⚡ Arcade",
    skill: "🎯 Eğlence ve Beceri",
    action: "🚀 Macera ve Aksiyon",
    social: "⚔️ Çok Oyunculu",
    other: "✨ Diğer"
  };

  const knownCategories = {
    sudoku: "zeka",
    "2048": "zeka",
    memory: "zeka",
    word: "zeka",
    minesweeper: "zeka",
    nonogram: "zeka",
    chess: "zeka",
    duel: "social"
  };

  games.forEach(game => {
    if (grid.querySelector(`[data-game="${game.id}"]`)) return;

    const card = document.createElement("button");
    card.type = "button";
    card.className = "game-card";
    card.dataset.game = game.id;
    card.dataset.category = game.category;
    card.innerHTML = `
      <span class="game-ribbon">YENİ OYUN</span>
      <span class="game-illustration">${game.emoji}</span>
      <span class="game-card-title">${game.title}</span>
      <span class="game-card-desc">${game.desc}</span>
      <span class="game-play">Oyna <b>↗</b></span>
    `;
    grid.appendChild(card);
  });

  // Mevcut oyun kartlarına kategori ata.
  [...grid.querySelectorAll(".game-card")].forEach(card => {
    if (card.dataset.category) return;

    const id = card.dataset.game;
    const href = card.getAttribute("href") || "";

    if (id && knownCategories[id]) {
      card.dataset.category = knownCategories[id];
    } else if (href.includes("duello")) {
      card.dataset.category = "social";
    } else if (href.includes("oyunlar")) {
      card.dataset.category = "arcade";
    } else {
      card.dataset.category = "other";
    }
  });

  // Kategori filtrelerini oluştur.
  const filter = document.createElement("div");
  filter.className = "platform-tools";
  filter.style.cssText = "display:flex;flex-direction:column;gap:12px;margin:20px 0;";

  filter.innerHTML = `
    <div class="category-filters" style="display:flex;gap:8px;flex-wrap:wrap;">
      ${Object.entries(categoryNames).map(([key, label]) =>
        `<button type="button" class="category-filter ${key === "all" ? "active" : ""}"
          data-filter="${key}" style="padding:9px 13px;border-radius:20px;border:1px solid #65708a;cursor:pointer;">
          ${label}
        </button>`
      ).join("")}
    </div>
    <input class="game-search" type="search" placeholder="🔎 Oyun ara..."
      style="width:100%;padding:12px;border-radius:12px;border:1px solid #65708a;">
  `;

  const heading = section.querySelector(".section-heading");
  if (heading) heading.insertAdjacentElement("afterend", filter);
  else grid.insertAdjacentElement("beforebegin", filter);

  let selectedCategory = "all";
  const search = filter.querySelector(".game-search");
  const filterButtons = [...filter.querySelectorAll("[data-filter]")];

  function applyFilters() {
    const query = search.value.trim().toLocaleLowerCase("tr-TR");

    [...grid.querySelectorAll(".game-card")].forEach(card => {
      const category = card.dataset.category || "other";
      const text = card.textContent.toLocaleLowerCase("tr-TR");
      const categoryOK = selectedCategory === "all" || category === selectedCategory;
      card.hidden = !(categoryOK && text.includes(query));
    });
  }

  filterButtons.forEach(button => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.filter;
      filterButtons.forEach(b => b.classList.toggle("active", b === button));
      applyFilters();
    });
  });

  search.addEventListener("input", applyFilters);

  let activeGame = "";
  let completed = false;
  let cleanup = () => {};

  function finish(message) {
    if (completed) return;
    completed = true;

    const feedback = $("#moreFeedback");
    if (feedback) feedback.textContent = message;

    document.dispatchEvent(new CustomEvent("playtroop:game-complete", {
      detail: {
        game: activeGame,
        xp: 10,
        completionId: activeGame + "-" + Date.now() + "-" + Math.random()
      }
    }));
  }

  function openGame(id) {
    cleanup();
    cleanup = () => {};
    activeGame = id;
    completed = false;

    const game = games.find(g => g.id === id);
    if (!game) return;

    title.textContent = game.title;
    section.classList.remove("hidden");
    if (section.requestFullscreen && !document.fullscreenElement) section.requestFullscreen().catch(() => {});
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (id === "neonracer") startRacer("neon");
    if (id === "traffic") startRacer("traffic");
    if (id === "drift") startDrift();
    if (id === "tetris") startTetris();
    if (id === "bubbles") startBubbles();
    if (id === "space") startSpace();
    if (id === "stack") startStack();
  }

  document.addEventListener("click", event => {
    const card = event.target.closest(".game-card[data-game]");
    if (!card) return;
    const id = card.dataset.game;
    if (!games.some(g => g.id === id)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    openGame(id);
  }, true);

  $("#backBtn")?.addEventListener("click", () => {
    cleanup();
    cleanup = () => {};
  });

  function shell(html) {
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <span id="moreScore" style="font-weight:800;font-size:18px;">Puan: 0</span>
        <button type="button" id="moreRestart" style="padding:9px 14px;border-radius:10px;">Yeniden başlat</button>
      </div>
      ${html}
      <p id="moreFeedback" class="feedback" aria-live="polite">Haydi başlayalım!</p>
    `;
  }

  function setScore(value) {
    const el = $("#moreScore");
    if (el) el.textContent = "Puan: " + value;
  }

  function controls(left, right, extra) {
    return `
      <div style="display:flex;justify-content:center;gap:12px;margin:14px auto;flex-wrap:wrap;">
        <button type="button" id="moveLeft" style="font-size:22px;padding:12px 22px;">◀</button>
        ${extra || ""}
        <button type="button" id="moveRight" style="font-size:22px;padding:12px 22px;">▶</button>
      </div>
    `;
  }

  // 1-2. NEON RACER VE TRAFİK KAÇIŞI
  function startRacer(mode) {
    const neon = mode === "neon";
    shell(`
      <p style="text-align:center;">${neon ? "Şerit değiştirerek engellerden kaç!" : "Trafikte araçlara çarpmadan ilerle!"}</p>
      <canvas id="raceCanvas" width="360" height="520"
        style="display:block;width:min(100%,360px);height:auto;margin:auto;border-radius:14px;background:#10182d;border:2px solid #53658a;"></canvas>
      ${controls()}
      <p style="text-align:center;">Bilgisayarda ← → tuşlarını kullanabilirsin.</p>
    `);

    let lane = 1;
    let score = 0;
    let obstacles = [];
    let running = true;
    let last = 0;
    let spawn = 0;
    const canvas = $("#raceCanvas");
    const ctx = canvas.getContext("2d");

    function move(dir) { lane = Math.max(0, Math.min(2, lane + dir)); }
    $("#moveLeft").onclick = () => move(-1);
    $("#moveRight").onclick = () => move(1);

    const key = e => {
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    };
    document.addEventListener("keydown", key);

    function frame(time) {
      if (!running || section.classList.contains("hidden")) return;
      const dt = Math.min(40, time - (last || time));
      last = time;
      spawn += dt;

      if (spawn > (neon ? 850 : 700)) {
        spawn = 0;
        obstacles.push({ lane: Math.floor(Math.random() * 3), y: -70 });
      }

      ctx.clearRect(0, 0, 360, 520);
      ctx.fillStyle = neon ? "#111b38" : "#263344";
      ctx.fillRect(0, 0, 360, 520);

      ctx.strokeStyle = neon ? "#26e6ff" : "#e4e8ee";
      ctx.setLineDash([22, 18]);
      ctx.lineWidth = 3;
      [120, 240].forEach(x => {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 520); ctx.stroke();
      });
      ctx.setLineDash([]);

      obstacles.forEach(o => {
        o.y += dt * (neon ? 0.23 : 0.29);
        ctx.fillStyle = neon ? "#ff3db8" : "#e85b43";
        ctx.fillRect(20 + o.lane * 120, o.y, 80, 55);
        ctx.fillStyle = "#fff";
        ctx.fillRect(30 + o.lane * 120, o.y + 8, 15, 8);
        ctx.fillRect(75 + o.lane * 120, o.y + 8, 15, 8);
      });

      const carX = 20 + lane * 120;
      ctx.fillStyle = neon ? "#20dfff" : "#ffd34e";
      ctx.fillRect(carX, 430, 80, 65);
      ctx.fillStyle = "#172238";
      ctx.fillRect(carX + 12, 440, 56, 18);

      for (const o of obstacles) {
        if (o.lane === lane && o.y > 375 && o.y < 495) {
          running = false;
          $("#moreFeedback").textContent = "💥 Çarpıştın! Skorun: " + score;
          return;
        }
      }

      const before = obstacles.length;
      obstacles = obstacles.filter(o => o.y < 540);
      score += before - obstacles.length;
      setScore(score);

      if (score >= 20) {
        running = false;
        finish("🏆 Harika sürüş! 20 engeli atlattın. +10 XP!");
        return;
      }
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    cleanup = () => {
      running = false;
      document.removeEventListener("keydown", key);
    };
    $("#moreRestart").onclick = () => startRacer(mode);
  }

  // 3. DRIFT USTASI
  function startDrift() {
    shell(`
      <p style="text-align:center;">Gösterge yeşil alana geldiğinde DRIFT butonuna bas!</p>
      <div style="max-width:330px;margin:35px auto;text-align:center;">
        <div style="height:22px;border-radius:20px;background:linear-gradient(90deg,#e34c4c 0 35%,#38c879 35% 55%,#e34c4c 55% 100%);position:relative;">
          <div id="driftNeedle" style="position:absolute;top:-12px;left:0;width:5px;height:46px;background:white;border-radius:5px;"></div>
        </div>
        <button id="driftBtn" style="margin-top:40px;padding:16px 35px;font-size:20px;border-radius:14px;">🏎️ DRIFT!</button>
      </div>
      <p style="text-align:center;">5 başarılı drift yaparak oyunu tamamla.</p>
    `);

    let position = 0;
    let direction = 1;
    let score = 0;
    let running = true;
    const needle = $("#driftNeedle");

    const timer = setInterval(() => {
      if (!running) return;
      position += direction * 1.8;
      if (position >= 100 || position <= 0) direction *= -1;
      needle.style.left = position + "%";
    }, 25);

    $("#driftBtn").onclick = () => {
      if (completed) return;
      if (position >= 35 && position <= 55) {
        score++;
        setScore(score);
        $("#moreFeedback").textContent = "🔥 Mükemmel drift! " + score + "/5";
        if (score >= 5) finish("🏆 Drift ustası oldun! +10 XP kazandın!");
      } else {
        $("#moreFeedback").textContent = "Biraz erken veya geç kaldın. Tekrar dene!";
      }
    };

    cleanup = () => { running = false; clearInterval(timer); };
    $("#moreRestart").onclick = startDrift;
  }

  // 4. TETRIS
  function startTetris() {
    shell(`
      <div id="tetrisBoard" style="display:grid;grid-template-columns:repeat(10,1fr);gap:2px;width:min(100%,300px);margin:auto;background:#263653;padding:5px;border-radius:8px;"></div>
      <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin:14px;">
        <button id="tLeft">◀</button><button id="tRotate">⟳ Döndür</button>
        <button id="tRight">▶</button><button id="tDown">▼</button>
      </div>
      <p style="text-align:center;">← → hareket, ↑ döndür, ↓ hızlandır.</p>
    `);

    const W = 10, H = 18;
    const board = Array.from({ length: H }, () => Array(W).fill(0));
    const shapes = [
      [[1,1,1,1]],
      [[1,1],[1,1]],
      [[0,1,0],[1,1,1]],
      [[1,0,0],[1,1,1]],
      [[0,0,1],[1,1,1]],
      [[1,1,0],[0,1,1]],
      [[0,1,1],[1,1,0]]
    ];
    let piece, x, y, score = 0, rows = 0, running = true;

    function newPiece() {
      piece = shapes[Math.floor(Math.random() * shapes.length)].map(r => [...r]);
      x = 3; y = 0;
      if (collide(x, y, piece)) {
        running = false;
        $("#moreFeedback").textContent = "Oyun bitti! Tamamlanan satır: " + rows;
      }
    }

    function collide(px, py, shape) {
      return shape.some((row, ry) => row.some((v, rx) =>
        v && (px + rx < 0 || px + rx >= W || py + ry >= H ||
        (py + ry >= 0 && board[py + ry][px + rx]))
      ));
    }

    function draw() {
      const el = $("#tetrisBoard");
      if (!el) return;
      el.innerHTML = "";
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const cell = document.createElement("div");
          cell.style.cssText = "aspect-ratio:1;border-radius:3px;background:" + (board[r][c] ? "#8b72ff" : "#111b30");
          if (piece && piece.some((row, ry) => row.some((v, rx) => v && y + ry === r && x + rx === c))) {
            cell.style.background = "#28d9e8";
          }
          el.appendChild(cell);
        }
      }
    }

    function lock() {
      piece.forEach((row, ry) => row.forEach((v, rx) => {
        if (v && y + ry >= 0) board[y + ry][x + rx] = 1;
      }));
      for (let r = H - 1; r >= 0; r--) {
        if (board[r].every(Boolean)) {
          board.splice(r, 1);
          board.unshift(Array(W).fill(0));
          rows++;
          score += 100;
          r++;
        }
      }
      setScore(score);
      if (rows >= 5) {
        running = false;
        finish("🎉 5 satır tamamladın! +10 XP!");
      }
      newPiece();
    }

    function down() {
      if (!running) return;
      if (!collide(x, y + 1, piece)) y++;
      else lock();
      draw();
    }

    function move(dx) {
      if (!collide(x + dx, y, piece)) x += dx;
      draw();
    }

    function rotate() {
      const rotated = piece[0].map((_, i) => piece.map(row => row[i]).reverse());
      if (!collide(x, y, rotated)) piece = rotated;
      draw();
    }

    const key = e => {
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowDown") down();
      if (e.key === "ArrowUp") rotate();
    };
    document.addEventListener("keydown", key);

    $("#tLeft").onclick = () => move(-1);
    $("#tRight").onclick = () => move(1);
    $("#tDown").onclick = down;
    $("#tRotate").onclick = rotate;

    newPiece(); draw();
    const timer = setInterval(down, 650);

    cleanup = () => { running = false; clearInterval(timer); document.removeEventListener("keydown", key); };
    $("#moreRestart").onclick = startTetris;
  }

  // 5. BALON PATLATMA
  function startBubbles() {
    shell(`
      <p style="text-align:center;">Aynı renkten yan yana en az 3 balona dokun.</p>
      <div id="bubbleBoard" style="display:grid;grid-template-columns:repeat(8,1fr);gap:5px;max-width:360px;margin:15px auto;"></div>
    `);

    const colors = ["🔴","🟡","🔵","🟢","🟣"];
    let board, popped = 0;

    function reset() {
      board = Array.from({ length: 8 }, () =>
        Array.from({ length: 8 }, () => Math.floor(Math.random() * colors.length))
      );
      popped = 0;
      draw();
    }

    function draw() {
      const el = $("#bubbleBoard");
      if (!el) return;
      el.innerHTML = board.map((row, r) => row.map((v, c) =>
        `<button data-r="${r}" data-c="${c}" style="padding:0;border:0;background:transparent;font-size:clamp(23px,7vw,31px);">${v < 0 ? "" : colors[v]}</button>`
      ).join("")).join("");
      setScore(popped);
    }

    $("#bubbleBoard").onclick = e => {
      const b = e.target.closest("button[data-r]");
      if (!b || completed) return;
      const r = Number(b.dataset.r), c = Number(b.dataset.c);
      const color = board[r][c];
      if (color < 0) return;

      const group = [];
      const seen = new Set();
      const stack = [[r,c]];

      while (stack.length) {
        const [rr,cc] = stack.pop();
        const key = rr + "," + cc;
        if (rr < 0 || rr >= 8 || cc < 0 || cc >= 8 || seen.has(key) || board[rr][cc] !== color) continue;
        seen.add(key);
        group.push([rr,cc]);
        stack.push([rr+1,cc],[rr-1,cc],[rr,cc+1],[rr,cc-1]);
      }

      if (group.length < 3) {
        $("#moreFeedback").textContent = "En az 3 aynı renk balon yan yana olmalı.";
        return;
      }

      group.forEach(([rr,cc]) => board[rr][cc] = -1);
      popped += group.length;
      draw();

      if (popped >= 25) finish("🎉 25 balon patlattın! +10 XP!");
      else $("#moreFeedback").textContent = group.length + " balon patladı!";
    };

    reset();
    cleanup = () => {};
    $("#moreRestart").onclick = startBubbles;
  }

  // 6. UZAY SAVUNMASI
  function startSpace() {
    shell(`
      <canvas id="spaceCanvas" width="360" height="480"
        style="display:block;width:min(100%,360px);height:auto;margin:auto;background:#080d20;border:2px solid #53658a;border-radius:14px;"></canvas>
      ${controls("", "", '<button id="spaceFire">🚀 Ateş</button>')}
      <p style="text-align:center;">← → ile hareket et, Ateş'e bas veya boşluk tuşunu kullan.</p>
    `);

    const canvas = $("#spaceCanvas");
    const ctx = canvas.getContext("2d");
    let player = 180, bullets = [], enemies = [], hits = 0, running = true;
    let left = false, right = false, fire = false, lastSpawn = 0, lastShot = 0, last = 0;

    $("#moveLeft").onpointerdown = () => left = true;
    $("#moveLeft").onpointerup = $("#moveLeft").onpointerleave = () => left = false;
    $("#moveRight").onpointerdown = () => right = true;
    $("#moveRight").onpointerup = $("#moveRight").onpointerleave = () => right = false;
    $("#spaceFire").onpointerdown = () => fire = true;
    $("#spaceFire").onpointerup = $("#spaceFire").onpointerleave = () => fire = false;

    const keydown = e => {
      if (e.key === "ArrowLeft") left = true;
      if (e.key === "ArrowRight") right = true;
      if (e.code === "Space") fire = true;
    };
    const keyup = e => {
      if (e.key === "ArrowLeft") left = false;
      if (e.key === "ArrowRight") right = false;
      if (e.code === "Space") fire = false;
    };
    document.addEventListener("keydown", keydown);
    document.addEventListener("keyup", keyup);

    function frame(t) {
      if (!running || section.classList.contains("hidden")) return;
      const dt = Math.min(35, t - (last || t)); last = t;

      if (left) player -= dt * 0.25;
      if (right) player += dt * 0.25;
      player = Math.max(15, Math.min(345, player));

      if (fire && t - lastShot > 250) {
        bullets.push({ x: player, y: 420 });
        lastShot = t;
      }
      if (t - lastSpawn > 850) {
        enemies.push({ x: 20 + Math.random() * 320, y: -20 });
        lastSpawn = t;
      }

      ctx.clearRect(0,0,360,480);
      ctx.fillStyle = "#fff";
      for (let i=0;i<35;i++) ctx.fillRect((i*83)%360,(i*47+t*0.04)%480,2,2);

      ctx.fillStyle = "#36d8ff";
      ctx.beginPath(); ctx.moveTo(player,405); ctx.lineTo(player-17,440); ctx.lineTo(player+17,440); ctx.fill();

      bullets.forEach(b => { b.y -= dt * 0.55; ctx.fillStyle="#ffe45c"; ctx.fillRect(b.x-2,b.y,4,12); });
      enemies.forEach(e => { e.y += dt * 0.12; ctx.fillStyle="#ff4e80"; ctx.beginPath(); ctx.arc(e.x,e.y,12,0,Math.PI*2); ctx.fill(); });

      bullets.forEach(b => enemies.forEach(e => {
        if (Math.abs(b.x-e.x)<17 && Math.abs(b.y-e.y)<17 && !e.dead) {
          e.dead = true; b.dead = true; hits++; setScore(hits);
        }
      }));
      bullets = bullets.filter(b => b.y > 0 && !b.dead);
      enemies = enemies.filter(e => e.y < 480 && !e.dead);

      if (hits >= 10) {
        running = false;
        finish("🌌 Uzay kurtarıldı! 10 düşmanı yendin. +10 XP!");
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    cleanup = () => {
      running = false;
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("keyup", keyup);
    };
    $("#moreRestart").onclick = startSpace;
  }

  // 7. KULE USTASI
  function startStack() {
    shell(`
      <p style="text-align:center;">Hareket eden bloğu alttaki bloğun üzerine tam denk getir!</p>
      <div id="tower" style="height:300px;max-width:320px;margin:auto;display:flex;flex-direction:column-reverse;align-items:center;justify-content:flex-start;overflow:hidden;background:linear-gradient(#172747,#0c1427);border-radius:14px;padding:8px;"></div>
      <button id="dropBlock" style="display:block;margin:15px auto;padding:14px 30px;font-size:18px;">🧱 BLOĞU BIRAK</button>
    `);

    let width = 180, x = 0, direction = 1, level = 0, running = true;
    const tower = $("#tower");
    let base = document.createElement("div");
    base.style.cssText = "height:22px;width:180px;background:#8b72ff;border-radius:4px;flex-shrink:0;";
    tower.appendChild(base);

    let moving = document.createElement("div");
    moving.style.cssText = `height:22px;width:${width}px;background:#32c9dc;border-radius:4px;flex-shrink:0;position:relative;`;
    tower.appendChild(moving);

    const timer = setInterval(() => {
      if (!running) return;
      x += direction * 4;
      if (x > 120 || x < -120) direction *= -1;
      moving.style.transform = `translateX(${x}px)`;
    }, 25);

    $("#dropBlock").onclick = () => {
      if (!running || completed) return;
      const overlap = Math.max(0, width - Math.abs(x));
      if (overlap < 35) {
        running = false;
        $("#moreFeedback").textContent = "Kule devrildi! Ulaştığın kat: " + level;
        return;
      }
      width = overlap;
      level++;
      setScore(level);
      moving.style.width = width + "px";
      moving.style.transform = "translateX(0)";
      x = 0;
      direction *= -1;

      const next = document.createElement("div");
      next.style.cssText = `height:22px;width:${width}px;background:hsl(${level*37%360} 75% 60%);border-radius:4px;flex-shrink:0;`;
      tower.appendChild(next);

      if (level >= 10) {
        running = false;
        finish("🏆 10 katlı kule yaptın! +10 XP!");
        return;
      }
      moving.style.background = `hsl(${(level*37+170)%360} 75% 60%)`;
    };

    cleanup = () => { running = false; clearInterval(timer); };
    $("#moreRestart").onclick = startStack;
  }

  console.log("PlayTroop: 7 yeni oyun ve kategori filtreleri yüklendi.");
})();
