/* ===========================================================================
 * visitors.js — guests that walk the paths, view animals, spend money.
 * ======================================================================== */

class Visitor {
  constructor(x, y) {
    this.id = Utils.uid();
    this.x = x + 0.5;
    this.y = y + 0.5;
    this.color = Utils.pick(VISITOR_COLORS);

    // Needs: 0..100, 100 = satisfied. They drop over time.
    this.hunger = Utils.rand(60, 100);
    this.thirst = Utils.rand(60, 100);
    this.bladder = Utils.rand(60, 100);
    this.energy = Utils.rand(70, 100);
    this.happiness = 60;

    this.money = Utils.rand(40, 120);
    this.spent = 0;
    this.path = [];          // queue of {x,y} path tiles to follow
    this.goal = null;        // {type, ref}
    this.animalsSeen = new Set();
    this.leaving = false;
    this.age = 0;            // minutes in the zoo
    this.repathTimer = 0;
  }

  update(dt, zoo) {
    this.age += dt;
    // Needs decay over the course of a visit, driving amenity demand.
    this.hunger  = Utils.clamp(this.hunger  - 0.40 * dt, 0, 100);
    this.thirst  = Utils.clamp(this.thirst  - 0.50 * dt, 0, 100);
    this.bladder = Utils.clamp(this.bladder - 0.45 * dt, 0, 100);
    this.energy  = Utils.clamp(this.energy  - 0.30 * dt, 0, 100);

    // Decide where to go if idle.
    this.repathTimer -= dt;
    if ((!this.goal || this.path.length === 0) && this.repathTimer <= 0) {
      this.chooseGoal(zoo);
      this.repathTimer = 2;
    }

    this.followPath(dt, zoo);
    this.updateHappiness();
  }

  // Highest-priority unmet need decides the next destination.
  chooseGoal(zoo) {
    // Critical needs first.
    const needs = [
      { stat: this.bladder, type: 'toilet', threshold: 30 },
      { stat: this.thirst,  type: 'drink',  threshold: 35 },
      { stat: this.hunger,  type: 'food',   threshold: 35 },
      { stat: this.energy,  type: 'bench',  threshold: 25 },
    ].sort((a, b) => a.stat - b.stat);

    for (const n of needs) {
      if (n.stat < n.threshold) {
        const a = zoo.nearestAmenity(n.type, this.x, this.y);
        if (a) { this.setGoal('amenity', a, zoo); return; }
      }
    }

    // If low on cash or very tired and seen plenty, head for the exit.
    if ((this.money < 10 || this.energy < 12) && this.animalsSeen.size > 2) {
      this.leaving = true;
      this.setGoal('exit', zoo.entrance, zoo);
      return;
    }

    // Otherwise go look at an animal they haven't seen.
    const target = zoo.nearestAnimalViewpoint(this.x, this.y, this.animalsSeen);
    if (target) { this.setGoal('animal', target, zoo); return; }

    // Nothing to do: wander to a random path tile.
    const p = zoo.randomPathTile();
    if (p) this.setGoal('wander', p, zoo);
  }

  setGoal(type, ref, zoo) {
    this.goal = { type, ref };
    const start = { x: Math.floor(this.x), y: Math.floor(this.y) };
    const dest = ref.path ? ref.path : { x: ref.x, y: ref.y };
    this.path = zoo.findPath(start, dest) || [];
  }

  followPath(dt, zoo) {
    if (this.path.length === 0) {
      if (this.goal) this.arrive(zoo);
      return;
    }
    const next = this.path[0];
    const nx = next.x + 0.5, ny = next.y + 0.5;
    const dx = nx - this.x, dy = ny - this.y;
    const d = Math.hypot(dx, dy);
    const step = 0.06 * dt;
    if (d <= step) {
      this.x = nx; this.y = ny;
      this.path.shift();
    } else {
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
    }
  }

  arrive(zoo) {
    const g = this.goal;
    if (!g) return;
    if (g.type === 'amenity') {
      const am = g.ref;
      const def = AMENITIES[am.kind];
      if (def.income && this.money >= def.price) {
        this.money -= def.price;
        this.spent += def.price;
        zoo.earn(def.price, 'amenity');
      }
      // Satisfy the relevant need.
      const map = { hunger: 'hunger', thirst: 'thirst', bladder: 'bladder', energy: 'energy' };
      if (def.satisfies) this[map[def.satisfies]] = 100;
      this.happiness = Utils.clamp(this.happiness + 4, 0, 100);
    } else if (g.type === 'animal') {
      const a = g.ref.animal;
      if (a) {
        this.animalsSeen.add(a.id);
        const joy = a.def.appeal * (a.happiness / 100);
        this.happiness = Utils.clamp(this.happiness + joy, 0, 100);
      }
    } else if (g.type === 'exit') {
      this.done = true;
    }
    this.goal = null;
  }

  updateHappiness() {
    // Unmet needs erode happiness.
    let drain = 0;
    if (this.hunger < 20) drain += 0.4;
    if (this.thirst < 20) drain += 0.5;
    if (this.bladder < 15) drain += 0.6;
    if (this.energy < 10) drain += 0.3;
    this.happiness = Utils.clamp(this.happiness - drain, 0, 100);
  }

  worstNeedLabel() {
    const arr = [
      ['hungry', this.hunger], ['thirsty', this.thirst],
      ['needs restroom', this.bladder], ['tired', this.energy],
    ].sort((a, b) => a[1] - b[1]);
    return arr[0][1] < 30 ? arr[0][0] : 'happy';
  }
}

const VISITOR_COLORS = ['#e74c3c', '#3498db', '#9b59b6', '#e67e22', '#16a085', '#2c3e50', '#d35400'];
