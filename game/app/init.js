// App initialization
import { createRenderer, createState as createStore } from '../mf.js';
import { emptyClientState } from '../gameLogic.js';
import { createAudio, createKeyboard, createFPSMeter } from '../utils.js';

export function initApp() {
  const root = document.getElementById('app');
  const render = createRenderer(root);

  const gameOverState = {
    state: null,
    overlayElement: null,
    handled: false
  };

  const audio = createAudio();

  (function initAudioOnGesture(){
    let armed = true;
    function arm(){ if(!armed) return; armed=false; audio.init(); }
    window.addEventListener('pointerdown', arm, { once:true });
    window.addEventListener('keydown', arm, { once:true });
  })();

  const store = createStore({
    nick: (function(){ try{ return localStorage.getItem('nick') || ''; }catch{ return ''; } })(),
    sid: localStorage.getItem('sid') || null,
    connected: false,
    ws: null,
    chat: [],
    lobby: { count: 0, max: 4, status: 'waiting', countdown: 0, readyCount: 0, myReady: false, players: [], yourId: null },
    game: emptyClientState(),
    lastSnapshot: null,
    prevSnapshot: null,
    ui: { lifeToast: null, lifeToastGuard: null },
    allPlayers: {},
  });

  const keyboard = createKeyboard(window);
  const fpsm = createFPSMeter();

  return {
    root,
    render,
    store,
    audio,
    keyboard,
    fpsm,
    gameOverState
  };
}
