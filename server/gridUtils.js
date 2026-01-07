/* Grid generation and collision detection */
const { CELL } = require('./gameState');
const { CONFIG } = require('./config');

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
        if (Math.random() < 0.75) grid[r][c].type = CELL.BLOCK;
      }
    }
  }
  return grid;
}

function canWalk(grid, r, c, isGhost, bombs){
  if (!grid[r] || !grid[r][c]) return false;
  if (isGhost){
    return grid[r][c].type !== CELL.WALL;
  }
  return grid[r][c].type === CELL.FLOOR && !hasBombAt(r,c,bombs);
}

function hasBombAt(r,c,bombs){
  for (let i = 0; i < bombs.length; i++) {
    if (bombs[i].r === r && bombs[i].c === c) return true;
  }
  return false;
}

module.exports = {
  rng,
  createGrid,
  canWalk,
  hasBombAt
};
