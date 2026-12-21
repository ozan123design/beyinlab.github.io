
(() => {
  "use strict";

  const gamesSection = document.querySelector("#oyunlar");
  const gameGrid = document.querySelector(".game-grid");

  if (!gamesSection || !gameGrid) return;

  const cards = [...gameGrid.querySelectorAll(".game-card")];

  // Mevcut oyunları kategorilere ayır.
  const categoryMap = {
    sudoku: "zeka",
    "2048": "zeka",
    memory: "zeka",
    word: "zeka",
    minesweeper: "zeka",
    nonogram: "zeka",
    chess: "zeka",
    duel: "sosyal",
    arcade: "arcade"
};
  

  cards.forEach((card) => {
    const game = card.dataset.game;
    const title = card.querySelector(".game-card-title")?.textContent || "";
    const href = card.getAttribute("href") || "";

    let category = game ? categoryMap[game] : "";

    if (href.includes("duello")) category = "sosyal";
    if (href.includes("oyunlar")) category = "arcade";

    card.dataset.category = category || "diger";
    card.dataset.search = (
      title + " " +
      (card.querySelector(".game-card-desc")?.textContent || "")
    ).toLocaleLowerCase("tr-TR");
  });

  // Filtre alanını oluştur.
  const filterArea = document.createElement("div");
  filterArea.className = "platform-tools";

  filterArea.innerHTML = `
    <div class="category-filters" aria-label="Oyun kategorileri">
      <button class="category-filter active" data-category="all">🎮 Tümü</button>
      <button class="category-filter" data-category="zeka">🧠 Zekâ ve Mantık</button>
      <button class="category-filter" data-category="arcade">⚡ Arcade</button>
      <button class="category-filter" data-category="sosyal">⚔️ Çok Oyunculu</button>
      <button class="category-filter" data-category="diger">✨ Diğer</button>
    </div>
    <div class="game-search-wrap">
      <input class="game-search" type="search"
        placeholder="🔎 Oyun ara..."
        aria-label="Oyun ara">
    </div>
  `;

  const heading = gamesSection.querySelector(".section-heading");
  if (heading) {
    heading.insertAdjacentElement("afterend", filterArea);
  } else {
    gameGrid.insertAdjacentElement("beforebegin", filterArea);
  }

  const filterButtons = [
    ...filterArea.querySelectorAll(".category-filter")
  ];
  const searchInput = filterArea.querySelector(".game-search");

  let selectedCategory = "all";

  function filterGames() {
    const query = searchInput.value
      .trim()
      .toLocaleLowerCase("tr-TR");

    cards.forEach((card) => {
      const categoryMatch =
        selectedCategory === "all" ||
        card.dataset.category === selectedCategory;

      const searchMatch =
        !query || card.dataset.search.includes(query);

      card.hidden = !(categoryMatch && searchMatch);
    });
  }

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;

      filterButtons.forEach((item) => {
        item.classList.toggle("active", item === button);
      });

      filterGames();
    });
  });

  searchInput.addEventListener("input", filterGames);

  // Koyu tema varsayılan olsun.
  const themeButton = document.querySelector("#themeBtn");

  function updateThemeIcon() {
    if (!themeButton) return;
    themeButton.textContent =
      document.body.classList.contains("light") ? "🌙" : "☀️";
  }

  updateThemeIcon();

  if (themeButton) {
    themeButton.addEventListener("click", () => {
      setTimeout(updateThemeIcon, 0);
    });
  }

  // Oyun açılınca sayfanın arka planda kaymasını engelle.
  const playSection = document.querySelector("#playSection");

  if (playSection) {
    const observer = new MutationObserver(() => {
      const isOpen = !playSection.classList.contains("hidden");
      document.body.classList.toggle("game-is-open", isOpen);
    });

    observer.observe(playSection, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  console.log("PlayTroop platform araçları hazır.");
})();
