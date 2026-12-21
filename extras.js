
(() => {
  const KEY = "beyinlab_player_v1";
  const COMPLETED_KEY = "playtroop_completed_ids_v1";

  const getToday = () => {
    const date = new Date();
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  };

  const defaultPlayer = () => ({
    xp: 0,
    gamesPlayed: 0,
    activeDays: [],
    lastVisit: "",
    streak: 0,
    bestStreak: 0,
    dailyClaim: ""
  });

  function loadPlayer() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));

      if (!saved || typeof saved !== "object") {
        return defaultPlayer();
      }

      return {
        ...defaultPlayer(),
        ...saved,
        xp: Math.max(0, Number(saved.xp) || 0),
        gamesPlayed: Math.max(0, Number(saved.gamesPlayed) || 0),
        activeDays: Array.isArray(saved.activeDays)
          ? saved.activeDays
          : []
      };
    } catch {
      return defaultPlayer();
    }
  }

  function getCompletedIds() {
    try {
      const ids = JSON.parse(localStorage.getItem(COMPLETED_KEY));
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  }

  let player = loadPlayer();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(player));
    } catch (error) {
      console.warn("Oyuncu verileri kaydedilemedi:", error);
    }

    render();
  }

  function addActiveDay() {
    const today = getToday();

    if (!player.activeDays.includes(today)) {
      player.activeDays.push(today);
    }

    if (player.lastVisit !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const yesterdayText = [
        yesterday.getFullYear(),
        String(yesterday.getMonth() + 1).padStart(2, "0"),
        String(yesterday.getDate()).padStart(2, "0")
      ].join("-");

      player.streak = player.lastVisit === yesterdayText
        ? player.streak + 1
        : 1;

      player.bestStreak = Math.max(
        player.bestStreak || 0,
        player.streak
      );

      player.lastVisit = today;
    }
  }

  function getLevelInfo(xp) {
    const level = Math.floor(xp / 100) + 1;
    const progress = xp % 100;

    const names = [
      "Yeni Başlayan",
      "Meraklı Zihin",
      "Zihin Kaşifi",
      "Mantık Ustası",
      "Zeka Avcısı",
      "Beyin Şampiyonu",
      "Dahi"
    ];

    return {
      level,
      progress,
      name: names[Math.min(level - 1, names.length - 1)]
    };
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function render() {
    const info = getLevelInfo(player.xp);

    setText("headerXp", player.xp + " XP");
    setText("headerStreak", player.streak + " gün");
    setText("profileXp", player.xp);
    setText("gamesPlayed", player.gamesPlayed);
    setText("daysPlayed", player.activeDays.length);
    setText("bestStreak", player.bestStreak);

    setText(
      "levelName",
      "Seviye " + info.level + " · " + info.name
    );

    setText("levelCurrent", "Seviye " + info.level);
    setText(
      "levelNext",
      "Sonraki seviye: " + (info.level * 100) + " XP"
    );

    const progress = document.getElementById("levelProgress");

    if (progress) {
      progress.style.width = info.progress + "%";
    }

    const claim = document.getElementById("claimDaily");
    const message = document.getElementById("dailyMessage");

    if (claim && message) {
      const claimed = player.dailyClaim === getToday();

      claim.disabled = claimed;
      claim.textContent = claimed
        ? "Ödül alındı ✓"
        : "Günlük ödülü al";

      message.textContent = claimed
        ? "Bugünkü ödülünü aldın. Yarın tekrar gel!"
        : "Bugün giriş yaparak 10 XP kazan.";
    }
  }

  addActiveDay();
  save();

  document.addEventListener("playtroop:game-complete", (event) => {
    const detail = event.detail || {};
    const game = detail.game;
    const completionId = detail.completionId;

    if (!game || !completionId) return;

    const completedIds = getCompletedIds();

    if (completedIds.includes(completionId)) return;

    completedIds.push(completionId);

    try {
      localStorage.setItem(
        COMPLETED_KEY,
        JSON.stringify(completedIds.slice(-500))
      );
    } catch (error) {
      console.warn("Tamamlanma kaydı kaydedilemedi:", error);
      return;
    }

    player.gamesPlayed += 1;
    player.xp += 10;

    addActiveDay();
    save();
  });

  const claim = document.getElementById("claimDaily");

  if (claim) {
    claim.addEventListener("click", () => {
      if (player.dailyClaim === getToday()) return;

      player.dailyClaim = getToday();
      player.xp += 10;

      addActiveDay();
      save();
    });
  }

  render();
})();
