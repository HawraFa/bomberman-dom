/* Game state management */

const CELL = { WALL:'wall', BLOCK:'block', FLOOR:'floor' };
const DIRECTIONS = [
  { key:'up', dr:-1, dc:0, dir:'up' },
  { key:'down', dr:1, dc:0, dir:'down' },
  { key:'left', dr:0, dc:-1, dir:'left' },
  { key:'right', dr:0, dc:1, dir:'right' }
];

const GATE_WINDOW_MS = 20000;
const COUNTDOWN_MS = 10000;

const state = {
  lobby: { status:'waiting', count:0, max:4, countdown:0, gateStartAt:0, gateEndAt:0, hardStartAt:0, readyCount:0, minRequired:0 },
  game: null,
  nextPlayerId: 1,
  sessions: new Map(),
  wsToSid: new Map(),
  pendingCleanup: new Map(),
  chat: [],
};

function now(){ return Date.now(); }
function makeSid(){ return Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2); }

module.exports = {
  CELL,
  DIRECTIONS,
  GATE_WINDOW_MS,
  COUNTDOWN_MS,
  state,
  now,
  makeSid
};
