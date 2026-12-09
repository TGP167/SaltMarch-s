# Air identities · Ringframe and Keelblade

Status: a concept exploration for review. It is not a style guide yet, and nothing here is in the game. The earlier Stepped Fleet Armor and Bastion Armor aircraft were not used as a starting point.

- **Models:** `aircraft.js`. Every aircraft is a function that builds faces with the shared builder in `../fleet/voxel.js`.
- **Renders:** `node concept-art/air-identities/render-air.cjs` writes the renders into `previews/` and the Blender `.obj` files into `blender/`.

## Research

Each reference was viewed as an image, not only from its page text. They are studied for one idea each; none of them is copied.

**Kestrel Compact references**

- [INTERCEPTION PATROL](https://www.deviantart.com/cutangus/art/INTERCEPTION-PATROL-123674256), CUTANGUS, 2009:
  - What it shows: annular-wing interceptors with a ducted pusher propeller inside the ring.
  - What to study: a ring wrapped around the fuselage gives an aircraft a silhouette nobody mistakes, from any angle.
  - How it's used: the ring becomes Kestrel's single repeated component. It stands on edge for interceptors and lies flat everywhere else.
- [Flying disk](https://www.deviantart.com/cutangus/art/Flying-disk-305494661), CUTANGUS, 2012:
  - What it shows: a circular-wing attack aircraft with a lift fan buried in the wing. The artist says it hovers to engage armour.
  - What to study: a lift fan sunk into a flat wing, with doors over it. Hovering is built into the planform, not bolted on.
  - How it's used: the jet-era Kestrel Condor is a delta with its fans buried in the wing.
- [Suborbital VTO/L Cargo Lifter](https://www.deviantart.com/william-black/art/Suborbital-VTO-L-Cargo-Lifter-393495379), William-Black, 2013:
  - What it shows: a long overhead structure on tall legs, with the payload slung underneath, skycrane style.
  - What to study: the load hangs under an open frame instead of sitting inside a fuselage, and the open space under the frame is part of the design.
  - How it's used: the Kestrel heavy transports are open truss gantries with tanks clamped underneath.

**Veyran Directorate references**

- [Flying Battleship Concept](https://www.deviantart.com/doctor-why-designs/art/Flying-Battleship-Concept-753761403), Doctor-Why-Designs:
  - What it shows: a flying hull with a deep keel taken from sailing ships.
  - What to study: a vertical keel below the hull makes the side profile the identifying view.
  - How it's used: every Veyran hull is a blade with a keel, and the violet lift slot runs along that keel.
- [Vertical Space Ship 20221028](https://www.deviantart.com/meganerid/art/Vertical-Space-Ship-20221028-956125267), MeganeRid, 2022:
  - What it shows: a carrier built tall and narrow instead of long and flat.
  - What to study: vertical orientation as a deliberate identity. The artist says vertical ships are underrated.
  - How it's used: Veyran aircraft are taller than they are wide. Their height carries their role, the opposite of Kestrel.
- [VTOL Gunship 20231006](https://www.deviantart.com/meganerid/art/VTOL-Gunship-20231006-986728020), MeganeRid, 2023:
  - What it shows: a gunship framed by flat, upright side plates, with weapons hung beneath them.
  - What to study: flat vertical plates as the main structure, with the weapons carried between and below them.
  - How it's used: the Veyran gunship is two blades with its accelerator hung between the keels.

## Kestrel Compact · Ringframe

1. **Philosophy:**
   - The resistance flies from fields that are hidden and keep moving. It needs aircraft that hover for a long time, land anywhere and can be repaired from common parts.
   - The common part is one **lift ring**, a ducted fan. A frame decides how many rings an aircraft carries and where.
   - It is not primitive: large ducted rings are efficient, quiet and precise in a hover.
2. **Geometric language:**
   - Circles, thin tubes and open trusses.
   - Round, light and see-through.
   - Pale bone shell, dark ducts, and an orange signal mark on each ring.
3. **From above:**
   - The rings read as **hollow circles**, and the arrangement of circles gives the role:
     - interceptor: one ring standing on edge;
     - tactical bomber: two side by side;
     - strategic bomber: four in a row, or a delta with four buried fans;
     - light transport: one parasol, or a halo;
     - heavy transport: corner rings on a gantry;
     - gunship: a small ring and a large ring in tandem.
4. **From the side:** thin horizontal lines (rings seen edge-on, spines, trusses), with the crew pod, cabin or tank hanging below.
5. **Propulsion:**
   - Lift rings set flat in the frame, plus one ring standing on edge as a pusher.
   - Early aircraft (the game's propeller types) have open fans with visible hubs and blades.
   - Advanced aircraft (the jet types) have closed fans with stator vanes, a warm glow between the vanes, and small rear outlets.
6. **Weapons:** hung below the frame, never inside it.
   - Gunship: a swinging chin cradle with twin rapid-fire cannon, plus rocket tubes under the spine.
   - Bombers: bomb cassettes slung under the belly.
   - Interceptors: guns in the nose.
7. **Armour and materials:**
   - Light shells over tube frames, protected by being dispersed and hard to catch, not by thickness.
   - The machinery is left open where it can be serviced.
8. **Without faction colours:** a ring is a circle in every view except edge-on. No Veyran aircraft has a curved outline, so Kestrel still reads in flat black.

## Veyran Directorate · Keelblade

1. **Philosophy:**
   - The empire has the better lift technology: linear lift slots that run the length of a hull's lower edge.
   - More lift needs more edge, so hulls become long, deep vertical **blades**.
   - The doctrine is to arrive in mass, hold station and strike from stand-off range with one heavy round.
   - Blades also show ground fire a narrow edge.
2. **Geometric language:**
   - Flat vertical slabs with straight edges.
   - Closed surfaces with no openings.
   - Slate hulls with a pale edge along every upward-facing edge, and a violet slot glow along the keel.
3. **From above:**
   - The blades are **lines**, and their arrangement gives the role:
     - interceptor: a single needle;
     - tactical bomber: a cross (a blade with a stub wing carrying canisters);
     - gunship: an arrowhead of two converging blades;
     - strategic bomber: a trident of three blades;
     - light transport: a blade with a troop pod on each side;
     - heavy transport: a closed tunnel.
4. **From the side:**
   - The mass is in the side view. Each role family has its own blade outline (in `BLADE` in `aircraft.js`):
     - knife: gunship and tactical bomber;
     - fin, a wedge rising to the stern: interceptor;
     - tower: strategic bomber;
     - slab: transports.
5. **Propulsion:**
   - Violet lift slots along the keel edges and vertical outlet slits in each stern.
   - Early aircraft add bolted, louvred lift boxes to the blade faces. Advanced aircraft have clean blades.
6. **Weapons:** built into the structure.
   - Gunship: a long **accelerator** pivots at its breech and drops between the keels to aim. It fires one heavy round after the channel on its top charges violet.
   - Interceptors: a needle accelerator in the bow.
   - Bombers: canisters on the stub wing (tactical) or cassettes hung below the keels (strategic).
7. **Armour and materials:** thick monolithic plate. The edges are the only detail, and the faces stay clean.
8. **Without faction colours:** tall flat-sided shapes with straight edges and keels. No Kestrel aircraft has a vertical slab.

## Roster mapping

The rows are the game's ten aircraft in `balance.aircraft`. The game has no gunship unit, so the hover gunship is the stand-alone centrepiece.

| Type | In-game name | Kestrel Ringframe | Veyran Keelblade |
|---|---|---|---|
| `fighter` | Kestrel interceptor | Dart with a ducted pusher ring | Short fin blade with lift boxes and canards |
| `jetFighter` | Kite jet interceptor | Dart with a long-chord ring wing and a jet outlet | Long fin blade with a dorsal edge and a needle accelerator |
| `bomber` | Shrike tactical bomber | Fuselage between two open lift rings, with a bomb cassette | Knife blade crossed by straight stubs, one canister a side |
| `jetBomber` | Merlin jet bomber | Two closed rings on swept stubs, twin outlets, tail fins | Knife blade, swept stubs, two canisters a side, nose needle |
| `heavyBomber` | Albatross strategic bomber | Long fuselage with a plank wing carrying four open rings | Tall tower blade with two outriggers, lift boxes and cassettes |
| `jetHeavyBomber` | Condor jet strategic bomber | Large delta with four buried fans and twin cassettes | Three parallel tower blades under one deck, with cassettes |
| `transport` | Swift light transport (4 infantry) | Troop capsule under a parasol ring | Blade with two short troop pods and lift boxes |
| `jetTransport` | Swallow jet transport (6 infantry) | Cabin inside a halo ring with four fans, with a ramp | Blade with two long troop pods and stern ramps |
| `airlifter` | Pelican heavy transport (capacity 4) | Open truss with four open rings and one medium tank slung below | Closed tunnel with lift boxes, one medium tank inside |
| `jetAirlifter` | Stork jet heavy transport (capacity 6) | Longer truss with six closed rings and two medium tanks | Longer tunnel with a stepped roof and two medium tanks |

Cargo follows the game's rules (`cargoWeights`): a medium tank weighs 3. A Pelican with capacity 4 carries one, and a Stork with capacity 6 carries two. The cargo shown is each side's existing concept medium tank, at true size.

## Scale

- Models use one unit per quarter metre, the same as every other concept.
- `previews/air-world-scale.png` shows every airframe at true size beside a trooper and the medium tank.
- Gameplay renders keep each unit's on-map footprint from today. One scale per row is chosen so the average visible area of the pair matches the footprint the Kestrel review measured. Both sides use that scale (`previews/scales.json`).
- Aircraft fly 13.6 screen pixels above their shadow, as in the game.

## Critical review, colours off

These answers come from `previews/air-outlines.png`, the untextured columns of `previews/air-lineup.png`, and `previews/fleets.png`.

1. **Can Kestrel and Veyran be told apart by geometry alone?** Yes, in every view. Kestrel is circles and open frames; Veyran is upright slabs with straight edges. In the fleet scene the two sides read apart without the labels.
2. **Can an interceptor be told from a bomber or a transport at gameplay zoom?**
   - **Kestrel: yes.** The interceptors are darts with a ring, the bombers carry two or four rings or a large delta, the light transports are a single parasol or halo, and the heavy transports are gantries with visible tanks.
   - **Veyran: partly.**
     - The interceptors (needles), the gunship (arrowhead) and the tactical bombers (cross) read clearly.
     - The strategic bombers and the transports separate by shape at close-up, but at map size they become dark multi-blade blocks that differ mostly in size and in the pale troop pods.
   - The first pass failed this test outright: Veyran's tactical bombers, light transports and gunship were all "two slabs", and Kestrel's Merlin and Condor were both deltas. I revised those before rendering the final sheets. The remaining Veyran weakness is listed under open points.
3. **Does each aircraft have a recognisable top-down outline?**
   - **Kestrel: yes.** Every row has a distinct arrangement of circles.
   - **Veyran: mostly.** The needle, cross, arrowhead, trident and pods are distinct. The two heavy transports are plain rectangles that differ only in length.
4. **Does each aircraft have a distinctive side profile?**
   - **Veyran: yes**, with four blade outlines and payloads hung below the keels.
   - **Kestrel: by design, the side view is the weaker view** (thin lines). It still shows the pod, cabin or tank hanging below.
5. **Do the two factions feel independently conceived?** Yes. They differ in what they build lift from (round ducted rings against linear keel slots), in where the mass is (plan against profile), in open against closed, and in weapons (a sustained cannon burst against one charged round).
6. **Are they believable machines?**
   - **Mostly.** No solid wing or spar covers a Kestrel fan: the cockpit pods hang ahead of the rings, and spars stop at the ring rims. The one exception is the Swift, whose capsule sits under its parasol ring, the same arrangement as a helicopter. The Veyran slots run along the keels, clear of everything.
   - **Weakest point: the Veyran slab hulls** carry no visible structure beyond edges and a band. That is intended, but it can read as a "block".
7. **Original rather than generic?**
   - Kestrel's ring-on-frame family has no common sci-fi template, and the references are 1950s-style ring wings and a Mars lifter, not game ships.
   - Veyran's vertical keel blades avoid the usual wedge-fighter and imperial-brick shapes.
   - The risk is that the heavy transport tunnel reads as a conventional box.

### Open points for the next pass, if a direction is chosen

- **Veyran strategic bombers and heavy transports:** give them a stronger plan-view shape at map size. Options are a wider trident spread for the strategic bombers, and an open tunnel roof that shows the tank for the heavy transports.
- **Kestrel side views:** consider one raised element per role, such as a taller tail ring or a dorsal sensor, to strengthen the side profile.
- **Animation:**
  - the Kestrel ring fans should spin;
  - the Veyran lift slots could pulse;
  - neither is drawn yet beyond the firing studies.
