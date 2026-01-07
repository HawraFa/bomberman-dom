/* WebSocket connection and message handlers */
const { state, now, makeSid } = require('./gameState');
const { lobbyPayload, updateLobby, resetLobbyTimers, addChatEntry } = require('./lobbyLogic');

function send(ws,obj){ if(ws.readyState===1) ws.send(JSON.stringify(obj)); }

function setupWebSocketHandlers(wss, broadcast){
  wss.on('connection', (ws, req)=>{
    const url = new URL(req.url, 'http://localhost');
    const nick = (url.searchParams.get('nick')||'Player').slice(0,16);
    let sid = url.searchParams.get('sid');
    if (!sid) sid = makeSid();

    let client = state.sessions.get(sid);
    if (!client){
      client = { id: state.nextPlayerId++, nick, input:{}, lastInput:{}, alive:true, ready:false };
      state.sessions.set(sid, client);
    } else {
      if (nick && nick !== client.nick) client.nick = nick;
      client.alive = true;
      if (!client.lastInput) client.lastInput = {};
    }

    const t = state.pendingCleanup.get(sid);
    if (t){ clearTimeout(t); state.pendingCleanup.delete(sid); }

    state.wsToSid.set(ws, sid);

    updateLobby(now(), state.lobby.count, false, broadcast, null);

    send(ws, { ...lobbyPayload(), yourId: client.id, sid });
    send(ws, { type:'chat_init', log: state.chat });
    broadcast(lobbyPayload());

    ws.on('message', (data)=>{
      let msg; try{ msg = JSON.parse(data); }catch(e){ return; }
      const sid = state.wsToSid.get(ws);
      const c = sid ? state.sessions.get(sid) : null;
      if (msg.type==='chat'){
        addChatEntry(c?c.nick:nick, msg.text, c?c.id:null, broadcast);
      } else if (msg.type==='input'){
        if(!c) return; c.input = msg.input||{};
      } else if (msg.type==='ready'){
        if(!c) return;
        if (!c.ready){ c.ready = true; }
        updateLobby(now(), state.lobby.count, true, broadcast, null);
      } else if (msg.type==='toggle_pause'){
        if (state.game) { state.game.paused = !state.game.paused; }
      } else if (msg.type==='restart'){
        if (!state.game || !state.game.over) return;
        state.game = null;
        resetLobbyTimers(broadcast);
        broadcast(lobbyPayload());
      } else if (msg.type==='leave'){
        if (!c) return;

        const playerInfo = { id: c.id, nick: c.nick };

        if (state.game) {
          const playerIdx = state.game.players.findIndex(p => p.id === c.id);
          if (playerIdx !== -1) {
            state.game.players.splice(playerIdx, 1);

            if (!state.game.over) {
              const remainingPlayers = state.game.players.filter(p => !p.dead).length;

              wss.clients.forEach(otherWs => {
                if (otherWs !== ws && otherWs.readyState === 1) {
                  send(otherWs, {
                    type: 'player_left',
                    player: playerInfo,
                    remainingPlayers: remainingPlayers
                  });
                }
              });

              if (state.game.players.length === 1) {
                state.game.over = true;
              }
            }

            if (state.game.players.length === 0) {
              state.game = null;
              resetLobbyTimers(broadcast);
            }
          }
        }

        c.ready = false;

        updateLobby(now(), state.lobby.count, true, broadcast, null);
      }
    });

    ws.on('close', ()=>{
      const sid = state.wsToSid.get(ws);
      state.wsToSid.delete(ws);
      if (!sid) return;
      const c = state.sessions.get(sid);
      if (!c) return;
      const prevCount = state.lobby.count;
      c.alive = false;
      updateLobby(now(), prevCount, true, broadcast, null);
      const timeout = setTimeout(()=>{
        const cur = state.sessions.get(sid);
        if (cur && !cur.alive){
          state.sessions.delete(sid);
          state.pendingCleanup.delete(sid);
          updateLobby(now(), state.lobby.count, true, broadcast, null);
          if (state.sessions.size===0){ state.game=null; resetLobbyTimers(broadcast); state.chat = []; }
        }
      }, 10000);
      state.pendingCleanup.set(sid, timeout);
    });
  });
}

module.exports = {
  send,
  setupWebSocketHandlers
};
