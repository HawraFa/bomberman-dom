/* Node server: static hosting + WebSocket lobby/chat/game */
const path = require('path');
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const connectLivereload = require('connect-livereload');
const { PORT, LR_PORT, ENABLE_LR, CONFIG } = require('./config');
const { startHttpServer } = require('./httpStart');
const { startLiveReload } = require('./liveReload');
const { state, now } = require('./gameState');
const { resetLobbyTimers, tickLobby } = require('./lobbyLogic');
const { startGame, tickGame } = require('./gameLoop');
const { send, setupWebSocketHandlers } = require('./wsHandlers');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws' });

app.use(connectLivereload({ port: LR_PORT }));

app.use(express.static(path.join(__dirname, '..')));
app.get('/favicon.ico', (_req, res)=>{
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='#0ea5e9'/><circle cx='32' cy='32' r='18' fill='#fde047'/></svg>";
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type('image/svg+xml').send(svg);
});

function broadcast(obj){ const msg = JSON.stringify(obj); wss.clients.forEach(c=>{ if(c.readyState===1) c.send(msg); }); }

setupWebSocketHandlers(wss, broadcast);

let lastTick = Date.now();
setInterval(()=>{
  const t = Date.now(); const dt = t - lastTick; lastTick = t;
  tickLobby(broadcast, ()=>startGame(broadcast));
  if (state.game) tickGame(dt, wss, send);
}, Math.round(1000/CONFIG.tickRate));

resetLobbyTimers(broadcast);

startHttpServer(server, PORT).then(()=>{
  startLiveReload({ LR_PORT, ENABLE_LR, rootDir: path.join(__dirname, '..') });
}).catch((err)=>{
  console.error('Failed to start server:', err);
});
