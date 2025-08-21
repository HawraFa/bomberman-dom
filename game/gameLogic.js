// Client-side game constants and helpers. Server is authoritative for game state.
(function(global){
  const CELL_WALL = 'wall';
  const CELL_BLOCK = 'block';
  const CELL_FLOOR = 'floor';

  const INPUT = { up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight', bomb:' ' };

  const DEFAULT_CONFIG = Object.freeze({
    rows: 11,
    cols: 13,
    maxPlayers: 4,
    tickRate: 60,
    snapshotRate: 10,
    baseSpeed: 4, // tiles per second
    bombFuseMs: 2000,
    flameMs: 500,
  });

  function emptyClientState(){
    return {
      you: null,
      rows: DEFAULT_CONFIG.rows,
      cols: DEFAULT_CONFIG.cols,
      cells: [],
      players: [],
      bombs: [],
      flames: [],
      time: 0,
      hud: { score:0, fps:60 },
      paused: false,
      powersById: {},
    };
  }

  // Interpolate positions for smoothness: given previous and next snapshots
  function interpolatePlayers(prev, next, alpha){
    const byIdPrev = new Map(prev.players.map(p=>[p.id,p]));
    return next.players.map(pn=>{
      const pp = byIdPrev.get(pn.id) || pn;
      const r = pp.r + (pn.r-pp.r)*alpha;
      const c = pp.c + (pn.c-pp.c)*alpha;
      // derive direction from next - prev snapshot (cardinal)
      const dr = pn.r - pp.r;
      const dc = pn.c - pp.c;
      let dir = null;
      if (Math.abs(dr) > Math.abs(dc)){
        if (dr < 0) dir = 'up'; else if (dr > 0) dir = 'down';
      } else if (Math.abs(dc) > 0){
        if (dc < 0) dir = 'left'; else if (dc > 0) dir = 'right';
      }
      return { ...pn, r, c, dir };
    });
  }

  global.GameLogic = { INPUT, DEFAULT_CONFIG, emptyClientState, interpolatePlayers, CELL_WALL, CELL_BLOCK, CELL_FLOOR };
})(window);
