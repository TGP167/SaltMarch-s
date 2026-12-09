'use strict';
// The tracked armour family: Light, Medium and Heavy Tank Chassis drawn from installed components.
// One source for every view: miniature() in models.js draws it on the map, in research cards and in Unit Classes,
// and concept-art/realistic/export-concept-tank.cjs exports the same faces for the Blender renders.
// Model space: x forward, y starboard, z up, ground z=0. The light hull is about 21 units long, the medium 23, the
// heavy 24.5; all three are drawn at the same 1.1 scale, so their size difference is real proportion.
// design: {base:'light'|'medium'|'heavy', turret:'none'|'lightTurret'|'mediumTurret'|'heavyTurret'|'mineFlail'|'thermobaric',
//          gun:'none'|'standard'|'cannon', kit:'none'|'secondary', armor:'none'|'armor'|'compositeArmor',
//          engine:'none'|'engine'|'suspension'}
// rig: {stage (2 = recoil), swivel (turret yaw, radians), muzzles (filled with weapon axes)}.
// Faces painted in the hull green carry camo:true; the rasteriser lays the three-colour camouflage over them.
// Which units draw this family: every tracked-hull tank (older saves may omit the hull: light) and the tracked launcher.
const trackedHulls=['light','medium','heavy'];
const armourChassisModel=(type,design)=>type==='tank'&&trackedHulls.includes(design.base??'light')||type==='trackgun'&&trackedHulls.includes(design.base);
const chassisPalettes=[
    {green:'#687461',edge:'#788473',shade:'#4f594c',cloth:'#444940'},
    {green:'#837c6b',edge:'#938873',shade:'#605c51',cloth:'#47463f'}
].map(side=>({steel:'#56605e',rubber:'#313935',gasket:'#303934',lens:'#607576',tan:'#777c62',lamp:'#c5ba96',
    tire:'#3e453d',grease:'#484e45',...side}));
// Shared drawing kit: every hull, turret and mount in the family is built from these few primitives.
function chassisKit(C){
    const faces=[];
    // ref keeps the drawn position, so the camouflage stays painted on when a part recoils, elevates or swivels.
    const face=(vertices,color)=>faces.push(color===C.green?{vertices,color,camo:true,ref:vertices}:{vertices,color});
    function loft(rings,color){
        const last=rings.length-1,count=rings[0].length;
        face(rings[0].slice().reverse(),color);
        for(let j=0;j<last;j++)for(let i=0;i<count;i++){const k=(i+1)%count;face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color)}
        face(rings[last],color);
    }
    function plate(x,y,z,l,w,cut){const a=l/2,b=w/2;
        return [[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b]].map(([i,j])=>[x+i,y+j,z])}
    const box=(x,y,z,l,w,h,color,cut=.06)=>loft([plate(x,y,z,l,w,cut),plate(x,y,z+h,l,w,cut)],color);
    function rod(a,b,r,t,color,n=12){
        const v=b.map((c,i)=>c-a[i]),len=Math.hypot(...v),u=v.map(c=>c/len);
        const h=Math.hypot(u[0],u[1]),p=h?[-u[1]/h,u[0]/h,0]:[1,0,0];
        const q=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]];
        loft([a,b].map((c,j)=>Array.from({length:n},(_,i)=>c.map((k,d)=>k+(j?t:r)*(p[d]*Math.cos(i*2*Math.PI/n)+q[d]*Math.sin(i*2*Math.PI/n))))),color);
    }
    const sidePlate=(outline,y,t,color)=>loft([outline.map(([x,z])=>[x,y,z]),outline.map(([x,z])=>[x,y+t,z])],color);
    // A flat slab between two (x,z) points, thickness t along the outward normal, across y from y0 to y1.
    function slab([x0,z0],[x1,z1],t,y0,y1,color){
        const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),nx=dz/l*t,nz=-dx/l*t;
        const r=y=>[[x0,y,z0],[x1,y,z1],[x1+nx,y,z1+nz],[x0+nx,y,z0+nz]];loft([r(y0),r(y1)],color);
    }
    // Moves the faces drawn since index `from` (recoil, launcher elevation, turret swivel).
    const move=(from,f)=>{for(let i=from;i<faces.length;i++)faces[i].vertices=faces[i].vertices.map(f)};
    // A straight run of track between two (x,z) points on the inner line, thickness outward, width w across y, with shoes.
    function strip(y,w,[x0,z0],[x1,z1],t=.26){
        const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),nx=dz/l,nz=-dx/l,q=(x,z,o,yy)=>[x+nx*o,yy,z+nz*o];
        const r=(yy,a,b,o0,o1)=>[q(a[0],a[1],o0,yy),q(b[0],b[1],o0,yy),q(b[0],b[1],o1,yy),q(a[0],a[1],o1,yy)];
        loft([r(y-w/2,[x0,z0],[x1,z1],0,t),r(y+w/2,[x0,z0],[x1,z1],0,t)],C.rubber);
        for(let u=.25;u<l-.15;u+=.5){const a=[x0+dx*u/l,z0+dz*u/l],b=[x0+dx*(u+.24)/l,z0+dz*(u+.24)/l];loft([r(y-w/2,a,b,t,t+.1),r(y+w/2,a,b,t,t+.1)],C.gasket)}
    }
    function wheel(x,z,y,r,w,s){
        rod([x,y-w/2,z],[x,y+w/2,z],r,r,C.tire,20);
        rod([x,y+s*w/2,z],[x,y+s*(w/2+.06),z],r*.8,r*.76,C.green,20);
        rod([x,y+s*(w/2+.05),z],[x,y+s*(w/2+.11),z],r*.42,r*.38,C.edge,14);
        rod([x,y+s*(w/2+.1),z],[x,y+s*(w/2+.17),z],r*.16,r*.15,C.steel,8);
    }
    const sec=(x,zb,zt,wb,wm,wt)=>{const zm=zb+(zt-zb)*.42;return [[x,-wb/2,zb],[x,wb/2,zb],[x,wm/2,zm],[x,wt/2,zt],[x,-wt/2,zt],[x,-wm/2,zm]]};
    // Remote weapon station (the secondary gun): turntable, cradle, machine gun, ammo box, sight; base centre (x,y,z).
    function rws(x,y,z){
        rod([x,y,z],[x,y,z+.3],.75,.7,C.shade,12);
        box(x,y,z+.3,1.5,1.3,.55,C.green,.12);
        box(x+.4,y-.75,z+.4,.9,.45,.8,C.tan,.06);
        box(x+.5,y+.5,z+.85,.7,.5,.55,C.green,.08);box(x+.87,y+.5,z+1,.05,.34,.25,C.lens,.02);
        box(x+.6,y-.05,z+.85,1.6,.38,.42,C.gasket,.05);
        rod([x+1.4,y-.05,z+1.06],[x+3.6,y-.05,z+1.06],.09,.08,C.gasket,6);rod([x+3.1,y-.05,z+1.06],[x+3.65,y-.05,z+1.06],.13,.13,C.grease,6);
        return [[x+1.4,y-.05,z+1.06],[x+3.65,y-.05,z+1.06]];
    }
    return {C,faces,face,loft,plate,box,rod,sidePlate,slab,move,strip,wheel,sec,rws};
}
// Running gear: road wheels (dual tyres on the heavy hull), front idler, rear drive sprocket, return rollers, the belt.
function runningGear(K,g,mobility){
    const {C,box,rod,strip,wheel}=K;
    for(const s of [-1,1]){
        const y=s*g.y,w=g.w,[ix,iz,ir]=g.idler,[sx,sz,sr]=g.sprocket,[rx,rz,rr]=g.rollers;
        for(let i=0;i<g.n;i++){const x=g.x0-i*g.dx;
            if(g.dual)for(const d of [-1,1])wheel(x,g.zw,y+d*w*.22,g.r,w*.36,s);else wheel(x,g.zw,y,g.r,w*.82,s)}
        wheel(ix,iz,y,ir,w*.72,s);
        wheel(sx,sz,y,sr,w*.72,s);
        for(let i=0;i<12;i++){const a=i*Math.PI/6;box(sx+Math.cos(a)*g.teeth,y,sz+Math.sin(a)*g.teeth-.1,.24,w*.6,.2,C.grease,.03)}
        for(const x of rx)wheel(x,rz,y,rr,w*.5,s);
        const loop=g.loop;
        for(let i=0;i<loop.length;i++)strip(y,w,loop[i],loop[(i+1)%loop.length]);
        // Improved suspension: hydraulic dampers on the end stations and bump stops, visible under the skirts.
        if(mobility==='suspension'){const {xs,y:dy,dz}=g.dampers;for(const x of xs){
            rod([x+.2,s*dy,1.5+dz],[x+1.05,s*dy,2.2+dz],.17,.17,C.grease,8);rod([x+.2,s*dy,1.5+dz],[x+.55,s*dy,1.78+dz],.24,.24,C.steel,8);
            box(x+1.05,s*dy,2.05+dz,.5,.3,.25,C.steel,.04);
        }}
    }
}
// Light Tank Chassis (Leopard 1 layout with a modern armour pass). Its look is approved: change it only on request.
function lightChassisFaces(side,design={},rig={}){
    const K=chassisKit(chassisPalettes[side?1:0]),{C,faces,loft,box,rod,sidePlate,slab}=K;
    const turret=design.turret||'none',armor=design.armor||'none',mobility=design.engine||'none';
    const armored=armor!=='none',composite=armor==='compositeArmor';
    // ---- Running gear: seven road wheels, front idler, rear drive sprocket, return rollers, the belt.
    runningGear(K,{y:4.15,w:2.1,n:7,x0:6.4,dx:2.15,zw:1.24,r:1,idler:[8.55,2.05,.82],sprocket:[-7.75,2.1,.92],teeth:.98,
        rollers:[[4.2,0,-4.2],2.85,.26],loop:[[-6.8,.24],[6.6,.24],[8.3,1.05],[9.35,2.05],[8.6,2.9],[-7.6,3.05],[-8.7,2.4],[-8.6,1.5],[-7.8,.75]],
        dampers:{xs:[6.4,4.25,-4.5,-6.65],y:5.42,dz:0}},mobility);
    // ---- Hull: lower hull between the tracks, upper hull over them with a shallow glacis, raised engine deck.
    sidePlate([[-9.6,1.4],[8.4,1.4],[10.2,2.7],[10.2,3.4],[-9.8,3.4],[-9.8,1.8]],-2.95,5.9,C.shade);
    sidePlate([[-10,3.4],[10,3.4],[10.45,3.75],[6.4,4.45],[-10,4.45]],-5.3,10.6,C.green);
    sidePlate([[10,3.42],[10.45,3.75],[10.3,3.8],[9.85,3.47]],-5.25,10.5,C.edge);
    sidePlate([[-10.15,4.4],[-3.6,4.4],[-3.9,4.85],[-10.15,4.85]],-3.4,6.8,C.green);
    for(const x of [-5.2,-7.4]){box(x,0,4.84,1.8,5.6,.08,C.green,.25);box(x+.75,0,4.9,.12,4.6,.06,C.shade,.01)}
    for(const y of [-1.7,1.7]){box(-9.2,y,4.84,1.6,2.2,.06,C.shade,.1);for(let x=-9.85;x<=-8.55;x+=.3)box(x,y,4.89,.12,2,.06,C.gasket,.01)}
    for(const y of [-1,1])for(let x=-9.95;x<=-9.1;x+=.3)sidePlate([[x,3.7],[x+.14,3.7],[x+.14,4.3],[x,4.3]],y*5.3,y*.05,C.gasket);
    // Engine upgrade: a raised intake over the deck and twin exhaust stacks at the rear corners of the deck.
    if(mobility==='engine'){
        box(-6.3,0,4.92,2.6,3.6,.42,C.shade,.12);for(let x=-7.35;x<=-5.3;x+=.34)box(x,0,5.34,.14,3.2,.06,C.gasket,.01);
        for(const y of [-3,3]){rod([-9.6,y,4.85],[-9.6,y,5.9],.32,.3,C.steel,10);rod([-9.6,y,5.9],[-9.6,y,5.95],.22,.22,C.gasket,10)}
    }
    for(const s of [-1,1]){
        if(armored){
            // Armour skirts: six bolted blocks over the upper track, a sloped nose block, a rubber flap below.
            const t=composite?.62:.42;
            for(let i=0;i<6;i++){const x0=-9.5+i*3.05,x1=x0+2.97;
                sidePlate([[x0,2.1],[x1,2.1],[x1,3.45],[x0,3.45]],s*5.3,s*t,C.green);
                sidePlate([[x0+.1,3.3],[x1-.1,3.3],[x1-.1,3.42],[x0+.1,3.42]],s*(5.3+t),s*.03,C.edge);
                for(const x of [x0+.35,x1-.35])box(x,s*(5.32+t),2.4,.16,.05,.16,C.steel,.02);
            }
            sidePlate([[8.85,2.1],[9.3,2.1],[10.15,2.85],[10.15,3.45],[8.85,3.45]],s*5.3,s*t,C.green);
            sidePlate([[-9.5,1.88],[8.8,1.88],[8.8,2.12],[-9.5,2.12]],s*5.45,s*.08,C.gasket);
        }else{
            // Bare hull: thin steel side skirts along the fender line.
            sidePlate([[-9.5,2.5],[9.4,2.5],[10.1,3.1],[10.1,3.45],[-9.5,3.45]],s*5.3,s*.12,C.shade);
            for(let x=-8;x<9;x+=3.4)box(x,s*5.44,3.2,.14,.04,.14,C.steel,.02);
        }
        box(10.15,s*3.9,3.55,.4,.7,.42,C.lamp,.08);box(9.95,s*3.9,3.45,.35,.95,.1,C.gasket,.04);
        box(10.3,s*2.2,2.5,.45,.45,.45,C.steel,.08);
        box(9.7,s*4.2,2.75,.12,1.6,.7,C.gasket,.02);                                              // mudflaps
    }
    // Composite armour: a bolted add-on wedge on the lower nose.
    if(composite){slab([10.25,2.55],[10.7,3.55],.35,-4.7,4.7,C.green);for(const y of [-3.6,-1.2,1.2,3.6])box(10.62,y,3.05,.08,.18,.18,C.steel,.02)}
    box(5.6,-2.5,4.46,1.4,1.3,.16,C.edge,.3);for(const y of [-2.9,-2.5,-2.1])box(6.25,y,4.58,.2,.3,.2,C.lens,.03);
    rod([-10.15,-1.6,3.65],[-10.15,1.6,3.65],.1,.1,C.steel,6);for(const y of [-1.6,1.6])rod([-10.15,y,3.65],[-10.15,y*.8,3.05],.1,.1,C.steel,6);
    if(turret!=='thermobaric')for(const y of [-3.6,-2.8,2.8,3.6]){box(-10.25,y,3.5,.5,.7,1,C.tan,.08);box(-10.5,y,4.4,.1,.3,.12,C.steel,.02)}
    if(turret!=='mineFlail')for(const y of [-2.4,-1.2,1.2,2.4]){box(8.35,y,4.0,1,1.05,.22,C.grease,.05);box(8.35,y,4.2,.6,.9,.1,C.gasket,.02)}
    const muzzles={};
    if(turret==='none'){
        // Bare chassis: the turret ring under a canvas cover.
        rod([.6,0,4.45],[.6,0,4.62],3.4,3.4,C.gasket,20);rod([.6,0,4.62],[.6,0,4.8],3.1,2.6,C.cloth,20);
    }
    if(turret==='lightTurret')lightTurretMount(K,design,rig,muzzles);
    if(turret==='mineFlail')flailMount(K,design,muzzles);
    if(turret==='thermobaric')launcherMount(K,design,muzzles);
    return finishChassis(K,muzzles,rig);
}
// The light turret, drawn on the light hull's ring (x .6, deck z 4.45); other hulls move it onto their own ring.
function lightTurretMount(K,design,rig,muzzles){
    const {C,faces,loft,box,rod,sidePlate,slab,move,sec,rws}=K,armored=(design.armor||'none')!=='none',composite=design.armor==='compositeArmor';
        const t0=faces.length;
        rod([.6,0,4.45],[.6,0,4.62],3.4,3.4,C.gasket,20);
        loft([sec(6.9,4.75,5.15,3.4,3.6,2.8),sec(5.7,4.55,6.2,5.4,6,4.4),sec(3.8,4.5,6.95,6.6,7.4,5.5),sec(0,4.5,7.3,7,7.8,5.9),sec(-3.2,4.65,7.3,6.6,7.4,5.7),sec(-5.4,5.3,6.95,5.8,6.2,5)],C.green);
        for(const y of [-3.05,3.05])rod([-3,y,6.2],[-5.6,y*.9,6.2],.07,.07,C.steel,5);
        rod([-5.6,-2.75,6.2],[-5.6,2.75,6.2],.07,.07,C.steel,5);
        for(const s of [-1,1]){box(-4.2,s*3.1,5.6,2.4,.12,.9,C.steel,.02);rod([-4.4,s*2.6,6.5],[-3,s*2.9,6.5],.32,.3,C.cloth,8)}
        box(6.85,0,4.95,.9,3,1.45,C.cloth,.35);
        box(7.5,0,4.85,1.6,2.8,1.75,C.green,.4);
        if(design.gun==='standard'){
            // The large-calibre gun: barrel, bore evacuator, muzzle. Recoil slides it back into the mantlet.
            const g0=faces.length,kick=rig.stage===2?1.6:0;
            rod([8.2,0,5.72],[18.6,0,5.72],.44,.38,C.steel,14);
            rod([11.8,0,5.72],[13.9,0,5.72],.64,.64,C.steel,14);rod([11.5,0,5.72],[11.8,0,5.72],.44,.64,C.steel,14);rod([13.9,0,5.72],[14.2,0,5.72],.64,.42,C.steel,14);
            rod([18.6,0,5.72],[19,0,5.72],.46,.46,C.steel,14);rod([19.01,0,5.72],[18.8,0,5.72],.28,.28,C.gasket,10);
            if(kick)move(g0,([x,y,z])=>[x-kick,y,z]);
            muzzles.primary=[[8.2-kick,0,5.72],[19-kick,0,5.72]];
        }else box(8.3,0,5.2,.12,1.6,1,C.gasket,.06);                                               // blanked gun port
        for(const s of [-1,1]){
            if(armored){
                // Turret add-on armour: cheek blocks beside the mantlet, bolted side modules, smoke launchers on the cheeks.
                const c=composite?.35:0;
                loft([[[6.2,s*1.75,4.55],[6.2,s*(3.15+c),4.55],[6.2,s*(3.15+c),6.3],[6.2,s*1.75,6.6]],[[2.8,s*1.75,4.5],[2.8,s*(3.95+c),4.5],[2.8,s*(3.95+c),6.75],[2.8,s*1.75,7.05]]],C.green);
                sidePlate([[-4,4.9],[2.6,4.9],[2.6,6.7],[-4,6.7]],s*3.75,s*(.4+c),C.green);
                for(const x of [-3.7,-1.5,.7])box(x,s*(4.17+c),6.45,.16,.05,.16,C.steel,.02);
                box(-.4,s*(4.2+c),6.75,1.5,.06,.08,C.edge,.01);
                box(3.4,s*(4.15+c),6.75,1.4,.6,.5,C.shade,.08);for(let i=0;i<3;i++)box(4.12,s*(3.95+c+i*.2),6.92,.06,.15,.15,C.gasket,.01);
            }else{
                // Unarmoured: the same slab cheeks and flat sides, thinner and without bolts. Without them the bare cast
                // body reads as a rounded hump; the approved look is the slab-sided one.
                loft([[[6.2,s*1.75,4.55],[6.2,s*2.9,4.55],[6.2,s*2.9,6.3],[6.2,s*1.75,6.6]],[[2.8,s*1.75,4.5],[2.8,s*3.7,4.5],[2.8,s*3.7,6.75],[2.8,s*1.75,7.05]]],C.green);
                sidePlate([[-4,4.9],[2.6,4.9],[2.6,6.7],[-4,6.7]],s*3.75,s*.2,C.green);
                box(-.4,s*3.96,6.75,1.5,.06,.08,C.edge,.01);
                box(3.4,s*3.9,6.75,1.4,.6,.5,C.shade,.08);for(let i=0;i<3;i++)box(4.12,s*(3.7+i*.2),6.92,.06,.15,.15,C.gasket,.01);
            }
            rod([2.6,s*2.9,7.1],[4.2,s*2.5,6.7],.06,.06,C.steel,5);                                 // grab rails
        }
        rod([-.9,1.45,7.28],[-.9,1.45,7.75],1.05,.95,C.green,14);rod([-.9,1.45,7.75],[-.9,1.45,7.9],.85,.72,C.edge,14);
        for(let i=0;i<6;i++){const a=i*Math.PI/3;box(-.9+Math.cos(a)*.98,1.45+Math.sin(a)*.98,7.42,.24,.24,.22,C.lens,.03)}
        box(-.6,-1.6,7.29,1.5,1.4,.16,C.edge,.3);box(2.4,-1.8,7.05,.9,.6,.4,C.shade,.08);
        rod([1.3,2.4,7.3],[1.3,2.4,8.5],.22,.2,C.steel,10);box(1.3,2.4,8.45,1,1,.85,C.green,.15);box(1.82,2.4,8.62,.06,.7,.45,C.lens,.02);
        rod([-3.6,1.9,7.25],[-3.75,1.9,13],.05,.035,C.gasket,5);rod([-3.6,-1.9,7.25],[-3.7,-1.9,10],.04,.03,C.gasket,5);
        if(design.kit==='secondary')muzzles.secondary=rws(-.2,-1.7,7.3);
        if(rig.swivel){
            // The turret, gun and roof weapon turn together about the turret ring.
            const c=Math.cos(rig.swivel),s=Math.sin(rig.swivel),turn=([x,y,z])=>[.6+(x-.6)*c-y*s,(x-.6)*s+y*c,z];
            move(t0,turn);
            for(const key of Object.keys(muzzles))muzzles[key]=muzzles[key].map(turn);
        }
}
// Mine-clearing role mount in light-hull coordinates: casemate, flail, dozer blade, lane markers.
function flailMount(K,design,muzzles){
    const {C,faces,loft,box,rod,sidePlate,slab,move,sec,rws}=K,armored=(design.armor||'none')!=='none',composite=design.armor==='compositeArmor';
        // Low armoured casemate in place of the turret: periscopes, hatch, antenna, the roof weapon station.
        loft([sec(6.6,4.45,4.9,5.2,5.4,4.2),sec(5.2,4.45,6.15,7.4,7.8,6.3),sec(-2.2,4.45,6.45,7.8,8.1,6.8),sec(-3.55,4.45,6.1,7.4,7.7,6.4)],C.green);
        for(const s of [-1,1]){
            if(armored){sidePlate([[-2,4.7],[4.6,4.7],[4.6,6],[-2,6]],s*3.95,s*(composite?.6:.36),C.green);
                for(const x of [-1.7,1.3,4.3])box(x,s*(composite?4.57:4.33),5.7,.16,.05,.16,C.steel,.02)}
            box(4.2,s*3.35,6.1,1.3,.6,.45,C.shade,.08);for(let i=0;i<3;i++)box(4.86,s*(3.15+i*.2),6.25,.06,.15,.15,C.gasket,.01);
        }
        for(const y of [-2.2,-1.4,-.6,.6,1.4])box(5.55,y,6.02,.22,.34,.2,C.lens,.03);
        box(-.6,1.8,6.42,1.6,1.5,.16,C.edge,.3);box(2,1.9,6.4,.9,.6,.4,C.shade,.08);
        rod([-1.8,2.6,6.4],[-1.95,2.6,12],.05,.035,C.gasket,5);
        if(design.kit==='secondary')muzzles.secondary=rws(.6,-1.6,6.45);
        // Flail arms pivot on the hull sides and carry the rotor ahead of the nose; rams lift them.
        const rx=16,rz=2.3,arm=[9.2,4.15];
        for(const s of [-1,1]){
            const y=s*5.15;box(9.2,y,3.6,1.4,.5,1.1,C.shade,.08);
            slab([arm[0],arm[1]],[rx,rz+.25],.7,y-.25,y+.25,C.green);
            rod([arm[0]+.3,y,arm[1]+.35],[arm[0]+.3,y+s*.45,arm[1]+.35],.36,.36,C.steel,10);
            rod([6.8,s*4.6,4.5],[12.4,s*4.95,3.75],.14,.14,C.steel,8);rod([6.8,s*4.6,4.5],[9.4,s*4.78,4.1],.22,.22,C.grease,8);
            rod([rx,y,rz],[rx,y+s*.5,rz],.55,.55,C.shade,12);
        }
        box(rx-.6,5.15,rz-.7,1.4,.55,1.6,C.shade,.1);
        rod([rx,-5,rz],[rx,5,rz],.42,.42,C.steel,14);
        for(let k=-4.6;k<=4.61;k+=.92)rod([rx,k,rz],[rx,k+.08,rz],.62,.62,C.grease,10);
        // Chains hang to the ground at rest, swinging slightly; a striker on each end.
        for(let k=-4.75,i=0;k<=4.76;k+=.46,i++){const sw=((i*7)%5-2)*.12,e=[rx+sw,k,.32];
            rod([rx,k,rz-.4],e,.06,.06,C.gasket,5);box(e[0],k,.1,.26,.26,.26,C.grease,.05)}
        slab([rx-1.6,3.35],[rx+.2,3.4],.14,-5.05,5.05,C.green);slab([rx+.2,3.4],[rx+1.3,2.7],.14,-5.05,5.05,C.green);
        // Dozer blade on short push arms under the nose, raised for travel.
        const bl=[[11.6,.7],[11.35,1.4],[11.25,2.05],[11.4,2.65],[11.75,3.05]];
        for(let i=0;i<bl.length-1;i++)slab(bl[i],bl[i+1],-.16,-5.4,5.4,C.green);
        slab([11.55,.62],[11.85,.62],.12,-5.4,5.4,C.steel);
        for(const s of [-1,1]){box(10.65,s*3.6,1.6,1.4,.4,.45,C.shade,.06);rod([9.9,s*2.6,2.6],[11.1,s*2.6,2.1],.13,.13,C.steel,8)}
        // Lane-marking pole racks at the rear corners.
        for(const s of [-1,1]){box(-10.35,s*4.65,3.4,.7,1.1,.9,C.shade,.08);for(let i=0;i<3;i++)rod([-10.35,s*(4.3+i*.35),4.3],[-10.35,s*(4.3+i*.35),6.2],.05,.05,C.lamp,5)}
}
// Thermobaric role mount in light-hull coordinates: turntable, 24-tube box, rams, rear jacks.
function launcherMount(K,design,muzzles,{jacks=true}={}){
    const {C,faces,loft,box,rod,sidePlate,slab,move,sec,rws}=K,armored=(design.armor||'none')!=='none',composite=design.armor==='compositeArmor';
        // Turntable carrying a 24-tube launcher box, pivoted at the rear and raised by two rams; rangefinder box.
        rod([.2,0,4.45],[.2,0,4.62],3.4,3.4,C.gasket,20);
        loft([sec(4.6,4.6,5.2,5,5.2,4.4),sec(3.4,4.6,5.8,6.6,6.8,6),sec(-4.4,4.6,5.8,6.6,6.8,6),sec(-5.2,4.75,5.6,6,6.2,5.6)],C.green);
        for(const s of [-1,1])sidePlate([[-5,5.6],[-2.6,5.6],[-3.6,7.1],[-4.8,7.1]],s*3.1,s*.35,C.shade);
        box(3,2.4,5.75,1.2,1,.75,C.green,.1);box(3.62,2.4,5.95,.05,.6,.35,C.lens,.02);
        const p0=faces.length,px=-4.2,pz=6.6,a=16*Math.PI/180;
        rod([px,-3.2,pz],[px,3.2,pz],.38,.38,C.steel,12);
        box(.5,0,6.1,9.8,5.4,2.9,C.green,.12);
        for(const s of [-1,1]){
            sidePlate([[-4.1,6.3],[5.1,6.3],[5.1,8.8],[-4.1,8.8]],s*2.7,s*(composite?.3:.12),C.edge);
            for(const x of [-2.4,-.2,2,4.1])box(x,s*(composite?3.04:2.86),6.3,.18,.12,2.5,C.shade,.02);
            box(.4,s*2.83,8.85,.5,.06,.1,C.steel,.01);
        }
        for(let i=0;i<4;i++)for(let j=0;j<6;j++){const y=-2.25+j*.9,z=6.48+i*.62;
            rod([5.38,y,z],[5.46,y,z],.32,.32,C.steel,12);rod([5.47,y,z],[5.3,y,z],.24,.24,C.rubber,10)}
        for(const x of [-3.4,-.4,2.6])box(x,0,9.0,.3,5.2,.08,C.shade,.02);
        for(const s of [-1,1])for(const x of [-3.8,4.8])box(x,s*2.4,9.0,.3,.3,.25,C.steel,.03);
        const lift=([x,y,z])=>{const u=x-px,w=z-pz;return [px+u*Math.cos(a)-w*Math.sin(a),y,pz+u*Math.sin(a)+w*Math.cos(a)]};
        move(p0,lift);
        muzzles.primary=[lift([0,0,7.4]),lift([5.4,0,7.4])];                                      // salvo launch axis
        for(const s of [-1,1]){rod([2.6,s*2.2,5.7],[2.85,s*2.2,8.6],.22,.22,C.grease,8);rod([2.6,s*2.2,5.7],[2.7,s*2.2,6.9],.3,.3,C.steel,8)}
        // Rear stabiliser jacks, lowered onto foot pads.
        if(jacks)for(const s of [-1,1]){box(-10.25,s*3.2,3.1,.7,.9,1.3,C.shade,.08);rod([-10.25,s*3.2,3.2],[-10.25,s*3.2,.35],.2,.2,C.steel,10);rod([-10.25,s*3.2,4.1],[-10.25,s*3.2,2.4],.3,.3,C.grease,10);rod([-10.25,s*3.2,.06],[-10.25,s*3.2,.3],.6,.6,C.shade,12)}
}
// Drawn 10% over model size: the low modern light hull then covers the map area the older light tank did.
function finishChassis(K,muzzles,rig){
    const grow=([x,y,z])=>[x*1.1,y*1.1,z*1.1];
    for(const f of K.faces)f.vertices=f.vertices.map(grow);
    if(rig.muzzles)for(const [key,axis] of Object.entries(muzzles))rig.muzzles[key]=axis.map(grow);
    return K.faces;
}
// ---- Medium and Heavy Tank Chassis. Same kit, palette, camouflage, wheels and track as the light hull; each has its
// own hull lines, skirts, deck and rear. Turrets sit on a ring at `ring` [x, deck z]; the light and medium turrets fit
// either bigger hull as the mechanics allow. Role mounts (medium: launcher, heavy: flail) are the light mounts refitted to
// the hull's length, beam and deck height, so they meet its nose, sides and rear.
const hullSpecs={
    medium:{ring:[.2,4.75],fit:{kx:1.11,dx:.1,ky:1.066,kz:1.067}},
    heavy:{ring:[-.4,5],fit:{kx:1.198,dx:-.02,ky:1.151,kz:1.124}}
};
function armourChassisFaces(side,design={},rig={}){
    if(design.base==='medium'||design.base==='heavy')return heavierChassisFaces(side,design,rig);
    return lightChassisFaces(side,design,rig);
}
function heavierChassisFaces(side,design,rig){
    const K=chassisKit(chassisPalettes[side?1:0]),{C,faces,box,rod,sidePlate,slab,move}=K;
    const heavy=design.base==='heavy',spec=hullSpecs[design.base];
    const turret=design.turret||'none',armor=design.armor||'none',mobility=design.engine||'none';
    const armored=armor!=='none',composite=armor==='compositeArmor';
    if(heavy)heavyHull(K,turret,armored,composite,mobility);else mediumHull(K,turret,armored,composite,mobility);
    const muzzles={},[rx,rz]=spec.ring;
    if(['none','lightTurret','mediumTurret','heavyTurret'].includes(turret)){
        // The hull's own turret ring; bare, it is covered with canvas.
        const r=heavy?4.1:3.75;
        rod([rx,0,rz-.05],[rx,0,rz+.14],r,r,C.gasket,20);
        if(turret==='none')rod([rx,0,rz+.14],[rx,0,rz+.34],r-.3,r-.85,C.cloth,20);
    }
    if(turret==='lightTurret'){
        // The light turret on an adapter collar, moved from the light ring onto this hull's ring.
        const t0=faces.length,local={};
        lightTurretMount(K,design,rig,local);
        const shift=([x,y,z])=>[x+rx-.6,y,z+rz-4.45];
        move(t0,shift);for(const [k,a] of Object.entries(local))muzzles[k]=a.map(shift);
    }
    if(turret==='mediumTurret'||turret==='heavyTurret'){
        const t0=faces.length,local={};
        (turret==='heavyTurret'?heavyTurret:mediumTurret)(K,design,rig,local);
        const c=Math.cos(rig.swivel||0),s=Math.sin(rig.swivel||0),place=([x,y,z])=>[rx+x*c-y*s,x*s+y*c,rz+z];
        move(t0,place);for(const [k,a] of Object.entries(local))muzzles[k]=a.map(place);
    }
    if(turret==='mineFlail'||turret==='thermobaric'){
        const t0=faces.length,local={},{kx,dx,ky,kz}=spec.fit;
        (turret==='mineFlail'?flailMount:launcherMount)(K,design,local);
        // Parts ahead of the light nose (flail arms, rotor, blade) keep most of their reach instead of stretching,
        // so a longer hull does not push the rotor out of the model frame.
        const nose=10.45*kx+dx,fit=([x,y,z])=>[x>10.45?nose+(x-10.45)*.75:x*kx+dx,y*ky,z*kz];
        move(t0,fit);for(const [k,a] of Object.entries(local))muzzles[k]=a.map(fit);
    }
    return finishChassis(K,muzzles,rig);
}
// Shared hull fittings: headlights in guards, tow hooks, front mudflaps at the nose x; tow cable on the side.
function hullLamps(K,nose,z,lampY,hookY,flapX,flapY,flapZ){
    const {C,box}=K;
    for(const s of [-1,1]){
        box(nose-.3,s*lampY,z+.1,.4,.75,.42,C.lamp,.08);box(nose-.5,s*lampY,z,.35,1,.1,C.gasket,.04);
        box(nose-.15,s*hookY,z-1.05,.45,.5,.45,C.steel,.08);
        box(flapX,s*flapY,flapZ,.12,1.8,.75,C.gasket,.02);
    }
}
function mediumHull(K,turret,armored,composite,mobility){
    const {C,box,rod,sidePlate,slab}=K;
    runningGear(K,{y:4.45,w:2.25,n:7,x0:7.2,dx:2.4,zw:1.32,r:1.08,idler:[9.55,2.2,.88],sprocket:[-8.9,2.25,.98],teeth:1.04,
        rollers:[[5.4,1.8,-1.8,-5.4],3.06,.27],loop:[[-7.7,.24],[7.5,.24],[9.3,1.12],[10.5,2.2],[9.7,3.36],[-8.8,3.4],[-10,2.6],[-9.95,1.6],[-8.9,.82]],
        dampers:{xs:[7.2,4.8,-4.8,-7.2],y:5.78,dz:.1}},mobility);
    // Hull: lower hull between the tracks, a long shallow glacis over a short lower plate, flat sponsons over the tracks.
    sidePlate([[-10.7,1.5],[9.3,1.5],[11.3,2.95],[11.3,3.65],[-10.9,3.65],[-10.9,1.95]],-3.2,6.4,C.shade);
    sidePlate([[-11,3.65],[11.2,3.65],[11.7,4],[7.3,4.75],[-11,4.75]],-5.65,11.3,C.green);
    sidePlate([[11.2,3.67],[11.7,4],[11.55,4.05],[11.05,3.72]],-5.6,11.2,C.edge);
    // Driver's hatch on the right of the glacis with three periscopes; the bow gunner's hatch was deleted on this hull.
    box(6.7,-2.3,4.74,1.6,1.5,.16,C.edge,.3);for(const y of [-2.75,-2.3,-1.85])box(7.5,y,4.76,.22,.32,.2,C.lens,.03);
    // Raised engine deck: three grilles with long slats, a vertical step to the turret, a rear overhang.
    sidePlate([[-11.15,4.7],[-3.3,4.7],[-3.6,5.2],[-11.15,5.2]],-3.9,7.8,C.green);
    for(const x of [-5.1,-7.3,-9.5]){box(x,0,5.19,1.9,6.7,.07,C.gasket,.2);for(let y=-2.75;y<=2.76;y+=.5)box(x,y,5.25,1.6,.14,.06,C.steel,.01)}
    for(const s of [-1,1]){
        box(-11.25,s*2.45,3.85,.3,2.3,.8,C.gasket,.04);for(let z=3.95;z<4.6;z+=.2)box(-11.4,s*2.45,z,.08,2.2,.08,C.steel,.01);
        // Stowage bins on the fenders beside the engine deck.
        box(-6.4,s*4.65,4.74,5.4,1.7,.72,C.green,.1);box(-6.4,s*4.65,5.46,5.2,1.5,.06,C.edge,.05);
        for(const x of [-8.6,-4.2])box(x,s*5.5,5.0,.3,.06,.2,C.steel,.02);
    }
    // Engine upgrade: a raised armoured intake on the deck and exhaust deflector hoods over the rear louvres.
    if(mobility==='engine'){
        box(-7.3,0,5.24,3.4,3.2,.45,C.shade,.12);for(let x=-8.7;x<=-5.9;x+=.35)box(x,0,5.69,.14,2.8,.06,C.gasket,.01);
        for(const s of [-1,1])slab([-11.3,4.75],[-12,4.2],.16,s*1.2,s*3.7,C.steel);
    }
    for(const s of [-1,1]){
        if(armored){
            // Armour skirts: thick bolted blocks over the front half, lighter ones aft, a sloped nose block.
            for(let i=0;i<6;i++){const x0=-10.4+i*3.3,x1=x0+3.2,t=i>=3?(composite?.8:.56):(composite?.5:.34);
                sidePlate([[x0,2.25],[x1,2.25],[x1,3.72],[x0,3.72]],s*5.65,s*t,C.green);
                sidePlate([[x0+.1,3.56],[x1-.1,3.56],[x1-.1,3.7],[x0+.1,3.7]],s*(5.65+t),s*.03,C.edge);
                for(const x of [x0+.35,x1-.35])for(const z of [2.55,3.35])box(x,s*(5.67+t),z,.16,.05,.16,C.steel,.02);
            }
            sidePlate([[9.4,2.25],[9.9,2.25],[11,3.05],[11,3.72],[9.4,3.72]],s*5.65,s*(composite?.8:.56),C.green);
            sidePlate([[-10.4,2.02],[9.3,2.02],[9.3,2.27],[-10.4,2.27]],s*5.8,s*.08,C.gasket);
        }else{
            // Bare hull: a steel skirt with two heavier panels over the front road wheels.
            sidePlate([[-10.5,2.6],[10.1,2.6],[10.9,3.25],[10.9,3.72],[-10.5,3.72]],s*5.65,s*.12,C.shade);
            for(const x0 of [3.6,6.75])sidePlate([[x0,2.4],[x0+3.05,2.4],[x0+3.05,3.72],[x0,3.72]],s*5.77,s*.24,C.green);
            for(let x=-9;x<3;x+=3.2)box(x,s*5.79,3.3,.14,.04,.14,C.steel,.02);
        }
        rod([-10.4,s*5.72,4.1],[3,s*5.72,4.1],.09,.09,C.gasket,6);                                // tow cable
    }
    hullLamps(K,11.5,3.95,4.25,2.4,10.65,4.5,2.9);
    if(composite){
        // Composite armour: bolted add-on plates over the glacis and a wedge on the lower nose.
        for(const [y0,y1] of [[-5.3,-3.3],[-1.2,5.3]])slab([11.5,4.08],[8.2,4.62],.3,y0,y1,C.green);
        slab([11.4,2.9],[11.85,3.95],.35,-5,5,C.green);for(const y of [-3.8,-1.3,1.3,3.8])box(11.8,y,3.4,.08,.18,.18,C.steel,.02);
    }
    // Rear: stowage box and two jerry cans; the launcher's rear jacks take their place.
    if(turret!=='thermobaric'){box(-11.45,0,3.75,.8,3.6,.95,C.green,.1);for(const y of [-4,4]){box(-11.3,y,3.7,.5,.7,1,C.tan,.08)}}
    if(turret!=='mineFlail')for(const y of [-3.4,3.4])box(9.6,y,4.35,1.6,.9,.3,C.grease,.05);                // spare track
}
function heavyHull(K,turret,armored,composite,mobility){
    const {C,box,rod,sidePlate,slab}=K;
    runningGear(K,{y:4.85,w:2.55,n:7,x0:7.8,dx:2.6,zw:1.36,r:1.12,dual:true,idler:[10.15,2.3,.92],sprocket:[-9.75,2.4,1.02],teeth:1.08,
        rollers:[[5.2,0,-5.2],3.25,.3],loop:[[-8.3,.24],[8.1,.24],[9.95,1.15],[11.15,2.3],[10.25,3.56],[-9.7,3.6],[-10.95,2.75],[-10.9,1.7],[-9.8,.85]],
        dampers:{xs:[7.8,5.2,-5.2,-7.8],y:6.32,dz:.15}},mobility);
    // Hull: deep lower hull, wide upper hull, a flat-faced glacis with a built-in second armour layer either side of
    // the centreline driver's station.
    sidePlate([[-11.5,1.6],[9.9,1.6],[12.1,3.05],[12.1,3.85],[-11.9,3.85],[-11.9,2.05]],-3.5,7,C.shade);
    sidePlate([[-12,3.85],[12.1,3.85],[12.5,4.25],[8.2,5],[-12,5]],-6.1,12.2,C.green);
    sidePlate([[12.1,3.87],[12.5,4.25],[12.35,4.3],[11.95,3.92]],-6.05,12.1,C.edge);
    for(const [y0,y1] of [[-5.95,-1.15],[1.15,5.95]]){slab([12.2,4.35],[8.6,5],.34,y0,y1,C.green);
        for(const y of [y0+.6,y1-.6])box(10.5,y,4.98,.16,.16,.1,C.steel,.02)}
    slab([12.25,3.1],[12.6,4.2],.28,-5.6,5.6,C.edge);                                              // nose armour edge
    box(8.05,0,4.99,1.5,1.7,.16,C.edge,.3);for(const y of [-.55,0,.55])box(8.9,y,4.93,.22,.36,.22,C.lens,.03);
    // Flat engine deck: two large mesh grilles, transverse cooling louvres at the back, a big rear exhaust grille,
    // the auxiliary power unit on the left rear fender.
    sidePlate([[-12.15,4.95],[-3.4,4.95],[-3.4,5.4],[-12.15,5.4]],-4.6,9.2,C.green);
    for(const y of [-2.1,2.1]){box(-6.7,y,5.39,4.6,3.5,.06,C.gasket,.15);for(let x=-8.7;x<=-4.7;x+=.45)box(x,y,5.45,.14,3.2,.05,C.steel,.01)}
    for(let x=-11.85;x<=-10.4;x+=.3)box(x,0,5.42,.14,8,.06,C.gasket,.01);
    box(-12.25,0,3.95,.25,5.4,1.15,C.gasket,.04);for(let z=4.05;z<5;z+=.24)box(-12.4,0,z,.12,5.2,.1,C.steel,.01);
    box(-9.4,-5.1,5,2.6,1.4,.9,C.green,.1);for(let x=-10.4;x<=-8.4;x+=.4)box(x,-5.82,5.3,.12,.05,.5,C.gasket,.01);
    box(-9.4,5.1,5,2.6,1.4,.7,C.green,.1);box(-9.4,5.1,5.7,2.4,1.2,.06,C.edge,.05);                // stowage bin
    // Engine upgrade: an armoured intake housing on the deck and an exhaust deflector across the rear grille.
    if(mobility==='engine'){
        box(-6.7,0,5.45,2.6,7.6,.5,C.shade,.12);for(let y=-3.4;y<=3.41;y+=.4)box(-6.7,y,5.95,2.3,.14,.06,C.gasket,.01);
        slab([-12.3,5.15],[-13,4.5],.18,-2.9,2.9,C.steel);
    }
    for(const s of [-1,1]){
        if(armored){
            // Layered skirts: a base plate under bolted armour blocks, the front three carrying a grid of add-on bricks.
            const t=composite?.75:.5;
            sidePlate([[-11.4,2.2],[10.6,2.2],[11.6,3],[11.6,3.88],[-11.4,3.88]],s*6.1,s*.16,C.shade);
            for(let i=0;i<7;i++){const x0=-11.3+i*3.15,x1=x0+3.05;
                sidePlate([[x0,2.25],[x1,2.25],[x1,3.86],[x0,3.86]],s*6.26,s*t,C.green);
                sidePlate([[x0+.1,3.7],[x1-.1,3.7],[x1-.1,3.84],[x0+.1,3.84]],s*(6.26+t),s*.03,C.edge);
                if(i>=4)for(const x of [x0+.8,x1-.8])for(const z of [2.7,3.4])box(x,s*(6.3+t),z-.3,1.3,.22,.6,C.green,.06);
                else for(const x of [x0+.35,x1-.35])box(x,s*(6.28+t),3.0,.16,.05,.16,C.steel,.02);
            }
            sidePlate([[10.75,2.25],[11,2.25],[11.8,3],[11.8,3.86],[10.75,3.86]],s*6.26,s*t,C.green);
        }else{
            // Bare hull: a thick base skirt, heavier still over the front three stations.
            sidePlate([[-11.4,2.4],[10.6,2.4],[11.6,3.15],[11.6,3.88],[-11.4,3.88]],s*6.1,s*.2,C.shade);
            for(let i=0;i<3;i++){const x0=2.4+i*2.95;sidePlate([[x0,2.25],[x0+2.85,2.25],[x0+2.85,3.88],[x0,3.88]],s*6.3,s*.4,C.green);
                for(const x of [x0+.35,x0+2.5])box(x,s*6.72,3.0,.16,.05,.16,C.steel,.02)}
            for(let x=-10;x<2;x+=3)box(x,s*6.32,3.2,.14,.04,.14,C.steel,.02);
        }
        sidePlate([[-11.4,2],[10.6,2],[10.6,2.25],[-11.4,2.25]],s*6.2,s*.08,C.gasket);
        rod([-11,s*6.12,4.35],[4,s*6.12,4.35],.1,.1,C.gasket,6);                                // tow cable
    }
    hullLamps(K,12.35,4.25,4.6,2.6,11.2,4.85,3.0);
    if(composite){
        // Composite armour: a third layer on the glacis cheeks and a heavy wedge on the lower nose.
        for(const [y0,y1] of [[-5.8,-1.6],[1.6,5.8]]){slab([12.45,4.5],[9.6,5],.3,y0,y1,C.green);for(const y of [y0+.5,y1-.5])box(12,y,4.86,.14,.14,.1,C.steel,.02)}
        slab([12.4,2.95],[12.9,4.1],.4,-5.4,5.4,C.green);
    }
    if(turret!=='thermobaric')for(const y of [-4.6,-3.8,3.8,4.6])box(-12.35,y,3.6,.5,.7,1,C.tan,.08);  // jerry cans
}
// Standard tank gun (same calibre on every turret): barrel, bore evacuator, muzzle; recoil slides it back.
function standardGun(K,x0,z,rig,muzzles){
    const {C,faces,rod,move}=K,g0=faces.length,kick=rig.stage===2?1.6:0,end=x0+10.8;
    rod([x0,0,z],[end,0,z],.46,.4,C.steel,14);
    rod([x0+3.8,0,z],[x0+6,0,z],.66,.66,C.steel,14);rod([x0+3.5,0,z],[x0+3.8,0,z],.46,.66,C.steel,14);rod([x0+6,0,z],[x0+6.3,0,z],.66,.44,C.steel,14);
    rod([end,0,z],[end+.4,0,z],.48,.48,C.steel,14);rod([end+.41,0,z],[end+.2,0,z],.3,.3,C.gasket,10);
    if(kick)move(g0,([x,y,zz])=>[x-kick,y,zz]);
    muzzles.primary=[[x0-kick,0,z],[end+.4-kick,0,z]];
}
// Slab-turret cross-section: flat vertical sides, a small chamfer to a flat roof. The medium and heavy turrets are
// built from these, the same slab-sided language as the approved light turret (never lofted ovals or humps).
const slabSec=(x,zb,zt,w,ch=.22)=>[[x,-w,zb],[x,w,zb],[x,w,zt-ch],[x,w-ch,zt],[x,-w+ch,zt],[x,-w,zt-ch]];
// A vertical prism from a plan-view outline (x,y pairs), z0 to z1: wedge cheeks and add-on armour blocks.
const prism=(K,outline,z0,z1,color)=>K.loft([outline.map(([x,y])=>[x,y,z0]),outline.map(([x,y])=>[x,y,z1])],color);
// Medium turret (local: ring centre at the origin, z up from the deck): a flat-faced welded box, vertical slab sides,
// a bustle with stowage boxes and a basket. Appliqué adds spaced wedge plates on the front and bolted side modules;
// composite makes both thicker and longer.
function mediumTurret(K,design,rig,muzzles){
    const {C,box,rod,sidePlate,rws}=K,armored=(design.armor||'none')!=='none',composite=design.armor==='compositeArmor';
    rod([0,0,-.02],[0,0,.2],3.55,3.55,C.gasket,20);
    K.loft([slabSec(6.7,.35,2.45,3,.3),slabSec(6.1,.3,2.7,3.6),slabSec(-3.8,.25,2.8,3.75),slabSec(-4.4,.7,2.8,3.6),slabSec(-7.3,.9,2.6,3.2)],C.green);
    box(6.55,0,.6,.6,2.7,1.7,C.cloth,.3);box(6.95,0,.55,.9,2.4,1.95,C.green,.3);
    if(design.gun==='standard')standardGun(K,7.4,1.55,rig,muzzles);else box(7.42,0,1.05,.12,1.7,1,C.gasket,.06);
    const c=composite?.3:0;
    for(const s of [-1,1]){
        box(6.74,s*2.2,.9,.08,1.3,1.3,C.edge,.02);                                                 // front plate seam
        if(armored){
            prism(K,[[6.75,s*1.4],[composite?9.3:8.6,s*1.4],[6.75,s*(3.1+c)]],.4,2.45,C.green);
            for(const x of [7.1,7.7])box(x,s*1.5,1.4,.14,.05,.14,C.steel,.02);
            sidePlate([[-3.6,.5],[5.6,.5],[5.6,2.4],[-3.6,2.4]],s*3.75,s*(.32+c),C.green);
            for(const x of [-3.2,-.6,2,4.6])box(x,s*(4.09+c),2.15,.16,.05,.16,C.steel,.02);
        }
        const y=s*(armored?4.25+c:3.95);
        box(4.4,y,2.0,1.3,.55,.5,C.shade,.08);for(let i=0;i<4;i++)box(5.08,y-s*.18+s*i*.12,2.17,.06,.11,.15,C.gasket,.01);
        box(-5.8,s*3.7,1.15,2.6,.55,1.25,C.green,.08);box(-5.8,s*3.99,1.9,2.4,.04,.1,C.edge,.01);    // bustle boxes
        rod([-4.6,s*3.4,2.85],[-7.6,s*3.1,2.85],.07,.07,C.steel,5);rod([-7.6,s*3.1,2.55],[-7.6,s*3.1,2.85],.06,.06,C.steel,5);
    }
    rod([-7.6,-3.1,2.85],[-7.6,3.1,2.85],.07,.07,C.steel,5);
    rod([-5,-2.2,3.05],[-6.9,-2.2,3.05],.3,.3,C.cloth,8);box(-6,1.5,2.72,1.6,1.4,.6,C.tan,.1);
    // Roof: gunner's sight doghouse, commander's cupola and panoramic sight, loader's hatch, antennas.
    box(3.7,2.3,2.78,1.8,1.3,.65,C.green,.12);box(4.62,2.3,2.98,.06,.9,.4,C.lens,.02);
    rod([-1.4,1.9,2.78],[-1.4,1.9,3.18],1.02,.92,C.green,14);rod([-1.4,1.9,3.18],[-1.4,1.9,3.3],.8,.68,C.edge,14);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;box(-1.4+Math.cos(a)*.95,1.9+Math.sin(a)*.95,2.92,.24,.24,.2,C.lens,.03)}
    rod([1,1.2,2.78],[1,1.2,3.85],.2,.2,C.steel,10);box(1,1.2,3.8,.9,.9,.75,C.green,.15);box(1.47,1.2,4,.05,.6,.35,C.lens,.02);
    box(-1.2,-1.9,2.79,1.6,1.5,.16,C.edge,.3);
    rod([-6.6,2.5,2.65],[-6.75,2.5,8.2],.05,.035,C.gasket,5);rod([-6.6,-2.5,2.65],[-6.7,-2.5,6],.04,.03,C.gasket,5);
    if(design.kit==='secondary')muzzles.secondary=rws(-3.4,-1.3,2.8);
}
// Heavy turret: wide and long, built-in arrowhead cheeks either side of a recessed mantlet, slab sides, a long bustle
// with blow-out panels and side bins, a commander's independent sight. Takes the standard gun or the heavy cannon.
// Appliqué adds a second cheek layer and bolted side modules; composite thickens both and armours the roof.
function heavyTurret(K,design,rig,muzzles){
    const {C,faces,box,rod,sidePlate,move,rws}=K,armored=(design.armor||'none')!=='none',composite=design.armor==='compositeArmor';
    rod([0,0,-.02],[0,0,.2],3.95,3.95,C.gasket,20);
    K.loft([slabSec(6.5,.35,2.45,3.4,.3),slabSec(5.4,.3,2.75,4.35),slabSec(-4.2,.25,2.8,4.5),slabSec(-4.9,.65,2.8,4.3),slabSec(-8.9,.85,2.6,3.9)],C.green);
    const c=composite?.3:0;
    for(const s of [-1,1]){
        prism(K,[[6.5,s*1.45],[9,s*1.45],[9,s*1.85],[6.5,s*3.4]],.35,2.5,C.green);
        if(armored){
            prism(K,[[9.05,s*1.9],[6.55,s*3.45],[6.7,s*(3.85+c)],[9.3,s*(2.2+c)]],.3,2.55,C.green);
            for(const x of [7.2,8.4])box(x,s*(2.85+c*.6-(x-7.2)*.55),2.56,.16,.16,.08,C.steel,.02);
            sidePlate([[-4.6,.45],[4.8,.45],[4.8,2.45],[-4.6,2.45]],s*4.5,s*(.4+c),C.green);
            for(const x of [-4.2,-1.4,1.4,4.2])box(x,s*(4.92+c),2.2,.16,.05,.16,C.steel,.02);
        }
        const y=s*(armored?5.05+c:4.65);
        box(3.2,y,1.95,1.4,.55,.5,C.shade,.08);for(let i=0;i<4;i++)box(3.92,y-s*.18+s*i*.12,2.12,.06,.11,.15,C.gasket,.01);
        box(-6.8,s*4.5,.95,3.6,.8,1.4,C.green,.1);box(-6.8,s*4.92,1.7,3.3,.05,.12,C.edge,.01);       // bustle bins
    }
    box(6.7,0,.5,1.6,2.7,1.9,C.shade,.2);box(7.3,0,.65,.6,2.1,1.6,C.green,.25);
    if(design.gun==='cannon'){
        // Heavy cannon: thermal sleeve bands, fume extractor, muzzle reference sensor; longer recoil.
        const g0=faces.length,kick=rig.stage===2?1.9:0,z=1.5;
        rod([7.6,0,z],[19.6,0,z],.56,.5,C.steel,14);
        for(const x of [9.3,11.5,16.6])rod([x,0,z],[x+.35,0,z],.62,.62,C.grease,14);
        rod([12.9,0,z],[15.3,0,z],.8,.8,C.steel,14);rod([12.6,0,z],[12.9,0,z],.56,.8,C.steel,14);rod([15.3,0,z],[15.6,0,z],.8,.53,C.steel,14);
        rod([19.6,0,z],[19.95,0,z],.58,.58,C.steel,14);rod([19.96,0,z],[19.75,0,z],.38,.38,C.gasket,10);
        box(19.2,0,z+.55,.5,.3,.35,C.steel,.04);
        if(kick)move(g0,([x,y,zz])=>[x-kick,y,zz]);
        muzzles.primary=[[7.6-kick,0,z],[19.95-kick,0,z]];
    }else if(design.gun==='standard')standardGun(K,7.6,1.5,rig,muzzles);
    else box(7.62,0,1,.12,1.8,1,C.gasket,.06);
    // Bustle roof: blow-out panels.
    for(const [x,z] of [[-6.1,2.76],[-7.8,2.67]])for(const y of [-2.5,0,2.5])box(x,y,z,1.5,2.3,.07,C.edge,.05);
    if(composite)for(const y of [-2.2,2.2])box(2.4,y,2.79,4.4,3.4,.2,C.green,.3);
    // Roof: gunner's primary sight doghouse, commander's independent sight, cupola and loader's hatch, sensor mast.
    box(3.6,-2.6,2.78,2,1.3,.75,C.green,.12);box(4.62,-2.6,3.02,.06,1,.45,C.lens,.02);
    rod([-2.2,2.7,2.8],[-2.2,2.7,3.8],.3,.3,C.steel,10);box(-2.2,2.7,3.75,1.4,1.1,.9,C.green,.15);box(-1.48,2.7,4,.06,.8,.5,C.lens,.02);
    rod([-3.6,1.2,2.8],[-3.6,1.2,3.17],1,.92,C.green,14);rod([-3.6,1.2,3.17],[-3.6,1.2,3.29],.8,.68,C.edge,14);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;box(-3.6+Math.cos(a)*.95,1.2+Math.sin(a)*.95,2.92,.24,.24,.2,C.lens,.03)}
    box(-3.2,-2.3,2.8,1.6,1.5,.16,C.edge,.3);
    rod([-5.2,0,2.8],[-5.2,0,3.7],.05,.05,C.steel,5);box(-5.2,0,3.7,.3,.3,.15,C.steel,.03);
    rod([-8.2,2.8,2.6],[-8.35,2.8,8.4],.05,.035,C.gasket,5);rod([-8.2,-2.8,2.6],[-8.3,-2.8,6.2],.04,.03,C.gasket,5);
    if(design.kit==='secondary')muzzles.secondary=rws(-.6,-2.2,2.8);
}
// Three-colour camouflage over the hull green, sampled per pixel at model-space positions: large blobs of dark
// green and earth brown over the base green (scale and splits match the Blender renders in concept-art/realistic).
const camoHash=(x,y,z)=>{let h=(x*374761393+y*668265263+z*1440662683)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296};
function camoNoise(x,y,z){
    let sum=0,amp=1,norm=0;
    for(let o=0;o<3;o++){
        const f=.16*(1<<o),X=x*f+o*17.3,Y=y*f+o*31.7,Z=z*f+o*5.9,ix=Math.floor(X),iy=Math.floor(Y),iz=Math.floor(Z);
        const s=t=>t*t*(3-2*t),u=s(X-ix),v=s(Y-iy),w=s(Z-iz),L=(a,b,t)=>a+(b-a)*t,h=(i,j,k)=>camoHash(ix+i,iy+j,iz+k);
        sum+=amp*L(L(L(h(0,0,0),h(1,0,0),u),L(h(0,1,0),h(1,1,0),u),v),L(L(h(0,0,1),h(1,0,1),u),L(h(0,1,1),h(1,1,1),u),v),w);
        norm+=amp;amp*=.45;
    }
    return sum/norm;
}
const camoTints=[[.6,.6,.6],[1,1,1],[.93,.74,.72]];
const camoTint=(x,y,z)=>{const n=camoNoise(x,y,z);return camoTints[n<.4?0:n<.62?1:2]};
