// Lumen Labyrinth — canvas rendering.
// The dungeon, the torchlight, the fog of war, the particles and the
// minimap that fills in as the player explores. No images: every glyph is
// drawn from the palette in config.js.

import {
  CANVAS_W,
  CANVAS_H,
  PLAY_W,
  PLAY_H,
  MAP_PANEL_X,
  MAP_PANEL_W,
  TILE_MAX_PX,
  TORCH_RADIUS,
  ECHO_SECONDS,
  PALETTE,
} from './config.js';
import { TILE_FLOOR, TILE_WALL, TILE_DOOR, TILE_EXIT } from './maze.js';
import { hash2 } from './random.js';

function tileLayout(maze) {
  const tile = Math.max(
    8,
    Math.min(
      Math.floor(PLAY_W / maze.w),
      Math.floor(PLAY_H / maze.h),
      TILE_MAX_PX,
    ),
  );
  return {
    tile,
    ox: Math.floor((PLAY_W - maze.w * tile) / 2),
    oy: Math.floor((PLAY_H - maze.h * tile) / 2),
  };
}

function exploredNear(game, x, y) {
  // A wall reads as explored when it borders explored floor.
  if (game.explored[y * game.maze.w + x]) return true;
  const maze = game.maze;
  return (
    (x > 0 && game.explored[y * maze.w + x - 1]) ||
    (x < maze.w - 1 && game.explored[y * maze.w + x + 1]) ||
    (y > 0 && game.explored[(y - 1) * maze.w + x]) ||
    (y < maze.h - 1 && game.explored[(y + 1) * maze.w + x])
  );
}

function drawFloorTile(ctx, x, y, tile, ox, oy, lit, time) {
  const shade = hash2(x, y);
  ctx.fillStyle = lit ? PALETTE.floorLit : shade > 0.5 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(ox + x * tile, oy + y * tile, tile, tile);
  if (lit && shade > 0.72) {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(ox + x * tile + 2, oy + y * tile + 2, tile - 4, tile - 4);
  }
  void time;
}

function drawWallTile(ctx, x, y, tile, ox, oy) {
  const px = ox + x * tile;
  const py = oy + y * tile;
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(px, py, tile, tile);
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(px, py, tile, Math.max(2, tile * 0.14));
  ctx.fillStyle = PALETTE.wallSide;
  ctx.fillRect(px, py + tile - Math.max(2, tile * 0.14), tile, Math.max(2, tile * 0.14));
}

function drawDoorTile(ctx, x, y, tile, ox, oy, open, time) {
  const px = ox + x * tile;
  const py = oy + y * tile;
  ctx.fillStyle = PALETTE.doorFrame;
  ctx.fillRect(px, py, tile, tile);
  if (open) {
    ctx.fillStyle = PALETTE.floorLit;
    ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
    return;
  }
  ctx.fillStyle = PALETTE.door;
  const bar = Math.max(2, tile * 0.12);
  ctx.fillRect(px + tile * 0.22, py + 2, bar, tile - 4);
  ctx.fillRect(px + tile * 0.66, py + 2, bar, tile - 4);
  ctx.fillRect(px + 2, py + tile * 0.45, tile - 4, bar);
  const glow = 0.5 + 0.3 * Math.sin(time * 0.004 + x);
  ctx.fillStyle = `rgba(255, 215, 106, ${glow.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(px + tile / 2, py + tile / 2, tile * 0.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawExitTile(ctx, x, y, tile, ox, oy, time) {
  const cx = ox + x * tile + tile / 2;
  const cy = oy + y * tile + tile / 2;
  const r = tile * 0.42 * (1 + 0.06 * Math.sin(time * 0.005));
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, tile * 1.1);
  glow.addColorStop(0, 'rgba(255, 183, 0, 0.85)');
  glow.addColorStop(0.5, 'rgba(255, 183, 0, 0.25)');
  glow.addColorStop(1, 'rgba(255, 183, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - tile * 1.1, cy - tile * 1.1, tile * 2.2, tile * 2.2);
  ctx.fillStyle = PALETTE.exitCore;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.exitGlow;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a0 = time * 0.0012 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3, a0, a0 + Math.PI * 0.9);
    ctx.stroke();
  }
}

function drawCrystal(ctx, x, y, tile, ox, oy, time) {
  const cx = ox + x * tile + tile / 2;
  const cy = oy + y * tile + tile / 2 + Math.sin(time * 0.003 + x * 1.7) * tile * 0.08;
  const r = tile * 0.26;
  ctx.fillStyle = PALETTE.crystal;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.7, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.7, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.2, cy - r * 0.25, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

function drawKey(ctx, x, y, tile, ox, oy, time) {
  const cx = ox + x * tile + tile / 2;
  const cy = oy + y * tile + tile / 2 + Math.sin(time * 0.003 + y) * tile * 0.06;
  ctx.strokeStyle = PALETTE.key;
  ctx.lineWidth = Math.max(2, tile * 0.09);
  ctx.beginPath();
  ctx.arc(cx - tile * 0.12, cy, tile * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + tile * 0.04, cy);
  ctx.lineTo(cx + tile * 0.3, cy);
  ctx.moveTo(cx + tile * 0.2, cy);
  ctx.lineTo(cx + tile * 0.2, cy + tile * 0.14);
  ctx.moveTo(cx + tile * 0.3, cy);
  ctx.lineTo(cx + tile * 0.3, cy + tile * 0.14);
  ctx.stroke();
}

function drawTrap(ctx, x, y, tile, ox, oy, time) {
  const px = ox + x * tile;
  const py = oy + y * tile;
  const pulse = 0.35 + 0.3 * Math.sin(time * 0.006 + x * 2.1 + y);
  ctx.fillStyle = `rgba(255, 90, 42, ${pulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(px + tile * 0.5, py + tile * 0.15);
  ctx.lineTo(px + tile * 0.8, py + tile * 0.6);
  ctx.lineTo(px + tile * 0.65, py + tile * 0.85);
  ctx.lineTo(px + tile * 0.35, py + tile * 0.85);
  ctx.lineTo(px + tile * 0.2, py + tile * 0.6);
  ctx.closePath();
  ctx.fill();
}

function drawPlayer(ctx, game, layout, time) {
  const { tile, ox, oy } = layout;
  const px = ox + game.player.px * tile + tile / 2;
  const py = oy + game.player.py * tile + tile / 2;
  const glow = ctx.createRadialGradient(px, py, 1, px, py, tile * 1.6);
  glow.addColorStop(0, 'rgba(255, 207, 94, 0.75)');
  glow.addColorStop(0.4, 'rgba(255, 207, 94, 0.22)');
  glow.addColorStop(1, 'rgba(255, 207, 94, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - tile * 1.6, py - tile * 1.6, tile * 3.2, tile * 3.2);
  const bob = Math.sin(time * 0.006) * tile * 0.04;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py + bob, tile * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2f10';
  ctx.beginPath();
  ctx.arc(px - tile * 0.1, py + bob - tile * 0.05, tile * 0.05, 0, Math.PI * 2);
  ctx.arc(px + tile * 0.1, py + bob - tile * 0.05, tile * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, game, layout) {
  const { tile, ox, oy } = layout;
  for (const p of game.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(ox + p.x * tile, oy + p.y * tile, p.size * tile, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTorchlight(ctx, game, layout, time) {
  const { tile, ox, oy } = layout;
  if (game.pulseT > 0) {
    // Echo pulse: the whole explored maze shines; draw the expanding ring.
    const px = ox + game.player.px * tile + tile / 2;
    const py = oy + game.player.py * tile + tile / 2;
    const progress = Math.min(1, Math.max(0, 1 - game.pulseT / ECHO_SECONDS));
    const radius = 40 + progress * 900;
    ctx.strokeStyle = `rgba(94, 230, 255, ${(0.8 * (1 - progress)).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.stroke();
    void time;
    return;
  }
  const px = ox + game.player.px * tile + tile / 2;
  const py = oy + game.player.py * tile + tile / 2;
  const r = TORCH_RADIUS * tile;
  const grad = ctx.createRadialGradient(px, py, tile * 0.6, px, py, r * 2.4);
  grad.addColorStop(0, 'rgba(4, 5, 10, 0)');
  grad.addColorStop(0.35, 'rgba(4, 5, 10, 0.10)');
  grad.addColorStop(0.7, 'rgba(4, 5, 10, 0.30)');
  grad.addColorStop(1, 'rgba(4, 5, 10, 0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PLAY_W, PLAY_H);
}

function drawMinimap(ctx, game) {
  const maze = game.maze;
  const panelX = MAP_PANEL_X;
  ctx.fillStyle = '#12151f';
  ctx.fillRect(panelX, 0, MAP_PANEL_W, CANVAS_H);
  ctx.strokeStyle = '#2a3040';
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 0.5, 0.5, MAP_PANEL_W - 1, CANVAS_H - 1);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('MAP', panelX + 14, 28);

  const exploredCount = game.exploredCount;
  const total = maze.w * maze.h;
  const pct = Math.round((exploredCount / total) * 100);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`explored ${pct}%`, panelX + 14, 48);

  const cell = Math.min(
    (MAP_PANEL_W - 28) / maze.w,
    170 / maze.h,
  );
  const mx = panelX + 14;
  const my = 62;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const tile = maze.grid[y * maze.w + x];
      let color = '#10131c';
      if (game.explored[y * maze.w + x]) {
        color = tile === TILE_WALL ? '#232a3d' : '#46538a';
        if (tile === TILE_DOOR) color = game.doorOpen.has(`${x},${y}`) ? '#46538a' : '#c9a227';
        if (tile === TILE_EXIT) color = '#ffb400';
      }
      ctx.fillStyle = color;
      ctx.fillRect(mx + x * cell, my + y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // Items the player has already seen, as dots on the map.
  for (const c of game.maze.crystals) {
    if (!game.crystalsLeft.has(`${c.x},${c.y}`)) continue;
    if (!game.explored[c.y * maze.w + c.x]) continue;
    ctx.fillStyle = PALETTE.crystal;
    ctx.fillRect(mx + c.x * cell, my + c.y * cell, Math.ceil(cell), Math.ceil(cell));
  }
  for (const k of game.maze.keys) {
    if (!game.keysLeft.has(`${k.x},${k.y}`)) continue;
    if (!game.explored[k.y * maze.w + k.x]) continue;
    ctx.fillStyle = PALETTE.key;
    ctx.fillRect(mx + k.x * cell, my + k.y * cell, Math.ceil(cell), Math.ceil(cell));
  }
  // The player, bright on the map.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(
    mx + (game.player.x + 0.5) * cell,
    my + (game.player.y + 0.5) * cell,
    Math.max(2.5, cell * 0.7),
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Compass: an arrow pointing at the golden gate, with the distance.
  const below = my + maze.h * cell + 26;
  const dx = maze.exit.x - game.player.x;
  const dy = maze.exit.y - game.player.y;
  const angle = Math.atan2(dy, dx);
  const cx = panelX + MAP_PANEL_W / 2;
  const cy = below + 22;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const steps = Math.abs(dx) + Math.abs(dy);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`EXIT  ·  ${steps} tiles away`, cx, below + 52);
  ctx.textAlign = 'left';

  // Legend, small and plain.
  const ly = below + 82;
  ctx.font = '12px system-ui, sans-serif';
  const legend = [
    ['#46538a', 'explored floor'],
    ['#ffb400', 'golden gate'],
    ['#5ee6ff', 'crystal +100'],
    ['#ffd94d', 'key opens a door'],
    ['#ff5a2a', 'ember: +3s'],
  ];
  legend.forEach(([color, label], i) => {
    const y = ly + i * 20;
    ctx.fillStyle = color;
    ctx.fillRect(panelX + 14, y - 9, 10, 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(label, panelX + 30, y);
  });
}

export function renderGame(ctx, game, time) {
  const maze = game.maze;
  const layout = tileLayout(maze);
  const { tile, ox, oy } = layout;
  ctx.fillStyle = '#0b0d13';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!exploredNear(game, x, y)) continue;
      const t = maze.grid[y * maze.w + x];
      const lit = game.isLit(x, y);
      if (t === TILE_WALL) {
        drawWallTile(ctx, x, y, tile, ox, oy);
      } else {
        drawFloorTile(ctx, x, y, tile, ox, oy, lit, time);
        if (t === TILE_DOOR) {
          drawDoorTile(ctx, x, y, tile, ox, oy, game.doorOpen.has(`${x},${y}`), time);
        } else if (t === TILE_EXIT) {
          drawExitTile(ctx, x, y, tile, ox, oy, time);
        }
        if (lit) {
          if (game.crystalsLeft.has(`${x},${y}`)) drawCrystal(ctx, x, y, tile, ox, oy, time);
          if (game.keysLeft.has(`${x},${y}`)) drawKey(ctx, x, y, tile, ox, oy, time);
          if (game.trapsLeft.has(`${x},${y}`)) drawTrap(ctx, x, y, tile, ox, oy, time);
        }
      }
    }
  }

  drawParticles(ctx, game, layout);
  drawPlayer(ctx, game, layout, time);
  drawTorchlight(ctx, game, layout, time);
  drawMinimap(ctx, game);
}
