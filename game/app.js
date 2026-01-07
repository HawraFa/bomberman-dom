// App bootstrap
import { initApp } from './app/init.js';
import { createWebSocketHandler } from './app/websocket.js';
import { createGameHandlers, createLobbyHandlers } from './app/gameHandlers.js';
import { createViews } from './app/views.js';
import { createGameOverlayHandler } from './app/gameOverlay.js';
import { createInputLoop } from './app/inputLoop.js';
import { setupRouter, setupAutoConnect } from './app/router.js';
import { createRenderScheduler, setupRenderSubscriptions } from './app/renderer.js';

const { render, store, audio, keyboard, fpsm, gameOverState } = initApp();

const router = setupRouter(store, audio, gameOverState);

let gameHandlers;
let lobbyHandlers;
let send;

const wsHandler = createWebSocketHandler(store, audio, router, gameOverState, (title, message) => {
  showGameOverOverlayDirect(title, message);
});
const { wsConnect } = wsHandler;
send = wsHandler.send;

gameHandlers = createGameHandlers(store, router, audio, gameOverState, send);
lobbyHandlers = createLobbyHandlers(store, send, router);

const showGameOverOverlayDirect = createGameOverlayHandler(gameOverState, gameHandlers);

const views = createViews(store, router, wsConnect, gameHandlers, lobbyHandlers);

router.routes['/'] = views.Home;
router.routes['/lobby'] = views.Lobby;
router.routes['/game'] = views.Game;
router.routes['/error'] = views.ErrorPage;
router.routes['/internal-error'] = views.InternalError;
router.routes['*'] = () => views.NotFound({ path: router.current() });

function App(){
  const route = router.current();
  const Component = router.match(route);
  return Component();
}

const scheduleRender = createRenderScheduler(render, App);
setupRenderSubscriptions(store, router, scheduleRender);

const inputLoop = createInputLoop(store, keyboard, fpsm, send);
inputLoop.start();

// Global error handling
window.addEventListener('error', (event) => {
  console.error('Unhandled error:', event.error);
  router.navigate('/error');
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
  router.navigate('/error');
});

setupAutoConnect(store, wsConnect);
