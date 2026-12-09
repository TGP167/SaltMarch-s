# Kestrel Compact · Stepped Fleet Armor

**Faction:** Kestrel Compact. **Art style:** Stepped Fleet Armor. This is the guide to follow for any request like "Make a Kestrel Compact scout", "a Kestrel Compact unit" or "a unit in the Stepped Fleet Armor style".

The faction's units are heavy, clean, boxy machines. Ground vehicles hover just above the terrain, infantry walk, and aircraft hold position in the air. Every unit is a set of faceted 3D shapes drawn onto a coarse pixel grid. This guide is enough to build a new unit without a reference image.

Status: concept, not yet in the game. The game still draws its current models until the conversion is approved.

Code in this folder:
- `voxel.js`: palette, builder, cameras, light, cast shadows and rasteriser.
- `units.js`: the approved gunship, hover tank and troop carrier.
- `scene.js`: the map lineup, the clip and the style sheet.
- `render.cjs`, `render-plates.cjs`: write everything into `previews/`.

The full roster (infantry, armour, artillery and air equivalents of every current unit) is in `../kestrel/roster.js`. Its comparison sheets are in `../kestrel/previews/`.

**Counterpart faction:** the Veyran Directorate (the imperial opposition), in the **Bastion Armor** style. Its guide is [`../veyran/BASTION_ARMOR_STYLE.md`](../veyran/BASTION_ARMOR_STYLE.md). Kestrel is warm grey, oxide red, amber glow, overlapping plates and offset blocks. The Directorate is blue-black and iron, pale ceramic fronts, cyan glow, and a symmetric spine between two shoulders.

## Approved reference renders

| Unit | Render |
|---|---|
| Hover gunship (Kestrel Compact jet tactical bomber) | `previews/gunship-closeup.png`, `previews/style-rules-front.png` |
| Hover tank | `previews/tank-closeup.png`, `previews/plates-before-after-tank.png` (right column) |
| Troop carrier | `previews/carrier-closeup.png`, `previews/plates-before-after-carrier.png` (right column) |
| All three at gameplay zoom | `previews/plates-map-lineup.png` |

![Gunship with labelled rules](previews/style-rules-front.png)
![Gameplay-zoom lineup](previews/plates-map-lineup.png)

## Settled rules at a glance

- **Compact silhouettes.** Nothing projects past the hull outline except short weapon housings.
- **Overlapping angular plates.** Plates at stepped heights, with clipped corners and bevelled tops.
- **Recessed joints.** Dark gaps between panels; openings sit at the back of raised frames.
- **Tucked-in lift engines.** Belly vents, low side slots and a framed stern outlet cluster. Never engine pods.
- **Weapons seated close to the body.** A housing in a recess or turret front, with a short, heavy muzzle.
- **Palette, scale and light:** sections 2 and 3 below.

## Core principle

**Keep the outer silhouette compact. Show how the vehicle is built through overlapping plates, recessed joints, and localized mechanical detail.**

## 1. Silhouette first

1. **Facing.** The front and the back are different shapes, never mirror images.
   - The front is stepped or sloped: a lower prow, then a raised step set back above it.
   - The rear is squarer and holds the thrust outlets in a framed recess.
   - At normal map zoom you must be able to tell which way the unit points.
2. **A few broad masses at different heights.** Use two to four boxy armour blocks, each a step above the last: lower hull, upper hull or wrap plate, then a turret or command section. Clip every corner (the `cut` value). Taper between masses; don't butt them together.
3. **A continuous outline from above.** No engine pods and no outriggers. Weapon housings may stand at most about 1 unit outside the hull line. Gun barrels may reach about 3 units past their housing on side mounts and about 12 on a tank's main gun.
4. **Role in the proportions.** Use the lengths and widths below. Model units are about a quarter of a metre; a trooper is 7 units tall.

| Role | Length | Width | Height above hover | Hover height | Signature |
|---|---|---|---|---|---|
| Trooper | about 2 | about 2 | 7 (on foot) | 0 | Helmet, pack, boots |
| Scout | 14–18 | 8–10 | 4–5 | 2 | Narrow and short, one offset sensor or cockpit block, sharp prow |
| Hover tank | 24–26 | 15 | 8 to the turret top | 2 | Broad and low, wide flat turret carrying a long gun forward |
| Troop carrier | 30–32 | 13 | 10–11 | 2 | Tall box compartment, side squad door, rear ramp |
| Gunship | 40–42 | 13 | 12 to the mast | 26 (aircraft) | Stepped nose, raised offset command section, gun recesses along the lower sides |

## 2. Palette

| Token | Hex | Use |
|---|---|---|
| `armor` | `#8a8479` | Warm grey: the main broad plates |
| `armorLight` | `#a19b8e` | Wrap plates, recess frames, raised edges |
| `armorDark` | `#6d685f` | Lower hull and secondary masses |
| `recess` | `#34322f` | Charcoal: the floor of every recess, gun collars |
| `void` | `#1d1c1b` | Openings: muzzles, outlet throats, vent gaps |
| `seam` | `#4a4741` | Panel seams, grilles, louvres |
| `gun` | `#59564f` | Weapon housings: the armour family, one step darker |
| `metal` | `#76726a` | Exposed mechanisms: barrels, rams, hinges, masts |
| `stripe` | `#8e4a3c` | Muted oxide-red identification stripe and faction mark |
| `glass` | `#3e4b4c` | Vision blocks and windows |
| `glow` | `#d9963f` (emissive) | Restrained amber thrust and lift glow |
| `glowHot` | `#f2be6a` (emissive) | Glow core only, small |
| `wear` | `#b9b3a5` | Worn paint on a few exposed plate edges only |

Colour rules:
- **Keep broad surfaces quiet.** Each plate is one flat colour and the light does the shading. Put detail only where panels meet or something moves.
- **One accent:** the oxide-red stripe. Use one wrapping band per vehicle, plus the faction mark on each side. The stripe follows the hull surface; it never stands proud of it like a fin.
- **Amber appears only where thrust comes out:** the belly vents, the side thrust slots and the rear outlets. It never appears on weapons.
- **Shadows:** a darkened, translucent copy of the outline on the ground, never black.

## 3. Camera, scale and light

- **Game camera (three-quarter).** A model point `[x, y, z]`, with x toward the nose, y toward starboard and z up, maps to the screen like this:
  - `h = x·sin(H) + y·cos(H)`
  - `screen x = (x·cos(H) − y·sin(H))·scale`
  - `screen y = (h·0.48 − z·0.877)·scale`
  - depth = `h·0.877 + z·0.48`
- **Preview heading:** H = 0.58 rad. On the map, H turns the unit along its road; `headingFor` gives the angle.
- **Scale:**
  - Gameplay zoom is **2.3 px per model unit**.
  - Close-ups use 9–12 px per unit.
  - Style sheets use 6–7 px per unit.
- **Orthographic checks:** `top` (nose right) and `side` (from starboard, nose right) views in `renderFaces` measure how far parts project.
- **Light** (the game's formula):
  - `light = 0.68 + 0.52·max(0, ±(−0.46·(nx·cos H − ny·sin H) + 0.24·(nx·sin H + ny·cos H) + 0.85·nz)/|n|)`.
  - The sign turns the face toward the camera.
  - Emissive colours (`!` prefix) render at a fixed brightness of 1.05.
- **Cast shadows:**
  - `renderFaces` builds a depth map from the light (`shadowMap`, from the same light direction as the face shading).
  - Any armour between a point and the light darkens it to 66%.
  - This is what makes lips, steps, recesses and the turret ring read as depth. Design geometry so that light falls *into* joints.
- **Hovering:**
  - Ground vehicles sit with their lowest part at z = 2. The gap and the separated ground shadow show the hover.
  - The gunship flies at z = 26.
  - Allow a bob of ±0.45 units at most.

### Finer pixels where they earn it

- At gameplay zoom, broad plates, outlines and the stripe carry the read.
- Small parts are drawn as true geometry, so they come through on the pixel grid in close-ups:
  - bevels: the `cut` of 0.5–2 units;
  - frames: 0.3–0.5 units;
  - seams: 0.06–0.12 wide;
  - grilles: 0.2-unit slats on a 0.8 pitch;
  - outlet collars and muzzles: rings of 10–14 sides.
- Detail never has to read at 2.3 px per unit. It must not add noise there either, so keep it to the edges of plates.

## 4. Building blocks (in `voxel.js`)

| Helper | What it makes | Rule it enforces |
|---|---|---|
| `hull(stations)` | Lofted cross-sections `[x, width, zBottom, zTop, cut]` along x | Tapers, steps and clipped corners in one continuous mass |
| `box(...)` / `plate(...)` | Clipped boxes and octagon sections | Every corner clipped |
| `sidePlate` / `endPlate` | Plates on a side or end face | Wrap plates, the stripe, ramps |
| `sideRecess(x0, x1, z0, z1, y, sign)` | A charcoal floor inside a raised armour frame | Machinery sits *in* the armour |
| `outlet(x, y, z, r)` | Collar, dark throat and amber core on a rear face | The thrust outlet look |
| `liftVent(x, y, z, l, w)` | A framed belly slot with louvres and glow | Lift stays inside the outline |
| `mark(x, y, z, s, sign)` | The faction mark: a raised bar between two blocks over a base bar | One per side, in `stripe` |
| `mount(at, yaw, pitch, draw)` | A part that turns | Gun mounts and moving parts |

## 4a. Assembling armour from plates

A smooth, single-piece shell reads as moulded plastic. Build every vehicle from heavy plates you could unbolt.

1. **Break every long surface into two or three plates at different heights.** On the gunship roof:
   - an overlapping nose cap;
   - a raised midship deck around the command position;
   - a lower aft engine deck.

   Each step is 0.4–0.8 units, enough to cast a shadow line at gameplay zoom.
2. **Overlap, don't butt.**
   - An upper plate overhangs the plate below it by 0.3–0.6 units: the nose cap over the nose, the roof plate over the turret cheeks, the gun-port lip over the housing.
   - The overhang casts the shadow that shows the plate's thickness.
3. **Recessed joints between panels.**
   - Leave a 0.4–0.6 unit gap between side panels.
   - Fill it with `void` at the hull face, and stand the panels 0.4–0.5 units proud.
   - Two or three big panels per side are enough; never a field of small ones.
4. **A heavier lower plate.** On ground vehicles a thicker lower plate (0.7–0.8 proud) carries the lift outlets, so the lift visibly sits in the heaviest armour.
5. **Openings show the armour's thickness.**
   - Doors, ports and grilles sit at the back of a frame that stands 0.6–0.8 units proud.
   - A threshold or lip plate with a visible top face marks the depth.
   - Grilles sit in a pit at least 0.6 deep, with raised walls, so the wall shades part of the slats.
6. **Turrets are assemblies.**
   - A dark core; angular cheek plates in `armorLight` with a 0.5–0.6 bevel; a roof plate; a separate rear bustle behind a joint.
   - The turret sits on a dark ring set in from its edge, leaving a shadow line between turret and hull.
7. **Stripes follow construction.** The oxide-red band runs along a step between plates (the turret roof's step face, across the nose cap). It never floats on a flat face.
8. **Keep some broad faces quiet.** At least one large plate per side has nothing on it, so the eye can judge the armour thickness at its edges.
9. **Wear sparingly.** A thin `wear` strip goes only on the most exposed top edges: deck rims, cheek fronts, lips and the threshold. Use three to six strips per vehicle, never all over.
10. **Detail stays local.** Seams, grilles, slats and hinges cluster where plates meet or parts move. A few structural breaks that survive at 2.3 px per unit beat rows of rivets.

## 5. Fitting propulsion into the hull

1. **Lift** comes from belly vents (`liftVent`) inside the hull outline, two to six of them by length. From the side, add low slots (`sideRecess`) with a thin amber strip set back inside. The glow stays a thin line, never a pool.
2. **Rear thrust** comes from outlets clustered in one framed recess on the stern face:
   - 2-3-2 on the gunship;
   - 3 in a row on the tank;
   - 2 above the ramp on the carrier.
3. **The stern tapers around the outlets.** The last hull station is narrower and lower than the one before, so the armour visibly wraps the engine.
4. **No engine pods or outriggers.** From above, nothing propulsive sticks out of the outline.

## 6. Fitting weapons into the armour

1. **Every weapon sits in a housing**, a clipped box in `gun` grey with an `armorLight` cap.
   - The housing is seated in a `sideRecess` or turret front whose frame matches the surrounding plates.
   - The housing carries the visual weight, not the barrel.
2. **Muzzles are short and heavy.**
   - Side mounts: barrel radius 0.36 (twin) and a muzzle 4.1 units from the pivot.
   - Heavy chin gun: radius 0.55.
   - Tank main gun: radius 0.55 and about 11 units long.
   - Every muzzle ends in a `recess` collar with a `void` bore, so it reads as an opening, distinct from the round amber outlets.
3. **Leave room to turn.**
   - Side mounts turn up to 75° either side of the recess's outward direction and dip up to 65°.
   - A chin mount turns up to 90° either side.
   - A mount that can't reach the target does not fire.
4. **Separate what fires from what lifts.**
   - Weapons: grey housings with dark round bores.
   - Thrust: amber cores, framed slots and belly vents.

## 7. Markings and details

- **ID stripe:** one oxide-red band wrapping the hull just behind the nose, or across the turret on a tank. It is about 1.2–1.4 units wide and flush with the surface.
- **Faction mark:** one per side, low on the wrap plate or hull side, 0.6–0.75 units in scale.
- **Hatches:** 2.6–3.2 units square on hull tops, 0.3 thick.
- **Squad door:** sized for a trooper, about 4.4 × 6.8 units inside a frame, with a vision block and a step.
- **Ramps:** framed, with a hinge rod and tread slats every 0.9 units.
- **Seams and grilles** go only where panels meet or something moves: the edges of wrap plates, around hatches, over engine decks.

## 8. Recipe for a new unit

1. **Pick the role row** from the table in section 1 and set the hover height.
2. **Lower hull:** use `hull()` with four or five stations. Make the front steps and the stern taper first, and check the top and side views before adding anything else.
3. **Upper mass:**
   - a wrap plate or top plate in `armorLight`;
   - then the role's raised mass: a turret, a command section, or a compartment roof with a spine.
4. **Propulsion (section 5):** belly vents, side slots, and the stern outlet recess.
5. **Weapons (section 6):** recess, housing, short muzzle and turning limits.
6. **Plates (section 4a):**
   - split the long surfaces;
   - overlap the upper plates;
   - recess the joints and openings;
   - add a heavier lower plate;
   - add a few wear strips.
7. **Markings (section 7):** stripe, marks, hatches and doors.
8. **Check it:**
   - Nothing sticks out of the top-view outline except housings (up to about 1 unit) and barrels (within their limits).
   - The front and back are different shapes.
   - At 2.3 px per unit on the map, the role and the facing read without a label.
   - Amber appears only on thrust.
   - In the cast-shadow render, every plate step, lip and joint shows a shadow line, and some broad faces stay quiet.

## 9. Reference renders

- `previews/style-rules-front.png`, `style-rules-rear.png` and `style-rules-side.png`: the gunship labelled with each rule.
- `previews/old-vs-new.png`: the previous gunship against this one, in three-quarter, top and side views at one scale.
- `previews/map-lineup.png` and `plates-map-lineup.png`: the gunship, tank and carrier at gameplay zoom.
- `previews/plates-before-after-gunship.png`, `-tank.png` and `-carrier.png`: the first pass against the plate pass, same renderer and camera.
- The building helpers for plates are `bevelBlock` and `mirror` in `units.js`. `units-v1.js` is the frozen first pass, kept for comparisons.
- `previews/gunship-attack.webm` and `.gif`: the hover-and-fire clip.

## 10. Infantry rules

- **On foot, 7 units tall.** No hover.
- **Helmet:**
  - angular plates in `armor`, with a lighter brow plate and side plates;
  - a dark visor slit.
- **Torso:** an overlapping chest plate over a darker abdomen plate.
- **Shoulders:** angular pauldrons in `armorLight`.
- **Joints:** dark fabric (`recess`, `cloth`) at the neck, shoulders, knees and hips.
- **Recognition stripe:** an oxide-red band on the left pauldron only.
- **Readability at map size:** keep the head, shoulders, arms and stride separate. Legs part in a stride; arms hold the weapon away from the body.
- **One visible distinction per role:**

| Role | Distinction |
|---|---|
| Standard (rifle) | Upright, rifle held at the ready |
| Submachine gun | Crouched, leaning forward, short weapon held level |
| Support weapon | Wide stance, heavy tube on the right shoulder |
| Grenades | Throwing arm raised high above the helmet, a row of pouches on the chest |
| Light field pack | No backpack, longest stride |
| Protective gear | A tall angular shield on the left arm, bigger pauldrons, a lighter chest plate |
| Engineer | A tool pack with a mast antenna and a spade |

## 11. Artillery rules

- **Field pieces stay separate equipment.** A towed gun becomes a low hover sled with an angular two-plate gun shield. Two troopers stand beside it: one at the breech side, one facing out. The crew is never merged into the gun.
- **Self-propelled artillery is modular.** Each family has one Kestrel hull, shown bare first with a recessed mount ring on the deck. The fittings sit on that same hull:
  - light hull: Bracken equivalent;
  - heavy hull: Cairn equivalent.
- **Each fitting has its own profile:**

| Fitting | Profile |
|---|---|
| Field gun | Low casemate, short barrel, nearly level |
| Howitzer | Taller casemate, thicker barrel raised about 20°, muzzle brake |
| Long-range howitzer | Long casemate, barrel about 14 units long, muzzle brake |
| Rocket launcher | No barrel. A raised cradle with two box pods (3 × 3 tube faces) pitched up about 30°. The only boxy, barrel-less top. |

## 12. Air rules

- **Aircraft use the hull language** (stepped nose, nose cap, raised midship deck, lower aft deck, offset command block). They hold position in the air with a ground shadow below.
- **Two generations replace propeller and jet:**
  - **Mk I** (the propeller generation): ducted lift fans sunk into the deck, each a raised `armorLight` ring around a dark well with fan blades.
  - **Mk II** (the jet generation): no fans. Belly vents, side thrust slots, a stern outlet cluster and a sharper prow.
- **Role proportions:**

| Role | Proportions and signature |
|---|---|
| Interceptor | 18 × 6 × 3.4, the smallest. Sleek, long wedge nose, glass canopy, short swept winglets. Mk II adds twin fins. |
| Tactical bomber | 30 long. Gun recesses with turning mounts along both flanks. The Mk II is the approved hover gunship. |
| Strategic bomber | 42 long, the widest span: armoured side sponsons carry the fans or outlets, and bay doors run along the flanks. |
| Light transport | 24 × 9.4 × 8. A troop door on each side, small vision blocks. |
| Heavy transport | 46 × 15 × 13, the tallest. A raised flight-deck block at the front, cargo doors forward, a framed rear ramp. |

## 13. Roster map (current to Kestrel Compact)

Every current unit model has a concept equivalent in `../kestrel/roster.js`. Rows that share identical art are grouped. The sheets in `../kestrel/previews/compare-*.png` show each one side by side.

| Current | Kestrel Compact model |
|---|---|
| Standard Infantry and its six fittings | `kestrel.trooper` (one role distinction each) |
| Light, medium and heavy tracked tanks; bare chassis | `kestrel.tank` (approved hull and turret, sized per class) |
| Secondary gun, appliqué armor, upgraded engine | Roof gun housing, bolted side plates, raised engine deck with two extra outlets |
| Wheeled gun vehicle | `kestrel.gunCar`: a narrower, longer hull with a small turret set aft |
| Lynx Scout, with or without roof gun | `kestrel.scout` |
| Marten Carrier, bare, roof gun or support turret | `kestrel.carrier` (the approved carrier) |
| Ridge towed artillery (three guns) | `kestrel.fieldPiece` with crew |
| Bracken chassis and guns | `kestrel.artillery` (light hull) |
| Cairn chassis, guns and rocket launcher | `kestrel.artillery` (heavy hull) |
| All ten aircraft | `kestrel.craft` (role and generation) |
