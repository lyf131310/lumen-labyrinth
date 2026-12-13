// Lumen Labyrinth — screenshot states.
// ?shot=start|play|echo|end&seed=N puts the game into a fixed, readable
// moment for its screenshots: the title over a fresh maze, a run already
// under way with the map half filled, an echo pulse lighting the whole
// maze, and the level-clear screen. Every state is the game itself, drawn
// by its own code, never a mock-up.

import { bfsPath, TILE_EXIT } from './maze.js';

function revealPath(game, upto) {
  // Reveal the explored cells along the solution path up to `upto` tiles,
  // as if the player had walked that far.
  const path = game.maze.path;
  const n = Math.min(upto, path.length);
  for (let i = 0; i < n; i++) {
    game.revealAround(path[i].x, path[i].y);
  }
  return path[Math.max(0, n - 1)];
}

export function applyShot(game, shot, seed) {
  if (seed !== null && !Number.isNaN(seed)) game.seed = seed >>> 0;
  game.newLevel(1);
  game.state = 'playing';
  game.hideOverlays();

  if (shot === 'start') {
    game.state = 'title';
    game.showOverlay('titleOverlay');
    return;
  }

  if (shot === 'play') {
    // Near the end of the run: the golden gate glowing in torchlight, the
    // map mostly filled, a few crystals in hand, one key found.
    const path = game.maze.path;
    const stop = path[Math.max(0, path.length - 5)];
    revealPath(game, Math.max(0, path.length - 5));
    game.player.x = stop.x;
    game.player.y = stop.y;
    game.player.px = stop.x;
    game.player.py = stop.y;
    game.revealAround(stop.x, stop.y);
    game.timeMs = 72000;
    game.steps = 96;
    game.started = true;
    game.crystalsGot = 4;
    game.score = 400;
    game.keysHeld = 1;
    game.echoCharges = 1;
    // Spend the collected crystals/keys so the counters agree with the map.
    let taken = 0;
    for (const c of [...game.crystalsLeft]) {
      if (taken >= 4) break;
      if (game.explored[Number(c.split(',')[1]) * game.maze.w + Number(c.split(',')[0])]) {
        game.crystalsLeft.delete(c);
        taken++;
      }
    }
    game.updateHud();
    return;
  }

  if (shot === 'echo') {
    // The echo pulse, mid-flight: the whole maze lit at once.
    const stop = revealPath(game, Math.floor(game.maze.path.length * 0.45));
    game.player.x = stop.x;
    game.player.y = stop.y;
    game.player.px = stop.x;
    game.player.py = stop.y;
    game.timeMs = 31200;
    game.steps = 41;
    game.started = true;
    game.crystalsGot = 2;
    game.score = 200;
    game.echoCharges = 2;
    game.pulseT = 1.7;
    for (let i = 0; i < game.explored.length; i++) game.explored[i] = 1;
    game.exploredCount = game.explored.length;
    game.updateHud();
    return;
  }

  if (shot === 'end') {
    // Level clear: the gate reached, the win screen up with its stars.
    const exit = game.maze.exit;
    game.player.x = exit.x;
    game.player.y = exit.y;
    game.player.px = exit.x;
    game.player.py = exit.y;
    revealPath(game, game.maze.path.length);
    game.timeMs = 68400;
    game.steps = 87;
    game.started = true;
    game.crystalsGot = 5;
    game.score = 500;
    game.keysHeld = 0;
    game.echoCharges = 1;
    game.crystalsLeft.clear();
    game.keysLeft.clear();
    game.levelClear();
    return;
  }

  void bfsPath;
  void TILE_EXIT;
}
