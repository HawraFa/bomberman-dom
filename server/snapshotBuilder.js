/* Snapshot building and broadcasting */
const { state, now } = require('./gameState');
const { CONFIG } = require('./config');

function buildSnapshot(){
  const g = state.game;
  if (!g) return null;

  const players = [];
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i];
    const powerTimers = { bombs:0, range:0, speed:0 };
    const powerActive = { bombs:0, range:0, speed:0 };
    if (p.powerExpires) {
      const kinds = ['bombs','range','speed'];
      for (let ki = 0; ki < kinds.length; ki++){
        const k = kinds[ki];
        const arr = p.powerExpires[k] || [];
        for (let ei = 0; ei < arr.length; ei++){
          const exp = arr[ei];
          if (exp > now()){
            powerTimers[k] += (exp - now());
            powerActive[k]++;
          }
        }
      }
    }
    players.push({ id:p.id, nick:p.nick, r:p.r, c:p.c, dir:p.dir, lives:p.lives, score:p.score||0, powers:p.powers, dead:p.dead, ghost:p.ghost, powerTimers, powerActive });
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

function broadcastSnapshot(wss, send){
  const snapshot = buildSnapshot();
  if (!snapshot) return;

  const playerById = new Map();
  for (let i = 0; i < state.game.players.length; i++) {
    const p = state.game.players[i];
    playerById.set(p.id, p);
  }

  for (const ws of wss.clients) {
    const sid = state.wsToSid.get(ws);
    if (!sid) continue;
    const client = state.sessions.get(sid);
    if (!client) continue;
    const you = (snapshot.players || []).find(p => p.id === client.id) || null;
    send(ws, { type:'snapshot', state: { ...snapshot, you } });
  }
}

module.exports = {
  buildSnapshot,
  broadcastSnapshot
};
