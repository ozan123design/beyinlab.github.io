const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { randomInt, randomUUID } = require("node:crypto");
const path = require("node:path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || "*" },
  connectionStateRecovery: { maxDisconnectionDuration: 300000, skipMiddlewares: true },
  pingInterval: 25000,
  pingTimeout: 60000
});
const PORT = Number(process.env.PORT) || 3000;
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({
  ok: true, service: "playtroop-uno-online",
  persistence: SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "memory-only",
  persistenceError
}));

const rooms = new Map();
const socketRooms = new Map();

// Supabase persistence: one authoritative snapshot for this single-instance
// Socket.IO server. The service-role key is server-only and must be set in Render.
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.SUPABASEURL || "").replace(/\/$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASESERVICEROLEKEY || "";
const SUPABASE_TABLE = process.env.SUPABASE_UNO_TABLE || "uno_server_state";
let persistTimer = null;
let persistChain = Promise.resolve();
let persistenceError = null;

function serializeRoom(room) {
  const game = room.game ? {
    ...room.game,
    hands: [...room.game.hands.entries()],
    botTimer: undefined
  } : null;
  return { ...room, game };
}
function restoreRoom(saved) {
  const room = { ...saved, chatMessages: Array.isArray(saved.chatMessages) ? saved.chatMessages : [], game: saved.game ? {
    ...saved.game,
    hands: new Map(saved.game.hands || []),
    botTimer: null
  } : null };
  return room;
}
async function supabaseRequest(method, body) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)
    throw new Error("SUPABASE_URL veya SUPABASE_SERVICE_ROLE_KEY Render ortamında tanımlı değil.");
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + SUPABASE_TABLE +
    (method === "GET" ? "?id=eq.main&select=state" : ""),
    {
      method,
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        Prefer: method === "POST" ? "resolution=merge-duplicates,return=minimal" : "return=minimal"
      },
      body: body ? JSON.stringify(body) : undefined
    });
  if (!response.ok) throw new Error("Supabase " + response.status + ": " + (await response.text()).slice(0, 500));
  return method === "GET" ? response.json() : null;
}
function schedulePersist() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const snapshot = [...rooms.values()].map(serializeRoom);
    persistChain = persistChain.then(() =>
      supabaseRequest("POST", { id: "main", state: snapshot, updated_at: new Date().toISOString() })
    ).then(() => { persistenceError = null; })
      .catch(error => { persistenceError = error.message; console.error("[UNO] Supabase kayıt hatası:", error.message); });
  }, 180);
}
async function loadPersistedRooms() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.warn("[UNO] Supabase ayarları eksik; odalar yalnızca bellekte tutulacak.");
    return;
  }
  try {
    const rows = await supabaseRequest("GET");
    const savedRooms = rows?.[0]?.state;
    if (Array.isArray(savedRooms)) {
      for (const saved of savedRooms) {
        if (saved?.code && Array.isArray(saved.players)) rooms.set(saved.code, restoreRoom(saved));
      }
      console.log("[UNO] Supabase üzerinden " + rooms.size + " oda yüklendi.");
      // Timers are process-local; restart any bot turn after restoring.
      for (const room of rooms.values()) scheduleBotTurn(room);
    }
    persistenceError = null;
  } catch (error) {
    persistenceError = error.message;
    console.error("[UNO] Supabase yükleme hatası:", error.message);
    throw error;
  }
}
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
  const count = game.order.length;
  if (!count) {
    game.currentIndex = 0;
    game.turnHasDrawn = false;
    game.drawnCardId = null;
    return;
  }
  game.currentIndex = ((game.currentIndex % count) + count) % count;
  for (let i = 0; i < Math.max(0, steps); i++) {
    game.currentIndex = (game.currentIndex + game.direction + count) % count;
  }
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
  // Klasik UNO başlangıcı: +4 ilk kart olamaz; diğer açılış kartları etkisini uygular.
  let first = deck.pop();
  while (first?.value === "+4") { deck.unshift(first); shuffle(deck); first = deck.pop(); }
  const game = {
    deck, discard: [first], hands, order: room.players.map(p => p.id),
    currentIndex: 0, direction: 1,
    currentColor: first.color === "wild" ? null : first.color,
    startWildPending: first.color === "wild",
    turnHasDrawn: false, drawnCardId: null, winnerId: null,
    pendingUno: null, pendingWild4: null,
    activity: [{ id: randomUUID(), text: "Oyun başladı. Her oyuncuya 7 kart dağıtıldı.", type: "system", at: Date.now() }]
  };
  const firstTarget = game.order[game.currentIndex];
  if (first.value === "+2") {
    for (let i = 0; i < 2; i++) { const c = drawOne(game); if (c) hands.get(firstTarget).push(c); }
    addActivity(game, playerName(room, firstTarget) + " açılış +2 cezasıyla 2 kart çekti ve sırası atlandı.", "special");
    game.currentIndex = nextIndex(game);
  } else if (first.value === "skip") {
    game.currentIndex = nextIndex(game);
    addActivity(game, "Açılış engelle kartı: ilk oyuncunun sırası atlandı.", "special");
  } else if (first.value === "reverse") {
    game.direction = -1;
    addActivity(game, "Açılış yön değiştirme kartı: oyun ters yönde başlayacak.", "special");
  } else if (first.color === "wild") {
    addActivity(game, "Açılış Jokeri: ilk oyuncu oyun rengini seçecek.", "special");
  }
  room.game = game;
  room.started = true;
}
function roomSnapshot(room) {
  return {
    code: room.code, hostId: room.hostId, started: room.started,
    players: room.players.map((p, i) => ({ id: p.id, name: p.name, score: p.score || 0, isHost: p.id === room.hostId, isBot: !!p.isBot, seat: i + 1 }))
  };
}
function cardPoints(card) {
  if (card.color === "wild") return 50;
  if (card.value === "+2" || card.value === "skip" || card.value === "reverse") return 20;
  return Number(card.value) || 0;
}
function awardRoundPoints(room, winnerId) {
  const game = room.game, winner = room.players.find(p => p.id === winnerId);
  if (!winner) return;
  const points = room.players.reduce((sum, player) => {
    if (player.id === winnerId) return sum;
    return sum + (game.hands.get(player.id) || []).reduce((n, card) => n + cardPoints(card), 0);
  }, 0);
  winner.score = (winner.score || 0) + points;
  game.matchWinnerId = winner.score >= 500 ? winnerId : null;
  addActivity(game, winner.name + " +" + points + " puan kazandı. Toplam: " + winner.score + "/500.", "win");
  if (game.matchWinnerId) addActivity(game, winner.name + " 500 puana ulaştı ve maçı kazandı!", "win");
}
function finishRound(room, winnerId) {
  const game = room.game;
  if (!game || game.winnerId) return;
  game.winnerId = winnerId;
  game.pendingUno = null;
  awardRoundPoints(room, winnerId);
  addActivity(game, playerName(room, winnerId) + " eli kazandı!", "win");
  io.to(room.code).emit("gameEffect", { kind: "win", text: playerName(room, winnerId) + " KAZANDI!" });
}
function emitRoom(room) { io.to(room.code).emit("roomUpdate", roomSnapshot(room)); schedulePersist(); }
function publicGameState(room, viewerId) {
  const game = room.game;
  if (!game) return null;
  const currentPlayerId = game.winnerId ? null : game.order[game.currentIndex];
  const hand = game.hands.get(viewerId) || [];
  return {
    code: room.code,
    players: room.players.map(p => ({
      id: p.id, name: p.name, isBot: !!p.isBot, cardCount: (game.hands.get(p.id) || []).length,
      score: p.score || 0, isCurrent: p.id === currentPlayerId
    })),
    hand: hand.map(card => ({ ...card })),
    discard: { ...topCard(game) },
    currentColor: game.currentColor,
    startWildPending: !!game.startWildPending,
    currentPlayerId,
    deckCount: game.deck.length,
    direction: game.direction,
    winnerId: game.winnerId,
    winnerName: room.players.find(p => p.id === game.winnerId)?.name || null,
    matchWinnerId: game.matchWinnerId || null,
    matchWinnerName: room.players.find(p => p.id === game.matchWinnerId)?.name || null,
    myScore: room.players.find(p => p.id === viewerId)?.score || 0,
    isMyTurn: currentPlayerId === viewerId,
    canDraw: currentPlayerId === viewerId && !game.turnHasDrawn && !game.winnerId && !game.pendingWild4 && !game.startWildPending,
    canPass: currentPlayerId === viewerId && game.turnHasDrawn && !!game.drawnCardId && !game.winnerId,
    canChallenge: !!game.pendingWild4 && game.pendingWild4.targetId === viewerId,
    canAcceptWild4: !!game.pendingWild4 && game.pendingWild4.targetId === viewerId,
    pendingWild4From: game.pendingWild4 ? playerName(room, game.pendingWild4.offenderId) : null,
    mustChooseStartColor: !!game.startWildPending && currentPlayerId === viewerId,
    canRestart: !!game.winnerId && !game.matchWinnerId && (game.winnerId === viewerId || room.hostId === viewerId),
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
  for (const player of room.players) if (!player.isBot) io.to(player.id).emit("gameState", publicGameState(room, player.id));
  scheduleBotTurn(room);
  schedulePersist();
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
function rejectOutOfTurn(room, socket, callback) {
  const game = room?.game;
  const activeId = game && !game.winnerId ? currentPlayerId(game) : null;
  const activeName = room?.players.find(player => player.id === activeId)?.name || "Rakip";
  reply(callback, { ok: false, error: "Sıra " + activeName + " oyuncusunda. Oyun durumu yenilendi.", state: room?.game ? publicGameState(room, socket.id) : null });
}
function currentPlayerId(game) { return game.order[game.currentIndex]; }
function drawCards(game, playerId, count) {
  const hand = game.hands.get(playerId);
  for (let i = 0; i < count; i++) { const card = drawOne(game); if (card && hand) hand.push(card); }
}
function hasCurrentColor(hand, color) {
  return hand.some(card => card.color === color);
}
function resolveWild4(room, challenged) {
  const game = room.game, pending = game?.pendingWild4;
  if (!pending) return { ok: false, error: "Çözülecek +4 cezası bulunamadı." };
  const targetId = pending.targetId;
  if (challenged && pending.illegal) {
    drawCards(game, pending.offenderId, 4);
    addActivity(game, playerName(room, pending.offenderId) + " hatalı +4 oynadığı için 4 kart çekti. İtiraz başarılı!", "penalty");
    io.to(room.code).emit("gameEffect", { kind: "challenge", text: "İTİRAZ BAŞARILI! +4 oynayan 4 kart çekti." });
    // Successful challenge: challenger keeps the turn.
    game.currentIndex = game.order.indexOf(targetId);
  } else {
    const amount = challenged ? 6 : 4;
    drawCards(game, targetId, amount);
    addActivity(game, playerName(room, targetId) + " " + amount + " kart çekti ve sırası atlandı.", "draw");
    if (challenged) {
      addActivity(game, "İtiraz başarısız: +4 yasal oynanmıştı.", "penalty");
      io.to(room.code).emit("gameEffect", { kind: "challenge", text: "İTİRAZ BAŞARISIZ! 6 KART ÇEK." });
    }
    game.currentIndex = game.order.indexOf(targetId);
    advance(game, 1);
  }
  game.pendingWild4 = null;
  // A final +4 only wins after its target has accepted or challenged it.
  if ((game.hands.get(pending.offenderId) || []).length === 0)
    finishRound(room, pending.offenderId);
  return { ok: true };
}

function scheduleBotTurn(room) {
  const game = room.game;
  if (!game || game.winnerId || game.botTimer) return;
  const active = room.players.find(p => p.id === currentPlayerId(game));
  if (!active?.isBot) return;
  game.botTimer = setTimeout(() => {
    game.botTimer = null;
    runBotTurn(room);
  }, 850 + randomInt(250, 750));
}

function botColor(hand) {
  const counts = Object.fromEntries(COLORS.map(color => [color, 0]));
  hand.forEach(card => { if (counts[card.color] !== undefined) counts[card.color]++; });
  return [...COLORS].sort((a, b) => counts[b] - counts[a])[0];
}

function botPlayCard(room, botId, card) {
  const game = room.game;
  if (!game || game.winnerId || currentPlayerId(game) !== botId) return;
  const hand = game.hands.get(botId) || [];
  const index = hand.findIndex(item => item.id === card.id);
  if (index < 0 || !canPlay(card, game)) return;
  if (game.pendingUno && game.pendingUno.playerId !== botId && game.pendingUno.targetId === botId) applyMissedUnoPenalty(room);
  const before = hand.length;
  const colorBefore = game.currentColor;
  hand.splice(index, 1);
  game.discard.push(card);
  game.currentColor = card.color === "wild" ? botColor(hand) : card.color;
  game.turnHasDrawn = false;
  game.drawnCardId = null;
  addActivity(game, playerName(room, botId) + " " + (card.color === "wild" ? (card.value === "+4" ? "Joker +4" : "Joker") : card.value) + " attı.", card.value === "+2" || card.value === "+4" ? "special" : "normal");
  io.to(room.code).emit("gameEffect", { kind: "play", text: playerName(room, botId) + " kart attı." });
  if (card.value === "+2" || card.value === "+4") io.to(room.code).emit("gameEffect", { kind: card.value === "+2" ? "plus2" : "plus4", text: card.value + " KARTI! " + playerName(room, botId) + " oynadı." });
  if (hand.length === 1 && before === 2) {
    game.pendingUno = { playerId: botId, targetId: null };
    addActivity(game, playerName(room, botId) + " UNO! dedi.", "uno");
    io.to(room.code).emit("gameEffect", { kind: "uno", text: playerName(room, botId) + " UNO!" });
  }
  if (hand.length === 0) {
    game.pendingUno = null;
    if (card.value === "+4") {
      const targetId = game.order[nextIndex(game)];
      game.pendingWild4 = { offenderId: botId, targetId, colorBefore,
        illegal: hasCurrentColor(hand, colorBefore) };
      game.currentIndex = game.order.indexOf(targetId);
      addActivity(game, playerName(room, botId) + " son kart olarak +4 oynadı. İtiraz hakkı açık.", "special");
      broadcastGame(room);
      return;
    }
    if (card.value === "+2") drawCards(game, game.order[nextIndex(game)], 2);
    finishRound(room, botId);
    broadcastGame(room);
    return;
  }
  const count = game.order.length;
  if (card.value === "reverse") {
    game.direction *= -1;
    addActivity(game, "Yön değişti!", "special");
    advance(game, count === 2 ? 2 : 1);
  } else if (card.value === "skip") {
    addActivity(game, "Sıradaki oyuncu engellendi!", "special");
    advance(game, 2);
  } else if (card.value === "+2") {
    const targetId = game.order[nextIndex(game)];
    drawCards(game, targetId, 2);
    addActivity(game, playerName(room, targetId) + " +2 nedeniyle 2 kart çekti ve sırası atlandı.", "draw");
    advance(game, 2);
  } else if (card.value === "+4") {
    const targetId = game.order[nextIndex(game)];
    game.pendingWild4 = {
      offenderId: botId, targetId, colorBefore,
      illegal: hasCurrentColor(hand, colorBefore)
    };
    game.currentIndex = game.order.indexOf(targetId);
    addActivity(game, playerName(room, botId) + " +4 oynadı. İtiraz hakkı açık.", "special");
  } else advance(game, 1);
  if (hand.length === 1 && game.pendingUno?.playerId === botId) game.pendingUno.targetId = currentPlayerId(game);
  broadcastGame(room);
}

function runBotTurn(room) {
  const game = room.game;
  if (!game || game.winnerId) return;
  const botId = currentPlayerId(game);
  const bot = room.players.find(p => p.id === botId);
  if (!bot?.isBot) return;
  if (game.pendingUno && game.pendingUno.playerId !== botId) applyMissedUnoPenalty(room);
  if (game.pendingWild4?.targetId === botId) {
    resolveWild4(room, !!game.pendingWild4.illegal);
    broadcastGame(room);
    return;
  }
  const hand = game.hands.get(botId) || [];
  let playable = hand.filter(card => canPlay(card, game) &&
    (card.value !== "+4" || !hasCurrentColor(hand, game.currentColor)));
  if (!playable.length) {
    const drawn = drawOne(game);
    if (drawn) {
      hand.push(drawn);
      addActivity(game, playerName(room, botId) + " kart çekti.", "draw");
      playable = canPlay(drawn, game) ? [drawn] : [];
    }
  }
  if (!playable.length) {
    addActivity(game, playerName(room, botId) + " sırasını geçti.", "normal");
    advance(game, 1);
    broadcastGame(room);
    return;
  }
  // Prefer action cards when useful; save wild cards unless they are the only option.
  playable.sort((a, b) => {
    const score = card => ({ "+4": 5, "+2": 4, skip: 3, reverse: 2, wild: 1 })[card.value] || 0;
    return score(b) - score(a);
  });
  botPlayCard(room, botId, playable[0]);
}

function removePlayer(socket) {
  const code = socketRooms.get(socket.id);
  if (!code) return;
  socketRooms.delete(socket.id);
  socket.leave(code);
  const room = rooms.get(code);
  if (!room) return;
  const oldIndex = room.players.findIndex(p => p.id === socket.id);
  const leavingName = room.players.find(p => p.id === socket.id)?.name || "Oyuncu";
  room.players = room.players.filter(p => p.id !== socket.id);
  if (!room.players.length || !room.players.some(p => !p.isBot)) {
    if (room.game?.botTimer) clearTimeout(room.game.botTimer);
    rooms.delete(code);
    schedulePersist();
    return;
  }
  if (room.hostId === socket.id) room.hostId = room.players.find(p => !p.isBot).id;
  if (room.game) {
    const game = room.game;
    const wasCurrent = currentPlayerId(game) === socket.id;
    const nextAfterLeaving = game.order.length > 1 ? game.order[nextIndex(game)] : null;
    let nextTurnId = wasCurrent ? nextAfterLeaving : currentPlayerId(game);
    let pendingFinalWildWinner = null;

    // Resolve temporary turn obligations if either participant disconnects.
    if (game.pendingUno?.playerId === socket.id) game.pendingUno = null;
    else if (game.pendingUno?.targetId === socket.id) {
      game.pendingUno.targetId = nextAfterLeaving;
    }
    if (game.pendingWild4?.offenderId === socket.id) {
      game.pendingWild4 = null;
    } else if (game.pendingWild4?.targetId === socket.id) {
      const offenderId = game.pendingWild4.offenderId;
      if ((game.hands.get(offenderId) || []).length === 0) pendingFinalWildWinner = offenderId;
      game.pendingWild4 = null;
      nextTurnId = nextAfterLeaving;
    }

    game.order = game.order.filter(id => id !== socket.id);
    game.hands.delete(socket.id);
    if (game.order.length < 2) {
      game.winnerId = game.order[0] || null;
      game.pendingUno = null;
      game.pendingWild4 = null;
    } else {
      const nextIndexAfterRemoval = game.order.indexOf(nextTurnId);
      game.currentIndex = nextIndexAfterRemoval >= 0 ? nextIndexAfterRemoval : 0;
      if (wasCurrent) {
        game.turnHasDrawn = false;
        game.drawnCardId = null;
      }
      if (pendingFinalWildWinner) finishRound(room, pendingFinalWildWinner);
    }
    addActivity(game, leavingName + " oyundan ayrıldı.", "system");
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
    const resumeToken = String(payload.resumeToken || "").slice(0, 80) || randomUUID();
    const room = { code, hostId: socket.id, started: false, players: [{ id: socket.id, name, score: 0, resumeToken }], game: null, chatMessages: [] };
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
    const resumeToken = String(payload.resumeToken || "").slice(0, 80) || randomUUID();
    room.players.push({ id: socket.id, name, score: 0, resumeToken });
    if (!Array.isArray(room.chatMessages)) room.chatMessages = [];
    socketRooms.set(socket.id, code); socket.join(code);
    emitRoom(room); reply(callback, { ok: true, room: roomSnapshot(room) });
  });

  socket.on("resumeRoom", (payload = {}, callback) => {
    const token = String(payload.resumeToken || "").slice(0, 80);
    const requestedCode = String(payload.code || "").trim();
    if (!token) return reply(callback, { ok: false, error: "Oturum anahtarı bulunamadı." });
    // Bind recovery to this browser's exact room. A token may also exist in old persisted rooms.
    const candidates = requestedCode
      ? [rooms.get(requestedCode)].filter(Boolean)
      : [...rooms.values()].filter(room => room.players.some(p => !p.isBot && p.resumeToken === token));
    const matches = candidates.filter(room => room.players.some(p => !p.isBot && p.resumeToken === token));
    if (matches.length !== 1) {
      return reply(callback, { ok: false, error: matches.length
        ? "Birden fazla eski oda bulundu. Oda kodunla yeniden bağlan."
        : "Bu oda oturumu bulunamadı. Yeni oda oluştur veya oda koduyla katıl." });
    }
    const room = matches[0];
    const player = room.players.find(p => !p.isBot && p.resumeToken === token);
    const oldId = player.id;
    if (oldId !== socket.id) {
      socketRooms.delete(oldId);
      player.id = socket.id;
      if (room.hostId === oldId) room.hostId = socket.id;
      if (room.game) {
        room.game.order = room.game.order.map(id => id === oldId ? socket.id : id);
        const hand = room.game.hands.get(oldId);
        room.game.hands.delete(oldId);
        if (hand) room.game.hands.set(socket.id, hand);
        if (room.game.pendingUno?.playerId === oldId) room.game.pendingUno.playerId = socket.id;
        if (room.game.pendingUno?.targetId === oldId) room.game.pendingUno.targetId = socket.id;
        if (room.game.pendingWild4?.offenderId === oldId) room.game.pendingWild4.offenderId = socket.id;
        if (room.game.pendingWild4?.targetId === oldId) room.game.pendingWild4.targetId = socket.id;
        if (room.game.winnerId === oldId) room.game.winnerId = socket.id;
      }
    }
    socketRooms.set(socket.id, room.code);
    socket.join(room.code);
    emitRoom(room);
    if (room.game) {
      socket.emit("gameStarted", { message: "Oyuna yeniden bağlandın." });
      socket.emit("gameState", publicGameState(room, socket.id));
      broadcastGame(room);
    }
    socket.emit("connectionNotice", { recovered: true });
    return reply(callback, { ok: true, room: roomSnapshot(room) });
  });

  socket.on("getRoom", (_payload, callback) => {
    const code = socketRooms.get(socket.id);
    const room = code && rooms.get(code);
    if (!room) return reply(callback, { ok: false, error: "Oda bağlantısı bulunamadı. Yeniden katıl." });
    reply(callback, { ok: true, room: roomSnapshot(room) });
  });

  socket.on("startGame", (_payload, callback) => {
    const code = socketRooms.get(socket.id);
    const room = code && rooms.get(code);
    if (!room) return reply(callback, { ok: false, error: "Önce bir odaya katılmalısın." });
    if (room.hostId !== socket.id) return reply(callback, { ok: false, error: "Oyunu yalnızca oda kurucusu başlatabilir." });
    if (!room.players.some(p => !p.isBot)) return reply(callback, { ok: false, error: "Oyunu başlatmak için odada olmalısın." });
    // Botlar yalnızca tek kişilik oyunda eklenir. 2-4 gerçek oyuncu
    // varsa oyun mevcut oyuncu sayısıyla başlar; boş koltuk doldurulmaz.
    if (room.players.length === 1) {
      // Solo games use one bot opponent so every bot move returns the turn
      // directly to the human player. Online rooms with 2+ humans stay bot-free.
      room.players.push({ id: "bot-" + randomUUID(), name: "Bot Ada", score: 0, isBot: true });
    }
    dealGame(room);
    emitRoom(room);
    io.to(code).emit("gameStarted", { message: "Oyun başladı!" });
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("playCard", (payload = {}, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return rejectOutOfTurn(room, socket, callback);
    if (game.startWildPending) return reply(callback, { ok: false, error: "Önce açılış Jokerinin rengini seçmelisin." });
    const hand = game.hands.get(socket.id) || [];
    const index = hand.findIndex(card => card.id === payload.cardId);
    if (index < 0) return reply(callback, { ok: false, error: "Bu kart elinde bulunmuyor." });
    const card = hand[index];
    if (game.pendingWild4) return reply(callback, { ok: false, error: "Önce +4 cezasını kabul et veya itiraz et." });
    if (game.turnHasDrawn && card.id !== game.drawnCardId)
      return reply(callback, { ok: false, error: "Kart çektikten sonra yalnızca çektiğin kartı oynayabilirsin." });
    const chosenColor = payload.chosenColor;
    if (card.color === "wild" && !VALID_COLORS.has(chosenColor))
      return reply(callback, { ok: false, error: "Joker için geçerli bir renk seçmelisin." });
    if (!canPlay(card, game)) return reply(callback, { ok: false, error: "Bu kart mevcut renge veya sembole uymuyor." });
    if (game.pendingUno && game.pendingUno.playerId !== socket.id && game.pendingUno.targetId === socket.id) applyMissedUnoPenalty(room);

    const previousHandCount = hand.length;
    const colorBefore = game.currentColor;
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

    if (hand.length !== 1) game.pendingUno = null;
    if (hand.length === 0) {
      game.pendingUno = null;
      if (card.value === "+4") {
        const targetId = game.order[nextIndex(game)];
        game.pendingWild4 = { offenderId: socket.id, targetId, colorBefore,
          illegal: hasCurrentColor(hand, colorBefore) };
        game.currentIndex = game.order.indexOf(targetId);
        addActivity(game, playerName(room, socket.id) + " son kart olarak +4 oynadı. İtiraz hakkı açık.", "special");
        broadcastGame(room);
        return reply(callback, { ok: true, state: publicGameState(room, socket.id) });
      }
      if (card.value === "+2") drawCards(game, game.order[nextIndex(game)], 2);
      finishRound(room, socket.id);
      broadcastGame(room);
      return reply(callback, { ok: true, state: publicGameState(room, socket.id) });
    }

    const count = game.order.length;
    if (card.value === "reverse") {
      game.direction *= -1;
      addActivity(game, "Yön değişti!", "special");
      advance(game, count === 2 ? 2 : 1);
    } else if (card.value === "skip") {
      addActivity(game, "Sıradaki oyuncu engellendi!", "special");
      advance(game, 2);
    } else if (card.value === "+2") {
      const targetId = game.order[nextIndex(game)];
      drawCards(game, targetId, 2);
      addActivity(game, playerName(room, targetId) + " +2 nedeniyle 2 kart çekti ve sırası atlandı.", "draw");
      advance(game, 2);
    } else if (card.value === "+4") {
      const targetId = game.order[nextIndex(game)];
      game.pendingWild4 = {
        offenderId: socket.id, targetId, colorBefore,
        illegal: hasCurrentColor(hand, colorBefore)
      };
      game.currentIndex = game.order.indexOf(targetId);
      addActivity(game, playerName(room, socket.id) + " +4 oynadı. İtiraz hakkı açık.", "special");
    } else {
      advance(game, 1);
    }
    if (hand.length === 1 && previousHandCount === 2) {
      game.pendingUno = { playerId: socket.id, targetId: currentPlayerId(game) };
      io.to(socket.id).emit("unoPrompt", { show: true });
      addActivity(game, playerName(room, socket.id) + " UNO demeli!", "uno");
    }
    broadcastGame(room);
    reply(callback, { ok: true, state: publicGameState(room, socket.id) });
  });

  socket.on("drawCard", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return rejectOutOfTurn(room, socket, callback);
    if (game.startWildPending) return reply(callback, { ok: false, error: "Önce açılış Jokerinin rengini seçmelisin." });
    if (game.turnHasDrawn) return reply(callback, { ok: false, error: "Bu tur zaten kart çektin." });
    if (game.pendingWild4) return reply(callback, { ok: false, error: "Önce +4 cezasını kabul et veya itiraz et." });
    if (game.pendingUno && game.pendingUno.playerId !== socket.id && game.pendingUno.targetId === socket.id) applyMissedUnoPenalty(room);
    const card = drawOne(game);
    if (!card) return reply(callback, { ok: false, error: "Çekilecek kart kalmadı." });
    game.hands.get(socket.id).push(card);
    addActivity(game, playerName(room, socket.id) + " 1 kart çekti.", "draw");
    game.turnHasDrawn = true;
    game.drawnCardId = card.id;
    if (!canPlay(card, game)) advance(game, 1);
    broadcastGame(room);
    reply(callback, { ok: true, playable: currentPlayerId(game) === socket.id, state: publicGameState(room, socket.id) });
  });

  socket.on("callUno", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif oyun bulunamadı." });
    if (!game.pendingUno || game.pendingUno.playerId === socket.id)
      return reply(callback, { ok: false, error: "UNO cezasını yalnızca diğer oyuncular verebilir." });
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

  socket.on("chooseStartColor", (payload = {}, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || !game.startWildPending || currentPlayerId(game) !== socket.id)
      return reply(callback, { ok: false, error: "Açılış rengi şu anda senin tarafından seçilemez." });
    if (!VALID_COLORS.has(payload.color))
      return reply(callback, { ok: false, error: "Geçerli bir renk seçmelisin." });
    game.currentColor = payload.color;
    game.startWildPending = false;
    addActivity(game, playerName(room, socket.id) + " açılış rengini seçti.", "special");
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("challengeWild4", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || !game.pendingWild4 || game.pendingWild4.targetId !== socket.id)
      return reply(callback, { ok: false, error: "Bu +4 kartına şu anda itiraz edemezsin." });
    if (game.pendingUno && game.pendingUno.targetId === socket.id) applyMissedUnoPenalty(room);
    const result = resolveWild4(room, true);
    broadcastGame(room);
    reply(callback, result);
  });

  socket.on("acceptWild4", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || !game.pendingWild4 || game.pendingWild4.targetId !== socket.id)
      return reply(callback, { ok: false, error: "Kabul edilecek +4 cezası bulunamadı." });
    if (game.pendingUno && game.pendingUno.targetId === socket.id) applyMissedUnoPenalty(room);
    const result = resolveWild4(room, false);
    broadcastGame(room);
    reply(callback, result);
  });

  socket.on("passTurn", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code), game = room?.game;
    if (!game || game.winnerId) return reply(callback, { ok: false, error: "Aktif bir oyun bulunamadı." });
    if (currentPlayerId(game) !== socket.id) return rejectOutOfTurn(room, socket, callback);
    if (!game.turnHasDrawn || !game.drawnCardId) return reply(callback, { ok: false, error: "Önce desteden kart çekmelisin." });
    addActivity(game, playerName(room, socket.id) + " sırasını geçti.", "normal");
    advance(game, 1);
    broadcastGame(room);
    reply(callback, { ok: true, state: publicGameState(room, socket.id) });
  });

  socket.on("restartGame", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code);
    if (!room?.game?.winnerId) return reply(callback, { ok: false, error: "Yeni el için önce oyun bitmeli." });
    if (room.game.matchWinnerId) return reply(callback, { ok: false, error: "Maç tamamlandı. Yeni maç için yeni oda kur." });
    if (room.game.winnerId !== socket.id && room.hostId !== socket.id)
      return reply(callback, { ok: false, error: "Yeni eli kazanan veya oda kurucusu başlatabilir." });
    dealGame(room);
    broadcastGame(room);
    reply(callback, { ok: true });
  });

  socket.on("getChatHistory", (_payload, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code);
    if (!room?.game) return reply(callback, { ok: false, error: "Sohbet oyun sırasında kullanılabilir." });
    if (!Array.isArray(room.chatMessages)) room.chatMessages = [];
    reply(callback, { ok: true, messages: room.chatMessages.slice(-50) });
  });

  socket.on("chatMessage", (payload = {}, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code);
    if (!room?.game) return reply(callback, { ok: false, error: "Sohbet yalnızca oyun sırasında açık." });
    const message = String(payload.text || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!message) return reply(callback, { ok: false, error: "Mesaj boş olamaz." });
    if (!Array.isArray(room.chatMessages)) room.chatMessages = [];
    const entry = { senderId: socket.id, name: playerName(room, socket.id), text: message, at: Date.now() };
    room.chatMessages.push(entry);
    if (room.chatMessages.length > 50) room.chatMessages.shift();
    io.to(code).emit("chatMessage", entry);
    schedulePersist();
    reply(callback, { ok: true });
  });

  socket.on("sendReaction", (payload = {}, callback) => {
    const code = socketRooms.get(socket.id), room = code && rooms.get(code);
    const allowed = new Set(["👍", "😂", "👏", "😎", "😮", "😭", "🔥"]);
    if (!room?.game) return reply(callback, { ok: false, error: "Tepkiler oyun sırasında kullanılabilir." });
    if (!allowed.has(payload.emoji)) return reply(callback, { ok: false, error: "Geçersiz emoji." });
    io.to(code).emit("playerReaction", { name: playerName(room, socket.id), emoji: payload.emoji });
    reply(callback, { ok: true });
  });

  socket.on("leaveRoom", () => removePlayer(socket));
  socket.on("disconnect", reason => {
    // Mobile browsers may pause background tabs; keep the seat for five minutes.
    if (reason === "server namespace disconnect") { removePlayer(socket); return; }
    const disconnectedId = socket.id;
    setTimeout(() => {
      if (!io.sockets.sockets.has(disconnectedId)) {
        const roomCode = socketRooms.get(disconnectedId);
        const room = roomCode && rooms.get(roomCode);
        if (room && room.players.some(player => player.id === disconnectedId)) {
          if (room.game) addActivity(room.game, (room.players.find(p => p.id === disconnectedId)?.name || "Oyuncu") + " bağlantısı kesildi.", "system");
          removePlayer(socket);
        }
      }
    }, 300000);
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

loadPersistedRooms()
  .then(() => {
    server.listen(PORT, () => console.log("PlayTroop UNO Online listening on port " + PORT));
  })
  .catch(error => {
    console.error("[UNO] Supabase başlatma kontrolü başarısız:", error.message);
    // Fail closed instead of silently starting with an empty room list.
    process.exit(1);
  });