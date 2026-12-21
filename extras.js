
(() => {
  const KEY = "beyinlab_player_v1";

  const today = () => new Date().toLocaleDateString("en-CA");

  const load = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {
        xp: 0,
        gamesPlayed: 0,
        activeDays: [],
        lastVisit: "",
        streak: 0,
        bestStreak: 0,
        dailyClaim: ""
      };
    } catch {
      return {
        xp: 0,
        gamesPlayed: 0,
        activeDays: [],
        lastVisit: "",
        streak: 0,
        bestStreak: 0,
        dailyClaim: ""
      };
    }
  };

  let player = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(player));
    } catch (error) {
      console.warn("BeyinLab verileri kaydedilemedi.", error);
    }
    render();
  }

  function addActiveDay() {
    const date = today();

    if (!player.activeDays.includes(date)) {
      player.activeDays.push(date);
    }

    if (player.lastVisit !== date) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayText = yesterday.toLocaleDateString("en-CA");

      player.streak = player.lastVisit === yesterdayText
        ? player.streak + 1
        : 1;

      player.bestStreak = Math.max(
        player.bestStreak || 0,
        player.streak
      );

      player.lastVisit = date;
    }
  }

  function levelInfo(xp) {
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

  function render() {
    const info = levelInfo(player.xp);

    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    set("headerXp", player.xp + " XP");
    set("headerStreak", player.streak + " gün");
    set("profileXp", player.xp);
    set("gamesPlayed", player.gamesPlayed);
    set("daysPlayed", player.activeDays.length);
    set("bestStreak", player.bestStreak);
    set("levelName", "Seviye " + info.level + " · " + info.name);
    set("levelCurrent", "Seviye " + info.level);
    set("levelNext", "Sonraki seviye: " + (info.level * 100) + " XP");

    const bar = document.getElementById("levelProgress");
    if (bar) bar.style.width = info.progress + "%";

    const claim = document.getElementById("claimDaily");
    const message = document.getElementById("dailyMessage");

    if (claim && message) {
      const claimed = player.dailyClaim === today();

      claim.disabled = claimed;
      claim.textContent = claimed ? "Ödül alındı ✓" : "Günlük ödülü al";
      message.textContent = claimed
        ? "Bugünkü ödülünü aldın. Yarın tekrar gel!"
        : "Bugün giriş yaparak 10 XP kazan.";
    }
  }

  addActiveDay();
  save();

  document.querySelectorAll('.game-card[data-game]').forEach(card => {
    card.addEventListener("click", () => {
      player.gamesPlayed += 1;
      player.xp += 5;
      addActiveDay();
      save();
    });
  });

  const claim = document.getElementById("claimDaily");

  if (claim) {
    claim.addEventListener("click", () => {
      if (player.dailyClaim === today()) return;

      player.dailyClaim = today();
      player.xp += 10;
      addActiveDay();
      save();
    });
  }

  render();
})();
