/* ===========================================================================
 * zoo.js — authoritative game state: grid, enclosures, economy, pathfinding.
 * ======================================================================== */

class Zoo {
  constructor() {
    this.cash = STARTING_CASH;
    this.rating = 25;
    this.day = 1;
    this.tick = OPEN_HOUR * 60;   // sim-minutes since midnight
    this.ticketPrice = 15;

    this.animals = [];
    this.visitors = [];
    this.amenities = [];
    this.enclosures = [];

    // Daily ledger.
    this.dailyRevenue = 0;
    this.dailyExpense = 0;
    this.lastDayProfit = 0;
    this.totalVisitorsToday = 0;

    this.grid = [];
    for (let y = 0; y < GRID_H; y++) {
      const row = [];
      for (let x = 0; x < GRID_W; x++) {
        row.push({ type: TILE.GRASS, enclosureId: null });
      }
      this.grid.push(row);
    }

    // Entrance on the left edge, with a short starter path inward.
    this.entrance = { x: 0, y: Math.floor(GRID_H / 2) };
    for (let x = 0; x <= 5; x++) {
      this.grid[this.entrance.y][x].type = TILE.PATH;
    }

    this.recomputeEnclosures();
  }

  /* ----- grid helpers ------------------------------------------------- */
  tileAt(x, y) { return Utils.inBounds(x, y) ? this.grid[y][x] : null; }
  isPath(x, y) { const t = this.tileAt(x, y); return t && t.type === TILE.PATH; }
  isGrass(x, y) { const t = this.tileAt(x, y); return t && t.type === TILE.GRASS; }

  amenityAt(x, y) {
    return this.amenities.find(a => a.x === x && a.y === y) || null;
  }
  animalsOnTile(x, y) {
    return this.animals.filter(a => Math.floor(a.x) === x && Math.floor(a.y) === y);
  }

  /* ----- building ----------------------------------------------------- */
  setTile(x, y, type) {
    const t = this.tileAt(x, y);
    if (!t) return false;
    t.type = type;
    this.recomputeEnclosures();
    return true;
  }

  placeAmenity(kind, x, y) {
    const t = this.tileAt(x, y);
    if (!t || t.type !== TILE.GRASS) return false;
    if (this.amenityAt(x, y)) return false;
    if (this.animalsOnTile(x, y).length) return false;
    this.amenities.push({ id: Utils.uid(), kind, x, y });
    return true;
  }

  placeAnimal(speciesKey, x, y) {
    if (!this.isGrass(x, y)) return false;
    if (this.amenityAt(x, y)) return false;
    const a = new Animal(speciesKey, x, y);
    this.animals.push(a);
    this.recomputeEnclosures();
    return a;
  }

  removeAt(x, y) {
    // Returns refund amount, or 0 if nothing removable.
    let refund = 0;
    const am = this.amenityAt(x, y);
    if (am) {
      refund += (COSTS[am.kind] || 0) * REFUND_RATIO;
      this.amenities = this.amenities.filter(a => a !== am);
    }
    const onTile = this.animalsOnTile(x, y);
    if (onTile.length) {
      // Selling an animal returns part of its purchase price.
      const a = onTile[0];
      refund += a.def.cost * REFUND_RATIO;
      this.animals = this.animals.filter(x => x !== a);
    }
    const t = this.tileAt(x, y);
    if (t && t.type !== TILE.GRASS && !am && !onTile.length) {
      refund += (COSTS[t.type] || 0) * REFUND_RATIO;
      t.type = TILE.GRASS;
    }
    this.recomputeEnclosures();
    return refund;
  }

  /* ----- enclosure detection -----------------------------------------
   * A connected region of grass tiles that does NOT touch the map edge is
   * considered fully enclosed (boundary is fences and/or paths).
   * ------------------------------------------------------------------- */
  recomputeEnclosures() {
    const seen = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
    this.enclosures = [];
    let nextId = 1;

    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (seen[y][x] || this.grid[y][x].type !== TILE.GRASS) continue;
        // Flood fill this grass region.
        const tiles = [];
        let touchesEdge = false;
        const stack = [{ x, y }];
        seen[y][x] = true;
        while (stack.length) {
          const c = stack.pop();
          tiles.push(c);
          if (c.x === 0 || c.y === 0 || c.x === GRID_W - 1 || c.y === GRID_H - 1) {
            touchesEdge = true;
          }
          for (const n of Utils.neighbors4(c.x, c.y)) {
            if (!seen[n.y][n.x] && this.grid[n.y][n.x].type === TILE.GRASS) {
              seen[n.y][n.x] = true;
              stack.push(n);
            }
          }
        }
        const id = touchesEdge ? null : nextId++;
        for (const t of tiles) this.grid[t.y][t.x].enclosureId = id;
        if (!touchesEdge) {
          this.enclosures.push({
            id, tiles, size: tiles.length, animals: [], viewTiles: [],
          });
        }
      }
    }

    // Assign animals to enclosures.
    const byId = new Map(this.enclosures.map(e => [e.id, e]));
    for (const a of this.animals) {
      const t = this.tileAt(Math.floor(a.x), Math.floor(a.y));
      const enc = t ? byId.get(t.enclosureId) : null;
      a.enclosureId = enc ? enc.id : null;
      if (enc) enc.animals.push(a);
    }

    // Precompute path tiles where visitors can stand to view an enclosure.
    // A viewpoint is a path tile that is either directly adjacent to the
    // enclosure's grass, or adjacent to a fence that borders the enclosure
    // (the usual "stand at the railing and look in" case).
    for (const enc of this.enclosures) {
      const encSet = new Set(enc.tiles.map(t => t.x + ',' + t.y));
      const view = new Set();
      // Fences that border this enclosure.
      const borderFences = new Set();
      for (const t of enc.tiles) {
        for (const n of Utils.neighbors4(t.x, t.y)) {
          if (this.grid[n.y][n.x].type === TILE.FENCE) borderFences.add(n.x + ',' + n.y);
          if (this.isPath(n.x, n.y)) view.add(n.x + ',' + n.y);
        }
      }
      // Path tiles next to those bordering fences.
      for (const fk of borderFences) {
        const [fx, fy] = fk.split(',').map(Number);
        for (const n of Utils.neighbors4(fx, fy)) {
          if (this.isPath(n.x, n.y) && !encSet.has(n.x + ',' + n.y)) {
            view.add(n.x + ',' + n.y);
          }
        }
      }
      enc.viewTiles = [...view].map(s => {
        const [px, py] = s.split(',').map(Number);
        return { x: px, y: py };
      });
    }
  }

  enclosureById(id) { return this.enclosures.find(e => e.id === id) || null; }

  /* ----- pathfinding (BFS over path tiles) ---------------------------- */
  findPath(start, dest) {
    if (!this.isPath(dest.x, dest.y)) return null;
    const key = (x, y) => x + ',' + y;
    const startKey = key(start.x, start.y);
    // If the visitor is momentarily off-path, snap to nearest path neighbour.
    let s = start;
    if (!this.isPath(start.x, start.y)) {
      const adj = Utils.neighbors4(start.x, start.y).find(n => this.isPath(n.x, n.y));
      if (!adj) return null;
      s = adj;
    }
    const q = [s];
    const prev = new Map();
    prev.set(key(s.x, s.y), null);
    while (q.length) {
      const c = q.shift();
      if (c.x === dest.x && c.y === dest.y) {
        // Reconstruct.
        const path = [];
        let k = key(c.x, c.y);
        while (k) {
          const [px, py] = k.split(',').map(Number);
          path.unshift({ x: px, y: py });
          k = prev.get(k);
        }
        if (path.length && key(path[0].x, path[0].y) === startKey) path.shift();
        return path;
      }
      for (const n of Utils.neighbors4(c.x, c.y)) {
        const nk = key(n.x, n.y);
        if (!prev.has(nk) && this.isPath(n.x, n.y)) {
          prev.set(nk, key(c.x, c.y));
          q.push(n);
        }
      }
    }
    return null;
  }

  randomPathTile() {
    const paths = [];
    for (let y = 0; y < GRID_H; y++)
      for (let x = 0; x < GRID_W; x++)
        if (this.grid[y][x].type === TILE.PATH) paths.push({ x, y });
    return paths.length ? Utils.pick(paths) : null;
  }

  amenityAccess(am) {
    const adj = Utils.neighbors4(am.x, am.y).filter(n => this.isPath(n.x, n.y));
    return adj.length ? adj[0] : null;
  }

  nearestAmenity(kind, x, y) {
    let best = null, bestD = Infinity;
    for (const am of this.amenities) {
      if (am.kind !== kind) continue;
      const acc = this.amenityAccess(am);
      if (!acc) continue;
      const d = Utils.dist(x, y, am.x, am.y);
      if (d < bestD) { bestD = d; best = { kind, x: am.x, y: am.y, path: acc, ref: am }; }
    }
    return best;
  }

  nearestAnimalViewpoint(x, y, seenSet) {
    let best = null, bestD = Infinity;
    for (const enc of this.enclosures) {
      if (!enc.animals.length || !enc.viewTiles.length) continue;
      // Prefer enclosures with an unseen animal.
      const unseen = enc.animals.find(a => !seenSet.has(a.id)) || enc.animals[0];
      const vt = enc.viewTiles[0];
      const d = Utils.dist(x, y, vt.x, vt.y);
      if (d < bestD) { bestD = d; best = { x: vt.x, y: vt.y, path: vt, animal: unseen }; }
    }
    return best;
  }

  /* ----- economy ------------------------------------------------------ */
  earn(amount, source) {
    this.cash += amount;
    if (amount >= 0) this.dailyRevenue += amount;
    else this.dailyExpense += -amount;
  }
  spend(amount) {
    this.cash -= amount;
    this.dailyExpense += amount;
  }
  canAfford(amount) { return this.cash >= amount; }

  /* ----- rating ------------------------------------------------------- */
  recomputeRating() {
    let score = 0;

    // Animal welfare (40 pts).
    if (this.animals.length) {
      const avgHappy = this.animals.reduce((s, a) => s + a.happiness, 0) / this.animals.length;
      score += (avgHappy / 100) * 40;
    }

    // Variety of species (20 pts) — diminishing returns.
    const species = new Set(this.animals.map(a => a.species));
    score += Utils.clamp(species.size / 6, 0, 1) * 20;

    // Amenity coverage (25 pts): want food, drink, toilet, seating present.
    const kinds = new Set(this.amenities.map(a => a.kind));
    let cov = 0;
    ['food', 'drink', 'toilet', 'bench'].forEach(k => { if (kinds.has(k)) cov += 1; });
    score += (cov / 4) * 25;

    // Ticket price fairness (15 pts): cheaper = friendlier, to a point.
    const fairness = Utils.clamp(1 - (this.ticketPrice - 10) / 40, 0, 1);
    score += fairness * 15;

    this.rating = Math.round(Utils.clamp(score, 0, 100));
    return this.rating;
  }

  get hour() { return Math.floor(this.tick / 60); }
  get isOpen() { return this.hour >= OPEN_HOUR && this.hour < CLOSE_HOUR; }
}
