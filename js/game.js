/* ===========================================================================
 * game.js — main controller: input, simulation loop, spawning, day cycle.
 * ======================================================================== */

class Game {
  constructor() {
    this.zoo = new Zoo();
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas, this.zoo);
    this.activeTool = null;     // {kind} or {kind:'animal', species}
    this.speed = 1;             // 0 paused, 1/2/4 multipliers
    this.simMinutesPerSecond = 30;

    this.pointerDown = false;
    this.dragged = false;
    this.lastTile = null;

    UI.init(this);
    this.bindInput();
    this.zoo.recomputeRating();
    UI.updateStats();
    UI.toast('Welcome! Fence in some grass, then stock it with animals. 🦓', 'good');

    this.lastTime = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  setSpeed(s) { this.speed = s; }

  /* ----- input -------------------------------------------------------- */
  bindInput() {
    const c = this.canvas;
    c.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      this.pointerDown = true;
      this.dragged = false;
      const t = this.renderer.screenToTile(e.clientX, e.clientY);
      this.lastTile = t;
      this.applyTool(t.x, t.y);
    });
    c.addEventListener('mousemove', e => {
      const t = this.renderer.screenToTile(e.clientX, e.clientY);
      this.renderer.hover = Utils.inBounds(t.x, t.y) ? t : null;
      if (this.pointerDown) {
        if (!this.lastTile || t.x !== this.lastTile.x || t.y !== this.lastTile.y) {
          this.dragged = true;
          this.lastTile = t;
          if (this.isPaintTool()) this.applyTool(t.x, t.y);
        }
      }
    });
    window.addEventListener('mouseup', e => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      // A click (no drag) with no build tool inspects the tile.
      if (!this.dragged) {
        const t = this.renderer.screenToTile(e.clientX, e.clientY);
        if (Utils.inBounds(t.x, t.y) && (!this.activeTool || this.activeTool.kind === 'bulldoze')) {
          if (!this.activeTool) UI.inspect(t.x, t.y);
        } else if (Utils.inBounds(t.x, t.y) && this.activeTool) {
          // After placing, also reflect it in the inspector.
          UI.inspect(t.x, t.y);
        }
      }
    });
    c.addEventListener('mouseleave', () => { this.renderer.hover = null; });
    c.addEventListener('contextmenu', e => {
      e.preventDefault();
      const t = this.renderer.screenToTile(e.clientX, e.clientY);
      if (Utils.inBounds(t.x, t.y)) UI.inspect(t.x, t.y);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { this.deselectTool(); UI.clearInspect(); }
      if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
    });
  }

  deselectTool() {
    this.activeTool = null;
    this.renderer.tool = null;
    this.renderer.ghostEmoji = '';
    UI.highlight(UI.toolButtons, () => false);
    UI.highlight(UI.animalButtons, () => false);
  }

  togglePause() {
    const next = this.speed === 0 ? 1 : 0;
    this.setSpeed(next);
    UI.speedButtons.forEach(b => b.classList.toggle('active', parseInt(b.dataset.speed, 10) === next));
  }

  isPaintTool() {
    return this.activeTool && ['path', 'fence', 'bulldoze'].includes(this.activeTool.kind);
  }

  applyTool(x, y) {
    if (!this.activeTool || !Utils.inBounds(x, y)) return;
    const z = this.zoo, t = this.activeTool;

    if (t.kind === 'bulldoze') {
      const refund = z.removeAt(x, y);
      if (refund > 0) { z.earn(refund, 'sale'); }
      UI.updateStats();
      return;
    }

    if (t.kind === 'animal') {
      const def = SPECIES[t.species];
      if (!z.isGrass(x, y) || z.amenityAt(x, y)) return;
      if (!z.canAfford(def.cost)) { this.warnBroke(); return; }
      const a = z.placeAnimal(t.species, x, y);
      if (a) {
        z.spend(def.cost);
        if (!a.enclosureId) UI.toast(`${def.name} placed — fence it in or it'll be unhappy!`, 'warn');
        UI.updateStats();
      }
      return;
    }

    if (t.kind === 'path' || t.kind === 'fence') {
      const tile = z.tileAt(x, y);
      const targetType = t.kind === 'path' ? TILE.PATH : TILE.FENCE;
      if (!tile || tile.type === targetType) return;
      if (z.amenityAt(x, y) || z.animalsOnTile(x, y).length) return;
      const cost = COSTS[t.kind];
      if (!z.canAfford(cost)) { this.warnBroke(); return; }
      z.spend(cost);
      z.setTile(x, y, targetType);
      UI.updateStats();
      return;
    }

    // Amenity / decoration.
    if (COSTS[t.kind] != null) {
      if (!z.isGrass(x, y) || z.amenityAt(x, y)) return;
      const cost = COSTS[t.kind];
      if (!z.canAfford(cost)) { this.warnBroke(); return; }
      if (z.placeAmenity(t.kind, x, y)) { z.spend(cost); UI.updateStats(); }
    }
  }

  warnBroke() {
    const now = performance.now();
    if (!this._lastBrokeWarn || now - this._lastBrokeWarn > 1500) {
      UI.toast("Not enough cash!", 'bad');
      this._lastBrokeWarn = now;
    }
  }

  /* ----- main loop ---------------------------------------------------- */
  loop(now) {
    const realDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.speed > 0) {
      const simDt = realDt * this.simMinutesPerSecond * this.speed;
      this.simulate(simDt);
    }

    this.renderer.draw();
    requestAnimationFrame(t => this.loop(t));
  }

  simulate(dt) {
    const z = this.zoo;
    const prevTick = z.tick;
    z.tick += dt;

    // Day rollover at midnight.
    if (z.tick >= TICKS_PER_DAY) {
      z.tick -= TICKS_PER_DAY;
      this.endOfDay();
    }

    // Animals.
    for (const a of z.animals) {
      const enc = a.enclosureId ? z.enclosureById(a.enclosureId) : null;
      a.update(dt, enc, !!enc);
    }

    // Visitor spawning during open hours.
    if (z.isOpen) this.trySpawn(dt);

    // Closing time: send everyone toward the exit.
    if (!z.isOpen) {
      for (const v of z.visitors) {
        if (!v.leaving) { v.leaving = true; v.setGoal('exit', z.entrance, z); }
      }
    }

    // Visitors.
    for (const v of z.visitors) v.update(dt, z);
    // Reap finished / unhappy leavers.
    z.visitors = z.visitors.filter(v => {
      if (v.done) return false;
      if (v.happiness <= 0 && v.age > 5) { v.leaving = true; }
      return true;
    });

    // Periodic rating refresh (cheap, a few times per day).
    this._ratingTimer = (this._ratingTimer || 0) + dt;
    if (this._ratingTimer > 120) { this._ratingTimer = 0; z.recomputeRating(); }

    // Stat bar refresh a few times a second.
    this._uiTimer = (this._uiTimer || 0) + dt;
    if (this._uiTimer > 10) { this._uiTimer = 0; UI.updateStats(); }

    // Open-for-business announcement.
    if (prevTick < OPEN_HOUR * 60 && z.tick >= OPEN_HOUR * 60) {
      UI.toast('The zoo is now open! 🎉', 'good');
    }
  }

  trySpawn(dt) {
    const z = this.zoo;
    if (!z.animals.length) return;

    // Attractiveness from happy, visible animals.
    const appeal = z.animals.reduce((s, a) =>
      s + (a.enclosureId ? a.def.appeal * (a.happiness / 100) : 0), 0);
    // Rating gates how much of the potential audience actually shows up.
    const target = Math.min(60, Math.round(appeal * (z.rating / 100) * 1.5));
    if (z.visitors.length >= target) return;

    // Expected arrivals scale with the gap and elapsed sim-time.
    const ratePerMin = 0.06 * (target - z.visitors.length);
    if (Math.random() < ratePerMin * dt) this.spawnVisitor();
  }

  spawnVisitor() {
    const z = this.zoo;
    const v = new Visitor(z.entrance.x, z.entrance.y);
    // Ticket revenue.
    if (v.money >= z.ticketPrice) {
      v.money -= z.ticketPrice;
      z.earn(z.ticketPrice, 'ticket');
    }
    z.visitors.push(v);
    z.totalVisitorsToday++;
  }

  endOfDay() {
    const z = this.zoo;
    // Upkeep for all animals.
    const upkeep = z.animals.reduce((s, a) => s + a.def.upkeep, 0);
    if (upkeep > 0) z.spend(upkeep);

    z.lastDayProfit = z.dailyRevenue - z.dailyExpense;
    const profit = z.lastDayProfit;

    UI.toast(
      `📅 Day ${z.day} closed · ${z.totalVisitorsToday} guests · ` +
      `${profit >= 0 ? '+' : ''}${Utils.money(profit)} profit`,
      profit >= 0 ? 'good' : 'warn'
    );

    if (z.cash < 0) {
      UI.toast('⚠ You are in debt! Sell animals or raise appeal.', 'bad');
    }

    z.day++;
    z.dailyRevenue = 0;
    z.dailyExpense = 0;
    z.totalVisitorsToday = 0;
    z.visitors = [];               // guests went home overnight
    z.tick = OPEN_HOUR * 60;       // skip the night to next morning
    z.recomputeRating();
    UI.updateStats();
  }
}

window.addEventListener('DOMContentLoaded', () => { window.Game = new Game(); });
