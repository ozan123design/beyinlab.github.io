
function completeGame(message) {
  if (gameCompleted) return;

  gameCompleted = true;
  stopGameTimer();

  const feedback = $("#gameFeedback");

  if (feedback) {
    feedback.textContent = message;
  }

  const completionId =
    currentGame + "-" + Date.now() + "-" +
    Math.random().toString(36).slice(2);

  document.dispatchEvent(
    new CustomEvent("playtroop:game-complete", {
      detail: {
        game: currentGame,
        xp: 10,
        completionId: completionId
      }
    })
  );
}
