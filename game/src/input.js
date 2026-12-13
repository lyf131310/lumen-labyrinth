// Lumen Labyrinth — keyboard and mouse input.
// Arrows / WASD step tile by tile; clicking a floor tile walks there along
// the shortest route (breadth-first search); Space fires an echo pulse.

import { bfsPath, TILE_WALL, TILE_DOOR } from './maze.js';

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

export function attachInput(game, canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat && KEY_DIRS[event.code]) {
      // Holding a key keeps walking: let the held direction queue again.
    }
    game.onKey(event);
  });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    game.onCanvasClick(px, py);
  });
}

export function dirForKey(code) {
  return KEY_DIRS[code] || null;
}

// Walkable tiles for click-to-move: floors, the exit, and doors the player
// already holds a key for.
export function walkable(game, x, y) {
  const maze = game.maze;
  if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) return false;
  const tile = maze.grid[y * maze.w + x];
  if (tile === TILE_WALL) return false;
  if (tile === TILE_DOOR) return game.keysHeld > 0 || game.doorOpen.has(`${x},${y}`);
  return true;
}

// Shortest walkable route from the player to (tx, ty), or null.
export function routeTo(game, tx, ty) {
  const maze = game.maze;
  const blocked = new Set();
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!walkable(game, x, y)) blocked.add(`${x},${y}`);
    }
  }
  const path = bfsPath(maze.grid, maze.w, maze.h, game.player.x, game.player.y, tx, ty, blocked);
  if (!path || path.length < 2) return null;
  return path.slice(1);
}
