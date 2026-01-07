// Input loop and keyboard handling
import { INPUT } from '../gameLogic.js';

export function createInputLoop(store, keyboard, fpsm, send) {
  let lastFrameTime = 0;
  let lastSentInput = { up:false, down:false, left:false, right:false, bomb:false };

  function inputsEqual(a, b){
    return a.up===b.up && a.down===b.down && a.left===b.left && a.right===b.right && a.bomb===b.bomb;
  }

  function frame(ts){
    if (!lastFrameTime) lastFrameTime = ts;
    const deltaTime = ts - lastFrameTime;
    lastFrameTime = ts;
    const st = store.getState();

    if (st.ws && location.hash==="#/game"){
      const input = {
        up: keyboard.isDown(INPUT.up) || keyboard.isDown('w'),
        down: keyboard.isDown(INPUT.down) || keyboard.isDown('s'),
        left: keyboard.isDown(INPUT.left) || keyboard.isDown('a'),
        right: keyboard.isDown(INPUT.right) || keyboard.isDown('d'),
        bomb: keyboard.isDown(INPUT.bomb)
      };
      if (!inputsEqual(input, lastSentInput)){
        send(st.ws, { type:'input', input });
        lastSentInput = input;
      }
    }

    fpsm.tick();
    requestAnimationFrame(frame);
  }

  return { start: () => requestAnimationFrame(frame) };
}
