# 🦁 Temuzoo Tycoon

A browser-based **Zoo Tycoon** clone — build habitats, stock them with animals,
lay paths and amenities, and keep both your animals and your guests happy enough
to turn a profit. Pure vanilla HTML5 Canvas + JavaScript. No build step, no
dependencies.

## Play

Just open `index.html` in any modern browser:

```bash
# from the repo root
xdg-open index.html      # Linux
open index.html          # macOS
# ...or serve it
python3 -m http.server 8000   # then visit http://localhost:8000
```

## How to play

1. **Lay paths** (🟫) from the blue entrance 🎪 so guests can walk in.
2. **Fence in** (🚧) a patch of grass to create a habitat. Any grass region
   fully surrounded by fences/paths becomes an enclosure.
3. **Buy animals** (🐰🐧🦓🦒🐘🦁🐯🐼) from the shop and place them inside the
   fence. Animals left in the open get unhappy fast.
4. Run a **path past the fence** so visitors can stop and admire the animals.
5. Add **amenities** — food 🍔, drinks 🥤, restrooms 🚻, benches 🪑 — to keep
   guests comfortable and spending.
6. Watch your **rating ⭐** climb, which draws bigger crowds and more cash 💰.

Use the speed controls (⏸ ▶ ▶▶ ▶▶▶) or **Space** to pause. **Esc** clears the
current tool. Right-click any tile to inspect it.

## Game systems

- **Enclosures** — detected by flood-filling grass regions that don't touch the
  map edge. Animals are auto-assigned to the enclosure they stand in.
- **Animal welfare** — each species wants a certain amount of *space* and
  *company* of its own kind. Mixing species or overcrowding lowers happiness,
  which lowers health and zoo appeal.
- **Visitors** — pathfind (BFS over path tiles) toward animals and amenities,
  prioritising their most urgent need (bathroom, thirst, hunger, rest). They pay
  an entry ticket and spend at stands.
- **Economy** — daily ledger of ticket + concession revenue against animal
  upkeep. Survive long enough to expand into a world-class zoo.
- **Rating (0–100)** — driven by animal welfare, species variety, amenity
  coverage and ticket-price fairness. Higher rating → more guests.

## Project layout

```
index.html        markup + canvas
style.css         UI styling
js/data.js        species, costs, tile + economy constants
js/utils.js       math/helper utilities
js/animals.js     Animal entity (needs, comfort, wandering)
js/visitors.js    Visitor entity (needs, goals, spending)
js/zoo.js         core state: grid, enclosure detection, pathfinding, economy
js/render.js      canvas rendering
js/ui.js          toolbar, animal shop, inspector, toasts
js/game.js        input handling + simulation/day loop
```

## License

MIT
