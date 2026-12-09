# Builds fleet-concept.html (a self-contained preview page) from previews/ and the model code.
import base64,json,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def uri(f): return 'data:image/png;base64,'+base64.b64encode(open('previews/'+f,'rb').read()).decode()
scripts=''.join('<script>\n'+open(f).read()+'\n</script>\n' for f in ['voxel.js','units.js','scene.js'])
scene=json.load(open('previews/scene.json'))
scene['ground']=[{**g,'name':{'ribTank':'tank','ribCarrier':'carrier'}.get(g['name'],g['name'])} for g in scene['ground']]
pal=[('armor','#8a8479','Main plates'),('armorLight','#a19b8e','Wrap plates, frames'),('armorDark','#6d685f','Lower hull'),('recess','#34322f','Recess floors'),('void','#1d1c1b','Openings, joints'),('seam','#4a4741','Seams, grilles'),('gun','#59564f','Weapon housings'),('metal','#76726a','Mechanisms'),('stripe','#8e4a3c','ID stripe, mark'),('glass','#3e4b4c','Vision blocks'),('glow','#d9963f','Thrust glow'),('glowHot','#f2be6a','Glow core'),('wear','#b9b3a5','Worn edges, sparingly')]
swatches=''.join(f'<li><span style="background:{h}"></span><b>{n}</b><code>{h}</code><small>{u}</small></li>' for n,h,u in pal)
def fig(f,cap,alt): return f'<figure><img src="{uri(f)}" alt="{alt}"><figcaption>{cap}</figcaption></figure>'
html=f'''<title>Industrial Fleet Armor</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono&display=swap">
<style>
/* Layout: a spec-sheet column of boards on a gunmetal ground, each render shown at whole-pixel zoom. */
:root{{--bg:#e9e6e0;--panel:#dcd8d0;--board:#3a3c38;--ink:#22211f;--muted:#5f5b53;--accent:#8e4a3c;
--display:"Chakra Petch",system-ui,sans-serif;--body:"IBM Plex Sans",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,monospace}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#1b1b19;--panel:#262522;--ink:#e7e2d8;--muted:#a49e92;--accent:#c06a55;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#1b1b19;--panel:#262522;--ink:#e7e2d8;--muted:#a49e92;--accent:#c06a55;color-scheme:dark}}
body{{background:var(--bg);color:var(--ink);font:15px/1.55 var(--body);padding-block:28px 56px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}}
main{{max-width:1180px;margin:0 auto;display:grid;gap:40px}}
h1,h2{{font-family:var(--display);margin:0;text-wrap:balance}}
h1{{font-size:clamp(28px,4.4vw,42px);letter-spacing:.03em;text-transform:uppercase}}
h2{{font-size:19px;letter-spacing:.06em;text-transform:uppercase;border-bottom:2px solid var(--accent);padding-bottom:4px;display:inline-block}}
.eyebrow{{font:600 12px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}}
p{{margin:8px 0 0;max-width:72ch;color:var(--muted)}}
.board{{margin-top:14px;background:var(--board);border-radius:4px;padding:14px;overflow-x:auto}}
.board img,.board canvas{{image-rendering:pixelated;display:block;max-width:none}}
.row{{display:flex;flex-wrap:wrap;gap:16px;margin-top:14px}}
.row figure,.stack figure{{margin:0;background:var(--board);border-radius:4px;padding:12px;display:grid;gap:8px;min-width:0;overflow-x:auto}}
.stack{{display:grid;gap:16px;margin-top:14px}}
.stack img,.row img{{image-rendering:pixelated;max-width:none}}
figcaption{{color:#e7e2d8;font-weight:600;font-size:14px}}
.principle{{margin-top:12px;border-left:3px solid var(--accent);padding:6px 14px;font-weight:600;max-width:72ch}}
.palette{{list-style:none;padding:0;margin:14px 0 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}}
.palette li{{display:grid;grid-template-columns:36px 1fr;column-gap:10px;align-items:center;background:var(--panel);padding:8px;border-radius:4px}}
.palette span{{grid-row:span 3;width:36px;height:36px;border-radius:3px}}
.palette code{{font:12px var(--mono);color:var(--muted)}}
.palette small{{color:var(--muted)}}
</style>
<main>
<header><div class="eyebrow">Concept pass · not in the game</div><h1>Industrial Fleet Armor</h1>
<p>A faction style of stepped armour masses, recessed machinery and wrap plates. Warm grey armour, charcoal recesses, one oxide-red identification stripe, and amber only where thrust comes out.</p></header>
<section><h2>Armour plate pass</h2>
<p class="principle">Keep the outer silhouette compact. Show how the vehicle is built through overlapping plates, recessed joints, and localized mechanical detail.</p>
<p>Same silhouettes, proportions, tucked-in engines and compact gun mounts; only the armour geometry changed. Both sides render with the same renderer, palette, light, angle and scale, including the new cast shadows that let light fall into joints.</p>
<div class="stack">
{fig('plates-before-after-gunship.png','Gunship: nose cap over the nose, raised midship deck, lower aft deck, grille sunk in a framed pit, split wrap panels, armoured lips over the gun ports, shorter muzzles','Gunship before and after')}
{fig('plates-before-after-tank.png','Hover tank: angular cheek plates, a recessed turret ring with a shadow line, the stripe along the roof step, a heavier lower plate around the lift outlets','Hover tank before and after')}
{fig('plates-before-after-carrier.png','Troop carrier: door deep in a heavy frame with a threshold, the side wall in big panels with recessed joints, a heavier lower plate around the lift outlets','Troop carrier before and after')}
</div>
<div class="board"><img src="{uri('plates-map-lineup.png')}" alt="Plate-pass gunship, tank and carrier on the map" width="1140" style="width:1140px"></div>
<p>Gameplay zoom: the plate steps and the turret ring still read as shadow lines, while broad faces stay quiet.</p></section>
<section><h2>Hover gunship</h2>
<div class="board"><img src="{uri('gunship-closeup.png')}" alt="Hover gunship, three-quarter close-up" style="width:min(100%,760px)"></div></section>
<section><h2>Hover and fire</h2><p>Fixed camera at normal map zoom. The gunship flies in, stops over the Copper Gate junction, turns its starboard mounts and chin gun toward the marker and fires three bursts with its shadow held on the junction.</p>
<div class="board"><canvas id="attack" width="760" height="440" style="width:1140px" aria-label="Gunship hover-and-fire animation"></canvas></div></section>
<section><h2>Style rules on the model</h2>
<div class="board"><img src="{uri('style-rules-front.png')}" alt="Labelled style rules, front three-quarter"></div>
<div class="row"><figure><img src="{uri('style-rules-rear.png')}" alt="Labelled style rules, rear" style="max-width:100%"></figure><figure><img src="{uri('style-rules-side.png')}" alt="Labelled style rules, side" style="max-width:100%"></figure></div>
<ul class="palette" aria-label="Palette">{swatches}</ul></section>
<section><h2>Previous gunship and this one</h2>
<div class="board"><img src="{uri('old-vs-new.png')}" alt="Previous and current gunship compared" width="698"></div></section>
</main>
{scripts}<script>
const scene={json.dumps(scene)};
const background=new Image();
background.onload=()=>attackClip(document.getElementById('attack'),background,scene);
background.src="{uri('map-background.png')}";
</script>'''
open('fleet-concept.html','w').write(html)
print(len(html))
