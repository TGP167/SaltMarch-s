# Air saga · Corsair and Dominion

Status: a concept exploration for review, not in the game. It replaces the Ringframe and Keelblade exploration in `../air-identities/` as the current direction; that folder is kept but is not used here.

The design approach is Star Wars military craft studied for principles, not copied.

- **Models:** `aircraft.js`. Every aircraft is a function that builds faces with the shared builder in `../fleet/voxel.js`.
- **Renders:** `node concept-art/air-saga/render-air.cjs` writes the renders and clips into `previews/` and an `.obj` file per model into `blender/`.

## Reference study

I viewed the reference images through Wookieepedia's image API. The site blocks ordinary page fetches from scripts. Each entry gives the reference and the principle taken from it.

**Rebel, Republic and civilian lineage (studied for Kestrel)**

- [T-65B X-wing](https://starwars.fandom.com/wiki/T-65B_X-wing_starfighter): the fighter is built around four big cylindrical engines. The wings exist to carry engines and wingtip cannon. A long, pointed nose sits ahead of a framed canopy. Off-white hull with coloured squadron bands.
- [BTL Y-wing](https://starwars.fandom.com/wiki/BTL_Y-wing_starfighter): the bomber is an exposed mechanical spine joining a cockpit to two big nacelles on a crossbar. The stripped plating shows how it is built, and a turret sits behind the canopy. A bomber is a different structure, not a fighter with bombs.
- [UT-60D U-wing](https://starwars.fandom.com/wiki/UT-60D_U-wing_starfighter/support_craft): the troop compartment is a box with large sliding side doors. Forward-swept wings carry the engines well clear of the cabin.
- [RZ-1 A-wing](https://starwars.fandom.com/wiki/RZ-1_A-wing_interceptor): an interceptor is mostly engine. A compact wedge has two huge engines at its rear corners and canted fins.
- [A/SF-01 B-wing](https://starwars.fandom.com/wiki/A/SF-01_B-wing_starfighter): a heavy attack craft can break symmetry with one dominant structural element, so its outline is unmistakable.
- [LAAT/i](https://starwars.fandom.com/wiki/Low_Altitude_Assault_Transport/infantry): the gunship is a broad hunched troop body with a framed cockpit, large wings and ball turrets hung where they can see the ground. It has a wide stance and visible mass.
- [LAAT/c](https://starwars.fandom.com/wiki/Low_Altitude_Assault_Transport/carrier): a heavy carrier is a spine with clamp arms that grip a vehicle underneath. The cargo becomes part of the silhouette.

**Imperial lineage (studied for Veyran)**

- [Imperial I-class Star Destroyer](https://starwars.fandom.com/wiki/Imperial_I-class_Star_Destroyer): an arrowhead plan, a stepped command tower aft, and a surface of fine machinery over a pure shape.
- [TIE/IN interceptor](https://starwars.fandom.com/wiki/TIE/IN_interceptor): big dark framed panels around a hard core. Pure geometry, symmetry, one colour.
- [Lambda-class T-4a shuttle](https://starwars.fandom.com/wiki/Lambda-class_T-4a_shuttle) and [Sentinel-class landing craft](https://starwars.fandom.com/wiki/Sentinel-class_landing_craft):
  - The transport identity is tall folding panels around a plain troop body.
  - The panels' angle changes the whole silhouette.
- [Gozanti-class cruiser](https://starwars.fandom.com/wiki/Gozanti-class_cruiser): a carrier that hangs its walkers beneath it on clamps, its hard flat hull above the load.

I confirmed these pages exist but couldn't load their images: [ARC-170](https://starwars.fandom.com/wiki/ARC-170_starfighter), [TIE/LN](https://starwars.fandom.com/wiki/TIE/LN_starfighter), [TIE/sa bomber](https://starwars.fandom.com/wiki/TIE/sa_bomber), [Kom'rk-class fighter](https://starwars.fandom.com/wiki/Kom%27rk-class_fighter), [Nu-class attack shuttle](https://starwars.fandom.com/wiki/Nu-class_attack_shuttle), [Hyena-class bomber](https://starwars.fandom.com/wiki/Hyena-class_bomber) and the [Vulture droid](https://starwars.fandom.com/wiki/Variable_Geometry_Self-Propelled_Battle_Droid,_Mark_I). I relied on general knowledge of those designs, not on viewing the images. I did not research ArtStation or DeviantArt artists for this pass.

**Why Rebel and Imperial designs read differently:**

| Rebel and Republic | Imperial |
|---|---|
| Built around engines: big cylinders with dark intakes | Built around pure forms: wedges, framed panels, stepped towers |
| Asymmetric parts and exposed machinery | Strict symmetry and closed surfaces |
| Worn off-white with coloured bands | One cold grey with black panels |
| Red bolts | Green bolts |

The factions below take that contrast as a starting point. They do not copy either side.

## Kestrel Compact · Corsair

- **Architecture:**
  - Every Kestrel aircraft is organised around big cylindrical engines. Each has a dark intake ring, a rust band, a metal collar and an orange-white exhaust (`kEngine`).
  - The engines sit on wings, crossbars or outrigger pylons. The wings exist to carry them.
- **Nose and canopy:** a long beaked nose with a framed glass canopy (`kCanopy`).
- **Stern:** a forked stern of twin booms or twin fins on every role.
- **Weapons:** ball turrets with twin barrels (`kBall` and `guns`), and long cannon with flash-suppressor tips.
- **Surface:** worn off-white hull with rust-orange bands, exposed spines, and greebles on the hump and wing roots.
- **Without colour:** cylinders, a beak and a fork.

## Veyran Directorate · Dominion

- **Architecture:**
  - Every Veyran aircraft is a faceted wedge (`vWedge`) with an arrowhead plan, a flat top, a layered top plate and a dark centre trench.
  - The stern carries blue-white slits.
- **Stance (the signature):** dark ribbed panels (`vPanel`) hang down and out from the flanks like legs. Each carries a repulsor strip along its lower edge. The panel angle sets the role's stance (`vLegs`).
- **Command:** stepped command towers (`vTower`) with a viewport slit on each step.
- **Weapons:** heavy twin cannon in ventral turrets, and cannon at the panel tips. Green bolts.
- **Surface:** cold grey hull, black panels and a single deep-red mark.
- **Without colour:** a wedge standing on splayed panels.

## Roster

The rows are the game's ten aircraft from `balance.aircraft`. The game has no gunship unit, so the hover gunship is the stand-alone centrepiece.

| Type | In-game name | Kestrel Corsair | Veyran Dominion |
|---|---|---|---|
| (none) | Hover gunship | Broad hunched troop body, framed beak cockpit, forward-swept stub wings with two big pivoting engines, ball turrets under each engine and under the chin, twin-boom forked stern | Broad wedge on four splayed panels, stepped tower aft, ventral heavy twin turret, cannon at the front panel tips, dorsal twin turret |
| `fighter` | Kestrel interceptor | Beaked fighter, two root engines, straight wings, wingtip cannon, twin fins | Small dart wedge with a faceted glass nose and wide, flat-splayed panels |
| `jetFighter` | Kite jet interceptor | Longer, swept wings, engines at the tips with long cannon ahead | Longer dart with panels raked forward into daggers |
| `bomber` | Shrike tactical bomber | Engines up front flanking the cockpit on a crossbar, exposed spine aft to the bomb magazine and a forked tail | Two decks: a crew wedge on top and a hexagonal bomb hull slung below on pylons |
| `jetBomber` | Merlin jet bomber | The same layout with armoured spine plates, longer engines and nose guns | Twin bomb hulls below, four panels |
| `heavyBomber` | Albatross strategic bomber | Deep fuselage under a straight wing with four engines, a dorsal turret and a forked tail | Large triangle with a stepped tower, panels as trailing fins and a ventral bay |
| `jetHeavyBomber` | Condor jet strategic bomber | Swept wing with paired twin-engine pods and two turrets | Larger triangle with a raised terrace and four panels |
| `transport` | Swift light transport (4 infantry) | Troop body with big open side doors, two engines on dorsal pylons, short forked tail | Wedge-nosed troop box with a lowered ramp, viewport rows, splayed panels and a raked dorsal fin panel |
| `jetTransport` | Swallow jet transport (6 infantry) | Longer body, forward-swept wings with engines at the tips, chin turret | Longer box, four panels, taller fin |
| `airlifter` | Pelican heavy transport (capacity 4) | Armoured spine with a beak cab, four outrigger engines, clamp arms around one medium tank | Twin wedge hulls joined by girders over an open bay, one tank clamped inside, four panel legs |
| `jetAirlifter` | Stork jet heavy transport (capacity 6) | Longer spine, six engines, two tanks | Longer, six panel legs, two tanks |

**Cargo:** the loads follow the game's weights. A medium tank weighs 3, so a Pelican (capacity 4) carries one and a Stork (capacity 6) carries two. The tank shown is each side's existing concept medium tank, at true size.

## Scale and camera

- **Units:** one model unit is about a quarter metre.
- **Gameplay renders:** each row keeps the unit's current on-map footprint (`previews/scales.json`), with one scale shared by both factions.
- **Flying height:** aircraft fly 13.6 screen pixels above their shadow, as in the game.
- **Firing clips:** the turrets are aimed at the target inside the model itself, so barrels and bolts line up.

## Critical review, colours off

The silhouettes were checked untextured and revised in two rounds before the final renders:
- Veyran's interceptor, tactical bomber and light transport were all "a wedge on two flaps". They became wide-panel darts, a two-deck bomber and a finned transport.
- Veyran's heavy transport hid its tank under a solid deck. It became an open girder bay.

1. **Kestrel against Veyran by geometry alone?** Yes. Kestrel is cylinders, beaks and forks; Veyran is wedges standing on splayed panels. The fleet scene reads without labels.
2. **Role at gameplay zoom?**
   - **Mostly yes.** Fighters are small; tactical bombers are long (Kestrel) or stacked (Veyran); strategic bombers are the big wing and the big triangle; transports have doors, ramps or fins; heavy transports show their tanks.
   - **Weakest pair:** the Kestrel interceptor and Kite differ mainly in wing sweep and engine position.
3. **Recognisable top-down outline?** Yes for Kestrel (cross, pi, big wing, gantry). Veyran is mostly yes: wide wings, arrowheads and an open frame. Its light transport's plan is plainer than its side view.
4. **Distinctive side profile?**
   - Veyran: yes (towers, stacked decks, fins, legs).
   - Kestrel: profiles are long and low. The forked tails and hanging turrets help, but the profile is the weaker view.
5. **Independently conceived factions?** Yes. Kestrel is built around engines and machinery; Veyran around pure form and a stance.
6. **Believable machines?**
   - Yes for Kestrel: every engine has an intake and exhaust, the turrets hang where they can see the ground, and the cargo is clamped.
   - The Veyran panels act as repulsor vanes and legs, which is the most invented element.
7. **Original rather than copied?**
   - Mostly.
   - The two closest to their references are the Kestrel interceptor, which reads strongly as a Rebel-style fighter (white, red bands, wingtip cannon), and the Veyran strategic bombers, whose triangle with a stepped tower is the Star Destroyer principle used directly.
   - If either feels too close, those are the first to push further.

**Open points:**
- Surface detail is a first pass, mostly greebles and bands. Panel lines and weathering are not done yet.
- The Kestrel fighters need stronger differences between the two variants.
- No animation beyond the firing clips: engines and repulsors don't pulse yet.
