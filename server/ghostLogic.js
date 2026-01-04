// Ghost-related game logic
// Handles ghost transformations, flame damage, and revival mechanics

/**
 * Transforms a player into a ghost when they run out of lives
 * @param {Object} player - The player object
 * @param {number} currentTime - Current game timestamp
 * @param {Set} newGhostsThisTick - Set to track newly created ghosts this tick
 */
function transformPlayerToGhost(player, currentTime, newGhostsThisTick) {
  player.dead = false;
  player.ghost = true;
  player.lives = 0;
  // Give ghost 600ms immunity so flames (which last 500ms) can expire
  player.invUntil = currentTime + 600;
  // Track this ghost was created this tick
  newGhostsThisTick.add(player.id);
}

/**
 * Handles ghost flame damage - ghosts die PERMANENTLY when hit by flames
 * @param {Object} game - The game state
 * @param {Set} flamePositions - Set of flame positions for O(1) lookups
 * @param {Set} newGhostsThisTick - Set of player IDs that just became ghosts this tick
 * @param {number} currentTime - Current game timestamp
 * @param {Object} state - Server state (for sessions)
 * @param {Object} wss - WebSocket server
 * @param {Function} send - Function to send messages to clients
 */
function handleGhostFlameDamage(game, flamePositions, newGhostsThisTick, currentTime, state, wss, send) {
  const playersCount = game.players.length;

  for (let i = 0; i < playersCount; i++) {
    const p = game.players[i];
    if (!p.ghost || p.dead) continue; // Only check living ghosts
    if (newGhostsThisTick && newGhostsThisTick.has(p.id)) continue; // Skip newly created ghosts
    if (currentTime < p.invUntil) continue; // Skip if still immune

    const playerRow = Math.floor(p.r);
    const playerCol = Math.floor(p.c);
    const onFlame = flamePositions.has(`${playerRow},${playerCol}`);

    if (onFlame){
      // Ghost dies PERMANENTLY - no revival possible
      p.dead = true;
      p.ghost = false;
      p.lives = 0;

      // PERFORMANCE: Find player's WebSocket directly without creating arrays
      // Build a reverse map from player id to sid (cached in session)
      let playerSid = null;
      for (const [sid, session] of state.sessions.entries()) {
        if (session.id === p.id) {
          playerSid = sid;
          break;
        }
      }

      // Send "you lost" message directly to this player's WebSocket
      if (playerSid) {
        for (const ws of wss.clients) {
          const sid = state.wsToSid.get(ws);
          if (sid === playerSid && ws.readyState === 1) {
            send(ws, { type: 'game_over', winner: null, youLost: true });
            break; // Found the player, no need to check other clients
          }
        }
      }
    }
  }
}

/**
 * Handles ghost collision with alive players - ghosts can revive by touching alive players
 * @param {Object} game - The game state
 * @param {number} currentTime - Current game timestamp
 */
function handleGhostRevival(game, currentTime) {
  const playersLen = game.players.length;

  for (let i = 0; i < playersLen; i++) {
    const ghost = game.players[i];
    // Skip if not a living ghost
    if (ghost.dead || !ghost.ghost) continue;

    const ghostRow = Math.floor(ghost.r);
    const ghostCol = Math.floor(ghost.c);

    // Check collision with all alive non-ghost players
    for (let j = 0; j < playersLen; j++) {
      if (i === j) continue; // Skip self
      const alive = game.players[j];
      // Skip if not a living non-ghost player
      if (alive.dead || alive.ghost) continue;

      const aliveRow = Math.floor(alive.r);
      const aliveCol = Math.floor(alive.c);

      // Check if ghost and alive player are on the same grid cell
      if (ghostRow === aliveRow && ghostCol === aliveCol){
        // Only process collision if alive player can lose a life (not invincible)
        if (currentTime >= alive.invUntil) {
          // Revive the ghost
          ghost.ghost = false;
          ghost.dead = false;
          ghost.lives = 1;
          ghost.invUntil = currentTime + 2000; // 2s invincibility after revival

          // The alive player loses 1 life for touching the ghost
          alive.lives -= 1;
          alive.invUntil = currentTime + 1000; // 1s invincibility
          if (alive.lives <= 0){
            // Turn into ghost instead of dying
            alive.dead = false;
            alive.ghost = true;
            alive.lives = 0;
            // Give the new ghost immunity so they don't die immediately from flames
            alive.invUntil = currentTime + 600;
          }
          break; // Ghost already revived, stop checking other players
        }
      }
    }
  }
}

module.exports = {
  transformPlayerToGhost,
  handleGhostFlameDamage,
  handleGhostRevival
};
