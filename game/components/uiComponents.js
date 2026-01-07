// UI components
import { h } from '../mf.js';
import { Button } from './formComponents.js';

export function Chat({log, onSend, yourId}){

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

  const rankedPlayers = players && Array.isArray(players) ?
    players.slice().sort((a, b) => (b.score || 0) - (a.score || 0)) : [];

  return h('div', { class:'hud col' },
    isGhost ? h('div', { class:'row ghost-status' },
      h('div', { class:'ghost-badge' }, '👻 GHOST MODE')
    ) : null,
    h('div', { class:'row' }, h('div', {}, 'Lives'), h('div', { class:'badge' }, String(lives))),
    h('div', { class:'row' }, h('div', {}, 'Score'), h('div', { class:'badge' }, String(score))),
    h('div', { class:'row' }, h('div', {}, 'Time'), h('div', { class:'badge' }, time)),

    h('div', { class:'row' }, h('div', {}, 'Powers'), h('div', {},
      h('span', { class:'power bombs', title: bombTitle }),
      h('span', { class:'power range', title: rangeTitle }),
      h('span', { class:'power speed', title: speedTitle })
    )),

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
