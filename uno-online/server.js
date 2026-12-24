const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { randomInt, randomUUID } = require("node:crypto");
const path = require("node:path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || "*" },
  connectionStateRecovery: { maxDisconnectionDuration: 90000, skipMiddlewares: true }
});
const PORT = Number(process.env.PORT) || 3000;
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, service: "playtroop-uno-online" }));

const rooms = new Map();
const socketRooms = new Map();
const COLORS = ["red", "blue", "green", "yellow"];
const VALID_COLORS = new Set(COLORS);

function cleanName(value) {
  return String(value || "").trim().replace(/[<>]/g, "").slice(0, 16);
}
function makeRoomCode() {
  let code;
  do { code = String(randomInt(0, 10000)).padStart(4, "0"); } while (rooms.has(code));
  return code;
}
function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
function createDeck() {
  const deck = [];
  for (const color of COLORS) {
    deck.push({ id: randomUUID(), color, value: "0" });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: randomUUID(), color, value: String(n) });
      deck.push({ id: randomUUID(), color, value: String(n) });
    }
    for (const value of ["skip", "reverse", "+2"]) {
      deck.push({ id: randomUUID(), color, value });
      deck.push({ id: randomUUID(), color, value });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: randomUUID(), color: "wild", value: "wild" });
    deck.push({ id: randomUUID(), color: "wild", value: "+4" });
  }
  return shuffle(deck);
}
function refillDeck(game) {
  if (game.deck.length) return;
  if (game.discard.length <= 1) return;
  const top = game.discard.pop();
  game.deck = shuffle(game.discard.splice(0));
  game.discard = [top];
}
function drawOne(game) {
  refillDeck(game);
  return game.deck.pop() || null;
}
function nextIndex(game, from = game.currentIndex) {
  const count = game.order.length;
  return (from + game.direction + count) % count;
}
function advance(game, steps = 1) {
  for (let i = 0; i < steps; i++) game.currentIndex = nextIndex(game);
  game.turnHasDrawn = false;
  game.drawnCardId = null;
}
function topCard(game) { return game.discard[game.discard.length - 1]; }
function canPlay(card, game) {
  const top = topCard(game);
  return !!card && (card.color === "wild" || card.color === game.currentColor || card.value === top.value);
}
function dealGame(room) {
  const deck = createDeck();
  const hands = new Map(room.players.map(p => [p.id, []]));
  for (let round = 0; round < 7; round++) {
    for (const player of room.players) hands.get(player.id).push(deck.pop());
  }
  // Start with a number card so the opening turn has no special-card side effects.
  const numberIndex = deck.findIndex(card => card.value >= "0" && card.value <= "9");
  if (numberIndex >= 0) [deck[numberIndex], deck[deck.length - 1]] = [deck[deck.length - 1], deck[numberIndex]];
  const first = deck.pop();
  room.game = {
    deck, discard: [first], hands, order: room.players.map(p => p.id),
    currentIndex: 0, direction: 1, currentColor: first.color,
    turnHasDrawn: false, drawnCardId: null, winnerId: null,
    pendingUno: null, activity: [{ id: randomUUID(), text: "Oyun başladı. İyi eğlenceler!", type: "system", at: Date.now() }]
  };
  room.started = true;
}
function roomSnapshot(room) {
  return {
    code: room.code, hostId: room.hostId, started: room.started,
    players: room.players.map((p, i) => ({ id: p.id, name: p.name, isHost: p.id === room.hostId, seat: i + 1 }))
  };
}
function emitRoom(room) { io.to(room.code).emit("roomUpdate", roomSnapshot(room)); }
function publicGameState(room, viewerId) {
  const game = room.game;
  if (!game) return null;
  const currentPlayerId = game.winnerId ? null : game.order[game.currentIndex];
  const hand = game.hands.get(viewerId) || [];
  return {
    code: room.code,
    players: room.players.map(p => ({
      id: p.id, name: p.name, cardCount: (game.hands.get(p.id) || []).length,
      isCurrent: p.id === currentPlayerId
    })),
    hand: hand.map(card => ({ ...card })),
    discard: { ...topCard(game) },
    currentColor: game.currentColor,
    currentPlayerId,
    deckCount: game.deck.length,
    direction: game.direction,
    winnerId: game.winnerId,
    winnerName: room.players.find(p => p.id === game.winnerId)?.name || null,
    isMyTurn: currentPlayerId === viewerId,
    canDraw: currentPlayerId === viewerId && !game.turnHasDrawn && !game.winnerId,
    canPass: currentPlayerId === viewerId && game.turnHasDrawn && !game.winnerId,
    canRestart: !!game.winnerId && (game.winnerId === viewerId || room.hostId === viewerId),
    canCallUno: !!game.pendingUno && game.pendingUno.playerId !== viewerId,
    unoPendingForMe: !!game.pendingUno && game.pendingUno.playerId === viewerId,
    activity: game.activity.slice(-8),
    drawnCardId: currentPlayerId === viewerId ? game.drawnCardId : null
  };
}
function addActivity(game, text, type = "normal") {
  game.activity.push({ id: randomUUID(), text, type, at: Date.now() });
  if (game.activity.length > 30) game.activity.shift();
}
function broadcastGame(room) {
  for (const player of room.players) io.to(player.id).emit("gameState", publicGameState(room, player.id));
}
function playerName(room, id) { return room.players.find(p => p.id === id)?.name || "Oyuncu"; }
function applyMissedUnoPenalty(room) {
  const game = room.game, pending = game?.pendingUno;
  if (!pending) return;
  const hand = game.hands.get(pending.playerId);
  if (hand) {
    for (let i = 0; i < 2; i++) { const card = drawOne(game); if (card) hand.push(card); }
    addActivity(game, playerName(room, pending.playerId) + " UNO demedi! +2 ceza aldı.", "penalty");
    io.to(room.code).emit("gameEffect", { kind: "penalty", text: "UNO DEMEDİ! +2 CEZA" });
  }
  game.pendingUno = null;
}
function reply(callback, payload) { if (typeof callback === "function") callback(payload); }
function currentPlayerId(game) { return game.order[game.currentIndex]; }
function removePlayer(socket) {
  const code = socketRooms.get(socket.id);
  if (!code) return;
  socketRooms.delete(socket.id);
  socket.leave(code);
  const room = rooms.get(code);
  if (!room) return;
  const oldIndex = room.players.findIndex(p => p.id === socket.id);
  room.players = room.players.filter(p => p.id !== socket.id);
  if (!room.players.length) { rooms.delete(code); return; }
  if (room.hostId === socket.id) room.hostId = room.players[0].id;
  if (room.game) {
    const game = room.game;
    const wasCurrent = currentPlayerId(game) === socket.id;
    const gameIndex = game.order.indexOf(socket.id);
    game.order = game.order.filter(id => id !== socket.id);
    game.hands.delete(socket.id);
    if (game.pendingUno?.playerId === socket.id) game.pendingUno = null;
    if (game.order.length < 2) {
      game.winnerId = game.order[0] || null;
    } else {
      if (gameIndex >= 0 && gameIndex < game.currentIndex) game.currentIndex--;
      if (game.currentIndex >= game.order.length) game.currentIndex = 0;
      // Removing the active player leaves the next player at the same index.
      if (wasCurrent) { game.turnHasDrawn = false; game.drawnCardId = null; }
    }
    emitRoom(room);
    broadcastGame(room);
    return;
  }
  emitRoom(room);
}

io.on("connection", socket => {
  socket.on("createRoom", (payload = {}, callback) => {
    if (socketRooms.has(socket.id)) removePlayer(socket);
    const name = cleanName(payload.name);
    if (!name) return reply(callback, { ok: false, error: "Lütfen oyuncu adını gir." });
    const code = makeRoomCode();
    const room = { code, hostId: socket.id, started: false, players: [{ id: socket.id, name }], game: null };
    rooms.set(code, room); socketRooms.set(socket.id, code); socket.join(code);
    emitRoom(room); reply(callback, { ok: true, room: roomSnapshot(room) });
  });

  socket.on("joinRoom", (payload = {}, callback) => {
    if (socketRooms.has(socket.id)) removePlayer(socket);
    const name = cleanName(payload.name);
    const code = String(payload.code || "").trim();
    if (!name) return reply(callback, { ok: false, error: "Lütfen oyuncu adını gir." });
    if (!/^\d{4}$/.test(code)) return reply(callback, { ok: false, error: "Oda kodu 4 rakam olmalı." });
    const room = rooms.get(code);
    if (!room) return reply(callback, { ok: false, error: "Bu kodla açık bir oda bulunamadı." });
    if (room.started) return reply(callback, { ok: false, error: "Bu oyun başlamış." });
    if (room.players.length >= 4) return reply(callback, { ok: false, error: "Oda dolu. En fazla 4 oyuncu katılabilir." });
    room.players.push({ id: socket.id, name });
    socketRooms.set(socket.id, code); socket.join(code);
    emitRoom(room); reply(callback, { ok: true, room: roomSnapshot(room) });
  });

  socket.on("startGame", (_payload, callback) => {
    const code = socketRooms.get(socket.id);
    const room = code && rooms.get(code);
    if (!room) return reply(callback, { ok: false, error: "Önce bir odaya katılmalısın." });
    if (room.hostId !== socket.id) return reply(callback, { ok: false, error: "Oyunu yalnızca oda kurucusu başlatabilir." });
    if (room.players.length < 2) return reply(callback, { ok: false, error: "Başlamak için en az 2 oyuncu gerekli." });
    dealGame(room);
    emitRoom(room);
    io.to(code).emit("gameStarted", { message: "Oyun başladı!" });
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("playCard", (payload = {}, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return reply(callback, { ok: false, error: "Sıra sende değil." });
    const hand = game.hands.get(socket.id) || [];
    const index = hand.findIndex(card => card.id === payload.cardId);
    if (index < 0) return reply(callback, { ok: false, error: "Bu kart elinde bulunmuyor." });
    const card = hand[index];
    if (game.turnHasDrawn && card.id !== game.drawnCardId)
      return reply(callback, { ok: false, error: "Kart çektikten sonra yalnızca çektiğin kartı oynayabilirsin." });
    const chosenColor = payload.chosenColor;
    if (card.color === "wild" && !VALID_COLORS.has(chosenColor))
      return reply(callback, { ok: false, error: "Joker için geçerli bir renk seçmelisin." });
    if (!canPlay(card, game)) return reply(callback, { ok: false, error: "Bu kart mevcut renge veya sembole uymuyor." });
    if (game.pendingUno && game.pendingUno.playerId !== socket.id) applyMissedUnoPenalty(room);

    const previousHandCount = hand.length;
    hand.splice(index, 1);
    game.discard.push(card);
    const colorNames = { red: "kırmızı", blue: "mavi", green: "yeşil", yellow: "sarı" };
    addActivity(game, playerName(room, socket.id) + " " +
      (card.color === "wild" ? (card.value === "+4" ? "Joker +4" : "Joker") : (colorNames[card.color] || card.color) + " " + card.value) + " attı.",
      card.value === "+2" || card.value === "+4" ? "special" : "normal");
    io.to(room.code).emit("gameEffect", { kind: "play", text: playerName(room, socket.id) + " kart attı." });
    if (card.value === "+2" || card.value === "+4") {
      io.to(room.code).emit("gameEffect", { kind: card.value === "+2" ? "plus2" : "plus4",
        text: card.value + " KARTI! " + playerName(room, socket.id) + " oynadı." });
    }
    game.currentColor = card.color === "wild" ? chosenColor : card.color;
    game.turnHasDrawn = false; game.drawnCardId = null;

    if (hand.length === 1 && previousHandCount === 2) {
      game.pendingUno = { playerId: socket.id };
      io.to(socket.id).emit("unoPrompt", { show: true });
      addActivity(game, playerName(room, socket.id) + " UNO demeli!", "uno");
    } else if (hand.length !== 1) {
      game.pendingUno = null;
    }
    if (hand.length === 0) {
      game.pendingUno = null;
      game.winnerId = socket.id;
      addActivity(game, playerName(room, socket.id) + " eli kazandı!", "win");
      io.to(room.code).emit("gameEffect", { kind: "win", text: playerName(room, socket.id) + " KAZANDI!" });
      broadcastGame(room);
      return reply(callback, { ok: true });
    }

    const count = game.order.length;
    if (card.value === "reverse") {
      game.direction *= -1;
      addActivity(game, "Yön değişti!", "special");
      advance(game, count === 2 ? 2 : 1);
    } else if (card.value === "skip") {
      addActivity(game, "Sıradaki oyuncu engellendi!", "special");
      advance(game, 2);
    } else if (card.value === "+2" || card.value === "+4") {
      const amount = card.value === "+2" ? 2 : 4;
      const targetId = game.order[nextIndex(game)];
      const targetHand = game.hands.get(targetId);
      for (let i = 0; i < amount; i++) {
        const drawn = drawOne(game);
        if (drawn && targetHand) targetHand.push(drawn);
      }
      addActivity(game, playerName(room, targetId) + " " + amount + " kart çekti.", "draw");
      advance(game, 2);
    } else {
      advance(game, 1);
    }
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("drawCard", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return reply(callback, { ok: false, error: "Sıra sende değil." });
    if (game.turnHasDrawn) return reply(callback, { ok: false, error: "Bu tur zaten kart çektin." });
    const handBeforeDraw = game.hands.get(socket.id) || [];
    if (handBeforeDraw.some(cardInHand => canPlay(cardInHand, game)))
      return reply(callback, { ok: false, error: "Elinde oynayabileceğin bir kart var; önce onu oyna." });
    if (game.pendingUno && game.pendingUno.playerId !== socket.id) applyMissedUnoPenalty(room);
    const card = drawOne(game);
    if (!card) return reply(callback, { ok: false, error: "Çekilecek kart kalmadı." });
    game.hands.get(socket.id).push(card);
    addActivity(game, playerName(room, socket.id) + " 1 kart çekti.", "draw");
    game.turnHasDrawn = true;
    game.drawnCardId = card.id;
    if (!canPlay(card, game)) advance(game, 1);
    broadcastGame(room);
    reply(callback, { ok: true, playable: currentPlayerId(game) === socket.id });
  });

  socket.on("callUno", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif oyun bulunamadı." });
    if (!game.pendingUno || game.pendingUno.playerId === socket.id)
      return reply(callback, { ok: false, error: "Şu anda UNO cezası verilemez." });
    const offenderId = game.pendingUno.playerId;
    applyMissedUnoPenalty(room);
    addActivity(game, playerName(room, socket.id) + " UNO DEMEDİ! dedi.", "penalty");
    broadcastGame(room);
    reply(callback, { ok: true, offender: playerName(room, offenderId) });
  });

  socket.on("sayUno", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId || game.pendingUno?.playerId !== socket.id)
      return reply(callback, { ok: false, error: "Şu anda UNO diyemezsin." });
    game.pendingUno = null;
    addActivity(game, playerName(room, socket.id) + " UNO! dedi.", "uno");
    io.to(room.code).emit("gameEffect", { kind: "uno", text: "UNO!" });
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("passTurn", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return reply(callback, { ok: false, error: "Sıra sende değil." });
    if (!game.turnHasDrawn) return reply(callback, { ok: false, error: "Önce desteden kart çekmelisin." });
    addActivity(game, playerName(room, socket.id) + " sırasını geçti.", "normal");
    advance(game, 1);
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("restartGame", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code);
    if (!room?.game?.winnerId) return reply(callback, { ok: false, error: "Yeni el için önce oyun bitmeli." });
    if (room.game.winnerId !== socket.id && room.hostId !== socket.id)
      return reply(callback, { ok: false, error: "Yeni eli kazanan veya oda kurucusu başlatabilir." });
    dealGame(room);
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("leaveRoom", () => removePlayer(socket));
  socket.on("disconnect", reason => {
    // Brief network drops are recoverable; keep the seat for 90 seconds.
    if (reason === "server namespace disconnect") { removePlayer(socket); return; }
    const disconnectedId = socket.id;
    setTimeout(() => {
      if (!io.sockets.sockets.has(disconnectedId)) {
        const roomCode = socketRooms.get(disconnectedId);
        const room = roomCode && rooms.get(roomCode);
        if (room) {
          if (room.game) addActivity(room.game, (room.players.find(p => p.id === disconnectedId)?.name || "Oyuncu") + " bağlantısı kesildi.", "system");
          removePlayer(socket);
        }
      }
    }, 90000);
  });
  if (socket.recovered) {
    const recoveredCode = socketRooms.get(socket.id);
    const recoveredRoom = recoveredCode && rooms.get(recoveredCode);
    if (recoveredRoom) {
      emitRoom(recoveredRoom);
      broadcastGame(recoveredRoom);
      socket.emit("connectionNotice", { recovered: true });
    }
  }
});

server.listen(PORT, () => console.log("PlayTroop UNO Online listening on port " + PORT));