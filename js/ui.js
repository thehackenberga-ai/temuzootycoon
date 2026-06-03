/* ===========================================================================
 * ui.js — DOM: toolbar, animal shop, inspector, stat bar, toasts.
 * ======================================================================== */

const UI = {
  game: null,

  init(game) {
    this.game = game;
    this.cache();
    this.buildAnimalShop();
    this.wireTools();
    this.wireSpeed();
    this.updateStats();
  },

  cache() {
    this.el = {
      cash: document.getElementById('stat-cash'),
      visitors: document.getElementById('stat-visitors'),
      rating: document.getElementById('stat-rating'),
      animals: document.getElementById('stat-animals'),
      day: document.getElementById('stat-day'),
      clock: document.getElementById('clock'),
      animalList: document.getElementById('animal-list'),
      inspectorEmpty: document.getElementById('inspector-empty'),
      inspectorContent: document.getElementById('inspector-content'),
      toastWrap: document.getElementById('toast-wrap'),
    };
    this.toolButtons = [...document.querySelectorAll('.tool[data-tool]')];
    this.speedButtons = [...document.querySelectorAll('.speed-btn')];
  },

  buildAnimalShop() {
    const frag = document.createDocumentFragment();
    for (const [key, def] of Object.entries(SPECIES)) {
      const btn = document.createElement('button');
      btn.className = 'tool animal-btn';
      btn.dataset.species = key;
      btn.innerHTML =
        `<span class="ab-emoji">${def.emoji}</span>` +
        `<span class="ab-name">${def.name}</span>` +
        `<span class="ab-cost">${Utils.money(def.cost)}</span>`;
      btn.title = `${def.name} — buy ${Utils.money(def.cost)}, upkeep ${Utils.money(def.upkeep)}/day. ` +
        `Needs ~${def.space} tiles each.`;
      btn.addEventListener('click', () => this.selectAnimal(key));
      frag.appendChild(btn);
    }
    this.el.animalList.appendChild(frag);
    this.animalButtons = [...this.el.animalList.querySelectorAll('.animal-btn')];
  },

  wireTools() {
    for (const btn of this.toolButtons) {
      btn.addEventListener('click', () => this.selectTool(btn.dataset.tool));
    }
  },

  wireSpeed() {
    for (const btn of this.speedButtons) {
      btn.addEventListener('click', () => {
        const sp = parseInt(btn.dataset.speed, 10);
        this.game.setSpeed(sp);
        this.speedButtons.forEach(b => b.classList.toggle('active', b === btn));
      });
    }
  },

  selectTool(tool) {
    this.game.activeTool = { kind: tool };
    this.game.renderer.tool = tool;
    this.game.renderer.ghostEmoji = TOOL_GHOST[tool] || '';
    this.highlight(this.toolButtons, b => b.dataset.tool === tool);
    this.highlight(this.animalButtons, () => false);
  },

  selectAnimal(key) {
    this.game.activeTool = { kind: 'animal', species: key };
    this.game.renderer.tool = 'animal';
    this.game.renderer.ghostEmoji = SPECIES[key].emoji;
    this.highlight(this.animalButtons, b => b.dataset.species === key);
    this.highlight(this.toolButtons, () => false);
  },

  highlight(list, pred) {
    if (!list) return;
    list.forEach(b => b.classList.toggle('active', pred(b)));
  },

  // Used by the renderer ghost to color placement validity.
  toolAffordableAt(x, y) {
    const g = this.game, t = g.activeTool;
    if (!t) return true;
    if (t.kind === 'bulldoze') return true;
    if (t.kind === 'animal') {
      return g.zoo.canAfford(SPECIES[t.species].cost) && g.zoo.isGrass(x, y);
    }
    const cost = COSTS[t.kind] || 0;
    if (!g.zoo.canAfford(cost)) return false;
    if (t.kind === 'path' || t.kind === 'fence') {
      const tile = g.zoo.tileAt(x, y);
      return tile && !g.zoo.amenityAt(x, y) && !g.zoo.animalsOnTile(x, y).length;
    }
    // Amenities must go on empty grass.
    return g.zoo.isGrass(x, y) && !g.zoo.amenityAt(x, y);
  },

  updateStats() {
    const z = this.game.zoo;
    this.el.cash.textContent = Utils.money(z.cash).replace('$', '');
    this.el.cash.parentElement.classList.toggle('broke', z.cash < 0);
    this.el.visitors.textContent = z.visitors.length;
    this.el.rating.textContent = z.rating;
    this.el.animals.textContent = z.animals.length;
    this.el.day.textContent = z.day;
    const h = z.hour, m = Math.floor(z.tick % 60);
    this.el.clock.textContent =
      `🕗 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ` +
      (z.isOpen ? '· Open' : '· Closed');

    for (const b of this.animalButtons) {
      b.classList.toggle('unaffordable', !z.canAfford(SPECIES[b.dataset.species].cost));
    }
    for (const b of this.toolButtons) {
      const c = COSTS[b.dataset.tool];
      if (c != null) b.classList.toggle('unaffordable', !z.canAfford(c));
    }
  },

  /* ----- inspector ---------------------------------------------------- */
  inspect(x, y) {
    const z = this.game.zoo;
    const animal = z.animalsOnTile(x, y)[0];
    const amenity = z.amenityAt(x, y);
    const tile = z.tileAt(x, y);
    this.game.renderer.selected = { tile: { x, y } };

    let html = '';
    if (animal) html = this.animalCard(animal, z);
    else if (amenity) html = this.amenityCard(amenity);
    else if (tile && tile.type === TILE.PATH) html = `<h3>🟫 Path</h3><p class="muted">Visitors walk here.</p>`;
    else if (tile && tile.type === TILE.FENCE) html = `<h3>🚧 Fence</h3><p class="muted">Encloses habitats.</p>`;
    else {
      const enc = tile && tile.enclosureId ? z.enclosureById(tile.enclosureId) : null;
      html = enc
        ? `<h3>🟩 Enclosed Grass</h3><p>Habitat #${enc.id}, ${enc.size} tiles, ${enc.animals.length} animals.</p>`
        : `<h3>🟩 Open Grass</h3><p class="muted">Fence this in to make a habitat.</p>`;
    }

    this.el.inspectorEmpty.classList.add('hidden');
    this.el.inspectorContent.classList.remove('hidden');
    this.el.inspectorContent.innerHTML = html;

    const sellBtn = this.el.inspectorContent.querySelector('[data-sell]');
    if (sellBtn) sellBtn.addEventListener('click', () => {
      const refund = z.removeAt(x, y);
      if (refund > 0) { z.earn(refund, 'sale'); this.toast(`Sold for ${Utils.money(refund)}`, 'good'); }
      this.clearInspect();
      this.updateStats();
    });
  },

  animalCard(a, z) {
    const enc = a.enclosureId ? z.enclosureById(a.enclosureId) : null;
    const bar = (label, v, emoji) =>
      `<div class="bar-row"><span>${emoji} ${label}</span>` +
      `<div class="bar"><div class="bar-fill" style="width:${v}%;background:${this.barColor(v)}"></div></div></div>`;
    return `
      <h3>${a.def.emoji} ${a.name}</h3>
      <p class="status">${a.statusLabel()}</p>
      ${bar('Happiness', Math.round(a.happiness), '😊')}
      ${bar('Hunger', Math.round(a.hunger), '🍖')}
      ${bar('Health', Math.round(a.health), '❤️')}
      <p class="muted">Age ${a.age.toFixed(1)} days · Upkeep ${Utils.money(a.def.upkeep)}/day</p>
      <p class="muted">${enc ? `Habitat: ${enc.size} tiles, ${enc.animals.length} animals (ideal ${a.def.space}/animal)` : 'Not in a fenced habitat!'}</p>
      <button class="sell-btn" data-sell>Sell (${Utils.money(a.def.cost * REFUND_RATIO)})</button>
    `;
  },

  amenityCard(am) {
    const def = AMENITIES[am.kind];
    return `
      <h3>${def.emoji} ${def.label}</h3>
      ${def.income ? `<p>Charges visitors ${Utils.money(def.price)}.</p>` : `<p class="muted">Keeps visitors comfortable.</p>`}
      <button class="sell-btn" data-sell>Remove (${Utils.money((COSTS[am.kind] || 0) * REFUND_RATIO)})</button>
    `;
  },

  barColor(v) { return v > 60 ? '#2ecc71' : v > 30 ? '#f1c40f' : '#e74c3c'; },

  clearInspect() {
    this.game.renderer.selected = null;
    this.el.inspectorEmpty.classList.remove('hidden');
    this.el.inspectorContent.classList.add('hidden');
    this.el.inspectorContent.innerHTML = '';
  },

  /* ----- toasts ------------------------------------------------------- */
  toast(msg, type = 'info') {
    const div = document.createElement('div');
    div.className = `toast toast-${type}`;
    div.textContent = msg;
    this.el.toastWrap.appendChild(div);
    setTimeout(() => div.classList.add('show'), 10);
    setTimeout(() => {
      div.classList.remove('show');
      setTimeout(() => div.remove(), 300);
    }, 2600);
  },
};

window.UI = UI;
