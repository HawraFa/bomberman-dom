// UI components using the mini framework (MF.h)
(function(global){
  const { h } = MF;

  function TextInput({label, value, onInput, onKeyDown, placeholder}){
    return h('div', { class:"col" },
      label ? h('label', {}, label) : null,
      h('input', { value, placeholder: placeholder||'', oninput: (e)=>onInput && onInput(e.target.value), onkeydown: (e)=>onKeyDown && onKeyDown(e) })
    );
  }

  function Button({label, onclick, kind='primary', disabled=false}){
    return h('button', { class: kind, onclick, disabled: disabled?true:null }, label);
  }

  function Chat({log, onSend, yourId}){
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
        h('input', { placeholder:'Type a message...', oninput:(e)=>msg=e.target.value, onkeydown:(e)=>{ if(e.key==='Enter' && msg.trim()){ onSend(msg); msg=''; e.target.value=''; } } }),
        h('button', { class:'primary', onclick:()=>{ if(msg.trim()){ onSend(msg); msg=''; const inp=document.activeElement; if(inp && inp.tagName==='INPUT') inp.value=''; } } }, 'Send')
      )
    );
  }

  function HUD({lives, score, time, fps, powers, paused, onPauseToggle, onRestart}){
    return h('div', { class:'hud col' },
      h('div', { class:'row' }, h('div', {}, 'Lives'), h('div', { class:'badge' }, String(lives))),
      h('div', { class:'row' }, h('div', {}, 'Score'), h('div', { class:'badge' }, String(score))),
      h('div', { class:'row' }, h('div', {}, 'Time'), h('div', { class:'badge' }, time)),
      h('div', { class:'row' }, h('div', {}, 'FPS'), h('div', { class:'badge' }, String(fps))),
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

  function Grid({rows, cols, cells, players, bombs, flames}){
    const style = { '--rows': rows, '--cols': cols };
    const gridChildren = [];
    for (let r=0;r<rows;r++){
      for (let c=0;c<cols;c++){
        const type = cells[r][c].type;
        gridChildren.push(h('div', { class:'cell '+(type), 'data-r':r, 'data-c':c }));
      }
    }
    // overlay players, bombs, flames as absolutely positioned
    const overlays = [];
    players.filter(p=>!p.dead).forEach(p=>{
      // Player body
      overlays.push(h('div', { class: 'player p'+p.id, style: {
        transform: `translate(${p.c*40}px, ${p.r*40}px)`
      }}));
      // Player name label
      const label = (typeof p.nick === 'string' && p.nick) ? p.nick : ('P'+p.id);
      overlays.push(h('div', { class:'name', style: {
        transform: `translate(${p.c*40}px, ${(p.r*40)-12}px)`
      } }, label));
    });
    bombs.forEach(b=>{
      overlays.push(h('div', { class:'bomb', style:{ transform:`translate(${b.c*40}px, ${b.r*40}px)` } }));
    });
    flames.forEach(f=>{
      overlays.push(h('div', { class:'flame', style:{ left:(f.c*40)+'px', top:(f.r*40)+'px', width:'40px', height:'40px' } }));
    });

    return h('div', { class:'grid', style }, gridChildren.concat(overlays));
  }

  function PausedOverlay(){
    return h('div', { class:'paused' }, 'Paused');
  }

  global.Components = { TextInput, Button, Chat, HUD, Grid, PausedOverlay };
})(window);
