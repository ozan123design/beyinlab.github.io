
(() => {
  const KEY = "beyinlab_player_v1";

  const getToday = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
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
        xp: Number(saved.xp) || 0,
        gamesPlayed: Number(saved.gamesPlayed) || 0,
        activeDays: Array.isArray(saved.activeDays) ? saved.activeDays : []
      };
    } catch {
      return defaultPlayer();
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

  // Siteye girilen günü kaydet.
  addActiveDay();
  save();

  // Oyun tamamlanınca XP ver.
  document.addEventListener("playtroop:game-complete", (event) => {
    const game = event.detail?.game;

    if (!game) return;

    player.gamesPlayed += 1;
    player.xp += 10;

    addActiveDay();
    save();
  });

  // Günlük ödül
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
