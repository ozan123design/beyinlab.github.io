const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { randomInt } = require("node:crypto");
const path = require("node:path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || "*" }
});

const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.join(__dirname, "public");

app.use(express.static(publicDir));
app.get("/health", (_req, res) => res.json({ ok: true, service: "playtroop-uno-online" }));

// roomCode -> { code, hostId, started, players: [{ id, name }] }
const rooms = new Map();
const socketRooms = new Map();

function cleanName(value) {
  return String(value || "").trim().replace(/[<>]/g, "").slice(0, 16);
}

function makeRoomCode() {
  let code;
  do {
    code = String(randomInt(0, 10000)).padStart(4, "0");
  } while (rooms.has(code));
  return code;
}

function roomSnapshot(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    started: room.started,
    players: room.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      isHost: player.id === room.hostId,
      seat: index + 1
    }))
  };
}

function emitRoom(room) {
  io.to(room.code).emit("roomUpdate", roomSnapshot(room));
}

function leaveCurrentRoom(socket) {
  const code = socketRooms.get(socket.id);
  if (!code) return;

  const room = rooms.get(code);
  socketRooms.delete(socket.id);
  socket.leave(code);
  if (!room) return;

  room.players = room.players.filter(player => player.id !== socket.id);

  if (room.players.length === 0) {
    rooms.delete(code);
    return;
  }

  // If the host leaves, hand lobby ownership to the first remaining player.
  if (room.hostId === socket.id) {
    room.hostId = room.players[0].id;
  }

  emitRoom(room);
}

io.on("connection", socket => {
  socket.on("createRoom", (payload = {}, callback) => {
    if (socketRooms.has(socket.id)) leaveCurrentRoom(socket);

    const name = cleanName(payload.name);
    if (!name) {
      if (typeof callback === "function") callback({ ok: false, error: "Lütfen oyuncu adını gir." });
      return;
    }

    const code = makeRoomCode();
    const room = {
      code,
      hostId: socket.id,
      started: false,
      players: [{ id: socket.id, name }]
    };

    rooms.set(code, room);
    socketRooms.set(socket.id, code);
    socket.join(code);
    emitRoom(room);

    if (typeof callback === "function") callback({ ok: true, room: roomSnapshot(room) });
  });

  socket.on("joinRoom", (payload = {}, callback) => {
    if (socketRooms.has(socket.id)) leaveCurrentRoom(socket);

    const name = cleanName(payload.name);
    const code = String(payload.code || "").trim();

    if (!name) {
      if (typeof callback === "function") callback({ ok: false, error: "Lütfen oyuncu adını gir." });
      return;
    }
    if (!/^\d{4}$/.test(code)) {
      if (typeof callback === "function") callback({ ok: false, error: "Oda kodu 4 rakam olmalı." });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      if (typeof callback === "function") callback({ ok: false, error: "Bu kodla açık bir oda bulunamadı." });
      return;
    }
    if (room.started) {
      if (typeof callback === "function") callback({ ok: false, error: "Bu oyunun başlamış." });
      return;
    }
    if (room.players.length >= 4) {
      if (typeof callback === "function") callback({ ok: false, error: "Oda dolu. En fazla 4 oyuncu katılabilir." });
      return;
    }

    room.players.push({ id: socket.id, name });
    socketRooms.set(socket.id, code);
    socket.join(code);
    emitRoom(room);

    if (typeof callback === "function") callback({ ok: true, room: roomSnapshot(room) });
  });

  socket.on("startGame", (_payload, callback) => {
    const code = socketRooms.get(socket.id);
    const room = code && rooms.get(code);

    if (!room) {
      if (typeof callback === "function") callback({ ok: false, error: "Önce bir odaya katılmalısın." });
      return;
    }
    if (room.hostId !== socket.id) {
      if (typeof callback === "function") callback({ ok: false, error: "Oyunu yalnızca oda kurucusu başlatabilir." });
      return;
    }
    if (room.players.length < 2) {
      if (typeof callback === "function") callback({ ok: false, error: "Başlamak için en az 2 oyuncu gerekli." });
      return;
    }

    room.started = true;
    emitRoom(room);
    io.to(code).emit("gameStarted", { message: "Oyun Başladı - Masa Hazırlanıyor..." });
    if (typeof callback === "function") callback({ ok: true });
  });

  socket.on("leaveRoom", () => leaveCurrentRoom(socket));
  socket.on("disconnect", () => leaveCurrentRoom(socket));
});

server.listen(PORT, () => {
  console.log(`PlayTroop UNO Online listening on port ${PORT}`);
});
