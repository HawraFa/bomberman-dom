// WebSocket connection and message handling
import { emptyClientState, interpolatePlayers } from '../gameLogic.js';

export function createWebSocketHandler(store, audio, router, gameOverState, showGameOverOverlayDirect) {
  let reconnectTimer = null;
  let retryDelay = 300;

  function send(ws, payload){
    try{
      ws && ws.readyState===1 && ws.send(JSON.stringify(payload));
    }catch(e){}
  }

  function wsConnect(nick, sid){
    const url = new URL(window.__SERVER_ORIGIN__);
    url.protocol = url.protocol.replace('http','ws');
    url.pathname = '/ws';
    if (nick && String(nick).trim()) url.searchParams.set('nick', nick);
    const existingSid = sid || store.getState().sid || localStorage.getItem('sid');
    if (existingSid) url.searchParams.set('sid', existingSid);
    const ws = new WebSocket(url.toString());

    // Timeout for connection failure (assume server error if not connected quickly)
    const connectTimeout = setTimeout(() => {
      if (ws.readyState === 0) { // CONNECTING
        ws.close();
        router.navigate('/500');
      }
    }, 5000);

    ws.onopen = ()=>{
      clearTimeout(connectTimeout);
      if (reconnectTimer){ clearTimeout(reconnectTimer); reconnectTimer=null; }
      retryDelay = 300;
      store.setState({ connected:true, ws });
    };

    ws.onclose = ()=>{
      store.setState({ connected:false, ws:null });
      const s = store.getState();
      const hasSid = s.sid || localStorage.getItem('sid');
      const isActiveRoute = (location.hash==="#/lobby" || location.hash==="#/game");
      if (hasSid && isActiveRoute){
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(()=>{
          wsConnect(s.nick || 'Player', s.sid || localStorage.getItem('sid'));
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 2000);
      }
    };

    ws.onmessage = createMessageHandler(store, audio, router, gameOverState, showGameOverOverlayDirect);
  }

  return { wsConnect, send };
}

function createMessageHandler(store, audio, router, gameOverState, showGameOverOverlayDirect){
  return (ev)=>{
    const msg = JSON.parse(ev.data);

    if (msg.type==='lobby'){
      handleLobbyMessage(msg, store);
    } else if (msg.type==='chat_init'){
      handleChatInit(msg, store);
    } else if (msg.type==='chat'){
      handleChatMessage(msg, store);
    } else if (msg.type==='start'){
      handleGameStart(store, audio, router, gameOverState);
    } else if (msg.type==='snapshot'){
      handleSnapshot(msg, store, audio);
    } else if (msg.type==='game_over'){
      handleGameOver(msg, store, gameOverState, showGameOverOverlayDirect);
    } else if (msg.type==='player_left'){
      handlePlayerLeft(msg, store, gameOverState, showGameOverOverlayDirect);
    }
  };
}

function handleLobbyMessage(msg, store){
  const { count, max, status, countdown, readyCount, players=[], yourId } = msg;
  const curLobby = store.getState().lobby;
  const derivedMyReady = (yourId != null) ? !!(players.find(p=>p.id===yourId)?.ready) : curLobby.myReady;
  const nextLobby = { ...curLobby, count, max, status, countdown, readyCount, players, myReady: derivedMyReady };
  if (yourId != null) nextLobby.yourId = yourId;
  const updates = { lobby: nextLobby };
  if (msg.sid && msg.sid !== store.getState().sid){
    updates.sid = msg.sid;
    try { localStorage.setItem('sid', msg.sid); } catch {}
  }
  store.setState(updates);
}

function handleChatInit(msg, store){
  const log = Array.isArray(msg.log) ? msg.log.slice(-200) : [];
  store.setState({ chat: log });
  requestAnimationFrame(()=>{
    const el=document.getElementById('chat-log');
    if(el) el.scrollTop=el.scrollHeight;
  });
}

function handleChatMessage(msg, store){
  const entry = { id: msg.id || null, nick: msg.nick, text: msg.text, ts: msg.ts };
  const chat = store.getState().chat.slice(-199).concat(entry);
  store.setState({ chat });
  requestAnimationFrame(()=>{
    const el=document.getElementById('chat-log');
    if(el) el.scrollTop=el.scrollHeight;
  });
}

function handleGameStart(store, audio, router, gameOverState){
  const st = store.getState();
  gameOverState.handled = false;
  gameOverState.state = null;

  if (gameOverState.overlayElement) {
    if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
    gameOverState.overlayElement = null;
  }

  const orphanedOverlay = document.querySelector('.game-over-overlay');
  if (orphanedOverlay) orphanedOverlay.remove();

  store.setState({
    ui: { ...(st.ui||{}), gameOver: null, lifeToast: null, lifeToastGuard: null, powerToast: null, powerToastGuard: null },
    prevSnapshot: null,
    lastSnapshot: null,
    game: emptyClientState(),
    allPlayers: {}
  });

  if (audio.isEnabled()){
    audio.start();
    audio.musicStart();
  }
  router.navigate('/game');
}

function handleSnapshot(msg, store, audio){
  if (location.hash !== '#/game') return;

  const st = store.getState();
  const prev = st.lastSnapshot || msg.state;

  if (audio.isEnabled()){
    handleAudioCues(prev, msg.state, st, audio, store);
  }

  const currentState = store.getState();
  const currentAllPlayers = currentState.allPlayers || {};
  const updatedAllPlayers = { ...currentAllPlayers };

  if (msg.state.players && Array.isArray(msg.state.players)) {
    for (let i = 0; i < msg.state.players.length; i++) {
      const p = msg.state.players[i];
      updatedAllPlayers[p.id] = { id: p.id, nick: p.nick, score: p.score || 0 };
    }
  }

  store.setState({
    prevSnapshot: prev,
    lastSnapshot: msg.state,
    game: msg.state,
    allPlayers: updatedAllPlayers,
    ui: currentState.ui
  });
}

function handleAudioCues(prev, next, st, audio, store){
  const now = performance.now();
  if (!st._lastAudioTime) st._lastAudioTime = {};

  const prevPlayers = prev.players || [];
  const nextPlayers = next.players || [];
  if (nextPlayers.some(p=>p.dir) && (!st._lastAudioTime.step || now - st._lastAudioTime.step > 200)) {
    st._lastAudioTime.step = now;
    requestAnimationFrame(() => audio.step());
  }

  const prevBombs = Array.isArray(prev.bombs)?prev.bombs.length:0;
  const nextBombs = Array.isArray(next.bombs)?next.bombs.length:0;
  if (nextBombs > prevBombs && (!st._lastAudioTime.bomb || now - st._lastAudioTime.bomb > 150)) {
    st._lastAudioTime.bomb = now;
    requestAnimationFrame(() => audio.bombPlace());
  }

  const prevFl = Array.isArray(prev.flames)?prev.flames.length:0;
  const nextFl = Array.isArray(next.flames)?next.flames.length:0;
  if (prevFl===0 && nextFl>0 && (!st._lastAudioTime.explosion || now - st._lastAudioTime.explosion > 100)) {
    st._lastAudioTime.explosion = now;
    requestAnimationFrame(() => audio.explosion());
  }

  const prevLives = prev.you && typeof prev.you.lives==='number' ? prev.you.lives : null;
  const nextLives = next.you && typeof next.you.lives==='number' ? next.you.lives : null;
  if (prevLives!=null && nextLives!=null && nextLives < prevLives){
    const checkState = store.getState();
    if (checkState.ui.lifeToastGuard !== next.time){
      requestAnimationFrame(() => audio.loseLife());
      const toast = { msg: 'you lost 1 life', lives: nextLives, at: Date.now() };
      const toastTime = next.time;
      const freshState = store.getState();
      store.setState({ ui: { ...freshState.ui, lifeToast: toast, lifeToastGuard: toastTime } });
      setTimeout(()=>{
        const s2 = store.getState();
        if (s2.ui && s2.ui.lifeToast === toast){
          store.setState({ ui: { ...s2.ui, lifeToast: null } });
        }
      }, 1400);
    }
  }

  handleGhostStateChanges(prev, next, store);

  handlePowerUpPickups(prev, next, st, audio, store);
}

function handleGhostStateChanges(prev, next, store){
  const prevGhost = prev.you && typeof prev.you.ghost==='boolean' ? prev.you.ghost : false;
  const nextGhost = next.you && typeof next.you.ghost==='boolean' ? next.you.ghost : false;
  const prevDead = prev.you && typeof prev.you.dead==='boolean' ? prev.you.dead : false;
  const nextDead = next.you && typeof next.you.dead==='boolean' ? next.you.dead : false;

  const checkState2 = store.getState();
  if (!prevGhost && nextGhost && checkState2.ui.ghostToastGuard !== next.time){
    const toast = { msg: 'You became a ghost! Touch another player to revive!', type: 'ghost', at: Date.now() };
    const toastTime = next.time;
    const freshState = store.getState();
    store.setState({ ui: { ...freshState.ui, ghostToast: toast, ghostToastGuard: toastTime } });
    setTimeout(()=>{
      const s2 = store.getState();
      if (s2.ui && s2.ui.ghostToast === toast){
        store.setState({ ui: { ...s2.ui, ghostToast: null } });
      }
    }, 3000);
  } else if (prevGhost && !nextGhost && checkState2.ui.ghostToastGuard !== next.time){
    const toast = { msg: 'You were revived! You have 1 life!', type: 'revive', at: Date.now() };
    const toastTime = next.time;
    const freshState = store.getState();
    store.setState({ ui: { ...freshState.ui, ghostToast: toast, ghostToastGuard: toastTime } });
    setTimeout(()=>{
      const s2 = store.getState();
      if (s2.ui && s2.ui.ghostToast === toast){
        store.setState({ ui: { ...s2.ui, ghostToast: null } });
      }
    }, 3000);
  }
}

function handlePowerUpPickups(prev, next, st, audio, store){
  try {
    const prevYouActive = prev.you && prev.you.powerActive ? prev.you.powerActive : null;
    const nextYouActive = next.you && next.you.powerActive ? next.you.powerActive : null;
    const checkState3 = store.getState();
    if (prevYouActive && nextYouActive && checkState3.ui.powerToastGuard !== next.time){
      const msgs = [];
      const types = [];
      if ((nextYouActive.bombs||0) > (prevYouActive.bombs||0)) { msgs.push('More Bombs!!'); types.push('bombs'); }
      if ((nextYouActive.range||0) > (prevYouActive.range||0)) { msgs.push('More Flame!!'); types.push('range'); }
      if ((nextYouActive.speed||0) > (prevYouActive.speed||0)) { msgs.push('More Speed!!'); types.push('speed'); }
      if (msgs.length){
        const now = performance.now();
        if (!st._lastAudioTime) st._lastAudioTime = {};
        if (!st._lastAudioTime.pickup || now - st._lastAudioTime.pickup > 150) {
          st._lastAudioTime.pickup = now;
          requestAnimationFrame(() => audio.step());
        }
        const toast = { msgs, msg: msgs.join(' '), at: Date.now(), type: (types.length===1?types[0]:'multi') };
        const toastTime = next.time;
        const freshState = store.getState();
        store.setState({ ui: { ...freshState.ui, powerToast: toast, powerToastGuard: toastTime } });
        setTimeout(()=>{
          const s2 = store.getState();
          if (s2.ui && s2.ui.powerToast === toast){
            store.setState({ ui: { ...s2.ui, powerToast: null } });
          }
        }, 1400);
      }
    }
  } catch(e){}
}

function handleGameOver(msg, store, gameOverState, showGameOverOverlayDirect){
  if (gameOverState.handled || gameOverState.state !== null || gameOverState.overlayElement) {
    return;
  }

  gameOverState.handled = true;
  gameOverState.state = { pending: true };

  const stNow = store.getState();
  const you = (stNow.lastSnapshot && stNow.lastSnapshot.you) || (stNow.game && stNow.game.you) || null;

  let lost = true;
  if (msg.youLost === true) {
    lost = true;
  } else if (you && msg.winner && msg.winner.id === you.id) {
    lost = false;
  } else if (you && msg.winner) {
    lost = true;
  } else if (!msg.winner && you && (you.dead || you.ghost)) {
    lost = true;
  }

  gameOverState.state = { at: Date.now(), lost, winner: msg.winner || null, reason: null };

  const title = lost ? 'YOU LOST!' : 'YOU WON!';
  const message = lost
    ? (msg.winner ? ('Winner: ' + msg.winner.nick) : 'You have no lives left!')
    : 'You are the winner!';

  showGameOverOverlayDirect(title, message);
}

function handlePlayerLeft(msg, store, gameOverState, showGameOverOverlayDirect){
  const stNow = store.getState();
  const ui = stNow.ui || {};
  const playerName = msg.player && msg.player.nick ? msg.player.nick : ('Player ' + (msg.player?.id || ''));
  const playerId = msg.player && msg.player.id;

  const lastSnap = stNow.lastSnapshot || null;
  const prevSnap = stNow.prevSnapshot || null;
  const gameState = stNow.game || emptyClientState();

  if (playerId && lastSnap && lastSnap.players) {
    lastSnap.players = lastSnap.players.filter(p => p.id !== playerId);
  }
  if (playerId && prevSnap && prevSnap.players) {
    prevSnap.players = prevSnap.players.filter(p => p.id !== playerId);
  }
  if (playerId && gameState.players) {
    gameState.players = gameState.players.filter(p => p.id !== playerId);
  }

  const leftToast = { playerName, at: Date.now() };
  store.setState({
    ui: { ...ui, playerLeftToast: leftToast },
    lastSnapshot: lastSnap,
    prevSnapshot: prevSnap,
    game: gameState
  });
  setTimeout(() => {
    const s = store.getState();
    if (s.ui && s.ui.playerLeftToast === leftToast) {
      store.setState({ ui: { ...s.ui, playerLeftToast: null } });
    }
  }, 3000);

  if (msg.remainingPlayers === 1) {
    setTimeout(() => {
      if (gameOverState.handled || gameOverState.state !== null || gameOverState.overlayElement) {
        return;
      }

      gameOverState.handled = true;
      gameOverState.state = { at: Date.now(), lost: false, winner: null, reason: 'last_standing' };

      showGameOverOverlayDirect('YOU WON!', 'Last player standing! Congratulations!');

      const s = store.getState();
      store.setState({
        ui: {
          ...(s.ui||{}),
          playerLeftToast: null
        }
      });
    }, 1500);
  }
}
