'use strict';
// Kestrel Compact roster concepts, in the Stepped Fleet Armor style (concept-art/fleet/UNIT_ART_STYLE.md).
// Builds on ../fleet/voxel.js (builder, palette, renderer) and ../fleet/units.js (approved gunship, tank, carrier).
// Concept only: the game does not load this file.

const kestrel={};
// Build a part in its own builder and map its vertices (scale, move), so variants reuse one design.
function part(draw,map){const m=fleetBuilder();draw(m);return m.faces.map(f=>({vertices:f.vertices.map(map),color:f.color}))}
const scaled=(sx,sy,sz,ox=0,oy=0,oz=0)=>([x,y,z])=>[ox+x*sx,oy+y*sy,oz+z*sz];

// ---------------------------------------------------------------------------------------------------------------
// Infantry: on foot. Angular helmet plates, overlapping chest and abdomen plates, dark fabric at the joints, a red
// band on the left shoulder. Each role changes posture, gear or silhouette.
kestrel.trooper=({gun='rifle',kit='none'}={})=>{
    const m=fleetBuilder(),{box,loft,plate,rod,face}=m,F=FLEET;
    const smg=gun==='smg',support=gun==='supportWeapon',heavy=kit==='protection';
    const crouch=smg?.7:support?.2:0,lean=smg?.95:0,stride=kit==='lightPack'?1.25:smg?1:.65,wide=support?.75:.55;
    // Legs: armoured shins, dark knees and hips.
    for(const [y,dx] of [[-wide,stride],[wide,-stride*.8]]){
        box(dx+.25,y,0,1.45,.8,.55,F.boot,.15);
        rod([dx,y,.5],[dx*.55,y,2.25-crouch],.4,.38,F.armorDark,8);
        box(dx*.75+.25,y,1,.3,.6,1,F.armor,.08);
        rod([dx*.55,y,2.1-crouch],[dx*.55,y,2.45-crouch],.42,.42,F.recess,8);
        rod([dx*.55,y,2.4-crouch],[lean*.2,y*.9,3.6-crouch],.46,.44,F.cloth,8);
    }
    const t=3.35-crouch,lx=lean;
    box(lx*.2,0,t,1.25,1.95,.6,F.recess,.25);
    box(lx*.3,0,t+.55,1.3,1.85,.8,F.armorDark,.3);
    loft([plate(lx*.45+.12,0,t+1.15,1.55,2.15,.42),plate(lx*.55+.18,0,t+2.3,1.4,2.25,.42)],heavy?F.armorLight:F.armor);
    // Shoulders: angular pauldrons over dark joints; the left one carries the stripe.
    for(const y of [-1,1]){
        rod([lx*.55,y*1.2,t+1.9],[lx*.55,y*1.35,t+1.9],.42,.42,F.recess,8);
        const s=heavy?1.35:1;
        loft([plate(lx*.55,y*1.32,t+1.75,1.1*s,.75*s,.25),plate(lx*.55,y*1.28,t+2.35,.9*s,.6*s,.22)],F.armorLight);
    }
    box(lx*.55,-1.3,t+2.36,.9,.5,.06,F.stripe,.1);
    // Helmet: angular plates, brow plate, dark visor slit, side plates.
    const hx=lx*.7+.1,hz=t+2.75;
    rod([hx,0,t+2.3],[hx,0,hz],.38,.38,F.recess,8);
    loft([plate(hx,0,hz,1.55,1.45,.45),plate(hx-.05,0,hz+.8,1.45,1.35,.45),plate(hx-.15,0,hz+1.2,1.05,1,.4)],F.armor);
    box(hx+.62,0,hz+.55,.32,1.4,.24,F.armorLight,.08);
    face([[hx+.79,-.5,hz+.3],[hx+.79,.5,hz+.3],[hx+.79,.5,hz+.5],[hx+.79,-.5,hz+.5]],F.void);
    for(const y of [-1,1])box(hx-.1,y*.78,hz+.15,1,.12,.6,F.armorLight,.05);
    // Back: field pack (none with the light pack), the engineer's tool pack with mast and spade.
    if(kit!=='lightPack')box(-1.05,0,t+.75,.85,1.6,1.65,kit==='engineer'?F.armor:F.armorDark,.25);
    if(kit==='engineer'){box(-1.15,0,t+2.4,.9,1.5,.5,F.armorDark,.2);rod([-1.3,.55,t+2.9],[-1.3,.55,t+5],.06,.05,F.metal,6);rod([-1.55,-.55,t+.6],[-1.55,-.75,t+3.2],.1,.1,F.metal,6);box(-1.6,-.8,t+3.25,.3,.6,.7,F.metal)}
    if(kit==='grenades')for(const y of [-.6,0,.6])box(lx*.55+.75,y,t+1.45,.35,.42,.5,F.armorDark,.08);
    // Protective gear: a tall angular shield carried on the left arm, in front of the body.
    if(heavy)loft([[[1.35,-.2,t-.6],[1.35,-1.95,t-.6],[1.35,-1.95,t+2.5],[1.35,-1.1,t+2.9],[1.35,-.2,t+2.5]],[[1.65,-.2,t-.6],[1.65,-1.95,t-.6],[1.65,-1.95,t+2.5],[1.65,-1.1,t+2.9],[1.65,-.2,t+2.5]]],F.armorLight);
    if(heavy)box(1.7,-1.1,t+1.9,.06,1.2,.3,F.stripe);
    // Arms and weapon.
    const sh=[lx*.55,0,t+1.95];
    if(kit==='grenades'){
        // Grenadier: the throwing arm raised high above the helmet, grenade in hand.
        rod([sh[0],-1.3,sh[2]],[sh[0]+.4,-1.5,sh[2]+2.6],.32,.3,F.cloth,8);box(sh[0]+.45,-1.5,sh[2]+2.6,.7,.7,.7,F.armorDark,.2);
        rod([sh[0],1.3,sh[2]],[sh[0]+1.1,.7,sh[2]-.6],.3,.28,F.cloth,8);
        rod([sh[0]+1.4,.6,sh[2]-.5],[sh[0]-.4,.6,sh[2]-.9],.14,.14,F.void,6);
    }else if(support){
        rod([sh[0],1.3,sh[2]],[sh[0]+.9,.95,sh[2]+.1],.3,.28,F.cloth,8);rod([sh[0],-1.3,sh[2]],[sh[0]+.8,-.2,sh[2]-.2],.3,.28,F.cloth,8);
        rod([sh[0]+3.2,1.05,sh[2]+.35],[sh[0]-1.4,1.05,sh[2]+.35],.34,.34,F.gun,10);
        box(sh[0]+.2,1.05,sh[2]+.1,1.4,.7,.6,F.gun,.15);
        rod([sh[0]+3.2,1.05,sh[2]+.35],[sh[0]+3.5,1.05,sh[2]+.35],.4,.4,F.void,10);
    }else{
        const len=smg?1.8:2.6,drop=smg?.2:-.55;
        rod([sh[0],1.3,sh[2]],[sh[0]+.8,.7,sh[2]-.5],.3,.28,F.cloth,8);rod([sh[0],-1.3,sh[2]],[sh[0]+1.2,.2,sh[2]-.35],.3,.28,F.cloth,8);
        rod([sh[0]+.1,.5,sh[2]-.7],[sh[0]+.1+len,.5,sh[2]-.7-drop*.3],smg?.16:.12,smg?.16:.12,F.void,6);
        box(sh[0]+.3,.5,sh[2]-.95,smg?.8:1.1,.25,.45,F.gun,.08);
    }
    return m.faces;
};

// ---------------------------------------------------------------------------------------------------------------
// Tanks: the approved hover tank's hull and turret, sized per class, with fittings added as plates and housings.
function tankHull(m,{len=1,w=1}={}){
    const {hull,box,loft,plate,sidePlate,endPlate,sideRecess,outlet,liftVent,mark}=m,z=HOVER,F=FLEET,X=x=>x*len,Y=y=>y*w;
    hull([[X(-12),Y(13.6),z+.6,z+4.6,1.4],[X(-10.5),Y(15),z,z+5.2,1.6],[X(8),Y(15),z,z+5.2,1.6],[X(11.5),Y(13.4),z+.8,z+4.4,1.6],[X(12.8),Y(11),z+1.6,z+3.6,1.2]],F.armorDark);
    loft([plate(X(4.2),0,z+5.2,X(9),Y(13.6),1.6),plate(X(4.4),0,z+5.55,X(8.4),Y(13),1.5)],F.armorLight);
    loft([plate(X(-6.6),0,z+5.2,X(9.4),Y(13),1.5),plate(X(-6.6),0,z+5.45,X(9.2),Y(12.6),1.4)],F.armor);
    box(X(-8.6),0,z+5.45,X(4.2),Y(7.4),.04,F.recess,.3);
    for(let x=-10.3;x<=-7;x+=.7)box(X(x),0,z+5.48,.18,Y(6.8),.1,F.seam);
    for(const y of [-1,1]){
        box(X(5),y*Y(6.55),z+5.53,X(6),.22,.05,F.wear);
        sidePlate([[X(-9.5),z+2.7],[X(8),z+2.7],[X(8.8),z+3.5],[X(8.8),z+4.9],[X(-9.5),z+4.9]],y*Y(7.5),y*.32,F.armorLight);
        sidePlate([[X(-11),z+.15],[X(9.6),z+.15],[X(9.6),z+2.55],[X(-11),z+2.55]],y*Y(7.5),y*.7,F.armorDark);
        for(const x of [-7,-.5,6]){
            sideRecess(X(x)-1.6,X(x)+1.6,z+.4,z+1.6,y*(Y(7.5)+.7),y,.28,.3);
            sidePlate([[X(x)-1.3,z+.55],[X(x)+1.3,z+.55],[X(x)+1.3,z+.8],[X(x)-1.3,z+.8]],y*(Y(7.5)+.75),y*.02,F.glow);
        }
        mark(X(-6),y*(Y(7.5)+.35),z+3.3,.6,y);
    }
    endPlate([[Y(-3.6),z+1.4],[Y(3.6),z+1.4],[Y(3.6),z+4],[Y(-3.6),z+4]],X(-12),-.06,F.recess);
    for(const y of [-2.2,0,2.2])m.outlet(X(-12),Y(y),z+2.7,.7);
    for(const x of [6,-6])liftVent(X(x),0,z,4,Y(7));
}
function tankTurret(m,{gun='standard'}={}){
    const {box,loft,plate,rod,sidePlate}=m,z=HOVER,F=FLEET,tz=z+5.9;
    rod([-1.6,0,z+5.4],[-1.6,0,tz+.05],5.3,5.3,F.recess,20);
    loft([plate(-2.2,0,tz,10.4,9.4,1.6),plate(-2.4,0,tz+1.9,9.8,8.8,1.5)],F.armorDark);
    const cheek=[[4.8,1.9],[4.8,4.4],[1.4,6.4],[-4.2,6.4],[-4.2,4.6],[1.6,1.9]];
    for(const outline of [mirror(cheek),cheek])bevelBlock(m,outline,tz+.05,tz+1.65,tz+2.15,.6,F.armorLight);
    for(const y of [-1,1])sidePlate([[-4.25,tz+.2],[-4.05,tz+.2],[-4.05,tz+1.8],[-4.25,tz+1.8]],y*6.45,y*.06,F.void);
    for(const y of [-1,1])box(3.1,y*4.2,tz+2.14,2.6,.22,.05,F.wear);
    loft([plate(-1.4,0,tz+2.1,9.2,8.6,1.7),plate(-1.4,0,tz+2.42,9.2,8.6,1.7)],F.stripe);
    loft([plate(-1.4,0,tz+2.42,9.2,8.6,1.7),plate(-1.6,0,tz+2.72,8.6,8,1.6)],F.armor);
    box(-3.6,-2,tz+2.72,2.4,2.4,.35,F.armorLight,.5);
    loft([plate(-7.6,0,tz+.25,2.8,9,1),plate(-7.7,0,tz+1.85,2.6,8.4,.9)],F.armor);
    loft([plate(4.9,0,tz+.35,2.4,3.4,.6),plate(4.8,0,tz+1.9,2.2,3,.55)],F.gun);
    if(gun==='none')return;
    const cannon=gun==='cannon',end=cannon?18:15.5,r=cannon?.7:.58;
    rod([5.8,0,tz+1.15],[end,0,tz+1.15],r,r*.9,F.metal,10);
    rod([end,0,tz+1.15],[end+.8,0,tz+1.15],r*1.42,r*1.42,F.recess,10);
    if(cannon)box(end+.4,0,tz+.55,1.4,2.1,1.2,F.gun,.3);
    rod([end+.81,0,tz+1.15],[end+.5,0,tz+1.15],r*.82,r*.82,F.void,10);
}
const tankClass={light:{len:.86,w:.9,turret:.82},medium:{len:1,w:1,turret:1},heavy:{len:1.14,w:1.08,turret:1.16},wheeled:{len:1.02,w:.78,turret:.74}};
kestrel.tank=({base='light',turret='lightTurret',gun='standard',kit='none',armor='none',engine='none'}={})=>{
    const c=tankClass[base]||tankClass.light,m=fleetBuilder(),F=FLEET,z=HOVER;
    tankHull(m,c);
    let faces=m.faces;
    if(turret!=='none'){
        const s=c.turret*(turret==='heavyTurret'?1.12:turret==='mediumTurret'?1.04:1);
        faces=faces.concat(part(t=>tankTurret(t,{gun}),([x,y,q])=>[x*s+(base==='wheeled'?-3:0),y*s,z+5.4+(q-z-5.4)*s]));
    }else faces=faces.concat(part(t=>{t.rod([-1.6,0,z+5.4],[-1.6,0,z+5.8],5,5,F.recess,20);t.rod([-1.6,0,z+5.8],[-1.6,0,z+6.05],4.4,4.4,F.armorLight,16)},p=>p));
    // Fittings: a roof machine-gun housing, bolted appliqué plates, and a bigger engine deck with more outlets.
    const extra=fleetBuilder();
    const L=c.len,W=c.w,ts=c.turret,tz=z+5.4+(.5+2.72)*ts;
    if(kit==='secondary'){extra.loft([plate(-1.8*ts,2.6*ts,tz,2,1.6,.4),plate(-1.9*ts,2.6*ts,tz+.8,1.6,1.3,.35)],F.gun);extra.rod([-1*ts,2.6*ts,tz+.45],[2.2*ts,2.6*ts,tz+.45],.16,.15,F.metal,6);extra.rod([2.2*ts,2.6*ts,tz+.45],[2.45*ts,2.6*ts,tz+.45],.22,.22,F.void,6)}
    if(armor==='armor')for(const y of [-1,1]){
        extra.sidePlate([[-7*L,z+2.9],[5.6*L,z+2.9],[6.4*L,z+3.6],[6.4*L,z+4.8],[-7*L,z+4.8]],y*(7.82*W),y*.45,F.armor);
        for(const x of [-5,-1,3])extra.box(x*L,y*(7.82*W+.47),z+4.4,.3,.12,.3,F.seam);
        extra.box(0,y*(7.82*W+.47),z+4.76,12*L,.12,.05,F.wear);
    }
    if(engine==='engine'){
        extra.loft([plate(-9.8*L,0,z+5.45,4.4,10*W,1),plate(-9.8*L,0,z+6.2,4,9.4*W,.9)],F.armorDark);
        for(let x=-11.4;x<=-8.2;x+=.6)extra.box(x*L,0,z+6.22,.16,8*W,.1,F.seam);
        for(const y of [-3.6,3.6])extra.outlet(-12*L,y*W,z+4.6,.55);
    }
    function plate(x,y,zz,l,w,cut){const a=l/2,b=w/2;return [[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b]].map(([i,j])=>[x+i,y+j,zz])}
    return faces.concat(extra.faces);
};

// ---------------------------------------------------------------------------------------------------------------
// Scout: compact and narrow, a sharp prow, one offset sensor block, lift slots low on the flanks.
kestrel.scout=({gun='none'}={})=>{
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,liftVent,mark}=m,z=HOVER,F=FLEET;
    hull([[-8,8,z+.6,z+3.8,1.2],[-7,9,z,z+4.4,1.4],[3,9,z,z+4.4,1.4],[6.6,7.6,z+.5,z+3.4,1.2],[9.2,4.6,z+1.2,z+2.6,.9]],F.armorDark);
    loft([plate(-1.6,0,z+4.4,10.4,8.4,1.3),plate(-1.6,0,z+4.75,10,8,1.2)],F.armor);
    hull([[2.6,8.2,z+3.2,z+4.6,1.2],[6.2,7,z+2.6,z+3.6,1.1],[8.4,4.8,z+1.9,z+2.8,.8]],F.armorLight);
    // Offset sensor block to port, with its vision slit facing forward.
    bevelBlock(m,[[1.8,-.4],[1.8,-3.6],[-2.8,-3.6],[-2.8,-.4]],z+4.75,z+6.6,z+7.1,.45,F.armor);
    face([[1.83,-3.2,z+5.6],[1.83,-.8,z+5.6],[1.83,-.8,z+6.2],[1.83,-3.2,z+6.2]],F.glass);
    box(-.5,-2,z+7.1,2.2,1.6,.3,F.armorLight,.4);
    rod([-2.2,-3,z+7.1],[-2.2,-3,z+9],.1,.06,F.metal,6);
    box(-2.4,-2.05,z+6.6,.6,3.4,.06,F.stripe,.1);
    for(const y of [-1,1]){
        sidePlate([[-6.6,z+2.2],[2.6,z+2.2],[3.2,z+2.8],[3.2,z+4],[-6.6,z+4]],y*4.5,y*.3,F.armorLight);
        for(const x of [-4.5,.5])sideRecess(x-1.2,x+1.2,z+.4,z+1.4,y*4.5,y,.25,.28);
        for(const x of [-4.5,.5])sidePlate([[x-1,z+.55],[x+1,z+.55],[x+1,z+.75],[x-1,z+.75]],y*4.55,y*.02,F.glow);
        mark(-3,y*4.82,z+2.9,.45,y);
    }
    endPlate([[-2.6,z+1.2],[2.6,z+1.2],[2.6,z+3.4],[-2.6,z+3.4]],-8,-.06,F.recess);
    for(const y of [-1.3,1.3])m.outlet(-8,y,z+2.3,.6);
    liftVent(-2,0,z,4,5);
    if(gun==='crewGun'){
        bevelBlock(m,[[1.4,.6],[1.4,3.2],[-1.6,3.2],[-1.6,.6]],z+4.75,z+5.8,z+6.2,.3,F.gun);
        for(const y of [1.6,2.2]){rod([1.2,y,z+5.6],[3.6,y,z+5.6],.2,.18,F.metal,6);rod([3.6,y,z+5.6],[3.85,y,z+5.6],.27,.27,F.void,6)}
    }
    return m.faces;
};
// Carrier: the approved troop carrier, with the Marten's roof gun or infantry-support turret on the roof.
kestrel.carrier=({gun='none'}={})=>{
    const faces=fleetModels.carrier(),z=HOVER,F=FLEET;
    if(gun==='none')return faces;
    return faces.concat(part(m=>{
        if(gun==='crewGun'){
            bevelBlock(m,[[9.4,2.4],[9.4,5],[6.4,5],[6.4,2.4]],z+10.1,z+11.3,z+11.7,.3,F.gun);
            for(const y of [3.4,4]){m.rod([9.2,y,z+11],[11.8,y,z+11],.2,.18,F.metal,6);m.rod([11.8,y,z+11],[12.05,y,z+11],.27,.27,F.void,6)}
        }else{
            m.rod([7.5,0,z+10.3],[7.5,0,z+10.7],3,3,F.recess,16);
            bevelBlock(m,[[10,-1.8],[10,1.8],[8.6,3.2],[5.2,3.2],[5.2,-3.2],[8.6,-3.2]],z+10.65,z+12.3,z+12.8,.45,F.armorLight);
            m.box(7.4,0,z+12.8,3,4.4,.08,F.stripe,.3);
            m.loft([m.plate(10.3,0,z+11,1.4,1.8,.3),m.plate(10.2,0,z+12.2,1.2,1.5,.3)],F.gun);
            m.rod([10.9,0,z+11.6],[13.6,0,z+11.6],.3,.28,F.metal,8);m.rod([13.6,0,z+11.6],[14,0,z+11.6],.42,.42,F.recess,8);m.rod([14.01,0,z+11.6],[13.8,0,z+11.6],.24,.24,F.void,8);
        }
    },p=>p));
};

// ---------------------------------------------------------------------------------------------------------------
// Artillery. Field pieces stay separate equipment: a low hover sled with an angular gun shield, crewed by two
// troopers standing beside it. Self-propelled artillery uses one Kestrel hull per family, bare or fitted.
const barrelFor={fieldGun:{len:6.5,r:.42,lift:.12,brake:false},howitzer:{len:7.5,r:.55,lift:.38,brake:true},longHowitzer:{len:12,r:.6,lift:.22,brake:true}};
kestrel.fieldPiece=({family='fieldGun'}={})=>{
    const long=family==='longHowitzer',m=fleetBuilder(),{hull,box,loft,plate,rod,sidePlate}=m,F=FLEET,z=1.2,s=long?1.3:1;
    hull([[-5*s,6*s,z,z+1,.5],[3*s,6*s,z,z+1,.5],[4.4*s,4.8*s,z+.2,z+.9,.4]],F.armorDark);
    for(const y of [-1,1]){box(-1*s,y*3.1*s,z-.55,7.5*s,1,.6,F.armor,.25);box(-1*s,y*3.1*s,z-.6,6.8*s,.6,.06,F.glow,.1)}
    box(-4.2*s,0,z+1,2.2*s,3.4*s,.8,F.armor,.3);
    // Cradle and the shield: two angular plates meeting at the barrel.
    box(0,0,z+1,2.6*s,2.4*s,1.2,F.gun,.4);
    for(const y of [-1,1])loft([[[1.5*s,y*.6,z+1],[1.5*s,y*3*s,z+1],[1.5*s,y*3*s,z+3.6*s],[1.5*s,y*.6,z+4*s]],[[.9*s,y*.6,z+1],[.6*s,y*3.2*s,z+1],[.6*s,y*3.2*s,z+3.4*s],[.9*s,y*.6,z+3.8*s]]],F.armorLight);
    box(1.2*s,0,z+3.85*s,.7,1.4,.12,F.stripe,.1);
    const b=barrelFor[family],a=b.lift,p=[.8*s,0,z+2.3*s],tip=[p[0]+b.len*s*Math.cos(a),0,p[2]+b.len*s*Math.sin(a)];
    rod([p[0]-2*s,0,p[2]-2*s*Math.sin(a)],tip,b.r*s,b.r*s*.9,F.metal,10);
    if(long)for(const y of [-.75,.75])rod([p[0]-1.5,y,p[2]-.3],[p[0]+3.2,y,p[2]+.4],.26,.26,F.metal,8);
    if(b.brake){rod(tip,[tip[0]+.9*s*Math.cos(a),0,tip[2]+.9*s*Math.sin(a)],b.r*1.7*s,b.r*1.7*s,F.gun,10)}
    const end=b.brake?[tip[0]+.9*s*Math.cos(a),0,tip[2]+.9*s*Math.sin(a)]:tip;
    rod([end[0]+.01,0,end[2]],[end[0]-.3,0,end[2]-.3*Math.sin(a)],b.r*.8*s,b.r*.8*s,F.void,10);
    // Crew: two troopers beside the piece, one at the breech.
    const crew=[...part(t=>{},p=>p),...kestrel.trooper({}).map(f=>({vertices:f.vertices.map(([x,y,q])=>[x-4.5*s,y+5.2*s,q]),color:f.color})),
        ...kestrel.trooper({kit:'lightPack'}).map(f=>({vertices:f.vertices.map(([x,y,q])=>[x*.0+(-x)-1.5*s,-y-5.2*s,q]),color:f.color}))];
    return m.faces.concat(crew);
};
// The self-propelled artillery hull: light (Bracken) and heavy (Cairn) sizes, a recessed mount ring on the deck.
function artilleryHull(m,heavy){
    const {hull,box,loft,plate,rod,sidePlate,endPlate,sideRecess,liftVent,mark}=m,z=HOVER,F=FLEET,L=heavy?1.15:.95,W=heavy?1:.88;
    hull([[-12*L,13*W,z+.6,z+4.8,1.4],[-10.8*L,14*W,z,z+5.4,1.6],[7*L,14*W,z,z+5.4,1.6],[10.4*L,12*W,z+.8,z+4.4,1.6],[12*L,9*W,z+1.6,z+3.6,1.2]],F.armorDark);
    loft([plate(6*L,0,z+5.4,8*L,12.6*W,1.6),plate(6.2*L,0,z+5.75,7.4*L,12*W,1.5)],F.armorLight);
    loft([plate(-4.6*L,0,z+5.4,13*L,12.8*W,1.5),plate(-4.6*L,0,z+5.7,12.6*L,12.4*W,1.4)],F.armor);
    for(const y of [-1,1]){
        sidePlate([[-10*L,z+2.8],[7.4*L,z+2.8],[8.2*L,z+3.6],[8.2*L,z+5],[-10*L,z+5]],y*7*W,y*.32,F.armorLight);
        sidePlate([[-11*L,z+.15],[9*L,z+.15],[9*L,z+2.6],[-11*L,z+2.6]],y*7*W,y*.7,F.armorDark);
        for(const x of [-7,0,6]){sideRecess(x*L-1.5,x*L+1.5,z+.4,z+1.6,y*(7*W+.7),y,.28,.3);sidePlate([[x*L-1.2,z+.55],[x*L+1.2,z+.55],[x*L+1.2,z+.8],[x*L-1.2,z+.8]],y*(7*W+.75),y*.02,F.glow)}
        sidePlate([[8.6*L,z+.9],[9.6*L,z+.9],[9.6*L,z+5],[8.6*L,z+5]],y*(7*W+.3),y*.08,F.stripe);
        mark(-8*L,y*(7*W+.35),z+3.6,.55,y);
    }
    endPlate([[-3.4,z+1.4],[3.4,z+1.4],[3.4,z+4.2],[-3.4,z+4.2]],-12*L,-.06,F.recess);
    for(const y of [-1.8,1.8])m.outlet(-12*L,y,z+2.8,.7);
    for(const x of [6,-6])liftVent(x*L,0,z,4,7*W);
    rod([-3*L,0,z+5.6],[-3*L,0,z+5.85],4.6*W,4.6*W,F.recess,20);
    return {z:z+5.85,x:-3*L,L,W};
}
kestrel.artillery=({heavy=true,family='none'}={})=>{
    const m=fleetBuilder(),{box,loft,plate,rod}=m,F=FLEET,h=artilleryHull(m,heavy),tz=h.z,x=h.x;
    if(family==='none'){rod([x,0,tz],[x,0,tz+.25],3.9*h.W,3.9*h.W,F.armorLight,16);box(x,0,tz+.25,2.4,2.4,.15,F.seam,.4);return m.faces}
    if(family==='rocket'){
        // A raised cradle carrying two pods of launch tubes: no barrel, a boxy profile pitched up.
        box(x,0,tz,4.4,5.6,1.4,F.gun,.6);
        const a=.5;m.mount([x+.5,0,tz+2.4],0,a,()=>{
            for(const y of [-1.7,1.7]){
                m.box(-.4,y,-1.5,7.4,3,3,F.armor,.4);
                m.box(-.4,y,1.5,7.4,3,.12,F.armorLight,.4);
                for(const dy of [-.8,0,.8])for(const dz of [-.8,0,.8]){m.rod([3.36,y+dy,dz],[3.5,y+dy,dz],.34,.34,F.recess,8);m.rod([3.51,y+dy,dz],[3.4,y+dy,dz],.22,.22,F.void,8)}
            }
            m.box(-.4,0,-1.5,7.4,.5,2.6,F.gun);
        });
        box(x-3.2,0,tz+.1,1.6,4.6,.12,F.stripe,.3);
        return m.faces;
    }
    // Gun fittings: a casemate that grows with the gun; the barrel length and elevation give each its profile.
    const b=barrelFor[family],big=family==='longHowitzer',mid=family==='howitzer';
    const cl=big?9:mid?7.4:6.4,ch=big?3.2:mid?3:2.3;
    bevelBlock(m,[[x+cl/2,-2.4],[x+cl/2,2.4],[x+cl/2-1.6,3.6],[x-cl/2,3.6],[x-cl/2,-3.6],[x+cl/2-1.6,-3.6]],tz,tz+ch,tz+ch+.5,.5,F.armor);
    box(x-cl/2+1,0,tz+ch+.5,2,4.6,.08,F.stripe,.3);
    box(x-.6,1.6,tz+ch+.5,2,1.8,.35,F.armorLight,.4);
    const a=b.lift,p=[x+cl/2-.2,0,tz+ch*.55],len=b.len*(big?1.15:1);
    loft([plate(p[0]+.4,0,p[2]-1,1.4,2.4,.4),plate(p[0]+.3,0,p[2]+1,1.2,2.1,.35)],F.gun);
    const tip=[p[0]+len*Math.cos(a),0,p[2]+len*Math.sin(a)];
    rod(p,tip,b.r,b.r*.9,F.metal,10);
    const end=b.brake?[tip[0]+.9*Math.cos(a),0,tip[2]+.9*Math.sin(a)]:tip;
    if(b.brake)rod(tip,end,b.r*1.7,b.r*1.7,F.gun,10);
    rod([end[0]+.01,0,end[2]],[end[0]-.3*Math.cos(a),0,end[2]-.3*Math.sin(a)],b.r*.8,b.r*.8,F.void,10);
    return m.faces;
};
// The wheeled gun vehicle's Kestrel equivalent: a long, narrow fast hull with a small turret set aft and a long gun.
kestrel.gunCar=()=>kestrel.tank({base:'wheeled',turret:'lightTurret',gun:'standard'});

// ---------------------------------------------------------------------------------------------------------------
// Aircraft. One hull language with role proportions. Mk I (the propeller generation) lifts on ducted fans sunk into
// the deck; Mk II (the jet generation) on belly vents and a stern outlet cluster, with a sharper nose.
function fanWell(m,x,y,z,r){
    const F=FLEET;
    m.rod([x,y,z+.3],[x,y,z],r+.55,r+.55,F.armorLight,18);
    m.rod([x,y,z+.31],[x,y,z+.2],r,r,F.void,18);
    for(let i=0;i<6;i++){const a=i*Math.PI/3+.3;m.box(x+Math.cos(a)*r*.5,y+Math.sin(a)*r*.5,z+.23,r*.9,.22,.06,F.seam)}
    m.rod([x,y,z+.31],[x,y,z+.27],r*.28,r*.28,F.metal,10);
}
kestrel.craft=({role='interceptor',jet=false,Z=0}={})=>{
    if(role==='tactical'&&jet)return fleetModels.gunship({target:[12,110,0]}).map(f=>({vertices:f.vertices.map(([x,y,z])=>[x,y,z-GUNSHIP_Z+Z]),color:f.color}));
    const spec={interceptor:{len:18,w:6.2,h:3.4},tactical:{len:30,w:11,h:6.6},strategic:{len:42,w:14,h:5.8},
        light:{len:24,w:9.4,h:8},heavy:{len:46,w:15,h:13}}[role];
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,liftVent,mark}=m,F=FLEET;
    const {len,w,h}=spec,b=-len/2,f=len/2,z=Z+.3;
    // Lower hull: stern taper, midship, shoulder, then the stepped (Mk I) or sharper (Mk II) prow.
    hull([[b,w*.8,z+1,z+h-.6,w*.12],[b+1.5,w,z,z+h,w*.14],[f-len*.28,w,z,z+h,w*.14],[f-len*.18,w*.92,z+.4,z+h*.85,w*.13]],F.armorDark);
    const tip=jet?[[f-len*.18,w*.9,z+.5,z+h*.72,w*.12],[f-1.4,w*.42,z+h*.25,z+h*.55,.6],[f,w*.2,z+h*.36,z+h*.48,.2]]:
        [[f-len*.18,w*.92,z+.5,z+h*.75,w*.13],[f-2.2,w*.7,z+h*.15,z+h*.6,w*.1],[f,w*.5,z+h*.25,z+h*.5,w*.08]];
    hull(tip,F.armor);
    // Upper plates: nose cap overlapping the prow, raised midship deck, lower aft deck.
    hull([[f-len*.2,w*.96,z+h-.2,z+h+.35,w*.12],[f-len*.08,w*.78,z+h*.82,z+h*.82+.5,w*.1]],F.armorLight);
    loft([plate(0,0,z+h-.05,len*.4,w*.92,w*.12),plate(0,0,z+h+.6,len*.38,w*.86,w*.11)],F.armor);
    loft([plate(-len*.32,0,z+h-.1,len*.26,w*.88,w*.12),plate(-len*.32,0,z+h+.25,len*.25,w*.84,w*.11)],F.armorDark);
    box(f-len*.2,0,z+h+.36,1.1,w*.9,.1,F.stripe,.3);
    for(const y of [-1,1]){
        sidePlate([[-len*.2,z+h*.45],[len*.2,z+h*.45],[len*.22,z+h*.55],[len*.22,z+h*.9],[-len*.2,z+h*.9]],y*w/2,y*.36,F.armorLight);
        mark(-len*.1,y*(w/2+.38),z+h*.6,Math.min(.75,h*.1),y);
        box(0,y*(w/2+.36),z+h*.9,len*.36,.14,.05,F.wear);
    }
    // Command or cockpit block, raised and offset to port.
    const cw=Math.min(4.4,w*.42),cx=len*.08;
    bevelBlock(m,[[cx+cw*.8,-.2],[cx+cw*.8,-cw-.2],[cx-cw*.8,-cw-.2],[cx-cw*.8,-.2]].map(([x,y])=>[x,y-w*.06]),z+h+.6,z+h+.6+Math.min(2.2,h*.32),z+h+.9+Math.min(2.2,h*.32),.4,F.armor);
    face([[cx+cw*.8+.02,-cw*.8-w*.06,z+h+1.2],[cx+cw*.8+.02,-.6-w*.06,z+h+1.2],[cx+cw*.8+.02,-.6-w*.06,z+h+1.7],[cx+cw*.8+.02,-cw*.8-w*.06,z+h+1.7]],F.glass);
    // Propulsion: ducted fans (Mk I) or belly vents and a stern outlet cluster (Mk II).
    const fans=role==='interceptor'?[[-len*.3,0,1.2]]:role==='light'?[[-len*.3,-w*.22,1.5],[-len*.3,w*.22,1.5]]:
        role==='strategic'?[]:[[-len*.32,-w*.24,role==='heavy'?2.3:1.7],[-len*.32,w*.24,role==='heavy'?2.3:1.7]];
    if(!jet)for(const [x,y,r] of fans)fanWell(m,x,y,z+h+.25,r);
    else{
        for(const x of [-len*.25,len*.05])liftVent(x,0,z,len*.12,w*.5);
        endPlate([[-w*.32,z+h*.2],[w*.32,z+h*.2],[w*.32,z+h*.75],[-w*.32,z+h*.75]],b,-.06,F.recess);
        const n=role==='interceptor'?2:role==='light'?2:4;
        for(let i=0;i<n;i++)m.outlet(b,(i-(n-1)/2)*w*.2,z+h*.47,Math.min(.75,w*.08));
        for(const y of [-1,1]){sideRecess(b+2,b+4,z+.6,z+1.6,y*w*.4,y,.25,.25);sidePlate([[b+2.2,z+.8],[b+3.8,z+.8],[b+3.8,z+1],[b+2.2,z+1]],y*w*.42,y*.02,F.glow)}
    }
    // Role features.
    if(role==='interceptor'){
        // Short swept winglets tucked against the rear hull: a fighter's outline inside a compact span.
        for(const y of [-1,1]){
            const o=[[-1,y*w/2],[-5.5,y*(w/2+2.6)],[-8,y*(w/2+2.6)],[-7.4,y*w/2]];
            m.loft([o.map(([x,yy])=>[x,yy,z+h*.35]),o.map(([x,yy])=>[x,yy,z+h*.35+.4])],F.armorLight);
            m.box(-6.75,y*(w/2+2.45),z+h*.35+.4,1.4,.2,.05,F.stripe);
        }
        if(jet)for(const y of [-1,1])m.loft([[[-6,y*w*.3,z+h],[-8.6,y*w*.3,z+h],[-8.6,y*w*.3,z+h+1.8],[-7.6,y*w*.3,z+h+1.8]],[[-6,y*w*.3+.2*y,z+h],[-8.6,y*w*.3+.2*y,z+h],[-8.6,y*w*.3+.2*y,z+h+1.8],[-7.6,y*w*.3+.2*y,z+h+1.8]]],F.armor);
        bevelBlock(m,[[f-3,-.9],[f-3,.9],[f-6.5,1.4],[f-7,1.2],[f-7,-1.2],[f-6.5,-1.4]],z+h*.82,z+h*.82+.9,z+h*.82+1.3,.35,F.glass);
        for(const y of [-1,1]){m.rod([f-2.4,y*.9,z+h*.4],[f+.6,y*.9,z+h*.4],.16,.15,F.metal,6);m.rod([f+.6,y*.9,z+h*.4],[f+.8,y*.9,z+h*.4],.22,.22,F.void,6)}
    }
    if(role==='tactical')for(const y of [-1,1])for(const x of [2,-6]){
        sideRecess(x-1.8,x+1.8,z+.7,z+3,y*w/2,y,.35,.35);
        m.mount([x,y*(w/2+.3),z+1.8],y*Math.PI/2,-.2,()=>{m.box(.3,0,-.9,2.4,2,1.9,F.gun,.5);for(const d of [-.35,.35]){m.rod([1.4,d,0],[3,d,0],.28,.26,F.metal,8);m.rod([3,d,0],[3.2,d,0],.38,.38,F.void,8)}});
    }
    if(role==='strategic'){
        // The widest span: armoured side sponsons carry the lift (fans or outlets); bay doors run along the flanks.
        for(const y of [-1,1]){
            hull([[-len*.36,6,z+.5,z+3,1],[-len*.3,7.4,z+.3,z+3.6,1.2],[len*.12,7.4,z+.3,z+3.6,1.2],[len*.2,4.6,z+.8,z+3,.9]],F.armor,y*(w/2+3.4));
            box(-len*.1,y*(w/2+3.4),z+3.6,len*.4,6.8,.3,F.armorLight,1);
            if(!jet)for(const x of [-len*.24,-len*.02])fanWell(m,x,y*(w/2+3.4),z+3.75,2.1);
            else{m.endPlate([[y*(w/2+3.4)-2.6,z+.9],[y*(w/2+3.4)+2.6,z+.9],[y*(w/2+3.4)+2.6,z+3],[y*(w/2+3.4)-2.6,z+3]],-len*.36,-.06,F.recess);for(const d of [-1.3,1.3])m.outlet(-len*.36,y*(w/2+3.4)+d,z+1.95,.6)}
            m.mark(0,y*(w/2+3.4+3.72),z+1.6,.6,y);
        }
        box(-len*.05,0,z+h+.6,len*.32,2.2,.6,F.armorDark,.4);
    }
    if(role==='light')for(const y of [-1,1]){
        sideRecess(-2.2,1.2,z+.8,z+6.4,y*w/2,y,.4,.45,F.armorDark);
        for(const x of [-7,4.5])sidePlate([[x-.7,z+5],[x+.7,z+5],[x+.7,z+5.8],[x-.7,z+5.8]],y*(w/2+.38),y*.04,F.glass);
    }
    if(role==='heavy'){
        // A tall cargo body with the flight deck stepped up at the front and a ramp in the stern.
        bevelBlock(m,[[f-len*.12,-w*.4],[f-len*.12,w*.4],[f-len*.3,w*.44],[f-len*.3,-w*.44]],z+h-.1,z+h+1.6,z+h+2.1,.5,F.armor);
        face([[f-len*.12+.02,-w*.34,z+h+.5],[f-len*.12+.02,w*.34,z+h+.5],[f-len*.12+.02,w*.34,z+h+1.2],[f-len*.12+.02,-w*.34,z+h+1.2]],F.glass);
        endPlate([[-w*.36,z+.5],[w*.36,z+.5],[w*.36,z+h*.62],[-w*.36,z+h*.62]],b,-.14,F.armorLight);
        rod([b-.3,-w*.36,z+.6],[b-.3,w*.36,z+.6],.4,.4,F.metal,10);
        for(let k=z+1.5;k<z+h*.6;k+=1.1)box(b-.3,0,k,.14,w*.64,.18,F.seam);
        for(const y of [-1,1])sideRecess(len*.15,len*.24,z+.8,z+h*.7,y*w/2,y,.4,.45,F.armorDark);
    }
    return m.faces;
};
