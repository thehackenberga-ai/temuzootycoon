/* ===========================================================================
 * utils.js — small shared helpers.
 * ======================================================================== */

const Utils = {
  clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); },

  rand(lo, hi) { return lo + Math.random() * (hi - lo); },

  randInt(lo, hi) { return Math.floor(Utils.rand(lo, hi + 1)); },

  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },

  chance(p) { return Math.random() < p; },

  dist(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  },

  money(n) {
    const neg = n < 0;
    const s = Math.abs(Math.round(n)).toLocaleString('en-US');
    return (neg ? '-$' : '$') + s;
  },

  // Stable per-entity id generator.
  _id: 0,
  uid() { return ++Utils._id; },

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
  },

  // Four orthogonal neighbours.
  neighbors4(x, y) {
    return [
      { x: x + 1, y }, { x: x - 1, y },
      { x, y: y + 1 }, { x, y: y - 1 },
    ].filter(n => Utils.inBounds(n.x, n.y));
  },

  // Color blend toward white for a "needs met" glow, etc.
  lerpColor(hex, target, t) {
    const a = Utils.hexToRgb(hex), b = Utils.hexToRgb(target);
    const r = Math.round(a.r + (b.r - a.r) * t);
    const g = Math.round(a.g + (b.g - a.g) * t);
    const bl = Math.round(a.b + (b.b - a.b) * t);
    return `rgb(${r},${g},${bl})`;
  },

  hexToRgb(hex) {
    const h = hex.replace('#', '');
    return {
      r: parseInt(h.substring(0, 2), 16),
      g: parseInt(h.substring(2, 4), 16),
      b: parseInt(h.substring(4, 6), 16),
    };
  },
};
