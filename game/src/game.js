// Lumen Labyrinth — game state and the main loop.
// Owns the level, the timer, the steps, the score, the fog of war, the
// movement tween and the win/pause flow. Rendering lives in render.js,
// input in input.js.

import { levelSpec, MOVE_MS, ECHO_SECONDS, TRAP_PENALTY_MS, CRYSTAL_SCORE, TORCH_RADIUS } from './config.js';
import { generateMaze, TILE_WALL, TILE_DOOR, TILE_EXIT } from './maze.js';
import { mulberry32 } from './random.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { renderGame } from './render.js';
import { dirForKey, routeTo } from './input.js';

function fmtTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class Game {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud;
    this.level = 1;
    this.score = 0;
    this.state = 'title'; // title | playing | paused | clear
    this.seed = (Math.random() * 0xffffffff) >>> 0;
    this.particles = [];
    this.raf = 0;
    this.lastT = 0;
    this.newLevel(1);
  }

  newLevel(level) {
    this.level = level;
    const spec = levelSpec(level);
    this.spec = spec;
    const rng = mulberry32(this.seed + level * 7919);
    this.maze = generateMaze(spec, rng);
    this.player = { x: this.maze.start.x, y: this.maze.start.y, px: this.maze.start.x, py: this.maze.start.y };
    this.explored = new Uint8Array(this.maze.w * this.maze.h);
    this.exploredCount = 0;
    this.revealAround(this.player.x, this.player.y);
    this.crystalsLeft = new Set(this.maze.crystals.map((c) => `${c.x},${c.y}`));
    this.keysLeft = new Set(this.maze.keys.map((k) => `${k.x},${k.y}`));
    this.trapsLeft = new Set(this.maze.traps.map((t) => `${t.x},${t.y}`));
    this.doorOpen = new Set();
    this.keysHeld = 0;
    this.echoCharges = 3;
    this.timeMs = 0;
    this.steps = 0;
    this.crystalsGot = 0;
    this.started = false;
    this.pulseT = 0;
    this.autoPath = [];
    this.pendingDir = null;
    this.moving = null;
    this.moveT = 0;
    this.particles = [];
    this.updateHud();
  }

  revealAround(x, y) {
    const maze = this.maze;
    const r = Math.ceil(TORCH_RADIUS);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
        if (dx * dx + dy * dy > TORCH_RADIUS * TORCH_RADIUS) continue;
        const i = ny * maze.w + nx;
        if (!this.explored[i]) {
          this.explored[i] = 1;
          this.exploredCount++;
        }
      }
    }
  }

  isLit(x, y) {
    if (this.pulseT > 0) return true;
    const dx = x + 0.5 - (this.player.px + 0.5);
    const dy = y + 0.5 - (this.player.py + 0.5);
    return dx * dx + dy * dy <= TORCH_RADIUS * TORCH_RADIUS;
  }

  start() {
    if (this.state === 'title' || this.state === 'clear') {
      if (this.state === 'clear') this.newLevel(this.level + 1);
      this.state = 'playing';
      this.hideOverlays();
      sfx.click();
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.showOverlay('pauseOverlay');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.hideOverlays();
    }
  }

  restartLevel() {
    this.newLevel(this.level);
    this.state = 'playing';
    this.hideOverlays();
    sfx.click();
  }

  toggleMute() {
    setMuted(!isMuted());
    this.updateHud();
  }

  fireEcho() {
    if (this.state !== 'playing') return;
    if (this.echoCharges <= 0 || this.pulseT > 0) return;
    this.echoCharges--;
    this.pulseT = ECHO_SECONDS;
    // An echo maps the whole maze at once.
    for (let i = 0; i < this.explored.length; i++) {
      if (!this.explored[i]) {
        this.explored[i] = 1;
        this.exploredCount++;
      }
    }
    sfx.echo();
    this.burst(this.player.px + 0.5, this.player.py + 0.5, '#5ee6ff', 14);
    this.updateHud();
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 2.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 0.6,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
        color,
        size: 0.06 + Math.random() * 0.08,
      });
    }
  }

  tryStep(dx, dy) {
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    const maze = this.maze;
    if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) return false;
    const tile = maze.grid[ny * maze.w + nx];
    if (tile === TILE_WALL) return false;
    if (tile === TILE_DOOR && !this.doorOpen.has(`${nx},${ny}`)) {
      if (this.keysHeld > 0) {
        this.keysHeld--;
        this.doorOpen.add(`${nx},${ny}`);
        sfx.door();
        this.burst(nx + 0.5, ny + 0.5, '#c9a227', 10);
      } else {
        sfx.locked();
        this.shake = 0.25;
        return false;
      }
    }
    this.moving = { fromX: this.player.x, fromY: this.player.y, toX: nx, toY: ny };
    this.moveT = 0;
    this.player.x = nx;
    this.player.y = ny;
    this.steps++;
    if (!this.started) this.started = true;
    sfx.step();
    return true;
  }

  arrive() {
    const { x, y } = this.player;
    this.revealAround(x, y);
    const key = `${x},${y}`;
    const maze = this.maze;
    if (this.crystalsLeft.has(key)) {
      this.crystalsLeft.delete(key);
      this.crystalsGot++;
      this.score += CRYSTAL_SCORE;
      sfx.crystal();
      this.burst(x + 0.5, y + 0.5, '#5ee6ff', 12);
    }
    if (this.keysLeft.has(key)) {
      this.keysLeft.delete(key);
      this.keysHeld++;
      sfx.key();
      this.burst(x + 0.5, y + 0.5, '#ffd94d', 12);
    }
    if (this.trapsLeft.has(key)) {
      this.trapsLeft.delete(key);
      this.timeMs += TRAP_PENALTY_MS;
      sfx.trap();
      this.shake = 0.4;
      this.burst(x + 0.5, y + 0.5, '#ff5a2a', 16);
    }
    if (maze.grid[y * maze.w + x] === TILE_EXIT) {
      this.levelClear();
    }
    this.updateHud();
  }

  levelClear() {
    this.state = 'clear';
    const timeSec = this.timeMs / 1000;
    const par = this.spec.parSeconds;
    const stars = timeSec <= par ? 3 : timeSec <= par * 1.6 ? 2 : 1;
    const bonus = Math.max(0, Math.round((par - timeSec) * 10));
    this.score += bonus;
    this.clearStats = {
      level: this.level,
      timeMs: this.timeMs,
      steps: this.steps,
      crystals: this.crystalsGot,
      stars,
      bonus,
      score: this.score,
      par,
    };
    sfx.win();
    this.burst(this.player.px + 0.5, this.player.py + 0.5, '#ffd76a', 30);
    this.burst(this.player.px + 0.5, this.player.py + 0.5, '#5ee6ff', 20);
    this.showClearOverlay();
    this.updateHud();
  }

  onKey(event) {
    const code = event.code;
    if (code === 'Enter' && (this.state === 'title' || this.state === 'clear')) {
      this.start();
      event.preventDefault();
      return;
    }
    if (code === 'KeyR') {
      if (this.state === 'playing' || this.state === 'paused') this.restartLevel();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (this.state === 'playing' || this.state === 'paused') this.togglePause();
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Space') {
      if (this.state === 'playing') this.fireEcho();
      event.preventDefault();
      return;
    }
    const dir = dirForKey(code);
    if (dir && this.state === 'playing') {
      this.autoPath = [];
      this.pendingDir = dir;
      event.preventDefault();
    }
  }

  onCanvasClick(px, py) {
    if (this.state !== 'playing') return;
    const maze = this.maze;
    const tile = Math.max(
      8,
      Math.min(
        Math.floor(1000 / maze.w),
        Math.floor(790 / maze.h),
        30,
      ),
    );
    const ox = Math.floor((1000 - maze.w * tile) / 2);
    const oy = Math.floor((790 - maze.h * tile) / 2);
    const tx = Math.floor((px - ox) / tile);
    const ty = Math.floor((py - oy) / tile);
    if (tx < 0 || ty < 0 || tx >= maze.w || ty >= maze.h) return;
    if (tx === this.player.x && ty === this.player.y) return;
    const route = routeTo(this, tx, ty);
    if (route) {
      this.autoPath = route;
      this.pendingDir = null;
    }
  }

  update(dt) {
    if (this.state === 'playing' && this.started) {
      this.timeMs += dt * 1000;
    }
    if (this.pulseT > 0) this.pulseT = Math.max(0, this.pulseT - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.2 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.state === 'playing') {
      if (this.moving) {
        this.moveT += dt * 1000;
        const t = Math.min(1, this.moveT / MOVE_MS);
        const eased = t * t * (3 - 2 * t);
        this.player.px = this.moving.fromX + (this.moving.toX - this.moving.fromX) * eased;
        this.player.py = this.moving.fromY + (this.moving.toY - this.moving.fromY) * eased;
        if (t >= 1) {
          this.player.px = this.moving.toX;
          this.player.py = this.moving.toY;
          this.moving = null;
          this.arrive();
        }
      } else {
        let dir = this.pendingDir;
        this.pendingDir = null;
        if (!dir && this.autoPath.length > 0) {
          const next = this.autoPath[0];
          dir = { dx: Math.sign(next.x - this.player.x), dy: Math.sign(next.y - this.player.y) };
          if (dir.dx === 0 && dir.dy === 0) this.autoPath.shift();
        }
        if (dir) {
          if (!this.tryStep(dir.dx, dir.dy)) {
            this.autoPath = [];
          } else if (this.autoPath.length > 0) {
            this.autoPath.shift();
          }
        }
      }
    }
    // Idle sparkles at the exit so the goal always catches the eye.
    if (Math.random() < dt * 6 && this.isLit(this.maze.exit.x, this.maze.exit.y)) {
      this.burst(
        this.maze.exit.x + 0.5 + (Math.random() - 0.5) * 0.8,
        this.maze.exit.y + 0.5 + (Math.random() - 0.5) * 0.8,
        '#ffd76a',
        1,
      );
    }
  }

  updateHud() {
    const h = this.hud;
    if (!h) return;
    h.level.textContent = `LEVEL ${this.level}`;
    h.time.textContent = fmtTime(this.timeMs);
    h.steps.textContent = `${this.steps} steps`;
    h.crystals.textContent = `◆ ${this.crystalsGot}/${this.maze.crystals.length}`;
    h.keys.textContent = `⚿ ${this.keysHeld} key${this.keysHeld === 1 ? '' : 's'}`;
    h.echo.textContent = `◉ echo ×${this.echoCharges}`;
    h.score.textContent = `SCORE ${this.score}`;
    h.mute.textContent = isMuted() ? '🔇 sound off' : '🔊 sound on';
  }

  hideOverlays() {
    for (const el of document.querySelectorAll('.overlay')) el.classList.add('hidden');
  }

  showOverlay(id) {
    this.hideOverlays();
    document.getElementById(id).classList.remove('hidden');
  }

  showClearOverlay() {
    const s = this.clearStats;
    document.getElementById('clearTitle').textContent = `LEVEL ${s.level} CLEAR!`;
    document.getElementById('clearStars').textContent = '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars);
    document.getElementById('clearStats').innerHTML =
      `Time <b>${fmtTime(s.timeMs)}</b> &nbsp;·&nbsp; Par ${fmtTime(s.par * 1000)}<br>` +
      `Steps <b>${s.steps}</b> &nbsp;·&nbsp; Crystals <b>${s.crystals}</b><br>` +
      `Time bonus <b>+$${s.bonus}</b> &nbsp;·&nbsp; Score <b>${s.score}</b>`;
    this.showOverlay('clearOverlay');
  }

  frame(time) {
    const dt = Math.min(0.05, (time - this.lastT) / 1000 || 0);
    this.lastT = time;
    this.update(dt);
    this.ctx.save();
    if (this.shake > 0) {
      const mag = this.shake * 14;
      this.ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    renderGame(this.ctx, this, time);
    this.ctx.restore();
    if (this.state === 'playing' || this.state === 'paused') this.updateHud();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }
}
