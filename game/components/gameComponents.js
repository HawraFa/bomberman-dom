// Game grid components
import { h } from '../mf.js';
import { getStaticCellNodes } from './gridUtils.js';

export function Grid({rows, cols, cells, players, bombs, flames, powerups=[]}){
  const style = { '--rows': rows, '--cols': cols };
  const gridChildren = getStaticCellNodes(rows, cols, cells);

  const overlays = [];

  const flameSet = new Set();
  const flamesLen = flames.length;
  for (let i = 0; i < flamesLen; i++) {
    flameSet.add(`${flames[i].r},${flames[i].c}`);
  }

  const playersLen = players.length;

for (let i = 0; i < playersLen; i++) {
  const p = players[i];

  if (p.dead && !p.ghost) continue;

  const moving = !(Number.isInteger(p.r) && Number.isInteger(p.c));
  const pr = Math.round(p.r), pc = Math.round(p.c);
  const onFlame = flameSet.has(`${pr},${pc}`);
  const dirCls = p.dir ? (' dir-'+p.dir) : '';
  const species = ['species-crystal','species-jelly','species-cyber','species-ancient'][((p.id-1)%4+4)%4];
  const ghostCls = p.ghost ? ' ghost' : '';
  const cls = 'player '+species+' p'+p.id + dirCls + (moving ? ' moving' : '') + (onFlame ? ' hurt' : '') + ghostCls;

  const playerStyle = `transform:translate3d(calc(var(--tile) * ${p.c}), calc(var(--tile) * ${p.r}), 0)`;

  const playerElement = h('div', { class: cls, style: playerStyle });

  const label = (typeof p.nick === 'string' && p.nick) ? p.nick : ('P'+p.id);
  const ghostLabel = p.ghost ? ' 👻' : '';

  // IMPORTANT: Position this relative to the player element, not the grid
  const nameLabel = h('div', {
    class: 'name p' + p.id,

    style: `position: absolute; top: -30px; left: 50%; transform: translateX(-50%);`
  }, label + ghostLabel);

  playerElement.children.push(nameLabel);

  overlays.push(playerElement);
}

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
  }));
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
