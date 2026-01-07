// Grid utilities
import { h } from '../mf.js';

let cachedCellsKey = null;
let cachedCellsVNodes = null;

function encodeCellType(type){
  switch(type){
    case 'wall': return 'w';
    case 'block': return 'b';
    default: return 'f';
  }
}

function makeCellsKey(rows, cols, cells){
  let key = rows + 'x' + cols + '|';
  for (let r=0;r<rows;r++){
    const row = cells[r];
    for (let c=0;c<cols;c++){
      key += encodeCellType(row[c].type);
    }
  }
  return key;
}

export function getStaticCellNodes(rows, cols, cells){
  const key = makeCellsKey(rows, cols, cells);
  if (key === cachedCellsKey && cachedCellsVNodes){
    return cachedCellsVNodes;
  }
  const nodes = [];
  for (let r=0;r<rows;r++){
    for (let c=0;c<cols;c++){
      const type = cells[r][c].type;
      nodes.push(h('div', { class:'cell '+type, 'data-r':r, 'data-c':c }));
    }
  }
  cachedCellsKey = key;
  cachedCellsVNodes = nodes;
  return cachedCellsVNodes;
}
