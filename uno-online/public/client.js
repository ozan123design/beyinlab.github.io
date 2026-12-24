(() => {
  const socket = io();
  const $ = id => document.getElementById(id);
  const entryScreen = $("entryScreen"), lobbyScreen = $("lobbyScreen");
  const startedScreen = $("startedScreen"), gameScreen = $("gameScreen");
  let currentRoom = null, isHost = false, gameState = null, pendingWildId = null;

  function showMessage(target, message) { $(target).textContent = message || ""; }
  function playerName() { return $("playerName").value.trim().slice(0, 16); }
  function enterLobby(room) {
    currentRoom = room; entryScreen.hidden = true; startedScreen.hidden = true;
    gameScreen.hidden = true; lobbyScreen.hidden = false; renderRoom(room);
  }
  function renderRoom(room) {
    if (!room) return;
    currentRoom = room; isHost = room.hostId === socket.id;
    $("visibleRoomCode").textContent = room.code;
    $("playerCount").textContent = room.players.length + "/4";
    $("playerList").innerHTML = "";
    room.players.forEach(player => {
      const item = document.createElement("li");
      const avatar = document.createElement("span");
      avatar.className = "player-avatar";
      avatar.textContent = player.name.charAt(0).toLocaleUpperCase("tr-TR");
      const name = document.createElement("span");
      name.className = "player-name"; name.textContent = player.name;
      item.append(avatar, name);
      if (player.isHost) {
        const tag = document.createElement("span"); tag.className = "host-tag";
        tag.textContent = "KURUCU"; item.append(tag);
      }
      $("playerList").append(item);
    });
    $("startGameBtn").hidden = !isHost;
    $("startGameBtn").disabled = room.players.length < 2 || room.started;
    showMessage("lobbyMessage", room.started ? "Oyun başlatıldı." :
      room.players.length < 2 ? "Başlamak için en az 2 oyuncu gerekli." :
      "Oyuncular hazır. Kurucu oyunu başlatabilir.");
  }
  function handleRoomResult(result) {
    if (!result || !result.ok) return showMessage("entryMessage", result?.error || "İşlem gerçekleştirilemedi.");
    showMessage("entryMessage", ""); enterLobby(result.room);
  }

  $("createRoomBtn").addEventListener("click", () => {
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    socket.emit("createRoom", { name: playerName() }, handleRoomResult);
  });
  $("joinRoomBtn").addEventListener("click", () => {
    const code = $("roomCode").value.trim();
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    if (!/^\d{4}$/.test(code)) return showMessage("entryMessage", "4 haneli oda kodunu gir.");
    socket.emit("joinRoom", { name: playerName(), code }, handleRoomResult);
  });
  $("roomCode").addEventListener("input", event => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 4);
  });
  $("copyCodeBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(currentRoom.code);
      $("copyCodeBtn").textContent = "Kopyalandı ✓";
      setTimeout(() => $("copyCodeBtn").textContent = "Kodu Kopyala", 1400);
    } catch { showMessage("lobbyMessage", "Kod: " + currentRoom.code); }
  });
  $("startGameBtn").addEventListener("click", () => socket.emit("startGame", {}, result => {
    if (!result?.ok) showMessage("lobbyMessage", result?.error || "Oyun başlatılamadı.");
  }));
  function leaveRoom() {
    socket.emit("leaveRoom"); currentRoom = null; gameState = null;
    lobbyScreen.hidden = true; startedScreen.hidden = true; gameScreen.hidden = true;
    entryScreen.hidden = false;
  }
  $("leaveRoomBtn").addEventListener("click", () => {
    leaveRoom(); showMessage("entryMessage", "Odadan ayrıldın.");
  });
  $("exitGameBtn").addEventListener("click", () => {
    leaveRoom(); showMessage("entryMessage", "Oyundan ayrıldın.");
  });

  function iconSvg(type) {
    const paths = {
      skip: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
      reverse: '<path d="M4 8h13l-3-3m6 11H7l3 3"/><path d="M17 5a8 8 0 0 1 3 11M7 19a8 8 0 0 1-3-11"/>',
      plus2: '<path d="M5 7h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h11"/><path d="M17 15v8m-4-4h8"/>',
      plus4: '<path d="M12 3 15 9 22 10 17 15 18 22 12 19 6 22 7 15 2 10 9 9Z"/><path d="M12 7v8m-4-4h8"/>',
      wild: '<path d="M12 3 15 9 22 10 17 15 18 22 12 19 6 22 7 15 2 10 9 9Z"/>'
    };
    return '<span class="card-icon"><svg viewBox="0 0 24 24" aria-hidden="true">' + paths[type] + '</svg></span>';
  }
  function cardLabel(card) {
    return ({ skip: "Engelle", reverse: "Yön Değiştir", "+2": "+2", "+4": "+4", wild: "Renk Jokeri" })[card.value] || card.value;
  }
  function cardMarkup(card, index, small = false) {
    const node = document.createElement(small ? "div" : "button");
    if (!small) node.type = "button";
    node.className = "playing-card card-" + card.color + (small ? " sample-discard" : "");
    node.setAttribute("aria-label", cardLabel(card) + " " + card.color);
    let center;
    if (card.value === "skip") center = iconSvg("skip");
    else if (card.value === "reverse") center = iconSvg("reverse");
    else if (card.value === "+2") center = iconSvg("plus2");
    else if (card.value === "+4") center = iconSvg("plus4");
    else if (card.value === "wild") center = iconSvg("wild");
    else center = '<span class="card-oval">' + card.value + '</span>';
    const corner = card.value === "reverse" ? "↻" : card.value === "skip" ? "⊘" : card.value;
    node.innerHTML = '<span class="corner top">' + corner + '</span>' + center +
      '<span class="corner bottom">' + corner + '</span>';
    if (!small) node.addEventListener("click", () => chooseCard(card, node));
    return node;
  }

  function ensureGameControls() {
    if ($("turnStatus")) return;
    const seat = document.querySelector(".my-seat");
    const status = document.createElement("div");
    status.id = "turnStatus"; status.className = "turn-status"; status.setAttribute("role", "status");
    const actions = document.createElement("div"); actions.className = "game-actions";
    const draw = document.createElement("button"); draw.id = "drawActionBtn"; draw.className = "game-action";
    draw.textContent = "Kart Çek";
    const pass = document.createElement("button"); pass.id = "passActionBtn"; pass.className = "game-action secondary-action";
    pass.textContent = "Sırayı Geç"; pass.hidden = true;
    const restart = document.createElement("button"); restart.id = "restartActionBtn"; restart.className = "game-action restart-action";
    restart.textContent = "Tekrar Oyna"; restart.hidden = true;
    actions.append(draw, pass, restart);
    seat.insertBefore(status, seat.querySelector(".hand-area"));
    seat.insertBefore(actions, seat.querySelector(".hand-help"));
    draw.addEventListener("click", () => socket.emit("drawCard", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Kart çekilemedi.");
      else if (result.playable) setStatus("Çektiğin kartı oynayabilir veya sıranı geçebilirsin.");
    }));
    pass.addEventListener("click", () => socket.emit("passTurn", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Sıra geçirilemedi.");
    }));
    restart.addEventListener("click", () => socket.emit("restartGame", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Yeni el başlatılamadı.");
    }));
  }
  function setStatus(message) { if ($("turnStatus")) $("turnStatus").textContent = message; }
  function chooseCard(card, element) {
    if (!gameState?.isMyTurn) return;
    if (card.color === "wild") {
      pendingWildId = card.id; $("colorModal").hidden = false; return;
    }
    submitCard(card.id, null, element);
  }
  function submitCard(cardId, chosenColor, element) {
    if (element) {
      const target = $("discardPile").getBoundingClientRect();
      const source = element.getBoundingClientRect();
      element.style.setProperty("--fly-x", (target.left + target.width / 2 - source.left - source.width / 2) + "px");
      element.style.setProperty("--fly-y", (target.top + target.height / 2 - source.top - source.height / 2) + "px");
      element.style.setProperty("--fly-r", (Math.random() * 20 - 10) + "deg");
      element.classList.add("is-playing");
    }
    socket.emit("playCard", { cardId, chosenColor }, result => {
      if (!result?.ok) {
        if (element) element.classList.remove("is-playing");
        setStatus(result?.error || "Kart oynanamadı.");
      }
    });
  }
  document.querySelectorAll(".color-choice").forEach(button => {
    button.addEventListener("click", () => {
      if (!pendingWildId) return;
      const id = pendingWildId, color = button.dataset.color;
      pendingWildId = null; $("colorModal").hidden = true;
      submitCard(id, color, null);
    });
  });
  $("closeColorModal").addEventListener("click", () => {
    pendingWildId = null; $("colorModal").hidden = true;
  });
  $("colorModal").addEventListener("click", event => {
    if (event.target === $("colorModal")) {
      pendingWildId = null; $("colorModal").hidden = true;
    }
  });

  function renderGame(state) {
    if (!state) return;
    gameState = state;
    ensureGameControls();
    $("gameRoomCode").textContent = state.code;
    const me = state.players.find(p => p.id === socket.id);
    $("myPlayerName").textContent = me?.name || playerName() || "Sen";
    $("myAvatar").textContent = $("myPlayerName").textContent.charAt(0).toLocaleUpperCase("tr-TR");
    $("handCount").textContent = state.hand.length;
    $("playerHand").innerHTML = "";
    state.hand.forEach((card, index) => {
      const node = cardMarkup(card, index);
      const playable = state.isMyTurn && (!state.drawnCardId || card.id === state.drawnCardId);
      node.disabled = !playable;
      node.classList.toggle("card-unplayable", !playable);
      $("playerHand").append(node);
    });
    const pile = $("discardPile"); pile.innerHTML = "";
    pile.append(cardMarkup(state.discard, 0, true));
    $("drawPile").querySelector(".deck-count").textContent = state.deckCount + " KART";
    $("drawPile").disabled = !state.canDraw;
    $("drawPile").style.opacity = state.canDraw ? "1" : ".55";

    const opponents = state.players.filter(p => p.id !== socket.id);
    const positions = ["top", "left", "right"];
    const boxes = [...document.querySelectorAll(".opponent")];
    boxes.forEach((box, i) => {
      const p = opponents[i];
      box.hidden = !p;
      if (!p) return;
      box.querySelector(".op-info b").textContent = p.name;
      box.querySelector(".op-info span").textContent = p.cardCount + " kart";
      box.querySelector(".op-avatar").textContent = p.name.charAt(0).toLocaleUpperCase("tr-TR");
      box.classList.toggle("active-turn", p.isCurrent);
    });
    const activeColor = ({red:"Kırmızı",blue:"Mavi",green:"Yeşil",yellow:"Sarı"})[state.currentColor] || state.currentColor;
    const status = state.winnerId
      ? (state.winnerId === socket.id ? "🎉 UNO! Bu eli sen kazandın." : "🏆 " + state.winnerName + " bu eli kazandı.")
      : state.isMyTurn
        ? state.canPass ? "Çektiğin kartı oyna veya sıranı geçir." : "Sıra sende! Uyan bir kart oyna ya da kart çek."
        : (state.players.find(p => p.isCurrent)?.name || "Rakip") + " oynuyor.";
    setStatus(status + "  •  Aktif renk: " + activeColor);
    $("drawActionBtn").hidden = !state.canDraw;
    $("passActionBtn").hidden = !state.canPass;
    $("restartActionBtn").hidden = !state.winnerId;
    $("restartActionBtn").disabled = !state.canRestart;
    $("drawPile").disabled = !state.canDraw;
    $("drawPile").setAttribute("aria-label", state.canDraw ? "Desteden kart çek" : "Şu anda kart çekemezsin");
    document.querySelector(".table-label").innerHTML = 'OYUN MASASI <span>•</span> CANLI OYUN';
    document.querySelector(".demo-note").textContent = "Sıra yönü: " + (state.direction === 1 ? "Saat yönü" : "Saat yönünün tersi") + " • Deste: " + state.deckCount;
    document.querySelector(".hand-help").textContent = state.isMyTurn
      ? "Kartı seçerek oyna • Uymuyorsa desteden kart çek"
      : "Rakibin hamlesi bekleniyor";
  }

  $("drawPile").addEventListener("click", () => {
    socket.emit("drawCard", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Kart çekilemedi.");
      else if (result.playable) setStatus("Çektiğin kartı oynayabilir veya sıranı geçebilirsin.");
    });
  });
  socket.on("roomUpdate", room => {
    if (currentRoom && room.code === currentRoom.code) renderRoom(room);
  });
  socket.on("gameStarted", () => {
    lobbyScreen.hidden = true; entryScreen.hidden = true; startedScreen.hidden = true;
    gameScreen.hidden = false;
  });
  socket.on("gameState", renderGame);
  socket.on("connect", () => showMessage("entryMessage", ""));
  socket.on("connect_error", () => showMessage("entryMessage", "Sunucuya bağlanılamadı. Biraz sonra tekrar dene."));
  socket.on("disconnect", () => {
    if (currentRoom) {
      lobbyScreen.hidden = true; startedScreen.hidden = true; gameScreen.hidden = true;
      entryScreen.hidden = false; currentRoom = null; gameState = null;
      showMessage("entryMessage", "Bağlantı kesildi. Lütfen yeniden bağlan.");
    }
  });
})();