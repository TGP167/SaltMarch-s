'use strict';
// The rest of the ground roster in the tracked-armour family's language (armour-models.js): the Lynx scout car, the
// Marten carrier, the wheeled gun vehicle, the Bracken wheeled gun, the Cairn tracked gun and rocket carrier, and the
// towed guns. Same kit, palette, camouflage, slab-sided hulls, flat armour panels, wheels and weapon stations as the
// tanks; each keeps its own role silhouette. Model space and the 1.1 drawing scale match armour-models.js.
// Reference layouts (from the user's photos): the Lynx and Marten follow a modular 8x8 carrier (drive module forward,
// raised mission module aft), the Bracken an 8x8 armoured-cab truck howitzer, the Cairn a tracked howitzer with a large
// faceted rear turret, the towed guns a long-barrelled field gun on two big tyres with split trails.
// Which units draw from this file or armour-models.js (models.js asks this before its own older miniatures).
const familyModel=(type,design)=>armourChassisModel(type,design)||type==='tank'&&design.base==='wheeled'||
    ['scout','carrier','truck','hauler','wheelgun','trackgun','cairnMedium','gun'].includes(type);
function familyFaces(type,side,design,rig){
    if(armourChassisModel(type,design))return armourChassisFaces(side,design,rig);
    const K=chassisKit(chassisPalettes[side?1:0]),muzzles={};
    if(type==='tank')wheeledTank(K,design,rig,muzzles);
    else if(type==='scout'||type==='carrier')armouredCar(K,type,design,rig,muzzles);
    else if(type==='wheelgun')bracken(K,design,rig,muzzles);
    else if(type==='truck'||type==='hauler')ferret(K,type==='hauler',design.kit==='trailer',!!design.bareChassis,design.hauled,side);
    else if(type==='trackgun')cairn(K,design,rig,muzzles);
    else if(type==='cairnMedium')mediumCairn(K,design,rig,muzzles);
    else towedGun(K,design,rig,muzzles);
    return finishChassis(K,muzzles,rig);
}
// Faceted cross-section: vertical lower side to the knee zk, an inward-sloping upper side, a flat roof.
const facetSec=(x,zb,zk,zt,w,d)=>[[x,-w,zb],[x,w,zb],[x,w,zk],[x,w-d,zt],[x,-w+d,zt],[x,-w,zk]];
// A wheel for the wheeled vehicles: tyre with raised tread lugs, sidewall, camouflaged rim, hub; s is the outward side.
function carWheel(K,x,y,r,w,s){
    const {C,rod,face}=K;
    rod([x,y-w/2,r],[x,y+w/2,r],r,r,C.rubber,18);
    for(let i=0;i<14;i++){const a=(i+.5)*Math.PI/7,c=Math.cos(a),n=Math.sin(a),q=r+.07,t=.2;
        const p=(u,yy)=>[x+c*q-n*u,yy,r+n*q+c*u];
        face([p(-t,y-w/2+.08),p(t,y-w/2+.08),p(t*.4,y+w/2-.08),p(-t*1.6,y+w/2-.08)],C.grease)}
    rod([x,y+s*w/2,r],[x,y+s*(w/2+.05),r],r*.72,r*.68,C.tire,18);
    rod([x,y+s*(w/2+.04),r],[x,y+s*(w/2+.12),r],r*.5,r*.46,C.green,14);
    rod([x,y+s*(w/2+.11),r],[x,y+s*(w/2+.2),r],r*.2,r*.18,C.steel,8);
}
// Wheel housings: a side skirt from the axle line up to the hull belt, with a round arch cut around each wheel, so
// the hull is closed between and above the wheels instead of open. Drawn in thin vertical strips (the rasteriser fans
// each face from its first corner, so a concave arched outline must be split), each with a short lip turned inward.
function archSkirt(K,{x0,x1,axles,R,y,zLow,zTop,lean=0}){
    const {C,face}=K,ar=R+.3,n=Math.ceil((x1-x0)/.3),at=z=>y-lean*(zTop-z)/(zTop-zLow);
    const bottom=x=>{let z=zLow;for(const a of axles){const d=x-a;if(Math.abs(d)<ar)z=Math.max(z,R+Math.sqrt(ar*ar-d*d))}return Math.min(z,zTop)};
    for(const s of [-1,1])for(let i=0;i<n;i++){
        const xa=x0+(x1-x0)*i/n,xb=x0+(x1-x0)*(i+1)/n,ba=bottom(xa),bb=bottom(xb);
        if(ba>zTop-.02&&bb>zTop-.02)continue;
        face([[xa,s*at(ba),ba],[xb,s*at(bb),bb],[xb,s*y,zTop],[xa,s*y,zTop]],C.green);
        face([[xa,s*at(ba),ba],[xb,s*at(bb),bb],[xb,s*(at(bb)-.35),bb],[xa,s*(at(ba)-.35),ba]],C.shade);
    }
}
// Slab-sided armoured car hull on wheels: a V-belly lower hull, a drive module with a long wedge glacis, and a raised
// mission module aft (its own roof, side seams and panel lines). o: xr/xf rear and front, xg glacis top, xm mission
// module front, rise its height over the drive roof, B half beam, zs sponson underside, zr drive roof, zn nose top,
// lw/zb lower hull half width and belly, axles, R wheel radius, Y wheel centre, tw tyre width.
function carHull(K,o,design){
    const {C,box,rod,sidePlate}=K,armored=(design.armor||'none')!=='none',top=o.zr+o.rise;
    for(const s of [-1,1])for(const x of o.axles)carWheel(K,x,s*o.Y,o.R,o.tw,s);
    const low=(x,z)=>[[x,-o.lw,z],[x,o.lw,z],[x,o.lw,o.zs],[x,-o.lw,o.zs]];
    K.loft([low(o.xr+.3,o.zb+1.3),low(o.xr+1.6,o.zb),low(o.xf-2.8,o.zb),low(o.xf-.7,o.zb+1.8)],C.shade);
    // The skirt runs between the end wheels; a sloped lower nose and a rear plate close it off at the skirt's depth,
    // so the wheel housings flow into the hull ends instead of stopping short of them.
    const zLow=o.R*1.02,fa=Math.max(...o.axles)+o.R+.3,ra=Math.min(...o.axles)-o.R-.3,w=o.B-.12;
    const eight=true;   // every armoured car now uses the leaning 8x8 body (the Lynx on two axles)
    archSkirt(K,{x0:ra,x1:fa,axles:o.axles,R:o.R,y:w,zLow,zTop:o.zs+.02,lean:eight?.45:0});
    const ring=(x,zb,zt,h)=>[[x,-h,zb],[x,h,zb],[x,h,zt],[x,-h,zt]];
    K.loft([ring(fa,zLow,o.zs+.02,w),ring(o.xf-.45,o.zs-.55,o.zs+.02,o.B-.25),ring(o.xf,o.zs-.35,o.zs+.22,o.B-.55)],C.green);
    K.loft([ring(o.xr+.05,zLow+.35,o.zs+.02,w-.05),ring(ra,zLow,o.zs+.02,w)],C.green);
    // The bare 8x8 chassis (research card): the lower hull closed by a flat deck, ready for a hull module.
    if(design.bareChassis){
        K.loft([slabSec(o.xr,o.zs,o.zs+.45,o.B,.15),slabSec(o.xf-.45,o.zs,o.zs+.45,o.B-.25,.15),slabSec(o.xf,o.zs+.1,o.zs+.4,o.B-.55,.1)],C.green);
        for(const x of [o.xr+1.5,o.xm,o.xg])box(x,0,o.zs+.46,.08,o.B*1.6,.05,C.edge,.01);  // module mounting seams
        return o.zs+.45;
    }
    // The 8x8 (Stryker/LAV-like): a full-width sponson shelf over the wheels, upper sides that lean inward from the
    // shelf, a narrow faceted nose with a long glacis, and (Marten) a taller troop compartment stepped up behind the
    // driver. sideY gives the leaning side's half width at a height, so fittings sit on the slope.
    const deck=o.zs+.32,lean=.3,wb=o.B-.45,sideY=z=>wb-lean*(z-deck),wr=eight?sideY(o.zr):o.B;
    eightHull(K,o,design,{deck,wb,lean,sideY,top});
    // Driver's vision: two armoured panes on the glacis in front of the driver's hatch (right side) and a vision block
    // on the driver's side, each a dark frame with the lens set in it.
    {
        const x0=o.xg,z0=o.zr,x1=o.xf-1.35,z1=o.zn+.1,len=Math.hypot(x1-x0,z1-z0),nx=-(z1-z0)/len,nz=(x1-x0)/len;
        const at=(t,y,d)=>[x0+(x1-x0)*t+nx*d,y,z0+(z1-z0)*t+nz*d];
        const pane=(t0,t1,y0,y1,d0,d1,color)=>K.loft([d0,d1].map(d=>[at(t0,y0,d),at(t0,y1,d),at(t1,y1,d),at(t1,y0,d)]),color);
        // A split windscreen across the front slope (driver and commander), framed and set slightly proud.
        const half=wr-.95;
        for(const [y0,y1] of [[-half,-.12],[.12,half]]){
            pane(.05,.5,y0,y1,0,.09,C.gasket);pane(.1,.45,y0+.15,y1-.15,.09,.13,C.lens);
        }
        const vy=sideY(o.zr-.55)+.03;
        box(o.xg-.9,vy,o.zr-.85,1.1,.06,.5,C.gasket,.02);box(o.xg-.9,vy+.03,o.zr-.78,.9,.04,.34,C.lens,.01);
    }
    // Drive module: engine grille on the left beside the driver, side exhaust louvre, driver's hatch and periscopes.
    // wr is the roof's half width (o.B on the Lynx, narrower on the 8x8's leaning sides).
    const ex=o.xg-1.6,gy=wr-1.6,side=eight?sideY(o.zr-.6)+.03:o.B+.03;
    box(ex,-gy,o.zr-.02,2.6,2,.07,C.gasket,.15);for(let i=0;i<5;i++)box(ex-.95+i*.48,-gy,o.zr+.04,.16,1.8,.05,C.steel,.01);
    box(ex+.2,-side,o.zr-1,2,.06,.8,C.gasket,.03);for(let z=o.zr-1.32;z<o.zr-.65;z+=.16)box(ex+.2,-(side+.04),z,1.8,.04,.06,C.steel,.01);
    box(o.xg-.5,wr-1.5,o.zr-.02,1.5,1.4,.16,C.edge,.3);for(const y of [wr-2.1,wr-1.5,wr-.9])box(o.xg+.35,y,o.zr-.05,.22,.34,.2,C.lens,.03);
    if(design.engine==='engine'){
        // Engine upgrade: a raised armoured intake over the grille and an exhaust box on the left side.
        box(ex,-gy,o.zr+.05,2.8,2.2,.4,C.shade,.12);for(let i=0;i<5;i++)box(ex-1+i*.5,-gy,o.zr+.45,.16,1.9,.05,C.gasket,.01);
        const ey=eight?o.B-.35:o.B+.25,ez=eight?deck:o.zs+.9;
        box(ex-1.6,-ey,ez,2.2,.5,.6,C.grease,.06);rod([ex-.7,-ey,eight?ez+.5:o.zs+1.4],[ex-.7,-ey,top+.6],.16,.14,C.grease,6);
    }
    return top;
}
// The 8x8 body above the wheel housings (Marten and gun hull), after the Stryker and LAV: a sponson shelf the full
// width of the hull, an upper hull whose sides lean inward from it, a narrow nose with a long glacis over a steep lower
// plate, and (Marten: o.rise > .4) a taller troop compartment stepped up behind the driver. Stowage sits on the shelf:
// bins on both hulls, and on the Marten a rail rack of packs along each side.
function eightHull(K,o,design,{deck,wb,lean,sideY,top}){
    const {C,box,rod,sidePlate}=K,armored=(design.armor||'none')!=='none',step=o.rise>.4,H=step?top:o.zr;
    // Leaning section: bottom half width w at z0, the sides lean inward to the roof at z1, top corners chamfered.
    const sec=(x,z0,z1,w,ch=.3)=>{const t=w-lean*(z1-z0);return [[x,-w,z0],[x,w,z0],[x,t,z1-ch],[x,t-ch,z1],[x,-t+ch,z1],[x,-t,z1-ch]]};
    K.loft([slabSec(o.xr+.05,o.zs,deck,o.B-.2,.1),slabSec(o.xr+.5,o.zs,deck,o.B,.12),slabSec(o.xf-1.7,o.zs,deck,o.B,.12),
        slabSec(o.xf-.45,o.zs,deck-.05,o.B-.7,.1)],C.green);                                          // sponson shelf
    const rings=[sec(o.xr+.1,deck,H-.8,wb,.2),sec(o.xr+.85,deck,H,wb,.4)];
    if(step)rings.push(sec(o.xm,deck,top,wb,.4),sec(o.xm+.1,deck,o.zr,wb,.35));                      // the step up
    rings.push(sec(o.xg,deck,o.zr,wb,.35),sec(o.xf-1.35,deck,o.zn+.1,wb-.75,.25),sec(o.xf-.55,deck-.04,o.zn-.3,wb-1.35,.15));
    K.loft(rings,C.green);
    for(const s of [-1,1]){
        sidePlate([[o.xr+.4,o.zs-.3],[o.xf-1.2,o.zs-.3],[o.xf-1.2,deck],[o.xr+.4,deck]],s*(o.B-.1),s*.18,C.edge);   // shelf lip
        // A plate on the leaning side, offset t outward, from x0 to x1 and z0 to z1.
        const onSide=(x0,x1,z0,z1,t,color)=>K.loft([0,t].map(d=>[[x0,s*(sideY(z0)+d),z0],[x1,s*(sideY(z0)+d),z0],[x1,s*(sideY(z1)+d),z1],[x0,s*(sideY(z1)+d),z1]]),color);
        if(armored)for(let x=o.xr+.9;x+2.5<=o.xg;x+=2.8){
            onSide(x,x+2.5,deck+.2,o.zr-.4,.28,C.green);
            for(const bx of [x+.3,x+2.2])box(bx,s*(sideY(o.zr-.8)+.3),o.zr-.85,.16,.06,.16,C.steel,.02);
        }else for(let x=o.xr+1;x<o.xg;x+=3)box(x,s*(sideY(o.zr-1.1)+.03),o.zr-1.15,.14,.06,.14,C.steel,.02);
        onSide(o.xr+.75,o.xg,o.zr-.18,o.zr-.12,.03,C.edge);                                            // roof-edge weld line
        // Headlight clusters in guards on the nose, tow hooks under it.
        const lx=o.xf-1.15,ly=s*(wb-1.55),lz=o.zn-.3;
        box(lx,ly,lz,.7,1.1,.45,C.shade,.08);box(lx+.36,ly-s*.25,lz+.1,.05,.35,.25,C.lamp,.02);box(lx+.36,ly+s*.2,lz+.1,.05,.3,.25,C.lamp,.02);
        rod([lx+.5,ly-s*.6,lz],[lx+.5,ly-s*.6,lz+.75],.05,.05,C.steel,4);rod([lx+.5,ly+s*.6,lz],[lx+.5,ly+s*.6,lz+.75],.05,.05,C.steel,4);
        box(o.xf-.15,s*1.6,o.zs-.4,.45,.5,.45,C.steel,.08);
        // Stowage bins on the shelf.
        const bins=step?[o.xm+1.6]:[o.xr+2.2,o.xr+4.9,o.xg-1.2];
        for(const x of bins){box(x,s*(o.B-.5),deck,2.3,.8,.95,C.green,.08);box(x,s*(o.B-.08),deck+.7,2.1,.05,.08,C.edge,.01)}
        if(step){
            // Pack rack: posts and two rails along the troop compartment, packs and rolls standing on the shelf.
            const x0=o.xr+.9,x1=o.xm-.6,y=s*(o.B-.05),zt=deck+1.9;
            for(const x of [x0,(x0+x1)/2,x1])rod([x,y,deck],[x,y,zt],.08,.08,C.steel,4);
            rod([x0,y,zt],[x1,y,zt],.07,.07,C.steel,4);
            const packs=[C.tan,C.cloth,C.tan,C.tan,C.cloth,C.tan];
            for(let i=0;i<6;i++){const x=x0+.75+i*(x1-x0-1.5)/5,h=1.4+(i%3)*.18;
                box(x,s*(o.B-.75),deck,1.3,1.1,h,packs[(i+(s>0?0:2))%6],.32);
                box(x+.1,s*(o.B-.75),deck+h-.05,.9,.9,.22,C.edge,.25);                                 // flap
                box(x,s*(o.B-.18),deck+h*.45,.9,.12,.12,C.gasket,.02)}                                // strap
        }
    }
}
// Remote roof gun with a front shield, sized to read at map zoom: the Lynx's and Marten's light roof gun.
function roofGun(K,x,y,z,rig,muzzles){
    const {C,box,rod}=K,kick=rig.stage===2?.4:0;
    rod([x,y,z],[x,y,z+.35],1.25,1.2,C.shade,14);
    box(x,y,z+.35,1.6,1.4,.7,C.green,.15);
    box(x+1,y,z+.5,.25,2.7,1.7,C.green,.08);box(x+1.1,y,z+2.15,.25,1.9,.22,C.edge,.03);          // shield
    box(x-.2,y+.85,z+.9,.9,.55,.6,C.tan,.06);box(x+.3,y,z+1.05,1.8,.5,.5,C.gasket,.05);
    box(x-.3,y-.9,z+1.05,.7,.6,.8,C.green,.08);box(x+.06,y-.9,z+1.3,.05,.4,.3,C.lens,.01);         // sight
    rod([x+1.2-kick,y,z+1.3],[x+5.6-kick,y,z+1.3],.15,.12,C.gasket,6);rod([x+5-kick,y,z+1.3],[x+5.7-kick,y,z+1.3],.2,.2,C.grease,6);
    muzzles.primary=[[x+1.2-kick,y,z+1.3],[x+5.7-kick,y,z+1.3]];
}
// Lynx scout car (4x4, short, spare wheel and mast on the back) and Marten carrier (8x8, tall mission module, rear
// ramp, firing-port vision blocks).
function armouredCar(K,type,design,rig,muzzles){
    const {C,box,rod}=K,scout=type==='scout';
    const o=scout?{xr:-7.3,xf:8.4,xg:3.4,xm:.6,rise:.9,B:4.35,zs:4.45,zr:6.9,zn:5.15,lw:2.6,zb:1.3,axles:[-4.25,3.6],R:1.85,Y:3.6,tw:1.5}:
        {xr:-10.3,xf:11.4,xg:6.6,xm:3.2,rise:1.3,B:4.8,zs:4.85,zr:7.3,zn:5.7,lw:2.8,zb:1.4,axles:[-7.6,-3.2,2,6.4],R:1.95,Y:3.9,tw:1.55};
    const top=carHull(K,o,design);
    // Vision blocks along the leaning sides of the troop compartment (the Lynx is drawn on the Marten's body).
    for(const s of [-1,1])if(scout)for(const x of [-5.2,-3.2,-1.2])box(x,s*(o.B-.45-.3*(top-.85-o.zs-.32)+.04),top-.85,.6,.06,.3,C.lens,.02);
        else for(const x of [-8.4,-6.4,-4.4,-2.4])box(x,s*(o.B-.45-.3*(7.75-o.zs-.32)+.04),7.75,.6,.06,.3,C.lens,.02);
    if(scout){
        // Spare wheel and door on the rear plate; a commander's hatch; mast antenna.
        box(o.xr-.06,-.9,2.2,.14,1.9,3.6,C.gasket,.04);
        rod([o.xr-.1,1.4,4.4],[o.xr-.75,1.4,4.4],1.35,1.35,C.rubber,16);rod([o.xr-.75,1.4,4.4],[o.xr-.85,1.4,4.4],.66,.6,C.green,12);
        box(-5,0,top-.02,1.7,1.5,.16,C.edge,.3);
        rod([o.xr+.9,-3.6,top],[o.xr+.75,-3.6,top+5],.07,.045,C.gasket,5);
    }else{
        // Rear ramp with an inset door and jerry cans either side, two roof hatches over the troop compartment,
        // stowage along the roof edges. wt: the roof's half width on the leaning sides.
        const wt=o.B-.45-.3*(top-o.zs-.32);
        box(o.xr-.02,0,2.1,.2,4,top-2.7,C.shade,.06);box(o.xr-.14,0,2.3,.12,3.6,top-3.2,C.green,.05);box(o.xr-.22,.9,3,.1,1.3,3.2,C.edge,.04);
        for(const s of [-1,1])for(const y of [2.5,3.2,3.9]){box(o.xr-.2,s*y,o.zs-1.1,.6,.62,1.3,C.tan,.06);box(o.xr-.25,s*y,o.zs+.2,.25,.25,.12,C.steel,.02)}
        for(const y of [-1.5,1.5])box(-6.4,y,top-.02,2.2,1.6,.16,C.edge,.3);
        for(const s of [-1,1])box(-3,s*(wt-.45),top-.02,4.2,.7,.45,C.tan,.06);
        rod([o.xr+1,wt-.4,top],[o.xr+.85,wt-.4,top+4.2],.07,.045,C.gasket,5);
    }
    // The roof mount on the mission module: empty ring, the roof gun, or (Marten) the two-man support turret.
    const rx=scout?-1.6:.9,ry=scout?0:-.55,gun=design.gun??'crewGun',z=top;
    rod([rx,ry,z-.05],[rx,ry,z+.15],1.45,1.45,C.gasket,16);
    if(gun==='crewGun')roofGun(K,rx,ry,z+.15,rig,muzzles);
    else if(gun==='supportTurret')supportTurret(K,rx,ry,z+.15,rig,muzzles);
    else rod([rx,ry,z+.15],[rx,ry,z+.35],1.2,.9,C.cloth,16);
}
// The Marten's infantry-support turret: a small slab turret, a heavy machine gun, sight head, smoke dischargers.
function supportTurret(K,x,y,z,rig,muzzles){
    const {C,box,rod}=K,kick=rig.stage===2?.6:0,at=(dx,dy)=>[x+dx,y+dy];
    K.loft([slabSec(2.6,.1,1.5,1.5,.25),slabSec(1.9,0,1.95,2.3),slabSec(-2,0,1.95,2.3),slabSec(-2.6,.3,1.75,2)].map(r=>r.map(([a,b,c])=>[x+a,y+b,z+c])),C.green);
    box(x+2.75,y,z+.35,.5,1.2,1.1,C.shade,.12);
    rod([x+3-kick,y,z+.9],[x+8.6-kick,y,z+.95],.3,.24,C.steel,10);rod([x+7.8-kick,y,z+.95],[x+8.7-kick,y,z+.95],.36,.36,C.steel,10);
    muzzles.primary=[[x+3-kick,y,z+.9],[x+8.7-kick,y,z+.95]];
    box(x-.6,y-1.2,z+1.95,1.3,1.1,.7,C.green,.12);box(x+.07,y-1.2,z+2.15,.06,.8,.38,C.lens,.02);
    box(x-.8,y+1,z+1.95,1.5,1.3,.16,C.edge,.3);
    for(const s of [-1,1]){const p=at(1.3,s*2.35);box(p[0],p[1],z+.95,1.1,.45,.45,C.shade,.06);for(let i=0;i<3;i++)box(p[0]+.58,p[1]-s*.12+s*i*.12,z+1.1,.06,.1,.14,C.gasket,.01)}
}
// The wheeled gun vehicle: the 8x8 hull, lower than the Marten, carrying the light tank turret.
function wheeledTank(K,design,rig,muzzles){
    const {C,faces,rod,move}=K,o={xr:-10.2,xf:11.1,xg:6.4,xm:-4.5,rise:.3,B:4.6,zs:4.65,zr:6.6,zn:5.35,lw:2.7,zb:1.35,axles:[-7.6,-3.4,2.2,6.4],R:1.9,Y:3.75,tw:1.55};
    carHull(K,o,design);
    if(design.bareChassis)return;
    const turret=tankFitting(design).turret,rx=.3;
    rod([rx,0,o.zr-.05],[rx,0,o.zr+.12],3.5,3.5,C.gasket,20);
    if(turret==='lightTurret'){
        const t0=faces.length,local={};
        lightTurretMount(K,{...design,...tankFitting(design)},rig,local);
        const shift=([x,y,z])=>[x+rx-.6,y,z+o.zr-4.45];
        move(t0,shift);for(const [k,a] of Object.entries(local))muzzles[k]=a.map(shift);
    }else rod([rx,0,o.zr+.12],[rx,0,o.zr+.32],3.2,2.7,C.cloth,20);
}
// Barrel with a fume extractor, recoil kick and muzzle brake ('pepperpot': a thick ported block), along a pitched
// axis from the breech b; pitch in radians. Returns the muzzle axis.
function artilleryBarrel(K,b,len,pitch,r,brake,rig){
    const {C,rod}=K,kick=rig.stage===2?2.2:0,c=Math.cos(pitch),s=Math.sin(pitch);
    const at=u=>[b[0]+c*(u-kick),b[1],b[2]+s*(u-kick)];
    rod(at(0),at(len),r,r*.82,C.steel,14);
    rod(at(len*.42),at(len*.42+1.4),r*1.4,r*1.4,C.steel,14);rod(at(len*.42-.3),at(len*.42),r,r*1.4,C.steel,14);rod(at(len*.42+1.4),at(len*.42+1.7),r*1.4,r,C.steel,14);
    if(brake){rod(at(len-.1),at(len+1.2),r*1.45,r*1.45,C.steel,10);rod(at(len+.25),at(len+.85),r*1.5,r*1.5,C.gasket,10);rod(at(len+1.21),at(len+1),r*.7,r*.7,C.gasket,8)}
    else rod(at(len),at(len+.4),r*1.15,r*1.15,C.steel,12);
    return [at(0),at(len+(brake?1.2:.4))];
}
// The Bracken works' armoured cab (Bracken and Ferret): tall slab box, short sloped brow, small windscreens, door
// windows, side grille, ladder, mirrors, bumper and lamps. lockers: the Bracken's side lockers behind the cab.
function armouredCab(K,lockers){
    const {C,box,rod}=K;
    K.loft([slabSec(5.2,3,8.3,3.85,.35),slabSec(10.3,3,8.3,3.85,.35),slabSec(11,3,7.6,3.75,.3),slabSec(11.3,3.2,4.2,3.55,.2)],C.green);
    for(const s of [-1,1]){
        box(11.05,s*1.6,6.3,.08,2.1,1,C.gasket,.05);box(11.1,s*1.6,6.4,.05,1.8,.8,C.lens,.04);
        box(9.3,s*3.87,5.6,1,.06,1.7,C.gasket,.2);box(9.3,s*3.9,5.8,.75,.04,1.3,C.lens,.2);         // door window
        box(6.7,s*3.88,4.3,1.8,.06,3,C.gasket,.03);for(let z=4.5;z<7.2;z+=.3)box(6.7,s*3.92,z,1.6,.04,.1,C.steel,.01);
        for(const x of [5.35,5.95])rod([x,s*4,3.3],[x,s*4,8.3],.06,.06,C.steel,4);
        for(let z=3.8;z<8.2;z+=.6)rod([5.35,s*4,z],[5.95,s*4,z],.05,.05,C.steel,4);               // ladder
        rod([11.1,s*3.85,7.4],[11.6,s*4.45,7.6],.06,.06,C.steel,4);box(11.6,s*4.55,6.9,.15,.5,.9,C.gasket,.04); // mirror
        if(lockers){box(-1.2,s*3.45,3.2,4.8,.9,1.1,C.green,.1);box(-1.2,s*3.91,3.85,4.4,.04,.12,C.edge,.01)}    // side lockers
    }
    box(11.45,0,2.75,.55,7.2,.85,C.shade,.08);
    hullLamps(K,11.55,3.75,2.9,1.6,9.9,3.1,2.8);
    box(7.8,0,8.28,4,3.8,.14,C.edge,.2);
}
// Loaded cargo on a hauler: the cargo's own model, scaled down if it is longer or wider than the bed from x0 to x1,
// standing on the deck at height z. Faces go in before finishChassis grows the hauler, so they are shrunk to match.
function placeCargo(K,part,side,x0,x1,z){
    const faces=miniature(part.type,side,0,part,{}),all=faces.flatMap(f=>f.vertices);
    const lo=[0,1,2].map(i=>Math.min(...all.map(v=>v[i]))),hi=[0,1,2].map(i=>Math.max(...all.map(v=>v[i])));
    const k=Math.min(1/1.1,(x1-x0)/(hi[0]-lo[0]),7.2/(hi[1]-lo[1]));
    const cx=(lo[0]+hi[0])/2,cy=(lo[1]+hi[1])/2,mid=(x0+x1)/2;
    const place=([x,y,zz])=>[mid+(x-cx)*k,(y-cy)*k,z+(zz-lo[2])*k];
    for(const f of faces)K.faces.push({...f,vertices:f.vertices.map(place)});   // ref left as drawn: the cargo keeps its own camouflage
}
// Ferret: the works' troop truck. The same cab, frame, skirts and fender line as the Bracken, one steered axle under
// the cab, two rear axles on dual tyres (eight rear wheels) under a long troop bed with drop sides and a canvas canopy.
// The hauler swaps the canopy for a flatbed with a winch and fold-down ramps; the lowboy trailer hitches behind it.
function ferret(K,hauler=false,trailer=false,bare=false,hauled=null,side=0){
    const {C,box,rod}=K,h0=K.faces.length;
    const axles=[-8.4,-4.9,8.4],R=1.65,Y=3.15,tw=1.3;
    for(const s of [-1,1])for(const x of axles){
        carWheel(K,x,s*Y,R,tw,s);
        if(x<0)carWheel(K,x,s*(Y-tw-.08),R,tw,s);                                                  // inner tyre of the dual pair
    }
    box(-.6,0,2.2,22,4,1.4,C.shade,.12);                                                            // frame rails
    armouredCab(K,false);
    archSkirt(K,{x0:-11.4,x1:10.9,axles,R,y:3.8,zLow:R*1.02,zTop:4.2});
    for(const s of [-1,1])box(-.25,s*3.84,4.12,22.3,.2,.14,C.edge,.03);
    // The bare chassis (research card): cab, frame rails and running gear, no bed module yet.
    if(bare){box(-3.4,0,3.4,16,3.2,.25,C.steel,.04);for(const x of [-10.6,-6.4,-2.2,2])box(x,0,3.4,.3,6.6,.25,C.steel,.03)}
    else if(hauler){
        // Flatbed: steel deck with rub rails, a winch housing and cable reel behind the cab, a headboard guard,
        // tie-down rings, and two ramps folded up at the tail.
        box(-3.4,0,3.6,16,7.6,.55,C.steel,.08);
        for(let x=-10.6;x<4;x+=1.2)box(x,0,4.15,.12,7.2,.05,C.edge,.01);
        for(const s of [-1,1]){
            box(-3.4,s*3.75,4.05,16,.18,.3,C.green,.03);
            for(const x of [-9.4,-5.6,-1.8,2])rod([x,s*3.5,4.2],[x,s*3.5,4.5],.18,.18,C.gasket,6);
            box(-11.1,s*2.3,4.15,.3,1.5,2.6,C.green,.06);                                               // folded ramp
        }
        box(4,0,4.15,.4,7.2,3.4,C.green,.08);for(let z=4.6;z<7.4;z+=.55)box(3.75,0,z,.1,6.8,.12,C.edge,.01); // headboard
        box(2.8,0,4.15,1.9,3.2,1.5,C.shade,.12);rod([2.8,-1.2,5.1],[2.8,1.2,5.1],.55,.55,C.grease,12);     // winch and drum
        rod([2.8,0,5.1],[-11,0,4.4],.04,.04,C.steel,4);                                                  // winch cable
        if(hauled&&(hauled.type==='gun'||!trailer))placeCargo(K,hauled,side,-10.8,1.8,4.15);
        if(trailer){
            // Lowboy trailer on the hitch: gooseneck, a long low deck between two dual-tyred rear axles.
            box(-12.6,0,3.3,2.6,3.2,.9,C.green,.1);box(-14.2,0,2.4,1.6,4.6,1.6,C.green,.1);           // drawbar and gooseneck
            box(-21.3,0,1.6,15,7,.6,C.steel,.08);for(const s of [-1,1])box(-21.3,s*3.45,1.5,15,.2,.5,C.green,.03);
            for(const s of [-1,1])for(const x of [-26.5,-23.8]){
                carWheel(K,x,s*3.15,1.25,1.1,s);carWheel(K,x,s*1.95,1.25,1.1,s);
            }
            box(-29,0,2.2,.4,7,1.8,C.green,.05);for(const s of [-1,1])box(-29.1,s*3,2.6,.1,.5,.35,C.lamp,.02);
            if(hauled&&hauled.type!=='gun')placeCargo(K,hauled,side,-28.6,-13.6,2.2);
            // The rig is half again as long as a truck: draw it a little smaller and centred so it fits the frame.
            K.move(h0,([x,y,z])=>[(x+8.85)*.7,y*.7,z*.7]);
        }
    }else{
        box(-3.4,0,3.6,16,7.6,.6,C.green,.1);                                                           // bed floor
        for(const s of [-1,1]){
            box(-3.4,s*3.7,4.2,16,.22,1.3,C.green,.05);                                                 // drop sides
            for(let x=-10.4;x<4;x+=2.4)box(x,s*3.83,4.3,.12,.05,1.1,C.edge,.01);                        // side stakes
            box(4.25,s*2.55,4.2,.9,.85,1.5,C.tan,.06);                                                  // jerry cans behind the cab
        }
        // Canvas canopy: a tall body, a crowned roof, hoop bands, the rear opening dark with the tailgate and a step.
        box(-3.4,0,5.4,15.4,7.2,3.3,C.cloth,.45);box(-3.4,0,8.5,15,6.2,.6,C.cloth,.55);
        for(const x of [-10.6,-7.2,-3.8,-.4,3])box(x,0,5.35,.22,7.3,3.8,C.grease,.3);
        box(-11.2,0,5.5,.12,6.2,2.9,C.shade,.25);
        box(-11.35,0,3.2,.2,7.4,1.9,C.green,.05);box(-11.5,0,2.5,.5,2.2,.12,C.steel,.04);
        for(const s of [-1,1])box(-11.45,s*3.2,3.4,.1,.5,.35,C.lamp,.02);                                // tail lamps
    }
    rod([3.9,-3.3,4.4],[3.9,-3.3,9.6],.07,.045,C.gasket,5);                                          // radio whip
}
// Bracken: an 8x8 armoured-cab truck howitzer. Tall armoured cab over the front axles, a tarpaulin-covered load bed,
// the gun on a rear mount with its barrel travelling forward over the cab, a stabiliser spade at the back.
function bracken(K,design,rig,muzzles){
    const {C,box,rod,sidePlate,slab}=K,family=fittedArtilleryFamily(design);
    const axles=[-10,-6.2,4.6,8.4],R=1.65,Y=3.15,tw=1.45;
    for(const s of [-1,1])for(const x of axles)carWheel(K,x,s*Y,R,tw,s);
    box(-1.6,0,2.2,20,4,1.4,C.shade,.12);                                                          // frame rails
    armouredCab(K,true);
    // Wheel housings along the whole truck with a fender lip, the covered load bed behind the cab.
    archSkirt(K,{x0:-11.4,x1:10.9,axles,R,y:3.8,zLow:R*1.02,zTop:4.2});
    for(const s of [-1,1])box(-.25,s*3.84,4.12,22.3,.2,.14,C.edge,.03);
    box(.1,0,3.5,7.2,7.6,.7,C.green,.1);
    box(.1,0,4.2,6.8,7,2.4,C.cloth,.7);box(-.3,0,6.6,5.6,6.2,.8,C.cloth,.6);
    for(const x of [-2.6,.1,2.8])box(x,0,4.15,.2,7.2,3.3,C.grease,.4);                             // tie-down straps
    // Rear gun platform, stabiliser spade folded down on rams.
    box(-7.4,0,3.5,8.6,7,1,C.green,.12);
    for(let x=-11.2;x<-3.4;x+=1.3)box(x,0,4.51,.14,6.6,.05,C.edge,.01);
    slab([-11.6,3.6],[-12.8,.4],.3,-3,3,C.steel);
    for(const s of [-1,1])rod([-10.6,s*2.4,4],[-12.3,s*2.4,1.4],.2,.2,C.grease,8);
    const mx=-6.8,mz=4.5;
    rod([mx,0,mz],[mx,0,mz+.45],2.6,2.6,C.gasket,18);
    if(family==='none'){rod([mx,0,mz+.45],[mx,0,mz+.65],2.3,1.9,C.cloth,16);for(const y of [-2.2,2.2])box(-10.2,y,mz,2,1.8,.9,C.tan,.08);return}
    // Mount: turntable, tall trunnion side frames, cradle with recoil cylinders, ammunition rack behind.
    rod([mx,0,mz+.45],[mx,0,mz+1],2.3,2.2,C.shade,16);
    for(const s of [-1,1]){
        sidePlate([[mx-2.4,mz+1],[mx+1.8,mz+1],[mx+.9,mz+5.4],[mx-1.5,mz+5.4]],s*1.25,s*.35,C.green);
        box(mx-.3,s*1.75,mz+4.2,1.1,.3,1.1,C.steel,.1);                                               // trunnion
    }
    box(mx-3.4,0,mz+1,1.6,4,2.6,C.green,.12);for(let i=0;i<4;i++)box(mx-4.22,-1.4+i*.95,mz+1.4,.06,.6,1.8,C.gasket,.02);
    const pitch=.06,b=[mx-1.6,0,mz+4.7],cradle=[b[0]+Math.cos(pitch)*4.6,0,b[2]+Math.sin(pitch)*4.6];
    box(mx-.3,0,mz+3.8,4.2,1.9,1.5,C.steel,.15);
    for(const z of [-.75,.75])rod([b[0]+.4,0,b[2]+z],[cradle[0],0,cradle[2]+z],.28,.28,C.grease,10);
    muzzles.primary=artilleryBarrel(K,b,family==='fieldGun'?18:21.6,pitch,.48,family!=='fieldGun',rig);
}
// Cairn: a tracked support chassis with the engine and driver forward and the fighting compartment aft: a large
// faceted turret for the howitzers, an open shielded mount for the field gun, a twin-pod rocket launcher, or a bare ring.
function cairn(K,design,rig,muzzles){
    const {C,faces,box,rod,sidePlate,move}=K,family=fittedArtilleryFamily(design);
    cairnHull(K);
    const rx=-3.4,rz=5.4;
    rod([rx,0,rz-.05],[rx,0,rz+.14],3.7,3.7,C.gasket,20);
    if(family==='none'){rod([rx,0,rz+.14],[rx,0,rz+.34],3.4,2.8,C.cloth,20);for(const y of [-3.2,3.2])box(-8.6,y,rz,2.4,1.6,.8,C.tan,.08);return}
    cairnArmament(K,design,rig,muzzles,family,rx,rz);
}
// The Medium Cairn: the Cairn hull drawn 12% longer, 8% wider and 10% taller (bigger running gear, deeper hull), with
// the 24-tube thermobaric launcher (armour-models.js launcherMount) on its deck and rear stabiliser jacks to the ground.
function mediumCairn(K,design,rig,muzzles){
    const {C,box,rod,move}=K,h0=K.faces.length,sx=1.12,sy=1.08,sz=1.1;
    cairnHull(K);
    move(h0,([x,y,z])=>[x*sx,y*sy,z*sz]);
    const deck=5.4*sz,dz=deck-4.45,dx=-1.2;
    for(const s of [-1,1])box(-2,s*(5.6*sy+.12),4.2,9,.3,1.5,C.green,.08);                          // side armour skirts
    if(fittedArtilleryFamily(design)!=='thermobaric'){
        rod([dx,0,deck-.05],[dx,0,deck+.14],3.7,3.7,C.gasket,20);rod([dx,0,deck+.14],[dx,0,deck+.34],3.4,2.8,C.cloth,20);return}
    const l0=K.faces.length,local={};
    launcherMount(K,design,local,{jacks:false});
    const shift=([x,y,z])=>[x+dx,y,z+dz];
    move(l0,shift);muzzles.primary=local.primary.map(shift);
    const jx=-11.2*sx;
    for(const s of [-1,1]){box(jx,s*3.4,3.4,.8,1,1.5,C.shade,.08);rod([jx,s*3.4,3.5],[jx,s*3.4,.35],.22,.22,C.steel,10);
        rod([jx,s*3.4,4.6],[jx,s*3.4,2.6],.32,.32,C.grease,10);rod([jx,s*3.4,.06],[jx,s*3.4,.3],.65,.65,C.shade,12)}
}
function cairnHull(K){
    const {C,box,rod,sidePlate}=K;
    runningGear(K,{y:4.45,w:2.25,n:7,x0:7.2,dx:2.4,zw:1.32,r:1.08,idler:[9.55,2.2,.88],sprocket:[-8.9,2.25,.98],teeth:1.04,
        rollers:[[5.4,1.8,-1.8,-5.4],3.06,.27],loop:[[-7.7,.24],[7.5,.24],[9.3,1.12],[10.5,2.2],[9.7,3.36],[-8.8,3.4],[-10,2.6],[-9.95,1.6],[-8.9,.82]],
        dampers:{xs:[],y:5.78,dz:.1}},'none');
    sidePlate([[-10.7,1.5],[9.3,1.5],[11.3,2.95],[11.3,3.65],[-10.9,3.65],[-10.9,1.95]],-3.2,6.4,C.shade);
    // Box hull with a long low glacis over the front engine; deep skirts over the upper run of the track.
    sidePlate([[-11,3.65],[11.2,3.65],[11.7,4.05],[6.4,5.4],[-11,5.4]],-5.6,11.2,C.green);
    sidePlate([[11.2,3.67],[11.7,4.05],[11.55,4.1],[11.05,3.72]],-5.55,11.1,C.edge);
    for(const s of [-1,1]){
        sidePlate([[-10.7,2.45],[9.6,2.45],[10.7,3.3],[10.7,3.7],[-10.7,3.7]],s*5.6,s*.2,C.green);
        sidePlate([[-10.6,2.3],[9.5,2.3],[9.5,2.48],[-10.6,2.48]],s*5.72,s*.06,C.gasket);
        for(let x=-8.6;x<9;x+=3.4)box(x,s*5.82,3.4,.14,.04,.14,C.steel,.02);
        for(const x of [-9.6,8.6])box(x,s*5.86,2.75,.8,.08,.25,C.steel,.03);                        // steps
        rod([-10.4,s*5.66,4.55],[4,s*5.66,4.55],.09,.09,C.gasket,6);
        box(-.6,s*5.62,4.5,1.8,.06,.6,C.edge,.03);                                                   // ammunition hatch
        // Headlight guards: a lamp in a rod cage on each front corner.
        box(10.4,s*4.3,4.3,.5,.75,.42,C.lamp,.08);
        for(const dy of [-.5,.5])rod([10.75,s*4.3+dy,4.15],[10.75,s*4.3+dy,4.95],.05,.05,C.steel,4);
        rod([10.75,s*4.3-.5,4.95],[10.75,s*4.3+.5,4.95],.05,.05,C.steel,4);
        box(11.6,s*2.4,2.95,.45,.5,.45,C.steel,.08);box(10.6,s*4.5,2.95,.12,1.8,.75,C.gasket,.02);
    }
    // Engine deck forward: grilles beside the driver's hatch, raised air intake, exhaust louvre on the right.
    for(const x of [4.6,2.6])box(x,-1.6,5.39,1.7,4.2,.07,C.gasket,.15);
    for(const x of [4.6,2.6])for(let y=-3.3;y<=.1;y+=.42)box(x,y,5.45,1.4,.12,.05,C.steel,.01);
    box(6.4,2.6,5.38,1.6,1.5,.16,C.edge,.3);for(const y of [2.15,2.6,3.05])box(7.2,y,5.2,.22,.34,.2,C.lens,.03);
    box(3.6,4.4,5.38,1.6,1.2,.55,C.green,.1);box(3.6,5.62,4.3,2.2,.12,.8,C.gasket,.04);
    box(-11.15,0,3.9,.2,3.6,1.4,C.shade,.04);                                                       // rear door
}
function cairnArmament(K,design,rig,muzzles,family,rx,rz){
    const {C,faces,box,rod,sidePlate,move}=K;
    if(family==='rocket'){
        // Twin launcher pods (2 x 3 tubes each) on a cradle pivoted at the rear, raised 18 degrees.
        rod([rx,0,rz+.14],[rx,0,rz+.6],3.2,3,C.shade,18);
        for(const s of [-1,1])sidePlate([[rx-3.6,rz+.6],[rx+2.4,rz+.6],[rx-1,rz+2.4],[rx-3.6,rz+2.4]],s*2.6,s*.3,C.green);
        const p0=faces.length,px=rx-3.4,pz=rz+2.3,a=18*Math.PI/180;
        rod([px,-3.2,pz],[px,3.2,pz],.38,.38,C.steel,12);
        for(const s of [-1,1]){
            box(px+4.6,s*1.65,pz,9.6,3.1,2.8,C.green,.1);
            box(px+9.42,s*1.65,pz+.05,.06,2.8,2.7,C.edge,.02);
            for(const x of [px+1.5,px+4.6,px+7.7])box(x,s*1.65,pz-.04,.35,3.2,2.9,C.shade,.03);   // pod straps
            for(let i=0;i<2;i++)for(let j=0;j<3;j++){const yy=s*1.65+(j-1)*.95,zz=pz+.75+i*1.3;
                rod([px+9.46,yy,zz],[px+9.5,yy,zz],.38,.38,C.gasket,12)}
        }
        const lift=([x,y,z])=>{const u=x-px,w=z-pz;return [px+u*Math.cos(a)-w*Math.sin(a),y,pz+u*Math.sin(a)+w*Math.cos(a)]};
        move(p0,lift);
        muzzles.primary=[lift([px,0,pz+1.4]),lift([px+9.5,0,pz+1.4])];
        for(const s of [-1,1])rod([rx+1.6,s*2.1,rz+.6],[rx+2.3,s*2.1,rz+3.2],.24,.24,C.grease,8);
        return;
    }
    // Howitzers: a large faceted turret overhanging the rear (vertical lower sides, sloped upper sides and front),
    // side ventilation grilles, stowage, a big mantlet and cradle sleeve, a long barrel with a pepperpot muzzle brake.
    const long=family==='longHowitzer',local=([x,y,z])=>[rx+x,y,rz+z],h0=faces.length;
    K.loft([facetSec(4.9,.3,1.1,2.1,3.3,.7),facetSec(3.3,.2,2,4,4.4,1.1),facetSec(-6.6,.2,2,4,4.4,1.1),facetSec(-7.9,.55,2,3.6,4.2,1)],C.green);
    for(const s of [-1,1]){
        box(-2.2,s*4.42,.9,3.4,.06,1,C.gasket,.03);for(let x=-3.7;x<-.7;x+=.34)box(x,s*4.46,1.4,.14,.04,.9,C.steel,.01);  // ventilation grille
        box(-5.6,s*4.55,.6,2.6,.4,1.3,C.green,.08);box(-5.6,s*4.76,1.3,2.4,.04,.1,C.edge,.01);       // stowage box
        box(1.6,s*4.43,1.2,1.6,.06,.7,C.edge,.03);                                                    // side hatch
        box(4,s*3.75,1.95,1.2,.55,.5,C.shade,.08);for(let i=0;i<4;i++)box(4.62,s*3.57+s*i*.12,2.12,.06,.11,.15,C.gasket,.01);
        rod([2.6,s*3.25,4.05],[-5.6,s*3.25,4.05],.06,.06,C.steel,5);                                  // roof rails
    }
    for(const x of [-1,-4])box(x,0,3.99,2.2,5.2,.06,C.edge,.05);                                    // roof plates
    box(.4,2.2,4,1.6,1.5,.16,C.edge,.3);box(-2.6,-2.2,4,1.6,1.5,.16,C.edge,.3);
    box(2.2,-2.4,4.02,1.4,1,.75,C.green,.12);box(2.93,-2.4,4.25,.06,.7,.4,C.lens,.02);
    rod([-6,2.8,3.8],[-6.1,2.8,8.8],.05,.035,C.gasket,5);
    if(design.kit==='secondary')muzzles.secondary=K.rws(-1.4,-.2,4.02);
    box(5.3,0,.8,1.4,2.8,2.3,C.green,.2);box(4.95,0,.95,.5,3.3,2,C.cloth,.25);
    move(h0,local);if(muzzles.secondary)muzzles.secondary=muzzles.secondary.map(local);
    const b=[rx+6,0,rz+2],pitch=.02;
    rod([b[0],0,b[2]],[b[0]+3.6,0,b[2]+.07],.95,.9,C.green,14);                                     // cradle sleeve
    muzzles.primary=artilleryBarrel(K,[b[0]+.2,0,b[2]],long?14.4:12.6,pitch,.5,true,rig);
    if(long)for(const s of [-1,1])rod([9.4,s*.9,5.4],[10.4,s*.5,b[2]-.7],.12,.12,C.steel,6);        // travel lock
}
// Towed guns: two big lugged tyres, a box carriage, cradle with recuperator cylinders over and under the barrel, a
// small angled shield, long split trails with spades. The long gun has a longer barrel and a pepperpot brake.
function towedGun(K,design,rig,muzzles){
    const {C,box,rod}=K,family=fittedArtilleryFamily(design),long=family==='longHowitzer';
    const len={fieldGun:10,howitzer:11.5,longHowitzer:14}[family]??10,R=1.75,trail=long?-11:-9;
    for(const s of [-1,1])carWheel(K,0,s*2.9,R,1.15,s);
    rod([0,-2.6,R],[0,2.6,R],.32,.32,C.steel,10);
    box(-.3,0,R-.3,3.4,3,1.2,C.green,.2);
    for(const s of [-1,1]){
        const a=[-1,s*1,R-.1],b=[trail,s*(long?4:3.5),.3];
        K.loft([[a,[a[0],a[1]+s*.55,a[2]],[a[0],a[1]+s*.55,a[2]+.75],[a[0],a[1],a[2]+.75]],[b,[b[0],b[1]+s*.45,b[2]],[b[0],b[1]+s*.45,b[2]+.5],[b[0],b[1],b[2]+.5]]],C.green);
        box(b[0]-.35,b[1]+s*.22,0,.9,1.5,.95,C.steel,.06);rod([b[0]+.6,b[1],b[2]+.55],[b[0]+.6,b[1]+s*.45,b[2]+.55],.25,.25,C.steel,6); // spade, handle
        // Shield wing: a plate stepped out over the wheel, its top cut at an angle.
        K.loft([[[1.3,s*.7,R+.4],[1.3,s*2.6,R+.4],[1.3,s*2.6,R+2.2],[1.3,s*.7,R+3]],[[1.12,s*.7,R+.4],[1.12,s*2.6,R+.4],[1.12,s*2.6,R+2.2],[1.12,s*.7,R+3]]],C.green);
        box(.3,s*1.05,R+.9,2.4,.25,1.6,C.green,.06);                                                 // cradle cheeks
    }
    const pitch=long?.2:.16,b=[-2.6,0,R+2],c=Math.cos(pitch),s=Math.sin(pitch),at=(u,dz=0)=>[b[0]+c*u-s*dz,0,b[2]+s*u+c*dz];
    rod(at(.4,.62),at(6,.62),.3,.3,C.grease,10);rod(at(.4,-.62),at(5.2,-.62),.32,.32,C.grease,10);  // recuperator cylinders
    box(-.4,0,R+1.4,3.2,1.2,1.1,C.steel,.12);
    muzzles.primary=artilleryBarrel(K,b,len,pitch,long?.46:.42,family!=='fieldGun',rig);
}
