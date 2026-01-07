// Router setup
import { createRouter } from '../mf.js';

export function setupRouter(store, audio, gameOverState) {

  const routesObject = {
    '/': null,
    '/game': null,
    '*': null
  };
  const router = createRouter(routesObject);

  router.routes = routesObject;

  router.onChange(()=>{
    const route = router.current();
    if (route==='home' || location.hash==="#/"){
      if (audio.isEnabled()) audio.musicStop();
      gameOverState.state = null;
      gameOverState.handled = false;
      if (gameOverState.overlayElement) {
        if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
        gameOverState.overlayElement = null;
      }
      const orphaned1 = document.querySelector('.game-over-overlay');
      if (orphaned1) orphaned1.remove();
    } else if (route==='/lobby'){
      const nick = store.getState().nick;
      if (!nick || !nick.trim()) {
        alert('You must enter a nickname to join the lobby.');
        router.navigate('/');
        return;
      }
      if (audio.isEnabled()) audio.musicStop();
      gameOverState.state = null;
      gameOverState.handled = false;
      if (gameOverState.overlayElement) {
        if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
        gameOverState.overlayElement = null;
      }
      const orphaned2 = document.querySelector('.game-over-overlay');
      if (orphaned2) orphaned2.remove();
    }
  });

  return router;
}

export function setupAutoConnect(store, wsConnect) {

  window.addEventListener('load', ()=>{
    const s = store.getState();
    const sid = s.sid || localStorage.getItem('sid');
    const nick = s.nick || (function(){ try{ return localStorage.getItem('nick') || ''; }catch{ return ''; } })();
    const isActiveRoute = (location.hash==="#/lobby" || location.hash==="#/game");
    if (sid && isActiveRoute){ wsConnect(nick, sid); }
  });
}
