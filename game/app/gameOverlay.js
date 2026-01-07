// Game over overlay handler
export function createGameOverlayHandler(gameOverState, gameHandlers) {
  return function showGameOverOverlayDirect(title, message) {

    if (gameOverState.overlayElement) {
      return;
    }

    gameOverState.overlayElement = true;

    document.querySelectorAll('.game-over-overlay').forEach(el => el.remove());

    const overlay = document.createElement('div');
    overlay.className = 'game-over-overlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:100;backdrop-filter:blur(4px);';

    const content = document.createElement('div');
    content.className = 'game-over-content';
    content.style.cssText = 'background:rgba(15,23,42,0.95);border:2px solid rgba(220,38,38,0.5);border-radius:12px;padding:3rem 2.5rem;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.5);max-width:90%;width:450px;';

    const h2 = document.createElement('h2');
    h2.textContent = title;
    h2.style.cssText = 'color:#f43f5e;font-size:3.5rem;margin:0 0 1rem;font-weight:900;text-shadow:0 2px 8px rgba(244,63,94,0.5);letter-spacing:1px;';

    const p = document.createElement('p');
    p.textContent = message;
    p.style.cssText = 'color:#e2e8f0;font-size:1.3rem;margin:0.5rem 0 2rem;';

    const buttonRow = document.createElement('div');
    buttonRow.className = 'button-row';
    buttonRow.style.cssText = 'display:flex;gap:1rem;justify-content:center;margin-top:1.5rem;';

    const button = document.createElement('button');
    button.textContent = 'Back to Lobby';
    button.className = 'primary';
    button.onclick = () => {
      if (gameOverState.overlayElement) {
        if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
        gameOverState.overlayElement = null;
      }
      gameHandlers.onRestart();
    };

    buttonRow.appendChild(button);
    content.appendChild(h2);
    content.appendChild(p);
    content.appendChild(buttonRow);
    overlay.appendChild(content);

    document.body.appendChild(overlay);
    gameOverState.overlayElement = overlay;
  };
}
