# Veyran Directorate · Bastion Armor

**Faction:** Veyran Directorate, the imperial counterpart to the Kestrel Compact resistance. **Art style:** Bastion Armor. Follow this guide for any request like "make a Veyran Directorate unit", "a Directorate tank" or "a unit in Bastion Armor".

Status: concept, not yet in the game. Models are in `directorate.js` (this folder). They use the shared builder, cameras, light and cast-shadow renderer in `../fleet/voxel.js`, the same faceted-shapes-on-a-coarse-pixel-grid method as Kestrel. Comparisons are in `previews/` (`node concept-art/veyran/render-versus.cjs`). The Kestrel guide is `../fleet/UNIT_ART_STYLE.md`.

![Directorate ground units](previews/directorate-ground.png)
![Directorate gunship, rocket artillery, field gun](previews/directorate-air-artillery.png)

## 1. Identity

An empire that builds standardised machines in enormous numbers. Where Kestrel is field-serviceable (overlapping plates, visible joints, warm grey, oxide red), the Directorate is **monumental and repeated**:

- **The signature is a strong central spine flanked by two lower armoured shoulders**, separated by deep dark channels. Every vehicle and aircraft is built on it (`bastionHull` in `directorate.js`).
- **Role varies the arrangement:**
  - scout: narrow, tapered, the spine running far ahead of slim shoulders;
  - tank: broad and low, with the turret set on the spine between wide shoulders;
  - carrier: long, with a tall troop spine and shoulders that run back past the ramp as a gate with a squared arch;
  - aircraft: the spine is the fuselage and the shoulders are the lift housings.
- **Depth comes from squared arches** (`vArch`), **deep vertical recesses** (`vSlot`) and **rows of identical rectangular plates** (`vPlates`).
- **Symmetric.** Kestrel offsets its command blocks; the Directorate centres everything.
- **The silhouette must say Directorate even painted flat black.** The test is `previews/silhouettes.png`: the spine-and-shoulder cross-section, the gate, the squared turret and the upright rocket tower.

![Flat-black silhouettes, Kestrel against Directorate](previews/silhouettes.png)

## 2. Palette

| Token | Hex | Use |
|---|---|---|
| `structure` | `#1e242e` | Blue-black structure: spines, turret roofs, frames |
| `structureDark` | `#151a21` | Undersides, field-gun sleds |
| `iron` | `#5d646e` | Cool iron-grey armour: shoulders, turrets |
| `ironLight` | `#78808b` | Raised plate rows, arch frames |
| `ironDark` | `#454b54` | Secondary plates, slot frames |
| `ceramic` | `#d6d3c8` | Pale ceramic panels: prows, turret and casemate fronts, the insignia |
| `recess` | `#0d1015` | Channels and deep recesses |
| `void` | `#06080b` | Openings: bores, slot throats |
| `gun` | `#363c45` | Integrated weapon housings |
| `metal` | `#8b929b` | Barrels |
| `glass` | `#2b3d47` | Vision slits |
| `glow` | `#8fd0e4` (emissive) | Cold cyan engine glow, set deep in slots and outlets |
| `glowHot` | `#d8f3fa` (emissive) | Glow core, sparingly |

Colour rules:
- **Ceramic is rare and always at the front.** Use it on the prow, the turret face and the casemate face, so the pale panel shows facing against dark terrain. It never covers a whole shoulder.
- **The glow is cyan, never amber**, so ownership reads at a glance next to Kestrel.

## 3. Insignia

- **The mark:** a tall bar between two shorter bars, in ceramic (`vInsignia` on sides, `vTopInsignia` on tops).
- **Where it goes:** one per shoulder flank toward the stern, and one on a top face of large units.
- **Scale:** 0.45–1.1 units. It reads as three pale ticks at map zoom.

## 4. Scale, camera and light

These match Kestrel exactly, so the two armies compare fairly.

- **Units:** one model unit is about a quarter metre. A trooper is 7 units tall. Ground vehicles hover with their lowest part 2 units up; aircraft fly high, with a ground shadow below.
- **Camera:** the game's three-quarter projection at heading 0.58 (`renderFaces` in `../fleet/voxel.js`). The light is the game's formula, with cast shadows.
- **Map size:** each roster row uses the same gameplay scale as its Kestrel counterpart (`../kestrel/previews/scales.json`). Both factions occupy the footprint the unit has on the map today.

| Role | Length | Width | Spine (w × h) | Shoulders (w × h) |
|---|---|---|---|---|
| Scout | 17 | about 9 | 3.4 × 3.8, running 4.2 ahead | 2.3 × 2.6 |
| Light / medium / heavy tank | 22 / 25 / 28 | 15–18 | 4.6–5.6 × 3.2–3.6 | 4.6–5.8 × 4–4.8 |
| Wheeled gun vehicle | 25 | 12 | 4.2 × 3 | 3.4 × 3.4, turret set aft |
| Troop carrier | 32 | about 15 | 7 × 9 (the troop compartment) | 3.2 × 4.2, gate 3 behind |
| Self-propelled artillery | 26 (heavy), 23 (light) | 15 | 5 × 3.4 | 4.4 × 4.6 |
| Gunship | 40 | about 18 | 7 × 7.6, two-tier command tower | 4.6 × 5 |

## 5. Engines and weapons

- **Engines are recessed:**
  - deep vertical slots low on the shoulder flanks, with the cyan glow at their foot;
  - rectangular stern outlets in framed boxes;
  - belly vents.
  - Never pods, and never a round outlet (round outlets are Kestrel's).
- **Weapon housings are integrated:**
  - a squared mantlet set into the turret's ceramic face;
  - side guns housed inside squared arches along the shoulders;
  - a casemate with a ceramic face on the artillery hull.
  - Barrels end in a squared muzzle block with a dark bore.

## 6. Infantry

- **On foot.** A tall, flat-sided helmet with a central crest (the spine motif) and a squared ceramic face plate with a dark slit.
- **Squared shoulder plates** over dark joint gaps.
- **A long armoured tabard** hanging to the knee: the Directorate outline below the waist. A ceramic chest bar repeats the insignia's tall bar.
- **Reading at normal zoom:** blue-black figure, pale face plate, crest and tabard. Kestrel troopers are warm grey with round layered helmets and backpacks.
- **One visible distinction per role:**

| Role | Distinction |
|---|---|
| Standard (rifle) | Long rifle held upright before the chest |
| Submachine gun | Crouched, leaning, short weapon levelled forward |
| Support weapon | Wide stance, a squared cannon braced at the hip |
| Grenades | Arm raised high above the helmet, a row of pouches on the tabard |
| Light field pack | No power pack, longest stride |
| Protective gear | A tall rectangular tower shield with the insignia, bigger shoulder plates |
| Engineer | A tool frame on the back with a mast and a working arm |

## 7. Vehicles, artillery and aircraft

- **Tank:** a low turret on the spine between broad shoulders. Iron body, blue-black roof, ceramic face, gun in a squared mantlet.
  - Classes grow the hull and turret.
  - The bare chassis shows an empty turret well.
  - Fittings: a secondary gun housing on the turret; armour as a second row of plates on the shoulders; an engine block on the rear spine with extra outlets.
- **Scout:** a long narrow spine prow and a small centred sensor block. The roof gun is a twin housing on the spine.
- **Carrier:** the tall spine is the troop compartment, with a row of hatches with vision slits on both sides and a squad door in a squared arch. At the rear, shoulder pillars and a lintel form a gate around the ramp. The roof gun and the support turret sit on the spine.
- **Field guns:** a hover sled with a tall shield wall and two Directorate crew beside it. The shield is a squared arch around the barrel, with a ceramic band and the insignia.
- **Self-propelled artillery:** one hull for the whole family; light (Bracken) is the same hull at 88%.
  - Bare: an empty well.
  - Field gun: a low casemate with a short barrel.
  - Howitzer: a tall casemate with a thick, raised barrel and a muzzle brake.
  - Long-range: a long casemate with a very long barrel.
  - Rocket: an almost upright launcher tower with a grid of tube faces and no barrel.
- **Aircraft:**
  - **Early (Mk I):** open square lift grilles on the shoulder tops.
  - **Advanced (Mk II):** the grilles sealed under an iron cover with one short ceramic panel, plus rectangular stern outlets.
  - **Roles:**
    - interceptor: narrow, with blade fins on the shoulders;
    - tactical bomber: side guns in arches;
    - strategic bomber: the widest shoulders, with bay arches;
    - light transport: a tall troop spine with a door arch;
    - heavy transport: the tallest, with a raised flight deck and the carrier's rear gate.
- **Gunship** (`veyran.gunship`): symmetric, with a two-tier command tower on a high spine. Lift machinery is sunk into long grille wells on the shoulder tops, with deep slots below. Two side guns sit in squared arches on each shoulder; there are four stern outlets.

## 8. Recipe for a new Directorate unit

1. **Pick the role**, then call `bastionHull` with its spine and shoulder sizes from section 4. Set `prow` for how far the spine leads, and `gate` if something opens at the rear.
2. **Put ceramic only on the front faces.**
3. **Engines:** `vSlot` low on the shoulders, `vOutlet` on the stern, `vVent` underneath.
4. **Weapons:** housings integrated into a turret face, an arch or a casemate, ending in squared muzzles.
5. **Markings:** `vInsignia` once per shoulder flank toward the stern, and one top insignia on big units.
6. **Check it:**
   - The flat-black silhouette still shows spine, shoulders and channels.
   - At map size you can tell the role and the side.
   - Glow is cyan; ceramic appears only on the front.

## 9. Reference renders

- `previews/versus-infantry.png`, `-armoured.png`, `-artillery.png` and `-air.png`: Kestrel and Directorate pairs, as close-ups and at game size.
- `previews/versus-gunship.png`: the two hover gunships, in three-quarter, top and side views.
- `previews/encounter.png` and `encounter-labelled.png`: the two armies on the map.
- `previews/silhouettes.png`: the flat-black test.
