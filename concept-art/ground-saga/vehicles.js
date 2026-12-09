'use strict';
// Saga ground concepts (concept only; nothing here is loaded by the game). See GROUND_SAGA.md.
// The ground half of the two identities started in ../air-saga/aircraft.js, whose palettes and helpers this file
// reuses (KS, VS, kEngine, kCanopy, kBall, kBand, vPanel, vLegs, guns, sphere, greeble, moveFaces, slab, mirrorY):
//   Kestrel Compact "Corsair": machinery you can see. Hulls ride separate armoured drive units (track pods, big
//       wheel drums) joined to the body by exposed struts; big cylindrical engines with glowing exhausts on the
//       deck make a forked stern; beaked glacis with a framed canopy, often offset; ball turrets; off-white with
//       rust bands. Red bolts.
//   Veyran Directorate "Dominion": pure form on a stance. Blunt arrowhead hulls float on repulsors; dark ribbed
//       panels hang down and out to the ground like legs (the air fleet's signature), their angle and count set by
//       role; stepped hexagonal turrets; cold grey with black panels and one deep-red mark. Green bolts.
// Faces {vertices,color}; x forward, y starboard, z up, ground at z=0; one unit is about a quarter metre.

const aim=(p,a=0)=>[p[0]+100*Math.cos(a),p[1],p[2]+100*Math.sin(a)];

// ===================== Kestrel Compact · Corsair (ground) =====================
const kg={};
// An armoured track pod: dark tread body with wedge ends, road wheels showing below an off-white skirt, a rust band.
function kTrackPod(m,{x0,x1,y,w,h,plates=false}){
    const s=Math.sign(y)||1,o=y+s*w/2;
    m.hull([[x0,w*.8,h*.25,h*.7,.3],[x0-h*.45,w,0,h*.9,.35],[x1+h*.45,w,0,h*.9,.35],[x1,w*.8,h*.25,h*.7,.3]],KS.dark,y);
    const n=Math.max(3,Math.round((x0-x1-h)/(h*.62)));
    for(let i=0;i<n;i++){const x=x1+h*.55+i*(x0-x1-h*1.1)/(n-1);
        m.rod([x,o-s*.1,h*.36],[x,o+s*.22,h*.36],h*.27,h*.27,KS.metal,10);m.rod([x,o+s*.2,h*.36],[x,o+s*.3,h*.36],h*.1,h*.1,KS.dark,8)}
    m.hull([[x0-h*.25,w*.85,h*.55,h*.95,.25],[x0-h*.6,w+.5,h*.55,h+.3,.3],[x1+h*.5,w+.5,h*.55,h+.3,.3],[x1+h*.2,w*.85,h*.6,h*.95,.25]],KS.hull,y);
    m.sidePlate([[x0-h*.6-2.4,h*.62],[x0-h*.6-1.5,h*.62],[x0-h*.6-1.5,h+.2],[x0-h*.6-2.4,h+.2]],y+s*(w/2+.25),s*.05,KS.band);
    if(plates)for(let x=x1+h*.7;x<x0-h*.9;x+=3.4){
        m.sidePlate([[x,h*.6],[x+3,h*.6],[x+3,h+.15],[x,h+.15]],y+s*(w/2+.25),s*.32,KS.hullDark);
        m.box(x+.4,y+s*(w/2+.6),h+.05,.25,.12,.2,KS.metal,.02);m.box(x+2.6,y+s*(w/2+.6),h+.05,.25,.12,.2,KS.metal,.02);
    }
}
// A big wheel drum: dark tyre, off-white hub cap, metal axle boss.
function kDrum(m,{x,y,z,r,w}){
    const s=Math.sign(y)||1;
    m.rod([x,y-w/2,z],[x,y+w/2,z],r,r,KS.dark,16);
    m.rod([x,y+s*w/2,z],[x,y+s*(w/2+.12),z],r*.62,r*.62,KS.hull,14);
    m.rod([x,y+s*(w/2+.1),z],[x,y+s*(w/2+.3),z],r*.24,r*.24,KS.metal,10);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;m.box(x+Math.cos(a)*r*.98,y,z+Math.sin(a)*r*.98,.35,w*1.02,.35,KS.void,.02)}
}
const kStrut=(m,a,b,r=.42)=>{m.rod(a,b,r,r,KS.metal,8);m.box(b[0],b[1],b[2]-r,r*2.6,r*1.6,r*2,KS.dark,.1)};
// A faceted lozenge turret, optionally offset; a lighter roof plate and rust bands on the cheeks.
function kTurret(m,{x,y=0,z,l,w,h}){
    const c=Math.min(w*.14,h*.38);
    m.hull([[x+l*.5,w*.42,z+.2,z+h*.62,Math.min(c,h*.25)],[x+l*.28,w,z,z+h,c],[x-l*.3,w,z,z+h,c],[x-l*.5,w*.7,z+.2,z+h*.9,c*.8]],KS.hull,y);
    m.hull([[x+l*.22,w*.78,z+h-.05,z+h+.3,c*.6],[x-l*.36,w*.78,z+h-.05,z+h+.3,c*.6]],KS.hullLight,y);
    for(const s of [-1,1])kBand(m,x-l*.12,x+l*.1,y+s*w/2,z+h*.28,z+h*.72,s);
}
const kGun=(m,{p,len,r,target,firing=false,twin=0})=>guns(m,{p,target:target||aim(p),len,offsets:twin?[[-twin,0],[twin,0]]:[[0,0]],r,color:KS.metal,tip:KS.dark,firing,flash:KS.glowHot});

// Light tracked tank: a runner. Short pods carry only the rear half; a long needle cab reaches far ahead of them with
// a framed canopy and the ball turret on top; one big engine cylinder rides between the pods. Bare: the ring only.
kg.light=({turret=true,kit='none',armor='none',engine='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        kTrackPod(m,{x0:4,x1:-12,y:s*4.3,w:3.2,h:3.6,plates:armor==='armor'});
        for(const x of [2,-3,-8])kStrut(m,[x,s*1.8,4],[x,s*2.8,3.4]);
    }
    m.hull([[18,1,2.8,3.4,.3],[14,3.4,2,4.6,.5],[6,4.4,1.8,5.4,.7],[0,4.2,2.2,5.2,.6],[-2,3.6,2.6,4.8,.5]],KS.hull);
    kCanopy(m,{x0:15.6,x1:11.4,z:3.9,w:2.4,h:1.5});
    kBand(m,9.4,10.6,-2.2,2.2,5,-1);kBand(m,9.4,10.6,2.2,2.2,5,1);
    kEngine(m,{x0:-1,x1:-14,y:0,z:4.6,r:2});
    greeble(m,{x0:-11,x1:-4,y0:-1,y1:1,z:6.4,count:5,seed:2,colors:[KS.metal,KS.dark]});
    if(engine==='engine')for(const s of [-1,1]){kEngine(m,{x0:-4,x1:-14.6,y:s*2.6,z:6.8,r:1});kStrut(m,[-8,s*1.4,6],[-8,s*2.4,6.4],.3)}
    if(armor==='armor')for(const s of [-1,1])m.sidePlate([[4,2.2],[11,2.2],[11,4.8],[4,4.8]],s*2.2,s*.35,KS.hullDark);
    let muzzles=[];
    if(turret){
        m.rod([5,0,5.2],[5,0,5.8],1.9,1.9,KS.dark,14);
        sphere(m,[5,0,7],2,KS.hull,12);
        m.rod([5,0,8.4],[5,0,9.2],.9,.7,KS.hullLight,10);
        m.sidePlate([[3.6,6.2],[6.4,6.2],[6.4,7.8],[3.6,7.8]],-1.9,-.15,KS.band);
        muzzles=kGun(m,{p:[5,0,7.1],len:12,r:.34,target,firing});
        if(kit==='secondary'){kBall(m,[8.6,2.4,6],.9);muzzles=muzzles.concat(kGun(m,{p:[8.6,2.4,6],len:3.4,r:.16,target,firing,twin:.28}))}
    }else{m.rod([5,0,5.2],[5,0,5.7],2.1,2.1,KS.dark,14);m.rod([5,0,5.7],[5,0,5.85],1.5,1.5,KS.metal,12)}
    m.faces.muzzles=muzzles;return m.faces;
};
// Medium tracked tank (MBT): two big separate track pods, a beaked body slung between them on struts, a framed canopy
// to port, a broad lozenge turret with a long gun, a commander's ball to port, twin engines making the forked stern.
kg.medium=({target,firing=false,kit='none',armor='none',engine='none'}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        kTrackPod(m,{x0:14,x1:-14,y:s*6.4,w:4,h:4.4,plates:armor==='armor'});
        for(const x of [9,0,-9])kStrut(m,[x,s*3.3,3.6],[x,s*4.4,3.3],.5);
    }
    m.hull([[18.5,1.6,3.2,4.2,.3],[14,5.4,1.8,6.2,.8],[9,7,1.6,7,1],[-11,7,1.6,7,1],[-14,5.8,2.4,6.4,.8]],KS.hull);
    m.hull([[13.6,4.4,6,6.5,.3],[9,6.4,6.8,7.25,.4]],KS.hullLight);
    m.mount([0,-1.8,0],0,0,()=>kCanopy(m,{x0:16.6,x1:12.4,z:4.6,w:2.2,h:1.9}));
    for(const s of [-1,1]){kBand(m,10,11.4,s*3.5,2.2,6.6,s);m.mark(-6,s*3.55,3.4,.6,s)}
    const ez=engine==='engine'?8.6:8.2,er=engine==='engine'?2:1.6;
    for(const s of [-1,1])kEngine(m,{x0:-5,x1:engine==='engine'?-17.5:-16,y:s*2.1,z:ez,r:er});
    greeble(m,{x0:-13,x1:-5,y0:-.6,y1:.6,z:7,count:4,seed:4,colors:[KS.metal,KS.dark]});
    kTurret(m,{x:2,z:7,l:11,w:10,h:2.8});
    m.box(7.2,0,7.5,1.4,3,2,KS.hullDark,.3);
    kBall(m,[-.5,-3.2,10.1],1.1);
    m.rod([-3,3,9.8],[-3.4,3,15],.07,.05,KS.metal,5);
    let muzzles=kGun(m,{p:[7.6,0,8.5],len:14,r:.52,target,firing});
    m.rod([7.8,1.1,8],[10.4,1.1,8],.14,.14,KS.dark,6);
    if(kit==='secondary'){kBall(m,[2,4.4,10.3],.9);muzzles=muzzles.concat(kGun(m,{p:[2,4.4,10.3],len:3.4,r:.16,target,firing,twin:.26}))}
    m.faces.muzzles=muzzles;return m.faces;
};
// Heavy tracked tank: four pods at the corners with machinery showing in the gap between them, a long high body,
// a chin ball turret, a two-tier turret with the heavy cannon and a side ball sponson, two big engines aft.
kg.heavy=({target,firing=false,kit='none',armor='none',engine='none'}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        for(const [x0,x1] of [[21,8],[-6,-20]]){kTrackPod(m,{x0,x1,y:s*7.8,w:4.6,h:5.2,plates:armor==='armor'});for(const x of [x0-4,x1+4])kStrut(m,[x,s*4.6,4.4],[x,s*5.5,4],.55)}
        m.box(1,s*5.4,1.8,12,1.6,3.8,KS.dark,.3);
        greeble(m,{x0:-4,x1:6,y0:s*5.6,y1:s*6.4,z:2.4,count:6,seed:7+s,colors:[KS.metal,KS.hullDark]});
        m.rod([7,s*5.6,3.4],[-5,s*5.6,3.4],.7,.7,KS.metal,8);
        kBand(m,13,15,s*5,2.4,8.4,s);m.mark(-10,s*5.05,4.4,.7,s);
    }
    m.hull([[23.5,2,3.8,5.2,.4],[19,8,2.4,8.2,1],[13,10,2,9,1.2],[-16,10,2,9,1.2],[-20.5,8,3,8.4,1]],KS.hull);
    m.hull([[16,7.4,8.6,9.2,.5],[11,9.2,9,9.5,.6]],KS.hullLight);
    m.mount([0,2.6,0],0,0,()=>kCanopy(m,{x0:21,x1:16.6,z:6,w:2.6,h:2.2}));
    kBall(m,[20.5,-2.6,4],1.4);
    let muzzles=kGun(m,{p:[20.5,-2.6,4],len:4,r:.2,target,firing,twin:.4});
    const er=engine==='engine'?2.4:2;
    for(const s of [-1,1])kEngine(m,{x0:-9,x1:-23,y:s*3.2,z:10.4,r:er});
    greeble(m,{x0:-18,x1:-9,y0:-1,y1:1,z:9,count:6,seed:9,colors:[KS.metal,KS.dark]});
    kTurret(m,{x:-.5,z:9,l:14,w:12,h:3.2});
    m.hull([[0,5,12.5,14.3,.6],[-5.5,5.4,12.5,14.3,.7]],KS.hullLight,-1.6);
    m.endPlate([[-3.2,13.1],[-.6,13.1],[-.6,13.7],[-3.2,13.7]],.02,.05,KS.glass);
    m.box(6.6,0,9.6,1.8,4,2.4,KS.hullDark,.4);
    muzzles=muzzles.concat(kGun(m,{p:[7.4,0,10.8],len:17,r:.8,target,firing}));
    m.box(25.1,0,10.2,1.6,2.6,1.3,KS.dark,.3);
    kBall(m,[-1,6.6,10.6],1.25);
    muzzles=muzzles.concat(kGun(m,{p:[-1,6.6,10.6],len:3.6,r:.18,target,firing,twin:.3}));
    if(kit==='secondary'){kBall(m,[-4,-4,12.7],.9);muzzles=muzzles.concat(kGun(m,{p:[-4,-4,12.7],len:3.2,r:.15,target,firing}))}
    m.faces.muzzles=muzzles;return m.faces;
};
// Wheeled gun vehicle: tall and narrow on six big wheel drums swung on exposed arms, a high beaked cab, and a small
// turret set far aft with a long gun reaching over the cab.
kg.gunCar=({target,firing=false}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1])for(const x of [9,0,-9]){
        kDrum(m,{x,y:s*5.4,z:2.6,r:2.6,w:1.8});
        m.rod([x+2.6,s*3.3,4.2],[x,s*4.4,2.6],.38,.38,KS.metal,8);
        m.box(x,s*5.4,5.4,5.8,2.4,.4,KS.hullLight,.3);
        m.rod([x,s*4,5.3],[x,s*4.6,5.5],.2,.2,KS.metal,6);
    }
    m.hull([[17,1.4,4,5,.3],[13,6,2.6,7.2,.8],[-11,7,2.4,7.6,1],[-14.5,6,3,7,.8]],KS.hull);
    kCanopy(m,{x0:15.4,x1:10.6,z:5.6,w:3,h:2});
    for(const s of [-1,1]){kBand(m,5,6.6,s*3.5,3,7.2,s);m.mark(-1,s*3.55,4.4,.55,s)}
    for(const s of [-1,1])kEngine(m,{x0:-9,x1:-16,y:s*2,z:6.8,r:1.1});
    kTurret(m,{x:-4,z:7.6,l:8,w:6.6,h:2.4});
    m.box(.2,0,8,1.2,2.2,1.6,KS.hullDark,.3);
    const muzzles=kGun(m,{p:[.6,0,8.9],len:17,r:.42,target,firing});
    kBall(m,[-6,-2.4,10.4],.8);
    m.faces.muzzles=muzzles;return m.faces;
};
// Lynx Scout: a two-seat speeder built around one big engine, a framed windscreen, and two long outrigger vanes
// reaching ahead. Light roof gun: a twin pintle gun behind the windscreen.
kg.scout=({gun='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    kEngine(m,{x0:1,x1:-11,y:0,z:3.2,r:1.8});
    m.hull([[10.4,.9,2.4,3,.2],[7,3.4,1.6,4,.5],[1.2,4,1.6,4.6,.6],[-2,3.4,2,4.4,.5]],KS.hull);
    kCanopy(m,{x0:5.6,x1:1.4,z:3.8,w:3,h:1.7});
    m.box(-.6,0,4.4,2.2,3.2,.6,KS.dark,.2);
    for(const s of [-1,1]){
        m.rod([5,s*1.6,2.4],[13,s*3,2.1],.24,.24,KS.metal,6);
        m.hull([[16,.5,1.4,2.6,.15],[13.6,.8,1,3.4,.25],[11.4,.6,1.4,3,.2]],KS.hullLight,s*3.1);
        kBand(m,13,14.2,s*3.5,1.4,3,s);
        m.box(13.6,s*3.1,.9,3.6,.6,.12,KS.glow,.1);
        m.hull([[-6,.4,3,7.2,.15],[-10.6,.4,3.6,7,.15]],KS.hullDark,s*1.4);
        kBand(m,-9.6,-8.4,s*1.6,5.4,6.6,s);
    }
    m.box(2,0,1.3,7,2.8,.12,KS.glow,.3);m.box(-6,0,1.2,4,1.6,.12,KS.glow,.3);
    let muzzles=[];
    if(gun==='crewGun'){
        m.rod([-.8,0,4.6],[-.8,0,6.2],.2,.2,KS.metal,6);m.box(-.8,0,6,1.4,1,.9,KS.hullDark,.2);
        muzzles=kGun(m,{p:[-.6,0,6.5],len:4.4,r:.16,target,firing,twin:.3});
    }
    m.faces.muzzles=muzzles;return m.faces;
};
// Marten Carrier: a tall hunched troop body over two track pods, a low beaked cab, open side doors and a lowered rear
// ramp. Roof gun: a pintle twin. Infantry-support turret: a ball turret with twin guns on the roof front.
kg.carrier=({gun='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1])kTrackPod(m,{x0:13,x1:-14,y:s*5.8,w:3.6,h:3.8});
    m.hull([[17,2,3.2,4.4,.3],[13.4,8,2,7,.8],[9.4,10,1.8,10.4,1.4],[-12.4,10,1.8,10.4,1.4],[-14.6,9,2.4,9.8,1.2]],KS.hull);
    m.hull([[8,6,10.2,11,.5],[-11,6.4,10.2,11,.6]],KS.hullLight);
    kCanopy(m,{x0:15.6,x1:11.4,z:5,w:3.4,h:2});
    greeble(m,{x0:-10,x1:-2,y0:-2.6,y1:2.6,z:11,count:8,seed:11,colors:[KS.metal,KS.dark,KS.hullDark]});
    for(const s of [-1,1]){
        m.sidePlate([[-6.5,3.4],[1.5,3.4],[1.5,9.4],[-6.5,9.4]],s*5,s*.06,KS.dark);
        m.sidePlate([[-6,3.8],[1,3.8],[1,9],[-6,9]],s*5.06,s*.04,KS.void);
        m.sidePlate([[1.8,3.6],[6,3.6],[6,9.2],[1.8,9.2]],s*5,s*.22,KS.hullDark);
        kBand(m,7.2,8.6,s*5,4,10.2,s);m.mark(-10,s*5.05,6,.65,s);
        kEngine(m,{x0:-3,x1:-19,y:s*3,z:11.6,r:1.7});kStrut(m,[-8,s*3,10.4],[-8,s*3,10.6],.4);
    }
    m.loft([[[-14.6,-3.8,2.6],[-14.6,3.8,2.6],[-14.6,3.8,3],[-14.6,-3.8,3]],[[-20,-3.8,.15],[-20,3.8,.15],[-20,3.8,.5],[-20,-3.8,.5]]],KS.hullDark);
    m.endPlate([[-3.6,3],[3.6,3],[3.6,8.6],[-3.6,8.6]],-14.6,-.05,KS.void);
    let muzzles=[];
    if(gun==='crewGun'){m.rod([6,2.4,11],[6,2.4,12.2],.2,.2,KS.metal,6);m.box(6,2.4,12,1.4,1.2,.9,KS.hullDark,.2);muzzles=kGun(m,{p:[6.2,2.4,12.5],len:4,r:.16,target,firing,twin:.3})}
    if(gun==='supportTurret'){m.rod([6,0,10.6],[6,0,11.4],1.9,1.9,KS.dark,14);kBall(m,[6,0,12.6],1.9);m.sidePlate([[5,12],[7,12],[7,13.4],[5,13.4]],-1.85,-.15,KS.band);muzzles=kGun(m,{p:[6.4,0,12.7],len:6,r:.24,target,firing,twin:.5})}
    m.faces.muzzles=muzzles;return m.faces;
};
// The three gun families shared by every artillery mount: barrel length, radius, elevation, muzzle brake.
const GUNS={fieldGun:{len:11,r:.42,a:.1,brake:false},howitzer:{len:10,r:.66,a:.5,brake:true},longHowitzer:{len:19,r:.6,a:.3,brake:true}};
// A barrel from pivot p at its family's elevation, with a recoil sleeve, and a muzzle brake when the family has one.
function barrel(m,p,fam,{scale=1,color,dark,brake,sleeve}){
    const g=GUNS[fam],len=g.len*scale,r=g.r*scale,c=Math.cos(g.a),s=Math.sin(g.a),at=t=>[p[0]+t*c,p[1],p[2]+t*s];
    m.rod(at(-2),at(len*.35),r*1.5,r*1.4,sleeve,10);
    m.rod(at(-1),at(len),r,r*.88,color,10);
    if(g.brake){m.rod(at(len),at(len+1.2),r*1.7,r*1.7,brake,10);m.rod(at(len+1.21),at(len+.9),r*.8,r*.8,dark,8)}
    else m.rod(at(len+.01),at(len-.3),r*.7,r*.7,dark,8);
    return at(len+(g.brake?1.2:0));
}
const kBarrel=(m,p,fam,scale=1)=>barrel(m,p,fam,{scale,color:KS.metal,dark:KS.void,brake:KS.dark,sleeve:KS.hullDark});
// Ridge towed artillery: two big wheel drums, an angled two-plate shield, split trails to spades, crew of two.
// The long howitzer gets a second axle and a longer carriage.
kg.towed=({family='fieldGun'}={})=>{
    const m=fleetBuilder(),long=family==='longHowitzer';
    for(const x of long?[1.6,-2.6]:[0])for(const s of [-1,1])kDrum(m,{x,y:s*3.8,z:2.2,r:2.2,w:1.3});
    m.rod([0,-3.2,2.2],[0,3.2,2.2],.4,.4,KS.metal,8);
    m.box(0,0,2,long?7:4,2.6,2.2,KS.hullDark,.4);
    for(const s of [-1,1]){
        m.rod([-1.5,s*1,2.4],[long?-14:-11,s*3.6,.4],.38,.38,KS.hull,8);
        m.box(long?-14.4:-11.4,s*3.7,0,1.6,1.4,1,KS.dark,.2);
        m.loft([[[2.4,s*.9,2.6],[2.4,s*.9,5.6],[1.6,s*3.6,5.2],[1.6,s*3.6,2.6]],[[2,s*.9,2.6],[2,s*.9,5.6],[1.2,s*3.6,5.2],[1.2,s*3.6,2.6]]],KS.hull);
        m.sidePlate([[1.2,4.6],[2.4,4.6],[2.4,5.4],[1.2,5.4]],s*2.2,s*.3,KS.band);
    }
    if(long)for(const s of [-1,1])m.rod([-2,s*.7,4.4],[4.4,s*.7,5.6],.24,.24,KS.metal,6);
    const muzzle=kBarrel(m,[.6,0,4.3],family);
    const crew=[...moveFaces(kg.trooper({gun:'rifle'}),-5,5.4,0),...moveFaces(kg.trooper({kit:'lightPack'}).map(f=>({vertices:f.vertices.map(([x,y,z])=>[-x,-y,z]),color:f.color})),-1.5,-5.6,0)];
    const faces=m.faces.concat(crew);faces.muzzles=[muzzle];return faces;
};
// Bracken wheeled chassis: a cab-forward gun truck. Four drums on two axles, a tall beaked cab, a flat bed with the
// mount ring, stabiliser jacks braced to the ground at the rear corners. Fittings sit on the bed.
kg.bracken=({family='none'}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        for(const x of [9,-6]){kDrum(m,{x,y:s*5,z:2.4,r:2.4,w:1.6});m.box(x,s*5,5,5.4,2.2,.4,KS.hullLight,.3)}
        m.rod([-12,s*3.8,3.6],[-14.4,s*6.4,.4],.32,.32,KS.metal,8);m.box(-14.4,s*6.4,0,1.6,1.6,.3,KS.dark,.2);
        kBand(m,-12,-10.8,s*4,2.6,4.6,s);
    }
    m.hull([[12,7.4,2.4,4.6,.6],[-13,8,2.4,4.6,.6]],KS.hullDark);
    m.hull([[16.4,1.6,4,5,.3],[13,6.8,2.8,8.2,1],[7.6,7.4,2.8,8.8,1.1],[5.4,7.2,2.8,8.4,1]],KS.hull);
    kCanopy(m,{x0:14.8,x1:10.4,z:5.6,w:3.2,h:2.1});
    for(const s of [-1,1]){kEngine(m,{x0:5,x1:-3,y:s*3,z:5.8,r:1});m.mark(9,s*3.65,4,.5,s)}
    m.rod([-5,0,4.6],[-5,0,5],3,3,KS.dark,16);
    const faces=m.faces;
    let muzzle=null;
    if(family==='none'){m.rod([-5,0,5],[-5,0,5.2],2.4,2.4,KS.metal,14);m.box(-10.6,0,4.6,3,4,1.4,KS.hull,.3);m.faces.muzzles=[];return m.faces}
    if(family==='fieldGun'){
        m.box(-5,0,5,4,4.4,2.4,KS.hullDark,.4);
        for(const s of [-1,1])m.loft([[[-1.6,s*.8,7],[-1.6,s*.8,9.6],[-2.4,s*3.4,9.2],[-2.4,s*3.4,7]],[[-2.1,s*.8,7],[-2.1,s*.8,9.6],[-2.9,s*3.4,9.2],[-2.9,s*3.4,7]]],KS.hull);
        m.sidePlate([[-2.9,8.4],[-1.6,8.4],[-1.6,9.2],[-2.9,9.2]],1.8,.3,KS.band);
        muzzle=kBarrel(m,[-3,0,8.4],'fieldGun');
    }else{
        kTurret(m,{x:-5.4,z:5,l:9,w:7.6,h:3.6});
        muzzle=kBarrel(m,[-1.6,0,7.2],'howitzer');
    }
    faces.muzzles=[muzzle];return faces;
};
// Cairn tracked chassis: two long pods carrying an exposed girder spine (the weapon sits on the lattice), a small
// beaked cab to port, two engines riding the pods, and a stabiliser blade lowered at the stern.
kg.cairn=({family='none'}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        kTrackPod(m,{x0:15,x1:-17,y:s*5.8,w:3.8,h:4.2});
        kEngine(m,{x0:-6,x1:-18.4,y:s*5.8,z:5.8,r:1.3});
        for(const z of [3.2,6.2])m.rod([12,s*2.6,z],[-15,s*2.6,z],.3,.3,KS.metal,6);
        for(let x=-14;x<11;x+=4){m.rod([x,s*2.6,3.2],[x+4,s*2.6,6.2],.2,.2,KS.metal,5);m.rod([x,s*2.6,6.2],[x,s*2.6,3.2],.2,.2,KS.metal,5)}
        for(const x of [10,-1,-12])kStrut(m,[x,s*2.6,4.4],[x,s*3.9,4],.38);
        m.loft([[[-17,s*.4,3.6],[-17,s*6.8,3.6],[-17,s*6.8,4.2],[-17,s*.4,4.2]],[[-20.6,s*.4,.1],[-20.6,s*6.8,.1],[-20.6,s*6.8,.6],[-20.6,s*.4,.6]]],KS.hull);
        m.sidePlate([[-20.4,.3],[-18,.3],[-17.4,3],[-17.4,3.8]].slice(0,3),s*6.8,s*.05,KS.band);
    }
    for(const x of [11,2,-7,-15])m.rod([x,-2.6,6.2],[x,2.6,6.2],.25,.25,KS.metal,5);
    m.hull([[19.2,1.4,3,4,.3],[16,5.4,2,6.6,.7],[10.4,6,1.8,7.4,.8],[9,5.6,2,7,.7]],KS.hull,-1.6);
    m.mount([0,-1.6,0],0,0,()=>kCanopy(m,{x0:17.6,x1:13.4,z:4.8,w:2.4,h:1.8}));
    kBand(m,11,12.4,-4.4,2.4,7,-1);
    m.box(-3,0,6.2,13,5.4,.4,KS.hullDark,.4);
    let muzzle=null;
    if(family==='none'){m.rod([-3,0,6.6],[-3,0,6.9],3,3,KS.metal,14);m.box(-11,0,6.6,3.6,4.6,1.4,KS.hull,.3)}
    else if(family==='rocket'){
        m.box(-4,0,6.6,5,5,1.4,KS.hullDark,.5);
        m.mount([-3.4,0,9.4],0,.55,()=>{for(const y of [-1.9,1.9]){
            m.box(-.6,y,-1.6,8.4,3.2,3.2,KS.hull,.4);m.box(-.6,y,1.6,8.4,3.2,.12,KS.hullLight,.4);m.box(-2.6,y,-1.65,1,3.25,3.3,KS.band,.3);
            for(const dy of [-.85,0,.85])for(const dz of [-.85,0,.85]){m.rod([3.56,y+dy,dz],[3.7,y+dy,dz],.36,.36,KS.dark,8);m.rod([3.71,y+dy,dz],[3.6,y+dy,dz],.22,.22,KS.void,8)}
        }});
    }else{
        const big=family==='longHowitzer',mid=family==='howitzer';
        if(family==='fieldGun'){kTurret(m,{x:-3,z:6.6,l:10,w:8,h:3.2});muzzle=kBarrel(m,[2,0,8.2],'fieldGun',1.1)}
        else{
            m.box(-3,0,6.6,6,5,1.6,KS.hullDark,.5);
            for(const s of [-1,1])m.loft([[[2,s*2,7.4],[-4,s*2,7.4],[-5,s*2,big?12.4:11.6],[-.8,s*2,big?11.6:10.8]],[[2,s*2.5,7.4],[-4,s*2.5,7.4],[-5,s*2.5,big?12.4:11.6],[-.8,s*2.5,big?11.6:10.8]]],KS.hull);
            m.sidePlate([[-4.6,10],[-1.6,10],[-1.6,10.8],[-4.6,10.8]],2.5,.05,KS.band);
            muzzle=kBarrel(m,[-2.6,0,10],family,mid?1.25:1.2);
            if(big)for(const s of [-1,1])m.rod([-6,s*1.2,9],[4.4,s*1.2,12],.26,.26,KS.metal,6);
        }
    }
    m.faces.muzzles=muzzle?[muzzle]:[];return m.faces;
};

// ===================== Veyran Directorate · Dominion (ground) =====================
const vg={};
// The ground hull: a blunt arrowhead in plan with a long parallel waist so the panels can hang from it, a layered
// top plate, a dark centre trench and blue-white stern slits.
function vHull(m,{x0,x1,w,zb,zt,y=0,top=true,trench=true,slits=3}){
    const L=x0-x1;
    m.hull([[x0,w*.28,zb+(zt-zb)*.35,zt-(zt-zb)*.4,.2],[x0-L*.16,w*.7,zb,zt-(zt-zb)*.15,.5],[x0-L*.36,w,zb,zt,.6],[x1+1,w,zb,zt,.6],[x1,w*.9,zb+.4,zt-.4,.5]],VS.hull,y);
    if(top)m.hull([[x0-L*.2,w*.42,zt-.2,zt+.35,.15],[x0-L*.36,w*.8,zt-.2,zt+.35,.3],[x1+1.4,w*.8,zt-.2,zt+.35,.3]],VS.hullLight,y);
    if(trench)m.box((x0+x1)/2-L*.08,y,zt+.33,L*.5,.7,.08,VS.dark,.02);
    // Flank detail: a dark recessed band along the waist, a lower hull in the darker grey, panel joints.
    const a=x0-L*.36,b=x1+1,h=zt-zb;
    for(const s of [-1,1]){
        m.sidePlate([[b,zb+.15],[a,zb+.15],[a,zb+h*.32],[b,zb+h*.32]],y+s*w/2,s*.06,VS.hullDark);
        m.sidePlate([[b+.4,zb+h*.5],[a-.4,zb+h*.5],[a-.4,zb+h*.6],[b+.4,zb+h*.6]],y+s*w/2,s*.07,VS.dark);
        for(let x=b+L*.12;x<a;x+=L*.16)m.sidePlate([[x,zb+h*.62],[x+.18,zb+h*.62],[x+.18,zt-.25],[x,zt-.25]],y+s*w/2,s*.05,VS.hullDark);
    }
    if(top)greeble(m,{x0:x1+2,x1:x1+L*.3,y0:y-w*.3,y1:y+w*.3,z:zt+.35,count:Math.round(L/4),seed:Math.round(L*7+w),colors:[VS.hullDark,VS.dark,VS.rib]});
    for(let i=0;i<slits;i++){const c=y+(i-(slits-1)/2)*w*.28;m.endPlate([[c-w*.08,zb+(zt-zb)*.3],[c+w*.08,zb+(zt-zb)*.3],[c+w*.08,zt-(zt-zb)*.3],[c-w*.08,zt-(zt-zb)*.3]],x1,-.05,VS.glow)}
}
// A hexagonal turret tier: a faceted plan, slightly tapered, a viewport slit facing forward.
const hex=(x,y,l,w,z)=>[[x+l*.5,y-w*.2],[x+l*.5,y+w*.2],[x+l*.12,y+w*.5],[x-l*.5,y+w*.42],[x-l*.5,y-w*.42],[x+l*.12,y-w*.5]].map(([a,b])=>[a,b,z]);
function vTier(m,{x,y=0,z,l,w,h,color=VS.hullLight,slit=true}){
    m.loft([hex(x,y,l,w,z),hex(x-l*.03,y,l*.9,w*.9,z+h)],color);
    if(slit)m.endPlate([[y-w*.16,z+h*.4],[y+w*.16,z+h*.4],[y+w*.16,z+h*.62],[y-w*.16,z+h*.62]],x+l*.5-l*.05*.6,.06,VS.glass);
    return z+h;
}
// Stacked tiers (the stepped tower), returns the roof height.
const vStack=(m,{x,y=0,z,tiers})=>tiers.reduce((zz,[l,w,h],i)=>vTier(m,{x:x-i*.3,y,z:zz,l,w,h,color:i%2?VS.hull:VS.hullLight}),z);
const vGun=(m,{p,len,r,target,firing=false,twin=0})=>guns(m,{p,target:target||aim(p),len,offsets:twin?[[-twin,0],[twin,0]]:[[0,0]],r,color:VS.dark,tip:VS.hullDark,firing,flash:VS.boltHot});
const vMark=(m,x0,x1,y,z0,z1,s)=>m.sidePlate([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y,s*.05,VS.mark);

// Light tank: a low dart on one pair of long panels splayed wide and flat, a single low hex turret, thin twin guns.
vg.light=({turret=true,kit='none',armor='none',engine='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    vHull(m,{x0:13,x1:engine==='engine'?-12:-10,w:9,zb:2.2,zt:4.6});
    if(engine==='engine'){m.box(-10.6,0,2.8,2.6,6,1.4,VS.dark,.3);for(const y of [-1.6,1.6])m.endPlate([[y-.9,3],[y+.9,3],[y+.9,4],[y-.9,4]],-11.95,-.06,VS.glowHot)}
    vLegs(m,{x1:6,x2:-7,yt:4.3,zt:3.2,out:4.4,drop:2.9,rake:1.2,ribs:4});
    if(armor==='armor')for(const s of [-1,1])m.loft([[[9,s*4.4,2.6],[-8,s*4.6,2.6],[-8,s*4.6,4.6],[9,s*4.4,4.6]],[[9,s*4.8,2.8],[-8,s*5,2.8],[-8,s*5,4.4],[9,s*4.8,4.4]]],VS.panel);
    let muzzles=[];
    if(turret){
        vTier(m,{x:-1,z:4.9,l:8,w:7,h:1.7});
        vMark(m,-4,-2.6,-3.2,5.2,6.2,-1);
        muzzles=vGun(m,{p:[2.8,0,5.7],len:11,r:.26,target,firing,twin:.7});
        if(kit==='secondary'){m.box(-1.5,3.9,5.4,2.6,1.2,1,VS.hull,.2);muzzles=muzzles.concat(vGun(m,{p:[-.4,3.9,5.9],len:3.2,r:.16,target,firing}))}
    }else{m.rod([-1,0,4.9],[-1,0,5.3],2.6,2.6,VS.dark,6);m.rod([-1,0,5.3],[-1,0,5.45],2,2,VS.rib,6)}
    m.faces.muzzles=muzzles;return m.faces;
};
// Medium tank (MBT): the blunt arrowhead on four panels (two per side) standing to the ground, a two-tier stepped hex
// turret, twin heavy cannon.
vg.medium=({target,firing=false,kit='none',armor='none',engine='none'}={})=>{
    const m=fleetBuilder();
    vHull(m,{x0:18,x1:-14,w:14,zb:2.6,zt:6.6});
    vLegs(m,{x1:10,x2:2.6,yt:6.6,zt:4.6,out:3.6,drop:4.3,rake:1.6,ribs:4});
    vLegs(m,{x1:-3,x2:-12,yt:7,zt:4.6,out:3.6,drop:4.3,rake:2,ribs:4});
    if(armor==='armor')for(const s of [-1,1])m.loft([[[1.6,s*7,5],[-2.2,s*7,5],[-2.2,s*7,6.6],[1.6,s*7,6.6]],[[1.6,s*7.5,5],[-2.2,s*7.5,5],[-2.2,s*7.5,6.4],[1.6,s*7.5,6.4]]],VS.panel);
    greeble(m,{x0:-12,x1:-6,y0:-3,y1:3,z:6.9,count:7,seed:21,colors:[VS.hullDark,VS.dark]});
    const roof=vStack(m,{x:-.6,z:6.95,tiers:[[11.6,10,1.9],[6.6,6.6,1.5]]});
    m.rod([-3,2,roof],[-3,2,roof+4],.07,.05,VS.dark,5);
    vMark(m,-4.6,-2.4,-4.9,7.3,8.4,-1);vMark(m,-4.6,-2.4,4.9,7.3,8.4,1);
    let muzzles=vGun(m,{p:[4.6,0,7.9],len:12.4,r:.44,target,firing,twin:1});
    if(kit==='secondary'){m.box(-1,0,roof,2.2,1.6,.9,VS.hull,.2);muzzles=muzzles.concat(vGun(m,{p:[0,0,roof+.5],len:3,r:.15,target,firing}))}
    if(engine==='engine')m.box(-14.6,0,3.2,1.6,9,2.6,VS.dark,.3);
    m.faces.muzzles=muzzles;return m.faces;
};
// Heavy tank: a ziggurat. A wide lower arrowhead, a narrower upper deck stepped back on it, six panels, a three-tier
// tower turret with one heavy cannon, and twin sponson guns at the lower deck's front corners.
vg.heavy=({target,firing=false,kit='none',armor='none',engine='none'}={})=>{
    const m=fleetBuilder();
    vHull(m,{x0:23,x1:-20,w:18,zb:2.8,zt:7.2,trench:false});
    vHull(m,{x0:12,x1:-18,w:11.6,zb:7.2,zt:9.6,slits:2});
    for(const [x1,x2] of [[14,7],[3.6,-4],[-9,-17]])vLegs(m,{x1,x2,yt:9,zt:5.2,out:3.4,drop:4.9,rake:1.6,ribs:4});
    greeble(m,{x0:-17,x1:-9,y0:-3,y1:3,z:9.9,count:8,seed:23,colors:[VS.hullDark,VS.dark]});
    const roof=vStack(m,{x:-4,z:9.95,tiers:[[13,12,2.1],[8.4,7.6,1.7],[4.6,4.4,1.3]]});
    m.rod([-7,2,roof],[-7,2,roof+4],.07,.05,VS.dark,5);
    vMark(m,-8.6,-6,-5.95,10.4,11.6,-1);vMark(m,-8.6,-6,5.95,10.4,11.6,1);
    m.box(2.2,0,10.4,2,4,2.2,VS.hullDark,.3);
    let muzzles=vGun(m,{p:[2.6,0,11.4],len:17,r:.85,target,firing});
    for(const s of [-1,1]){m.box(13,s*7,5.6,3,2.4,1.8,VS.hullLight,.3);muzzles=muzzles.concat(vGun(m,{p:[14,s*7,6.5],len:4,r:.2,target,firing,twin:.42}))}
    m.faces.muzzles=muzzles;return m.faces;
};
// Wheeled gun vehicle: a narrow needle on four long panels raked hard back like a runner's stride, a low turret far
// aft, one long gun.
vg.gunCar=({target,firing=false}={})=>{
    const m=fleetBuilder();
    vHull(m,{x0:17,x1:-14,w:6.6,zb:2.8,zt:5.8,slits:2});
    vLegs(m,{x1:10,x2:5,yt:3.3,zt:4.2,out:4.6,drop:3.9,rake:5,ribs:3});
    vLegs(m,{x1:-2,x2:-7,yt:3.3,zt:4.2,out:4.6,drop:3.9,rake:5,ribs:3});
    vTier(m,{x:-6,z:6.1,l:7.4,w:5.8,h:1.6});
    vMark(m,-9,-7.6,-3.3,4,5.4,-1);vMark(m,-9,-7.6,3.3,4,5.4,1);
    const muzzles=vGun(m,{p:[-2.6,0,6.9],len:18,r:.4,target,firing});
    m.faces.muzzles=muzzles;return m.faces;
};
// Lynx Scout: a small sled carrying a tall stepped sensor head with viewport slits on every tier and a sensor mast.
// Light roof gun: twin guns under the head's brow.
vg.scout=({gun='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    vHull(m,{x0:9,x1:-8,w:6,zb:1.8,zt:3.4,slits:2,trench:false});
    vLegs(m,{x1:4,x2:-6,yt:3.1,zt:2.6,out:4.2,drop:2.3,rake:1,ribs:3});
    const roof=vStack(m,{x:-1.4,z:3.6,tiers:[[6.6,5,2.4],[5,4.2,2],[3.4,3,1.5]]});
    m.rod([-3,0,roof],[-3,0,roof+3.6],.1,.08,VS.dark,6);m.box(-3,0,roof+3.2,.3,3,.2,VS.dark,.04);
    vMark(m,-3.6,-2.4,-2.1,4.2,5.4,-1);vMark(m,-3.6,-2.4,2.1,4.2,5.4,1);
    let muzzles=[];
    if(gun==='crewGun'){m.box(2.2,0,5.4,1.4,2.2,.8,VS.hullDark,.2);muzzles=vGun(m,{p:[2.6,0,5.6],len:4,r:.16,target,firing,twin:.55})}
    m.faces.muzzles=muzzles;return m.faces;
};
// Marten Carrier: a tall troop box with a ramped prow, one long curtain panel per side reaching the ground, a viewport
// row, a lowered rear ramp. Roof gun: a dorsal twin. Infantry-support turret: one hex tier with twin guns.
vg.carrier=({gun='none',target,firing=false}={})=>{
    const m=fleetBuilder();
    m.hull([[16.4,4,3.4,5.6,.5],[13,9.4,2,8.4,.9],[9,11,2,9.8,1],[-13,11,2,9.8,1],[-15,10,2.6,9.2,.8]],VS.hull);
    m.hull([[8,7,9.6,10.2,.3],[-12,8,9.6,10.2,.4]],VS.hullLight);
    m.box(-2,0,10.18,14,.7,.08,VS.dark,.02);
    m.endPlate([[-3.4,5.2],[3.4,5.2],[3.4,6.2],[-3.4,6.2]],14.2,.05,VS.glass);
    for(const s of [-1,1]){
        for(let x=-10;x<=8;x+=3)m.sidePlate([[x,7.6],[x+1.6,7.6],[x+1.6,8.3],[x,8.3]],s*5.5,s*.05,VS.glass);
        const q=[[12,s*5.5,5],[-13,s*5.5,5],[-14,s*7.6,.4],[11,s*7.6,.4]];
        vPanel(m,s>0?q:[q[1],q[0],q[3],q[2]],{ribs:3});
        vMark(m,-11,-9.4,s*5.5,6.4,7.2,s);
    }
    vPanel(m,[[-15,-3.6,2.8],[-15,3.6,2.8],[-20,3.6,.2],[-20,-3.6,.2]],{ribs:5,glow:false});
    vStack(m,{x:-6,z:10.2,tiers:[[9,8,1.6],[6,5.4,1.4]]});
    vPanel(m,[[-8,-.15,13.2],[-12,-.15,13.2],[-15,-.15,10.2],[-9.5,-.15,10.2]],{ribs:3,glow:false});
    for(const y of [-3,3])m.endPlate([[y-.9,6],[y+.9,6],[y+.9,8.6],[y-.9,8.6]],-15,-.05,VS.glow);
    let muzzles=[];
    if(gun==='crewGun'){m.box(6,0,10.2,2.6,2,1,VS.hullDark,.2);muzzles=vGun(m,{p:[7,0,10.8],len:4,r:.16,target,firing,twin:.5})}
    if(gun==='supportTurret'){vTier(m,{x:5.6,z:10.2,l:7,w:6.4,h:1.8});muzzles=vGun(m,{p:[8.6,0,11.1],len:6,r:.24,target,firing,twin:.8})}
    m.faces.muzzles=muzzles;return m.faces;
};
const vgBarrel=(m,p,fam,scale=1)=>barrel(m,p,fam,{scale,color:VS.dark,dark:VS.void,brake:VS.hullDark,sleeve:VS.hull});
// Ridge towed artillery: a floating hex cradle with two stabiliser panels trailing back to the ground as spades and two
// black shield panels angled ahead of the breech. The long howitzer adds a second, wider pair of spades.
vg.towed=({family='fieldGun'}={})=>{
    const m=fleetBuilder(),long=family==='longHowitzer';
    vTier(m,{x:0,z:1.6,l:long?7:5.6,w:4.4,h:1.8,color:VS.hull,slit:false});
    m.box(0,0,1.25,4,2.6,.15,VS.glow,.4);
    vLegs(m,{x1:-1,x2:-2.8,yt:1.8,zt:2.6,out:2.6,drop:2.3,rake:7,ribs:3});
    if(long)vLegs(m,{x1:1.4,x2:-.4,yt:2,zt:2.4,out:5.4,drop:2.1,rake:3,ribs:2});
    for(const s of [-1,1]){const q=[[2.6,s*.9,5.8],[1.6,s*3.6,5.4],[1.6,s*3.6,2.6],[2.6,s*.9,2.6]];vPanel(m,s>0?q:[q[1],q[0],q[3],q[2]],{ribs:2,glow:false})}
    m.sidePlate([[-2,2],[-.6,2],[-.6,3],[-2,3]],-2.1,-.05,VS.mark);
    const muzzle=vgBarrel(m,[.6,0,4.2],family);
    const crew=[...moveFaces(vg.trooper({gun:'rifle'}),-5,5.4,0),...moveFaces(vg.trooper({kit:'lightPack'}).map(f=>({vertices:f.vertices.map(([x,y,z])=>[-x,-y,z]),color:f.color})),-1.5,-5.6,0)];
    const faces=m.faces.concat(crew);faces.muzzles=[muzzle];return faces;
};
// Bracken wheeled chassis: an open frame. Two narrow hull beams joined by girders, a command arch across the front,
// four panels raked back, and the mount on a deck slung between the beams.
vg.bracken=({family='none'}={})=>{
    const m=fleetBuilder();
    for(const s of [-1,1]){
        m.hull([[15,1.4,3.2,4.6,.3],[11,3,2.4,5.8,.5],[-12,3,2.4,5.8,.5],[-14.4,2.4,2.8,5.4,.4]],VS.hull,s*4.6);
        m.hull([[10,1.8,5.7,6.2,.2],[-11,1.8,5.7,6.2,.2]],VS.hullLight,s*4.6);
        m.endPlate([[s*4.6-.7,3.2],[s*4.6+.7,3.2],[s*4.6+.7,5],[s*4.6-.7,5]],-14.4,-.05,VS.glow);
        vMark(m,-10,-8.4,s*6.1,3.4,4.6,s);
    }
    vLegs(m,{x1:9,x2:4,yt:6,zt:3.6,out:3.4,drop:3.3,rake:3,ribs:3});
    vLegs(m,{x1:-5,x2:-10,yt:6,zt:3.6,out:3.4,drop:3.3,rake:3,ribs:3});
    for(const x of [6,-1,-11])m.rod([x,-4,5.2],[x,4,5.2],.3,.3,VS.rib,6);
    m.box(-4,0,2.8,13,6.4,.6,VS.panel,.4);
    m.box(11,0,5.6,3,12,1.8,VS.hullLight,.4);
    m.endPlate([[-3.6,6.2],[3.6,6.2],[3.6,6.8],[-3.6,6.8]],12.52,.05,VS.glass);
    let muzzle=null;
    if(family==='none'){m.rod([-4,0,3.4],[-4,0,3.7],2.6,2.6,VS.rib,6);m.faces.muzzles=[];return m.faces}
    if(family==='fieldGun'){vTier(m,{x:-4,z:3.4,l:6.6,w:6,h:2.6});muzzle=vgBarrel(m,[-1.2,0,5.2],'fieldGun',1.05)}
    else{const r=vStack(m,{x:-4.6,z:3.4,tiers:[[7.6,6.6,2.4],[5,4.6,1.8]]});muzzle=vgBarrel(m,[-2,0,r-.9],'howitzer')}
    m.faces.muzzles=[muzzle];return m.faces;
};
// Cairn tracked chassis: a crawler. A long flat slab with a chisel bow walks on four pairs of short near-vertical
// panels (a comb of legs in profile), and two wide stabiliser panels brace flat out to the ground at the stern.
// Fittings build up as stepped tiers on the rear deck.
vg.cairn=({family='none'}={})=>{
    const m=fleetBuilder();
    m.hull([[19,6,3.2,4.4,.4],[16.6,11,2.6,5.4,.6],[-17,12,2.6,5.4,.6],[-18.4,11,3,5,.5]],VS.hull);
    m.hull([[15,8,5.2,5.7,.3],[-16,9.6,5.2,5.7,.3]],VS.hullLight);
    m.box(-2,0,5.66,22,.7,.08,VS.dark,.02);
    for(const y of [-3,0,3])m.endPlate([[y-.9,3.4],[y+.9,3.4],[y+.9,4.6],[y-.9,4.6]],-18.4,-.05,VS.glow);
    for(const x of [13,5.6,-1.8,-9.2])vLegs(m,{x1:x,x2:x-4,yt:6,zt:4,out:1.8,drop:3.7,rake:.8,ribs:2});
    for(const s of [-1,1]){const q=[[-12,s*6,3.6],[-18,s*6,3.6],[-19,s*13,.3],[-13,s*13,.3]];vPanel(m,s>0?q:[q[1],q[0],q[3],q[2]],{ribs:4});vMark(m,10,12,s*6,3.2,4.6,s)}
    let muzzle=null;const x=-5,z=5.7;
    if(family==='none'){m.rod([x,0,z],[x,0,z+.4],3.4,3.4,VS.rib,6);m.faces.muzzles=[];return m.faces}
    if(family==='rocket'){
        vTier(m,{x,z,l:9,w:9,h:1.4,color:VS.hull,slit:false});
        m.mount([x+.4,0,z+3.6],0,.4,()=>{
            m.box(0,0,-2.2,9,8.6,4.4,VS.hullLight,.4);
            for(const dy of [-2.8,-1.4,0,1.4,2.8])for(const dz of [-1.2,0,1.2])m.box(4.52,dy,dz-.5,.1,1.1,1,VS.void,.02);
            m.box(0,0,2.2,9,8.6,.1,VS.panel,.4);
        });
    }else if(family==='fieldGun'){vTier(m,{x,z,l:9.6,w:8.6,h:2.4});muzzle=vgBarrel(m,[x+3.6,0,z+1.3],'fieldGun',1.1)}
    else{
        const r=vStack(m,{x,z,tiers:[[10,9,2.2],[6.8,6.4,2]]});
        muzzle=vgBarrel(m,[x+2.6,0,r-1],family,family==='howitzer'?1.25:1.2);
        if(family==='longHowitzer')for(const s of [-1,1])m.rod([x-1,s*1.2,r-1.4],[x+8,s*1.2,r+1.2],.26,.26,VS.rib,6);
    }
    m.faces.muzzles=muzzle?[muzzle]:[];return m.faces;
};

// ===================== Infantry =====================
// One posed figure per kit, drawn with each faction's parts. Kestrel: off-white plates over a dark suit, a round
// helmet with a framed visor and a beaked brow, a canister pack, a rust band on the left shoulder. Veyran: grey plates,
// a stepped helmet with a crest and a black face panel, black ribbed shoulder panels hanging down and out (the
// vehicles' stance at human scale), a flat angular pack, a deep-red mark.
function trooper(side,{gun='rifle',kit='none'}={}){
    const m=fleetBuilder(),{box,loft,plate,rod}=m,K=side==='k';
    const P=K?{arm:KS.hull,armL:KS.hullLight,armD:KS.hullDark,suit:KS.dark,boot:KS.void,gun:KS.dark,gunL:KS.metal,band:KS.band}
             :{arm:VS.hull,armL:VS.hullLight,armD:VS.hullDark,suit:VS.dark,boot:VS.void,gun:VS.panel,gunL:VS.rib,band:VS.mark};
    const smg=gun==='smg',support=gun==='supportWeapon',heavy=kit==='protection';
    const crouch=smg?.7:support?.2:0,lean=smg?.95:0,stride=kit==='lightPack'?1.3:smg?1:.65,wide=support?.75:.55;
    for(const [y,dx] of [[-wide,stride],[wide,-stride*.8]]){
        box(dx+.25,y,0,1.45,.8,.55,P.boot,.15);
        rod([dx,y,.5],[dx*.55,y,2.25-crouch],.4,.36,P.arm,8);
        rod([dx*.55,y,2.1-crouch],[dx*.55,y,2.45-crouch],.42,.42,P.suit,8);
        rod([dx*.55,y,2.4-crouch],[lean*.2,y*.9,3.6-crouch],.46,.44,K?P.arm:P.armD,8);
    }
    const t=3.35-crouch,lx=lean;
    box(lx*.2,0,t,1.2,1.9,.6,P.suit,.25);
    box(lx*.3,0,t+.55,1.25,1.8,.8,P.suit,.3);
    loft([plate(lx*.45+.12,0,t+1.15,1.5,2.1,.42),plate(lx*.55+.18,0,t+2.3,1.35,2.2,.42)],heavy?P.armL:P.arm);
    for(const y of [-1,1]){
        rod([lx*.55,y*1.2,t+1.9],[lx*.55,y*1.35,t+1.9],.42,.42,P.suit,8);
        const s=heavy?1.35:1;
        if(K)loft([plate(lx*.55,y*1.32,t+1.8,1*s,.75*s,.25),plate(lx*.55,y*1.3,t+2.3,.85*s,.6*s,.2)],P.armL);
        else{   // Veyran: a black ribbed panel hanging down and out from each shoulder
            const a=[lx*.55+.6*s,y*1.15,t+2.4],b=[lx*.55-.6*s,y*1.15,t+2.4],c=[lx*.55-.7*s,y*(1.75+.3*s),t+.9],d=[lx*.55+.7*s,y*(1.75+.3*s),t+.9];
            const q=y>0?[a,b,c,d]:[b,a,d,c];m.loft([q,q.map(([x,yy,z])=>[x,yy+y*.14,z])],VS.panel);
            m.rod(a.map((v,i)=>(v+b[i])/2),d.map((v,i)=>(v+c[i])/2),.07,.07,VS.rib,4);
        }
    }
    if(K)box(lx*.55,-1.32,t+2.32,.9,.5,.06,P.band,.1);else m.sidePlate([[lx*.3-.3,t+1.4],[lx*.3+.3,t+1.4],[lx*.3+.3,t+1.9],[lx*.3-.3,t+1.9]],-1.06,-.05,P.band);
    const hx=lx*.7+.1,hz=t+2.75;
    rod([hx,0,t+2.3],[hx,0,hz],.38,.38,P.suit,8);
    if(K){
        sphere(m,[hx,0,hz+.75],.85,P.arm,10);
        box(hx+.35,0,hz+.35,.75,1.25,.75,P.armL,.2);
        face(m,[[hx+.76,-.48,hz+.45],[hx+.76,.48,hz+.45],[hx+.76,.48,hz+1],[hx+.76,-.48,hz+1]],KS.glass);
        box(hx+.82,0,hz+.98,.36,1.15,.16,P.armD,.05);
        box(hx+.15,0,hz+1.55,.9,.25,.12,P.band,.04);
    }else{
        loft([plate(hx,0,hz,1.6,1.4,.35),plate(hx-.05,0,hz+.85,1.45,1.3,.35)],P.arm);
        loft([plate(hx-.1,0,hz+.85,1.1,1.05,.3),plate(hx-.15,0,hz+1.35,.9,.85,.25)],P.armL);
        box(hx-.25,0,hz+1.35,1.3,.26,.8,P.armD,.04);
        face(m,[[hx+.81,-.55,hz+.1],[hx+.81,.55,hz+.1],[hx+.81,.55,hz+.75],[hx+.81,-.55,hz+.75]],VS.panel);
        face(m,[[hx+.83,-.45,hz+.5],[hx+.83,.45,hz+.5],[hx+.83,.45,hz+.62],[hx+.83,-.45,hz+.62]],VS.glass);
    }
    if(kit!=='lightPack'){
        if(K){box(-1.05,0,t+.8,.8,1.5,1.5,P.armD,.25);rod([-1.3,0,t+.7],[-1.3,0,t+2.5],.42,.42,P.armL,8);box(-1.3,0,t+1.9,.9,.9,.16,P.band,.06)}
        else box(-1.05,0,t+.75,.7,1.7,1.7,kit==='engineer'?P.arm:P.armD,.1);
    }
    if(kit==='engineer'){box(-1.15,0,t+2.4,.9,1.4,.5,P.armD,.2);rod([-1.3,.55,t+2.9],[-1.3,.55,t+5],.06,.05,P.gunL,6);rod([-1.55,-.55,t+.6],[-1.55,-.75,t+3.2],.1,.1,P.gunL,6);box(-1.6,-.8,t+3.25,.3,.6,.7,P.gunL)}
    if(kit==='grenades')for(const y of [-.6,0,.6])box(lx*.55+.75,y,t+1.45,.35,.42,.5,P.armD,.08);
    if(heavy){
        if(K){rod([1.5,-1.2,t+1],[1.75,-1.2,t+1],1.5,1.5,P.armL,10);rod([1.76,-1.2,t+1],[1.8,-1.2,t+1],.9,.9,P.band,10)}
        else{const q=[[1.4,-.2,t-.7],[1.4,-2,t-.7],[1.4,-2,t+2.6],[1.4,-.2,t+3.1]];m.loft([q,q.map(([x,y,z])=>[x+.25,y,z])],VS.panel);m.rod([1.66,-1.1,t-.5],[1.66,-1.1,t+2.8],.08,.08,VS.rib,4)}
    }
    const sh=[lx*.55,0,t+1.95];
    if(kit==='grenades'){
        rod([sh[0],-1.3,sh[2]],[sh[0]+.4,-1.5,sh[2]+2.6],.3,.28,P.suit,8);box(sh[0]+.45,-1.5,sh[2]+2.6,.7,.7,.7,P.armD,.2);
        rod([sh[0],1.3,sh[2]],[sh[0]+1.1,.7,sh[2]-.6],.3,.28,P.suit,8);
        rod([sh[0]+1.4,.6,sh[2]-.5],[sh[0]-.4,.6,sh[2]-.9],.14,.14,P.gun,6);
    }else if(support){
        rod([sh[0],1.3,sh[2]],[sh[0]+.9,.95,sh[2]+.1],.3,.28,P.suit,8);rod([sh[0],-1.3,sh[2]],[sh[0]+.8,-.2,sh[2]-.2],.3,.28,P.suit,8);
        if(K){rod([sh[0]+3.4,1.05,sh[2]+.35],[sh[0]-1.4,1.05,sh[2]+.35],.36,.36,P.gun,10);rod([sh[0]+1,1.05,sh[2]+.35],[sh[0]+.2,1.05,sh[2]+.35],.6,.6,P.gunL,10);rod([-1.3,.6,t+1.2],[sh[0],1.05,sh[2]],.08,.08,P.gunL,4)}
        else{box(sh[0]+.9,1.05,sh[2]-.05,4.2,.55,.8,P.gun,.15);box(sh[0]+3.2,1.05,sh[2]+.15,1.2,.4,.4,P.gunL,.08)}
        box(sh[0]+.2,1.05,sh[2]+.1,1.4,.7,.6,P.gunL,.15);
    }else{
        const len=smg?1.8:2.8,drop=smg?.2:-.55;
        rod([sh[0],1.3,sh[2]],[sh[0]+.8,.7,sh[2]-.5],.3,.28,P.suit,8);rod([sh[0],-1.3,sh[2]],[sh[0]+1.2,.2,sh[2]-.35],.3,.28,P.suit,8);
        if(K)rod([sh[0]+.1,.5,sh[2]-.7],[sh[0]+.1+len,.5,sh[2]-.7-drop*.3],smg?.17:.13,smg?.15:.12,P.gun,6);
        else box(sh[0]+.1+len/2,.5,sh[2]-.85,len,.24,.32,P.gun,.04);
        box(sh[0]+.3,.5,sh[2]-.95,smg?.8:1.1,.25,.45,P.gunL,.08);
    }
    return m.faces;
}
function face(m,v,c){m.face(v,c)}
kg.trooper=o=>trooper('k',o);
vg.trooper=o=>trooper('v',o);

// ===================== Roster rows =====================
// Every ground row in ../kestrel/roster-data.js (in-game names), with the new Kestrel and Veyran models for it.
const GROUND_ROWS=[
 ['Standard Infantry','trooper',{gun:'rifle'}],
 ['Infantry · Compact SMG package','trooper',{gun:'smg'}],
 ['Infantry · Support weapon package','trooper',{gun:'supportWeapon'}],
 ['Infantry · Grenade kit','trooper',{kit:'grenades'}],
 ['Infantry · Light field pack','trooper',{kit:'lightPack'}],
 ['Infantry · Protective gear','trooper',{kit:'protection'}],
 ['Infantry · Engineer kit','trooper',{kit:'engineer'}],
 ['Light Tank Chassis (bare)','light',{turret:false}],
 ['Light tracked tank · Light turret, Standard gun','light',{}],
 ['Light tracked tank · Secondary gun, Appliqué armor, Upgraded engine','light',{kit:'secondary',armor:'armor',engine:'engine'}],
 ['Medium tracked tank · Medium turret, Standard gun','medium',{}],
 ['Heavy tracked tank · Heavy turret, Heavy cannon','heavy',{}],
 ['Wheeled gun vehicle · Light turret, Standard gun','gunCar',{}],
 ['Lynx Scout','scout',{}],
 ['Lynx Scout · Light roof gun','scout',{gun:'crewGun'}],
 ['Marten Carrier','carrier',{}],
 ['Marten Carrier · Light roof gun','carrier',{gun:'crewGun'}],
 ['Marten Carrier · Infantry-support turret','carrier',{gun:'supportTurret'}],
 ['Ridge towed artillery · Short-range field gun','towed',{family:'fieldGun'}],
 ['Ridge towed artillery · Medium-range howitzer','towed',{family:'howitzer'}],
 ['Ridge towed artillery · Long-range howitzer','towed',{family:'longHowitzer'}],
 ['Bracken wheeled chassis (bare)','bracken',{family:'none'}],
 ['Bracken field gun','bracken',{family:'fieldGun'}],
 ['Bracken howitzer','bracken',{family:'howitzer'}],
 ['Cairn tracked chassis (bare)','cairn',{family:'none'}],
 ['Cairn field gun','cairn',{family:'fieldGun'}],
 ['Cairn howitzer','cairn',{family:'howitzer'}],
 ['Cairn long-range howitzer','cairn',{family:'longHowitzer'}],
 ['Cairn Rocket Launcher','cairn',{family:'rocket'}]
];
