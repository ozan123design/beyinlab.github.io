import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const QUESTIONS = [
  { q: "Dünyanın en büyük okyanusu hangisidir?", options: ["Atlantik", "Hint", "Pasifik", "Arktik"], answer: 2 },
  { q: "Su hangi sıcaklıkta kaynar (normal basınçta)?", options: ["90°C", "100°C", "110°C", "120°C"], answer: 1 },
  { q: "Güneş sistemindeki en büyük gezegen hangisidir?", options: ["Satürn", "Jüpiter", "Neptün", "Mars"], answer: 1 },
  { q: "İnsan vücudunda kaç kemik vardır (yetişkin)?", options: ["186", "206", "226", "246"], answer: 1 },
  { q: "Türkiye'nin başkenti neresidir?", options: ["İstanbul", "İzmir", "Ankara", "Bursa"], answer: 2 }
];

const state = {
  sb: null,
  room: null,
  role: null,
  channel: null,
  pollTimer: null
};

const el = {
  nameInput: document.getElementById("playerName"),
  codeInput: document.getElementById("roomCode"),
  createBtn: document.getElementById("createRoomBtn"),
  joinBtn: document.getElementById("joinRoomBtn"),
  statusText: document.getElementById("statusText"),
  playersText: document.getElementById("playersText"),
  questionBox: document.getElementById("questionBox")
};

function setStatus(msg) {
  if (el.statusText) el.statusText.textContent = msg;
}

function normalizeCode(raw) {
  return (raw || "").trim().toUpperCase();
}

function initSupabase() {
  if (!window.supabase || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    setStatus("Supabase bağlantısı eksik. config.js kontrol et.");
    return false;
  }
  if (!state.sb) {
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return true;
}

function renderRoom(room) {
  if (!room) return;
  state.room = room;

  const p1 = room.player1 || "Bekleniyor...";
  const p2 = room.player2 || "Bekleniyor...";

  if (el.playersText) {
    el.playersText.textContent = `${p1} (${room.score1 ?? 0}) vs ${p2} (${room.score2 ?? 0})`;
  }

  if (!room.player2) {
    setStatus(`Oda ${room.code} açık. Rakip bekleniyor...`);
  } else {
    setStatus(`Oda ${room.code} hazır! ${p1} vs ${p2}`);
  }

  if (el.questionBox) {
    const qIndex = room.question_index ?? 0;
    const q = QUESTIONS[qIndex % QUESTIONS.length];
    el.questionBox.innerHTML = `
      <div>Soru ${(qIndex % QUESTIONS.length) + 1} / ${QUESTIONS.length}</div>
      <h3>${q.q}</h3>
      <div class="options">
        ${q.options.map((opt, idx) => `<button type="button" data-opt="${idx}">${opt}</button>`).join("")}
      </div>
    `;
    el.questionBox.querySelectorAll("button[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => handleAnswer(Number(btn.dataset.opt)));
    });
  }
}


// Düello için hafif, kapatılabilir arayüz sesleri.
let duelSoundOn = true;
let duelAudio = null;
function duelBeep(freq = 560) {
  if (!duelSoundOn) return;
  try {
    duelAudio = duelAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (duelAudio.state === "suspended") duelAudio.resume();
    const osc = duelAudio.createOscillator();
    const gain = duelAudio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.035, duelAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, duelAudio.currentTime + 0.07);
    osc.connect(gain); gain.connect(duelAudio.destination);
    osc.start(); osc.stop(duelAudio.currentTime + 0.07);
  } catch (_) {}
}
const duelSoundButton = document.getElementById("soundToggle");
duelSoundButton?.addEventListener("click", () => {
  duelSoundOn = !duelSoundOn;
  duelSoundButton.textContent = duelSoundOn ? "🔊 Ses açık" : "🔇 Ses kapalı";
  duelSoundButton.setAttribute("aria-pressed", String(duelSoundOn));
  if (duelSoundOn) duelBeep(700);
});

async function handleAnswer(selectedIndex) {
  duelBeep(selectedIndex === QUESTIONS[(state.room?.question_index ?? 0) % QUESTIONS.length]?.answer ? 740 : 260);
  if (!state.room || !state.role) return;
  const qIndex = state.room.question_index ?? 0;
  const q = QUESTIONS[qIndex % QUESTIONS.length];
  const isCorrect = selectedIndex === q.answer;

  const patch = {
    question_index: qIndex + 1,
    updated_at: new Date().toISOString()
  };

  if (state.role === "player1" && isCorrect) {
    patch.score1 = (state.room.score1 || 0) + 1;
  }
  if (state.role === "player2" && isCorrect) {
    patch.score2 = (state.room.score2 || 0) + 1;
  }

  const { data, error } = await state.sb
    .from("rooms")
    .update(patch)
    .eq("code", state.room.code)
    .select()
    .single();

  if (error) {
    setStatus("Puan güncellenemedi: " + error.message);
    return;
  }
  renderRoom(data);
}

function startSync(code) {
  if (state.channel) {
    state.sb.removeChannel(state.channel);
  }
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
  }

  state.channel = state.sb
    .channel("room-" + code)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "rooms", filter: `code=eq.${code}` },
      (payload) => {
        if (payload.new) renderRoom(payload.new);
      }
    )
    .subscribe();

  state.pollTimer = setInterval(async () => {
    const { data } = await state.sb
      .from("rooms")
      .select("*")
      .eq("code", code)
      .maybeSingle();
    if (data) renderRoom(data);
  }, 2000);
}

async function createRoom() {
  if (!initSupabase()) return;
  const name = (el.nameInput?.value || "Oyuncu 1").trim();
  const code = normalizeCode(el.codeInput?.value) || "BEYIN20";

  const { data, error } = await state.sb
    .from("rooms")
    .upsert(
      {
        code,
        player1: name,
        player2: null,
        score1: 0,
        score2: 0,
        question_index: 0,
        status: "waiting",
        updated_at: new Date().toISOString()
      },
      { onConflict: "code" }
    )
    .select()
    .single();

  if (error) {
    setStatus("Oda kurulamadı: " + error.message);
    return;
  }

  state.role = "player1";
  renderRoom(data);
  startSync(code);
}

async function joinRoom() {
  if (!initSupabase()) return;
  const name = (el.nameInput?.value || "Oyuncu 2").trim();
  const code = normalizeCode(el.codeInput?.value);

  if (!code) {
    setStatus("Önce oda kodunu gir.");
    return;
  }

  const { data: existing, error: findError } = await state.sb
    .from("rooms")
    .select("*")
    .eq("code", code)
    .maybeSingle();

  if (findError || !existing) {
    setStatus("Oda bulunamadı.");
    return;
  }

  const { data, error } = await state.sb
    .from("rooms")
    .update({
      player2: name,
      status: "playing",
      updated_at: new Date().toISOString()
    })
    .eq("code", code)
    .select()
    .single();

  if (error) {
    setStatus("Odaya katılınamadı: " + error.message);
    return;
  }

  state.role = "player2";
  renderRoom(data);
  startSync(code);
}

el.createBtn?.addEventListener("click", createRoom);
el.joinBtn?.addEventListener("click", joinRoom);
