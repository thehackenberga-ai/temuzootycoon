/* ===========================================================================
 * render.js — draws the zoo to the canvas each frame.
 * ======================================================================== */

class Renderer {
  constructor(canvas, zoo) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.zoo = zoo;
    this.canvas.width = GRID_W * TILE_SIZE;
    this.canvas.height = GRID_H * TILE_SIZE;
    this.hover = null;       // {x,y}
    this.tool = null;        // active tool for ghost preview
    this.selected = null;    // {type, ...} highlight
  }

  draw() {
    const ctx = this.ctx, z = this.zoo, S = TILE_SIZE;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Tiles.
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const t = z.grid[y][x];
        this.drawTile(x, y, t);
      }
    }

    // Enclosure tint overlay + label.
    for (const enc of z.enclosures) {
      if (!enc.animals.length) continue;
      const terr = enc.animals[0].def.terrain;
      ctx.fillStyle = this.hexA(TERRAIN_COLORS[terr], 0.35);
      for (const t of enc.tiles) ctx.fillRect(t.x * S, t.y * S, S, S);
    }

    // Grid lines (subtle).
    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= GRID_W; x++) {
      ctx.beginPath(); ctx.moveTo(x * S, 0); ctx.lineTo(x * S, this.canvas.height); ctx.stroke();
    }
    for (let y = 0; y <= GRID_H; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * S); ctx.lineTo(this.canvas.width, y * S); ctx.stroke();
    }

    // Fences (drawn as posts on top).
    for (let y = 0; y < GRID_H; y++)
      for (let x = 0; x < GRID_W; x++)
        if (z.grid[y][x].type === TILE.FENCE) this.drawFence(x, y);

    // Amenities.
    for (const am of z.amenities) this.drawEmojiTile(am.x, am.y, AMENITIES[am.kind].emoji);

    // Entrance marker.
    this.drawEntrance();

    // Animals.
    for (const a of z.animals) this.drawAnimal(a);

    // Visitors.
    for (const v of z.visitors) this.drawVisitor(v);

    // Selection highlight.
    if (this.selected && this.selected.tile) {
      const { x, y } = this.selected.tile;
      ctx.strokeStyle = '#ffd54a';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * S + 1.5, y * S + 1.5, S - 3, S - 3);
    }

    // Hover ghost.
    if (this.hover && this.tool) this.drawGhost();
  }

  drawTile(x, y, t) {
    const ctx = this.ctx, S = TILE_SIZE;
    let base;
    if (t.type === TILE.PATH) base = '#caa873';
    else base = ((x + y) % 2 === 0) ? '#7cb86a' : '#74b061';
    ctx.fillStyle = base;
    ctx.fillRect(x * S, y * S, S, S);
    if (t.type === TILE.PATH) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x * S, y * S, S, 3);
    }
  }

  drawFence(x, y) {
    const ctx = this.ctx, S = TILE_SIZE;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x * S, y * S, S, S);
    ctx.fillStyle = '#8a6238';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x * S + 3 + i * 10, y * S + 2, 6, S - 4);
    }
    ctx.fillStyle = '#5a3d23';
    ctx.fillRect(x * S, y * S + S / 2 - 2, S, 4);
  }

  drawEmojiTile(x, y, emoji) {
    const ctx = this.ctx, S = TILE_SIZE;
    ctx.font = `${S - 6}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, x * S + S / 2, y * S + S / 2 + 1);
  }

  drawEntrance() {
    const ctx = this.ctx, S = TILE_SIZE, e = this.zoo.entrance;
    ctx.fillStyle = '#3b5bdb';
    ctx.fillRect(e.x * S, e.y * S, S, S);
    ctx.font = `${S - 8}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🎪', e.x * S + S / 2, e.y * S + S / 2 + 1);
  }

  drawAnimal(a) {
    const ctx = this.ctx, S = TILE_SIZE;
    const px = a.x * S, py = a.y * S;
    // Mood ring.
    const mood = a.enclosureId ? a.happiness : 0;
    ctx.beginPath();
    ctx.arc(px, py, S * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = a.enclosureId
      ? this.hexA(mood > 60 ? '#2ecc71' : mood > 35 ? '#f1c40f' : '#e74c3c', 0.25)
      : 'rgba(231,76,60,0.4)';
    ctx.fill();
    ctx.font = `${S - 8}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(a.def.emoji, px, py + 1);
    if (!a.enclosureId) {
      ctx.font = `${S * 0.5}px serif`;
      ctx.fillText('⚠', px + S * 0.3, py - S * 0.3);
    }
  }

  drawVisitor(v) {
    const ctx = this.ctx, S = TILE_SIZE;
    const px = v.x * S, py = v.y * S;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = v.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1; ctx.stroke();
    if (v.happiness < 30) {
      ctx.fillStyle = '#e74c3c';
      ctx.font = '9px serif';
      ctx.fillText('!', px, py - 8);
    }
  }

  drawGhost() {
    const ctx = this.ctx, S = TILE_SIZE, { x, y } = this.hover;
    const ok = window.UI ? UI.toolAffordableAt(x, y) : true;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = ok ? '#ffffff' : '#e74c3c';
    ctx.fillRect(x * S, y * S, S, S);
    ctx.globalAlpha = 1;
    const ghost = this.ghostEmoji || TOOL_GHOST[this.tool];
    if (ghost) this.drawEmojiTile(x, y, ghost);
    ctx.strokeStyle = ok ? '#ffffff' : '#e74c3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x * S + 1, y * S + 1, S - 2, S - 2);
  }

  hexA(hex, a) {
    const c = Utils.hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }

  screenToTile(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const sx = this.canvas.width / r.width;
    const sy = this.canvas.height / r.height;
    const x = Math.floor(((clientX - r.left) * sx) / TILE_SIZE);
    const y = Math.floor(((clientY - r.top) * sy) / TILE_SIZE);
    return { x, y };
  }
}

const TOOL_GHOST = {
  path: '', fence: '', bulldoze: '⛏',
  food: '🍔', drink: '🥤', toilet: '🚻', bench: '🪑', tree: '🌳',
};
