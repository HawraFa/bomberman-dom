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

export function TextInput({label, value, onInput, onKeyDown, placeholder, id, name, maxlength}){
  const generatedId = id || (label ? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}` : undefined);
  const inputProps = {
    id: generatedId,
    name: name || generatedId,
    value,
    placeholder: placeholder||'',
    oninput: (e)=>onInput && onInput(e.target.value),
    onkeydown: (e)=>onKeyDown && onKeyDown(e)
  };
  if (maxlength) {
    inputProps.maxlength = maxlength;
  }
  return h('div', { class:"col" },
    label ? h('label', { for: generatedId }, label) : null,
    h('input', inputProps)
  );
}

export function Button({label, onclick, kind='primary', disabled=false}){
  return h('button', { class: kind, onclick, disabled: disabled?true:null }, label);
}

export function Chat({log, onSend, yourId}){
  // PERFORMANCE: Use for loop instead of map to reduce GC pressure
  const messages = [];
  const logLen = log.length;
  for (let i = 0; i < logLen; i++) {
    const m = log[i];
    const isMe = yourId != null && m.id != null && m.id === yourId;
    const name = isMe ? `${m.nick} (me)` : m.nick;
    const rowCls = 'msg' + (isMe ? ' me' : '');
    messages.push(h('div', { class: rowCls },
      h('div', { class:'msg-content' },
        h('span', { class:'small' }, `[${m.ts}] `),
        h('b', {}, name+': '),
        h('span', {}, m.text)
      )
    ));
  }
  return h('div', { class:'col chat', style:{width:'100%'} },
    h('div', { class:'chat-log', id:'chat-log' }, messages),
    h('div', { class:'chat-input' },
      h('input', {
        id:'chat-message',
        name:'chat-message',
        placeholder:'Type a message...',
        maxlength:200,
        onkeydown:(e)=>{
          if(e.key==='Enter' && e.target.value.trim()){
            onSend(e.target.value);
            e.target.value='';
          }
        }
      }),
      h('button', {
        class:'primary',
        onclick:()=>{
          const inp = document.getElementById('chat-message');
          if(inp && inp.value.trim()){
            onSend(inp.value);
            inp.value='';
          }
        }
      }, 'Send')
    )
  );
}

export function HUD({lives, score, time, fps, powers, powerTimers, powerActive, onLeave, isGhost, players, yourId}){
  powerTimers = powerTimers || { bombs:0, range:0, speed:0 };
  powerActive = powerActive || { bombs:0, range:0, speed:0 };
  const bombTitle = 'Bombs ' + powers.bombs + (powerActive.bombs ? (' (+' + powerActive.bombs + ')') : '');
  const rangeTitle = 'Range ' + powers.range + (powerActive.range ? (' (+' + powerActive.range + ')') : '');
  const speedTitle = 'Speed ' + powers.speed + (powerActive.speed ? (' (+' + powerActive.speed + ')') : '');

  // Score ranking: sort players by score (descending)
  const rankedPlayers = players && Array.isArray(players) ?
    players.slice().sort((a, b) => (b.score || 0) - (a.score || 0)) : [];

  return h('div', { class:'hud col' },
    isGhost ? h('div', { class:'row ghost-status' },
      h('div', { class:'ghost-badge' }, '👻 GHOST MODE')
    ) : null,
    h('div', { class:'row' }, h('div', {}, 'Lives'), h('div', { class:'badge' }, String(lives))),
    h('div', { class:'row' }, h('div', {}, 'Score'), h('div', { class:'badge' }, String(score))),
    h('div', { class:'row' }, h('div', {}, 'Time'), h('div', { class:'badge' }, time)),
    // Powers summary (icons)
    h('div', { class:'row' }, h('div', {}, 'Powers'), h('div', {},
      h('span', { class:'power bombs', title: bombTitle }),
      h('span', { class:'power range', title: rangeTitle }),
      h('span', { class:'power speed', title: speedTitle })
    )),
    // Labeled timers shown as rows underneath for better visibility
    powerTimers.bombs > 0 ? h('div', { class:'row power-timer-row' },
      h('div', { class:'power-timer-left' }, h('span', { class:'power bombs small' }), h('div', { class:'power-timer-label' }, 'Bombs power up')),
      h('div', { class:'badge power-timer-value' }, Math.ceil(powerTimers.bombs/1000) + 's')
    ) : null,
    powerTimers.range > 0 ? h('div', { class:'row power-timer-row' },
      h('div', { class:'power-timer-left' }, h('span', { class:'power range small' }), h('div', { class:'power-timer-label' }, 'Flame power up')),
      h('div', { class:'badge power-timer-value' }, Math.ceil(powerTimers.range/1000) + 's')
    ) : null,
    powerTimers.speed > 0 ? h('div', { class:'row power-timer-row' },
      h('div', { class:'power-timer-left' }, h('span', { class:'power speed small' }), h('div', { class:'power-timer-label' }, 'Speed power up')),
      h('div', { class:'badge power-timer-value' }, Math.ceil(powerTimers.speed/1000) + 's')
    ) : null,
    // Score Ranking section - improved design
    rankedPlayers.length > 0 ? h('div', { class:'score-ranking' },
      h('div', { class:'ranking-header' }, 'Score Ranking'),
      h('div', { class:'ranking-list' },
        ...rankedPlayers.map((p, idx) => {
          const isYou = yourId && p.id === yourId;
          const rowClass = 'ranking-row' + (isYou ? ' you' : '') + (idx < 3 ? ' top-3' : '');
          return h('div', { class: rowClass },
            h('div', { class:'rank-player' },
              h('div', { class:'rank-name' }, p.nick || ('P' + p.id)),
              isYou ? h('span', { class:'you-indicator' }, '(you)') : null
            ),
            h('div', { class:'rank-score' }, String(p.score || 0))
          );
        })
      )
    ) : null,
    h('div', { class:'row' },
      Button({label: 'Leave', onclick:onLeave, kind:'danger'})
    )
  );
}

export function Grid({rows, cols, cells, players, bombs, flames, powerups=[]}){
  const style = { '--rows': rows, '--cols': cols };
  const gridChildren = getStaticCellNodes(rows, cols, cells);
  // overlay players, bombs, flames as absolutely positioned
  const overlays = [];
  // Optimize flame collision check - create Set for O(1) lookups instead of O(n) for each player
  const flameSet = new Set();
  const flamesLen = flames.length;
  for (let i = 0; i < flamesLen; i++) {
    flameSet.add(`${flames[i].r},${flames[i].c}`);
  }

  // PERFORMANCE: Use for loops instead of filter+forEach to reduce GC pressure
  const playersLen = players.length;
  for (let i = 0; i < playersLen; i++) {
    const p = players[i];
    // Skip dead players UNLESS they are ghosts (ghosts can still move and be seen)
    if (p.dead && !p.ghost) continue;

    // Player body
    const moving = !(Number.isInteger(p.r) && Number.isInteger(p.c));
    const pr = Math.round(p.r), pc = Math.round(p.c);
    const onFlame = flameSet.has(`${pr},${pc}`);
    const dirCls = p.dir ? (' dir-'+p.dir) : '';
    const species = ['species-crystal','species-jelly','species-cyber','species-ancient'][((p.id-1)%4+4)%4];
    const ghostCls = p.ghost ? ' ghost' : '';
    const cls = 'player '+species+' p'+p.id + dirCls + (moving ? ' moving' : '') + (onFlame ? ' hurt' : '') + ghostCls;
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
    const ghostLabel = p.ghost ? ' 👻' : '';
    const nameStyle = `transform:translate(calc(var(--tile) * ${p.c}), calc(var(--tile) * ${p.r} - var(--tile) * 0.3))`;
    overlays.push(h('div', { class:'name p'+p.id, style: nameStyle }, label + ghostLabel));
  }

  // PERFORMANCE: Pre-allocate array size hint
  const bombsLen = bombs.length;
  for (let i = 0; i < bombsLen; i++) {
    const b = bombs[i];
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
  }

  for (let i = 0; i < flamesLen; i++) {
    const f = flames[i];
    overlays.push(h('div', {
      class:'flame',
      style:`transform:translate(calc(var(--tile) * ${f.c}), calc(var(--tile) * ${f.r}));width:var(--tile);height:var(--tile)`
    },
      h('div', { class:'flame-glow' }),
      h('div', { class:'flame-core' }),
      h('div', { class:'flame-sparks' })
    ));
  }

  const powerupsLen = powerups.length;
  for (let i = 0; i < powerupsLen; i++) {
    const u = powerups[i];
    overlays.push(h('div', {
      class:'powerup kind-'+u.kind,
      style:`transform:translate(calc(var(--tile) * ${u.c}), calc(var(--tile) * ${u.r}));width:var(--tile);height:var(--tile)`
    },
      h('div', { class:'icon' })
    ));
  }

  return h('div', { class:'grid', style }, gridChildren.concat(overlays));
}

export function GameOverOverlay({ title='GAME OVER', message='You have no lives left!', onRestart }) {
  return h('div', { class:'game-over-overlay', key:'game-over-overlay-singleton' },
    h('div', { class:'game-over-content', key:'game-over-content-singleton' },
      h('h2', { key:'game-over-title' }, title),
      h('p', { key:'game-over-message' }, message),
      h('div', { class:'button-row', key:'game-over-button-row' },
        Button({ label: 'Back to Lobby', onclick: onRestart })
      )
    )
  );
}

export function LeaveConfirmOverlay({ onConfirm, onCancel }) {
  return h('div', { class:'game-over-overlay' },
    h('div', { class:'game-over-content' },
      h('h2', {}, 'Leave Game?'),
      h('p', {}, 'Are you sure you want to leave the game?'),
      h('div', { class:'button-row' },
        Button({ label: 'Cancel', onclick: onCancel, kind: 'primary' }),
        Button({ label: 'Leave', onclick: onConfirm, kind: 'danger' })
      )
    )
  );
}
