// App bootstrap: routing, state, WebSocket client, rendering (ES module)
import { h, createRenderer, createState as createStore, createRouter } from './mf.js';
import { TextInput, Button, Chat, HUD, Grid, GameOverOverlay, LeaveConfirmOverlay } from './components.js';
import { INPUT, DEFAULT_CONFIG, emptyClientState, interpolatePlayers } from './gameLogic.js';
import { createFPSMeter, createAudio, createKeyboard } from './utils.js';

  const root = document.getElementById('app');
  const render = createRenderer(root);

  // Audio: lightweight WebAudio SFX
  const audio = createAudio();
  // Initialize on first user gesture to satisfy autoplay policies
  (function initAudioOnGesture(){
    let armed = true;
    function arm(){ if(!armed) return; armed=false; audio.init(); }
    window.addEventListener('pointerdown', arm, { once:true });
    window.addEventListener('keydown', arm, { once:true });
  })();

  // Store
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
    allPlayers: {}, // Track all players ever seen (by id) with their latest scores
  });

  let reconnectTimer = null;
  let retryDelay = 300; // ms, capped
  let gameOverHandled = false; // Guard to prevent duplicate game_over handling

  function wsConnect(nick, sid){
    const url = new URL(window.__SERVER_ORIGIN__);
    url.protocol = url.protocol.replace('http','ws');
    url.pathname = '/ws';
    // Only send nick if explicitly provided (non-empty). When reconnecting with a sid,
    // omitting nick preserves the existing nickname on the server.
    if (nick && String(nick).trim()) url.searchParams.set('nick', nick);
    const existingSid = sid || store.getState().sid || localStorage.getItem('sid');
    if (existingSid) url.searchParams.set('sid', existingSid);
    const ws = new WebSocket(url.toString());
    ws.onopen = ()=>{
      if (reconnectTimer){ clearTimeout(reconnectTimer); reconnectTimer=null; }
      retryDelay = 300;
      store.setState({ connected:true, ws });
    };
    ws.onclose = ()=>{
      store.setState({ connected:false, ws:null });
      // Auto-reconnect while we have a session id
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
    ws.onmessage = (ev)=>{
      const msg = JSON.parse(ev.data);
      if (msg.type==='lobby'){
        const { count, max, status, countdown, readyCount, players=[], yourId } = msg;
        const curLobby = store.getState().lobby;
        // derive myReady from server players list for this client
        const derivedMyReady = (yourId != null) ? !!(players.find(p=>p.id===yourId)?.ready) : curLobby.myReady;
        const nextLobby = { ...curLobby, count, max, status, countdown, readyCount, players, myReady: derivedMyReady };
        if (yourId != null) nextLobby.yourId = yourId;
        const updates = { lobby: nextLobby };
        if (msg.sid && msg.sid !== store.getState().sid){
          updates.sid = msg.sid;
          try { localStorage.setItem('sid', msg.sid); } catch {}
        }
        store.setState(updates);
      } else if (msg.type==='chat_init'){
        const log = Array.isArray(msg.log) ? msg.log.slice(-200) : [];
        store.setState({ chat: log });
        requestAnimationFrame(()=>{ const el=document.getElementById('chat-log'); if(el) el.scrollTop=el.scrollHeight; });
      } else if (msg.type==='chat'){
        const entry = { id: msg.id || null, nick: msg.nick, text: msg.text, ts: msg.ts };
        const chat = store.getState().chat.slice(-199).concat(entry);
        store.setState({ chat });
        // auto-scroll
        requestAnimationFrame(()=>{ const el=document.getElementById('chat-log'); if(el) el.scrollTop=el.scrollHeight; });
      } else if (msg.type==='start'){
        // Clear any lingering game-over UI from previous game
        const st = store.getState();
        gameOverHandled = false; // Reset guard for new game
        store.setState({
          ui: { ...(st.ui||{}), gameOver: null, lifeToast: null, lifeToastGuard: null, powerToast: null, powerToastGuard: null },
          prevSnapshot: null,
          lastSnapshot: null,
          game: emptyClientState(),
          allPlayers: {} // Reset all players list for new game
        });
        if (audio.isEnabled()){
          audio.start();
          audio.musicStart();
        }
        router.navigate('/game');
      } else if (msg.type==='snapshot'){
        // PERFORMANCE: Only process snapshots when actually in game route
        if (location.hash !== '#/game') return;
        const st = store.getState();
        const prev = st.lastSnapshot || msg.state;
        // Audio cues derived from snapshot diffs - PERFORMANCE: Throttled audio to maintain 60 FPS
        if (audio.isEnabled()){
          const now = performance.now();
          // Throttle audio to max once per 100ms
          if (!st._lastAudioTime) st._lastAudioTime = {};

          const prevPlayers = prev.players || [];
          const nextPlayers = msg.state.players || [];
          if (nextPlayers.some(p=>p.dir) && (!st._lastAudioTime.step || now - st._lastAudioTime.step > 200)) {
            st._lastAudioTime.step = now;
            requestAnimationFrame(() => audio.step());
          }

          const prevBombs = Array.isArray(prev.bombs)?prev.bombs.length:0;
          const nextBombs = Array.isArray(msg.state.bombs)?msg.state.bombs.length:0;
          if (nextBombs > prevBombs && (!st._lastAudioTime.bomb || now - st._lastAudioTime.bomb > 150)) {
            st._lastAudioTime.bomb = now;
            requestAnimationFrame(() => audio.bombPlace());
          }

          const prevFl = Array.isArray(prev.flames)?prev.flames.length:0;
          const nextFl = Array.isArray(msg.state.flames)?msg.state.flames.length:0;
          if (prevFl===0 && nextFl>0 && (!st._lastAudioTime.explosion || now - st._lastAudioTime.explosion > 100)) {
            st._lastAudioTime.explosion = now;
            requestAnimationFrame(() => audio.explosion());
          }

          const prevLives = prev.you && typeof prev.you.lives==='number' ? prev.you.lives : null;
          const nextLives = msg.state.you && typeof msg.state.you.lives==='number' ? msg.state.you.lives : null;
          if (prevLives!=null && nextLives!=null && nextLives < prevLives){
            // CRITICAL: Fetch fresh state to check guard (st is stale, captured at beginning)
            const checkState = store.getState();
            if (checkState.ui.lifeToastGuard !== msg.state.time){
              requestAnimationFrame(() => audio.loseLife());
              const toast = { msg: 'you lost 1 life', lives: nextLives, at: Date.now() };
              const toastTime = msg.state.time;
              // Set toast synchronously to avoid async race conditions with gameOver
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

          // Ghost state changes
          const prevGhost = prev.you && typeof prev.you.ghost==='boolean' ? prev.you.ghost : false;
          const nextGhost = msg.state.you && typeof msg.state.you.ghost==='boolean' ? msg.state.you.ghost : false;
          const prevDead = prev.you && typeof prev.you.dead==='boolean' ? prev.you.dead : false;
          const nextDead = msg.state.you && typeof msg.state.you.dead==='boolean' ? msg.state.you.dead : false;

          // CRITICAL: Fetch fresh state for guard checks
          const checkState2 = store.getState();
          if (!prevGhost && nextGhost && checkState2.ui.ghostToastGuard !== msg.state.time){
            // Became a ghost
            const toast = { msg: 'You became a ghost! Touch another player to revive!', type: 'ghost', at: Date.now() };
            const toastTime = msg.state.time;
            const freshState = store.getState();
            store.setState({ ui: { ...freshState.ui, ghostToast: toast, ghostToastGuard: toastTime } });
            setTimeout(()=>{
              const s2 = store.getState();
              if (s2.ui && s2.ui.ghostToast === toast){
                store.setState({ ui: { ...s2.ui, ghostToast: null } });
              }
            }, 3000);
          } else if (prevGhost && !nextGhost && checkState2.ui.ghostToastGuard !== msg.state.time){
            // Revived from ghost - reset gameOverHandled so they can see game over if they die again
            gameOverHandled = false;
            const toast = { msg: 'You were revived! You have 1 life!', type: 'revive', at: Date.now() };
            const toastTime = msg.state.time;
            const freshState = store.getState();
            store.setState({ ui: { ...freshState.ui, ghostToast: toast, ghostToastGuard: toastTime } });
            setTimeout(()=>{
              const s2 = store.getState();
              if (s2.ui && s2.ui.ghostToast === toast){
                store.setState({ ui: { ...s2.ui, ghostToast: null } });
              }
            }, 3000);
          } else if (prevGhost && nextDead && !prevDead){
            // Ghost died permanently - check if game should end
            // Don't set gameOver here - let the server's game_over message handle it
            // This ensures all players see the correct game over state
          }

          // Power-up pickup toasts (bombs, range, speed)
          try {
            // Compare active temporary counts (powerActive) so pickup toasts trigger for temporary stacks
            const prevYouActive = prev.you && prev.you.powerActive ? prev.you.powerActive : null;
            const nextYouActive = msg.state.you && msg.state.you.powerActive ? msg.state.you.powerActive : null;
            // CRITICAL: Fetch fresh state for guard check
            const checkState3 = store.getState();
            if (prevYouActive && nextYouActive && checkState3.ui.powerToastGuard !== msg.state.time){
              const msgs = [];
              const types = [];
              if ((nextYouActive.bombs||0) > (prevYouActive.bombs||0)) { msgs.push('More Bombs!!'); types.push('bombs'); }
              if ((nextYouActive.range||0) > (prevYouActive.range||0)) { msgs.push('More Flame!!'); types.push('range'); }
              if ((nextYouActive.speed||0) > (prevYouActive.speed||0)) { msgs.push('More Speed!!'); types.push('speed'); }
              if (msgs.length){
                // Play pickup sound (throttled)
                const now = performance.now();
                if (!st._lastAudioTime) st._lastAudioTime = {};
                if (!st._lastAudioTime.pickup || now - st._lastAudioTime.pickup > 150) {
                  st._lastAudioTime.pickup = now;
                  requestAnimationFrame(() => audio.step());
                }
                const toast = { msgs, msg: msgs.join(' '), at: Date.now(), type: (types.length===1?types[0]:'multi') };
                const toastTime = msg.state.time;
                // Set toast synchronously to avoid async race conditions with gameOver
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
        // Update game state
        // Track all players ever seen for score ranking (persist even after they leave)
        const currentState = store.getState();
        const currentAllPlayers = currentState.allPlayers || {};
        const updatedAllPlayers = { ...currentAllPlayers };
        if (msg.state.players && Array.isArray(msg.state.players)) {
          for (let i = 0; i < msg.state.players.length; i++) {
            const p = msg.state.players[i];
            updatedAllPlayers[p.id] = { id: p.id, nick: p.nick, score: p.score || 0 };
          }
        }
        // IMPORTANT: Preserve ui state to keep toasts (life/power/ghost) that were set earlier in this handler
        store.setState({
          prevSnapshot: prev,
          lastSnapshot: msg.state,
          game: msg.state,
          allPlayers: updatedAllPlayers,
          ui: currentState.ui // Preserve UI state including any guards and toasts set earlier
        });
      } else if (msg.type==='game_over'){
        // Guard: prevent duplicate handling if server sends the same game_over repeatedly
        // Still allow updates if the outcome changes (e.g., winner resolved later)
        const stNow = store.getState();
        const existingGameOver = stNow.ui && stNow.ui.gameOver;

        const you = (stNow.lastSnapshot && stNow.lastSnapshot.you) || (stNow.game && stNow.game.you) || null;

        let lost = true;
        // Check explicit youLost flag first (sent when ghost dies permanently)
        if (msg.youLost === true) {
          lost = true;
        } else if (you && msg.winner && msg.winner.id === you.id) {
          lost = false;
        } else if (you && msg.winner) {
          // If there's a winner and it's not you, you lost (whether you're alive, ghost, or dead)
          lost = true;
        } else if (!msg.winner && you && (you.dead || you.ghost)) {
          // If no winner but you're dead or a ghost, you lost
          lost = true;
        }

        // If we have an existing identical outcome, skip updating state to avoid duplicate re-renders
        if (existingGameOver) {
          const prevWinnerId = existingGameOver.winner && existingGameOver.winner.id;
          const nextWinnerId = msg.winner && msg.winner.id;
          const same = existingGameOver.lost === lost && prevWinnerId === nextWinnerId;
          if (same) {
            gameOverHandled = true;
            return;
          }
        }

        // Update game over state (single source of truth for overlay)
        gameOverHandled = true;
        const ui = stNow.ui || {};
        store.setState({ ui: { ...ui, gameOver: { at: Date.now(), lost, winner: msg.winner || null, server: true } } });
      } else if (msg.type==='player_left'){
        const stNow = store.getState();
        const ui = stNow.ui || {};
        const playerName = msg.player && msg.player.nick ? msg.player.nick : ('Player ' + (msg.player?.id || ''));
        const playerId = msg.player && msg.player.id;

        // Remove the player from the game state immediately so they disappear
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

        // Show player left toast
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

        // If only one player remaining, declare victory
        if (msg.remainingPlayers === 1) {
          setTimeout(() => {
            // Only show victory if gameOver hasn't been handled yet (in case game_over message also arrives)
            if (gameOverHandled) return;
            gameOverHandled = true;

            const s = store.getState();
            store.setState({
              ui: {
                ...(s.ui||{}),
                playerLeftToast: null, // Clear the toast when showing victory
                gameOver: { at: Date.now(), lost: false, winner: null, server: true, reason: 'last_standing' }
              }
            });
          }, 1500);
        }
      }
    };
  }

  function send(ws, payload){ try{ ws && ws.readyState===1 && ws.send(JSON.stringify(payload)); }catch(e){} }

  // Input handling and RAF loop
  const keyboard = createKeyboard(window);
  const fpsm = createFPSMeter();
  let lastFrameTime = 0;
  let lastSentInput = { up:false, down:false, left:false, right:false, bomb:false };

  function inputsEqual(a, b){
    return a.up===b.up && a.down===b.down && a.left===b.left && a.right===b.right && a.bomb===b.bomb;
  }

  function frame(ts){
    if (!lastFrameTime) lastFrameTime = ts;
    const deltaTime = ts - lastFrameTime; // ms since last frame
    lastFrameTime = ts;
    const st = store.getState();

    // send input
    if (st.ws && location.hash==="#/game"){
      const input = {
        up: keyboard.isDown(INPUT.up) || keyboard.isDown('w'),
        down: keyboard.isDown(INPUT.down) || keyboard.isDown('s'),
        left: keyboard.isDown(INPUT.left) || keyboard.isDown('a'),
        right: keyboard.isDown(INPUT.right) || keyboard.isDown('d'),
        bomb: keyboard.isDown(INPUT.bomb)
      };
      if (!inputsEqual(input, lastSentInput)){
        send(st.ws, { type:'input', input });
        lastSentInput = input;
      }
    }

    fpsm.tick();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // PERFORMANCE: Define handlers outside components to avoid recreation on every render
  const gameHandlers = {
    onLeave() {
      const s = store.getState();
      store.setState({
        ui: { ...(s.ui||{}), showLeaveConfirm: true }
      });
    },

    confirmLeave() {
      const s = store.getState();
      send(s.ws, { type: 'leave' });
      if (audio.isEnabled()) audio.musicStop();
      store.setState({
        ui: { ...(s.ui||{}), gameOver: null, showLeaveConfirm: false },
        prevSnapshot: null,
        lastSnapshot: null,
        game: emptyClientState(),
        allPlayers: {}
      });
      router.navigate('/lobby');
    },

    cancelLeave() {
      const s = store.getState();
      store.setState({
        ui: { ...(s.ui||{}), showLeaveConfirm: false }
      });
    },

    onRestart() {
      const s = store.getState();
      send(s.ws, { type: 'leave' });
      if (audio.isEnabled()) audio.musicStop();
      store.setState({
        ui: { ...(s.ui||{}), gameOver: null },
        prevSnapshot: null,
        lastSnapshot: null,
        game: emptyClientState(),
        allPlayers: {}
      });
      router.navigate('/lobby');
    }
  };

  const lobbyHandlers = {
    onLeave() {
      try{ localStorage.removeItem('sid'); }catch{}
      try{ localStorage.removeItem('nick'); }catch{}
      const st = store.getState();
      const ws = st.ws;
      const freshLobby = { count: 0, max: 4, status: 'waiting', countdown: 0, readyCount: 0, myReady: false, players: [], yourId: null };
      store.setState({ sid:null, nick:'', connected:false, ws:null, lobby: freshLobby, chat: [], lastSnapshot: null, prevSnapshot: null, game: emptyClientState(), allPlayers: {} });
      if(ws) try{ ws.close(); }catch{}
      router.navigate('/');
    },

    onSend(text) {
      const st = store.getState();
      send(st.ws, { type:'chat', text });
    }
  };

  // Views
  function Home(){
    let nick = store.getState().nick || '';
    function join(){
      if(!nick || !nick.trim()) return;
      const clean = nick.trim();
      store.setState({ nick: clean, lobby: { ...store.getState().lobby, myReady:false } });
      try{ localStorage.setItem('nick', clean); }catch{}
      wsConnect(clean);
      router.navigate('/lobby');
    }
    // Use a different root tag to force a full DOM replace when navigating from lobby -> home
    return h('section', { class:'card col' },
      h('h2', {}, 'Bomberman DOM'),
      h('p', { class:'small' }, 'Enter a nickname to join the lobby.'),
      TextInput({label:'Nickname', value:nick, onInput:(v)=>nick=v, onKeyDown:(e)=>{ if(e.key==='Enter'){ e.preventDefault(); join(); } }, placeholder:'Your nickname', maxlength:20}),
      Button({label:'Join Lobby', onclick:join})
    );
  }

  function Lobby(){
    const st = store.getState();
    const { count, max, status, countdown, players=[], yourId } = st.lobby;

    // FIX: Use players.length as fallback if count is 0
    const actualCount = count > 0 ? count : players.length;
    const statusLabel = (status === 'gating') ? 'waiting' : status;
    let lobbyTimerLine = null;
    if (actualCount < 2){
      lobbyTimerLine = h('div', { class:'small' }, 'Waiting room: need at least 2 players to start.');
    } else if (status === 'gating'){
      lobbyTimerLine = h('div', { class:'timer' }, `Waiting: ${Math.max(0, countdown||0)}s`);
    } else if (status === 'countdown'){
      lobbyTimerLine = h('div', { class:'timer' }, `Starting in ${Math.max(0, countdown||0)}s`);
    }

    return h('div', { class:'card col' },
      h('h3', {}, 'Lobby'),
      h('div', { class:'counter' }, `Players: ${actualCount}/${max}`),
      h('div', {}, `Status: ${statusLabel}`),
      lobbyTimerLine,
      h('div', { class:'col' },
        h('div', { class:'small' }, 'Players in lobby:'),
        ...(function(){
          // PERFORMANCE: Use for loop instead of map
          const playerNodes = [];
          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            const isMe = yourId && p.id === yourId;
            const label = `${p.nick}${isMe ? ' (me)' : ''}`;
            playerNodes.push(h('div', {}, label));
          }
          return playerNodes;
        })()
      ),
      Chat({ log: st.chat, onSend: lobbyHandlers.onSend, yourId }),
      Button({label:'Leave', onclick: lobbyHandlers.onLeave, kind:'danger'})
    );
  }

  function Game(){
    const st = store.getState();
    const g = st.game;
    const lobby = st.lobby;
    if (!g || !g.cells || !g.cells.length){
      return h('div', { class:'card' }, 'Waiting for game state...');
    }

    // CRITICAL: Use ui from the same state snapshot to avoid race conditions
    const ui = st.ui || {};
    const go = ui.gameOver || null;
    const showGameOver = !!go;

    // Convert allPlayers object to array for HUD
    const allPlayersArray = st.allPlayers ? Object.values(st.allPlayers) : [];

    return h('div', { class:'card game-wrap' },
      Grid({ rows:g.rows, cols:g.cols, cells:g.cells, players:g.players, bombs:g.bombs, flames:g.flames, powerups:g.powerups||[] }),
      HUD({ lives: g.you?g.you.lives:3, score: g.you?g.you.score:0, time: g.time, fps: g.hud.fps, powers: g.you?g.you.powers:{bombs:1,range:1,speed:0}, powerTimers: g.you?g.you.powerTimers:{bombs:0,range:0,speed:0}, powerActive: g.you?g.you.powerActive:{bombs:0,range:0,speed:0}, onLeave: gameHandlers.onLeave, isGhost: g.you?g.you.ghost:false, players: allPlayersArray, yourId: g.you?g.you.id:null }),
      (lobby && Array.isArray(lobby.players) && lobby.players.length ? null : null),
      // Life loss toast overlay
      (ui.lifeToast ? h('div', { class:'player-left-toast' },
        h('div', { class:'life-toast-inner' },
          h('div', { class:'life-text' }, (ui.lifeToast && ui.lifeToast.msg) ? ui.lifeToast.msg : 'you lost 1 life')
        )
      ) : null),
      (ui.powerToast ? h('div', { class:'player-left-toast' },
        h('div', { class:'life-toast-inner' },
          h('div', { class:'life-text' }, (ui.powerToast && ui.powerToast.msg) ? ui.powerToast.msg : ((ui.powerToast.msgs||[]).join(' ') || 'more power'))
        )
      ) : null),
      (ui.ghostToast ? h('div', { class:'ghost-toast toast-' + (ui.ghostToast.type||'ghost') },
        h('div', { class:'life-toast-inner' },
          h('div', { class:'life-text' }, ui.ghostToast.msg)
        )
      ) : null),
      (ui.playerLeftToast ? h('div', { class:'player-left-toast' },
        h('div', { class:'life-toast-inner' },
          h('div', { class:'life-text' }, ui.playerLeftToast.playerName + ' left the game')
        )
      ) : null),
      // Single overlay host to avoid duplicate overlays; mutually exclusive content inside
      h('div', { id:'overlay-root' },
        showGameOver && go ? (function(){
          const isLastStanding = go.reason === 'last_standing';
          const title = go.lost===false ? 'YOU WON!' : 'YOU LOST!';
          const message = go.lost===false ?
            (isLastStanding ? 'Last player standing! Congratulations!' : 'You are the winner!') :
            (go.winner ? ('Winner: '+go.winner.nick) : 'You have no lives left!');
          return GameOverOverlay({ title, message, onRestart: gameHandlers.onRestart });
        })() : (ui.showLeaveConfirm ? LeaveConfirmOverlay({ onConfirm: gameHandlers.confirmLeave, onCancel: gameHandlers.cancelLeave }) : null)
      )
    );
  }

  // Router - created AFTER component definitions so it can reference them
  const router = createRouter({
    '/': Home,
    '/lobby': Lobby,
    '/game': Game,
    '*': Home
  });

  function App(){
    const route = router.current();
    const Component = router.match(route);
    return Component();
  }

  // Batch renders to once per animation frame
  let renderQueued = false;
  function scheduleRender(){
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(()=>{
      renderQueued = false;
      render(App());
    });
  }
  // Store unsubscribe functions for cleanup
  const unsubStore = store.subscribe(scheduleRender);
  const unsubRouter = router.onChange(scheduleRender);
  const loadHandler = () => scheduleRender();
  window.addEventListener('load', loadHandler);
  // Render immediately so first meaningful content appears without waiting for window load
  scheduleRender();

  // When navigating to Home, ensure we disconnect so user isn't counted
  router.onChange(()=>{
    const route = router.current();
    if (route==='home' || location.hash==="#/"){
      const st = store.getState();
      if (st.ws){ try{ st.ws.close(); }catch{} }
      // Always clear nickname when at Home so input is empty
      if (st.nick !== ''){ store.setState({ nick: '' }); }
      // Stop music when leaving game
      if (audio.isEnabled()) audio.musicStop();
    } else if (route==='/lobby'){
      // Also stop music in lobby
      if (audio.isEnabled()) audio.musicStop();
    }
  });

  // Auto-connect on load only if we have a stored session id
  window.addEventListener('load', ()=>{
    const s = store.getState();
    const sid = s.sid || localStorage.getItem('sid');
    const nick = s.nick || (function(){ try{ return localStorage.getItem('nick') || ''; }catch{ return ''; } })();
    const isActiveRoute = (location.hash==="#/lobby" || location.hash==="#/game");
    if (sid && isActiveRoute){ wsConnect(nick, sid); }
  });