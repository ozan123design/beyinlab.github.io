(() => {
  const socket = io();
  const $ = id => document.getElementById(id);
  const entryScreen = $("entryScreen");
  const lobbyScreen = $("lobbyScreen");
  const startedScreen = $("startedScreen");
  let currentRoom = null;
  let isHost = false;

  function showMessage(target, message) {
    $(target).textContent = message || "";
  }

  function playerName() {
    return $("playerName").value.trim().slice(0, 16);
  }

  function enterLobby(room) {
    currentRoom = room;
    entryScreen.hidden = true;
    startedScreen.hidden = true;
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
    showMessage("lobbyMessage", room.started
      ? "Oyun başlatıldı."
      : room.players.length < 2
        ? "Başlamak için en az 2 oyuncu gerekli."
        : "Oyuncular hazır. Kurucu oyunu başlatabilir.");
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
    } catch {
      showMessage("lobbyMessage", "Kod: " + currentRoom.code);
    }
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
    entryScreen.hidden = false;
    showMessage("entryMessage", "Odadan ayrıldın.");
  });

  socket.on("roomUpdate", room => {
    if (currentRoom && room.code === currentRoom.code) renderRoom(room);
  });

  socket.on("gameStarted", data => {
    lobbyScreen.hidden = true;
    entryScreen.hidden = true;
    startedScreen.hidden = false;
    $("startedScreen").querySelector("p").textContent =
      data?.message || "Oyun Başladı - Masa Hazırlanıyor...";
  });

  socket.on("connect", () => showMessage("entryMessage", ""));
  socket.on("connect_error", () => {
    showMessage("entryMessage", "Sunucuya bağlanılamadı. Biraz sonra tekrar dene.");
  });
  socket.on("disconnect", () => {
    if (currentRoom) {
      lobbyScreen.hidden = true;
      startedScreen.hidden = true;
      entryScreen.hidden = false;
      currentRoom = null;
      showMessage("entryMessage", "Bağlantı kesildi. Lütfen yeniden bağlan.");
    }
  });
})();
