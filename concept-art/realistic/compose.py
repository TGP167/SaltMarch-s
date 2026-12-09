# Comparison sheet: the live game sprite against the Blender render at the same pixel size, on the map terrain,
# plus eight facings. python3 compose.py (PIL). Reads previews/, writes previews/realistic-compare.png.
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import os
here=os.path.dirname(os.path.abspath(__file__));P=lambda f:os.path.join(here,'previews',f)
font=lambda s:ImageFont.truetype('/usr/share/fonts/google-noto/NotoSans-Regular.ttf',s) if os.path.exists('/usr/share/fonts/google-noto/NotoSans-Regular.ttf') else ImageFont.load_default()
def clean(im):
    # The shadow catcher leaves a faint haze over the whole frame: drop near-transparent pixels.
    a=im.getchannel('A').point(lambda v:0 if v<22 else v);im.putalpha(a);return im
crop=lambda im:(lambda c:c.crop(c.getbbox()))(clean(im))
game=crop(Image.open(P('game-sprite.png')).convert('RGBA'))
# The game rasters the tank at 2.18 x 3 = 6.54 px per model unit; the Blender x8 shot is 16 px per unit.
real=crop(Image.open(P('game-x8.png')).convert('RGBA'))
real=real.resize((round(real.width*6.54/16),round(real.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
bg=Image.open(os.path.join(here,'../fleet/previews/map-background.png')).convert('RGBA')
W,Hh=1200,1000;sheet=Image.new('RGBA',(W,Hh),'#232429');d=ImageDraw.Draw(sheet)
d.text((16,10),'Live game tank (light tank, secondary gun) · game render against a realistic Blender render',fill='#e7dfcf',font=font(20))
d.text((16,40),'Same model, same camera angle and sun direction. Right: Cycles render, painted steel, grime, worn edges, track dust, soft shadow.',fill='#a49e92',font=font(14))
def panel(x,y,w,h,title,im,scale=1,terrain=False):
    global sheet,d
    box=Image.new('RGBA',(w,h),'#34363b')
    if terrain:box.paste(bg.crop((220,30,220+w//scale,30+h//scale)).resize((w,h),Image.NEAREST),(0,0))
    k=min(scale,(w-16)/im.width,(h-16)/im.height);i=im.resize((round(im.width*k),round(im.height*k)),Image.NEAREST if k>=2 else Image.LANCZOS) if k!=1 else im
    box.alpha_composite(i,((w-i.width)//2,(h-i.height)//2));sheet.paste(box,(x,y));d.text((x,y-22),title,fill='#e0a27e',font=font(14))
panel(16,96,280,200,'Game renderer (today)',game,1)
panel(312,96,280,200,'Realistic render',real,1)
panel(608,96,280,200,'Game, on terrain',game,1,True)
panel(904,96,280,200,'Realistic, on terrain',real,1,True)
panel(16,340,580,400,'Game, 2x zoom',game,2,True)
panel(612,340,580,400,'Realistic, 2x zoom',real,2,True)
d.text((16,770),'Eight facings (the game draws 16; the same script renders any number)',fill='#e0a27e',font=font(14))
for i in range(8):
    im=crop(Image.open(P(f'game-dir{i}.png')).convert('RGBA'));im.thumbnail((136,146),Image.LANCZOS)
    box=Image.new('RGBA',(140,150),'#34363b');box.alpha_composite(im,((140-im.width)//2,(150-im.height)//2));sheet.paste(box,(16+i*148,796))
sheet.save(P('realistic-compare.png'))

# Second sheet: the side-skirt option (concept only) beside the plain realistic render and today's sprite.
if os.path.exists(P('skirts-x8.png')):
    sk=crop(Image.open(P('skirts-x8.png')).convert('RGBA'));sk=sk.resize((round(sk.width*6.54/16),round(sk.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
    sheet=Image.new('RGBA',(1200,820),'#232429');d=ImageDraw.Draw(sheet)
    d.text((16,10),'Track proportion test · Abrams-style side skirts over the upper track (concept only, not in the game)',fill='#e7dfcf',font=font(20))
    d.text((16,40),'Thin skirt panels flush with the fender, hanging to wheel-hub height, front section swept up. Same model otherwise.',fill='#a49e92',font=font(14))
    for j,(t,im) in enumerate([('Game renderer (today)',game),('Realistic',real),('Realistic + side skirts',sk)]):
        panel(16+j*396,96,380,220,t,im,1,True)
        panel(16+j*396,360,380,440,t+', 2x zoom',im.crop(im.getbbox()),2,True)
    sheet.save(P('skirts-compare.png'))

# Third sheet: the reshaped concept tank (light-tank.js) against today's sprite and the first realistic pass.
if os.path.exists(P('concept-x8.png')):
    ct=crop(Image.open(P('concept-x8.png')).convert('RGBA'));ct=ct.resize((round(ct.width*6.54/16),round(ct.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
    big=crop(Image.open(P('concept-showcase.png')).convert('RGBA'));big.thumbnail((760,420),Image.LANCZOS)
    sheet=Image.new('RGBA',(1200,1290),'#232429');d=ImageDraw.Draw(sheet)
    d.text((16,10),'Light tank, secondary gun · reshaped concept (not in the game)',fill='#e7dfcf',font=font(20))
    d.text((16,40),'Lower tracks with small road wheels, sprocket and idler; sloped glacis, fenders and short skirts; rounded cast turret with mantlet, cupola and the secondary gun.',fill='#a49e92',font=font(14))
    box=Image.new('RGBA',(1168,440),'#34363b');box.alpha_composite(big,((1168-big.width)//2,(440-big.height)//2));sheet.paste(box,(16,96))
    for j,(t,im) in enumerate([('Game renderer (today)',game),('Realistic render of today\'s model',real),('Reshaped concept',ct)]):
        panel(16+j*396,586,380,220,t,im,1,True)
        panel(16+j*396,840,380,440,t+', 2x zoom',im,2,True)
    sheet.save(P('redesign-compare.png'))

# Fourth sheet: today's model with smaller tracks and the hull lowered onto flush skirts (export --reshape).
if os.path.exists(P('reshaped-x8.png')):
    rs=crop(Image.open(P('reshaped-x8.png')).convert('RGBA'));rs=rs.resize((round(rs.width*6.54/16),round(rs.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
    big=crop(Image.open(P('reshaped-showcase.png')).convert('RGBA'));big.thumbnail((760,420),Image.LANCZOS)
    sheet=Image.new('RGBA',(1200,1290),'#232429');d=ImageDraw.Draw(sheet)
    d.text((16,10),'Light tank, secondary gun · today\'s model, smaller tracks, flush skirts (concept, not in the game)',fill='#e7dfcf',font=font(20))
    d.text((16,40),'Only two changes to the game\'s own tank: track height 4.6 -> 3.0 (road wheels shrink with it), hull lowered 1.6 onto it; skirts continue the fender edge down.',fill='#a49e92',font=font(14))
    box=Image.new('RGBA',(1168,440),'#34363b');box.alpha_composite(big,((1168-big.width)//2,(440-big.height)//2));sheet.paste(box,(16,96))
    for j,(t,im) in enumerate([('Game renderer (today)',game),('Realistic render of today\'s model',real),('Smaller tracks + flush skirts',rs)]):
        panel(16+j*396,586,380,220,t,im,1,True)
        panel(16+j*396,840,380,440,t+', 2x zoom',im,2,True)
    sheet.save(P('reshaped-compare.png'))

# Fifth sheet: the Leopard-1-layout concept (light-tank-l1.js).
if os.path.exists(P('l1-x8.png')):
    lt=crop(Image.open(P('l1-x8.png')).convert('RGBA'));lt=lt.resize((round(lt.width*6.54/16),round(lt.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
    big=crop(Image.open(P('l1-showcase.png')).convert('RGBA'));big.thumbnail((900,420),Image.LANCZOS)
    sheet=Image.new('RGBA',(1200,1290),'#232429');d=ImageDraw.Draw(sheet)
    d.text((16,10),'Light tank, secondary gun · modern armour pass on the Leopard 1 layout (concept, not in the game)',fill='#e7dfcf',font=font(20))
    d.text((16,40),'Armour skirt blocks, turret cheek and side modules, commander sight, remote weapon station (secondary gun), large-calibre gun, three-colour camouflage.',fill='#a49e92',font=font(14))
    box=Image.new('RGBA',(1168,440),'#34363b');box.alpha_composite(big,((1168-big.width)//2,(440-big.height)//2));sheet.paste(box,(16,96))
    for j,(t,im) in enumerate([('Game renderer (today)',game),('Realistic render of today\'s model',real),('Leopard 1 layout',lt)]):
        panel(16+j*396,586,380,220,t,im,1,True)
        panel(16+j*396,840,380,440,t+', 2x zoom',im,2,True)
    sheet.save(P('l1-compare.png'))

# Sixth sheet: role conversions of the L1 concept on the same chassis (light-tank-l1.js variant=...).
if all(os.path.exists(P(f'{v}-x8.png')) for v in ('l1','mineClear','thermobaric')):
    rows=[('Gun tank (approved)','l1'),('Mine clearing: casemate, flail, dozer blade, RWS','mineClear'),('Thermobaric launcher: 24-tube box on a turntable, rear jacks','thermobaric')]
    sheet=Image.new('RGBA',(1200,1500),'#232429');d=ImageDraw.Draw(sheet)
    d.text((16,10),'L1 light tank · role conversions on the same chassis (concept, not in the game)',fill='#e7dfcf',font=font(20))
    d.text((16,40),'Hull, running gear, armour skirts and camouflage shared; the turret is swapped for the role kit. Right: gameplay zoom on terrain.',fill='#a49e92',font=font(14))
    for j,(t,v) in enumerate(rows):
        y=96+j*470
        big=crop(Image.open(P(f'{v}-showcase.png')).convert('RGBA'))
        sm=crop(Image.open(P(f'{v}-x8.png')).convert('RGBA'));sm=sm.resize((round(sm.width*6.54/16),round(sm.height*6.54/16)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,55,2))
        panel(16,y,760,430,t,big,1)
        panel(792,y,392,200,'Gameplay',sm,1,True)
        panel(792,y+230,392,200,'2x zoom',sm,2,True)
    sheet.save(P('variants-compare.png'))
