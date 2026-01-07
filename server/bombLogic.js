/* Bomb explosion and powerup logic */
const { CELL, now } = require('./gameState');

function explodeBomb(g, b, players){
  let owner = null;
  for (let i = 0; i < players.length; i++) {
    if (players[i].id === b.owner) {
      owner = players[i];
      break;
    }
  }
  const tempRange = owner && owner.powerExpires && owner.powerExpires.range ? owner.powerExpires.range.filter(t => t > now()).length : 0;
  const range = Math.max(1, owner ? (owner.powers.range + tempRange) : 1);
  const dirs = [ [0,0], [-1,0], [1,0], [0,-1], [0,1] ];
  const explosionTime = now();

  for (let di = 0; di < dirs.length; di++) {
    const [dr, dc] = dirs[di];
    for (let step = 0; step <= range; step++){
      const r = b.r + dr * step, c = b.c + dc * step;
      if (!g.grid[r] || !g.grid[r][c]) break;
      const cell = g.grid[r][c];
      if (cell.type === CELL.WALL) break;
      g.flames.push({ r, c, at: explosionTime });
      if (cell.type === CELL.BLOCK){
        cell.type = CELL.FLOOR;
        if (owner) {
          owner.score += 1;
        }
        maybeDropPowerUp(g, r, c);
        break;
      }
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
  if (Math.random() < 0.25){
    if (!g.powerups) g.powerups = [];
    const kinds = ['bombs','range','speed'];
    const k = kinds[Math.floor(Math.random()*kinds.length)];
    g.powerups.push({ r, c, kind:k, at: now() });
  }
}

module.exports = {
  explodeBomb,
  maybeDropPowerUp
};
