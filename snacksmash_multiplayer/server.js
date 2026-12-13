const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true }));

const rooms = new Map();
const foods = {
  Pizza: { emoji: "🍕", power: 14 },
  Burger: { emoji: "🍔", power: 13 },
  Taco: { emoji: "🌮", power: 12 },
  Donut: { emoji: "🍩", power: 16 },
  Sushi: { emoji: "🍣", power: 18 },
  Watermelon: { emoji: "🍉", power: 20 },
  Pretzel: { emoji: "🥨", power: 22 }
};
const roomCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

function publicRoom(room) {
  return {
    code: room.code,
    status: room.status,
    players: room.players.map(p => ({
      id: p.id, name: p.name, food: p.food,
      hp: p.hp, ready: p.ready, connected: p.connected
    })),
    turn: room.turn,
    log: room.log.slice(-5)
  };
}
function sendRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}
function addLog(room, msg) {
  room.log.push(msg);
  room.log = room.log.slice(-20);
}
function endBattle(room, winnerIndex) {
  room.status = "finished";
  room.winner = winnerIndex;
  const winner = room.players[winnerIndex];
  addLog(room, `🏆 ${winner.name} wins the battle!`);
  io.to(room.code).emit("battle:finished", {
    winnerId: winner.id,
    winnerName: winner.name,
    loserName: room.players[1 - winnerIndex].name
  });
  sendRoom(room);
}
function startBattle(room) {
  if (room.players.length !== 2 || !room.players.every(p => p.ready)) return;
  room.status = "battle";
  room.turn = 0;
  room.players.forEach(p => p.hp = 100);
  addLog(room, "⚔️ The food fight has begun!");
  io.to(room.code).emit("battle:started");
  sendRoom(room);
}

io.on("connection", socket => {
  socket.on("room:create", ({ name, food }, cb = () => {}) => {
    let code;
    do { code = roomCode(); } while (rooms.has(code));
    const room = {
      code, status: "waiting", turn: 0, log: [],
      players: [{
        id: socket.id, name: String(name || "Player 1").slice(0, 16),
        food: foods[food] ? food : "Pizza", hp: 100, ready: false, connected: true
      }]
    };
    rooms.set(code, room);
    socket.join(code);
    cb({ ok: true, code, playerIndex: 0 });
    sendRoom(room);
  });

  socket.on("room:join", ({ code, name, food }, cb = () => {}) => {
    code = String(code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return cb({ ok: false, error: "That room code wasn't found." });
    if (room.players.length >= 2) return cb({ ok: false, error: "That room already has two players." });
    if (room.status !== "waiting") return cb({ ok: false, error: "That battle has already started." });
    room.players.push({
      id: socket.id, name: String(name || "Player 2").slice(0, 16),
      food: foods[food] ? food : "Burger", hp: 100, ready: false, connected: true
    });
    socket.join(code);
    cb({ ok: true, code, playerIndex: 1 });
    addLog(room, `${room.players[1].name} joined the room.`);
    sendRoom(room);
  });

  socket.on("player:food", ({ code, food }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.status !== "waiting" || !foods[food]) return;
    const p = room.players.find(x => x.id === socket.id);
    if (!p) return;
    p.food = food;
    sendRoom(room);
  });

  socket.on("player:ready", ({ code }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.status !== "waiting") return;
    const p = room.players.find(x => x.id === socket.id);
    if (!p) return;
    p.ready = true;
    addLog(room, `${p.name} is ready!`);
    startBattle(room);
    sendRoom(room);
  });

  socket.on("battle:move", ({ code, move }, cb = () => {}) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.status !== "battle") return cb({ ok: false, error: "Battle isn't active." });
    const idx = room.players.findIndex(p => p.id === socket.id);
    if (idx < 0 || idx !== room.turn) return cb({ ok: false, error: "Wait for your turn." });
    if (!["crunch", "blast", "snack"].includes(move)) return cb({ ok: false, error: "Unknown move." });
    const player = room.players[idx];
    const enemy = room.players[1 - idx];
    let message;
    if (move === "snack") {
      const before = player.hp;
      player.hp = Math.min(100, player.hp + 22);
      message = `${player.name} takes a snack break and restores ${player.hp - before} HP!`;
    } else {
      const base = foods[player.food].power;
      const damage = move === "blast" ? base + 13 : base + Math.floor(Math.random() * 6);
      enemy.hp = Math.max(0, enemy.hp - damage);
      message = `${player.name}'s ${player.food} deals ${damage} damage!`;
    }
    addLog(room, message);
    if (enemy.hp <= 0) {
      cb({ ok: true });
      endBattle(room, idx);
      return;
    }
    room.turn = 1 - idx;
    cb({ ok: true });
    sendRoom(room);
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms) {
      const p = room.players.find(x => x.id === socket.id);
      if (!p) continue;
      p.connected = false;
      addLog(room, `${p.name} disconnected.`);
      if (room.status === "waiting") {
        rooms.delete(code);
        io.to(code).emit("room:closed", "The room creator disconnected.");
      } else {
        sendRoom(room);
      }
      break;
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => console.log(`SnackSmash running on ${PORT}`));
