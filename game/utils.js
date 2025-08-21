// Utilities: RNG, grid generation, keyboard, and FPS meter
(function(global){
  function rng(seed){
    let s = seed >>> 0;
    return function(){
      // xorshift32
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rnd=Math.random){
    for (let i=arr.length-1;i>0;i--){
      const j = Math.floor(rnd()*(i+1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function createGrid(rows, cols, rnd=Math.random){
    // cell types: 'wall', 'block', 'floor'
    const grid = Array.from({length:rows}, (_,r)=>Array.from({length:cols}, (_,c)=>({type:'floor'})));
    // permanent walls at every other cell starting from (1,1)
    for (let r=0;r<rows;r++){
      for (let c=0;c<cols;c++){
        if (r===0||c===0||r===rows-1||c===cols-1){ grid[r][c].type='wall'; continue; }
        if (r%2===0 && c%2===0) grid[r][c].type='wall';
      }
    }
    // random blocks except near corners (safe zones 2x2 from corners)
    const safe = new Set([
      '1,1','1,2','2,1',
      `${rows-2},${cols-2}`,`${rows-2},${cols-3}`,`${rows-3},${cols-2}`,
      `1,${cols-2}`,`1,${cols-3}`,`2,${cols-2}`,
      `${rows-2},1`,`${rows-3},1`,`${rows-2},2`
    ]);
    for (let r=1;r<rows-1;r++){
      for (let c=1;c<cols-1;c++){
        if (grid[r][c].type==='floor' && !safe.has(`${r},${c}`)){
          if (rnd() < 0.6) grid[r][c].type = 'block';
        }
      }
    }
    return grid;
  }

  // Keyboard manager with smooth controls
  function createKeyboard(target=window){
    const pressed = new Set();
    const listenersDown = new Map();
    const listenersUp = new Map();
    function onDown(e){ pressed.add(e.key); (listenersDown.get(e.key)||[]).forEach(fn=>fn(e)); }
    function onUp(e){ pressed.delete(e.key); (listenersUp.get(e.key)||[]).forEach(fn=>fn(e)); }
    target.addEventListener('keydown', onDown);
    target.addEventListener('keyup', onUp);
    return {
      isDown: (k)=>pressed.has(k),
      destroy(){ target.removeEventListener('keydown', onDown); target.removeEventListener('keyup', onUp); },
      onKeyDown: (k, fn)=>{ const a=listenersDown.get(k)||[]; a.push(fn); listenersDown.set(k,a); return ()=>{ const i=a.indexOf(fn); if(i>-1)a.splice(i,1); }; },
      onKeyUp: (k, fn)=>{ const a=listenersUp.get(k)||[]; a.push(fn); listenersUp.set(k,a); return ()=>{ const i=a.indexOf(fn); if(i>-1)a.splice(i,1); }; }
    };
  }

  // Simple FPS meter
  function createFPSMeter(){
    let last = performance.now();
    let frames = 0;
    let fps = 60;
    return {
      tick(){
        frames++;
        const now = performance.now();
        if (now - last >= 1000){
          fps = Math.round((frames * 1000) / (now - last));
          frames = 0; last = now;
        }
      },
      get(){ return fps; }
    };
  }

  global.Utils = { rng, shuffle, createGrid, createKeyboard, createFPSMeter };
})(window);
