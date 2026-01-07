// View components
import { h } from '../mf.js';
import { TextInput, Button, Chat, HUD, Grid, LeaveConfirmOverlay } from '../components.js';
import { NotFound } from '../../../mini-framework/todomvc/components/NotFound.js';
import { ErrorPage } from '../../../mini-framework/todomvc/components/ErrorPage.js';
import { InternalError } from '../../../mini-framework/todomvc/components/InternalError.js';

export function createViews(store, router, wsConnect, gameHandlers, lobbyHandlers) {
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

    const ui = st.ui || {};
    const allPlayersArray = st.allPlayers ? Object.values(st.allPlayers) : [];

    return h('div', { class:'card game-wrap' },
      Grid({ rows:g.rows, cols:g.cols, cells:g.cells, players:g.players, bombs:g.bombs, flames:g.flames, powerups:g.powerups||[] }),
      HUD({ lives: g.you?g.you.lives:3, score: g.you?g.you.score:0, time: g.time, fps: g.hud.fps, powers: g.you?g.you.powers:{bombs:1,range:1,speed:0}, powerTimers: g.you?g.you.powerTimers:{bombs:0,range:0,speed:0}, powerActive: g.you?g.you.powerActive:{bombs:0,range:0,speed:0}, onLeave: gameHandlers.onLeave, isGhost: g.you?g.you.ghost:false, players: allPlayersArray, yourId: g.you?g.you.id:null }),
      (lobby && Array.isArray(lobby.players) && lobby.players.length ? null : null),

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
      ui.showLeaveConfirm ? LeaveConfirmOverlay({ onConfirm: gameHandlers.confirmLeave, onCancel: gameHandlers.cancelLeave }) : null
    );
  }

  return { Home, Lobby, Game, NotFound, ErrorPage, InternalError };
}
