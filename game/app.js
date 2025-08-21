// App bootstrap: routing, state, WebSocket client, rendering
(function(){
  const { h, createRenderer, createStore, createRouter } = MF;
  const { TextInput, Button, Chat, HUD, Grid, PausedOverlay } = Components;
  const { INPUT, DEFAULT_CONFIG, emptyClientState, interpolatePlayers } = GameLogic;
  const { createFPSMeter } = Utils;

  const root = document.getElementById('app');
  const render = createRenderer(root);

  // Audio: lightweight WebAudio SFX
  const audio = Utils.createAudio();
  // Initialize on first user gesture to satisfy autoplay policies
  (function initAudioOnGesture(){
    let armed = true;
    function arm(){ if(!armed) return; armed=false; audio.init(); window.removeEventListener('pointerdown', arm); window.removeEventListener('keydown', arm); }
    window.addEventListener('pointerdown', arm, { once:false });
    window.addEventListener('keydown', arm, { once:false });
  })();

  // Router
  const router = createRouter({
    '/': 'home',
    '/lobby': 'lobby',
    '/game': 'game',
    '*': 'home'
  });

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
  });

  let reconnectTimer = null;
  let retryDelay = 300; // ms, capped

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
        setTimeout(()=>{ const el=document.getElementById('chat-log'); if(el) el.scrollTop=el.scrollHeight; },0);
      } else if (msg.type==='chat'){
        const entry = { id: msg.id || null, nick: msg.nick, text: msg.text, ts: msg.ts };
        const chat = store.getState().chat.slice(-199).concat(entry);
        store.setState({ chat });
        // auto-scroll
        setTimeout(()=>{ const el=document.getElementById('chat-log'); if(el) el.scrollTop=el.scrollHeight; },0);
      } else if (msg.type==='start'){
        if (audio.isEnabled()){
          audio.start();
          audio.musicStart();
        }
        router.navigate('/game');
      } else if (msg.type==='snapshot'){
        const st = store.getState();
        store.setState({ prevSnapshot: st.lastSnapshot, lastSnapshot: msg.state });
      }
    };
  }

  function send(ws, payload){ try{ ws && ws.readyState===1 && ws.send(JSON.stringify(payload)); }catch(e){} }

  // Input handling and RAF loop
  const keyboard = Utils.createKeyboard(window);
  const fpsm = createFPSMeter();
  const TARGET_FPS = 60;
  const MS_PER_UPDATE = 1000 / TARGET_FPS; // ~16.67ms
  let lastFrameTime = 0;

  function frame(ts){
    if (!lastFrameTime) lastFrameTime = ts;
    const deltaTime = ts - lastFrameTime; // ms since last frame
    lastFrameTime = ts;
    const st = store.getState();
    // Interpolate game state
    if (st.lastSnapshot){
      const prev = st.prevSnapshot || st.lastSnapshot;
      const next = st.lastSnapshot;
      const dt = Math.min(200, deltaTime);
      const alpha = Math.max(0, Math.min(1, dt / (1000/DEFAULT_CONFIG.snapshotRate)));
      const players = interpolatePlayers(prev, next, alpha);
      store.setState({ game: { ...next, players, hud: { ...next.hud, fps: fpsm.get() } } });

      // --- Audio hooks based on snapshot transitions ---
      if (audio.isEnabled()){
        // Step sounds when any player is moving
        if (players.some(p=>p.dir)) audio.step();
        // Bomb placement: bombs array length increased
        const prevBombs = Array.isArray(prev.bombs)?prev.bombs.length:0;
        const nextBombs = Array.isArray(next.bombs)?next.bombs.length:0;
        if (nextBombs > prevBombs) audio.bombPlace();
        // Explosion start: flames appeared from none -> some
        const prevFl = Array.isArray(prev.flames)?prev.flames.length:0;
        const nextFl = Array.isArray(next.flames)?next.flames.length:0;
        if (prevFl===0 && nextFl>0) audio.explosion();
        // Lose life: your lives decreased
        const prevLives = prev.you && typeof prev.you.lives==='number' ? prev.you.lives : null;
        const nextLives = next.you && typeof next.you.lives==='number' ? next.you.lives : null;
        if (prevLives!=null && nextLives!=null && nextLives < prevLives){
          audio.loseLife();
          const stNow = store.getState();
          // Guard so we only show once per snapshot tick
          if (stNow.ui.lifeToastGuard !== next.time){
            const toast = { msg: 'Life Lost!', lives: nextLives, at: Date.now() };
            store.setState({ ui: { ...stNow.ui, lifeToast: toast, lifeToastGuard: next.time } });
            // Auto-clear toast
            setTimeout(()=>{
              const s2 = store.getState();
              if (s2.ui && s2.ui.lifeToast === toast){
                store.setState({ ui: { ...s2.ui, lifeToast: null } });
              }
            }, 1400);
          }
        }
      }
    }

    // send input
    if (st.ws && location.hash==="#/game"){
      const input = {
        up: keyboard.isDown(INPUT.up) || keyboard.isDown('w'),
        down: keyboard.isDown(INPUT.down) || keyboard.isDown('s'),
        left: keyboard.isDown(INPUT.left) || keyboard.isDown('a'),
        right: keyboard.isDown(INPUT.right) || keyboard.isDown('d'),
        bomb: keyboard.isDown(INPUT.bomb)
      };
      send(st.ws, { type:'input', input });
    }

    fpsm.tick();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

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
      TextInput({label:'Nickname', value:nick, onInput:(v)=>nick=v, onKeyDown:(e)=>{ if(e.key==='Enter'){ e.preventDefault(); join(); } }, placeholder:'Your nickname'}),
      Button({label:'Join Lobby', onclick:join})
    );
  }

  function Lobby(){
    const st = store.getState();
    const { count, max, status, countdown, readyCount, myReady, players=[], yourId } = st.lobby;
    function onSend(text){ send(st.ws, { type:'chat', text }); }
    function onReady(){ if (myReady || count < 2) return; send(st.ws, { type:'ready' }); store.setState({ lobby: { ...st.lobby, myReady: true } }); }
    const canStart = count >= 2 && !myReady;
    const startLabel = myReady ? 'Waiting for others...' : (count >= 2 ? 'Start' : 'Waiting for players...');
    return h('div', { class:'card col' },
      h('h3', {}, 'Lobby'),
      h('div', { class:'counter' }, `Players: ${count}/${max}`),
      h('div', {}, `Ready: ${readyCount}/${count}`),
      h('div', {}, `Status: ${status}`),
      h('div', { class:'col' },
        h('div', { class:'small' }, 'Players in lobby:'),
        ...players.map(p=> {
          const isMe = yourId && p.id === yourId;
          const label = `${p.ready ? '✓ ' : ''}${p.nick}${isMe ? ' (me)' : ''}`;
          return h('div', {}, label);
        })
      ),
      h('div', {}, Button({ label: startLabel, onclick: onReady, disabled: !canStart })),
      Chat({ log: st.chat, onSend, yourId }),
      Button({label:'Leave', onclick:()=>{ 
        try{ localStorage.removeItem('sid'); }catch{}
        try{ localStorage.removeItem('nick'); }catch{}
        const ws = st.ws;
        // Reset all client-side state to pristine Home
        const freshLobby = { count: 0, max: 4, status: 'waiting', countdown: 0, readyCount: 0, myReady: false, players: [], yourId: null };
        store.setState({ sid:null, nick:'', connected:false, ws:null, lobby: freshLobby, chat: [], lastSnapshot: null, prevSnapshot: null, game: emptyClientState() });
        if(ws) try{ ws.close(); }catch{}
        // Navigate to Home (renderer will replace DOM correctly)
        router.navigate('/');
      }, kind:'danger'})
    );
  }

  function Game(){
    const st = store.getState();
    const g = st.game;
    if (!g || !g.cells || !g.cells.length){
      return h('div', { class:'card' }, 'Waiting for game state...');
    }
    function onPauseToggle(){ if (audio.isEnabled()) { audio.togglePause(!g.paused); audio.musicDuck(!g.paused); } send(st.ws, { type:'toggle_pause' }); }
    // Continuously ensure duck state reflects pause
    if (audio.isEnabled()) audio.musicDuck(g.paused);
    function onRestart(){ send(st.ws, { type:'restart' }); }

    const ui = store.getState().ui || {};
    return h('div', { class:'card game-wrap' },
      Grid({ rows:g.rows, cols:g.cols, cells:g.cells, players:g.players, bombs:g.bombs, flames:g.flames }),
      HUD({ lives: g.you?g.you.lives:3, score: g.hud.score, time: g.time, fps: g.hud.fps, powers: g.you?g.you.powers:{bombs:1,range:1,speed:0}, paused: g.paused, onPauseToggle, onRestart }),
      // Life loss toast overlay
      (ui.lifeToast ? h('div', { class:'life-toast' },
        h('div', { class:'life-toast-inner' },
          h('div', { class:'life-icon' }),
          h('div', { class:'life-text' }, 'Life Lost! ' + (g.you?('Lives: '+g.you.lives):''))
        )
      ) : null),
      g.paused ? PausedOverlay() : null
    );
  }

  function App(){
    const route = router.current();
    // Safety: if not connected, never render Lobby; show Home instead
    if (route==='/lobby') return (store.getState().connected ? Lobby() : Home());
    if (route==='/game') return Game();
    return Home();
  }

  // Batch renders to once per animation frame
  let renderQueued = false;
  function scheduleRender(){
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(()=>{ renderQueued = false; render(App()); });
  }
  store.subscribe(scheduleRender); router.onChange(scheduleRender); window.addEventListener('load', scheduleRender);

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
})();
