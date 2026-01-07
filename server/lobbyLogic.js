/* Lobby phase management and auto-start logic */
const { state, now, GATE_WINDOW_MS, COUNTDOWN_MS } = require('./gameState');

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
  const inGameIds = state.game ? new Set(state.game.players.map(p => p.id)) : new Set();
  const aliveSessions = [...state.sessions.values()].filter(x => x.alive && !inGameIds.has(x.id));
  const aliveCount = aliveSessions.length;
  const readyCount = aliveSessions.filter(x=>x.ready).length;
  return { aliveSessions, aliveCount, readyCount };
}

function lobbyPayload(){
  const inGameIds = state.game ? new Set(state.game.players.map(p => p.id)) : new Set();
  const players = [...state.sessions.values()]
    .filter(c => c.alive && !inGameIds.has(c.id))
    .map(c=>({ id:c.id, nick:c.nick, ready:!!c.ready }));
  return { type:'lobby', ...state.lobby, players };
}

function updateLobby(t, prevAliveCount, forceBroadcast, broadcast, startGame){
  if (state.game && !state.game.over && !forceBroadcast) return;
  const { aliveCount, readyCount } = computeAliveSessions();
  const prevStatus = state.lobby.status;
  const prevCountdown = state.lobby.countdown;

  state.lobby.count = aliveCount;
  state.lobby.readyCount = readyCount;

  let changed = false;

  if (typeof prevAliveCount === 'number' && aliveCount < prevAliveCount){
    startWaitingPhase(t);
    changed = true;
  }

  if (aliveCount < 2){
    if (state.lobby.status !== 'waiting' || state.lobby.countdown !== 0){
      startWaitingPhase(t);
      changed = true;
    }
  } else if (aliveCount >= 4){
    if (state.lobby.status !== 'countdown'){
      startCountdownPhase(t);
      changed = true;
    }
  } else {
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

function resetLobbyTimers(broadcast){
  const t = now();
  startWaitingPhase(t);
  state.lobby.readyCount = 0;
  state.sessions.forEach(c=>{ c.ready=false; });
  updateLobby(t, state.lobby.count, true, broadcast, null);
}

function tickLobby(broadcast, startGame){
  const t = now();
  const prevCount = state.lobby.count;
  updateLobby(t, prevCount, false, broadcast, startGame);
}

function addChatEntry(nick, text, id, broadcast){
  const entry = { id: id||null, nick, text: String(text).slice(0,300), ts: new Date().toLocaleTimeString() };
  state.chat.push(entry);
  if (state.chat.length > 200) state.chat = state.chat.slice(-200);
  broadcast({ type:'chat', ...entry });
}

module.exports = {
  startWaitingPhase,
  startGatePhase,
  startCountdownPhase,
  computeAliveSessions,
  lobbyPayload,
  updateLobby,
  resetLobbyTimers,
  tickLobby,
  addChatEntry
};
