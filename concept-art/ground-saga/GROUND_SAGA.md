# Ground saga · Corsair and Dominion on the ground

Status: a concept exploration for review. Nothing here is in the game, and no live asset, roster definition or behaviour was changed.

This is the ground half of the air saga (`../air-saga/`). It shares that work's palettes and helpers, so each faction reads as one army across air and ground.

- **Models:** `vehicles.js`. Each chassis is a function that builds faces with the shared builder in `../fleet/voxel.js`. `GROUND_ROWS` maps every ground roster row to its models.
- **Renders:** `node concept-art/ground-saga/render-ground.cjs` writes `previews/` and one `.obj` and `.mtl` file per row into `blender/`.
- **Blender:** running `blender/make-blend.py` builds `blender/ground.blend`, with one model per chassis in two rows (Kestrel, then Veyran).

## Reference study

I viewed the images through Wookieepedia's image API. The site blocks ordinary page fetches from scripts. Each reference below gives the principle taken from it, not its shape.

| Reference | Principle taken |
|---|---|
| [AT-AT](https://starwars.fandom.com/wiki/All_Terrain_Armored_Transport), [AT-ST](https://starwars.fandom.com/wiki/All_Terrain_Scout_Transport) | Height and stance are identity. A tall head on a low base reads as "sensor" or "command" at any distance. |
| [TX-225 Occupier](https://starwars.fandom.com/wiki/TX-225_GAVw_%22Occupier%22_combat_assault_tank) | A long flat slab hovering on low repulsors, guns set into the hull. Imperial ground armour is flat, hard and low. |
| [AT-TE](https://starwars.fandom.com/wiki/All_Terrain_Tactical_Enforcer), [AT-RT](https://starwars.fandom.com/wiki/All_Terrain_Reconnaissance_Transport) | Many legs along a hull make a comb in profile. The drive system is the silhouette. |
| [TX-130 Saber](https://starwars.fandom.com/wiki/TX-130_Saber-class_fighter_tank), [T2-B](https://starwars.fandom.com/wiki/T2-B_Repulsor_Tank/Legends), [AAC-1](https://starwars.fandom.com/wiki/AAC-1_speeder_tank) | The body is slung between separate drive pods, so the gap shows. A fast tank is long and narrow with a beak. |
| [HAVw A6 Juggernaut](https://starwars.fandom.com/wiki/HAVw_A6_Juggernaut) | Big exposed wheels on a tall, narrow hull, with the command cab raised. |
| [Self-Propelled Heavy Artillery](https://starwars.fandom.com/wiki/Self-Propelled_Heavy_Artillery), [UT-AT](https://starwars.fandom.com/wiki/Unstable_Terrain_Artillery_Transport) | Artillery is a long platform built to carry one huge barrel, braced by many contact points. |
| [AAT](https://starwars.fandom.com/wiki/Armored_Assault_Tank_Mk_I), [NR-N99 Persuader](https://starwars.fandom.com/wiki/NR-N99_Persuader-class_droid_enforcer), [OG-9 spider droid](https://starwars.fandom.com/wiki/OG-9_homing_spider_droid) | Separatist hardware has one dominant geometric idea per machine: a crescent, a giant wheel, a sphere on legs. |
| [74-Z speeder bike](https://starwars.fandom.com/wiki/74-Z_speeder_bike), [Multi-Troop Transport](https://starwars.fandom.com/wiki/Multi-Troop_Transport) | A scout is a speeder, not a small tank: long outrigger vanes and an open seat. A troop carrier is a tall body with doors. |
| [Clone trooper](https://starwars.fandom.com/wiki/Clone_trooper), [Stormtrooper](https://starwars.fandom.com/wiki/Stormtrooper), [B1 droid](https://starwars.fandom.com/wiki/B1-series_battle_droid) | Infantry repeat their army's vehicle language at human scale. |

The [Corporate Alliance tank droid](https://starwars.fandom.com/wiki/Corporate_Alliance_tank_droid) page exists but has no lead image, so I relied on general knowledge of it. I did not research ArtStation or DeviantArt for this pass.

## Kestrel Compact · Corsair: machinery you can see

- **Drive:** every vehicle rides on separate drive units joined to the body by exposed struts:
  - **Track pods** (`kTrackPod`): road wheels showing under an off-white skirt.
  - **Wheel drums** (`kDrum`).
  - **The scout's single engine.**
- **Stern:** big cylindrical engines (`kEngine` from the air saga) sit on the deck and make a forked stern, as on the aircraft.
- **Bow:** a beaked glacis with a framed canopy, often offset to port.
- **Weapons:** ball turrets and lozenge turrets; long barrels with flash suppressors; red bolts.
- **Surface:** worn off-white with rust bands.
- **Without colour:** pods, cylinders, a beak.

## Veyran Directorate · Dominion: pure form on a stance

- **Hull:** a blunt arrowhead (`vHull`) floats on repulsors, with a layered top plate, a centre trench, a dark waist band and blue-white stern slits.
- **Stance (the signature):** dark ribbed panels hang down and out to the ground like legs, as on the aircraft. Their count, angle and length set the role:
  - wide and flat for the light tank
  - four for the MBT
  - six for the heavy
  - raked back for the fast wheeled vehicle
  - a comb of eight for the crawler artillery
  - a full curtain for the carrier
- **Turrets:** stepped hexagonal tiers with a viewport slit on every step. Green bolts.
- **Surface:** cold grey with black panels and one deep-red mark.
- **Without colour:** a stepped slab standing on splayed panels.

## Roster

The rows are every ground row in `../kestrel/roster-data.js`, with in-game names. Fittings and gun families are variants on each chassis. Every chassis has its own hull and drive, not just a different turret.

| Chassis (rows) | Kestrel Corsair | Veyran Dominion |
|---|---|---|
| Infantry (7 kits) | Round helmet with a framed visor and a beaked brow; canister pack; rust band | Stepped helmet with a crest and a black face panel; black shoulder panels hanging down and out; flat pack |
| Light tank (bare, standard, fittings) | **Runner:** short rear pods, a long needle cab ahead of them, a ball turret, one big engine between the pods. Fittings add a hull ball gun, plates and twin boost engines | **Dart:** a low arrowhead on one pair of wide, flat panels and a single hex tier with thin twin guns. Fittings add a side gun pod, black flank plates and a longer stern |
| Medium tank (MBT) | Two big pods, a beaked body on struts, an offset canopy, a lozenge turret, a commander's ball, twin engines | An arrowhead on four panels, a two-tier stepped turret, twin heavy cannon |
| Heavy tank | Four corner pods with machinery in the gap, a chin ball turret, a two-tier turret with the heavy cannon and a side ball, two big engines | **Ziggurat:** a wide lower deck and a stepped-back upper deck, six panels, a three-tier tower with one heavy cannon, sponson twins |
| Wheeled gun vehicle | Six wheel drums on arms, a tall narrow hull, a high cab, a small aft turret | A needle hull on four panels raked hard back (a runner's stride), a low aft turret |
| Lynx Scout (bare, roof gun) | A speeder built around one engine, a framed windscreen, outrigger vanes ahead; twin pintle gun | A small sled carrying a tall stepped sensor head and mast; twin guns under the brow |
| Marten Carrier (bare, roof gun, support turret) | A hunched troop body on pods, open side doors, a lowered ramp, big roof engines; pintle twin or ball turret | A tall troop box with a curtain panel each side, a viewport row, a stepped command tier, a fin, a lowered ramp; dorsal twin or hex turret |
| Ridge towed (field, howitzer, long) | Two drums, a split trail to spades, a two-plate shield; the long howitzer gets a second axle; two crew | A floating hex cradle, stabiliser panels trailing back as spades, black shield panels; two crew |
| Bracken wheeled (bare, field, howitzer) | Cab-forward gun truck: four drums, a flat bed, stabiliser jacks | **Open frame:** twin hull beams joined by girders, a command arch, four raked panels |
| Cairn tracked (bare, field, howitzer, long, rocket) | Two long pods carrying an exposed girder spine, an offset cab, a stern stabiliser blade | **Crawler:** a flat slab on a comb of short panels, wide stabiliser panels braced flat at the stern, a vertical launch block for rockets |

**Gameplay scale:** each row keeps the on-map size the unit has today, with one scale per row shared by both factions (`previews/scales.json`). Infantry stay larger than true scale, as in the game.

## Silhouette passes

**Stage 1 (blockouts, flat black):** two problems found and fixed.
- The Kestrel light tank was a small medium tank. It became the runner: short pods and a long needle cab.
- The Veyran Cairn had the same plan as the Veyran MBT. It became the crawler.

**Stage 2:**
- The two Marten Carriers were both boxes with a ramp. The Kestrel carrier got big roof engines that make the forked stern; the Veyran carrier got a stepped command tier and a fin.
- The Veyran helmet crest was raised so the two troopers' outlines differ.

## Final review, colours off

1. **Faction from geometry alone?** Yes. Kestrel is separate pods or drums, cylinders and a beak. Veyran is a slab standing on splayed panels with stepped tiers. The battlefield render reads without labels.
2. **Role at gameplay zoom?**
   - **Mostly yes.** Heavies are the largest and most stepped, the scouts are tiny and odd-shaped, carriers are tall boxes, and artillery shows its barrel.
   - **Weakest:** the Cairn's bare chassis against its field gun, because the fitting is low. The light tank's bare chassis against its standard version is separated only by the turret, as in the game.
3. **Distinctive outline per vehicle?** Yes per chassis, in both top and side view (`ground-outlines.png`). Within a chassis, the variants are the same hull by design, because the game treats them as fittings.
4. **Believable mobility?**
   - Kestrel: yes. Tracks have road wheels, wheels have arms, and the stabilisers reach the ground.
   - Veyran: the repulsor panels are invented, but they follow one rule everywhere: they touch the ground and glow at the edge, and their stance matches the role.
5. **Integrated weapons?** Yes for turrets, sponsons and artillery: barrels come out of mantlets and mounts and aim from the model. The pintle guns on the scouts and carriers are small and read as add-ons, which they are.
6. **Engineered military machine?** Mostly yes. Kestrel is the more convincing: its struts, engines and greebles show how it works. Veyran's surfaces are cleaner by intent, with a flank band, panel joints and deck clutter as the detail.
7. **Star Wars-inspired without copying?**
   - Yes. There are no walkers, because the roster has none.
   - The Kestrel runner light tank is the closest to a reference (TX-130 Saber).
   - The Veyran carrier sits near the Imperial troop transport.
8. **Two factions distinct across the whole roster?** Yes. Every row pairs pods, drums or an engine against panels, and off-white and rust against grey and black.

**Open points:**
- Surface detail is a first pass. There is no weathering, and the track treads don't animate.
- In the clip, infantry use their kit's static pose with a bob, not a walk cycle.
- The Kestrel carrier's roof engines make it look heavier than its role. If that hurts role reading, shrink them first.

## Files

- **`previews/showcase-mbt.png`, `previews/showcase-heavy.png`:** section A. Three-quarter, top and side views, plus the same views untextured.
- **`previews/ground-lineup.png`:** section B. All 29 rows: colour, untextured and gameplay, for both factions.
- **`previews/ground-outlines.png`:** one row per chassis, top and side views, flat black.
- **`previews/ground-world-scale.png`:** every chassis at true size beside a trooper.
- **`previews/battlefield.png`, `previews/battlefield-labelled.png`, `previews/kestrel-force.png`, `previews/veyran-force.png`:** section C. Groups over the map terrain at gameplay zoom, with infantry beside the vehicles.
- **`previews/advance-kestrel.gif` / `.webm`, `previews/advance-veyran.gif` / `.webm`:** moving and firing, at 2× gameplay zoom.
- **`blender/`:**
  - 58 `.obj` and `.mtl` pairs (File > Import > Wavefront).
  - `ground.blend` (File > Open).
