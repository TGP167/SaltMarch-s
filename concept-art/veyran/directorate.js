'use strict';
// Veyran Directorate concepts, in the Bastion Armor style (see BASTION_ARMOR_STYLE.md beside this file).
// Uses the builder and renderer in ../fleet/voxel.js. Concept only: the game does not load this file.
//
// Signature: a strong central spine flanked by two lower armoured shoulders, set apart by deep dark channels.
// Squared arches, deep vertical recesses and rows of identical rectangular plates give depth. Blue-black
// structure, cool iron armour, a few pale ceramic panels at the front to show facing. Insignia: a tall bar
// between two shorter bars. Engines are recessed slots with a cold cyan glow.

const VEYRAN={
    structure:'#1e242e',     // blue-black structural material: the spine and frames
    structureDark:'#151a21', // lower structure, undersides
    iron:'#5d646e',          // cool iron-grey armour: shoulders and broad plates
    ironLight:'#78808b',     // raised plate faces, arch frames
    ironDark:'#454b54',      // secondary plates
    ceramic:'#d6d3c8',       // pale ceramic panels: prows, turret fronts, insignia (shows facing)
    recess:'#0d1015',        // deep recesses and channels
    void:'#06080b',          // openings: bores, slot throats
    gun:'#363c45',           // integrated weapon housings
    metal:'#8b929b',         // barrels and exposed mechanism
    glass:'#2b3d47',         // vision slits
    glow:'!#8fd0e4',         // cold cyan engine glow, set deep in slots
    glowHot:'!#d8f3fa',      // glow core, sparingly
    cloth:'#1a1f27',boot:'#111419'
};
const V=VEYRAN,VH=2;   // ground vehicles hover 2 units up, like Kestrel
const veyran={};

// ---------------------------------------------------------------------------------------------------------------
// Shared Bastion Armor parts.
function vInsignia(m,x,y,z,s,sign,color=V.ceramic){
    // A tall bar between two shorter bars, on a side face (y = const).
    const o=y+sign*.05;
    for(const [a,b,c,d] of [[-.24,.24,0,2],[-1,-.56,.3,1.5],[.56,1,.3,1.5]])
        m.face([[x+a*s,o,z+c*s],[x+b*s,o,z+c*s],[x+b*s,o,z+d*s],[x+a*s,o,z+d*s]],color);
}
function vTopInsignia(m,x,y,z,s,color=V.ceramic){
    // The same mark on a top face, with the tall bar along the vehicle's axis.
    for(const [a,b,c,d] of [[-1,1,-.24,.24],[-.6,.6,-1,-.56],[-.6,.6,.56,1]])
        m.face([[x+a*s,y+c*s,z],[x+b*s,y+c*s,z],[x+b*s,y+d*s,z],[x+a*s,y+d*s,z]],color);
}
// A squared arch on a side face: two pillars and a lintel stand proud of a deep dark floor.
function vArch(m,x0,x1,z0,z1,y,sign,{frame=.5,depth=.55,floor=V.recess,color=V.ironLight}={}){
    m.sidePlate([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y,sign*.05,floor);
    for(const [a,b,c,d] of [[x0-frame,x1+frame,z1,z1+frame],[x0-frame,x0,z0,z1],[x1,x1+frame,z0,z1]])
        m.sidePlate([[a,c],[b,c],[b,d],[a,d]],y,sign*depth,color);
}
// A deep vertical slot: a tall dark recess with a cold glow at its foot (the lift exhaust).
function vSlot(m,x,z0,z1,y,sign,w=.8){
    m.sidePlate([[x-w/2,z0],[x+w/2,z0],[x+w/2,z1],[x-w/2,z1]],y,sign*.04,V.void);
    m.sidePlate([[x-w/2+.12,z0+.1],[x+w/2-.12,z0+.1],[x+w/2-.12,z0+.45],[x-w/2+.12,z0+.45]],y,sign*.06,V.glow);
    for(const [a,b] of [[x-w/2-.22,x-w/2],[x+w/2,x+w/2+.22]])m.sidePlate([[a,z0],[b,z0],[b,z1],[a,z1]],y,sign*.35,V.ironDark);
}
// A row of identical rectangular plates standing slightly proud of a side face.
function vPlates(m,x0,x1,z0,z1,y,sign,n,color=V.ironLight){
    const step=(x1-x0)/n;
    for(let i=0;i<n;i++)m.sidePlate([[x0+i*step+.12,z0],[x0+(i+1)*step-.12,z0],[x0+(i+1)*step-.12,z1],[x0+i*step+.12,z1]],y,sign*.22,color);
}
// A rectangular rear outlet: a framed dark box with the glow set back inside.
function vOutlet(m,x,y,z,w,h){
    m.endPlate([[y-w/2-.25,z-h/2-.25],[y+w/2+.25,z-h/2-.25],[y+w/2+.25,z+h/2+.25],[y-w/2-.25,z+h/2+.25]],x,-.3,V.ironDark);
    m.endPlate([[y-w/2,z-h/2],[y+w/2,z-h/2],[y+w/2,z+h/2],[y-w/2,z+h/2]],x-.3,-.05,V.void);
    m.endPlate([[y-w/2+.2,z-h/2+.2],[y+w/2-.2,z-h/2+.2],[y+w/2-.2,z-h/2+.55],[y-w/2+.2,z-h/2+.55]],x-.36,-.02,V.glow);
}
function vVent(m,x,y,z,l,w){
    m.box(x,y,z-.3,l+.6,w+.6,.3,V.recess,.1);
    m.box(x,y,z-.36,l,w,.08,V.glow,.05);
    for(let k=-l/2+.4;k<l/2;k+=.8)m.box(x+k,y,z-.44,.2,w,.1,V.void);
}

// The Bastion hull: a central spine flanked by two lower shoulders with dark channels between them.
// len: overall length; spine: [width, height]; shoulder: [width, height, length share]; prow: how far the spine runs
// ahead of the shoulders; gate: how far the shoulders run behind the spine (the carrier's ramp gate).
function bastionHull(m,{len,spine:[sw,sh],shoulder:[ow,oh,share=.9],gap=.45,z=VH,prow=2,gate=0,plates=4,slots=3,ceramicProw=true}){
    const f=len/2,b=-len/2,sf=f,sb=b+gate,of=f-prow,ob=b,oy=sw/2+gap+ow/2;
    // Spine: tall, squared, stepped down at the prow with a ceramic face plate.
    m.hull([[sb,sw*.9,z+.4,z+sh-.4,.3],[sb+.8,sw,z,z+sh,.35],[sf-3,sw,z,z+sh,.35],[sf-1,sw*.8,z+.5,z+sh-.9,.3],[sf,sw*.55,z+1,z+sh*.55,.2]],V.structure);
    if(ceramicProw){
        m.loft([[[sf-3,-sw/2+.3,z+sh+.01],[sf-3,sw/2-.3,z+sh+.01],[sf-1.05,sw*.4-.2,z+sh-.85],[sf-1.05,-sw*.4+.2,z+sh-.85]],
            [[sf-3,-sw/2+.3,z+sh+.18],[sf-3,sw/2-.3,z+sh+.18],[sf-1.05,sw*.4-.2,z+sh-.68],[sf-1.05,-sw*.4+.2,z+sh-.68]]],V.ceramic);
    }
    // Repeated rectangular plates along the spine top.
    const pl=(sf-3-(sb+1.5))/plates;
    for(let i=0;i<plates;i++)m.box(sb+1.5+pl*(i+.5),0,z+sh,pl-.35,sw-.9,.2,V.ironLight,.05);
    // Shoulders: lower, squared, tapered at the front.
    for(const y of [-1,1]){
        m.hull([[ob,ow*.85,z+.3,z+oh-.4,.3],[ob+.8,ow,z,z+oh,.4],[of-2.2,ow,z,z+oh,.4],[of,ow*.7,z+.6,z+oh*.6,.25]],V.iron,y*oy);
        m.box((ob+of-2.2)/2,y*oy,z+oh,of-2.2-ob-1.6,ow-.8,.18,V.ironDark,.1);
        // The deep channel between spine and shoulder.
        m.box((Math.max(ob,sb)+of)/2,y*(sw/2+gap/2),z+.4,of-Math.max(ob,sb)-1,gap+.2,Math.min(sh,oh)-.6,V.recess,.02);
        // Shoulder flank: a row of identical plates over deep lift slots.
        vPlates(m,ob+1.2,of-2.6,z+oh*.52,z+oh*.92,y*(oy+ow/2),y,plates+1);
        for(let i=0;i<slots;i++)vSlot(m,ob+1.6+(i+.5)*(of-ob-4.4)/slots,z+.2,z+oh*.45,y*(oy+ow/2),y,.9);
    }
    return {f,b,sf,sb,of,ob,oy,sw,sh,ow,oh,z};
}

// ---------------------------------------------------------------------------------------------------------------
// Infantry: on foot, 7 units tall. A tall crested helmet with a squared ceramic face plate, squared shoulder plates,
// a long armoured tabard, dark gaps at every joint. Each role differs by gear and stance.
veyran.trooper=({gun='rifle',kit='none'}={})=>{
    const m=fleetBuilder(),{box,loft,plate,rod,face}=m;
    const smg=gun==='smg',support=gun==='supportWeapon',heavy=kit==='protection';
    const crouch=smg?.6:0,lean=smg?.8:0,stride=kit==='lightPack'?1.25:smg?.9:.5,wide=support?.85:.5;
    for(const [y,dx] of [[-wide,stride],[wide,-stride*.8]]){
        box(dx+.2,y,0,1.3,.75,.6,V.boot,.08);
        box(dx*.7,y,.6,.7,.7,1.6-crouch*.5,V.ironDark,.08);
        box(dx*.55,y,2.15-crouch,.62,.62,.3,V.void,.05);
        box(dx*.35+lean*.1,y*.95,2.45-crouch,.8,.75,1.2,V.cloth,.1);
    }
    const t=3.4-crouch,lx=lean;
    // Long tabard: a front plate hanging to the knee, the faction's outline below the waist.
    loft([plate(lx*.3+.55,0,t-1.3,.3,1.6,.05),plate(lx*.35+.62,0,t+.2,.3,1.8,.05)],V.iron);
    box(lx*.3,0,t,1.2,1.9,.55,V.void,.1);
    loft([plate(lx*.4,0,t+.5,1.4,2.05,.15),plate(lx*.5,0,t+2.25,1.5,2.3,.15)],heavy?V.ironLight:V.structure);
    box(lx*.5+.72,0,t+1.2,.12,.5,.9,V.ceramic);   // chest bar: the insignia's tall bar
    // Squared shoulder plates over dark joint gaps.
    for(const y of [-1,1]){
        box(lx*.5,y*1.18,t+1.85,.5,.3,.5,V.void,.05);
        const s=heavy?1.3:1;
        box(lx*.5,y*(1.35+.1*s),t+1.7,1.25*s,.75*s,.85*s,V.ironLight,.08);
        box(lx*.5,y*(1.35+.1*s),t+1.7+.85*s,1.3*s,.8*s,.12,V.iron,.05);
    }
    // Helmet: tall, flat-sided, with a central crest (the spine) and a squared ceramic face plate.
    const hx=lx*.65+.05,hz=t+2.6;
    box(hx,0,t+2.25,.5,.5,.4,V.void,.05);
    loft([plate(hx,0,hz,1.5,1.25,.12),plate(hx,0,hz+1.25,1.45,1.2,.12),plate(hx-.1,0,hz+1.55,1.2,1,.2)],V.structure);
    box(hx-.15,0,hz+1.5,1.5,.32,.55,V.iron,.05);
    box(hx+.74,0,hz+.15,.12,1.05,.95,V.ceramic,.04);
    face([[hx+.81,-.42,hz+.68],[hx+.81,.42,hz+.68],[hx+.81,.42,hz+.82],[hx+.81,-.42,hz+.82]],V.void);
    // Back: a squared power pack, except with the light pack; the engineer carries a tool frame and mast.
    if(kit!=='lightPack')box(-1,0,t+.6,.8,1.5,1.9,V.structureDark,.08);
    if(kit==='engineer'){
        box(-1.25,0,t+2.5,.5,1.7,.5,V.iron,.05);
        rod([-1.3,.6,t+2.9],[-1.3,.6,t+5.6],.07,.05,V.metal,6);
        rod([-1.2,-.7,t+2.6],[.6,-1.6,t+4.2],.12,.1,V.metal,6);box(.7,-1.65,t+4.1,.6,.4,.4,V.ironLight,.05);
    }
    if(heavy){
        // Tower shield: a tall rectangle on the left arm, with the insignia in ceramic.
        box(1.45,-1.25,t-1.4,.3,1.7,4.2,V.iron,.06);
        for(const [a,b,c] of [[-.12,.12,1.3],[-.48,-.3,.85],[.3,.48,.85]])box(1.62,-1.25+(a+b)/2,t+.6,.04,b-a,c,V.ceramic);
    }
    if(kit==='grenades'){
        for(const y of [-.55,0,.55])box(lx*.5+.85,y,t+.55,.3,.35,.4,V.ironDark,.04);
        rod([lx*.5,-1.4,t+1.95],[lx*.5+.3,-1.6,t+4.6],.3,.28,V.cloth,8);box(lx*.5+.35,-1.6,t+4.7,.65,.65,.65,V.ironDark,.08);
    }
    const sh=[lx*.5,0,t+1.95];
    if(support){
        // Squared cannon braced at the hip.
        rod([sh[0],1.4,sh[2]],[sh[0]+.7,.9,sh[2]-.8],.3,.28,V.cloth,8);rod([sh[0],-1.4,sh[2]],[sh[0]+1.1,0,sh[2]-.9],.3,.28,V.cloth,8);
        box(sh[0]+1.2,.8,sh[2]-1.45,3.6,.75,.85,V.gun,.1);
        box(sh[0]+.4,.8,sh[2]-1.1,1.2,.8,.5,V.iron,.06);
        box(sh[0]+3.05,.8,sh[2]-1.3,.12,.4,.4,V.void);
    }else{
        // Long rifle held upright before the chest (smg: short weapon levelled forward).
        if(kit!=='grenades')rod([sh[0],-1.4,sh[2]],[sh[0]+1,-.3,sh[2]-.4],.3,.28,V.cloth,8);
        rod([sh[0],1.4,sh[2]],[sh[0]+.9,.5,sh[2]-.6],.3,.28,V.cloth,8);
        if(smg){box(sh[0]+1.3,.3,sh[2]-.75,1.6,.3,.45,V.gun,.05);box(sh[0]+2.12,.3,sh[2]-.6,.06,.16,.16,V.void)}
        else{rod([sh[0]+.95,.2,sh[2]-1.6],[sh[0]+1.25,.2,sh[2]+1.9],.13,.11,V.gun,6);box(sh[0]+1,.2,sh[2]-.9,.35,.3,.9,V.iron,.04)}
    }
    return m.faces;
};

// ---------------------------------------------------------------------------------------------------------------
// Tanks: broad, low shoulders with a low armoured turret set down between them on the spine.
const vTankClass={light:{len:22,ow:4.6,oh:4,sw:4.6,sh:3.2,t:.9},medium:{len:25,ow:5.2,oh:4.4,sw:5,sh:3.4,t:1.08},
    heavy:{len:28,ow:5.8,oh:4.8,sw:5.6,sh:3.6,t:1.3},wheeled:{len:25,ow:3.4,oh:3.4,sw:4.2,sh:3,t:.85}};
// The induction lance (concept, opt-in): a recessed emitter between two short squared armour prongs, with a dark
// channel between them, set into the turret's ceramic face. A thin strip in the channel lights amber only when it
// fires; idle, the fork shape alone identifies it. Heavier classes get longer, deeper prongs.
function vLance(m,{x0,zc,s,heavy=false,firing=false}){
    const len=(heavy?8.2:7)*s,py=1.4*s,pw=.85*s,ph=(heavy?1.8:1.5)*s,gap=2*py-pw,amber='!#f0b452';
    m.box(x0+.6*s,0,zc-ph*.7,1.6*s,2*py+pw+.6*s,ph*1.4,V.gun,.12);                       // collar set into the face
    for(const y of [-1,1]){
        m.loft([m.plate(x0+len/2,y*py,zc-ph/2,len,pw,.16*s),m.plate(x0+len/2-.15*s,y*py,zc+ph/2,len-.3*s,pw,.16*s)],V.iron);
        m.box(x0+len/2-.2*s,y*py,zc+ph/2,len-.7*s,pw-.2*s,.1,V.ironLight,.04);           // lit top of each prong
        m.box(x0+len-.35*s,y*py,zc-ph/2-.08,.7*s,pw+.16,ph+.16,V.structure,.08);         // squared tip cap
        // Inner wall strip: dark iron at rest, amber only at the firing flash.
        m.sidePlate([[x0+1.6*s,zc+ph*.05],[x0+len-.9*s,zc+ph*.05],[x0+len-.9*s,zc+ph*.3],[x0+1.6*s,zc+ph*.3]],y*(py-pw/2),-y*.04,firing?amber:V.ironDark);
    }
    m.box(x0+len/2,0,zc-ph/2+.05,len-.4,gap+.02,ph*.9,V.recess,.02);                       // the dark channel
    m.box(x0+1*s,0,zc-ph*.4,.4*s,gap-.1,ph*.8,V.metal,.05);                               // recessed emitter face
    m.box(x0+1.22*s,0,zc-ph*.2,.05,gap*.5,ph*.4,firing?'!#f6c766':V.void);                // emitter core
}
function vTurret(m,{x,z,s,gun,lance=false,firing=false}){
    // A low, squared turret: dark body, ceramic front plate, the gun housed in a recessed mantlet.
    const L=9*s,W=7.4*s,H=3.1*s;
    m.box(x,0,z-.2,L-1,W-1.2,.45,V.recess,.4);
    m.loft([m.plate(x,0,z+.25,L,W,.6*s),m.plate(x-.2*s,0,z+H,L-.6*s,W-.6*s,.6*s)],V.iron);
    m.loft([[[x+L/2+.02,-W/2+.5*s,z+.3],[x+L/2+.02,W/2-.5*s,z+.3],[x+L/2-.4*s,W/2-.7*s,z+H-.2],[x+L/2-.4*s,-W/2+.7*s,z+H-.2]],
        [[x+L/2+.22,-W/2+.5*s,z+.3],[x+L/2+.22,W/2-.5*s,z+.3],[x+L/2-.2*s,W/2-.7*s,z+H-.2],[x+L/2-.2*s,-W/2+.7*s,z+H-.2]]],V.ceramic);
    for(const y of [-1,1])vPlates(m,x-L/2+.6,x+L/2-1.4,z+.45,z+H-.4,y*W/2,y,3,V.iron);
    m.box(x-.6*s,0,z+H,L*.5,1.1*s,.45,V.structure,.05);
    vTopInsignia(m,x-L*.25,-W*.25,z+H+.01,.55*s);
    if(gun==='none')return;
    if(lance)return vLance(m,{x0:x+L/2+.1,zc:z+H*.5,s,heavy:gun==='cannon',firing});
    const cannon=gun==='cannon',r=(cannon?.78:.6)*Math.min(1.25,s),end=x+L/2+(cannon?13.5:10.5)*s;
    m.box(x+L/2,0,z+H*.3,1.4*s,2.2*s,H*.5,V.gun,.1);
    m.rod([x+L/2+.6,0,z+H*.55],[end,0,z+H*.55],r,r*.92,V.metal,8);
    m.box(end+.3,0,z+H*.55-r*1.3,.9,r*2.8,r*2.6,V.gun,.1);
    m.box(end+.76,0,z+H*.55-r*.6,.05,r*1.2,r*1.2,V.void);
}
veyran.tank=({base='light',turret='lightTurret',gun='standard',kit='none',armor='none',engine='none',lance=false,firing=false}={})=>{
    const c=vTankClass[base]||vTankClass.light,m=fleetBuilder();
    const h=bastionHull(m,{len:c.len,spine:[c.sw,c.sh],shoulder:[c.ow,c.oh],prow:1.4,plates:base==='heavy'?5:4,slots:base==='wheeled'?2:3});
    const tz=h.z+c.sh+.5,ts=c.t*(turret==='heavyTurret'?1.08:turret==='mediumTurret'?1.03:1);
    for(const y of [-1.4,1.4])vOutlet(m,h.sb,y*c.sw/3,h.z+c.sh*.5,1.2,1.4);
    for(const x of [h.f*.4,-h.f*.4])vVent(m,x,0,h.z,3,c.sw-1);
    if(turret==='none'){m.box(-1,0,tz,7*c.t,5.4*c.t,.15,V.recess,.6);m.box(-1,0,tz+.15,4*c.t,3*c.t,.1,V.ironDark,.4)}
    else vTurret(m,{x:base==='wheeled'?-4:-1,z:tz,s:ts,gun,lance,firing});
    for(const y of [-1,1])vInsignia(m,h.b+3,y*(h.oy+c.ow/2),h.z+c.oh*.5,.6,y);
    if(kit==='secondary'){m.box(-1+ts*1.6,ts*2.2,tz+2.3*ts,1.8,1.2,.8,V.gun,.1);m.rod([-1+ts*2.4,ts*2.2,tz+2.7*ts],[-1+ts*4.6,ts*2.2,tz+2.7*ts],.15,.14,V.metal,6)}
    if(armor==='armor')for(const y of [-1,1])vPlates(m,h.ob+1,h.of-2.4,h.z+.3,h.z+c.oh*.95,y*(h.oy+c.ow/2+.25),y,5,V.ironDark);
    if(engine==='engine'){m.box(h.sb+2.2,0,tz,3.6,c.sw-.6,1.2,V.ironDark,.1);for(let x=h.sb+.8;x<h.sb+3.8;x+=.6)m.box(x,0,tz+1.2,.2,c.sw-1.2,.12,V.void);for(const y of [-1,1])vOutlet(m,h.sb,y*c.sw*.36,h.z+c.sh+.6,.9,.9)}
    return m.faces;
};
veyran.gunCar=()=>veyran.tank({base:'wheeled',turret:'lightTurret',gun:'standard'});

// Scout: narrow and tapered: a long pointed spine prow running well ahead of slim shoulders.
veyran.scout=({gun='none'}={})=>{
    const m=fleetBuilder(),h=bastionHull(m,{len:17,spine:[3.4,3.8],shoulder:[2.3,2.6],prow:4.2,plates:3,slots:2});
    m.box(-2,0,h.z+3.8,3,2,1.2,V.structure,.2);
    m.face([[-.48,-.8,h.z+4.3],[-.48,.8,h.z+4.3],[-.48,.8,h.z+4.8],[-.48,-.8,h.z+4.8]],V.glass);
    m.rod([-3,.6,h.z+5],[-3,.6,h.z+7.2],.08,.05,V.metal,6);
    for(const y of [-1,1])vInsignia(m,h.b+2.4,y*(h.oy+1.15),h.z+.9,.45,y);
    vOutlet(m,h.sb,0,h.z+1.9,1.4,1.3);vVent(m,0,0,h.z,3,2.4);
    if(gun==='crewGun'){m.box(-4.2,0,h.z+3.8,2,1.6,.9,V.gun,.1);for(const y of [-.35,.35]){m.rod([-3.2,y,h.z+4.35],[-.9,y,h.z+4.35],.15,.14,V.metal,6)}}
    return m.faces;
};
// Carrier: a tall troop spine with a row of hatches, lower shoulders that run back past the ramp as a gate, and a
// squared arch over the ramp.
veyran.carrier=({gun='none'}={})=>{
    const m=fleetBuilder(),h=bastionHull(m,{len:32,spine:[7,9],shoulder:[3.2,4.2],prow:1.6,gate:3,plates:5,slots:3});
    // Troop compartment: hatches in a row along both spine sides, one squad door in a squared arch.
    for(const y of [-1,1]){
        for(const x of [-9,-5.5,-2,1.5,5])m.sidePlate([[x-1.2,h.z+5.6],[x+1.2,h.z+5.6],[x+1.2,h.z+7.6],[x-1.2,h.z+7.6]],y*3.5,y*.18,V.iron);
        for(const x of [-9,-5.5,-2,1.5,5])m.sidePlate([[x-.6,h.z+6.9],[x+.6,h.z+6.9],[x+.6,h.z+7.2],[x-.6,h.z+7.2]],y*3.68,y*.03,V.glass);
        vArch(m,8.4,10.6,h.z+4.4,h.z+8.2,y*3.5,y,{frame:.45,depth:.5});
        vInsignia(m,-12.5,y*(h.oy+1.6),h.z+1.4,.6,y);
    }
    // Gate: the shoulders' rear ends rise as pillars joined by a lintel, framing the ramp.
    for(const y of [-1,1])m.box(h.b+1,y*h.oy,h.z,2,h.ow,7.4,V.iron,.2);
    m.box(h.b+1,0,h.z+7.4,2,2*h.oy+h.ow,1.2,V.ironLight,.2);
    m.endPlate([[-3,h.z+.6],[3,h.z+.6],[3,h.z+6.6],[-3,h.z+6.6]],h.sb,-.3,V.ironDark);
    for(let k=h.z+1.4;k<h.z+6.4;k+=.9)m.box(h.sb-.32,0,k,.12,5.4,.16,V.void);
    m.rod([h.sb-.4,-3,h.z+.7],[h.sb-.4,3,h.z+.7],.3,.3,V.metal,10);
    vTopInsignia(m,0,0,h.z+9.21,1.1);
    if(gun==='crewGun'){m.box(6,1.8,h.z+9.2,2.2,1.6,1,V.gun,.1);for(const y of [1.5,2.1])m.rod([7,y,h.z+9.8],[9.6,y,h.z+9.8],.15,.14,V.metal,6)}
    if(gun==='supportTurret'){
        m.loft([m.plate(5.6,0,h.z+9.2,4.4,4.4,.5),m.plate(5.5,0,h.z+10.9,4,4,.5)],V.structure);
        m.loft([[[7.81,-1.6,h.z+9.4],[7.81,1.6,h.z+9.4],[7.51,1.4,h.z+10.8],[7.51,-1.4,h.z+10.8]],[[8.01,-1.6,h.z+9.4],[8.01,1.6,h.z+9.4],[7.71,1.4,h.z+10.8],[7.71,-1.4,h.z+10.8]]],V.ceramic);
        m.rod([8,0,h.z+10.1],[11,0,h.z+10.1],.3,.28,V.metal,8);m.box(11.2,0,h.z+9.7,.6,.9,.8,V.gun,.1);
    }
    return m.faces;
};

// ---------------------------------------------------------------------------------------------------------------
// Artillery. Field pieces: a hover sled with a tall squared shield wall (the barrel through a squared arch) and two
// crew beside it. Self-propelled: one Bastion artillery hull for the whole modular family.
const vBarrel={fieldGun:{len:6,r:.42,lift:.1,brake:false},howitzer:{len:7,r:.58,lift:.42,brake:true},longHowitzer:{len:12.5,r:.6,lift:.22,brake:true}};
function vBarrelAt(m,p,b,s=1){
    const a=b.lift,tip=[p[0]+b.len*s*Math.cos(a),0,p[2]+b.len*s*Math.sin(a)];
    m.rod([p[0]-1.5*s,0,p[2]-1.5*s*Math.sin(a)],tip,b.r*s,b.r*s*.92,V.metal,8);
    if(b.brake)m.box(tip[0]+.4*s,0,tip[2]-b.r*1.4*s,1*s,b.r*2.8*s,b.r*2.8*s,V.gun,.1);
    m.box(tip[0]+(b.brake?.92:.05)*s,0,tip[2]-b.r*.6*s,.05,b.r*1.2*s,b.r*1.2*s,V.void);
}
veyran.fieldPiece=({family='fieldGun'}={})=>{
    const long=family==='longHowitzer',s=long?1.3:1,m=fleetBuilder(),z=1.2;
    m.box(-.5*s,0,z,8*s,5.6*s,1,V.structureDark,.3);
    for(const y of [-1,1]){m.box(-.5*s,y*3*s,z-.55,7*s,.9,.6,V.iron,.15);m.box(-.5*s,y*3*s,z-.6,6*s,.5,.06,V.glow,.05)}
    // Shield wall: a tall rectangle with a squared arch for the barrel, ceramic face.
    for(const y of [-1,1])m.box(1.4*s,y*1.75*s,z+1,.5*s,2*s,3.4*s,V.iron,.06);
    m.box(1.4*s,0,z+3.2*s,.5*s,5.5*s,1.2*s,V.iron,.06);
    m.box(1.67*s,0,z+1,.05,5.5*s,.4,V.ceramic);
    for(const [a,b,c] of [[-.15,.15,1.6],[-.6,-.4,1],[.4,.6,1]])m.box(1.68*s,(a+b)/2*s,z+3.3*s,.04,(b-a)*s,c*.8*s,V.ceramic);
    m.box(-.6*s,0,z+1,2.6*s,2.2*s,1.4*s,V.gun,.2);
    vBarrelAt(m,[.8*s,0,z+2.2*s],vBarrel[family],s);
    const crew=[[x=>[x[0]-4.2*s,x[1]+5*s,x[2]],{}],[x=>[-x[0]-1.2*s,-x[1]-5*s,x[2]],{kit:'lightPack'}]];
    return m.faces.concat(...crew.map(([map,p])=>veyran.trooper(p).map(f=>({vertices:f.vertices.map(map),color:f.color}))));
};
veyran.artillery=({heavy=true,family='none'}={})=>{
    const m=fleetBuilder(),k=heavy?1:.88,h=bastionHull(m,{len:26*k,spine:[5*k,3.4],shoulder:[4.4*k,4.6],prow:1.4,plates:4,slots:3});
    for(const y of [-1.4,1.4])vOutlet(m,h.sb,y*h.sw/3,h.z+1.7,1.1,1.3);
    for(const x of [h.f*.4,-h.f*.4])vVent(m,x,0,h.z,3,h.sw-1);
    for(const y of [-1,1])vInsignia(m,h.b+3,y*(h.oy+h.ow/2),h.z+2.2,.6,y);
    const tz=h.z+h.sh,x=-2*k;
    if(family==='none'){m.box(x,0,tz,6.4*k,h.sw-.4,.12,V.recess,.4);m.box(x,0,tz+.12,3.6,3,.12,V.ironDark,.3);return m.faces}
    if(family==='rocket'){
        // A tall launcher box standing almost upright between the shoulders: no barrel, a tower of tube faces.
        m.box(x,0,tz,4.6*k,h.sw,1.2,V.gun,.2);
        m.mount([x+.6,0,tz+1.2],0,1.15,()=>{
            m.box(-.4,0,-1.9,6.4,4.2*k,3.8,V.structure,.2);
            m.box(-.4,0,1.9,6.4,4.2*k,.12,V.ceramic,.2);
            for(const dy of [-1.3,-.43,.43,1.3])for(const dz of [-1.2,0,1.2])m.box(2.82,dy*k,dz-.35,.05,.6,.7,V.void);
        });
        return m.faces;
    }
    // Gun fittings: a squared casemate sized to the gun; barrel length and elevation give each profile.
    const b=vBarrel[family],big=family==='longHowitzer',mid=family==='howitzer',cl=(big?9:mid?7:6)*k,ch=big?3.2:mid?3.4:2.4;
    m.loft([m.plate(x,0,tz,cl,h.sw+.4,.5),m.plate(x-.2,0,tz+ch,cl-.6,h.sw-.2,.5)],V.structure);
    m.loft([[[x+cl/2+.02,-h.sw/2+.4,tz+.2],[x+cl/2+.02,h.sw/2-.4,tz+.2],[x+cl/2-.4,h.sw/2-.6,tz+ch-.2],[x+cl/2-.4,-h.sw/2+.6,tz+ch-.2]],
        [[x+cl/2+.22,-h.sw/2+.4,tz+.2],[x+cl/2+.22,h.sw/2-.4,tz+.2],[x+cl/2-.2,h.sw/2-.6,tz+ch-.2],[x+cl/2-.2,-h.sw/2+.6,tz+ch-.2]]],V.ceramic);
    m.box(x-.5,0,tz+ch,cl*.5,1,.3,V.ironLight,.05);
    vBarrelAt(m,[x+cl/2-.1,0,tz+ch*.55],{...b,len:b.len*(big?1.1:1)});
    return m.faces;
};

// ---------------------------------------------------------------------------------------------------------------
// Aircraft: the spine is the fuselage, the shoulders are the lift housings. Mk I (the early, propeller generation)
// shows open square lift grilles on the shoulder tops; Mk II (the advanced, jet generation) closes them under
// ceramic panels and adds rectangular stern outlets.
function vGrille(m,x,y,z,l,w){
    m.box(x,y,z,l+.6,w+.6,.25,V.ironLight,.1);
    m.box(x,y,z+.02,l,w,.25,V.void,.02);
    for(let k=-l/2+.6;k<l/2;k+=1.2)m.box(x+k,y,z+.12,.22,w,.12,V.iron);
    m.box(x,y,z+.12,l,.22,.12,V.iron);
}
const vCraftSpec={interceptor:{len:18,sw:2.8,sh:3.2,ow:2.2,oh:2.2,prow:5},tactical:{len:28,sw:5,sh:5,ow:3.6,oh:3.6,prow:2.4},
    strategic:{len:42,sw:6,sh:4.6,ow:7.4,oh:3.4,prow:3},light:{len:24,sw:6,sh:7.4,ow:2.6,oh:3.6,prow:2},heavy:{len:46,sw:9,sh:11,ow:3.8,oh:5.4,prow:2,gate:3.5}};
veyran.craft=({role='interceptor',jet=false,Z=0}={})=>{
    if(role==='tactical'&&jet)return veyran.gunship({Z});
    const c=vCraftSpec[role],m=fleetBuilder();
    const h=bastionHull(m,{len:c.len,spine:[c.sw,c.sh],shoulder:[c.ow,c.oh],prow:c.prow,gate:c.gate||0,z:Z+.3,plates:role==='interceptor'?2:4,slots:role==='interceptor'?1:3});
    // Cockpit or command slit, centred on the spine: the Directorate builds symmetric.
    m.face([[h.sf-1.02,-c.sw*.3,h.z+c.sh-1.1],[h.sf-1.02,c.sw*.3,h.z+c.sh-1.1],[h.sf-1.02,c.sw*.3,h.z+c.sh-.7],[h.sf-1.02,-c.sw*.3,h.z+c.sh-.7]],V.glass);
    for(const y of [-1,1]){
        const yy=y*h.oy;
        if(!jet)for(const x of [h.ob+c.len*.18,h.ob+c.len*.42].slice(0,role==='interceptor'?1:2))vGrille(m,x,yy,h.z+c.oh,Math.min(4,c.len*.13),c.ow-1);
        else{
            // Mk II: the lift is sealed under an iron cover with one short ceramic panel at its front edge.
            m.box((h.ob+h.of-2.2)/2,yy,h.z+c.oh+.18,h.of-2.2-h.ob-2.4,c.ow-1.2,.12,V.ironLight,.1);
            m.box(h.of-4.2,yy,h.z+c.oh+.3,Math.min(3,c.len*.08),c.ow-1.2,.08,V.ceramic,.1);
            vOutlet(m,h.ob,yy,h.z+c.oh*.5,c.ow*.6,c.oh*.45);
        }
        vInsignia(m,h.b+c.len*.3,y*(h.oy+c.ow/2),h.z+c.oh*.5,Math.min(.6,c.oh*.14),y);
    }
    if(jet)vOutlet(m,h.sb,0,h.z+c.sh*.5,c.sw*.5,c.sh*.4);
    if(role==='interceptor'){
        // Blade fins rising from the shoulders.
        for(const y of [-1,1])m.loft([[[-6,y*h.oy,h.z+c.oh],[-8.6,y*h.oy,h.z+c.oh],[-8.6,y*h.oy,h.z+c.oh+(jet?2.6:1.6)],[-7.4,y*h.oy,h.z+c.oh+(jet?2.6:1.6)]],
            [[-6,y*h.oy+.2*y,h.z+c.oh],[-8.6,y*h.oy+.2*y,h.z+c.oh],[-8.6,y*h.oy+.2*y,h.z+c.oh+(jet?2.6:1.6)],[-7.4,y*h.oy+.2*y,h.z+c.oh+(jet?2.6:1.6)]]],V.iron);
        for(const y of [-.5,.5])m.rod([h.sf-2,y,h.z+1.2],[h.sf+.6,y,h.z+1.2],.15,.14,V.metal,6);
    }
    if(role==='tactical')for(const y of [-1,1])for(const x of [2,-5]){
        vArch(m,x-1.6,x+1.6,h.z+.4,h.z+2.6,y*(h.oy+c.ow/2),y,{frame:.4,depth:.45});
        m.box(x+.6,y*(h.oy+c.ow/2+.2),h.z+.9,1.8,1,1.2,V.gun,.1);
        for(const d of [-.25,.25])m.rod([x+1.4,y*(h.oy+c.ow/2+.2)+d,h.z+1.5],[x+2.6,y*(h.oy+c.ow/2+.2)+d,h.z+1.5],.2,.19,V.metal,6);
    }
    if(role==='strategic'){for(const y of [-1,1])vArch(m,-8,6,h.z+.5,h.z+2.4,y*(h.oy+c.ow/2),y,{frame:.45,depth:.45});vTopInsignia(m,0,0,h.z+c.sh+.21,1.2)}
    if(role==='light')for(const y of [-1,1]){vArch(m,-1.4,1.4,h.z+c.oh+.2,h.z+c.sh-.6,y*c.sw/2,y,{frame:.4,depth:.45});for(const x of [-6,5])m.sidePlate([[x-.7,h.z+c.sh-2],[x+.7,h.z+c.sh-2],[x+.7,h.z+c.sh-1.3],[x-.7,h.z+c.sh-1.3]],y*(c.sw/2),y*.05,V.glass)}
    if(role==='heavy'){
        for(const y of [-1,1])m.box(h.b+1,y*h.oy,h.z,2,c.ow,c.sh*.8,V.iron,.2);
        m.box(h.b+1,0,h.z+c.sh*.8,2,2*h.oy+c.ow,1.4,V.ironLight,.2);
        m.endPlate([[-3.6,h.z+.6],[3.6,h.z+.6],[3.6,h.z+c.sh*.7],[-3.6,h.z+c.sh*.7]],h.sb,-.3,V.ironDark);
        for(const y of [-1,1])vArch(m,6,10,h.z+c.oh+.3,h.z+c.sh-1.2,y*c.sw/2,y,{frame:.5,depth:.5});
        m.loft([m.plate(h.sf-6,0,h.z+c.sh,5,c.sw-1.4,.5),m.plate(h.sf-6.2,0,h.z+c.sh+1.8,4.4,c.sw-2,.5)],V.structure);
        m.face([[h.sf-3.48,-c.sw*.3,h.z+c.sh+.7],[h.sf-3.48,c.sw*.3,h.z+c.sh+.7],[h.sf-3.48,c.sw*.3,h.z+c.sh+1.3],[h.sf-3.48,-c.sw*.3,h.z+c.sh+1.3]],V.glass);
    }
    return m.faces;
};
// The Directorate hover gunship: symmetric, a high central spine with a stepped command tower, deep lift machinery
// recessed into both shoulders, and side guns housed inside squared arches along the shoulder flanks.
veyran.gunship=({Z=0}={})=>{
    const m=fleetBuilder(),h=bastionHull(m,{len:40,spine:[7,7.6],shoulder:[4.6,5],prow:3,z:Z+.3,plates:5,slots:4});
    m.loft([m.plate(-4,0,h.z+7.6,9,5,.6),m.plate(-4.2,0,h.z+10.2,7.6,4.2,.6)],V.structure);
    m.loft([m.plate(-4.6,0,h.z+10.2,5,3.4,.5),m.plate(-4.7,0,h.z+12,4.4,3,.5)],V.iron);
    m.face([[.52,-1.8,h.z+9.3],[.52,1.8,h.z+9.3],[.52,1.8,h.z+9.9],[.52,-1.8,h.z+9.9]],V.glass);
    m.rod([-6,0,h.z+12],[-6,0,h.z+14.6],.12,.08,V.metal,6);
    for(const y of [-1,1]){
        // Recessed lift machinery: a long grille well in each shoulder top, deep vertical slots below.
        m.box(-4,y*h.oy,h.z+5.02,16,h.ow-1.2,.06,V.void,.05);
        for(let x=-11.4;x<4;x+=1.3)m.box(x,y*h.oy,h.z+4.98,.3,h.ow-1.4,.1,V.ironDark);
        for(const x of [4,-8])vArch(m,x-2,x+2,h.z+.6,h.z+3.4,y*(h.oy+h.ow/2),y,{frame:.5,depth:.5});
        for(const x of [4,-8]){m.box(x+.7,y*(h.oy+h.ow/2+.25),h.z+1.2,2,1.2,1.6,V.gun,.1);for(const d of [-.3,.3])m.rod([x+1.7,y*(h.oy+h.ow/2+.25)+d,h.z+2],[x+3.1,y*(h.oy+h.ow/2+.25)+d,h.z+2],.24,.22,V.metal,6)}
        vInsignia(m,-15,y*(h.oy+h.ow/2),h.z+2,.8,y);
    }
    for(const y of [-2,2])vOutlet(m,h.sb,y,h.z+3.6,1.8,2.6);
    for(const x of [8,-4,-14])vVent(m,x,0,h.z,3,h.sw-1.5);
    vTopInsignia(m,8,0,h.z+7.81,1.1);
    return m.faces;
};
