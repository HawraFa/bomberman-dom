/* Node server: static hosting + WebSocket lobby/chat/game */
const path = require('path');
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const connectLivereload = require('connect-livereload');
const { PORT, LR_PORT, ENABLE_LR, CONFIG } = require('./config');
const { startHttpServer } = require('./httpStart');
const { startLiveReload } = require('./liveReload');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws' });

// Lobby auto-start timings
const GATE_WINDOW_MS = 20000;   // 20s to reach 4 players
const COUNTDOWN_MS = 10000;     // 10s countdown before game starts

// Live-reload (development): inject livereload script and watch files
// Safe to leave in production; the middleware injects only when LR server is present
app.use(connectLivereload({ port: LR_PORT }));

// Static files
app.use(express.static(path.join(__dirname, '..')));
// Favicon to avoid 404 in browsers that auto-request it
app.get('/favicon.ico', (_req, res)=>{
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='#0ea5e9'/><circle cx='32' cy='32' r='18' fill='#fde047'/></svg>";
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type('image/svg+xml').send(svg);
});

// ---- Game and Lobby State ----

const CELL = { WALL:'wall', BLOCK:'block', FLOOR:'floor' };
const DIRECTIONS = [
  { key:'up', dr:-1, dc:0, dir:'up' },
  { key:'down', dr:1, dc:0, dir:'down' },
  { key:'left', dr:0, dc:-1, dir:'left' },
  { key:'right', dr:0, dc:1, dir:'right' }
];
const MOVE_INTERVAL_MS = Math.max(70, Math.round(1000 / (CONFIG.baseSpeed * 2))); // faster repeat rate per held key

function rng(seed){ let s = seed>>>0; return ()=>{ s^=s<<13; s^=s>>>17; s^=s<<5; return (s>>>0)/4294967296; }; }
function createGrid(rows, cols, rnd=Math.random){
  const grid = Array.from({length:rows}, (_,r)=>Array.from({length:cols}, (_,c)=>({type:CELL.FLOOR})));
  for (let r=0;r<rows;r++){
    for (let c=0;c<cols;c++){
      if (r===0||c===0||r===rows-1||c===cols-1){ grid[r][c].type=CELL.WALL; continue; }
      if (r%2===0 && c%2===0) grid[r][c].type=CELL.WALL;
    }
  }
  const safe = new Set([
    '1,1','1,2','2,1',
    `${rows-2},${cols-2}`,`${rows-2},${cols-3}`,`${rows-3},${cols-2}`,
    `1,${cols-2}`,`1,${cols-3}`,`2,${cols-2}`,
    `${rows-2},1`,`${rows-3},1`,`${rows-2},2`
  ]);
  for (let r=1;r<rows-1;r++){
    for (let c=1;c<cols-1;c++){
      if (grid[r][c].type===CELL.FLOOR && !safe.has(`${r},${c}`)){
        if (Math.random() < 0.75) grid[r][c].type = CELL.BLOCK; // 75% block density
      }
    }
  }
  return grid;
}

// Global lobby/game controller
const state = {
  lobby: { status:'waiting', count:0, max:CONFIG.maxPlayers, countdown:0, gateStartAt:0, gateEndAt:0, hardStartAt:0, readyCount:0, minRequired:0 },
  game: null,
  nextPlayerId: 1,
  // Session management
  sessions: new Map(), // sid -> { id, nick, input, alive, ready }
  wsToSid: new Map(), // ws -> sid
  pendingCleanup: new Map(), // sid -> timeoutId
  chat: [], // persistent chat log while users are connected
};

function broadcast(obj){ const msg = JSON.stringify(obj); wss.clients.forEach(c=>{ if(c.readyState===1) c.send(msg); }); }
function lobbyPayload(){
  // Only show players who are NOT currently in an active game
  const inGameIds = state.game ? new Set(state.game.players.map(p => p.id)) : new Set();
  const players = [...state.sessions.values()]
    .filter(c => c.alive && !inGameIds.has(c.id))
    .map(c=>({ id:c.id, nick:c.nick, ready:!!c.ready }));
  return { type:'lobby', ...state.lobby, players };
}
function send(ws,obj){ if(ws.readyState===1) ws.send(JSON.stringify(obj)); }
function makeSid(){ return Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2); }
function now(){ return Date.now(); }

function startWaitingPhase(t){
  state.lobby.status = 'waiting';
  state.lobby.countdown = 0;
  state.lobby.gateStartAt = t;
  state.lobby.gateEndAt = 0;
  state.lobby.hardStartAt = 0;
  state.lobby.minRequired = 0;
}

function startGatePhase(t){
  state.lobby.status = 'gating';
  state.lobby.gateStartAt = t;
  state.lobby.gateEndAt = t + GATE_WINDOW_MS;
  state.lobby.hardStartAt = 0;
  state.lobby.minRequired = 0;
  state.lobby.countdown = Math.max(0, Math.ceil((state.lobby.gateEndAt - t) / 1000));
}

function startCountdownPhase(t){
  state.lobby.status = 'countdown';
  state.lobby.gateEndAt = 0;
  state.lobby.hardStartAt = t + COUNTDOWN_MS;
  state.lobby.minRequired = 0;
  state.lobby.countdown = Math.max(0, Math.ceil((state.lobby.hardStartAt - t) / 1000));
}

function computeAliveSessions(){
  // Exclude players who are still in the game (even if game is over)
  // They should only be counted in lobby after they send "leave" message
  const inGameIds = state.game ? new Set(state.game.players.map(p => p.id)) : new Set();
  const aliveSessions = [...state.sessions.values()].filter(x => x.alive && !inGameIds.has(x.id));
  const aliveCount = aliveSessions.length;
  const readyCount = aliveSessions.filter(x=>x.ready).length;
  return { aliveSessions, aliveCount, readyCount };
}

function updateLobby(t, prevAliveCount, forceBroadcast=false){
  // Only skip lobby updates if there's an active (not finished) game
  // Allow updates when game is over so players can return to lobby
  if (state.game && !state.game.over) return;
  const { aliveCount, readyCount } = computeAliveSessions();
  const prevStatus = state.lobby.status;
  const prevCountdown = state.lobby.countdown;

  state.lobby.count = aliveCount;
  state.lobby.readyCount = readyCount;

  let changed = false;

  // Requirement: whenever a player leaves, reset any active timers.
  if (typeof prevAliveCount === 'number' && aliveCount < prevAliveCount){
    startWaitingPhase(t);
    changed = true;
  }

  // 1 player (or 0): no timer, cannot start.
  if (aliveCount < 2){
    if (state.lobby.status !== 'waiting' || state.lobby.countdown !== 0){
      startWaitingPhase(t);
      changed = true;
    }
  } else if (aliveCount >= 4){
    // 4 players: immediately start a 10s countdown (no 20s gate).
    if (state.lobby.status !== 'countdown'){
      startCountdownPhase(t);
      changed = true;
    }
  } else {
    // 2-3 players: 20s gate window, then 10s countdown.
    if (state.lobby.status === 'waiting'){
      startGatePhase(t);
      changed = true;
    }
  }

  if (state.lobby.status === 'gating'){
    if (aliveCount >= 4){
      startCountdownPhase(t);
      changed = true;
    } else {
      const endAt = state.lobby.gateEndAt || (state.lobby.gateStartAt + GATE_WINDOW_MS);
      state.lobby.gateEndAt = endAt;
      const secs = Math.max(0, Math.ceil((endAt - t) / 1000));
      if (secs !== state.lobby.countdown){
        state.lobby.countdown = secs;
        changed = true;
      }
      if (t >= endAt && aliveCount >= 2){
        startCountdownPhase(t);
        changed = true;
      }
    }
  }

  if (state.lobby.status === 'countdown'){
    const endAt = state.lobby.hardStartAt || (t + COUNTDOWN_MS);
    state.lobby.hardStartAt = endAt;
    const secs = Math.max(0, Math.ceil((endAt - t) / 1000));
    if (secs !== state.lobby.countdown){
      state.lobby.countdown = secs;
      changed = true;
    }
    if (t >= endAt){
      if (aliveCount >= 2){
        startGame();
        return;
      }
      startWaitingPhase(t);
      changed = true;
    }
  }

  if (forceBroadcast || changed || prevStatus !== state.lobby.status || prevCountdown !== state.lobby.countdown){
    broadcast(lobbyPayload());
  }
}

function resetLobbyTimers(){
  const t = now();
  startWaitingPhase(t);
  state.lobby.readyCount = 0;
  // reset ready flags
  state.sessions.forEach(c=>{ c.ready=false; });
  // Re-apply auto-start rules based on current player count.
  updateLobby(t, state.lobby.count, true);
}

function addChatEntry(nick, text, id){
  const entry = { id: id||null, nick, text: String(text).slice(0,300), ts: new Date().toLocaleTimeString() };
  state.chat.push(entry);
  // cap history
  if (state.chat.length > 200) state.chat = state.chat.slice(-200);
  broadcast({ type:'chat', ...entry });
}

function tryStartCountdown(){
  // Kept for API compatibility; actual logic runs in tickLobby() periodically.
}

function tickLobby(){
  const t = now();
  const prevCount = state.lobby.count;
  updateLobby(t, prevCount);
}

function startGame(){
  // Initialize game state
  const spawnOrder = [
    { r: 1, c: 1 },
    { r: 1, c: CONFIG.cols-2 },
    { r: CONFIG.rows-2, c: 1 },
    { r: CONFIG.rows-2, c: CONFIG.cols-2 }
  ];
  const players = Array.from(state.sessions.values())
    .filter(c=>c.alive)
    .slice(0, CONFIG.maxPlayers)
    .map((c,i)=>{
      const pos = spawnOrder[i] || spawnOrder[0];
      return {
        id: c.id,
        nick: c.nick,
        r: pos.r,
        c: pos.c,
        dir: 'down',
        lives: 3,
        powers: { bombs:1, range:1, speed:0 },
        dead:false,
        ghost:false,
        invUntil:0
      };
    });
  const grid = createGrid(CONFIG.rows, CONFIG.cols);
  state.game = { grid, players, bombs:[], flames:[], powerups:[], time: '00:00', startAt: now(), paused:false, lastSnapshotAt:0, over:false };
  state.lobby.status='started'; state.lobby.countdown=0;
  broadcast({ type:'lobby', ...state.lobby });
  broadcast({ type:'start' });
}

function endGameIfNeeded(){
  if (!state.game) return;
  const g = state.game;
  const alive = g.players.filter(p=>!p.dead);
  const aliveNonGhosts = alive.filter(p=>!p.ghost);

  // Game ends when: only 1 or 0 non-ghost players remain
  // (Ghosts can still be in the game, but they need living players to revive)
  if (aliveNonGhosts.length <= 1){
    if (g.over) return; // already handled
    // Mark as over to stop further ticks
    g.over = true;
    // Send one last snapshot so clients see final lives/dead states
    const snapshot = buildSnapshot();
    if (snapshot){
      wss.clients.forEach(ws=>{
        const sid = state.wsToSid.get(ws);
        if (!sid) return;
        const client = state.sessions.get(sid);
        if (!client) return;
        const you = g.players.find(p=>p.id===client.id) || null;
        send(ws, { type:'snapshot', state: { ...snapshot, you } });
      });
    }
    // Announce game over with winner (if any) - only non-ghost can win
    const winner = aliveNonGhosts[0] ? { id: aliveNonGhosts[0].id, nick: aliveNonGhosts[0].nick } : null;
    broadcast({ type:'game_over', winner });
    // Don't automatically reset game or broadcast lobby - players remain in game
    // until they explicitly send "leave" message. This prevents them from appearing
    // in lobby until they click "Back to Lobby" button.
  }
}

function formatTime(ms){ const s=Math.floor(ms/1000); const m=String(Math.floor(s/60)).padStart(2,'0'); const ss=String(s%60).padStart(2,'0'); return `${m}:${ss}`; }

function canWalk(grid, r, c, isGhost){
  if (!grid[r] || !grid[r][c]) return false;
  // Ghosts can pass through bombs and blocks, but not walls
  if (isGhost){
    return grid[r][c].type !== CELL.WALL;
  }
  // Normal players need floor and no bomb
  return grid[r][c].type === CELL.FLOOR && !hasBombAt(r,c);
}
// PERFORMANCE: Manual loop instead of .some()
function hasBombAt(r,c){
  const bombs = state.game.bombs;
  for (let i = 0; i < bombs.length; i++) {
    if (bombs[i].r === r && bombs[i].c === c) return true;
  }
  return false;
}

function tickGame(dt){
  const g = state.game; if (!g) return;
  // PERFORMANCE: Removed hasGhosts check (was calling .some() 60 times/sec)
  // Game ticks even after game over to allow ghosts to move and potentially die
  if (g.paused) return;
  const currentTime = now();
  // Update time
  g.time = formatTime(currentTime - g.startAt);
  // PERFORMANCE: Build player-to-client lookup once instead of searching for each player
  const playerToClient = new Map();
  for (const [sid, client] of state.sessions.entries()) {
    playerToClient.set(client.id, client);
  }

  // Apply inputs (one tile per key press)
  const playerCount = g.players.length;
  for (let pi = 0; pi < playerCount; pi++) {
    const p = g.players[pi];
    const client = playerToClient.get(p.id);
    // Allow ghosts to move even if dead flag is set
    if (!client || (p.dead && !p.ghost)) continue;
    if (!client.lastInput) client.lastInput = {};
    const inp = client.input || {};
    const lastInp = client.lastInput;

    const readyForRepeat = currentTime >= (client.nextMoveAt || 0);
    for (const d of DIRECTIONS){
      if (inp[d.key] && (!lastInp[d.key] || readyForRepeat)){
        const nr = p.r + d.dr;
        const nc = p.c + d.dc;
        if (canWalk(g.grid, nr, nc, p.ghost)){
          p.r = nr;
          p.c = nc;
          p.dir = d.dir;
          // Movement repeat interval scales with player's speed power
          const baseRepeat = Math.max(70, Math.round(1000 / (CONFIG.baseSpeed * 2)));

          if (p.ghost) {
            // Ghosts move 5x slower than normal players
            const ghostRepeat = baseRepeat * 5;
            client.nextMoveAt = currentTime + ghostRepeat;
          } else {
            const speedLvl = (p.powers && typeof p.powers.speed==='number') ? p.powers.speed : 0;
            const factor = 1 + 0.5 * speedLvl; // each speed level ~50% faster repeat
            const repeatMs = Math.max(40, Math.round(baseRepeat / factor));
            client.nextMoveAt = currentTime + repeatMs;
          }
        }
        break;
      }
    }

    if (!inp.up && !inp.down && !inp.left && !inp.right){
      client.nextMoveAt = 0;
    }

    // Ghosts cannot place bombs
    // PERFORMANCE: Count bombs manually instead of using .filter()
    if (!p.ghost && inp.bomb && !lastInp.bomb){
      let bombsByP = 0;
      for (let bi = 0; bi < g.bombs.length; bi++) {
        if (g.bombs[bi].owner === p.id) bombsByP++;
      }
      if (bombsByP < p.powers.bombs && !hasBombAt(p.r,p.c)){
        g.bombs.push({ r:p.r, c:p.c, owner:p.id, at: currentTime, fuse: CONFIG.bombFuseMs });
      }
    }

    client.lastInput = { ...inp };
  }

  // Update bombs (allow explosions even after game over so ghosts can be killed)
  // PERFORMANCE: Optimized to avoid creating filtered arrays
  const bombsLen = g.bombs.length;
  const bombsToKeep = [];
  for (let i = 0; i < bombsLen; i++) {
    const b = g.bombs[i];
    if (currentTime - b.at >= b.fuse) {
      explodeBomb(g, b);
    } else {
      bombsToKeep.push(b);
    }
  }
  g.bombs = bombsToKeep;

  // Pick up power-ups (ghosts cannot pick up power-ups)
  // PERFORMANCE: Use for-loop instead of forEach
  for (let i = 0; i < playerCount; i++) {
    const p = g.players[i];
    if (p.dead || p.ghost) continue;
    const powerupsLen = g.powerups.length;
    for (let j = 0; j < powerupsLen; j++) {
      const u = g.powerups[j];
      if (u.r === p.r && u.c === p.c) {
        if (u.kind === 'bombs') p.powers.bombs++;
        else if (u.kind === 'range') p.powers.range++;
        else if (u.kind === 'speed') p.powers.speed++;
        g.powerups.splice(j, 1);
        break; // Found powerup, move to next player
      }
    }
  }

  // PERFORMANCE: Create flame position Set for O(1) lookups instead of O(n) .some() calls
  // This is critical - with .some(), checking 4 players × 10 flames = 40 operations per tick
  // With Set, it's just 4 operations per tick
  const flamePositions = new Set();
  const flamesLen = g.flames.length;
  for (let i = 0; i < flamesLen; i++) {
    flamePositions.add(`${g.flames[i].r},${g.flames[i].c}`);
  }

  // Track players who just became ghosts THIS TICK (only create Set if needed)
  let newGhostsThisTick = null;

  // PERFORMANCE: Use for-loop instead of forEach, and Set lookup instead of .some()
  const playersCount = g.players.length;
  for (let i = 0; i < playersCount; i++) {
    const p = g.players[i];
    if (p.dead || p.ghost) continue; // Skip dead players and ghosts

    const playerRow = Math.floor(p.r);
    const playerCol = Math.floor(p.c);
    const onFlame = flamePositions.has(`${playerRow},${playerCol}`);

    // Normal player hit by flame
    if (onFlame && currentTime >= p.invUntil){
      p.lives -= 1;
      p.invUntil = currentTime + 1000;
      if (p.lives <= 0){
        // Turn into ghost instead of dying
        p.dead = false;
        p.ghost = true;
        p.lives = 0;
        // Give ghost 600ms immunity so flames (which last 500ms) can expire
        p.invUntil = currentTime + 600;
        // Lazy-create Set only when we actually have a new ghost
        if (!newGhostsThisTick) newGhostsThisTick = new Set();
        newGhostsThisTick.add(p.id);
      }
    }
  }

  // Ghost flame damage - ghosts DIE PERMANENTLY when hit by flames
  // PERFORMANCE: Use for-loop and Set lookup
  for (let i = 0; i < playersCount; i++) {
    const p = g.players[i];
    if (!p.ghost || p.dead) continue; // Only check living ghosts
    if (newGhostsThisTick && newGhostsThisTick.has(p.id)) continue; // Skip newly created ghosts
    if (currentTime < p.invUntil) continue; // Skip if still immune

    const playerRow = Math.floor(p.r);
    const playerCol = Math.floor(p.c);
    const onFlame = flamePositions.has(`${playerRow},${playerCol}`);

    if (onFlame){
      // Ghost dies PERMANENTLY - no revival possible
      p.dead = true;
      p.ghost = false;
      p.lives = 0;

      // PERFORMANCE: Find player's WebSocket directly without creating arrays
      // Build a reverse map from player id to sid (cached in session)
      let playerSid = null;
      for (const [sid, session] of state.sessions.entries()) {
        if (session.id === p.id) {
          playerSid = sid;
          break;
        }
      }

      // Send "you lost" message directly to this player's WebSocket
      if (playerSid) {
        for (const ws of wss.clients) {
          const sid = state.wsToSid.get(ws);
          if (sid === playerSid && ws.readyState === 1) {
            send(ws, { type: 'game_over', winner: null, youLost: true });
            break; // Found the player, no need to check other clients
          }
        }
      }
    }
  }

  // Clear expired flames AFTER all damage checks
  // PERFORMANCE: Manual filtering instead of .filter()
  const flamesToKeep = [];
  for (let i = 0; i < flamesLen; i++) {
    if (currentTime - g.flames[i].at < CONFIG.flameMs) {
      flamesToKeep.push(g.flames[i]);
    }
  }
  g.flames = flamesToKeep;

  endGameIfNeeded();

  // Ghost collision: ghosts can revive by touching alive players
  // PERFORMANCE: Optimized to avoid nested loops and array allocations
  const playersLen = g.players.length;
  for (let i = 0; i < playersLen; i++) {
    const ghost = g.players[i];
    // Skip if not a living ghost
    if (ghost.dead || !ghost.ghost) continue;

    const ghostRow = Math.floor(ghost.r);
    const ghostCol = Math.floor(ghost.c);

    // Check collision with all alive non-ghost players
    for (let j = 0; j < playersLen; j++) {
      if (i === j) continue; // Skip self
      const alive = g.players[j];
      // Skip if not a living non-ghost player
      if (alive.dead || alive.ghost) continue;

      const aliveRow = Math.floor(alive.r);
      const aliveCol = Math.floor(alive.c);

      // Check if ghost and alive player are on the same grid cell
      if (ghostRow === aliveRow && ghostCol === aliveCol){
        // Only process collision if alive player can lose a life (not invincible)
        if (currentTime >= alive.invUntil) {
          // Revive the ghost
          ghost.ghost = false;
          ghost.dead = false;
          ghost.lives = 1;
          ghost.invUntil = currentTime + 2000; // 2s invincibility after revival

          // The alive player loses 1 life for touching the ghost
          alive.lives -= 1;
          alive.invUntil = currentTime + 1000; // 1s invincibility
          if (alive.lives <= 0){
            // Turn into ghost instead of dying
            alive.dead = false;
            alive.ghost = true;
            alive.lives = 0;
            // Give the new ghost immunity so they don't die immediately from flames
            alive.invUntil = currentTime + 600;
          }
          break; // Ghost already revived, stop checking other players
        }
      }
    }
  }

  if (!g.lastSnapshotAt || (currentTime - g.lastSnapshotAt) >= Math.round(1000/CONFIG.snapshotRate)){
    broadcastSnapshot();
    g.lastSnapshotAt = currentTime;
  }
}

function buildSnapshot(){
  const g = state.game;
  if (!g) return null;

  // PERFORMANCE: Use for-loops instead of .map() for arrays that update 60 times/sec
  const players = [];
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i];
    players.push({ id:p.id, nick:p.nick, r:p.r, c:p.c, dir:p.dir, lives:p.lives, powers:p.powers, dead:p.dead, ghost:p.ghost });
  }

  const bombs = [];
  for (let i = 0; i < g.bombs.length; i++) {
    bombs.push({ r:g.bombs[i].r, c:g.bombs[i].c });
  }

  const flames = [];
  for (let i = 0; i < g.flames.length; i++) {
    flames.push({ r:g.flames[i].r, c:g.flames[i].c });
  }

  const powerups = [];
  const powerupsArray = g.powerups || [];
  for (let i = 0; i < powerupsArray.length; i++) {
    const u = powerupsArray[i];
    powerups.push({ r:u.r, c:u.c, kind:u.kind });
  }

  return {
    rows: CONFIG.rows,
    cols: CONFIG.cols,
    cells: g.grid,
    players: players,
    bombs: bombs,
    flames: flames,
    powerups: powerups,
    time: g.time,
    paused: g.paused,
    hud: { score: 0 }
  };
}

function broadcastSnapshot(){
  const snapshot = buildSnapshot();
  if (!snapshot) return;

  // PERFORMANCE: Build player lookup map once instead of calling .find() for each client
  const playerById = new Map();
  for (let i = 0; i < state.game.players.length; i++) {
    const p = state.game.players[i];
    playerById.set(p.id, p);
  }

  // PERFORMANCE: Use for-of instead of forEach, and Map lookup instead of .find()
  for (const ws of wss.clients) {
    const sid = state.wsToSid.get(ws);
    if (!sid) continue;
    const client = state.sessions.get(sid);
    if (!client) continue;
    const you = playerById.get(client.id) || null;
    send(ws, { type:'snapshot', state: { ...snapshot, you } });
  }
}

function explodeBomb(g, b){
  // PERFORMANCE: Find owner once instead of using .find()
  let owner = null;
  for (let i = 0; i < g.players.length; i++) {
    if (g.players[i].id === b.owner) {
      owner = g.players[i];
      break;
    }
  }
  const range = Math.max(1, owner ? owner.powers.range : 1);
  const dirs = [ [0,0], [-1,0], [1,0], [0,-1], [0,1] ];
  const explosionTime = now();

  // PERFORMANCE: Use for-loop instead of forEach
  for (let di = 0; di < dirs.length; di++) {
    const [dr, dc] = dirs[di];
    for (let step = 0; step <= range; step++){
      const r = b.r + dr * step, c = b.c + dc * step;
      if (!g.grid[r] || !g.grid[r][c]) break;
      const cell = g.grid[r][c];
      if (cell.type === CELL.WALL) break;
      // flame
      g.flames.push({ r, c, at: explosionTime });
      if (cell.type === CELL.BLOCK){
        // destroy and maybe drop power-up
        cell.type = CELL.FLOOR;
        maybeDropPowerUp(g, r, c);
        break; // stop in this direction
      }
      // PERFORMANCE: chain bombs - manual search instead of .find()
      for (let bi = 0; bi < g.bombs.length; bi++) {
        const other = g.bombs[bi];
        if (other !== b && other.r === r && other.c === c) {
          other.at = 0;
          break;
        }
      }
    }
  }
}

function maybeDropPowerUp(g, r, c){
  // 25% chance to spawn a persistent pickup entity
  if (Math.random() < 0.25){
    if (!g.powerups) g.powerups = [];
    const kinds = ['bombs','range','speed'];
    const k = kinds[Math.floor(Math.random()*kinds.length)];
    g.powerups.push({ r, c, kind:k, at: now() });
  }
}

// Networking
wss.on('connection', (ws, req)=>{
  const url = new URL(req.url, 'http://localhost');
  const nick = (url.searchParams.get('nick')||'Player').slice(0,16);
  let sid = url.searchParams.get('sid');
  if (!sid) sid = makeSid();

  // If session exists, resume; else create
  let client = state.sessions.get(sid);
  if (!client){
    client = { id: state.nextPlayerId++, nick, input:{}, lastInput:{}, alive:true, ready:false };
    state.sessions.set(sid, client);
  } else {
    // update nick if provided and different
    if (nick && nick !== client.nick) client.nick = nick;
    client.alive = true;
    if (!client.lastInput) client.lastInput = {};
  }

  // Cancel any pending cleanup for this sid
  const t = state.pendingCleanup.get(sid);
  if (t){ clearTimeout(t); state.pendingCleanup.delete(sid); }

  // Bind ws -> sid
  state.wsToSid.set(ws, sid);

  // Update lobby state/timers immediately (auto-start rules)
  updateLobby(now(), state.lobby.count, false);

  // Send personalized payload including yourId and sid
  send(ws, { ...lobbyPayload(), yourId: client.id, sid });
  // Send chat history to the newly connected client
  send(ws, { type:'chat_init', log: state.chat });
  broadcast(lobbyPayload());

  ws.on('message', (data)=>{
    let msg; try{ msg = JSON.parse(data); }catch(e){ return; }
    const sid = state.wsToSid.get(ws);
    const c = sid ? state.sessions.get(sid) : null;
    if (msg.type==='chat'){
      addChatEntry(c?c.nick:nick, msg.text, c?c.id:null);
    } else if (msg.type==='input'){
      if(!c) return; c.input = msg.input||{};
    } else if (msg.type==='ready'){
      // No-op for backwards compatibility (older clients may still send it).
      if(!c) return;
      if (!c.ready){ c.ready = true; }
      updateLobby(now(), state.lobby.count, true);
    } else if (msg.type==='toggle_pause'){
      if (state.game) { state.game.paused = !state.game.paused; }
    } else if (msg.type==='restart'){
      // Only allow restart after the server has declared game over
      if (!state.game || !state.game.over) return;
      state.game = null;
      resetLobbyTimers();
      broadcast(lobbyPayload());
    } else if (msg.type==='leave'){
      // Player wants to leave the game
      if (!c) return;

      // Get player info before removing
      const playerInfo = { id: c.id, nick: c.nick };

      // If there's an active game (even if over), remove player from it
      if (state.game) {
        const playerIdx = state.game.players.findIndex(p => p.id === c.id);
        if (playerIdx !== -1) {
          // Remove the player from the game
          state.game.players.splice(playerIdx, 1);

          // Only send player_left notification if game is not over (during active gameplay)
          if (!state.game.over) {
            // Count remaining alive players
            const remainingPlayers = state.game.players.filter(p => !p.dead).length;

            // Broadcast to all OTHER clients that this player left
            wss.clients.forEach(otherWs => {
              if (otherWs !== ws && otherWs.readyState === 1) {
                send(otherWs, {
                  type: 'player_left',
                  player: playerInfo,
                  remainingPlayers: remainingPlayers
                });
              }
            });

            // If only one player remains, mark game as over so the tick doesn't auto-end it
            if (state.game.players.length === 1) {
              state.game.over = true;
            }
          }

          // If no players remain, end the game and reset lobby
          if (state.game.players.length === 0) {
            state.game = null;
            resetLobbyTimers();
          }
        }
      }

      // Keep client alive and in lobby (they're just leaving the game, not disconnecting)
      c.ready = false;

      // Update lobby state so other players can see them
      updateLobby(now(), state.lobby.count, true);
    }
  });

  ws.on('close', ()=>{
    const sid = state.wsToSid.get(ws);
    state.wsToSid.delete(ws);
    if (!sid) return;
    const c = state.sessions.get(sid);
    if (!c) return;
    const prevCount = state.lobby.count;
    // Mark as temporarily offline and schedule cleanup if no reconnection
    c.alive = false;
    // Reset timers immediately on leave (requirement)
    updateLobby(now(), prevCount, true);
    const timeout = setTimeout(()=>{
      // If still offline, remove session
      const cur = state.sessions.get(sid);
      if (cur && !cur.alive){
        state.sessions.delete(sid);
        state.pendingCleanup.delete(sid);
        updateLobby(now(), state.lobby.count, true);
        if (state.sessions.size===0){ state.game=null; resetLobbyTimers(); state.chat = []; }
      }
    }, 10000); // 10s grace period to survive page refresh
    state.pendingCleanup.set(sid, timeout);
  });
 });

// Main loops
let lastTick = Date.now();
setInterval(()=>{
  const t = Date.now(); const dt = t - lastTick; lastTick = t;
  tickLobby();
  if (state.game) tickGame(dt);
}, Math.round(1000/CONFIG.tickRate));

resetLobbyTimers();

// Boot sequence: start HTTP first, then LiveReload
startHttpServer(server, PORT).then(()=>{
  startLiveReload({ LR_PORT, ENABLE_LR, rootDir: path.join(__dirname, '..') });
}).catch((err)=>{
  console.error('Failed to start server:', err);
  // Do not exit hard under nodemon; just log. Nodemon will restart on changes.
});
