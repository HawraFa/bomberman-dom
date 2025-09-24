// Centralized configuration for server and game
const PORT = Number(process.env.PORT) || 3009;
const LR_PORT = Number(process.env.LR_PORT) || 35730;
const ENABLE_LR = String(process.env.ENABLE_LR || 'true').toLowerCase() !== 'false';

const CONFIG = Object.freeze({
  // Standard Bomberman board: 11 rows (height) x 13 cols (width)
  rows: 11, cols: 13, maxPlayers: 4, baseSpeed: 4, // tiles/s (legacy)
  // How many discrete tile steps to attempt per tick when a direction is held
  moveStepsPerTick: 2,
  bombFuseMs: 2000, flameMs: 500, tickRate: 60, snapshotRate: 10
});

module.exports = { PORT, LR_PORT, ENABLE_LR, CONFIG };
