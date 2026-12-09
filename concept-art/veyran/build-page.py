# Builds versus-review.html (self-contained) from previews/.
import base64,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def uri(f): return 'data:image/png;base64,'+base64.b64encode(open('previews/'+f,'rb').read()).decode()
pal=[('structure','#1e242e'),('structureDark','#151a21'),('iron','#5d646e'),('ironLight','#78808b'),('ironDark','#454b54'),('ceramic','#d6d3c8'),('recess','#0d1015'),('void','#06080b'),('gun','#363c45'),('metal','#8b929b'),('glass','#2b3d47'),('glow','#8fd0e4')]
sw=''.join(f'<li><span style="background:{h}"></span><b>{n}</b><code>{h}</code></li>' for n,h in pal)
groups=[('infantry','Infantry'),('armoured','Armoured'),('artillery','Artillery'),('air','Air')]
sheets=''.join(f'<section id="{k}"><h2>{t}</h2><div class="board"><img src="{uri("versus-"+k+".png")}" alt="{t}: Kestrel and Directorate pairs"></div></section>' for k,t in groups)
html=f'''<title>Kestrel versus Directorate</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono&display=swap">
<style>
/* Layout: a review column; renders keep native pixels and scroll sideways inside their boards. */
:root{{--bg:#e8e7e3;--panel:#d9d8d3;--board:#232429;--ink:#1f2024;--muted:#5d5c58;--kestrel:#8e4a3c;--veyran:#2d5a6b;
--display:"Chakra Petch",system-ui,sans-serif;--body:"IBM Plex Sans",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,monospace}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#18191c;--panel:#24252a;--ink:#e6e4df;--muted:#a3a19b;--kestrel:#d08a72;--veyran:#8fd0e4;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#18191c;--panel:#24252a;--ink:#e6e4df;--muted:#a3a19b;--kestrel:#d08a72;--veyran:#8fd0e4;color-scheme:dark}}
body{{background:var(--bg);color:var(--ink);font:15px/1.55 var(--body);padding-block:28px 56px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}}
main{{max-width:1240px;margin:0 auto;display:grid;gap:40px}}
h1,h2{{font-family:var(--display);margin:0;text-wrap:balance}}
h1{{font-size:clamp(28px,4.4vw,42px);letter-spacing:.03em;text-transform:uppercase}}
h1 .k{{color:var(--kestrel)}} h1 .v{{color:var(--veyran)}}
h2{{font-size:19px;letter-spacing:.06em;text-transform:uppercase;border-bottom:2px solid var(--veyran);padding-bottom:4px;display:inline-block}}
.eyebrow{{font:600 12px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}}
p,li{{max-width:76ch;color:var(--muted)}} p{{margin:8px 0 0}}
nav{{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}}
nav a{{color:var(--ink);background:var(--panel);padding:6px 12px;border-radius:4px;text-decoration:none;font-weight:600;font-size:14px}}
nav a:focus-visible{{outline:2px solid var(--veyran)}}
.board{{margin-top:14px;background:var(--board);border-radius:4px;padding:10px;overflow-x:auto}}
.board img{{image-rendering:pixelated;display:block;max-width:none}}
.big img{{width:1140px}}
.palette{{list-style:none;padding:0;margin:14px 0 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}}
.palette li{{display:grid;grid-template-columns:30px 1fr;column-gap:10px;align-items:center;background:var(--panel);padding:6px 8px;border-radius:4px}}
.palette span{{grid-row:span 2;width:30px;height:30px;border-radius:3px;border:1px solid #0003}}
.palette code{{font:12px var(--mono);color:var(--muted)}}
.note{{background:var(--panel);border-left:3px solid var(--veyran);padding:10px 16px;border-radius:2px}}
.note ul{{margin:6px 0;padding-left:20px}}
</style>
<main>
<header><div class="eyebrow">Concept review · the game still uses its current models</div>
<h1><span class="k">Kestrel Compact</span> versus <span class="v">Veyran Directorate</span></h1>
<p>The resistance in Stepped Fleet Armor against the empire in Bastion Armor, unit for unit across the current roster. Every pair shares role, fitting, pose, camera, light and world scale; each row uses the gameplay scale its unit occupies on today's map.</p>
<nav aria-label="Sections"><a href="#encounter">Encounter</a><a href="#silhouettes">Silhouettes</a><a href="#infantry">Infantry</a><a href="#armoured">Armoured</a><a href="#artillery">Artillery</a><a href="#air">Air</a><a href="#gunship">Gunship</a><a href="#notes">Coverage</a></nav></header>
<section id="encounter"><h2>Encounter, unlabelled</h2><p>The main test. Each side fields infantry (three riflemen and a support weapon), a tank, a scout, a carrier with its turret, a towed field gun with crew, rocket artillery, a jet interceptor and a hover gunship. Kestrel holds the west, the Directorate the east.</p>
<div class="board big"><img src="{uri('encounter.png')}" alt="Both armies on the map, without labels"></div>
<h2 style="margin-top:28px">Encounter, labelled</h2><div class="board big"><img src="{uri('encounter-labelled.png')}" alt="Both armies on the map, labelled"></div></section>
<section id="silhouettes"><h2>Flat-black silhouettes</h2><p>All paint removed. The Directorate keeps its spine between two shoulders, the gate behind the carrier, the squared turret and the upright rocket tower; Kestrel keeps its stepped plates and offset blocks.</p>
<div class="board" style="background:#c9c6bd"><img src="{uri('silhouettes.png')}" alt="Flat black silhouettes of both factions"></div>
<p>Bastion Armor palette:</p><ul class="palette" aria-label="Bastion Armor palette">{sw}</ul></section>
{sheets}
<section id="gunship"><h2>Hover gunship concept</h2><p>Outside the live roster: the stationary hover gunship. Kestrel's offsets its command block and seats guns under armoured lips; the Directorate's is symmetric, with a two-tier tower on a high spine, lift machinery sunk into grille wells along both shoulders, and side guns housed in squared arches.</p>
<div class="board"><img src="{uri('versus-gunship.png')}" alt="Kestrel and Directorate gunships, three views"></div></section>
<section id="notes" class="note"><h2>Coverage</h2><ul>
<li>39 paired rows: 7 infantry, 11 armoured (one row for the three visible tank fittings), 11 artillery and 10 aircraft. No Kestrel counterpart is missing; every row has both factions.</li>
<li>The jet tactical bomber row uses each faction's hover gunship, as the approved Kestrel roster did; the gunship is also shown on its own above.</li>
<li>Not rendered for either faction: appliqué armor and upgraded engine on the scout and carrier (they would take the tank fitting row's parts). Naval units are switched off in the campaign and not compared.</li>
<li>The Directorate's light self-propelled artillery (Bracken equivalent) is the same hull as the heavy one at 88% scale, so the modular family stays one design.</li>
</ul></section>
</main>'''
open('versus-review.html','w').write(html)
print(len(html))
