(() => {
  "use strict";
  const section = document.getElementById("oyunlar");
  if (!section || document.querySelector(".pt-premium-hero")) return;
  const hero = document.createElement("section");
  hero.className = "pt-premium-hero";
  hero.setAttribute("aria-label", "PlayTroop oyun platformu");
  hero.innerHTML = `
    <div class="pt-hero-copy">
      <span class="pt-hero-kicker"><i></i> OYUNUN YENİ ADRESİ</span>
      <h1>Bir oyun seç.<br><em>Modunu yükselt.</em></h1>
      <p>Zekânı test et, reflekslerini konuştur, arkadaşlarına meydan oku. En sevdiğin mini oyunlar tek bir yerde.</p>
      <div class="pt-hero-actions">
        <a class="pt-hero-primary" href="#oyunlar">Oyunları keşfet <span>↗</span></a>
        <a class="pt-hero-secondary" href="#gunun-gorevi">Günlük ödül <span>✦</span></a>
      </div>
      <div class="pt-hero-metrics">
        <span class="pt-hero-metric">🎮 <b class="pt-game-count">20+</b> mini oyun</span>
        <span class="pt-hero-metric">⚡ <b>7</b> oyun kategorisi</span>
        <span class="pt-hero-metric">📱 <b>Mobil</b> uyumlu</span>
      </div>
    </div>
    <div class="pt-hero-art" aria-hidden="true">
      <div class="pt-hero-orbit"></div><div class="pt-hero-controller">🎮</div>
      <span class="pt-hero-float one">🏆</span><span class="pt-hero-float two">🧩</span>
    </div>`;
  section.parentNode.insertBefore(hero, section);
  const updateCount = () => {
    const count = document.querySelectorAll("#gameGrid .game-card").length;
    document.querySelectorAll(".pt-game-count").forEach(el => el.textContent = count + "+");
  };
  updateCount();
  const grid = document.getElementById("gameGrid");
  if (grid && "MutationObserver" in window) new MutationObserver(updateCount).observe(grid, {childList:true,subtree:true});
})();