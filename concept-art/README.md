# Concept art index

Concept work only. Nothing here is loaded by the game.

- **Kestrel Compact faction · Stepped Fleet Armor style** (approved concept direction):
  - Guide: [`fleet/UNIT_ART_STYLE.md`](fleet/UNIT_ART_STYLE.md). Follow it for any "Make a Kestrel Compact ..." request.
  - Approved gunship, hover tank and carrier: `fleet/units.js`, renders in `fleet/previews/`.
  - The full roster against the current game models: `kestrel/roster.js`. Comparison sheets and battlefields are in `kestrel/previews/` (`node concept-art/kestrel/render-roster.cjs`).
- **Veyran Directorate faction · Bastion Armor style** (imperial counterpart, concept):
  - Guide: [`veyran/BASTION_ARMOR_STYLE.md`](veyran/BASTION_ARMOR_STYLE.md). Follow it for any "make a Veyran Directorate unit" request.
  - Models: `veyran/directorate.js`. Kestrel-against-Directorate sheets, the gunship pair, the silhouette test and the encounter are in `veyran/previews/` (`node concept-art/veyran/render-versus.cjs`).
- **Air saga · Kestrel Corsair against Veyran Dominion** (current aircraft exploration, built on Star Wars design principles; for review, not a guide yet):
  - Design notes, references and critical review: [`air-saga/AIR_SAGA.md`](air-saga/AIR_SAGA.md).
  - Models: `air-saga/aircraft.js`. Renders and clips are in `air-saga/previews/`, and Blender `.obj` files are in `air-saga/blender/` (`node concept-art/air-saga/render-air.cjs`).
- **Ground saga · Kestrel Corsair against Veyran Dominion on the ground** (current ground exploration for all 29 ground rows; for review, not a guide yet):
  - Design notes, references and critical review: [`ground-saga/GROUND_SAGA.md`](ground-saga/GROUND_SAGA.md).
  - Models: `ground-saga/vehicles.js`. Renders and clips are in `ground-saga/previews/`, and Blender files (`.obj` and `ground.blend`) are in `ground-saga/blender/` (`node concept-art/ground-saga/render-ground.cjs`).
- **Air identities exploration · Kestrel Ringframe against Veyran Keelblade** (superseded by the air saga; kept for reference):
  - Design notes, references and critical review: [`air-identities/AIR_IDENTITIES.md`](air-identities/AIR_IDENTITIES.md).
  - Models: `air-identities/aircraft.js`. Renders, firing clips and the fleet scene are in `air-identities/previews/`, and Blender `.obj` files are in `air-identities/blender/` (`node concept-art/air-identities/render-air.cjs`).
- **Realistic render test** (Blender Cycles, Call of War-style pre-rendered sprites; for review):
  - The live game's light tank with the secondary gun, exported unchanged from `models.js`, then rendered with painted-steel materials, grime, edge wear, track dust and a soft shadow at the game's camera angle.
  - Run `node concept-art/realistic/export-game-tank.cjs`, then `MODEL=game-tank PREFIX=game flatpak run org.blender.Blender -b --factory-startup --python concept-art/realistic/render.py`, then `python3 concept-art/realistic/compose.py`.
  - The comparison is `realistic/previews/realistic-compare.png`.
  - Role conversions of the L1 concept (`light-tank-l1.js`, `variant` mineClear or thermobaric): `node concept-art/realistic/export-concept-tank.cjs --l1 --variant=mineClear`, render with `MODEL=l1-mineClear PREFIX=mineClear CAMO=1 DIRS=0`, and likewise for thermobaric. The comparison is `realistic/previews/variants-compare.png`.
- Earlier hover-faction explorations, superseded: `../concept/hover/`.
