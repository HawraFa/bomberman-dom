// Utilities: RNG, grid generation, keyboard, FPS meter, and audio (ES module)

// Performance measurement utility
export function createPerformanceMonitor(){
  const marks = new Map();

  return {
    start(label){
      marks.set(label, performance.now());
    },
    end(label, warnThreshold = 5){
      const start = marks.get(label);
      if (!start) return 0;
      const duration = performance.now() - start;
      marks.delete(label);

      if (duration > warnThreshold){
        console.warn(`[PERF] ${label}: ${duration.toFixed(2)}ms (threshold: ${warnThreshold}ms)`);
      }
      return duration;
    },
    measure(label, fn){
      const start = performance.now();
      const result = fn();
      const duration = performance.now() - start;
      if (duration > 1){
        console.warn(`[PERF] ${label}: ${duration.toFixed(2)}ms`);
      }
      return result;
    }
  };
}
export function rng(seed){
    let s = seed >>> 0;
    return function(){
      // xorshift32
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
}

  // Minimal WebAudio space-y SFX generator (no external assets)
export function createAudio(){
    let ctx = null;
    let enabled = false;
    let master;
    let musicBus, musicDelay, musicFB;
    let musicInterval = null;
    let padNodes = null; // {o1,o2,padGain,lfo,lfoGain}
    // simple state for throttling repetitive sounds
    const state = { lastStepAt: 0 };
    // Cache noise buffer to avoid regenerating on every explosion (was causing frame drops)
    let cachedNoiseBuffer = null;

    function ensure(){
      if (!ctx){
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = 0.4;
        master.connect(ctx.destination);
        // music chain
        musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
        musicDelay = ctx.createDelay(1.0); musicDelay.delayTime.value = 0.28;
        musicFB = ctx.createGain(); musicFB.gain.value = 0.24;
        musicDelay.connect(musicFB); musicFB.connect(musicDelay); musicDelay.connect(musicBus);
      }
    }

    function init(){
      try{
        ensure();
        if (ctx.state === 'suspended') ctx.resume();
        enabled = true;
      }catch{}
    }

    function env(duration=0.2, gain=0.6){
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      return g;
    }

    function noiseBuffer(){
      // Cache the buffer to avoid expensive regeneration on every explosion
      if (cachedNoiseBuffer) return cachedNoiseBuffer;
      const len = 0.2 * (ctx.sampleRate||44100);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i=0;i<len;i++){ data[i] = (Math.random()*2-1) * (1 - i/len); }
      cachedNoiseBuffer = buffer;
      return buffer;
    }

    function playStep(){
      if (!enabled) return;
      ensure();
      const o = ctx.createOscillator();
      const g = env(0.09, 0.5);
      o.type = 'sine';
      o.frequency.setValueAtTime(240, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.08);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.1);
    }

    function playBombPlace(){
      if (!enabled) return; ensure();
      const o = ctx.createOscillator();
      const g = env(0.2, 0.6);
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.18);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.2);
    }

    function playExplosion(){
      if (!enabled) return; ensure();
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer();
      const bpf = ctx.createBiquadFilter(); bpf.type='bandpass'; bpf.frequency.value=400;
      const g = env(0.5, 0.9);
      src.connect(bpf); bpf.connect(g); g.connect(master);
      src.start(); src.stop(ctx.currentTime + 0.5);
    }

    function playStart(){
      if (!enabled) return; ensure();
      const o = ctx.createOscillator();
      const g = env(0.5, 0.5);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(440, ctx.currentTime);
      o.frequency.linearRampToValueAtTime(660, ctx.currentTime + 0.45);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.5);
    }

    function playLoseLife(){
      if (!enabled) return; ensure();
      const o = ctx.createOscillator();
      const g = env(0.35, 0.5);
      o.type = 'square';
      o.frequency.setValueAtTime(300, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.3);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.35);
    }

    function playTogglePause(paused){
      if (!enabled) return; ensure();
      const o = ctx.createOscillator();
      const g = env(0.12, 0.4);
      o.type = 'sine';
      o.frequency.setValueAtTime(paused? 340 : 220, ctx.currentTime);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.12);
    }

    // --- Procedural music: simple pentatonic arps + ambient pad ---
    function startPad(){
      if (padNodes) return; ensure();
      const padGain = ctx.createGain(); padGain.gain.value = 0.06; padGain.connect(musicBus);
      const o1 = ctx.createOscillator(); o1.type='sawtooth'; o1.frequency.value = 110; // A2
      const o2 = ctx.createOscillator(); o2.type='triangle'; o2.frequency.value = 220; // A3
      // Tremolo LFO
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.2;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.04; // depth
      lfo.connect(lfoGain); lfoGain.connect(padGain.gain);
      o1.connect(padGain); o2.connect(padGain);
      o1.start(); o2.start(); lfo.start();
      padNodes = { o1, o2, padGain, lfo, lfoGain };
    }

    function stopPad(){ if (!padNodes) return; try{ padNodes.o1.stop(); padNodes.o2.stop(); padNodes.lfo.stop(); }catch{} padNodes = null; }

    function schedulePluck(){
      // minor pentatonic degrees relative to A
      const scale = [0, 3, 5, 7, 10];
      const base = 220; // A3
      const n = Math.floor(Math.random()*scale.length);
      const octave = 0 | (Math.random()*2); // 0-1 octave up
      const freq = base * Math.pow(2, (scale[n] + 12*octave)/12);
      const o = ctx.createOscillator(); o.type='sine'; o.frequency.value = freq;
      const g = env(0.35, 0.22);
      // slight vibrato
      const vib = ctx.createOscillator(); vib.frequency.value = 5.5; const vibGain = ctx.createGain(); vibGain.gain.value = 3; vib.connect(vibGain); vibGain.connect(o.frequency);
      o.connect(g); g.connect(musicBus); g.connect(musicDelay);
      o.start(); vib.start(); o.stop(ctx.currentTime + 0.36); vib.stop(ctx.currentTime + 0.36);
    }

    function musicStart(){
      if (!enabled) return; ensure();
      if (!musicInterval){
        startPad();
        musicInterval = setInterval(()=>{ try{ schedulePluck(); }catch{} }, 360);
      }
    }

    function musicStop(){
      if (musicInterval){ clearInterval(musicInterval); musicInterval = null; }
      stopPad();
    }

    function musicDuck(paused){ if (!musicBus) return; musicBus.gain.setTargetAtTime(paused?0.12:0.22, ctx.currentTime, 0.05); }
    function musicVolume(v){ if (!musicBus) return; musicBus.gain.value = Math.max(0, Math.min(1, v)); }

    return {
      init,
      isEnabled: ()=>enabled,
      masterGain: (v)=>{ if (!ctx) ensure(); master.gain.value = v; },
      step: ()=>{
        const now = performance.now();
        if (now - state.lastStepAt > 170){ state.lastStepAt = now; playStep(); }
      },
      bombPlace: playBombPlace,
      explosion: playExplosion,
      start: playStart,
      loseLife: playLoseLife,
      togglePause: playTogglePause,
      musicStart,
      musicStop,
      musicDuck,
      musicVolume,
    };
}

export function shuffle(arr, rnd=Math.random){
    for (let i=arr.length-1;i>0;i--){
      const j = Math.floor(rnd()*(i+1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function createGrid(rows, cols, rnd=Math.random){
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
export function createKeyboard(target=window){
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

  // Advanced FPS meter with frame drop detection
export function createFPSMeter(){
    let last = performance.now();
    let frames = 0;
    let fps = 60;
    let lastFrameTime = performance.now();
    let frameDropCount = 0;
    let maxFrameTime = 0;
    const TARGET_FRAME_TIME = 16.67; // 60 FPS target

    return {
      tick(){
        const now = performance.now();
        const frameTime = now - lastFrameTime;
        lastFrameTime = now;

        // Track frame drops (frames that took longer than 16.67ms)
        if (frameTime > TARGET_FRAME_TIME) {
          frameDropCount++;
          if (frameTime > maxFrameTime) maxFrameTime = frameTime;
        }

        frames++;
        if (now - last >= 1000){
          fps = Math.round((frames * 1000) / (now - last));
          frames = 0;
          last = now;
          frameDropCount = 0;
          maxFrameTime = 0;
        }
      },
      get(){ return fps; }
    };
}
