const QUESTIONS = [
  { q: "2, 4, 8, 16, ? dizisinde soru yerine ne gelmelidir?", a: ["18", "24", "32", "36"], correct: 2 },
  { q: "12 × 3 işleminin sonucu kaçtır?", a: ["30", "36", "32", "42"], correct: 1 },
  { q: "Bir düzinede kaç tane vardır?", a: ["10", "12", "13", "14"], correct: 1 },
  { q: "Hangisi diğerlerinden farklıdır?", a: ["Kare", "Üçgen", "Daire", "Küp"], correct: 3 },
  { q: "3, 6, 9, 12, ? dizisinde sıradaki sayı hangisidir?", a: ["14", "15", "16", "18"], correct: 1 },
  { q: "100'ün dörtte biri kaçtır?", a: ["20", "25", "40", "50"], correct: 1 },
  { q: "Haftada kaç gün vardır?", a: ["5", "6", "7", "8"], correct: 2 },
  { q: "1, 1, 2, 3, 5, ? dizisinde sonraki sayı nedir?", a: ["6", "7", "8", "9"], correct: 2 },
  { q: "Hangisi bir asal sayıdır?", a: ["9", "15", "17", "21"], correct: 2 },
  { q: "(8 + 4) ÷ 3 işleminin sonucu kaçtır?", a: ["3", "4", "5", "6"], correct: 1 },
  { q: "Dünya'nın uydusu hangisidir?", a: ["Mars", "Ay", "Venüs", "Jüpiter"], correct: 1 },
  { q: "Su normal basınçta kaç derecede kaynar?", a: ["50°C", "90°C", "100°C", "120°C"], correct: 2 },
  { q: "Bir üçgenin iç açıları toplamı kaç derecedir?", a: ["90°", "180°", "270°", "360°"], correct: 1 },
  { q: "15 × 4 işleminin sonucu kaçtır?", a: ["45", "50", "60", "75"], correct: 2 },
  { q: "5, 10, 20, 40, ? dizisinde sıradaki sayı nedir?", a: ["50", "60", "70", "80"], correct: 3 },
  { q: "Hangisi bir gezegen değildir?", a: ["Satürn", "Plüton", "Neptün", "Uranüs"], correct: 1 },
  { q: "2 saat kaç dakikadır?", a: ["90", "100", "120", "150"], correct: 2 },
  { q: "En küçük asal sayı hangisidir?", a: ["0", "1", "2", "3"], correct: 2 },
  { q: "Bir yıl normalde kaç gündür?", a: ["360", "364", "365", "366"], correct: 2 },
  { q: "9² işleminin sonucu kaçtır?", a: ["18", "72", "81", "99"], correct: 2 }
];

const TABLE = "Rooms";
const sb =
  window.supabaseClient ||
  window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
let currentRoom = null;
let playerSlot = null; // 1 veya 2
let channel = null;

function parseState(raw) {
  if (!raw) return { qIndex: 0, finished: false };
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return { qIndex: 0, finished: false };
    }
  }
  return raw;
}

function renderRoom(room) {
  currentRoom = room;
  $("lobby").classList.add("hidden");
  $("game").classList.remove("hidden");

  $("p1Name").textContent = room.player1 || "Oyuncu 1";
  $("p2Name").textContent = room.player2 || "Bekleniyor...";
  $("p1Score").textContent = room.score1 ?? 0;
  $("p2Score").textContent = room.score2 ?? 0;

  const st = parseState(room.state);
  const safeIndex = Math.min(Math.max(st.qIndex || 0, 0), QUESTIONS.length - 1);
  const q = QUESTIONS[safeIndex];
  $("questionCounter").textContent = `Soru ${safeIndex + 1} / ${QUESTIONS.length}`;

  if (!room.player2) {
    $("turnInfo").textContent = "Rakibin odaya katılması bekleniyor...";
    $("questionText").textContent = q.q;
    $("options").innerHTML = "";
    return;
  }

  if (st.finished) {
    $("questionCounter").textContent = `Tamamlandı (${QUESTIONS.length} / ${QUESTIONS.length})`;
    $("turnInfo").textContent = "Oyun bitti!";
    $("questionText").textContent = `Skor: ${room.score1 ?? 0} - ${room.score2 ?? 0}`;
    $("options").innerHTML = "";
    return;
  }

  const isMyTurn = room.turn === playerSlot;
  $("turnInfo").textContent = isMyTurn ? "Senin sıran!" : `Sıra: Oyuncu ${room.turn}`;
  $("questionText").textContent = q.q;

  const optionsEl = $("options");
  optionsEl.innerHTML = "";
  q.a.forEach((text, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    btn.textContent = text;
    btn.disabled = !isMyTurn;
    btn.onclick = () => answerQuestion(idx);
    optionsEl.appendChild(btn);
  });
}

async function answerQuestion(choiceIdx) {
  if (!currentRoom || currentRoom.turn !== playerSlot) return;
  const st = parseState(currentRoom.state);
  const currentIndex = Math.min(Math.max(st.qIndex || 0, 0), QUESTIONS.length - 1);
  const q = QUESTIONS[currentIndex];
  const isCorrect = choiceIdx === q.correct;

  const score1 = (currentRoom.score1 ?? 0) + (playerSlot === 1 && isCorrect ? 1 : 0);
  const score2 = (currentRoom.score2 ?? 0) + (playerSlot === 2 && isCorrect ? 1 : 0);
  const nextIndex = currentIndex + 1;
  const finished = nextIndex >= QUESTIONS.length;
  const nextTurn = playerSlot === 1 ? 2 : 1;

  const { data, error } = await sb
    .from(TABLE)
    .update({
      score1,
      score2,
      turn: nextTurn,
      state: JSON.stringify({ qIndex: finished ? currentIndex : nextIndex, finished })
    })
    .eq("id", currentRoom.id)
    .select()
    .single();

  if (error) {
    $("gameStatus").textContent = "Güncelleme hatası: " + error.message;
    return;
  }
  $("gameStatus").textContent = isCorrect ? "Doğru! +1 puan" : "Yanlış!";
  renderRoom(data);
}

function subscribeRoom(code) {
  if (channel) sb.removeChannel(channel);
  channel = sb
    .channel("room-" + code)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: TABLE, filter: `code=eq.${code}` },
      (payload) => renderRoom(payload.new)
    )
    .subscribe();
}

$("createRoomBtn").onclick = async () => {
  const name = $("playerName").value.trim() || "Oyuncu 1";
  const code = ($("roomCode").value.trim() || Math.random().toString(36).slice(2, 8)).toUpperCase();

  const { data, error } = await sb
    .from(TABLE)
    .insert({
      code,
      player1: name,
      score1: 0,
      score2: 0,
      turn: 1,
      state: JSON.stringify({ qIndex: 0, finished: false })
    })
    .select()
    .single();

  if (error) {
    $("status").textContent = "Oda açılamadı: " + error.message;
    return;
  }
  playerSlot = 1;
  subscribeRoom(code);
  renderRoom(data);
};

$("joinRoomBtn").onclick = async () => {
  const name = $("playerName").value.trim() || "Oyuncu 2";
  const code = $("roomCode").value.trim().toUpperCase();
  if (!code) {
    $("status").textContent = "Önce oda kodunu yaz.";
    return;
  }

  const { data: room, error: findErr } = await sb.from(TABLE).select("*").eq("code", code).single();
  if (findErr || !room) {
    $("status").textContent = "Oda bulunamadı.";
    return;
  }

  const { data: updated, error: updErr } = await sb
    .from(TABLE)
    .update({ player2: name })
    .eq("id", room.id)
    .select()
    .single();

  if (updErr) {
    $("status").textContent = "Katılım hatası: " + updErr.message;
    return;
  }
  playerSlot = 2;
  subscribeRoom(code);
  renderRoom(updated);
};
