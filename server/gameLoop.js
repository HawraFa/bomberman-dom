/* Main game tick logic */
const { state, now, DIRECTIONS } = require('./gameState');
const { CONFIG } = require('./config');
const { createGrid, canWalk, hasBombAt } = require('./gridUtils');
const { explodeBomb } = require('./bombLogic');
const { broadcastSnapshot, buildSnapshot } = require('./snapshotBuilder');
const { transformPlayerToGhost, handleGhostFlameDamage, handleGhostRevival } = require('./ghostLogic');

function formatTime(ms){ const s=Math.floor(ms/1000); const m=String(Math.floor(s/60)).padStart(2,'0'); const ss=String(s%60).padStart(2,'0'); return `${m}:${ss}`; }

function startGame(broadcast){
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
        score: 0,
        powers: { bombs:1, range:1, speed:0 },
        powerExpires: { bombs: [], range: [], speed: [] },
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

function endGameIfNeeded(wss, send, broadcast){
  if (!state.game) return;
  const g = state.game;
  const alive = g.players.filter(p=>!p.dead);
  const aliveNonGhosts = alive.filter(p=>!p.ghost);

  if (aliveNonGhosts.length <= 1){
    if (g.over) return;
    g.over = true;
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
    const winner = aliveNonGhosts[0] ? { id: aliveNonGhosts[0].id, nick: aliveNonGhosts[0].nick } : null;
    broadcast({ type:'game_over', winner });
  }
}

function tickGame(dt, wss, send){
  const g = state.game; if (!g) return;
  if (g.paused) return;
  const currentTime = now();
  g.time = formatTime(currentTime - g.startAt);

  const playerToClient = new Map();
  for (const [sid, client] of state.sessions.entries()) {
    playerToClient.set(client.id, client);
  }

  const playerCount = g.players.length;
  for (let pi = 0; pi < playerCount; pi++) {
    const p = g.players[pi];
    const client = playerToClient.get(p.id);
    if (!client || (p.dead && !p.ghost)) continue;
    if (!client.lastInput) client.lastInput = {};
    const inp = client.input || {};
    const lastInp = client.lastInput;

    const readyForRepeat = currentTime >= (client.nextMoveAt || 0);
    for (const d of DIRECTIONS){
      if (inp[d.key] && (!lastInp[d.key] || readyForRepeat)){
        const nr = p.r + d.dr;
        const nc = p.c + d.dc;
        if (canWalk(g.grid, nr, nc, p.ghost, g.bombs)){
          p.r = nr;
          p.c = nc;
          p.dir = d.dir;
          const baseRepeat = Math.max(70, Math.round(1000 / (CONFIG.baseSpeed * 2)));

          if (p.ghost) {
            const ghostRepeat = baseRepeat * 5;
            client.nextMoveAt = currentTime + ghostRepeat;
          } else {
            const baseSpeedLvl = (p.powers && typeof p.powers.speed==='number') ? p.powers.speed : 0;
            const tempSpeed = (p.powerExpires && p.powerExpires.speed) ? p.powerExpires.speed.filter(t => t > currentTime).length : 0;
            const speedLvl = baseSpeedLvl + tempSpeed;
            const factor = 1 + 0.5 * speedLvl;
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

    if (!p.ghost && inp.bomb && !lastInp.bomb){
      let bombsByP = 0;
      for (let bi = 0; bi < g.bombs.length; bi++) {
        if (g.bombs[bi].owner === p.id) bombsByP++;
      }
      const tempBombs = (p.powerExpires && p.powerExpires.bombs) ? p.powerExpires.bombs.filter(t => t > currentTime).length : 0;
      const effectiveBombs = p.powers.bombs + tempBombs;
      if (bombsByP < effectiveBombs && !hasBombAt(p.r,p.c,g.bombs)){
        g.bombs.push({ r:p.r, c:p.c, owner:p.id, at: currentTime, fuse: CONFIG.bombFuseMs });
      }
    }

    client.lastInput = { ...inp };
  }

  const bombsLen = g.bombs.length;
  const bombsToKeep = [];
  for (let i = 0; i < bombsLen; i++) {
    const b = g.bombs[i];
    if (currentTime - b.at >= b.fuse) {
      explodeBomb(g, b, g.players);
    } else {
      bombsToKeep.push(b);
    }
  }
  g.bombs = bombsToKeep;

  for (let i = 0; i < playerCount; i++) {
    const p = g.players[i];
    if (p.dead || p.ghost) continue;
    const powerupsLen = g.powerups.length;
    for (let j = 0; j < powerupsLen; j++) {
      const u = g.powerups[j];
      if (u.r === p.r && u.c === p.c) {
        if (!p.powerExpires) p.powerExpires = { bombs: [], range: [], speed: [] };
        if (u.kind === 'bombs' || u.kind === 'range' || u.kind === 'speed') {
          p.powerExpires[u.kind].push(currentTime + 25000);
        }
        g.powerups.splice(j, 1);
        break;
      }
    }
  }

  for (let pi = 0; pi < playerCount; pi++) {
    const pp = g.players[pi];
    if (!pp.powerExpires) pp.powerExpires = { bombs: [], range: [], speed: [] };
    const kinds = ['bombs', 'range', 'speed'];
    for (let ki = 0; ki < kinds.length; ki++){
      const k = kinds[ki];
      const arr = pp.powerExpires[k];
      const kept = [];
      for (let ei = 0; ei < arr.length; ei++){
        if (arr[ei] > currentTime) kept.push(arr[ei]);
      }
      pp.powerExpires[k] = kept;
    }
  }

  const flamePositions = new Set();
  const flamesLen = g.flames.length;
  for (let i = 0; i < flamesLen; i++) {
    flamePositions.add(`${g.flames[i].r},${g.flames[i].c}`);
  }

  let newGhostsThisTick = null;

  const playersCount = g.players.length;
  for (let i = 0; i < playersCount; i++) {
    const p = g.players[i];
    if (p.dead || p.ghost) continue;

    const playerRow = Math.floor(p.r);
    const playerCol = Math.floor(p.c);
    const onFlame = flamePositions.has(`${playerRow},${playerCol}`);

    if (onFlame && currentTime >= p.invUntil){
      p.lives -= 1;
      p.invUntil = currentTime + 1000;
      if (p.lives <= 0){
        if (!newGhostsThisTick) newGhostsThisTick = new Set();
        transformPlayerToGhost(p, currentTime, newGhostsThisTick);
      }
    }
  }

  handleGhostFlameDamage(g, flamePositions, newGhostsThisTick, currentTime, state, wss, send);

  const flamesToKeep = [];
  for (let i = 0; i < flamesLen; i++) {
    if (currentTime - g.flames[i].at < CONFIG.flameMs) {
      flamesToKeep.push(g.flames[i]);
    }
  }
  g.flames = flamesToKeep;

  endGameIfNeeded(wss, send, (obj)=>{ const msg = JSON.stringify(obj); wss.clients.forEach(c=>{ if(c.readyState===1) c.send(msg); }); });

  handleGhostRevival(g, currentTime);

  if (!g.lastSnapshotAt || (currentTime - g.lastSnapshotAt) >= Math.round(1000/CONFIG.snapshotRate)){
    broadcastSnapshot(wss, send);
    g.lastSnapshotAt = currentTime;
  }
}

module.exports = {
  startGame,
  endGameIfNeeded,
  tickGame
};
