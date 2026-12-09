'use strict';
// Saga air concepts (concept only; nothing here is loaded by the game). See AIR_SAGA.md.
// Two original identities built on the design principles of Star Wars military craft:
//   Kestrel Compact  "Corsair": built around big cylindrical engines with dark intake rings and glowing exhausts,
//                    a long beaked nose with a framed canopy, wings that exist to carry engines and guns, exposed
//                    machinery, forked sterns, worn off-white hulls with rust-orange bands. Red bolts.
//   Veyran Directorate "Dominion": pure geometry. Faceted wedge hulls (arrowhead plan), stepped command towers,
//                    dark ribbed panels hanging down and out from the flanks like a crouching stance, blue-white
//                    stern slits, cold grey with black panels. Green bolts.
// Built with the shared builder and renderer in ../fleet/voxel.js: faces {vertices,color}, x forward, y to
// starboard, z up, one unit about a quarter metre, '!' colours glow. Models sit near z=0; renders lift them.

const KS={hull:'#d8d2c4',hullLight:'#e8e3d7',hullDark:'#aaa496',band:'#b84a2c',metal:'#787b7e',dark:'#3b3e42',
    void:'#141516',glass:'#22333d',glow:'!#ff9a6b',glowHot:'!#ffe2cf',bolt:'!#ff4a36',boltHot:'!#ffd6cc'};
const VS={hull:'#a4a9af',hullLight:'#c5c9ce',hullDark:'#80868d',panel:'#1c1f23',rib:'#5b6169',dark:'#2c3035',
    void:'#0c0d0f',glass:'#1a2630',glow:'!#bfe4ff',glowHot:'!#f2faff',bolt:'!#5dff74',boltHot:'!#e0ffe3',mark:'#6e2228'};
const TAU=Math.PI*2;
const moveFaces=(faces,dx=0,dy=0,dz=0)=>faces.map(f=>({vertices:f.vertices.map(([x,y,z])=>[x+dx,y+dy,z+dz]),color:f.color}));
const slab=(m,outline,z,t,color)=>m.loft([outline.map(([x,y])=>[x,y,z]),outline.map(([x,y])=>[x,y,z+t])],color);
const mirrorY=o=>o.map(([x,y])=>[x,-y]).reverse();
function sphere(m,[x,y,z],r,color,n=10){
    const rings=[];
    for(let i=1;i<n;i++){const a=-Math.PI/2+Math.PI*i/n,rr=Math.cos(a)*r,zz=z+Math.sin(a)*r;
        rings.push(Array.from({length:n},(_,j)=>{const b=j*TAU/n;return [x+Math.cos(b)*rr,y+Math.sin(b)*rr,zz]}))}
    m.loft(rings,color);
}
// Deterministic surface clutter: small boxes, the "kitbash" detail that makes Star Wars hardware read as machinery.
function greeble(m,{x0,x1,y0,y1,z,count,seed=1,colors}){
    let s=seed*7919+13;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<count;i++){
        const l=.4+rnd()*1.2,w=.4+rnd()*1,h=.12+rnd()*.45;
        m.box(x0+rnd()*(x1-x0),y0+rnd()*(y1-y0),z,l,w,h,colors[Math.floor(rnd()*colors.length)],.04);
    }
}
// Where a point in a turret's own frame ends up (the same transform as the builder's mount).
function turretPoint(p,yaw,pitch,[x,y,z]){
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(-pitch),sp=Math.sin(-pitch),x1=x*cp-z*sp,z1=x*sp+z*cp;
    return [p[0]+x1*cy-y*sy,p[1]+x1*sy+y*cy,p[2]+z1];
}
// Barrels on a turret at pivot p, aimed at `target` (model coordinates). Returns the muzzle points.
function guns(m,{p,target,len,offsets,r=.22,color,tip,firing=false,flash}){
    const dx=target[0]-p[0],dy=target[1]-p[1],dz=target[2]-p[2],yaw=Math.atan2(dy,dx),pitch=Math.atan2(-dz,Math.hypot(dx,dy));
    m.mount(p,yaw,-pitch,()=>{
        for(const [oy,oz] of offsets){
            m.rod([0,oy,oz],[len,oy,oz],r,r*.85,color,8);
            m.rod([len-.7,oy,oz],[len+.2,oy,oz],r*1.6,r*1.6,tip,8);
            if(firing)m.box(len+.9,oy,oz-.55,1.6,1.1,1.1,flash,.35);
        }
    });
    return offsets.map(([oy,oz])=>turretPoint(p,yaw,pitch,[len+.3,oy,oz]));
}
const DEFAULT_TARGET=[70,0,-16];
// A neutral ground target for the firing studies.
function groundTarget(){
    const m=fleetBuilder();
    m.box(0,0,0,10,7,2.6,'#5b5a52',.6);m.box(-.5,0,2.6,5,4.6,1.6,'#6b6a61',.5);m.rod([2,0,3.4],[7,0,3.4],.35,.35,'#3a3a35',8);
    return m.faces;
}

// ===================== Kestrel Compact · Corsair =====================
const kc={};
// The signature engine: a cylinder with a dark intake ring, a rust band behind the intake, a glowing exhaust,
// and a mechanical collar. x0 is the intake (front), x1 the exhaust.
function kEngine(m,{x0,x1,y,z,r}){
    m.rod([x0,y,z],[x1,y,z],r,r*.92,KS.hull,12);
    m.rod([x0+.15,y,z],[x0-.5,y,z],r*1.08,r*1.08,KS.dark,12);           // intake ring
    m.rod([x0+.16,y,z],[x0+.1,y,z],r*.7,r*.7,KS.void,12);
    const b=x0-(x0-x1)*.22;m.rod([b,y,z],[b-.9,y,z],r*1.03,r*1.03,KS.band,12);
    const c=x0-(x0-x1)*.62;m.rod([c,y,z],[c-.7,y,z],r*1.06,r*1.06,KS.metal,12);   // collar
    m.rod([x1,y,z],[x1-.3,y,z],r*.86,r*.86,KS.dark,12);
    m.rod([x1-.3,y,z],[x1-.34,y,z],r*.6,r*.6,KS.glow,12);
    m.rod([x1-.34,y,z],[x1-.36,y,z],r*.3,r*.3,KS.glowHot,10);
}
// A beaked nose and canopy: fuselage stations, then a framed glass canopy on top.
function kCanopy(m,{x0,x1,z,w,h}){
    m.hull([[x0,w*.25,z,z+h*.3,.08],[x0-(x0-x1)*.4,w*.85,z,z+h*.85,w*.25],[x1,w,z,z+h,w*.3]],KS.glass);
    for(const k of [.38,.7])m.box(x0-(x0-x1)*k,0,z+h*(.55+k*.4)-.25,.22,w*.9,.3,KS.hullDark,.04);   // frame ribs
    m.box((x0+x1)/2,0,z+h-.1,(x0-x1)*.8,.25,.22,KS.hullDark,.04);
}
const kBand=(m,x0,x1,y,z0,z1,sign)=>m.sidePlate([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y,sign*.05,KS.band);
function kBall(m,p,r){sphere(m,p,r,KS.hullLight,10);m.rod([p[0],p[1],p[2]+r*.2],[p[0],p[1],p[2]+r*1.05],r*.55,r*.4,KS.dark,8)}

// Hover gunship: a broad hunched crew-and-troop body with a beaked, framed cockpit; forward-swept stub wings carry
// two big engines on pivots; ball turrets hang under each engine and under the chin; twin booms make the forked
// stern. Wide stance in plan, a hunchback in profile.
kc.gunship=({target=DEFAULT_TARGET,firing=false}={})=>{
    const m=fleetBuilder();
    m.hull([[18,.8,4.6,5.4,.2],[15,3.4,3.6,7.2,.9],[11,6.4,2.8,8.6,1.6],[5,7.6,2.4,9.8,1.8],[-6,7.6,2.4,9.8,1.8],[-10,6,3,9,1.6],[-12.5,4.2,4,8,1.2]],KS.hull);
    kCanopy(m,{x0:15.6,x1:9.6,z:6.6,w:3.4,h:2.8});
    m.hull([[7,4,9.6,10.4,.4],[5,5.4,9.6,11.6,.6],[-7,5.4,9.6,11.6,.6],[-9,4,9.6,10.6,.4]],KS.hullLight);   // dorsal hump
    greeble(m,{x0:-6,x1:4,y0:-2,y1:2,z:11.6,count:14,seed:3,colors:[KS.metal,KS.hullDark,KS.dark]});
    for(const s of [-1,1]){
        m.sidePlate([[-5,3],[2,3],[2,8.4],[-5,8.4]],s*3.8,s*.06,KS.dark);              // troop door, open
        m.sidePlate([[-4.4,3.4],[1.4,3.4],[1.4,8],[-4.4,8]],s*3.86,s*.04,KS.void);
        kBand(m,9,14,s*(s>0?2.9:2.9),4.4,5.2,s);
        slab(m,s>0?[[1.5,3.6],[3.5,13],[-1,13],[-6,3.6]]:mirrorY([[1.5,3.6],[3.5,13],[-1,13],[-6,3.6]]),6.2,.9,KS.hullDark);
        greeble(m,{x0:-4,x1:1,y0:s*5,y1:s*10,z:7.1,count:6,seed:s+5,colors:[KS.metal,KS.dark]});
        kEngine(m,{x0:6,x1:-8,y:s*14,z:7.2,r:2.3});
        m.box(-1,s*14,4.6,3,1.6,1.4,KS.metal,.2);                                       // engine pivot
        kBall(m,[0,s*14,3.4],1.5);
        m.hull([[-9,1.6,6.6,8.4,.4],[-18,1.4,6.8,8.2,.4]],KS.hull,s*2.8);              // forked stern booms
        m.sidePlate([[-14.5,8.2],[-18,8.2],[-19,12],[-16.5,12]],s*2.8-.15,.3,KS.hullDark);
        m.sidePlate([[-16,10.4],[-18.4,10.4],[-18.7,11.6],[-16.8,11.6]],s*2.8+s*.16,s*.04,KS.band);
        m.box(-3,s*8.5,5.2,5,1.4,1,KS.dark,.2);                                         // rocket racks under the wings
        for(const dy of [-.35,.35])m.rod([-.4,s*8.5+dy,5.7],[-.5,s*8.5+dy,5.7],.3,.3,KS.void,6);
    }
    slab(m,[[-15,-3],[-15,3],[-17.5,3],[-17.5,-3]],7.6,.4,KS.hullDark);
    kBall(m,[12,0,2.6],1.5);
    const muzzles=[...guns(m,{p:[12,0,2.6],target,len:4.6,offsets:[[-.45,0],[.45,0]],color:KS.metal,tip:KS.dark,firing,flash:KS.glowHot}),
        ...[-1,1].flatMap(s=>guns(m,{p:[0,s*14,3.4],target,len:4,offsets:[[-.4,0],[.4,0]],color:KS.metal,tip:KS.dark,firing,flash:KS.glowHot}))];
    m.faces.muzzles=muzzles;
    return m.faces;
};
// Interceptors. Early: a short beaked fighter with two engines at the wing roots and wingtip cannon, canted twin
// fins. Advanced: longer, swept wings with the engines out at the tips and long cannon ahead of them.
kc.interceptor=({jet=false}={})=>{
    const m=fleetBuilder(),L=jet?1.25:1;
    m.hull([[12*L,.5,4.4,4.9,.15],[8*L,2,3.8,5.9,.5],[3*L,2.8,3.4,6.4,.7],[-6*L,2.8,3.5,6.2,.7],[-8.5*L,1.8,3.9,5.8,.5]],KS.hull);
    kCanopy(m,{x0:6*L,x1:2*L,z:5.6,w:2,h:1.6});
    kBand(m,7*L,10*L,1.05,4.6,5.2,1);kBand(m,7*L,10*L,-1.05,4.6,5.2,-1);
    for(const s of [-1,1]){
        if(!jet){
            slab(m,s>0?[[1,1.3],[.4,7.6],[-3,7.6],[-4,1.3]]:mirrorY([[1,1.3],[.4,7.6],[-3,7.6],[-4,1.3]]),4.7,.4,KS.hullDark);
            kEngine(m,{x0:2,x1:-7.5,y:s*3.6,z:4.9,r:1.35});
            m.rod([-.5,s*7.7,5],[8,s*7.7,5],.18,.18,KS.metal,6);m.rod([7.4,s*7.7,5],[8.4,s*7.7,5],.32,.32,KS.dark,6);
        }else{
            slab(m,s>0?[[2,1.2],[-4.5,9.6],[-7,9.6],[-6,1.2]]:mirrorY([[2,1.2],[-4.5,9.6],[-7,9.6],[-6,1.2]]),4.6,.4,KS.hullDark);
            kEngine(m,{x0:-1,x1:-11,y:s*9.8,z:4.8,r:1.25});
            m.rod([-1,s*9.8,4.8],[9,s*9.8,4.8],.17,.17,KS.metal,6);m.rod([8.4,s*9.8,4.8],[9.5,s*9.8,4.8],.3,.3,KS.dark,6);
            m.sidePlate([[-6,4.5],[-3,4.5],[-3,4.9],[-6,4.9]],s*9.8,0,KS.band);
        }
        m.sidePlate([[-6.5*L,6],[-9.5*L,6],[-10.7*L,9.4],[-8.7*L,9.4]],s*1.2-.12,.24,KS.hullDark);   // twin tail fins
    }
    greeble(m,{x0:-5*L,x1:0,y0:-1,y1:1,z:6.3,count:5,seed:jet?9:8,colors:[KS.metal,KS.dark]});
    return m.faces;
};
// Tactical bombers: the engines up front flanking the cockpit on a short crossbar, a long exposed spine running aft
// to the bomb magazine and a forked tail. Plan: a pi shape with a long stem. Advanced: armour plates over the spine,
// longer engines, twin nose guns and a bigger magazine.
kc.tactical=({jet=false}={})=>{
    const m=fleetBuilder(),k=jet?1.15:1;
    m.hull([[15*k,.6,4.4,5,.2],[12*k,2.6,3.6,6.4,.7],[7*k,3.2,3.2,6.8,.9],[4*k,3,3.4,6.6,.8]],KS.hull);
    kCanopy(m,{x0:12.4*k,x1:8.4*k,z:5.8,w:2.4,h:1.8});
    m.box(5*k,0,4.4,1.8,15*k,1.2,KS.hullDark,.2);                                        // crossbar
    for(const s of [-1,1])kEngine(m,{x0:12*k,x1:-2*k,y:s*7.4*k,z:5,r:1.9});
    m.box(-6*k,0,4.2,20*k,1.6,1.6,KS.dark,.1);                                             // exposed spine
    for(let i=0;i<6;i++)m.rod([2*k-i*3*k,-.8,5.8],[2*k-i*3*k-1.5*k,.8,5.8],.12,.12,KS.metal,4);
    greeble(m,{x0:-14*k,x1:2*k,y0:-.7,y1:.7,z:5.8,count:jet?6:12,seed:4,colors:[KS.metal,KS.hullDark]});
    if(jet)for(const x of [-2,-8])m.hull([[x+2.6,2.4,5.4,6.6,.4],[x-2.6,2.4,5.4,6.6,.4]],KS.hullLight);   // spine armour
    m.hull([[-8*k,3.4,2.4,5.6,.6],[-15*k,3.4,2.4,5.6,.6]],KS.hull);                        // magazine
    m.sidePlate([[-14*k,2.8],[-9*k,2.8],[-9*k,4.8],[-14*k,4.8]],1.72,.05,KS.dark);m.sidePlate([[-14*k,2.8],[-9*k,2.8],[-9*k,4.8],[-14*k,4.8]],-1.72,-.05,KS.dark);
    for(const s of [-1,1]){
        m.hull([[-15*k,1,4.4,5.6,.3],[-20*k,.8,4.6,5.4,.3]],KS.hull,s*1.4);
        m.sidePlate([[-17*k,5.4],[-20*k,5.4],[-21*k,8.6],[-19*k,8.6]],s*1.4-.12,.24,KS.hullDark);
        m.sidePlate([[-19*k,7.2],[-20.6*k,7.2],[-20.9*k,8.2],[-19.4*k,8.2]],s*1.4+s*.13,s*.04,KS.band);
    }
    if(jet)for(const y of [-.8,.8])m.rod([13,y,4.2],[19,y,4.2],.18,.18,KS.metal,6);
    return m.faces;
};
// Strategic bombers: a long, deep fuselage under a big wing carrying four engines, a dorsal turret, a forked tail.
// Early: straight wing, engines under it. Advanced: swept wing, engines paired in twin pods, two turrets.
kc.strategic=({jet=false}={})=>{
    const m=fleetBuilder();
    m.hull([[23,.8,4.4,5.4,.2],[19,4,3.2,8,1],[12,5.6,2.6,9.2,1.4],[-12,5.6,2.6,9.2,1.4],[-17,4,3.6,8.6,1.1],[-20,2.6,4.6,8,.7]],KS.hull);
    kCanopy(m,{x0:20,x1:14.5,z:7.6,w:3.4,h:2.2});
    m.sidePlate([[-6,2.7],[6,2.7],[6,3.2],[-6,3.2]],0,0,KS.dark);
    m.hull([[6,3.6,2.4,2.8,.3],[-8,3.6,2.4,2.8,.3]],KS.dark);                               // bomb bay doors
    const W=jet?[[6,2.8],[-8,24],[-12,24],[-8,2.8]]:[[5,2.8],[4,24],[-2,24],[-3,2.8]];
    slab(m,W,8.4,.9,KS.hullDark);slab(m,mirrorY(W),8.4,.9,KS.hullDark);
    for(const s of [-1,1]){
        if(!jet)for(const y of [8.5,16.5])kEngine(m,{x0:9,x1:-4,y:s*y,z:7.2,r:1.9});
        else for(const dy of [-1.6,1.6])kEngine(m,{x0:5-(10+dy)*.7,x1:-9-(10+dy)*.7,y:s*(10+dy),z:7.1,r:1.6});
        m.sidePlate(jet?[[-9,8.5],[-11,8.5],[-11,9.3],[-9,9.3]]:[[-1,8.5],[3,8.5],[3,9.3],[-1,9.3]],s*23,s*.05,KS.band);
        m.sidePlate([[-16,8],[-20.5,8],[-22,13.4],[-19,13.4]],s*2-.15,.3,KS.hullDark);
        m.sidePlate([[-19,11.4],[-21.2,11.4],[-21.6,12.6],[-19.6,12.6]],s*2+s*.16,s*.04,KS.band);
    }
    kBall(m,[4,0,9.6],1.6);guns(m,{p:[4,0,10],target:[60,0,12],len:3.6,offsets:[[-.4,0],[.4,0]],color:KS.metal,tip:KS.dark});
    if(jet){kBall(m,[-12,0,9],1.4);guns(m,{p:[-12,0,9.4],target:[-60,0,12],len:3.2,offsets:[[-.35,0],[.35,0]],color:KS.metal,tip:KS.dark})}
    greeble(m,{x0:-10,x1:10,y0:-2.5,y1:2.5,z:9.2,count:12,seed:jet?12:11,colors:[KS.metal,KS.hullDark,KS.dark]});
    return m.faces;
};
// Light transports: a troop body with big open side doors. Early: two engines on dorsal pylons and a short forked
// tail. Advanced: longer, with forward-swept wings carrying the engines at the tips and a chin gun.
kc.light=({jet=false}={})=>{
    const m=fleetBuilder(),k=jet?1.25:1;
    m.hull([[13*k,.6,3.6,4.4,.2],[10*k,3.6,2.4,6.6,.9],[6*k,5.4,1.6,8,1.4],[-7*k,5.4,1.6,8,1.4],[-10*k,4,2.4,7.4,1.2]],KS.hull);
    kCanopy(m,{x0:10.6*k,x1:7*k,z:6.2,w:2.8,h:1.8});
    for(const s of [-1,1]){
        m.sidePlate([[-5*k,2.4],[3*k,2.4],[3*k,7],[-5*k,7]],s*2.72,s*.06,KS.dark);
        m.sidePlate([[-4.5*k,2.8],[2.5*k,2.8],[2.5*k,6.6],[-4.5*k,6.6]],s*2.78,s*.04,KS.void);
        kBand(m,-9*k,-6*k,s*2.5,6.6,7.3,s);
        if(!jet){
            m.box(-1,s*3.2,8,2,1,1.8,KS.hullDark,.2);
            kEngine(m,{x0:4,x1:-6,y:s*4.4,z:9.6,r:1.5});
            m.hull([[-10,1,5,6.6,.3],[-14,.8,5.2,6.4,.3]],KS.hull,s*1.6);
            m.sidePlate([[-12,6.4],[-14,6.4],[-15,9.4],[-13.2,9.4]],s*1.6-.12,.24,KS.hullDark);
        }else{
            slab(m,s>0?[[0,2.6],[3,12],[-.5,12],[-6,2.6]]:mirrorY([[0,2.6],[3,12],[-.5,12],[-6,2.6]]),6.4,.6,KS.hullDark);
            kEngine(m,{x0:6,x1:-6,y:s*12.6,z:6.7,r:1.5});
            m.hull([[-12,1,5,6.6,.3],[-17,.8,5.2,6.4,.3]],KS.hull,s*1.8);
            m.sidePlate([[-15,6.4],[-17,6.4],[-18,9.8],[-16.2,9.8]],s*1.8-.12,.24,KS.hullDark);
        }
    }
    greeble(m,{x0:-6*k,x1:4*k,y0:-1.8,y1:1.8,z:8,count:8,seed:jet?6:7,colors:[KS.metal,KS.hullDark]});
    if(jet){kBall(m,[10,0,2.2],1);guns(m,{p:[10,0,2.2],target:[60,0,-8],len:2.6,offsets:[[0,0]],color:KS.metal,tip:KS.dark})}
    return m.faces;
};
// Heavy transports: a long armoured spine with a beaked cab, outrigger wings carrying the engines, and clamp arms
// that grip a tank slung underneath. Early: four engines, one tank. Advanced: six engines, two tanks.
kc.heavy=({jet=false,cargo=[]}={})=>{
    const m=fleetBuilder(),L=jet?34:22,Z=13.5;
    m.hull([[L+6,.8,Z+.6,Z+1.4,.2],[L+3,3.6,Z-.6,Z+3.4,.9],[L-2,4.6,Z-1,Z+3.8,1.2],[-L+2,4.6,Z-1,Z+3.8,1.2],[-L,3.4,Z-.4,Z+3,.9]],KS.hull);
    kCanopy(m,{x0:L+3.6,x1:L,z:Z+2.4,w:3,h:1.8});
    greeble(m,{x0:-L+3,x1:L-3,y0:-1.6,y1:1.6,z:Z+3.8,count:jet?26:16,seed:jet?21:20,colors:[KS.metal,KS.hullDark,KS.dark]});
    for(let x=-L+4;x<L-2;x+=8)for(const s of [-1,1])kBand(m,x,x+1.2,s*2.3,Z,Z+2.8,s);
    const pylons=jet?[-L+7,0,L-7]:[-L+7,L-7];
    for(const x of pylons)for(const s of [-1,1]){
        slab(m,s>0?[[x+2,2.2],[x+1.4,13],[x-1.8,13],[x-2.4,2.2]]:mirrorY([[x+2,2.2],[x+1.4,13],[x-1.8,13],[x-2.4,2.2]]),Z+1,.8,KS.hullDark);
        kEngine(m,{x0:x+6,x1:x-6,y:s*14,z:Z+1.4,r:2});
    }
    const tanks=jet?[-15.5,15.5]:[0];
    for(const tx of tanks)for(const s of [-1,1])for(const x of [tx-8,tx+8]){
        m.box(x,s*5,Z-2.4,1.6,7,1.2,KS.dark,.2);                       // clamp arm out from the spine
        m.box(x,s*9,Z-8,1.4,1.2,7,KS.metal,.15);                       // arm down the tank's flank
        m.box(x,s*8.6,4.2,2.2,1,1.6,KS.dark,.2);                       // grip pad
    }
    for(const f of cargo)m.faces.push(f);
    return m.faces;
};

// ===================== Veyran Directorate · Dominion =====================
const vy={};
// A dark ribbed panel: a flat quad (corners a,b,c,d in order) with thickness, a grey frame and parallel ribs.
function vPanel(m,[a,b,c,d],{t=.25,ribs=4,glow=true}={}){
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];
    let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=Math.hypot(...n);n=n.map(x=>x/l*t);
    const q=[a,b,c,d];m.loft([q,q.map(p=>p.map((x,i)=>x+n[i]))],VS.panel);
    const mid=p=>p.map((x,i)=>x+n[i]*.5);
    for(let i=0;i<4;i++)m.rod(mid(q[i]),mid(q[(i+1)%4]),.24,.24,VS.rib,6);
    for(let k=1;k<=ribs;k++){const f=k/(ribs+1),p=a.map((x,i)=>x+(d[i]-x)*f),r=b.map((x,i)=>x+(c[i]-x)*f);m.rod(mid(p),mid(r),.12,.12,VS.rib,4)}
    if(glow){const p=mid(d),r=mid(c);m.rod(p,r,.2,.2,VS.glow,6)}   // repulsor strip along the lower edge
}
// A hanging panel pair: top edge along the hull flank at height zt from x1 (front) to x2, splayed down and out.
function vLegs(m,{x1,x2,yt,zt,out,drop,rake=1.5,ribs=4}){
    for(const s of [-1,1]){
        const q=[[x1,s*yt,zt],[x2,s*yt,zt],[x2-rake,s*(yt+out),zt-drop],[x1-rake*.6,s*(yt+out),zt-drop]];
        vPanel(m,s>0?q:[q[1],q[0],q[3],q[2]],{ribs});
    }
}
// The faceted wedge hull: an arrowhead in plan, flat-topped, with a layered top plate and a dark centre trench.
function vWedge(m,{x0,x1,w,zb,zt,top=true,trench=true}){
    const L=x0-x1;
    m.hull([[x0,.6,zb+(zt-zb)*.45,zb+(zt-zb)*.6,.15],[x0-L*.25,w*.38,zb+.2,zt-.3,.4],[x0-L*.7,w*.86,zb,zt,.6],[x1+.8,w,zb,zt,.6],[x1,w*.9,zb+.4,zt-.4,.5]],VS.hull);
    if(top)m.hull([[x0-L*.22,w*.2,zt-.2,zt+.4,.15],[x1+1.6,w*.72,zt-.2,zt+.4,.3]],VS.hullLight);
    if(trench)m.box((x0+x1)/2-L*.05,0,zt+.38,L*.5,.6,.08,VS.dark,.02);
    for(const y of [-w*.3,0,w*.3])m.endPlate([[y-w*.09,zb+(zt-zb)*.3],[y+w*.09,zb+(zt-zb)*.3],[y+w*.09,zt-(zt-zb)*.25],[y-w*.09,zt-(zt-zb)*.25]],x1,-.05,VS.glow);
}
// A stepped command tower with a viewport slit on each step.
function vTower(m,{x,steps}){
    let z=steps[0][2];
    for(const [l,w,,h] of steps){m.box(x,0,z,l,w,h,VS.hullLight,.2);m.endPlate([[-w*.32,z+h*.35],[w*.32,z+h*.35],[w*.32,z+h*.65],[-w*.32,z+h*.65]],x+l/2,.04,VS.glass);z+=h}
}

// Hover gunship: a broad faceted wedge on four dark panels splayed down like legs, a stepped command tower aft,
// a ventral twin heavy cannon under the nose and cannon on the front panel tips. Plan: arrowhead with four
// feathered panels; profile: a low wedge standing on its panels.
vy.gunship=({target=DEFAULT_TARGET,firing=false}={})=>{
    const m=fleetBuilder();
    vWedge(m,{x0:20,x1:-13,w:16,zb:4.4,zt:9});
    vTower(m,{x:-6,steps:[[9,8,9.4,1.6],[6.5,5.4,0,1.5],[3.6,9.6,0,1.1]]});
    greeble(m,{x0:-11,x1:2,y0:-5,y1:5,z:9.4,count:12,seed:31,colors:[VS.hullDark,VS.dark]});
    vLegs(m,{x1:9,x2:2,yt:4.4,zt:6.2,out:6,drop:6.4});
    vLegs(m,{x1:-3,x2:-11,yt:7.4,zt:6.2,out:6,drop:6.4,rake:2});
    m.rod([8,0,4.6],[8,0,3],1.6,1.4,VS.hullDark,8);                                    // ventral turret housing
    for(const s of [-1,1])m.sidePlate([[-9,7],[-4,7],[-4,7.6],[-9,7.6]],s*7.6,s*.05,VS.mark);
    const muzzles=[...guns(m,{p:[8,0,2.8],target,len:6,offsets:[[-.55,0],[.55,0]],r:.3,color:VS.dark,tip:VS.hullDark,firing,flash:VS.boltHot}),
        ...[-1,1].flatMap(s=>guns(m,{p:[7.8,s*10.4,.4],target,len:3.6,offsets:[[0,0]],r:.22,color:VS.dark,tip:VS.hullDark,firing,flash:VS.boltHot}))];
    // dorsal twin turret, trained forward
    m.rod([4,0,9.4],[4,0,10.6],1.4,1.2,VS.hullDark,8);for(const y of [-.4,.4])m.rod([4.4,y,10.1],[10,y,10.1],.2,.2,VS.dark,6);
    m.faces.muzzles=muzzles;
    return m.faces;
};
// Interceptors: a small dart wedge with a faceted glass nose and two panels splayed down. Advanced: longer,
// sharper, the panels raked forward into daggers.
vy.interceptor=({jet=false}={})=>{
    const m=fleetBuilder();
    if(!jet){
        vWedge(m,{x0:9,x1:-6,w:5,zb:4,zt:6.4,trench:false});
        m.hull([[7.6,.5,5.4,5.8,.1],[4.4,2.2,5.6,7.4,.5],[1.4,2.4,5.6,7.4,.5]],VS.glass);
        vLegs(m,{x1:3,x2:-5.5,yt:2.2,zt:5.4,out:7.6,drop:3.4,rake:1,ribs:3});
        for(const y of [-.8,.8])m.rod([6,y,4.2],[11,y,4.2],.16,.16,VS.dark,6);
    }else{
        vWedge(m,{x0:14,x1:-7,w:5,zb:4,zt:6.4,trench:false});
        m.hull([[11.8,.5,5.4,5.8,.1],[8,2.2,5.6,7.4,.5],[4.6,2.4,5.6,7.4,.5]],VS.glass);
        vLegs(m,{x1:2,x2:-6.8,yt:2.2,zt:5.4,out:9,drop:3.2,rake:-4.5,ribs:3});
        for(const y of [-.8,.8])m.rod([10,y,4.2],[16,y,4.2],.16,.16,VS.dark,6);
    }
    return m.faces;
};
// Tactical bombers: two decks. A wedge on top for the crew, a long hexagonal bomb hull slung beneath it on pylons,
// short panels splayed from the upper hull. Profile: two stacked hulls. Advanced: twin bomb hulls, four panels.
vy.tactical=({jet=false}={})=>{
    const m=fleetBuilder(),k=jet?1.15:1;
    vWedge(m,{x0:12*k,x1:-9*k,w:jet?8:7,zb:7.6,zt:10.4});
    m.hull([[9.6*k,.5,9.2,9.6,.1],[6.6*k,2.6,9.4,11.2,.5],[4*k,2.8,9.4,11.2,.5]],VS.glass);
    vTower(m,{x:-5*k,steps:[[5,4,10.6,1.2]]});
    for(const y of jet?[-2.4,2.4]:[0]){
        m.rod([10*k,y,3.6],[-10*k,y,3.6],2,2,VS.hullDark,6);m.rod([10.4*k,y,3.6],[10*k,y,3.6],1.2,1.2,VS.dark,6);
        m.endPlate([[y-.8,3],[y+.8,3],[y+.8,4.2],[y-.8,4.2]],-10*k,-.05,VS.glow);
        for(const x of [5*k,-5*k])m.box(x,y,5.4,1.4,1,2.4,VS.dark,.1);                 // pylons
        for(let x=7*k;x>-8*k;x-=3*k)m.box(x,y,5.5,.4,2.6,.1,VS.void,.02);              // bay frames
    }
    vLegs(m,{x1:3*k,x2:-4*k,yt:3.2,zt:8.6,out:6,drop:4,rake:1,ribs:3});
    if(jet)vLegs(m,{x1:-5,x2:-10,yt:3.6,zt:8.6,out:5,drop:3.6,rake:1,ribs:2});
    return m.faces;
};
// Strategic bombers: a large triangular hull (the arrowhead at its purest) with a stepped tower at the stern and
// big panels standing down as fins at the trailing corners, a ventral bay. Advanced: larger, four panels.
vy.strategic=({jet=false}={})=>{
    const m=fleetBuilder(),k=jet?1.2:1;
    vWedge(m,{x0:24*k,x1:-16*k,w:26*k,zb:4.6,zt:9.4});
    vTower(m,{x:-10*k,steps:[[10,9,9.8,1.8],[7,6,0,1.8],[4,12,0,1.2]]});
    greeble(m,{x0:-14*k,x1:6*k,y0:-7*k,y1:7*k,z:9.8,count:jet?30:22,seed:jet?41:40,colors:[VS.hullDark,VS.dark,VS.hullLight]});
    m.hull([[6*k,6,4.3,4.6,.3],[-10*k,6,4.3,4.6,.3]],VS.void);                      // ventral bay
    vLegs(m,{x1:-8*k,x2:-15*k,yt:11*k,zt:6.4,out:3,drop:6.4,rake:1,ribs:3});
    if(jet){vLegs(m,{x1:8,x2:1,yt:6,zt:6.4,out:3,drop:6,rake:1,ribs:2});m.hull([[14,4,9.6,11.4,.4],[-14,14,9.6,11.4,.5]],VS.hullLight)}   // raised terrace
    for(const s of [-1,1])m.sidePlate([[-4*k,7.4],[2*k,7.4],[2*k,8],[-4*k,8]],s*8.6*k,s*.05,VS.mark);
    return m.faces;
};
// Light transports: a wedge-nosed troop box with a lowered boarding ramp under the nose, a row of viewports, two
// panels folded down on the flanks, a raked dorsal fin panel and a small tower. Advanced: longer, four panels.
vy.light=({jet=false}={})=>{
    const m=fleetBuilder(),k=jet?1.3:1;
    m.hull([[13*k,.6,4,4.8,.2],[8*k,5,2.4,7.6,.6],[-8*k,6,2,8.4,.6],[-10*k,5.4,2.4,8,.5]],VS.hull);
    m.hull([[6*k,3,8.2,8.8,.3],[-8*k,4.6,8.2,8.8,.3]],VS.hullLight);
    vTower(m,{x:-5*k,steps:[[4,3.6,8.8,1.2]]});
    m.hull([[11.4*k,.4,5.6,6,.1],[8.6*k,3,5.8,7.2,.5]],VS.glass);
    for(const s of [-1,1])for(let x=5*k;x>-7*k;x-=2)m.sidePlate([[x-.6,5.6],[x+.6,5.6],[x+.6,6.4],[x-.6,6.4]],s*3,s*.05,VS.glass);
    m.mount([9*k,0,2.6],0,.35,()=>m.box(-3,0,-.3,6,3.6,.3,VS.hullDark,.1));         // ramp lowered under the nose
    vLegs(m,{x1:3*k,x2:-3*k,yt:2.8,zt:6,out:5,drop:6,ribs:3});
    if(jet)vLegs(m,{x1:-5*k,x2:-9*k,yt:2.9,zt:6,out:4.4,drop:5.6,ribs:2});
    vPanel(m,[[1*k,-.12,8.8],[-7*k,-.12,8.8],[-10*k,-.12,16*k],[-4*k,-.12,16*k]],{ribs:3,glow:false});   // raked dorsal fin
    for(const s of [-1,1])m.endPlate([[s*1.4-.5,3.2],[s*1.4+.5,3.2],[s*1.4+.5,7],[s*1.4-.5,7]],-10*k,-.05,VS.glow);
    return m.faces;
};
// Heavy transports: two long wedge hulls side by side joined by girders over an open bay, a stepped tower, the tank clamped in
// the open bay between and below them, panels standing down outside as legs. Early: one tank, four panels. Advanced: two tanks,
// six panels.
vy.heavy=({jet=false,cargo=[]}={})=>{
    const m=fleetBuilder(),L=jet?34:23,Y=12.6;
    for(const s of [-1,1]){   // the two hulls: vWedge builds on the centreline, so shift its faces out to +-Y
        const n0=m.faces.length;vWedge(m,{x0:L+4,x1:-L,w:5.4,zb:10,zt:15.4,top:false,trench:false});
        for(const f of m.faces.slice(n0))f.vertices=f.vertices.map(([x,y,z])=>[x,y+s*Y,z]);
    }
    for(const x of jet?[L-3,8,-8,-L+3]:[L-3,-L+3])m.box(x,0,15,4,2*Y,1.8,VS.hullLight,.3);   // cross girders; the bay stays open
    m.box(0,0,15.6,2*L-4,2.4,1.2,VS.hullDark,.2);                                        // centre spine over the bay
    vWedge(m,{x0:L+8,x1:L-6,w:10,zb:14,zt:17.4,top:false,trench:false});              // forward bridge nose
    m.hull([[L+6.6,.4,15.8,16.2,.1],[L+2,4,15.8,17.6,.4]],VS.glass);
    vTower(m,{x:L-14,steps:[[7,7,16.2,1.6],[4.6,4.6,0,1.4]]});
    for(const tx of jet?[-15.5,15.5]:[0])for(const x of [tx-7,tx+7])for(const s of [-1,1]){m.box(x,s*7.4,10,1.4,1.4,5.4,VS.dark,.1);m.box(x,s*8.6,4.4,2,1.2,1.4,VS.hullDark,.1)}   // clamps
    for(const sy of [-Y,Y])greeble(m,{x0:-L+3,x1:L-6,y0:sy-1.8,y1:sy+1.8,z:15.4,count:jet?34:22,seed:jet?51:50,colors:[VS.hullDark,VS.dark]});
    const legs=jet?[[L-6,L-14],[-4,-12],[-L+8,-L+1]]:[[L-6,L-14],[-L+8,-L+1]];
    for(const [x1,x2] of legs)vLegs(m,{x1,x2,yt:Y+2.7,zt:12.4,out:4.6,drop:11,rake:1.2,ribs:4});
    for(const s of [-1,1])m.sidePlate([[-6,13.6],[6,13.6],[6,14.4],[-6,14.4]],s*(Y+2.72),s*.05,VS.mark);
    for(const f of cargo)m.faces.push(f);
    return m.faces;
}

// The game's aircraft roster (balance.aircraft): type, in-game name, role key, jet flag.
const AIR_ROWS=[
    ['fighter','Kestrel interceptor','interceptor',false],['jetFighter','Kite jet interceptor','interceptor',true],
    ['bomber','Shrike tactical bomber','tactical',false],['jetBomber','Merlin jet bomber','tactical',true],
    ['heavyBomber','Albatross strategic bomber','strategic',false],['jetHeavyBomber','Condor jet strategic bomber','strategic',true],
    ['transport','Swift light transport','light',false],['jetTransport','Swallow jet transport','light',true],
    ['airlifter','Pelican heavy transport','heavy',false],['jetAirlifter','Stork jet heavy transport','heavy',true]
];
