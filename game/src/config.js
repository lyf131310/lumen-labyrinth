// Lumen Labyrinth — configuration: canvas size, palette, level table.
// One place for every number the game tunes on, so balancing never hunts
// through the logic files.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// Play area inside the canvas (the minimap panel lives on the right).
export const PLAY_W = 1000;
export const PLAY_H = 790;
export const MAP_PANEL_X = 1022;
export const MAP_PANEL_W = 240;

export const TILE_MAX_PX = 30;
export const MOVE_MS = 140; // milliseconds to step one tile
export const TORCH_RADIUS = 4.6; // tiles of light around the player
export const ECHO_SECONDS = 1.8; // how long an echo pulse reveals the maze
export const TRAP_PENALTY_MS = 3000; // time added when an ember tile is stepped on
export const CRYSTAL_SCORE = 100;

// Palette: a dark dungeon, warm torchlight, a gold exit.
export const PALETTE = {
  floorA: '#2b3044',
  floorB: '#262b3b',
  floorLit: '#454e6e',
  wall: '#554839',
  wallTop: '#7d6c59',
  wallSide: '#33291f',
  door: '#c9a227',
  doorFrame: '#8a6d1c',
  exitCore: '#ffd76a',
  exitGlow: '#ffb400',
  crystal: '#5ee6ff',
  key: '#ffd94d',
  trap: '#ff5a2a',
  player: '#fff3c4',
  playerGlow: '#ffcf5e',
  exploredDim: '#161a26',
  text: '#e8e4d8',
  muted: '#9a94a0',
  accent: '#ffb400',
};

// Level table: index 0 is level 1. Bigger mazes, more keys, doors and
// ember traps as the run goes on. parSeconds is the 3-star time.
export const LEVELS = [
  { cols: 15, rows: 11, keys: 1, doors: 1, crystals: 6, traps: 3, parSeconds: 75 },
  { cols: 19, rows: 13, keys: 1, doors: 2, crystals: 7, traps: 4, parSeconds: 110 },
  { cols: 23, rows: 15, keys: 2, doors: 2, crystals: 8, traps: 5, parSeconds: 150 },
  { cols: 27, rows: 17, keys: 2, doors: 3, crystals: 9, traps: 6, parSeconds: 195 },
  { cols: 31, rows: 19, keys: 3, doors: 3, crystals: 10, traps: 7, parSeconds: 240 },
];

export function levelSpec(level) {
  const i = Math.min(level - 1, LEVELS.length - 1);
  return LEVELS[i];
}
