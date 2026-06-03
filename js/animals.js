/* ===========================================================================
 * animals.js — the Animal entity and its needs/happiness model.
 * ======================================================================== */

class Animal {
  constructor(speciesKey, x, y) {
    const def = SPECIES[speciesKey];
    this.id = Utils.uid();
    this.species = speciesKey;
    this.def = def;
    this.name = Utils.pick(ANIMAL_NAMES) + ' the ' + def.name;
    // Tile position (float) — animals wander within their enclosure.
    this.x = x + 0.5;
    this.y = y + 0.5;
    this.tx = this.x;
    this.ty = this.y;
    // Needs, 0..100 (100 = fully satisfied).
    this.hunger = 80;
    this.happiness = 70;
    this.health = 100;
    this.age = 0;              // in days
    this.enclosureId = null;   // assigned by zoo.recomputeEnclosures()
    this.fed = true;
    this.moveTimer = Utils.rand(0, 3);
  }

  // Called every sim-minute. `enclosure` may be null if the animal escaped /
  // its fences were removed.
  update(dt, enclosure, hasFood) {
    this.age += dt / TICKS_PER_DAY;

    // Hunger slowly decays; on-site keepers (paid via upkeep) restock food.
    this.hunger = Utils.clamp(this.hunger - 0.05 * dt, 0, 100);
    if (hasFood && this.hunger < 60) {
      this.hunger = Utils.clamp(this.hunger + 0.4 * dt, 0, 100);
      this.fed = true;
    }
    this.fed = this.hunger > 25;

    // Compute target happiness from living conditions, then ease toward it.
    const target = this.computeComfort(enclosure);
    this.happiness += (target - this.happiness) * Utils.clamp(0.05 * dt, 0, 1);
    this.happiness = Utils.clamp(this.happiness, 0, 100);

    // Health responds to hunger & happiness.
    const healthTarget = (this.hunger * 0.5 + this.happiness * 0.5);
    this.health += (healthTarget - this.health) * Utils.clamp(0.02 * dt, 0, 1);
    this.health = Utils.clamp(this.health, 0, 100);

    this.wander(dt, enclosure);
  }

  // 0..100 ideal happiness given space, company and confinement.
  computeComfort(enclosure) {
    if (!enclosure) return 10; // escaped / unfenced: miserable
    const def = this.def;

    // Space score: tiles available vs ideal for the herd.
    const animalsHere = enclosure.animals.length;
    const spacePerAnimal = enclosure.size / Math.max(1, animalsHere);
    let spaceScore = Utils.clamp(spacePerAnimal / def.space, 0, 1) * 100;

    // Social score: animals like company up to their `social` preference;
    // mismatched species reduce comfort.
    const sameSpecies = enclosure.animals.filter(a => a.species === this.species).length;
    const others = animalsHere - sameSpecies;
    let socialScore = Utils.clamp(sameSpecies / Math.max(1, def.social), 0, 1) * 100;
    if (others > 0) socialScore -= others * 15; // crowding from other species

    const hungerScore = this.hunger;

    let comfort = spaceScore * 0.4 + socialScore * 0.3 + hungerScore * 0.3;
    return Utils.clamp(comfort, 0, 100);
  }

  wander(dt, enclosure) {
    this.moveTimer -= dt;
    if (this.moveTimer <= 0) {
      this.moveTimer = Utils.rand(2, 6);
      if (enclosure && enclosure.tiles.length) {
        const t = Utils.pick(enclosure.tiles);
        this.tx = t.x + Utils.rand(0.2, 0.8);
        this.ty = t.y + Utils.rand(0.2, 0.8);
      }
    }
    // Smooth step toward target tile.
    const sp = 0.04 * dt;
    this.x += (this.tx - this.x) * Math.min(1, sp);
    this.y += (this.ty - this.y) * Math.min(1, sp);
  }

  statusLabel() {
    if (!this.enclosureId) return '⚠ Not enclosed!';
    if (this.hunger < 25) return '🍽 Hungry';
    if (this.happiness > 75) return '😀 Thriving';
    if (this.happiness > 45) return '🙂 Content';
    return '☹ Unhappy';
  }
}

const ANIMAL_NAMES = [
  'Milo', 'Bella', 'Rocky', 'Luna', 'Charlie', 'Daisy', 'Max', 'Coco',
  'Simba', 'Nala', 'Oreo', 'Pepper', 'Ziggy', 'Mango', 'Biscuit', 'Pip',
];
