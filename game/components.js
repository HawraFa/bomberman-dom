// UI components using the mini-framework ES module API
import { h } from './mf.js';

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

function getStaticCellNodes(rows, cols, cells){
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

export function TextInput({label, value, onInput, onKeyDown, placeholder, id, name}){
  const generatedId = id || (label ? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}` : undefined);
  const inputProps = {
    id: generatedId,
    name: name || generatedId,
    value,
    placeholder: placeholder||'',
    oninput: (e)=>onInput && onInput(e.target.value),
    onkeydown: (e)=>onKeyDown && onKeyDown(e)
  };
  return h('div', { class:"col" },
    label ? h('label', { for: generatedId }, label) : null,
    h('input', inputProps)
  );
}

export function Button({label, onclick, kind='primary', disabled=false}){
  return h('button', { class: kind, onclick, disabled: disabled?true:null }, label);
}

export function Chat({log, onSend, yourId}){
  let msg = '';
  return h('div', { class:'col chat', style:{width:'100%'} },
    h('div', { class:'chat-log', id:'chat-log' },
      log.map(m => {
        const isMe = yourId != null && m.id != null && m.id === yourId;
        const name = isMe ? `${m.nick} (me)` : m.nick;
        const rowCls = 'msg' + (isMe ? ' me' : '');
        return h('div', { class: rowCls },
          h('span', { class:'small' }, `[${m.ts}] `),
          h('b', {}, name+': '),
          m.text
        );
      })
    ),
    h('div', { class:'chat-input' },
      h('input', { id:'chat-message', name:'chat-message', placeholder:'Type a message...', oninput:(e)=>msg=e.target.value, onkeydown:(e)=>{ if(e.key==='Enter' && msg.trim()){ onSend(msg); msg=''; e.target.value=''; } } }),
      h('button', { class:'primary', onclick:()=>{ if(msg.trim()){ onSend(msg); msg=''; const inp=document.activeElement; if(inp && inp.tagName==='INPUT') inp.value=''; } } }, 'Send')
    )
  );
}

export function HUD({lives, score, time, fps, powers, paused, onPauseToggle, onRestart}){
  return h('div', { class:'hud col' },
    h('div', { class:'row' }, h('div', {}, 'Lives'), h('div', { class:'badge' }, String(lives))),
    h('div', { class:'row' }, h('div', {}, 'Score'), h('div', { class:'badge' }, String(score))),
    h('div', { class:'row' }, h('div', {}, 'Time'), h('div', { class:'badge' }, time)),
    h('div', { class:'row' }, h('div', {}, 'Powers'), h('div', {},
      h('span', { class:'power bombs', title:'Bombs '+powers.bombs }),
      h('span', { class:'power range', title:'Range '+powers.range }),
      h('span', { class:'power speed', title:'Speed '+powers.speed })
    )),
    h('div', { class:'row' },
      Button({label: paused?'Continue':'Pause', onclick:onPauseToggle}),
      Button({label: 'Restart', onclick:onRestart, kind:'danger'})
    )
  );
}

export function Grid({rows, cols, cells, players, bombs, flames, powerups=[]}){
  const t0 = performance.now();
  const style = { '--rows': rows, '--cols': cols };
  const gridChildren = getStaticCellNodes(rows, cols, cells);
  // overlay players, bombs, flames as absolutely positioned
  const overlays = [];
  // Optimize flame collision check - create Set for O(1) lookups instead of O(n) for each player
  const flameSet = new Set();
  for (let i = 0; i < flames.length; i++) {
    flameSet.add(`${flames[i].r},${flames[i].c}`);
  }
  const t1 = performance.now();
  if (t1 - t0 > 1) console.log(`[GRID SETUP] ${(t1-t0).toFixed(2)}ms`);
  players.filter(p=>!p.dead).forEach(p=>{
    // Player body
    const moving = !(Number.isInteger(p.r) && Number.isInteger(p.c));
    const pr = Math.round(p.r), pc = Math.round(p.c);
    const onFlame = flameSet.has(`${pr},${pc}`);
    const dirCls = p.dir ? (' dir-'+p.dir) : '';
    const species = ['species-crystal','species-jelly','species-cyber','species-ancient'][((p.id-1)%4+4)%4];
    const cls = 'player '+species+' p'+p.id + dirCls + (moving ? ' moving' : '') + (onFlame ? ' hurt' : '');
    // Use string for style to enable efficient comparison in virtual DOM
    const playerStyle = `transform:translate(calc(var(--tile) * ${p.c}), calc(var(--tile) * ${p.r}))`;
    overlays.push(h('div', { class: cls, style: playerStyle },
      // bioluminescent aura
      h('div', { class:'aura' }),
      // legs overlay for walking animation
      h('div', { class:'legs' }),
      // eyes overlay for visible eyes and blinking
      h('div', { class:'eyes' })
    ));
    // Player name label
    const label = (typeof p.nick === 'string' && p.nick) ? p.nick : ('P'+p.id);
    const nameStyle = `transform:translate(calc(var(--tile) * ${p.c}), calc(var(--tile) * ${p.r} - var(--tile) * 0.3))`;
    overlays.push(h('div', { class:'name p'+p.id, style: nameStyle }, label));
  });
  bombs.forEach(b=>{
    overlays.push(h('div', {
      class:'bomb',
      style:`transform:translate(calc(var(--tile) * ${b.c}), calc(var(--tile) * ${b.r}));width:var(--tile);height:var(--tile)`
    },
      h('div', { class:'wrap' },
        h('div', { class:'body' }),
        h('div', { class:'cap' }),
        h('div', { class:'shine' }),
        h('div', { class:'fuse' }),
        h('div', { class:'spark' })
      )
    ));
  });
  flames.forEach(f=>{
    overlays.push(h('div', {
      class:'flame',
      style:`transform:translate(calc(var(--tile) * ${f.c}), calc(var(--tile) * ${f.r}));width:var(--tile);height:var(--tile)`
    }));
  });
  powerups.forEach(u=>{
    overlays.push(h('div', {
      class:'powerup kind-'+u.kind,
      style:`transform:translate(calc(var(--tile) * ${u.c}), calc(var(--tile) * ${u.r}));width:var(--tile);height:var(--tile)`
    },
      h('div', { class:'icon' })
    ));
  });
  const t2 = performance.now();
  if (t2 - t0 > 2) console.log(`[GRID TOTAL] ${(t2-t0).toFixed(2)}ms (${players.length}p, ${bombs.length}b, ${flames.length}f, ${powerups.length}pu)`);

  return h('div', { class:'grid', style }, gridChildren.concat(overlays));
}

export function PausedOverlay(){
  return h('div', { class:'paused-overlay' },
    h('div', { class:'paused-content' },
      h('h2', {}, 'PAUSED'),
      h('p', {}, 'Press ESC to continue')
    )
  );
}

export function GameOverOverlay({ title='GAME OVER', message='You have no lives left!', onRestart }) {
  return h('div', { class:'game-over-overlay' },
    h('div', { class:'game-over-content' },
      h('h2', {}, title),
      h('p', {}, message),
      h('div', { class:'button-row' },
        Button({ label: 'Back to Lobby', onclick: onRestart })
      )
    )
  );
}
