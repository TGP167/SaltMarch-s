# Builds roster-review.html (self-contained) from previews/.
import base64,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def uri(f): return 'data:image/png;base64,'+base64.b64encode(open('previews/'+f,'rb').read()).decode()
sheets=[('infantry','Infantry','Seven infantry roles, each with one visible distinction: stance, carried gear or silhouette.'),
 ('armoured','Armoured','Tanks by class, the visible tank fittings, the wheeled gun vehicle, and the Lynx and Marten with their fittings.'),
 ('artillery','Artillery','Towed guns become field pieces with their crew; the Bracken and Cairn families each keep one hull, bare first, then each fitting. The rocket fitting is the only barrel-less, boxy top.'),
 ('air','Air','Five roles in two generations: Mk I with ducted fans in the deck replaces propellers, Mk II with outlets and a sharper prow replaces jets.')]
sec=''.join(f'''<section id="{k}"><h2>{t}</h2><p>{d}</p><div class="board"><img src="{uri('compare-'+k+'.png')}" alt="{t} comparison sheet"></div></section>''' for k,t,d in sheets)
html=f'''<title>Kestrel Compact Roster Review</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono&display=swap">
<style>
/* Layout: one review column; each sheet keeps its native pixels and scrolls sideways inside its board if needed. */
:root{{--bg:#e9e6e0;--panel:#dcd8d0;--board:#2b2c29;--ink:#22211f;--muted:#5f5b53;--accent:#8e4a3c;
--display:"Chakra Petch",system-ui,sans-serif;--body:"IBM Plex Sans",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,monospace}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#1b1b19;--panel:#262522;--ink:#e7e2d8;--muted:#a49e92;--accent:#c06a55;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#1b1b19;--panel:#262522;--ink:#e7e2d8;--muted:#a49e92;--accent:#c06a55;color-scheme:dark}}
body{{background:var(--bg);color:var(--ink);font:15px/1.55 var(--body);padding-block:28px 56px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}}
main{{max-width:1240px;margin:0 auto;display:grid;gap:40px}}
h1,h2{{font-family:var(--display);margin:0;text-wrap:balance}}
h1{{font-size:clamp(28px,4.4vw,42px);letter-spacing:.03em;text-transform:uppercase}}
h2{{font-size:19px;letter-spacing:.06em;text-transform:uppercase;border-bottom:2px solid var(--accent);padding-bottom:4px;display:inline-block}}
.eyebrow{{font:600 12px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}}
p,li{{max-width:76ch;color:var(--muted)}}
p{{margin:8px 0 0}}
nav{{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}}
nav a{{color:var(--ink);background:var(--panel);padding:6px 12px;border-radius:4px;text-decoration:none;font-weight:600;font-size:14px}}
nav a:focus-visible{{outline:2px solid var(--accent)}}
.board{{margin-top:14px;background:var(--board);border-radius:4px;padding:10px;overflow-x:auto}}
.board img{{image-rendering:pixelated;display:block;max-width:none}}
.pair{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr));gap:16px;margin-top:14px}}
.pair figure{{margin:0;background:var(--board);border-radius:4px;padding:10px;min-width:0;overflow-x:auto}}
.pair img{{image-rendering:pixelated;width:760px;max-width:none;display:block}}
.pair figcaption{{color:#e7e2d8;font-weight:600;margin-top:8px}}
.note{{background:var(--panel);border-left:3px solid var(--accent);padding:10px 16px;border-radius:2px}}
.note ul{{margin:6px 0;padding-left:20px}}
</style>
<main>
<header><div class="eyebrow">Concept review · the game still uses its current models</div><h1>Kestrel Compact Roster Review</h1>
<p>Every current unit model beside its Kestrel Compact equivalent in the Stepped Fleet Armor style. Each row shows the current model (drawn by the game's own renderer) and the concept at the same camera angle and light, first enlarged 2.5× for the art, then at the size it appears on the map at normal zoom. At game size each concept covers the same footprint as the sprite it would replace.</p>
<nav aria-label="Sections"><a href="#battlefield">Battlefields</a><a href="#infantry">Infantry</a><a href="#armoured">Armoured</a><a href="#artillery">Artillery</a><a href="#air">Air</a><a href="#notes">What this covers</a></nav></header>
<section id="battlefield"><h2>Battlefields</h2><p>Same terrain, camera and unit positions; only the art changes. Infantry squads, light, medium and heavy tanks, a scout, a carrier with its turret, a towed gun, Cairn rocket and Bracken howitzer, and three aircraft (jet interceptor, jet tactical bomber, jet heavy transport).</p>
<div class="pair"><figure><img src="{uri('battlefield-current.png')}" alt="Battlefield with the current roster"><figcaption>Current roster</figcaption></figure>
<figure><img src="{uri('battlefield-kestrel.png')}" alt="Battlefield with the Kestrel Compact roster"><figcaption>Kestrel Compact</figcaption></figure></div></section>
{sec}
<section id="notes" class="note"><h2>What this covers</h2>
<ul>
<li>39 rows: 7 infantry, 11 armoured (one of them for the three tank fittings, which also apply to medium and heavy hulls), 11 artillery and 10 aircraft. Every current model was found and rendered.</li>
<li>Rows show one model where several units share art: the fittings row stands for secondary gun, appliqué armor and upgraded engine on any tank hull. Infantry fittings combine in play; each is shown on its own.</li>
<li>Appliqué armor and upgraded engine on the Lynx and Marten were not rendered as separate rows; the Kestrel scout and carrier would take the same bolted plates and engine deck as the tank fitting row.</li>
<li>Naval units (corvette and submarine) exist in the code but are switched off in the campaign, so they are not compared.</li>
<li>Four older PNGs in the repo's art folder (tide and cinder infantry and tank) are not used by the game and are not part of the comparison.</li>
<li>Lighting: both columns use the same camera and light direction. The Kestrel side also has the cast shadows that are part of the approved style; the current side is shown exactly as the game draws it today.</li>
</ul></section>
</main>'''
open('roster-review.html','w').write(html)
print(len(html))
