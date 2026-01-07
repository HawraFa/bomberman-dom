# Bomberman DOM (Mini-Framework + Multiplayer Chat)

A Bomberman-like DOM-only game using a custom mini framework (virtual DOM, router, store, event bus). Multiplayer lobby with WebSocket chat and an authoritative server. No Canvas or WebGL.

## Features

- 2–4 players lobby with counter and timers
- Start logic: 4 players OR 2+ players after 20s -> 10s countdown -> start
- Real-time chat via WebSockets
- DOM-only grid, requestAnimationFrame loop, minimal paints/layers
- Players (3 lives), bombs, flames, destructible blocks, random power-ups (bombs/range/speed)
- Pause/Restart, HUD with FPS, time, lives, score placeholder

## Project Structure

- `index.html` — App entry, mounts `#app`
- `framework/` — Custom framework
  - `index.js` — `h()`, renderer, router, store, bus
  - `README.md` — Framework docs and examples
- `game/` — Client code
  - `app.js` — App bootstrap
  - `components.js` — Component exports
  - `styles.css` — Style imports
  - `utils.js` — RNG, grid generator, keyboard, FPS meter
  - `gameLogic.js` — Client constants and helpers
  - `app/` — App modules
    - `init.js` — App initialization
    - `websocket.js` — WebSocket connection and message handling
    - `gameHandlers.js` — Game action handlers
    - `views.js` — View components
    - `gameOverlay.js` — Game over overlay handler
    - `inputLoop.js` — Input loop and keyboard handling
    - `router.js` — Router setup
    - `renderer.js` — Render scheduling
  - `components/` — UI component modules
    - `formComponents.js` — Form components
    - `uiComponents.js` — UI components
    - `gameComponents.js` — Game grid components
    - `overlayComponents.js` — Overlay components
    - `gridUtils.js` — Grid utilities
  - `styles/` — CSS modules
    - `base.css` — Variables, resets, layout
    - `lobby.css` — Lobby and chat
    - `grid.css` — Grid, cells, floors, walls, blocks
    - `player.css` — Player sprites and variations
    - `bomb.css` — Bomb styling and animations
    - `flame.css` — Flame effects
    - `powerup.css` — Power-up pickups
    - `labels.css` — Player name labels
    - `hud.css` — HUD, badges, rankings
    - `overlays.css` — Game overlays and toasts
    - `optimizations.css` — Paint optimization
    - `responsive.css` — Responsive tile sizing
- `server/` — Node.js server
  - `server.js` — Main server bootstrap
  - `gameState.js` — Game state and constants
  - `lobbyLogic.js` — Lobby phases and timers
  - `gridUtils.js` — Grid generation and collision
  - `gameLoop.js` — Game tick logic
  - `bombLogic.js` — Bomb explosions and powerups
  - `snapshotBuilder.js` — Snapshot building and broadcasting
  - `wsHandlers.js` — WebSocket handlers
  - `ghostLogic.js` — Ghost mechanics
  - `config.js` — Server configuration
  - `httpStart.js` — HTTP server startup
  - `liveReload.js` — Live reload setup
- `package.json` — Dependencies and scripts

## Requirements

- Node.js 18+

## Install & Run

```bash
npm install
npm run dev
```

Then open:

- http://localhost:8000

Open multiple browser windows (or private windows) to simulate multiple players.

## Controls

- Arrow keys or WASD to move
- Space to place a bomb
- Esc/Buttons to pause/restart via HUD (Pause/Restart buttons)

## Performance Notes

- Game runs at 60 FPS tick with a separate snapshot broadcast at 10 Hz.
- Client interpolates between snapshots for smoothness and uses minimal DOM updates.
- Players/bombs/flames are absolutely positioned overlays to avoid heavy reflow.

## Notes & Limitations

- Server is authoritative: applies inputs, manages bombs/flames and power-ups, and broadcasts snapshots.
- Power-ups: randomly drop when blocks are destroyed and grant to the player stepping on the tile (simple proximity grant).
- Score is placeholder; extend for kills/block destruction.
- This implementation focuses on correctness, performance, and code clarity without external frameworks.

## Done By 
- Maryam Ali 
- Hawra fadhel
- Khaireya Hussain
- Alya Hasan