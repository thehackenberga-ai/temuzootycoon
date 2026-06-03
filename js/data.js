/* ===========================================================================
 * data.js — static game data: tile types, costs, animal species definitions.
 * ======================================================================== */

const TILE = {
  GRASS: 'grass',
  PATH: 'path',
  FENCE: 'fence',
};

// Build / amenity costs and refund ratio when bulldozed.
const COSTS = {
  path: 5,
  fence: 10,
  food: 200,
  drink: 150,
  toilet: 120,
  bench: 40,
  tree: 25,
};
const REFUND_RATIO = 0.5;

// Amenity definitions. `kind` matches the tool name.
const AMENITIES = {
  food:   { emoji: '🍔', label: 'Food Stand',  price: 12, satisfies: 'hunger',  income: true },
  drink:  { emoji: '🥤', label: 'Drink Stand', price: 8,  satisfies: 'thirst',  income: true },
  toilet: { emoji: '🚻', label: 'Restroom',    price: 0,  satisfies: 'bladder', income: false },
  bench:  { emoji: '🪑', label: 'Bench',        price: 0,  satisfies: 'energy',  income: false },
  tree:   { emoji: '🌳', label: 'Tree',         price: 0,  satisfies: null,      income: false },
};

// Animal species. `appeal` drives visitor attraction & ticket value.
// `space` = ideal tiles per animal. `terrain` is the habitat decoration tint.
const SPECIES = {
  rabbit: {
    name: 'Rabbit', emoji: '🐰', cost: 150, upkeep: 4,
    appeal: 3, space: 2, terrain: 'meadow', diet: 'herbivore',
    color: '#d9c3a5', social: 2,
  },
  penguin: {
    name: 'Penguin', emoji: '🐧', cost: 400, upkeep: 9,
    appeal: 6, space: 3, terrain: 'ice', diet: 'carnivore',
    color: '#cfe8ff', social: 4,
  },
  zebra: {
    name: 'Zebra', emoji: '🦓', cost: 600, upkeep: 12,
    appeal: 7, space: 4, terrain: 'savanna', diet: 'herbivore',
    color: '#e8d9a0', social: 3,
  },
  giraffe: {
    name: 'Giraffe', emoji: '🦒', cost: 900, upkeep: 16,
    appeal: 9, space: 5, terrain: 'savanna', diet: 'herbivore',
    color: '#e3c98c', social: 2,
  },
  elephant: {
    name: 'Elephant', emoji: '🐘', cost: 1500, upkeep: 25,
    appeal: 12, space: 7, terrain: 'savanna', diet: 'herbivore',
    color: '#cdbfae', social: 3,
  },
  lion: {
    name: 'Lion', emoji: '🦁', cost: 1800, upkeep: 30,
    appeal: 14, space: 6, terrain: 'savanna', diet: 'carnivore',
    color: '#e0b96a', social: 3,
  },
  tiger: {
    name: 'Tiger', emoji: '🐯', cost: 2200, upkeep: 35,
    appeal: 16, space: 6, terrain: 'jungle', diet: 'carnivore',
    color: '#e8a85a', social: 1,
  },
  panda: {
    name: 'Panda', emoji: '🐼', cost: 3000, upkeep: 45,
    appeal: 20, space: 6, terrain: 'jungle', diet: 'herbivore',
    color: '#d7d2c9', social: 1,
  },
};

// Terrain tints for habitat backgrounds.
const TERRAIN_COLORS = {
  meadow:  '#7cb86a',
  ice:     '#bfe2f0',
  savanna: '#cdb87a',
  jungle:  '#4e8c52',
};

const GRID_W = 30;
const GRID_H = 20;
const TILE_SIZE = 32;

// Economy / simulation constants.
const TICKS_PER_DAY = 1440;   // sim-minutes in a day
const OPEN_HOUR = 8;
const CLOSE_HOUR = 20;
const STARTING_CASH = 5000;
