// Lumen Labyrinth — bootstrap.
// Wires the canvas, the HUD, the buttons and the game loop together, then
// honours ?shot= / ?seed= so screenshots reproduce one fixed moment.

import { Game } from './game.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const hud = {
  level: document.getElementById('hudLevel'),
  time: document.getElementById('hudTime'),
  steps: document.getElementById('hudSteps'),
  crystals: document.getElementById('hudCrystals'),
  keys: document.getElementById('hudKeys'),
  echo: document.getElementById('hudEcho'),
  score: document.getElementById('hudScore'),
  mute: document.getElementById('muteBtn'),
};

const game = new Game(canvas, hud);
window.__game = game;

attachInput(game, canvas);

document.getElementById('startBtn').addEventListener('click', () => game.start());
document.getElementById('nextBtn').addEventListener('click', () => game.start());
document.getElementById('resumeBtn').addEventListener('click', () => game.togglePause());
document.getElementById('restartBtn').addEventListener('click', () => game.restartLevel());
document.getElementById('pauseBtn').addEventListener('click', () => game.togglePause());
document.getElementById('helpBtn').addEventListener('click', () => game.showOverlay('helpOverlay'));
document.getElementById('helpCloseBtn').addEventListener('click', () => {
  game.hideOverlays();
  if (game.state === 'title') game.showOverlay('titleOverlay');
});
document.getElementById('muteBtn').addEventListener('click', () => game.toggleMute());

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = params.has('seed') ? Number(params.get('seed')) : null;
if (shot) {
  applyShot(game, shot, seed);
} else if (seed !== null && !Number.isNaN(seed)) {
  game.seed = seed >>> 0;
  game.newLevel(1);
}

game.run();
