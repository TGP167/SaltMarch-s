'use strict';
// Concept redesign of the game's light tank with the secondary gun, for realistic rendering (render.py).
// Concept only: the game draws its tanks from models.js, which this file does not touch. Same palette and size class as
// the live light tank (about 20 model units long), reshaped for believable proportions:
//   - low tracks (2.8 high instead of 4.6) with small road wheels, a raised front sprocket, rear idler and a track belt;
//   - a hull with a long sloped glacis, fenders and short flush skirts, engine deck grilles and exhausts;
//   - a rounded cast turret with a mantlet, bustle basket, cupola, smoke dischargers and the secondary gun.
// Builder: ../fleet/voxel.js (faces {vertices,color}; x forward, y starboard, z up, ground z=0).
const LT={green:'#687461',edge:'#788473',shade:'#4f594c',steel:'#56605e',rubber:'#313935',gasket:'#303934',lens:'#607576',
    tan:'#777c62',lamp:'#c5ba96',tire:'#3e453d',grease:'#484e45',cloth:'#444940'};
function conceptLightTank({secondary=true}={}){
    const m=fleetBuilder(),{box,rod,loft,sidePlate,endPlate}=m,C=LT;
    // A straight strip of track between two (x,z) points, its thickness outward from the wheels, width w in y.
    function strip(y,w,[x0,z0],[x1,z1],t=.24,color=C.rubber){
        const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),nx=dz/l,nz=-dx/l;   // outward normal for a clockwise loop
        const q=(x,z,o,yy)=>[x+nx*o,yy,z+nz*o];
        const r=yy=>[q(x0,z0,0,yy),q(x1,z1,0,yy),q(x1,z1,t,yy),q(x0,z0,t,yy)];
        loft([r(y-w/2),r(y+w/2)],color);
        for(let u=.3;u<l-.2;u+=.62){const x=x0+dx*u/l,z=z0+dz*u/l;loft([[q(x-.12*dx/l,z-.12*dz/l,t,y-w/2),q(x+.12*dx/l,z+.12*dz/l,t,y-w/2),q(x+.12*dx/l,z+.12*dz/l,t+.1,y-w/2),q(x-.12*dx/l,z-.12*dz/l,t+.1,y-w/2)],
            [q(x-.12*dx/l,z-.12*dz/l,t,y+w/2),q(x+.12*dx/l,z+.12*dz/l,t,y+w/2),q(x+.12*dx/l,z+.12*dz/l,t+.1,y+w/2),q(x-.12*dx/l,z-.12*dz/l,t+.1,y+w/2)]],C.gasket)}
    }
    function wheel(x,z,y,r,w,s,hub=C.steel){
        rod([x,y-w/2,z],[x,y+w/2,z],r,r,C.tire,16);
        rod([x,y+s*w/2,z],[x,y+s*(w/2+.06),z],r*.78,r*.78,C.green,16);
        rod([x,y+s*(w/2+.05),z],[x,y+s*(w/2+.16),z],r*.32,r*.3,hub,10);
    }
    // ---- Running gear: six small road wheels, front drive sprocket, rear idler, two return rollers, the belt.
    for(const s of [-1,1]){
        const y=s*4.15,w=1.9;
        for(const x of [-6.6,-4.25,-1.9,.45,2.8,5.15])wheel(x,1.06,y,.82,w*.86,s);
        wheel(7.75,1.55,y,.95,w*.8,s,C.grease);
        for(let i=0;i<10;i++){const a=i*Math.PI/5;box(7.75+Math.cos(a)*1.02,y,1.55+Math.sin(a)*1.02-.1,.26,w*.7,.2,C.grease,.03)}
        wheel(-8.75,1.45,y,.85,w*.8,s);
        for(const x of [-3.1,2.2])wheel(x,2.42,y,.3,w*.6,s);
        const loop=[[-7.7,.24],[5.9,.24],[8.75,1.2],[8.3,2.55],[-8.9,2.35],[-9.65,1.05]];
        for(let i=0;i<loop.length;i++)strip(y,w,loop[i],loop[(i+1)%loop.length]);
    }
    // ---- Hull: lower hull between the tracks, the upper hull with its sloped glacis over the tracks, fenders.
    m.sidePlate([[-9.3,.95],[8.4,.95],[9.9,2.1],[9.9,2.95],[-9.6,2.95],[-9.6,1.6]],-3.05,6.1,C.shade);
    m.sidePlate([[-9.7,2.95],[9.7,2.95],[10.1,3.25],[5.2,4.5],[-8.9,4.5],[-9.7,3.85]],-5.05,10.1,C.green);
    m.sidePlate([[9.75,3.05],[10.05,3.25],[5.25,4.48],[5,4.48]],-4.6,9.2,C.edge);               // glacis top edge plate
    for(const s of [-1,1]){
        box(.1,s*5.12,2.86,19.9,.22,.14,C.edge,.03);                                              // fender lip
        const segs=[[-9,-5.2],[-5.15,-1.35],[-1.3,2.5],[2.55,6.35]];
        for(const [x0,x1] of segs){sidePlate([[x0,1.95],[x1,1.95],[x1,2.9],[x0,2.9]],s*5.05,s*.16,C.green);box(x1-.3,s*5.23,2.55,.14,.06,.14,C.steel,.02);box(x0+.3,s*5.23,2.55,.14,.06,.14,C.steel,.02)}
        sidePlate([[6.4,1.95],[7.6,1.95],[9.4,2.75],[9.4,2.9],[6.4,2.9]],s*5.05,s*.16,C.green);
        box(9.55,s*3.9,3.25,.45,.8,.5,C.lamp,.1);box(9.35,s*3.9,3.1,.4,1,.12,C.gasket,.04);         // headlights and guards
        box(9.95,s*2,1.85,.5,.5,.5,C.steel,.08);                                                  // tow hooks
        // tools on the fender top: a crowbar and a shovel, strapped
        rod([-6.6,s*4.6,3.1],[1.6,s*4.6,3.1],.09,.09,C.steel,6);rod([-5.8,s*4.25,3.12],[.4,s*4.25,3.12],.08,.08,C.tan,6);box(.75,s*4.25,3.05,.9,.55,.12,C.steel,.06);
        for(const x of [-4.8,-1.2])box(x,s*4.42,3.02,.18,.8,.2,C.cloth,.02);
        box(-6.6,s*3.95,4.42,2.6,1.3,.65,C.tan,.12);                                              // stowage bins
    }
    // engine deck: grilles and a raised access plate; exhausts on the rear plate
    box(-6.9,0,4.48,3.8,5.6,.12,C.shade,.1);
    for(let x=-8.5;x<=-5.3;x+=.46)box(x,0,4.6,.16,5,.08,C.gasket,.01);
    box(-3.4,0,4.48,1.6,6,.14,C.edge,.1);
    for(const y of [-2.4,2.4]){rod([-9.75,y,3.6],[-10.25,y,3.6],.32,.32,C.grease,10);rod([-10.24,y,3.6],[-10.3,y,3.6],.2,.2,C.gasket,8)}
    // driver's hatch and periscopes on the glacis top
    box(4.3,-2.2,4.48,1.6,1.6,.2,C.edge,.35);for(const y of [-2.7,-2.2,-1.7])box(5.1,y,4.6,.22,.34,.22,C.lens,.03);
    // ---- Turret: a rounded cast body lofted from rings (longer to the rear), on a ring, offset slightly aft.
    const turretStart=m.faces.length;
    const tx=.2;rod([tx,0,4.5],[tx,0,4.72],3.2,3.2,C.gasket,20);
    const ring=(z,f,b,ry,n=20)=>Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n,c=Math.cos(a);return [tx+(c>0?f:b)*c,ry*Math.sin(a),z]});
    loft([ring(4.7,3.5,4.1,3.2),ring(5.35,3.95,4.55,3.6),ring(6.1,3.75,4.45,3.45),ring(6.75,3.1,4,2.95),ring(7.05,2.4,3.4,2.35)],C.green);
    // bustle basket: frame rods, a tarp roll and boxes
    box(tx-4.9,0,5.45,1.6,5.6,.12,C.steel,.05);
    for(const y of [-2.7,2.7])rod([tx-4,y,5.5],[tx-5.7,y,5.5],.07,.07,C.steel,5);rod([tx-5.7,-2.7,5.5],[tx-5.7,2.7,5.5],.07,.07,C.steel,5);
    for(const y of [-2.7,0,2.7])rod([tx-5.7,y,5.5],[tx-5.7,y,6.3],.06,.06,C.steel,5);
    rod([tx-5,-2.4,6],[tx-5,2.4,6],.42,.42,C.cloth,10);box(tx-5.1,1.3,5.55,1.1,1.6,.7,C.tan,.1);
    // mantlet and gun: a rounded mantlet, barrel with bore evacuator and muzzle brake
    rod([tx+3.7,-1.25,5.7],[tx+3.7,1.25,5.7],1.05,1.05,C.green,16);
    box(tx+4.3,0,5,1.3,2.2,1.4,C.green,.45);
    rod([tx+4.6,0,5.72],[tx+15.5,0,5.72],.3,.26,C.steel,12);
    rod([tx+10.6,0,5.72],[tx+11.9,0,5.72],.44,.44,C.steel,12);
    rod([tx+15.3,0,5.72],[tx+16.3,0,5.72],.42,.42,C.grease,10);rod([tx+16.31,0,5.72],[tx+16.1,0,5.72],.2,.2,C.gasket,8);
    rod([tx+4.6,.9,5.95],[tx+5.6,.9,5.95],.09,.09,C.gasket,6);                                    // coaxial port
    // smoke dischargers on the cheeks
    for(const s of [-1,1])for(let i=0;i<3;i++){const p=[tx+2.4-i*.5,s*(3.15+i*.12),6.15];rod(p,[p[0]+.5,p[1]+s*.18,p[2]+.32],.17,.17,C.steel,8)}
    // commander's cupola with periscopes (left), loader's hatch (right)
    rod([tx-.8,-1.3,6.95],[tx-.8,-1.3,7.55],1.05,.95,C.green,14);rod([tx-.8,-1.3,7.55],[tx-.8,-1.3,7.75],.85,.7,C.edge,14);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;box(tx-.8+Math.cos(a)*.98,-1.3+Math.sin(a)*.98,7.15,.24,.24,.22,C.lens,.03)}
    box(tx-.6,1.2,6.98,1.4,1.3,.16,C.edge,.3);
    rod([tx-2.8,-2.1,6.8],[tx-2.9,-2.1,11.6],.05,.035,C.gasket,5);rod([tx-2.8,-2.1,6.7],[tx-2.8,-2.1,7],.16,.16,C.steel,8);
    // secondary gun: pintle on the right shoulder, receiver, feed box, barrel
    if(secondary){
        rod([tx+.4,2.2,6.9],[tx+.4,2.2,7.9],.1,.1,C.steel,6);
        box(tx+.6,2.2,7.85,1.7,.5,.5,C.gasket,.08);
        box(tx+.2,2.75,7.7,.8,.6,.6,C.tan,.06);
        rod([tx+1.4,2.2,8.1],[tx+4,2.2,8.1],.1,.09,C.gasket,6);rod([tx+3.3,2.2,8.1],[tx+4.05,2.2,8.1],.14,.14,C.grease,6);
        box(tx-.2,2.2,7.85,.4,.24,.5,C.gasket,.04);
    }
    // The turret is drawn at a base size, then scaled up about its ring so it dominates the hull as on a real tank
    // (wider 1.18x, taller 1.35x; the barrel keeps its length).
    for(let i=turretStart;i<m.faces.length;i++)m.faces[i].vertices=m.faces[i].vertices.map(([x,y,z])=>[x<tx+4.6?tx+(x-tx)*1.18:x+4.4*.18,y*1.18,4.5+(z-4.5)*1.35]);
    return m.faces;
}
