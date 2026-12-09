'use strict';
// Two new aircraft identities, concept only (nothing here is loaded by the game). See AIR_IDENTITIES.md.
//   Kestrel Compact  "Ringframe": horizontal lift rings on light frames. The plan view is mass (rings read as
//                    hollow circles from above), the side view is thin lines. Open, round, see-through.
//   Veyran Directorate "Keelblade": tall vertical blades with deep keels and lift slots along the keel. The side
//                    view is mass, the plan view is lines. Closed, straight, knife-edged.
// Built with the shared builder and renderer in ../fleet/voxel.js: faces of {vertices,color}, x forward, y to
// starboard, z up, one unit about a quarter metre, '!' colours glow. Models sit with their lowest point near z=0;
// the renders lift them to flying height.

const KC={shell:'#c9c0a8',shellLight:'#ddd5bf',shellDark:'#a1997f',frame:'#50544c',duct:'#5c6057',fan:'#22251f',
    blade:'#8f8a78',glass:'#3c5b60',signal:'#c4592e',gun:'#3f423b',metal:'#7d7f76',void:'#141512',
    glow:'!#ffd27a',glowHot:'!#fff0c4'};
const VY={blade:'#4a505d',bladeLight:'#606778',edge:'#cdd1d8',deck:'#353946',gun:'#30333b',metal:'#80858f',
    glass:'#1d2a33',void:'#0a0b0e',slot:'!#b77dff',slotHot:'!#efdcff',signal:'#9b2f3c'};
const TAU=Math.PI*2;

// ---------- shared small parts ----------
// A box turned by angle a in plan: centre (x,y), length l along a, width w, from z up by h.
function rbox(m,x,y,z,l,w,h,a,color){
    const c=Math.cos(a),s=Math.sin(a),P=zz=>[[l/2,-w/2],[l/2,w/2],[-l/2,w/2],[-l/2,-w/2]].map(([u,v])=>[x+u*c-v*s,y+u*s+v*c,zz]);
    m.loft([P(z),P(z+h)],color);
}
// A flat plate from a plan outline (convex, counter-clockwise), from z up by t.
const slab=(m,outline,z,t,color)=>m.loft([outline.map(([x,y])=>[x,y,z]),outline.map(([x,y])=>[x,y,z+t])],color);

// ---------- Kestrel Compact · Ringframe ----------
const kc={};
// A horizontal lift ring (ducted fan): centre (x,y), base z, radii r (x) and ry (y), depth d, wall w.
// fan 'open' (early aircraft): visible hub and five blades. 'closed' (jet era): stator vanes with the warm glow
// showing between them. 'none': a bare ring wing.
function kRing(m,{x=0,y=0,z,r,ry=r,d=1.6,w=1.1,n=24,fan='open',spin=0,mark=true}){
    const P=(a,k,h)=>[x+Math.cos(a)*(r-k),y+Math.sin(a)*(ry-k),h];
    for(let i=0;i<n;i++){
        const a=i*TAU/n,b=(i+1)*TAU/n;
        m.face([P(a,0,z+d),P(b,0,z+d),P(b,w,z+d),P(a,w,z+d)],mark&&(i===n/4||i===n/4-1||i===3*n/4||i===3*n/4-1)?KC.signal:KC.shellLight);
        m.face([P(a,0,z),P(a,w,z),P(b,w,z),P(b,0,z)],KC.duct);
        m.face([P(a,0,z),P(b,0,z),P(b,0,z+d),P(a,0,z+d)],KC.duct);
        m.face([P(a,w,z),P(a,w,z+d),P(b,w,z+d),P(b,w,z)],KC.fan);
    }
    if(fan==='none')return;
    const ri=r-w,rj=ry-w,zf=z+d*.3,disc=(k,h)=>Array.from({length:n},(_,i)=>{const a=i*TAU/n;return [x+Math.cos(a)*ri*k,y+Math.sin(a)*rj*k,h]});
    m.face(disc(1,zf),KC.fan);
    if(fan==='open'){
        m.rod([x,y,zf],[x,y,z+d*.8],ri*.2,ri*.16,KC.frame,10);
        for(let k=0;k<5;k++){const a=spin+k*TAU/5;rbox(m,x+Math.cos(a)*ri*.52,y+Math.sin(a)*rj*.52,zf+.15,ri*.86,ri*.22,.12,a,KC.blade)}
    }else{
        m.face(disc(.75,zf+.05),KC.glow);
        for(let j=-2;j<=2;j++){const yy=j*rj*.36,L=2*ri*Math.sqrt(1-(yy/rj)**2)*.98;rbox(m,x,y+yy,z+d*.5,L,rj*.15,.16,0,KC.shellDark)}
        m.rod([x,y,zf],[x,y,z+d*.75],ri*.14,ri*.12,KC.frame,10);
    }
}
// The same ring stood on edge, its axis along x (a pusher duct or a ring wing), centred at (x,y,z).
function kRingUp(m,{x,y=0,z,r,d=1.6,w=.8,fan='open'}){
    m.mount([x,y,z],0,Math.PI/2,()=>kRing(m,{x:0,y:0,z:-d/2,r,d,w,fan,mark:false}));
}
const kStrut=(m,a,b,r=.22)=>m.rod(a,b,r,r,KC.frame,6);
// A faceted pod: glazed nose, shell body, tapered tail.
function kPod(m,{x0,x1,w,zb,zt,glass=2.4,color=KC.shell}){
    const h=zt-zb,c=Math.min(w,h)*.32,mid=(zb+zt)/2;
    m.hull([[x1,w*.3,mid-h*.15,mid+h*.18,.1],[x1-glass*.45,w*.82,zb+h*.08,zt-h*.06,c*.9],[x1-glass,w,zb,zt,c]],KC.glass);
    m.hull([[x1-glass,w,zb,zt,c],[x0+h*.6,w,zb,zt,c],[x0,w*.45,mid-h*.25,mid+h*.3,c*.4]],color);
}
// Twin rapid-fire cannon in a hanging cradle; pitch is how far the barrels point down.
function kChinGun(m,{x,z,pitch,firing=false,len=6}){
    m.mount([x,0,z],0,-pitch,()=>{
        m.box(0,0,-.9,2.4,1.9,1.6,KC.gun,.3);
        for(const y of [-.45,.45]){m.rod([.8,y,-.2],[len,y,-.2],.24,.2,KC.metal,8);m.rod([len-.2,y,-.2],[len+.2,y,-.2],.3,.3,KC.void,8)}
        if(firing)for(const y of [-.45,.45]){m.box(len+.9,y,-.75,1.4,.9,1.1,KC.glowHot,.3);m.box(len+.5,y,-.6,.6,1.3,.8,KC.glow,.2)}
    });
    for(const y of [-1.05,1.05])m.box(x,y,z-.3,1,.25,2.2,KC.frame,.05);   // the cradle's side hangers
}
// Recoilless rocket tubes slung in a bundle.
function kTubes(m,x0,x1,y,z,r=.42){for(const [dy,dz] of [[-r,0],[r,0],[0,r*1.6]])m.rod([x1,y+dy,z+dz],[x0,y+dy,z+dz],r,r,KC.gun,8)}

// The hover gunship: a slung cockpit at the bow, two lift rings in tandem (the small one forward), a pusher ring
// standing at the stern, all hung from one keel spine. The plan reads as a needle, a small circle, a big circle.
kc.gunship=({pitch=.35,firing=false}={})=>{
    const m=fleetBuilder();
    m.hull([[20,.5,8.4,9,.15],[17,1.4,8,9.6,.4],[8,2.2,7.8,10,.6],[-14,2.2,7.8,10,.6],[-22,1.2,8.2,9.4,.4]],KC.shell);   // keel spine
    kRing(m,{x:4.5,z:7.4,r:5.4,d:1.5,w:1,spin:.3});
    kRing(m,{x:-11.5,z:7.1,r:7.2,d:1.9,w:1.25,spin:.9});
    kPod(m,{x0:9.5,x1:21,w:3.6,zb:3.6,zt:7.4,glass:3});
    m.box(14.5,0,7.2,4,1.6,1,KC.shellDark,.3);              // pylon from pod to spine
    kChinGun(m,{x:17.5,z:3.4,pitch,firing});
    kRingUp(m,{x:-23,z:8.8,r:3,d:1.8,w:.7});                // stern pusher duct
    for(const [a,b] of [[[-21,0,9.2],[-22.4,0,11.4]],[[-21,0,8.4],[-22.4,0,6.2]]])kStrut(m,a,b,.3);
    m.sidePlate([[-15,10],[-20,10],[-21.5,13.4],[-18.6,13.4]],-.16,.32,KC.shellDark);   // small dorsal fin
    for(const y of [-1,1]){kTubes(m,-1.5,2.8,y*2.1,6.6);kStrut(m,[.6,y*1.6,7.2],[.6,y*1,8],.2)}
    m.sidePlate([[13,5.6],[17,5.6],[17,6.1],[13,6.1]],1.81,.05,KC.signal);m.sidePlate([[13,5.6],[17,5.6],[17,6.1],[13,6.1]],-1.81,-.05,KC.signal);
    return m.faces;
};
// Interceptors: a dart with one ring stood on edge. Propeller era: a ducted pusher ring at the very tail.
// Jet era: a long-chord ring wing round the rear fuselage and a jet outlet; no fan.
kc.interceptor=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        kPod(m,{x0:-8,x1:11,w:2.4,zb:4.2,zt:6.6,glass:3});
        kRingUp(m,{x:-10.5,z:5.4,r:4.4,d:2.2,w:.7});
        for(const a of [0,TAU/3,2*TAU/3])kStrut(m,[-7.6,0,5.4],[-10,Math.cos(a)*3.7,5.4+Math.sin(a)*3.7],.22);
        for(const y of [-1,1])slab(m,y>0?[[7,1],[6.2,3.6],[5,3.6],[4.6,1]]:[[7,-1],[4.6,-1],[5,-3.6],[6.2,-3.6]],5.4,.22,KC.shellDark);
        for(const y of [-.8,.8])m.rod([8,y,4.6],[12.4,y,4.6],.14,.14,KC.metal,6);
    }else{
        kPod(m,{x0:-12,x1:14,w:2.2,zb:4.4,zt:6.5,glass:3.6});
        kRingUp(m,{x:-4.5,z:5.45,r:5.8,d:5,w:.45,fan:'none'});
        for(const a of [Math.PI/4,3*Math.PI/4,5*Math.PI/4,7*Math.PI/4])m.box(-4.5,Math.cos(a)*2.9,5.45+Math.sin(a)*2.9-.1,4,.25,.25,KC.shellDark,.05);
        m.outlet(-12,0,5.45,.75);
        m.rod([-12.2,0,5.45],[-12.6,0,5.45],.45,.45,KC.glow,10);
        for(const y of [-1,1])slab(m,y>0?[[9,1],[8.4,2.6],[7.2,2.6],[6.8,1]]:[[9,-1],[6.8,-1],[7.2,-2.6],[8.4,-2.6]],5.3,.2,KC.shellDark);
        for(const y of [-.7,.7])m.rod([10,y,4.7],[15,y,4.7],.13,.13,KC.metal,6);
    }
    return m.faces;
};
// Tactical bombers. Propeller era: a slim fuselage between two lift rings carried on a straight spar, a bomb
// cassette under the belly. Jet era: the same layout with closed fans, swept stubs, twin outlets and tail fins.
kc.tactical=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        kPod(m,{x0:-11,x1:11,w:3,zb:3.6,zt:7,glass:3});
        m.box(-1,0,6.2,2.2,7,.7,KC.shellDark,.2);   // spar stops at the ring rims, clear of the fans
        for(const y of [-1,1])kRing(m,{x:-1,y:y*8,z:5.6,r:4.6,d:1.6,w:.95,spin:y});
        m.box(-1,0,2.2,9,2.2,1.4,KC.gun,.3);
        for(let i=0;i<4;i++)m.rod([-4.6+i*2.4,-.6,2],[-4.6+i*2.4-1.6,-.6,2],.35,.35,KC.void,8),m.rod([-4.6+i*2.4,.6,2],[-4.6+i*2.4-1.6,.6,2],.35,.35,KC.void,8);
        for(const y of [-1,1])m.sidePlate([[-8,7],[-11,7],[-12,10],[-10.2,10]],y*1.1-.12,.24,KC.shellDark);
    }else{
        kPod(m,{x0:-10,x1:12.5,w:2.8,zb:3.8,zt:6.8,glass:3});
        for(const y of [-1,1]){
            slab(m,[[1.5,y*1],[-1.2,y*4.2],[-5,y*4.2],[-5,y*1]],5,.5,KC.shellDark);
            kRing(m,{x:-3.2,y:y*7.6,z:4.4,r:3.6,d:2,w:.85,fan:'closed'});
            slab(m,[[-5.5,y*11],[-7.2,y*12.6],[-8.4,y*12.6],[-7.4,y*11]],5.6,.3,KC.shellDark);
            m.sidePlate([[-6,6.6],[-9.4,6.6],[-10.4,9.6],[-8.4,9.6]],y*1.1-.12,.24,KC.shellDark);
            m.outlet(-10,y*.9,5.3,.5);
        }
        m.box(-1,0,2.2,8,2,1.6,KC.gun,.3);
        for(let i=0;i<3;i++)m.rod([-3.6+i*2.4,0,2.1],[-3.6+i*2.4-1.6,0,2.1],.4,.4,KC.void,8);
    }
    return m.faces;
};
// Strategic bombers. Propeller era: a long fuselage with a straight plank wing carrying two open rings each side.
// Jet era: a large delta with four buried fans and two long bomb cassettes.
kc.strategic=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        kPod(m,{x0:-18,x1:17,w:3.8,zb:3.4,zt:8.4,glass:3.4});
        slab(m,[[3,-3.8],[3,3.8],[-3,3.8],[-3,-3.8]],7.4,.6,KC.shellDark);
        for(const y of [-1,1])m.box(0,y*12.75,7.2,3,1.6,.8,KC.shellDark,.2);   // stub and ring links, clear of the fans
        for(const y of [-1,1])for(const k of [0,1])kRing(m,{x:0,y:y*(8+k*9.5),z:6.9,r:4.4,d:1.6,w:.9,spin:k+y});
        m.box(-2,0,1.5,16,2.6,1.9,KC.gun,.3);
        m.sidePlate([[-12,8.4],[-17.6,8.4],[-19,13],[-15.6,13]],-.16,.32,KC.shellDark);
        slab(m,[[-14,-6],[-14,6],[-17,6],[-17,-6]],8,.3,KC.shellDark);
    }else{
        const delta=[[18,0],[-12,17],[-15,17],[-15,-17],[-12,-17]];
        slab(m,delta,5,1.5,KC.shellDark);
        slab(m,delta.map(([x,y])=>[x*.97-.3,y*.93]),6.5,.3,KC.shell);
        for(const y of [-1,1])for(const [x,yy,r] of [[-1,5,3.5],[-7.5,10.4,3.5]])kRing(m,{x,y:y*yy,z:4.9,r,d:1.9,w:.6,fan:'closed',mark:false});
        kPod(m,{x0:-8,x1:20,w:3,zb:5.8,zt:9,glass:3.2});
        for(const y of [-2.2,2.2])m.box(-3,y,2.6,16,1.8,1.7,KC.gun,.3);
        for(const y of [-1,1]){m.sidePlate([[-8,9],[-13.4,9],[-14.6,13.2],[-11.6,13.2]],y*5-.14,.28,KC.shellDark)}
        for(const y of [-4.5,-1.5,1.5,4.5])m.outlet(-15,y,5.8,.55);
    }
    return m.faces;
};
// Light transports. Propeller era: a troop capsule hanging under one big parasol ring on four struts.
// Jet era: a longer cabin sitting inside a halo ring at roof height, with a rear ramp.
kc.light=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        kPod(m,{x0:-7.5,x1:8.5,w:5,zb:1.4,zt:7,glass:2.4});
        kRing(m,{x:0,z:10,r:8.4,d:1.7,w:1.3,spin:.4});
        for(const [x,y] of [[3.2,2.2],[3.2,-2.2],[-3.6,2.2],[-3.6,-2.2]])kStrut(m,[x,y,6.6],[x*1.9,y*2.6,10.2],.28);
        for(const y of [-1,1])m.sidePlate([[-4,2],[0,2],[0,6],[-4,6]],y*2.52,y*.05,KC.shellDark);   // side doors
        for(const y of [-1,1])for(const x of [-2.6,-1.2])m.sidePlate([[x-.4,4.4],[x+.4,4.4],[x+.4,5.4],[x-.4,5.4]],y*2.58,y*.04,KC.glass);
    }else{
        kPod(m,{x0:-11,x1:11,w:6,zb:1.4,zt:8,glass:2.8});
        kRing(m,{x:-.5,z:6.4,r:13,ry:9.4,d:1.9,w:2.4,fan:'none'});
        for(const y of [-1,1])for(const x of [-8,7])kRing(m,{x,y:y*6.8,z:6.2,r:2.2,d:2.2,w:.45,fan:'closed',mark:false});
        for(const y of [-1,1])for(const x of [5,-6])m.box(x,y*4.2,6.6,1.2,3,.6,KC.frame,.1);
        m.endPlate([[-2.2,1.6],[2.2,1.6],[2.2,5.6],[-2.2,5.6]],-11,-.06,KC.shellDark);    // ramp
        for(const y of [-1,1])for(const x of [4,2,0,-2,-4,-6])m.sidePlate([[x-.4,4.6],[x+.4,4.6],[x+.4,5.6],[x-.4,5.6]],y*3.02,y*.04,KC.glass);
    }
    return m.faces;
};
// Heavy transports: an open truss gantry with lift rings at the corners and the tank slung beneath in a cradle.
// Propeller era carries one tank on four open rings; jet era a longer gantry, six closed rings and two tanks.
kc.heavy=({jet=false,cargo=[]}={})=>{
    const m=fleetBuilder(),L=jet?66:42,W=21,Z=15,hx=L/2,hy=W/2;
    for(const y of [-hy,hy]){
        m.box(0,y,Z,L,1.2,1.6,KC.shell,.25);                                 // upper chords
        m.box(0,y,Z-4,L-6,.8,.8,KC.frame,.1);                                // lower chords
        for(let x=-hx+3;x<=hx-3+1e-6;x+=(L-6)/(jet?8:5)){kStrut(m,[x,y,Z-3.6],[x,y,Z],.25)}
        for(let x=-hx+3;x<hx-3-1e-6;x+=(L-6)/(jet?8:5))kStrut(m,[x,y,Z-3.6],[x+(L-6)/(jet?8:5),y,Z],.2);
    }
    for(const x of jet?[-hx+3,-hx/3,hx/3,hx-3]:[-hx+3,0,hx-3])m.box(x,0,Z,1.2,W,1.4,KC.shell,.2);   // cross beams
    const rings=jet?[-22,0,22]:[-13.5,13.5];
    for(const x of rings)for(const y of [-1,1])kRing(m,{x,y:y*(hy+6.6),z:Z-.4,r:6.2,d:1.8,w:1.1,fan:jet?'closed':'open',spin:x+y});
    for(const x of rings)for(const y of [-1,1])m.box(x,y*(hy+.8),Z+.2,2,1.6,1,KC.shellDark,.2);
    kPod(m,{x0:hx-4,x1:hx+7,w:4.2,zb:Z-3,zt:Z+1.6,glass:3});              // crew cab at the front
    // Cradle: hangers down to two rails that clamp the tank.
    const tanks=jet?[-15.5,15.5]:[0];
    for(const tx of tanks){
        for(const x of [tx-9,tx+9])for(const y of [-1,1])kStrut(m,[x,y*hy,Z-4],[x,y*9.4,4.6],.25);
        for(const y of [-1,1])m.box(tx,y*9.4,3.8,22,.8,1.2,KC.gun,.15);
    }
    for(const f of cargo)m.faces.push(f);
    return m.faces;
};

// ---------- Veyran Directorate · Keelblade ----------
const vy={};
// Blade outlines in (x along the blade, z up), counter-clockwise, as fractions: x of the half length L, z of the
// height H above the keel. Each role family has its own profile so the side views differ.
const BLADE={
    knife:[[1,.5],[.45,1],[-1,1],[-1,.45],[-.25,0],[.35,.12]],          // gunship, tactical: deep keel, high bow point
    fin:[[1,.3],[-.55,1],[-1,1],[-1,.25],[-.5,0],[.55,.08]],            // interceptor: a wedge rising to the stern
    tower:[[1,.38],[.15,1],[-.75,1],[-1,.7],[-1,.2],[-.55,0],[.45,0]],  // strategic: tall, peaked forward of centre
    slab:[[1,.5],[.75,1],[-1,1],[-1,.15],[-.85,0],[.6,0],[1,.25]],       // transports: boxy, flat keel
    rail:[[1,.55],[.6,1],[-1,1],[-1,.3],[-.7,0],[.5,0]]                  // outriggers
};
// One vertical blade in its own frame, placed at (x,y) and yawed. Pale edge along the upward-facing edges, a
// darker structural band, a violet lift slot along the downward-facing (keel) edges, a stern outlet. `boxes` adds
// external lift boxes (the early, propeller-era equivalent): louvred blocks bolted to both faces.
function vBlade(m,{x=0,y=0,yaw=0,len,top,keel,t=1.3,shape='knife',boxes=0,slot=true,color=VY.blade}){
    const L=len/2,H=top-keel,ol=BLADE[shape].map(([u,v])=>[u*L,keel+v*H]),n=ol.length;
    for(let i=0;i<n;i++){const [a,b,c]=[ol[i],ol[(i+1)%n],ol[(i+2)%n]];
        if((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<-1e-9)throw new Error('blade outline not convex: '+shape)}
    m.mount([x,y,0],yaw,0,()=>{
        m.sidePlate(ol,-t/2,t,color);
        for(let i=0;i<n;i++){
            const p=ol[i],q=ol[(i+1)%n],dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),nx=dz/l,nz=-dx/l,off=(k)=>[[p[0]+nx*k,p[1]+nz*k],[q[0]+nx*k,q[1]+nz*k]];
            if(nz>.3){const [a,b]=off(.04),[c,d]=off(-.6);m.sidePlate([a,b,d,c],-t/2-.06,t+.12,VY.edge)}
            if(slot&&nz<-.6&&l>2)for(const s of [-1,1]){const [a,b]=off(-.35),[c,d]=off(-.85);m.sidePlate([a,b,d,c],s*t/2,s*.05,VY.slot)}
        }
        for(const s of [-1,1])m.sidePlate([[-L+.6,keel+H*.6],[L*.4,keel+H*.6],[L*.4,keel+H*.67],[-L+.6,keel+H*.67]],s*t/2,s*.05,VY.bladeLight);
        const zs=ol.filter(([u])=>u<=-L+1e-6).map(([,z])=>z),z0=Math.min(...zs),z1=Math.max(...zs);
        m.endPlate([[-t*.22,z0+(z1-z0)*.25],[t*.22,z0+(z1-z0)*.25],[t*.22,z1-.8],[-t*.22,z1-.8]],-L,-.05,VY.slot);
        for(let i=0;i<boxes;i++){
            const bx=-L*.45+i*(boxes>1?L*.9/(boxes-1):0);
            for(const s of [-1,1]){
                m.box(bx,s*(t/2+.9),keel+H*.2,3.2,1.8,H*.34,VY.bladeLight,.15);
                for(let k=-1;k<=1;k++)m.box(bx+k*.9,s*(t/2+.9),keel+H*.54,.35,1.5,.08,VY.void,.02);
                m.box(bx,s*(t/2+.9),keel+H*.2-.08,2.6,1.4,.08,VY.slot,.02);
            }
        }
    });
}
// The accelerator: a long square-section gun with a dark channel along its top, pivoting at its breech so it can
// drop between the keels. pitch is the downward angle. Glows violet along the channel when firing.
function vAccelerator(m,{x,z,len=26,pitch=.08,firing=false,charge=false,w=2.2}){
    m.mount([x,0,z],0,-pitch,()=>{
        m.hull([[len,w*.5,-.55,.55,.15],[len-3,w,-1.05,1.05,.35],[1,w,-1.1,1.1,.35],[-2,w*.75,-.85,.85,.3]],VY.gun);
        m.box(len/2,0,1.02,len-3,w*.34,.1,firing||charge?VY.slot:VY.void,.02);
        m.endPlate([[-w*.22,-.3],[w*.22,-.3],[w*.22,.3],[-w*.22,.3]],len+.01,.05,firing?VY.slotHot:VY.void);
        if(firing){m.box(len+1.2,0,-.9,2.4,1.6,1.8,VY.slotHot,.4);m.box(len+.6,0,-1.3,1.2,2.6,2.6,VY.slot,.5)}
    });
}
// The hover gunship: two blades splayed into a V (bows nearly touching, sterns wide apart), joined by a high
// bridge deck with a raised command wedge, the accelerator hung between the keels. Plan: an arrowhead of two lines.
vy.gunship=({pitch=.08,firing=false,charge=false}={})=>{
    const m=fleetBuilder(),Y0=5.4,a=.1,yAt=x=>Y0-x*Math.tan(a);
    for(const s of [-1,1])vBlade(m,{y:s*Y0,yaw:-s*a,len:42,top:13,keel:1.2,t:1.4});
    m.hull([[13,2*yAt(13)-1.4,11.4,12.6,.2],[-16,2*yAt(-16)-1.4,11.4,12.6,.2]],VY.deck);
    m.hull([[15,.6,12.4,12.8,.1],[12,3,12.3,13.9,.5]],VY.glass);
    m.hull([[12,3,12.3,13.9,.5],[3,3.6,12.3,14.3,.6],[-1,3,12.3,13.4,.5]],VY.deck);
    for(const x of [-12,2])m.box(x,0,4.1,1.6,2*yAt(x)-1,1.2,VY.deck,.1);       // cross members under the gun
    vAccelerator(m,{x:-12,z:5.6,len:36,w:2,pitch,firing,charge});
    for(const s of [-1,1])m.box(-6,s*3.2,12.6,8,.5,.12,VY.signal,.02);
    return m.faces;
};
// Interceptors: a single blade. Propeller era: shorter, thicker, with two lift boxes a side and canard plates.
// Jet era: long, thin, double-edged (a dorsal blade over the keel), a needle bow and small plates.
vy.interceptor=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        vBlade(m,{len:22,top:9.5,keel:1.4,t:1.6,boxes:2,shape:'fin'});
        m.hull([[11.4,.4,8,8.4,.1],[8,1.8,8,9.8,.4],[4,1.8,8,9.8,.4]],VY.glass);
        slab(m,[[7,-.8],[7,.8],[5.4,3.6],[4.4,3.6],[4.4,-3.6],[5.4,-3.6]],5.6,.25,VY.deck);
        for(const y of [-.9,.9])m.rod([8,y,6.2],[12.2,y,6.2],.14,.14,VY.metal,6);
    }else{
        vBlade(m,{len:30,top:10,keel:1.4,t:1,shape:'fin'});
        m.mount([0,0,0],0,0,()=>m.sidePlate([[8,9.2],[-15,9.2],[-15,12.6],[-11,12.6]],-.35,.7,VY.blade));
        m.sidePlate([[-11,12.6],[-15,12.6],[-15,12.1],[-11.5,12.1]],-.41,.82,VY.edge);
        m.hull([[14.4,.3,7.6,8,.1],[10,1.4,7.6,9.6,.35],[5,1.4,7.6,9.6,.35]],VY.glass);
        slab(m,[[-9,-.6],[-9,.6],[-12,3.2],[-13,3.2],[-13,-3.2],[-12,-3.2]],5.8,.22,VY.deck);
        m.box(8,0,4.2,14,1.4,1.4,VY.gun,.2);m.rod([15,0,4.9],[23,0,4.9],.36,.14,VY.metal,8);   // needle accelerator
    }
    return m.faces;
};
// Tactical bombers: one short blade crossed by a stub wing that carries the bomb canisters (a cross in plan).
// Propeller era: straight stubs, one canister a side, lift boxes. Jet era: swept stubs, two a side, a nose needle.
vy.tactical=({jet=false}={})=>{
    const m=fleetBuilder(),span=jet?11.5:9.5;
    vBlade(m,{len:jet?24:20,top:jet?12:11,keel:1.2,t:1.4,boxes:jet?0:2});
    m.hull(jet?[[11.4,.3,9.8,10.2,.1],[7,1.6,9.8,12.4,.35],[3,1.6,9.8,12.4,.35]]:[[9.4,.3,9,9.4,.1],[6,1.6,9,11.4,.35],[2.5,1.6,9,11.4,.35]],VY.glass);
    for(const y of [-1,1]){
        slab(m,jet?[[3,y*.6],[-3.5,y*span],[-6.8,y*span],[-5.4,y*.6]]:[[2.5,y*.6],[1.5,y*span],[-2.5,y*span],[-3.5,y*.6]],6.2,.6,VY.deck);
        for(const [x,yy] of jet?[[-2.6,span*.5],[-5.2,span-.6]]:[[-.5,span-.6]])
            m.hull([[x+3.4,.6,4.4,5.2,.2],[x+2.4,1.6,4,5.8,.4],[x-2.6,1.6,4,5.8,.4],[x-3.2,.8,4.4,5.2,.2]],VY.gun,y*yy);
    }
    if(jet)m.rod([12,0,5.2],[17,0,5.2],.3,.12,VY.metal,8);
    return m.faces;
};
// Strategic bombers. Propeller era: a long, very tall centre blade with two long outriggers and lift boxes,
// bomb cassettes under the cross deck. Jet era: three tall parallel blades under one deck, two long cassettes
// hung below between the keels.
vy.strategic=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        vBlade(m,{len:40,top:17,keel:1.4,t:1.6,boxes:3,shape:'tower'});
        for(const s of [-1,1])vBlade(m,{y:s*12,x:-3,len:28,top:9,keel:2.4,t:1.2,shape:'rail',boxes:2});
        m.hull([[4,24,7.6,8.8,.3],[-10,24,7.6,8.8,.3]],VY.deck);
        m.hull([[19,.5,14,14.6,.1],[15,2.2,14,16.4,.5],[11,2.2,14,16.4,.5]],VY.glass);
        for(const s of [-1,1]){m.box(-3,s*6,-.6,14,3,2.4,VY.gun,.3);m.box(-3,s*6,1.6,1.2,1.2,6.2,VY.deck,.05)}
    }else{
        for(const y of [-7.5,0,7.5])vBlade(m,{y,len:y?44:52,top:y?13:16.5,keel:1.4,t:1.4,shape:'tower'});
        m.hull([[10,16.4,10,11.4,.3],[-20,16.4,10,11.4,.3]],VY.deck);
        m.hull([[20,.5,11.6,12,.1],[16,3,11.4,13.4,.5],[12,3,11.4,13.4,.5]],VY.glass);
        for(const s of [-1,1]){m.box(-4,s*3.75,-1,26,2.6,2.4,VY.gun,.3);for(const x of [-14,6])m.box(x,s*3.75,1.4,1,1,5,VY.deck,.05)}
    }
    return m.faces;
};
// Light transports: one blade with a troop pod slung along each side (the blade stands above them as a fin).
// Propeller era: short pods with lift boxes on top. Jet era: longer pods with stern ramps.
vy.light=({jet=false}={})=>{
    const m=fleetBuilder(),len=jet?28:22,top=jet?12:10.5,P=len*.42;
    vBlade(m,{len,top,keel:1.2,t:1.3,shape:'slab'});
    m.hull([[len/2+.4,.3,top-1.6,top-1.2,.1],[len/2-2.6,1.5,top-1.8,top+.6,.35],[len/2-6,1.5,top-1.8,top+.6,.35]],VY.glass);
    for(const s of [-1,1]){
        const y=s*2.6;
        m.hull([[P+1.6,1.4,3.6,6.4,.4],[P,3.6,2.4,7.6,.8],[-P,3.6,2.4,7.6,.8],[-P-.8,2.8,3,7,.6]],VY.blade,y);
        m.hull([[P,2.8,7.6,7.8,.3],[-P,2.8,7.6,7.8,.3]],VY.edge,y);
        for(let x=P-2;x>-P+1;x-=2.2)m.sidePlate([[x-.5,5.6],[x+.5,5.6],[x+.5,6.4],[x-.5,6.4]],y+s*1.8,s*.05,VY.glass);
        m.sidePlate([[-1,2.9],[1.6,2.9],[1.6,5.2],[-1,5.2]],y+s*1.8,s*.05,VY.bladeLight);
        if(jet)m.endPlate([[y-1.3,2.6],[y+1.3,2.6],[y+1.3,6.6],[y-1.3,6.6]],-P-.75,-.06,VY.bladeLight);
        else for(const x of [P*.5,-P*.5]){m.box(x,y,7.8,3.4,2.4,1,VY.bladeLight,.15);for(let k=-1;k<=1;k++)m.box(x+k*.9,y,8.8,.35,2,.08,VY.void,.02)}
    }
    return m.faces;
};
// Heavy transports: two very tall blades and a squared roof make a closed tunnel; the tank rides inside.
// Propeller era: one tank, lift boxes outside. Jet era: twice the length for two tanks, the roof stepped.
vy.heavy=({jet=false,cargo=[]}={})=>{
    const m=fleetBuilder(),len=jet?70:44,top=jet?20:18,gap=22;
    for(const s of [-1,1])vBlade(m,{y:s*gap/2,len,top,keel:1,t:1.6,boxes:jet?0:3,shape:'slab'});
    m.hull([[len/2-len*.18,gap+1.6,top-2.2,top,.4],[-len/2,gap+1.6,top-2.2,top,.4]],VY.deck);
    if(jet)m.hull([[len*.15,gap*.5,top,top+2.4,.4],[-len*.4,gap*.5,top,top+2.4,.4]],VY.deck);
    m.hull([[len/2+1,.5,top-1.2,top-.8,.1],[len/2-3,5,top-1.6,top+1.8,.6],[len/2-8,5,top-1.6,top+1.8,.6]],VY.glass);
    m.hull([[len/2-8,5,top-1.6,top+1.8,.6],[len/2-12,5,top-1.6,top+1.2,.6]],VY.deck);
    for(const x of jet?[-26,-8,8,26]:[-12,10])for(const s of [-1,1])m.box(x,s*(gap/2-2.2),top-6,1.4,3,4,VY.gun,.1);   // clamps
    for(const s of [-1,1])m.box(-len/4,s*1.6,top-.02,len*.3,.4,.1,VY.signal,.02);
    for(const f of cargo)m.faces.push(f);
    return m.faces;
};

// A neutral ground target for the firing studies: a squat armoured vehicle in dull grey.
function groundTarget(){
    const m=fleetBuilder();
    m.box(0,0,0,10,7,2.6,'#5b5a52',.6);m.box(-.5,0,2.6,5,4.6,1.6,'#6b6a61',.5);m.rod([2,0,3.4],[7,0,3.4],.35,.35,'#3a3a35',8);
    return m.faces;
}
const moveFaces=(faces,dx=0,dy=0,dz=0)=>faces.map(f=>({vertices:f.vertices.map(([x,y,z])=>[x+dx,y+dy,z+dz]),color:f.color}));

// The game's aircraft roster (balance.aircraft): type, in-game name, role key, jet flag.
const AIR_ROWS=[
    ['fighter','Kestrel interceptor','interceptor',false],['jetFighter','Kite jet interceptor','interceptor',true],
    ['bomber','Shrike tactical bomber','tactical',false],['jetBomber','Merlin jet bomber','tactical',true],
    ['heavyBomber','Albatross strategic bomber','strategic',false],['jetHeavyBomber','Condor jet strategic bomber','strategic',true],
    ['transport','Swift light transport','light',false],['jetTransport','Swallow jet transport','light',true],
    ['airlifter','Pelican heavy transport','heavy',false],['jetAirlifter','Stork jet heavy transport','heavy',true]
];
