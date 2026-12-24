(() => {
  const socket = io();
  const $ = id => document.getElementById(id);
  const entryScreen = $("entryScreen");
  const lobbyScreen = $("lobbyScreen");
  const startedScreen = $("startedScreen");
  const gameScreen = $("gameScreen");
  let currentRoom = null;
  let isHost = false;
  let demoHand = [];
  let pendingWildCard = null;

  const demoCards = [
    { color: "red", value: "5", label: "5" },
    { color: "blue", value: "2", label: "2" },
    { color: "green", value: "skip", label: "Engelle" },
    { color: "yellow", value: "9", label: "9" },
    { color: "wild", value: "wild", label: "Renk" },
    { color: "red", value: "reverse", label: "Yön" },
    { color: "blue", value: "+2", label: "+2" },
    { color: "wild", value: "+4", label: "+4" }
  ];

  function showMessage(target, message) { $(target).textContent = message || ""; }
  function playerName() { return $("playerName").value.trim().slice(0, 16); }

  function enterLobby(room) {
    currentRoom = room;
    entryScreen.hidden = true;
    startedScreen.hidden = true;
    gameScreen.hidden = true;
    lobbyScreen.hidden = false;
    renderRoom(room);
  }

  function renderRoom(room) {
    if (!room) return;
    currentRoom = room;
    isHost = room.hostId === socket.id;
    $("visibleRoomCode").textContent = room.code;
    $("playerCount").textContent = room.players.length + "/4";
    $("playerList").innerHTML = "";
    room.players.forEach(player => {
      const item = document.createElement("li");
      const avatar = document.createElement("span");
      avatar.className = "player-avatar";
      avatar.textContent = player.name.charAt(0).toLocaleUpperCase("tr-TR");
      const name = document.createElement("span");
      name.className = "player-name";
      name.textContent = player.name;
      item.append(avatar, name);
      if (player.isHost) {
        const tag = document.createElement("span");
        tag.className = "host-tag";
        tag.textContent = "KURUCU";
        item.append(tag);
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
    if (!result || !result.ok) {
      showMessage("entryMessage", result?.error || "İşlem gerçekleştirilemedi.");
      return;
    }
    showMessage("entryMessage", "");
    enterLobby(result.room);
  }

  $("createRoomBtn").addEventListener("click", () => {
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    socket.emit("createRoom", { name: playerName() }, handleRoomResult);
  });
  $("joinRoomBtn").addEventListener("click", () => {
    const code = $("roomCode").value.trim();
    if (!playerName()) return showMessage("entryMessage", "Önce oyuncu adını yaz.");
    if (!/^\\d{4}$/.test(code)) return showMessage("entryMessage", "4 haneli oda kodunu gir.");
    socket.emit("joinRoom", { name: playerName(), code }, handleRoomResult);
  });
  $("roomCode").addEventListener("input", event => {
    event.target.value = event.target.value.replace(/\\D/g, "").slice(0, 4);
  });
  $("copyCodeBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(currentRoom.code);
      $("copyCodeBtn").textContent = "Kopyalandı ✓";
      setTimeout(() => $("copyCodeBtn").textContent = "Kodu Kopyala", 1400);
    } catch { showMessage("lobbyMessage", "Kod: " + currentRoom.code); }
  });
  $("startGameBtn").addEventListener("click", () => {
    socket.emit("startGame", {}, result => {
      if (!result?.ok) showMessage("lobbyMessage", result?.error || "Oyun başlatılamadı.");
    });
  });
  $("leaveRoomBtn").addEventListener("click", () => {
    socket.emit("leaveRoom");
    currentRoom = null;
    lobbyScreen.hidden = true;
    startedScreen.hidden = true;
    gameScreen.hidden = true;
    entryScreen.hidden = false;
    showMessage("entryMessage", "Odadan ayrıldın.");
  });

  function iconSvg(type) {
    const paths = {
      skip: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
      reverse: '<path d="M4 8h13l-3-3m6 11H7l3 3"/><path d="M17 5a8 8 0 0 1 3 11M7 19a8 8 0 0 1-3-11"/>',
      plus2: '<path d="M5 7h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h11"/><path d="M17 15v8m-4-4h8"/>',
      wild: '<path d="M12 3 15 9 22 10 17 15 18 22 12 19 6 22 7 15 2 10 9 9Z"/>'
    };
    return '<span class="card-icon"><svg viewBox="0 0 24 24" aria-hidden="true">' + paths[type] + '</svg></span>';
  }

  function cardMarkup(card, index, small = false) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "playing-card card-" + card.color + (small ? " sample-discard" : "");
    node.setAttribute("aria-label", card.label + " " + card.color);
    let center;
    if (card.value === "skip") center = iconSvg("skip");
    else if (card.value === "reverse") center = iconSvg("reverse");
    else if (card.value === "+2") center = iconSvg("plus2");
    else if (card.value === "wild" || card.value === "+4") center = iconSvg("wild");
    else center = '<span class="card-oval">' + card.value + '</span>';
    node.innerHTML = '<span class="corner top">' + (card.value === "reverse" ? "↻" : card.value === "skip" ? "⊘" : card.value) + '</span>' + center + '<span class="corner bottom">' + (card.value === "reverse" ? "↻" : card.value === "skip" ? "⊘" : card.value) + '</span>';
    if (!small) {
      node.dataset.index = String(index);
      node.addEventListener("click", () => playDemoCard(index, node));
    }
    return node;
  }

  function setupDemoTable() {
    const roomPlayers = currentRoom?.players || [];
    const me = roomPlayers.find(p => p.id === socket.id);
    const others = roomPlayers.filter(p => p.id !== socket.id);
    const fallback = [
      { name: "Mert", id: "demo-mert" },
      { name: "Ayşe", id: "demo-ayse" },
      { name: "Emre", id: "demo-emre" }
    ];
    const seats = ["top", "left", "right"];
    const colors = ["avatar-purple", "avatar-blue", "avatar-pink"];
    const displayOthers = [...others, ...fallback].slice(0, 3);
    document.querySelectorAll(".opponent").forEach((box, i) => {
      const p = displayOthers[i] || fallback[i];
      box.querySelector(".op-info b").textContent = p.name;
      box.querySelector(".op-avatar").textContent = p.name.charAt(0).toLocaleUpperCase("tr-TR");
      box.querySelector(".op-info span").textContent = (5 + i) + " kart";
      box.classList.toggle("active-turn", i === 0);
    });
    $("myPlayerName").textContent = me?.name || playerName() || "Sen";
    $("myAvatar").textContent = ($("myPlayerName").textContent.charAt(0) || "S").toLocaleUpperCase("tr-TR");
    $("gameRoomCode").textContent = currentRoom?.code || "DEMO";
    demoHand = demoCards.map(card => ({...card}));
    renderHand();
    const discard = $("discardPile");
    discard.innerHTML = "";
    discard.appendChild(cardMarkup({color:"red",value:"7",label:"7"},0,true));
    $("handCount").textContent = demoHand.length;
  }

  function renderHand() {
    const hand = $("playerHand");
    hand.innerHTML = "";
    demoHand.forEach((card, index) => hand.appendChild(cardMarkup(card, index)));
    $("handCount").textContent = demoHand.length;
  }

  function playDemoCard(index, element) {
    const card = demoHand[index];
    if (!card) return;
    if (card.color === "wild") {
      pendingWildCard = { index, element };
      $("colorModal").hidden = false;
      return;
    }
    animateCardToPile(index, element, card);
  }

  function animateCardToPile(index, element, card) {
    const rect = $("discardPile").getBoundingClientRect();
    const source = element.getBoundingClientRect();
    const flyX = rect.left + rect.width / 2 - (source.left + source.width / 2);
    const flyY = rect.top + rect.height / 2 - (source.top + source.height / 2);
    element.style.setProperty("--fly-x", flyX + "px");
    element.style.setProperty("--fly-y", flyY + "px");
    element.style.setProperty("--fly-r", (Math.random() * 24 - 12) + "deg");
    element.classList.add("is-playing");
    const played = {...card};
    setTimeout(() => {
      demoHand.splice(index, 1);
      renderHand();
      const pile = $("discardPile");
      pile.innerHTML = "";
      const landed = cardMarkup(played, 0, true);
      landed.style.transform = "rotate(" + (Math.random() * 12 - 6) + "deg)";
      pile.appendChild(landed);
      landed.animate([{transform:"translateY(-16px) scale(1.12) rotate(-8deg)",opacity:.5},{transform:landed.style.transform,opacity:1}],{duration:300,easing:"ease-out"});
    }, 480);
  }

  document.querySelectorAll(".color-choice").forEach(button => {
    button.addEventListener("click", () => {
      if (!pendingWildCard) return;
      const { index, element } = pendingWildCard;
      const chosen = button.dataset.color;
      const card = {...demoHand[index], color:chosen};
      pendingWildCard = null;
      $("colorModal").hidden = true;
      animateCardToPile(index, element, card);
    });
  });
  $("closeColorModal").addEventListener("click", () => {
    pendingWildCard = null;
    $("colorModal").hidden = true;
  });
  $("colorModal").addEventListener("click", event => {
    if (event.target === $("colorModal")) {
      pendingWildCard = null;
      $("colorModal").hidden = true;
    }
  });
  $("drawPile").addEventListener("click", () => {
    const samples = [
      {color:"green",value:"3",label:"3"},
      {color:"yellow",value:"+2",label:"+2"},
      {color:"blue",value:"8",label:"8"},
      {color:"wild",value:"wild",label:"Joker"}
    ];
    const card = {...samples[Math.floor(Math.random() * samples.length)]};
    demoHand.push(card);
    renderHand();
    $("drawPile").animate([{transform:"translateY(0)"},{transform:"translateY(-12px) rotate(5deg)"},{transform:"translateY(0)"}],{duration:280});
  });
  $("exitGameBtn").addEventListener("click", () => {
    socket.emit("leaveRoom");
    currentRoom = null;
    gameScreen.hidden = true;
    entryScreen.hidden = false;
    lobbyScreen.hidden = true;
  });

  socket.on("roomUpdate", room => {
    if (currentRoom && room.code === currentRoom.code) renderRoom(room);
  });
  socket.on("gameStarted", () => {
    lobbyScreen.hidden = true;
    entryScreen.hidden = true;
    startedScreen.hidden = true;
    gameScreen.hidden = false;
    setupDemoTable();
  });
  socket.on("connect", () => showMessage("entryMessage", ""));
  socket.on("connect_error", () => showMessage("entryMessage", "Sunucuya bağlanılamadı. Biraz sonra tekrar dene."));
  socket.on("disconnect", () => {
    if (currentRoom) {
      lobbyScreen.hidden = true;
      startedScreen.hidden = true;
      gameScreen.hidden = true;
      entryScreen.hidden = false;
      currentRoom = null;
      showMessage("entryMessage", "Bağlantı kesildi. Lütfen yeniden bağlan.");
    }
  });
})();