// Game action handlers
import { emptyClientState } from '../gameLogic.js';

export function createGameHandlers(store, router, audio, gameOverState, send) {
  return {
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
      gameOverState.state = null;
      gameOverState.handled = false;
      if (gameOverState.overlayElement) {
        if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
        gameOverState.overlayElement = null;
      }
      const orphaned = document.querySelector('.game-over-overlay');
      if (orphaned) orphaned.remove();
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
      gameOverState.state = null;
      gameOverState.handled = false;
      if (gameOverState.overlayElement) {
        if (gameOverState.overlayElement.remove) gameOverState.overlayElement.remove();
        gameOverState.overlayElement = null;
      }
      const orphaned = document.querySelector('.game-over-overlay');
      if (orphaned) orphaned.remove();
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
}

export function createLobbyHandlers(store, send, router) {
  return {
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
}
