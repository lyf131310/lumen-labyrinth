// Lumen Labyrinth — maze generation and level layout.
// A perfect maze (one route between any two floors) grown by recursive
// backtracker, then dressed: a golden exit at the far end, locked doors on
// the way out with their keys hidden in dead ends, crystals to collect and
// ember tiles that punish a wrong turn with lost time.

import { shuffle, pick } from './random.js';

export const TILE_FLOOR = 0;
export const TILE_WALL = 1;
export const TILE_DOOR = 2;
export const TILE_EXIT = 3;

function keyOf(x, y) {
  return `${x},${y}`;
}

function neighbors(x, y) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

// Breadth-first distances from (sx, sy) over floor tiles. `blocked` is a
// set of "x,y" keys treated as walls (used to keep keys before their door).
export function bfsDistances(grid, w, h, sx, sy, blocked) {
  const dist = new Int32Array(w * h).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[sy * w + sx] = 0;
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist[cur.y * w + cur.x];
    for (const n of neighbors(cur.x, cur.y)) {
      if (n.x < 0 || n.y < 0 || n.x >= w || n.y >= h) continue;
      if (dist[n.y * w + n.x] !== -1) continue;
      if (grid[n.y * w + n.x] === TILE_WALL) continue;
      if (blocked && blocked.has(keyOf(n.x, n.y))) continue;
      dist[n.y * w + n.x] = d + 1;
      queue.push(n);
    }
  }
  return dist;
}

// Shortest path from start to goal over floor tiles, as a list of tiles.
export function bfsPath(grid, w, h, sx, sy, gx, gy, blocked) {
  const dist = bfsDistances(grid, w, h, sx, sy, blocked);
  if (dist[gy * w + gx] === -1) return null;
  const path = [];
  let cx = gx;
  let cy = gy;
  while (!(cx === sx && cy === sy)) {
    path.unshift({ x: cx, y: cy });
    const d = dist[cy * w + cx];
    const step = neighbors(cx, cy).find(
      (n) =>
        n.x >= 0 && n.y >= 0 && n.x < w && n.y < h &&
        dist[n.y * w + n.x] === d - 1,
    );
    if (!step) return null;
    cx = step.x;
    cy = step.y;
  }
  path.unshift({ x: sx, y: sy });
  return path;
}

export function generateMaze(spec, rng) {
  const cols = spec.cols;
  const rows = spec.rows;
  const w = cols * 2 + 1;
  const h = rows * 2 + 1;
  const grid = new Uint8Array(w * h).fill(TILE_WALL);

  // Recursive backtracker over the cell grid; carve the tile grid.
  const seen = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  seen[0] = 1;
  grid[1 * w + 1] = TILE_FLOOR;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const dirs = shuffle(rng, [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ]);
    let carved = false;
    for (const d of dirs) {
      const nx = cur.cx + d.dx;
      const ny = cur.cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (seen[ny * cols + nx]) continue;
      seen[ny * cols + nx] = 1;
      const wx = cur.cx * 2 + 1 + d.dx;
      const wy = cur.cy * 2 + 1 + d.dy;
      grid[wy * w + wx] = TILE_FLOOR;
      grid[(ny * 2 + 1) * w + (nx * 2 + 1)] = TILE_FLOOR;
      stack.push({ cx: nx, cy: ny });
      carved = true;
      break;
    }
    if (!carved) stack.pop();
  }

  const start = { x: 1, y: 1 };
  const dist = bfsDistances(grid, w, h, start.x, start.y, null);

  // Exit: the floor tile farthest from the start.
  let exit = { x: 1, y: 1 };
  let best = -1;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (grid[y * w + x] !== TILE_FLOOR) continue;
      if (dist[y * w + x] > best) {
        best = dist[y * w + x];
        exit = { x, y };
      }
    }
  }
  grid[exit.y * w + exit.x] = TILE_EXIT;

  const path = bfsPath(grid, w, h, start.x, start.y, exit.x, exit.y, null);

  // Dead ends: floor tiles with exactly one open neighbour.
  const deadEnds = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (grid[y * w + x] !== TILE_FLOOR) continue;
      if (x === start.x && y === start.y) continue;
      if (x === exit.x && y === exit.y) continue;
      const open = neighbors(x, y).filter(
        (n) => grid[n.y * w + n.x] !== TILE_WALL,
      ).length;
      if (open === 1) deadEnds.push({ x, y, d: dist[y * w + x] });
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);

  // Doors on the solution path, keys in dead ends reached before the door.
  const doors = [];
  const keys = [];
  const used = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  for (let i = 0; i < spec.doors; i++) {
    const at = Math.floor(path.length * (0.55 + 0.12 * i));
    const tile = path[Math.min(at, path.length - 2)];
    if (used.has(keyOf(tile.x, tile.y))) continue;
    grid[tile.y * w + tile.x] = TILE_DOOR;
    doors.push({ x: tile.x, y: tile.y });
    used.add(keyOf(tile.x, tile.y));
    const doorDist = dist[tile.y * w + tile.x];
    const spot = deadEnds.find(
      (d) => d.d < doorDist && !used.has(keyOf(d.x, d.y)),
    );
    if (spot) {
      keys.push({ x: spot.x, y: spot.y });
      used.add(keyOf(spot.x, spot.y));
    }
  }
  // Every door needs its key; if a dead end ran out, hide one near the start.
  while (keys.length < doors.length) {
    const spot = deadEnds.find((d) => !used.has(keyOf(d.x, d.y)));
    if (!spot) break;
    keys.push({ x: spot.x, y: spot.y });
    used.add(keyOf(spot.x, spot.y));
  }

  // Crystals on open floor, off the solution path when possible.
  const pathSet = new Set(path.map((t) => keyOf(t.x, t.y)));
  const crystals = [];
  let guard = 0;
  while (crystals.length < spec.crystals && guard < 4000) {
    guard++;
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (grid[y * w + x] !== TILE_FLOOR) continue;
    if (used.has(keyOf(x, y)) || pathSet.has(keyOf(x, y))) continue;
    crystals.push({ x, y });
    used.add(keyOf(x, y));
  }

  // Ember traps on dead ends the player has no reason to visit: a wrong
  // turn costs time.
  const traps = [];
  guard = 0;
  while (traps.length < spec.traps && guard < 4000) {
    guard++;
    const spot = pick(rng, deadEnds);
    if (!spot || used.has(keyOf(spot.x, spot.y))) continue;
    traps.push({ x: spot.x, y: spot.y });
    used.add(keyOf(spot.x, spot.y));
  }

  return {
    cols,
    rows,
    w,
    h,
    grid,
    start,
    exit,
    doors,
    keys,
    crystals,
    traps,
    path,
    deadEnds: deadEnds.map((d) => ({ x: d.x, y: d.y })),
  };
}
