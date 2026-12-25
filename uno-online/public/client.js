(() => {
  const socket = io({ reconnection: true, reconnectionAttempts: Infinity, reconnectionDelay: 1000, reconnectionDelayMax: 5000, timeout: 20000 });
  const $ = id => document.getElementById(id);
  const entryScreen = $("entryScreen"), lobbyScreen = $("lobbyScreen");
  const startedScreen = $("startedScreen"), gameScreen = $("gameScreen");
  let currentRoom = null, isHost = false, gameState = null, pendingWildId = null, pendingWildOriginRect = null, roomSyncTimer = null, cardActionPending = false, chatUnreadCount = 0, chatIsOpen = false;
  let audioEnabled = true, audioContext = null, lastTurnState = false;
  const soundKey = "playtroop-uno-sound";
  const resumeKey = "playtroop-uno-session";
  function getResumeToken() {
    let token = localStorage.getItem("playtroop-uno-resume-token");
    if (!token) {
      token = (window.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2)));
      localStorage.setItem("playtroop-uno-resume-token", token);
    }
    return token;
  }
  function saveRoomSession(room) {
    if (room) localStorage.setItem(resumeKey, JSON.stringify({ code: room.code, name: playerName() || localStorage.getItem("playtroop-uno-name") || "Oyuncu" }));
  }
  function clearRoomSession() { localStorage.removeItem(resumeKey); localStorage.removeItem("playtroop-uno-resume-token"); }

  function showMessage(target, message) { if ($(target)) $(target).textContent = message || ""; }
  function audio() {
    if (!audioEnabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }
  function tone(freq, duration = .12, type = "sine", volume = .045, delay = 0) {
    const ctx = audio(); if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    gain.gain.setValueAtTime(.0001, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delay + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + delay + duration);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delay); osc.stop(ctx.currentTime + delay + duration + .03);
  }
  function playSound(kind) {
    if (!audioEnabled) return;
    if (kind === "draw") { tone(260,.09,"triangle"); tone(190,.08,"triangle",.035,.08); }
    else if (kind === "play") { tone(520,.07,"sine"); tone(760,.1,"sine",.04,.06); }
    else if (kind === "turn") { tone(660,.12,"sine"); tone(880,.16,"sine",.04,.12); }
    else if (kind === "plus2" || kind === "plus4" || kind === "penalty") {
      tone(180,.22,"sawtooth",.035); tone(125,.28,"triangle",.045,.13);
    } else if (kind === "uno") {
      tone(620,.13,"square",.035); tone(830,.2,"square",.035,.14);
    } else if (kind === "win") {
      [523,659,784,1046].forEach((f,i)=>tone(f,.25,"triangle",.05,i*.14));
    }
  }
  function ensureExtras() {
    if (!$("soundToggle")) {
      const toggle = document.createElement("button");
      toggle.id = "soundToggle"; toggle.className = "sound-toggle";
      toggle.type = "button"; toggle.textContent = "♫ Ses açık";
      document.querySelector(".game-topbar").append(toggle);
      toggle.addEventListener("click", () => {
        audioEnabled = !audioEnabled; localStorage.setItem(soundKey, audioEnabled ? "1" : "0");
        toggle.textContent = audioEnabled ? "♫ Ses açık" : "♪ Ses kapalı";
        if (audioEnabled) { tone(660,.08); }
      });
    }
    if (!$("activityFeed")) {
      const feed = document.createElement("aside"); feed.id = "activityFeed"; feed.className = "activity-feed";
      feed.innerHTML = '<div class="feed-title">CANLI AKIŞ</div><ol></ol>';
      document.querySelector(".table-stage").append(feed);
    }
    if (!$("effectBanner")) {
      const banner = document.createElement("div"); banner.id = "effectBanner"; banner.className = "effect-banner";
      banner.setAttribute("aria-live","assertive"); document.querySelector(".table-stage").append(banner);
    }
    if (!$("socialPanel")) {
      const panel = document.createElement("section");
      panel.id = "socialPanel"; panel.className = "social-panel";
      panel.innerHTML = '<div class="quick-social-row" aria-label="Hızlı emoji tepkileri"><button type="button" data-emoji="👍" aria-label="Beğen">👍</button><button type="button" data-emoji="😂" aria-label="Gül">😂</button><button type="button" data-emoji="👏" aria-label="Alkış">👏</button><button type="button" data-emoji="🔥" aria-label="Ateş">🔥</button><button type="button" data-emoji="😮" aria-label="Şaşır">😮</button><button type="button" data-emoji="😎" aria-label="Havalı">😎</button></div><div id="chatDrawer" class="chat-drawer"><div class="chat-drawer-head"><b>CANLI SOHBET</b><span class="chat-live-dot">●</span></div><div class="chat-box"><ol id="chatMessages" aria-live="polite"></ol><form id="chatForm"><input id="chatInput" maxlength="120" autocomplete="off" placeholder="Mesaj yaz..."><button type="submit" aria-label="Gönder">➤</button></form></div></div>';
      document.querySelector(".table-stage").append(panel);
      chatIsOpen = true;
      chatUnreadCount = 0;
      socket.emit("getChatHistory", {}, result => {
        if (result?.ok) renderChatHistory(result.messages || []);
      });
      panel.querySelectorAll("[data-emoji]").forEach(button => button.addEventListener("click", () => {
        socket.emit("sendReaction", { emoji: button.dataset.emoji }, result => {
          if (!result?.ok) setStatus(result?.error || "Tepki gönderilemedi.");
        });
      }));
      $("chatForm").addEventListener("submit", event => {
        event.preventDefault();
        const input = $("chatInput"), value = input.value.trim();
        if (!value) return;
        socket.emit("chatMessage", { text: value }, result => {
          if (!result?.ok) setStatus(result?.error || "Mesaj gönderilemedi.");
        });
        input.value = ""; input.focus();
      });
    }
    if (!$("fullscreenBtn")) {
      const full = document.createElement("button");
      full.id = "fullscreenBtn"; full.className = "fullscreen-btn";
      full.type = "button"; full.textContent = "⛶ Tam ekran";
      document.querySelector(".game-topbar").insertBefore(full, $("exitGameBtn"));
      full.addEventListener("click", async () => {
        try {
          if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
          else await document.exitFullscreen?.();
        } catch { setStatus("Tam ekran bu tarayıcıda desteklenmiyor."); }
      });
    }
    if (!$("connectionBanner")) {
      const banner = document.createElement("div"); banner.id = "connectionBanner"; banner.className = "connection-banner";
      banner.setAttribute("role","status"); banner.hidden = true; document.body.append(banner);
    }
  }
  function showEffect(kind, text) {
    ensureExtras(); const banner = $("effectBanner");
    banner.textContent = text || "ÖZEL KART!";
    banner.className = "effect-banner effect-" + kind + " visible";
    window.clearTimeout(showEffect.timer);
    showEffect.timer = window.setTimeout(() => banner.classList.remove("visible"), 1650);
    playSound(kind);
  }
  function renderActivity(items) {
    ensureExtras(); const list = $("activityFeed").querySelector("ol");
    list.innerHTML = "";
    (items || []).slice(-6).forEach(item => {
      const li = document.createElement("li");
      li.className = "feed-" + (item.type || "normal");
      li.textContent = item.text;
      list.append(li);
    });
  }
  function playerName() { return $("playerName").value.trim().slice(0, 16); }
  function enterLobby(room) {
    currentRoom = room; saveRoomSession(room); entryScreen.hidden = true; startedScreen.hidden = true;
    gameScreen.hidden = true; lobbyScreen.hidden = false; renderRoom(room);
    if (roomSyncTimer) window.clearInterval(roomSyncTimer);
    // Keep the lobby roster authoritative even if a roomUpdate packet is missed.
    roomSyncTimer = window.setInterval(() => {
      if (!currentRoom || !socket.connected) return;
      socket.timeout(8000).emit("getRoom", {}, (error, result) => {
        if (error) {
          showMessage("lobbyMessage", "Sunucu yanıt vermiyor. Bağlantı yeniden deneniyor…");
          return;
        }
        if (!result?.ok) {
          showMessage("lobbyMessage", result?.error || "Oda bilgisi alınamadı.");
          return;
        }
        if (currentRoom && result.room?.code === currentRoom.code) renderRoom(result.room);
      });
    }, 2500);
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
      if (player.isBot) {
        const tag = document.createElement("span"); tag.className = "host-tag bot-tag";
        tag.textContent = "BOT"; item.append(tag);
      }
      if (player.isHost) {
        const tag = document.createElement("span"); tag.className = "host-tag";
        tag.textContent = "KURUCU"; item.append(tag);
      }
      $("playerList").append(item);
    });
    $("startGameBtn").hidden = !isHost;
    $("startGameBtn").disabled = room.players.length < 1 || room.started;
    showMessage("lobbyMessage", room.started ? "Oyun başlatıldı." :
      room.players.length === 1 ? "Tek başına başlatırsan 3 bot eklenir. Arkadaşların katılırsa yalnızca gerçek oyuncular oynar." :
      room.players.length < 4 ? "Şu anda " + room.players.length + " gerçek oyuncusunuz. Oyun bu oyuncu sayısıyla başlayacak; bot eklenmeyecek. İsterseniz diğer arkadaşlarınızı da bekleyebilirsiniz." :
      "4 gerçek oyuncu tamamlandı. Oyunu başlatabilirsiniz.");
  }
  function handleRoomResult(error, result) {
    if (error) return showMessage("entryMessage", "Sunucu yanıt vermedi. Bağlantını kontrol edip tekrar dene.");
    if (!result || !result.ok) return showMessage("entryMessage", result?.error || "İşlem gerçekleştirilemedi.");
    showMessage("entryMessage", ""); enterLobby(result.room);
  }
  function requestRoomAction(eventName, payload) {
    if (!socket.connected) {
      showMessage("entryMessage", "UNO sunucusuna bağlanılıyor. Birkaç saniye sonra tekrar dene.");
      return;
    }
    showMessage("entryMessage", "Bağlanıyor…");
    localStorage.setItem("playtroop-uno-name", playerName());
    socket.timeout(12000).emit(eventName, { ...payload, resumeToken: getResumeToken() }, handleRoomResult);
  }

  $("createRoomBtn").addEventListener("click", () => {
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    requestRoomAction("createRoom", { name: playerName() });
  });
  $("joinRoomBtn").addEventListener("click", () => {
    const code = $("roomCode").value.trim();
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    if (!/^\d{4}$/.test(code)) return showMessage("entryMessage", "4 haneli oda kodunu gir.");
    requestRoomAction("joinRoom", { name: playerName(), code });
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
    if (roomSyncTimer) { window.clearInterval(roomSyncTimer); roomSyncTimer = null; }
    socket.emit("leaveRoom"); currentRoom = null; gameState = null; clearRoomSession();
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
  function canPlayOnClient(card) { return !!card && (card.color === "wild" || card.color === gameState?.currentColor || card.value === gameState?.discard?.value); }
  function cardLabel(card) {
    return ({ skip: "Engelle", reverse: "Yön Değiştir", "+2": "+2", "+4": "+4", wild: "Renk Jokeri" })[card.value] || card.value;
  }
  function cardMarkup(card, index, small = false) {
    const node = document.createElement(small ? "div" : "button");
    if (!small) node.type = "button";
    node.className = "playing-card card-" + card.color + (small ? " sample-discard" : "");
    if (!small) node.dataset.cardId = card.id;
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
    return node;
  }

  // Tek bir delegasyon dinleyicisi: her render'da yeniden oluşturulan kartlarda
  // eski/stale click closure birikmesini önler.
  $("playerHand").addEventListener("click", event => {
    const node = event.target.closest(".playing-card[data-card-id]");
    if (!node || node.disabled || !gameState) return;
    const card = gameState.hand.find(item => item.id === node.dataset.cardId);
    if (!card) return;
    event.preventDefault();
    chooseCard(card, node);
  });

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
    const challenge = document.createElement("button"); challenge.id = "challengeWild4Btn"; challenge.className = "game-action call-uno-action";
    challenge.textContent = "+4'E İTİRAZ ET"; challenge.hidden = true;
    const accept = document.createElement("button"); accept.id = "acceptWild4Btn"; accept.className = "game-action secondary-action";
    accept.textContent = "+4'Ü KABUL ET"; accept.hidden = true;
    const uno = document.createElement("button"); uno.id = "unoActionBtn"; uno.className = "game-action uno-action";
    uno.textContent = "UNO!"; uno.hidden = true;
    const call = document.createElement("button"); call.id = "callUnoBtn"; call.className = "game-action call-uno-action";
    call.textContent = "UNO DEMEDİ! +2"; call.hidden = true;
    actions.append(draw, pass, challenge, accept, uno, call, restart);
    seat.insertBefore(status, seat.querySelector(".hand-area"));
    seat.insertBefore(actions, seat.querySelector(".hand-help"));
    draw.addEventListener("click", () => {
      playSound("draw");
      socket.emit("drawCard", {}, result => {
        if (!result?.ok) setStatus(result?.error || "Kart çekilemedi.");
        else if (result.playable) setStatus("Çektiğin kartı oynayabilir veya sıranı geçebilirsin.");
      });
    });
    pass.addEventListener("click", () => socket.emit("passTurn", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Sıra geçirilemedi.");
    }));
    restart.addEventListener("click", () => socket.emit("restartGame", {}, result => {
      if (!result?.ok) setStatus(result?.error || "Yeni el başlatılamadı.");
    }));
    uno.addEventListener("click", () => socket.emit("sayUno", {}, result => {
      if (!result?.ok) setStatus(result?.error || "UNO denemesi başarısız.");
    }));
    call.addEventListener("click", () => socket.emit("callUno", {}, result => {
      if (!result?.ok) setStatus(result?.error || "UNO cezası verilemedi.");
    }));
    challenge.addEventListener("click", () => socket.emit("challengeWild4", {}, result => {
      if (!result?.ok) setStatus(result?.error || "+4 itirazı yapılamadı.");
    }));
    accept.addEventListener("click", () => socket.emit("acceptWild4", {}, result => {
      if (!result?.ok) setStatus(result?.error || "+4 cezası kabul edilemedi.");
    }));
  }
  function setStatus(message) { if ($("turnStatus")) $("turnStatus").textContent = message; }
  function updateChatUnread() {
    const badge = $("chatUnread"); if (!badge) return;
    badge.hidden = chatUnreadCount < 1; badge.textContent = chatUnreadCount > 9 ? "9+" : String(chatUnreadCount);
    $("chatToggle")?.classList.toggle("has-unread", chatUnreadCount > 0);
  }
  function renderChatHistory(messages) {
    const list = $("chatMessages"); if (!list) return;
    list.innerHTML = ""; (messages || []).slice(-50).forEach(message => appendChatMessage(message, false));
    list.scrollTop = list.scrollHeight;
  }
  function appendChatMessage(message, notify = true) {
    const list = $("chatMessages"); if (!list) return;
    const item = document.createElement("li");
    const name = document.createElement("b"); name.textContent = (message.name || "Oyuncu") + ": ";
    const body = document.createElement("span"); body.textContent = message.text || "";
    item.append(name, body); list.append(item);
    while (list.children.length > 50) list.firstElementChild.remove();
    list.scrollTop = list.scrollHeight;
    if (notify && message.senderId !== socket.id && !chatIsOpen) {
      chatUnreadCount++; updateChatUnread(); playSound("draw");
      if (document.hidden && "Notification" in window && Notification.permission === "granted") {
        try { new Notification("PlayTroop UNO — " + (message.name || "Oyuncu"), { body: message.text || "Yeni mesaj" }); } catch {}
      }
      document.title = "(" + chatUnreadCount + ") PlayTroop UNO";
    }
  }
  function chooseCard(card, element) {
    if (!gameState?.isMyTurn || cardActionPending || gameState.pendingWild4From || gameState.mustChooseStartColor) return;
    if (!gameState.hand.some(item => item.id === card.id)) return;
    if (!canPlayOnClient(card)) {
      setStatus("Bu kart masadaki renge veya sembole uymuyor. Uygun bir kart seç ya da desteden kart çek.");
      return;
    }
    if (gameState.drawnCardId && gameState.drawnCardId !== card.id) {
      setStatus("Kart çektikten sonra yalnızca çektiğin kartı oynayabilirsin.");
      return;
    }
    if (card.color === "wild") {
      pendingWildId = card.id;
      pendingWildOriginRect = element?.getBoundingClientRect?.() || null;
      $("colorModal").hidden = false;
      return;
    }
    submitCard(card.id, null, element);
  }
  function animateAcceptedCard(originRect, visualCard) {
    const target = $("discardPile");
    if (!originRect || !target || !visualCard) return;
    const targetRect = target.getBoundingClientRect();
    const ghost = visualCard;
    ghost.classList.add("accepted-card-flight");
    ghost.disabled = false;
    Object.assign(ghost.style, {
      position: "fixed", left: originRect.left + "px", top: originRect.top + "px",
      width: originRect.width + "px", height: originRect.height + "px",
      margin: "0", zIndex: "9999", pointerEvents: "none",
      transition: "transform .42s cubic-bezier(.2,.75,.25,1),opacity .42s ease",
      transform: "translate(0,0) scale(1)", opacity: "1"
    });
    document.body.append(ghost);
    const dx = targetRect.left + targetRect.width / 2 - (originRect.left + originRect.width / 2);
    const dy = targetRect.top + targetRect.height / 2 - (originRect.top + originRect.height / 2);
    requestAnimationFrame(() => {
      ghost.style.transform = "translate(" + dx + "px," + dy + "px) scale(.72) rotate(8deg)";
      ghost.style.opacity = ".15";
    });
    window.setTimeout(() => ghost.remove(), 470);
  }
  function submitCard(cardId, chosenColor, element) {
    if (cardActionPending || !gameState?.isMyTurn) return;
    cardActionPending = true;
    const sourceCard = element || [...document.querySelectorAll("#playerHand .playing-card")].find(node => node.dataset.cardId === cardId);
    const visualCard = sourceCard?.cloneNode(true) || null;
    const originRect = element?.getBoundingClientRect?.() || pendingWildOriginRect || sourceCard?.getBoundingClientRect?.() || null;
    pendingWildOriginRect = null;
    document.querySelectorAll("#playerHand .playing-card").forEach(card => { card.disabled = true; });
    setStatus("Kart hamlesi kontrol ediliyor…");
    socket.timeout(12000).emit("playCard", { cardId, chosenColor }, (error, result) => {
      cardActionPending = false;
      if (error || !result?.ok) {
        if (result?.state) renderGame(result.state);
        else if (gameState) renderGame(gameState);
        setStatus(result?.error || "Sunucu hamleyi onaylamadı. Kart elinde kaldı; bağlantıyı kontrol edip yeniden dene.");
        return;
      }
      // Kart yalnızca sunucu kartı discard destesine taşıdığını onayladıktan sonra uçar.
      if (result.state) renderGame(result.state);
      animateAcceptedCard(originRect, visualCard);
    });
  }
  document.querySelectorAll(".color-choice").forEach(button => {
    button.addEventListener("click", () => {
      if (!pendingWildId) return;
      const id = pendingWildId, color = button.dataset.color;
      pendingWildId = null; $("colorModal").hidden = true;
      if (id === "__start__") {
        socket.emit("chooseStartColor", { color }, result => {
          if (!result?.ok) setStatus(result?.error || "Açılış rengi seçilemedi.");
        });
        return;
      }
      submitCard(id, color, null);
    });
  });
  $("closeColorModal").addEventListener("click", () => {
    // The opening Wild has no card to tap again; its color choice is mandatory.
    if (pendingWildId === "__start__") return;
    pendingWildId = null; pendingWildOriginRect = null; $("colorModal").hidden = true;
  });
  $("colorModal").addEventListener("click", event => {
    if (event.target === $("colorModal") && pendingWildId !== "__start__") {
      pendingWildId = null; $("colorModal").hidden = true;
    }
  });

  function updateHandLayout(count) {
    const hand = $("playerHand");
    if (!hand) return;
    const available = Math.max(1, hand.clientWidth - 24);
    const mobile = window.matchMedia("(max-width: 650px)").matches;
    const maxWidth = mobile ? 66 : 78;
    // Keep the complete hand inside the viewport, even with 20+ cards.
    const cardWidth = Math.min(maxWidth, available / Math.max(1, 0.70 * count + 0.30));
    hand.style.setProperty("--hand-card-width", cardWidth.toFixed(1) + "px");
    hand.style.setProperty("--hand-card-height", (cardWidth * 1.5).toFixed(1) + "px");
    hand.style.setProperty("--hand-overlap", (cardWidth * 0.30).toFixed(1) + "px");
    hand.classList.toggle("many-cards", count > 8);
  }

  window.addEventListener("resize", () => {
    if (gameState) updateHandLayout(gameState.hand.length);
  });

  function renderGame(state) {
    if (!state) return;
    gameState = state;
    ensureGameControls(); ensureExtras();
    if (state.mustChooseStartColor && !pendingWildId) {
      pendingWildId = "__start__";
      $("colorModal").hidden = false;
    }
    $("closeColorModal").hidden = !!state.mustChooseStartColor;
    $("gameRoomCode").textContent = state.code;
    const me = state.players.find(p => p.id === socket.id);
    $("myPlayerName").textContent = me?.name || playerName() || "Sen";
    $("myAvatar").textContent = $("myPlayerName").textContent.charAt(0).toLocaleUpperCase("tr-TR");
    $("handCount").textContent = state.hand.length;
    const myMeta = document.querySelector(".my-player span");
    if (myMeta) myMeta.textContent = "Elin: " + state.hand.length + " • " + (state.myScore || 0) + " puan";
    updateHandLayout(state.hand.length);
    $("playerHand").innerHTML = "";
    state.hand.forEach((card, index) => {
      const node = cardMarkup(card, index);
      const playable = state.isMyTurn && !cardActionPending && !state.mustChooseStartColor && !state.pendingWild4From && (!state.drawnCardId || card.id === state.drawnCardId) && canPlayOnClient(card);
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
      box.querySelector(".op-info b").textContent = p.name + (p.isBot ? " 🤖" : "");
      box.querySelector(".op-info span").textContent = p.cardCount + " kart • " + (p.score || 0) + " puan";
      box.querySelector(".op-avatar").textContent = p.name.charAt(0).toLocaleUpperCase("tr-TR");
      box.classList.toggle("active-turn", p.isCurrent);
      let turnBadge = box.querySelector(".turn-indicator");
      if (!turnBadge) {
        turnBadge = document.createElement("small");
        turnBadge.className = "turn-indicator";
        turnBadge.setAttribute("aria-live", "polite");
        box.querySelector(".op-info").append(turnBadge);
      }
      turnBadge.textContent = p.isCurrent ? "SIRA ONDA" : "";
      turnBadge.hidden = !p.isCurrent;
    });
    const myPlayerSeat = document.querySelector(".my-player");
    myPlayerSeat.classList.toggle("active-turn", !!state.isMyTurn && !state.winnerId);
    const myTurnLabel = document.querySelector(".your-turn");
    myTurnLabel.textContent = state.winnerId ? "EL BİTTİ" : state.isMyTurn ? "SIRA SENDE" : "BEKLENİYOR";
    const activeColor = state.startWildPending ? "Renk seçiliyor" :
      (({red:"Kırmızı",blue:"Mavi",green:"Yeşil",yellow:"Sarı"})[state.currentColor] || state.currentColor || "—");
    const status = state.winnerId
      ? (state.matchWinnerId
          ? (state.matchWinnerId === socket.id ? "🏆 Tebrikler! Maçı 500 puanla kazandın." : "🏆 " + state.matchWinnerName + " maçı 500 puanla kazandı.")
          : (state.winnerId === socket.id ? "🎉 Bu eli sen kazandın!" : "🏆 " + state.winnerName + " bu eli kazandı."))
      : state.startWildPending
        ? "Açılış Jokeri: ilk oyuncu renk seçiyor."
        : state.canChallenge
          ? state.pendingWild4From + " +4 oynadı. İtiraz edebilir veya 4 kart çekmeyi kabul edebilirsin."
        : state.isMyTurn
          ? state.canPass ? "Çektiğin kartı oyna veya sıranı geçir." : "Sıra sende! Kart oyna ya da istersen kart çek."
          : (state.players.find(p => p.isCurrent)?.name || "Rakip") + " oynuyor.";
    setStatus(status + "  •  Aktif renk: " + activeColor);
    $("drawActionBtn").hidden = !state.canDraw;
    $("passActionBtn").hidden = !state.canPass;
    $("restartActionBtn").hidden = !state.winnerId;
    $("restartActionBtn").disabled = !state.canRestart;
    $("unoActionBtn").hidden = !state.unoPendingForMe;
    $("callUnoBtn").hidden = !state.canCallUno;
    $("challengeWild4Btn").hidden = !state.canChallenge;
    $("acceptWild4Btn").hidden = !state.canAcceptWild4;
    renderActivity(state.activity);
    if (state.isMyTurn && !lastTurnState) playSound("turn");
    lastTurnState = state.isMyTurn;
    $("drawPile").disabled = !state.canDraw;
    $("drawPile").setAttribute("aria-label", state.canDraw ? "Desteden kart çek" : "Şu anda kart çekemezsin");
    document.querySelector(".table-label").innerHTML = 'OYUN MASASI <span>•</span> CANLI OYUN';
    document.querySelector(".demo-note").textContent = "Sıra yönü: " + (state.direction === 1 ? "Saat yönü" : "Saat yönünün tersi") + " • Deste: " + state.deckCount;
    document.querySelector(".hand-help").textContent = state.isMyTurn
      ? "Kartı seçerek oyna • Uymuyorsa desteden kart çek"
      : "Rakibin hamlesi bekleniyor";
  }

  $("drawPile").addEventListener("click", () => {
    playSound("draw");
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
  socket.on("chatHistory", messages => { ensureExtras(); renderChatHistory(messages || []); });
  socket.on("chatMessage", message => { ensureExtras(); appendChatMessage(message, true); });
  socket.on("playerReaction", reaction => {
    ensureExtras();
    const toast = document.createElement("div");
    toast.className = "reaction-toast";
    toast.textContent = reaction.emoji + "  " + reaction.name;
    document.querySelector(".table-stage").append(toast);
    window.setTimeout(() => toast.remove(), 1800);
  });
  socket.on("gameEffect", effect => {
    if (effect.kind === "play") playSound("play");
    else showEffect(effect.kind, effect.text);
  });
  let resumeInFlight = false;
  socket.on("connect", () => {
    ensureExtras();
    if (!chatIsOpen) updateChatUnread();
    const banner = $("connectionBanner");
    if (socket.recovered) {
      banner.textContent = "Bağlantı yeniden kuruldu; oyun oturumu korundu.";
      banner.hidden = false;
      window.setTimeout(() => { if (banner.textContent.includes("oturumu korundu")) banner.hidden = true; }, 1800);
      showMessage("entryMessage", "");
      return;
    }

    // Socket.IO recovery is not guaranteed after a mobile network switch or a
    // reconnect outside the recovery window. Always reclaim the seat by token,
    // even when currentRoom still contains stale client-side data.
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(resumeKey) || "null"); } catch { saved = null; }
    const token = localStorage.getItem("playtroop-uno-resume-token");
    const savedCode = currentRoom?.code || saved?.code;
    if (savedCode && token && !resumeInFlight) {
      resumeInFlight = true;
      const nameInput = $("playerName");
      if (nameInput && !nameInput.value) nameInput.value = saved?.name || localStorage.getItem("playtroop-uno-name") || "";
      banner.textContent = "Bağlantı kuruldu. Oyun odan geri yükleniyor…";
      banner.hidden = false;
      socket.timeout(15000).emit("resumeRoom", { resumeToken: token, code: savedCode }, (error, result) => {
        resumeInFlight = false;
        if (error || !result?.ok) {
          // Do not pretend the old room is still active. Keep its code visible
          // so the player can retry joining if the server still has that room.
          currentRoom = null; gameState = null;
          if ($("roomCode")) $("roomCode").value = savedCode;
          lobbyScreen.hidden = true; startedScreen.hidden = true; gameScreen.hidden = true;
          entryScreen.hidden = false;
          banner.textContent = result?.error || "Bağlantı kuruldu ancak oda bilgisi sunucuda bulunamadı. Oda koduyla yeniden katılmayı dene.";
          banner.hidden = false;
          return;
        }
        enterLobby(result.room);
        if (result.room.started) {
          lobbyScreen.hidden = true; entryScreen.hidden = true;
          startedScreen.hidden = true; gameScreen.hidden = false;
        }
        banner.textContent = "Oda bağlantısı geri yüklendi.";
        banner.hidden = false;
        window.setTimeout(() => { if (banner.textContent === "Oda bağlantısı geri yüklendi.") banner.hidden = true; }, 2200);
      });
    } else if (!savedCode) {
      banner.hidden = true;
    }
    showMessage("entryMessage", "");
  });
  socket.on("connectionNotice", () => {
    $("connectionBanner").textContent = "Yeniden bağlandın. Oyuna devam edebilirsin.";
    $("connectionBanner").hidden = false;
    window.setTimeout(() => $("connectionBanner").hidden = true, 2200);
  });
  socket.on("connect_error", () => {
    ensureExtras();
    $("connectionBanner").textContent = "Sunucuya bağlanılamıyor. Yeniden bağlanmayı deniyoruz…";
    $("connectionBanner").hidden = false;
  });
  socket.on("disconnect", reason => {
    if (currentRoom) {
      ensureExtras();
      $("connectionBanner").textContent = "Bağlantı kesildi. Oyun koltuğun 90 saniye korunacak; yeniden bağlanılıyor…";
      $("connectionBanner").hidden = false;
    }
  });
  socket.io.on("reconnect_failed", () => {
    if ($("connectionBanner")) $("connectionBanner").textContent = "Bağlantı kurulamadı. Sayfayı yenileyip tekrar dene.";
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = "PlayTroop UNO"; });
  const savedName = localStorage.getItem("playtroop-uno-name");
  if (savedName && $("playerName")) $("playerName").value = savedName;
  audioEnabled = localStorage.getItem(soundKey) !== "0";
  window.addEventListener("pointerdown", () => { if (audioEnabled) audio(); }, { once: true });
})();