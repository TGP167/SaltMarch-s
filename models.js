// Faceted 3D miniatures, rasterized at low resolution for crisp pixel silhouettes.
'use strict';
const modelImages = new Map(), modelBounds = new Map();
const MODEL_SIZE = 80;
const modelAnchor={x:39/MODEL_SIZE,y:60/MODEL_SIZE};
const detailedVehicles=new Set(['tank','scout','carrier','truck','hauler','wheelgun','trackgun','gun']);
// Every ground vehicle, the infantry and the aircraft use twice the voxel density (same physical size), so wheels, tread edges,
// armour panels and camouflage stay crisp.
const fineVehicles=new Set(['tank','trackgun','cairnMedium','wheelgun','gun','scout','carrier','truck','hauler','infantry',...Object.keys(balance.aircraft)]);
// Aircraft render in a wider frame (modelSpan times the usual square) so long airframes and wide wings are never
// clipped; the map draws them at figure size times the same span, so every aircraft keeps one shared scale.
const modelSpan=type=>balance.aircraft[type]?1.7:1;
const modelRasterSize=type=>Math.round((fineVehicles.has(type)?240:detailedVehicles.has(type)?120:MODEL_SIZE)*modelSpan(type));
// On the map the Lynx and Marten are rasterised on the map's art grid (one model pixel per art pixel), so shrinking the
// fine raster to figure size does not scramble their roof fittings.
const mapRaster=(part,size)=>part.type==='scout'||part.type==='carrier'||part.type==='truck'||part.type==='hauler'?artRaster(size):0;
const modelMuzzles=new Map(), combatModelKeys=new Set();
const buildingKinds=['barracks','factory','works','armory','airfield'];
const additionKinds=['barracks2','factory2','works2'];
const houseRoofs={cottage:'#9f7058',shaleHouse:'#657674',farmhouse:'#867859',barn:'#875c49',pumpHouse:'#7d8477'};
const sceneryKinds=[...Object.keys(houseRoofs),'workshop','millShed','storageTank','silo','crates','steelStack','loadingCanopy','warehouse','townHall','longhouse','townTower'];

function miniature(type, side, stride, design={}, rig={}) {
    // The armoured family (tracked tanks and launchers: armour-models.js) and the rest of the ground roster in its style
    // (scout car, carrier, wheeled gun vehicle, Bracken, Cairn, towed guns: vehicle-models.js).
    if(familyModel(type,design))return familyFaces(type,side,{...design,...(type==='tank'?tankFitting(design):{})},rig);
    if(reliefKinds.includes(type))return reliefScenery(type,design.roof);   // relief-map trees and rocks (relief-art.js)
    const faces = [], green = side ? '#837c6b' : '#687461';
    const fatigues = side ? '#7b7567' : '#6b7263', cloth = side ? '#47463f' : '#444940';
    const marking = side ? '#99917c' : '#98a18e', steel = '#56605e', rubber = '#313935';
    const armorEdge=side?'#938873':'#788473',hullShade=side?'#605c51':'#4f594c';
    const gasket='#303934',lens='#607576',grease='#484e45',tireEdge='#3e453d';
    let turn=null;
    function face(vertices, color) {
        faces.push({vertices:turn?vertices.map(turn):vertices,color});
    }
    // Join matching cross-sections, including their end caps.
    function loft(rings,color) {
        const last=rings.length-1, count=rings[0].length;
        face(rings[0].slice().reverse(),color);
        for(let j=0;j<last;j++) for(let i=0;i<count;i++){
            const k=(i+1)%count;
            face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color);
        }
        face(rings[last],color);
    }
    function oval(x,y,z,rx,ry,n=10){
        return Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;return [x+rx*Math.cos(a),y+ry*Math.sin(a),z]});
    }
    function body(sections,color,n=10){loft(sections.map(r=>oval(...r,n)),color)}
    function plate(x,y,z,length,width,cut){
        const a=length/2,b=width/2;
        return [[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b]].map(([i,j])=>[x+i,y+j,z]);
    }
    function panel(x,y,z,l,w,h,color){loft([plate(x,y,z,l,w,.04),plate(x,y,z+h,l,w,.04)],color)}
    function rod(a,b,r,t,color,n=8){
        const v=b.map((c,i)=>c-a[i]),len=Math.hypot(...v),u=v.map(c=>c/len);
        const h=Math.hypot(u[0],u[1]),p=h?[-u[1]/h,u[0]/h,0]:[1,0,0];
        const q=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]];
        loft([a,b].map((c,j)=>Array.from({length:n},(_,i)=>c.map((k,d)=>k+(j?t:r)*(p[d]*Math.cos(i*2*Math.PI/n)+q[d]*Math.sin(i*2*Math.PI/n))))),color);
    }
    function barrel(a,b,r,t,color,options={}){
        const {key='primary',kick=0,raise=0,sides=8}=options;
        const move=([x,y,z])=>[x-kick,y,z+raise];
        const start=move(a),end=move(b);
        rod(start,end,r,t,color,sides);
        if(rig.muzzles)rig.muzzles[key]=(turn?[turn(start),turn(end)]:[start,end]);
    }
    // A flat slab from a counter-clockwise outline in plan view (wings and tailplanes).
    function slab(outline,z,t,color){loft([outline.map(([x,y])=>[x,y,z]),outline.map(([x,y])=>[x,y,z+t])],color)}
    if(additionKinds.includes(type)){
        const roof=type==='barracks2'?'#788163':type==='factory2'?'#5d6c73':'#8d8064';
        panel(0,0,0,22,16,.26,'#77776b');
        if(design.construction){
            panel(-1,0,.27,17,11,.5,'#a6a08a');
            for(const x of [-8,0,7])for(const y of [-5,5])panel(x,y,.75,.6,.6,3.1,'#a38558');
            return faces;
        }
        const h=type==='factory2'?6:3.7;
        panel(-1,0,.27,16,10,h,'#9d967e');
        for(const y of [-4,0,4])panel(7.05,y,1,.22,1.8,h*.64,'#394941');
        face([[-9.7,-5.8,h],[7.7,-5.8,h],[7.7,0,h+2],[-9.7,0,h+2]],roof);
        face([[-9.7,0,h+2],[7.7,0,h+2],[7.7,5.8,h],[-9.7,5.8,h]],roof);
        for(const x of [-9.05,7.03])face([[x,-5,h],[x,5,h],[x,0,h+2]],'#9d967e');
        if(type==='barracks2'){
            for(const x of [-6,-2,3])panel(x,5.08,1.6,2,.24,1.55,'#40524b');
        }else if(type==='factory2'){
            panel(7.1,0,.35,.19,4.5,3.6,'#505957');
            for(const x of [-6,-3,0])panel(x,0,h+1.9,.9,1.5,1,'#70868a');
        }else{
            face([[-8,4.6,3.9],[7,4.6,3.9],[7,7.4,2.75],[-8,7.4,2.75]],'#666f64');
            for(const x of [-7,6])panel(x,7.2,.28,.5,.5,2.5,'#636755');
            panel(4,6,.29,2.2,1.5,1.1,'#b2976e');
        }
        return faces;
    }
    if(sceneryKinds.includes(type)){
        landscapeMiniature(type,{face,panel,body},design.roof);
        return faces;
    }
    if(buildingKinds.includes(type)){
        buildingMiniature(type,design.construction,{face,panel});
        return faces;
    }
    if(balance.aircraft[type]){
        // Aircraft (aircraft-models.js). A bank rolls the whole airframe about its long axis, then a pitch tips the
        // nose up (positive) or down. The camouflage keeps its unrotated reference, so the pattern stays on the skin.
        const list=aircraftMiniature(type,side,design);
        if(!design.bank&&!design.pitch)return list;
        const c=Math.cos(design.bank||0),sn=Math.sin(design.bank||0),cp=Math.cos(design.pitch||0),sp=Math.sin(design.pitch||0),pivot=3;
        return list.map(f=>({...f,vertices:f.vertices.map(([x,y,z])=>{
            const y1=y*c-(z-pivot)*sn,z1=y*sn+(z-pivot)*c;
            return [x*cp-z1*sp,y1,pivot+x*sp+z1*cp];
        })}));
    }
    if(type==='sub'||type==='cutter'){
        const deck=green,glass='#55747a';
        {
            const sub=type==='sub';
            loft([plate(0,0,0,20,3,1),plate(0,0,2.3,27,5.4,2.65),plate(-.5,0,3,sub?19:24,4,1.95)],sub?rubber:steel);
            loft([plate(-1,0,3,sub?5:10,3,1),plate(-1,0,sub?5.7:6,sub?3:6,2.4,.8)],deck);
            if(!sub){panel(.5,0,5.8,2.6,2.5,.75,glass);rod([-3,0,5],[-3,0,10],.35,.18,steel);panel(-3,0,9.4,1,4,.5,steel)}
            if(sub){for(const side of [-1,1])face([[-9,0,2],[-12,4*side,1],[-8,3*side,1.2]],steel)}else{panel(-4,0,5.1,2,1.8,2.6,steel);body([[7.2,0,3,1.6,1.3],[7.2,0,4.4,1,.85]],deck)}
            if(sub)rod([0,0,5],[0,0,7],.25,.18,steel);
        }
        return faces;
    }
    // Infantry (infantry-models.js). Every ground vehicle is drawn by armour-models.js or vehicle-models.js (familyModel above).
    infantryMiniature(side,stride,design,rig,{face,loft,body,rod,panel,plate,barrel});
    return faces;
}
function landscapeMiniature(kind,{face,panel,body},roofIndex=0){
    const stone='#b8aa8d',trim='#57584b',glass='#475c5b';
    function building(length,width,height,color){
        panel(0,0,0,length+1,width+1,.26,'#8b8370');
        panel(0,0,.26,length,width,height-.26,color);
    }
    function roof(x0,x1,y0,y1,eave,rise,color,sawtooth=false){
        const mid=sawtooth?y1:(y0+y1)/2,peak=eave+rise;
        face([[x0,y0,eave],[x1,y0,eave],[x1,mid,peak],[x0,mid,peak]],color);
        face([[x0,mid,peak],[x1,mid,peak],[x1,y1,eave],[x0,y1,eave]],sawtooth?'#78928a':color);
        for(const x of [x0,x1])face([[x,y0,eave],[x,y1,eave],[x,mid,peak]],sawtooth?stone:'#ab9e83');
    }
    if(kind==='storageTank'||kind==='silo'){
        const silo=kind==='silo',r=silo?3.3:7,h=silo?10:7.2;
        body([[0,0,0,r+1,r+1],[0,0,.4,r+1,r+1]],'#797c6a',16);
        body([[0,0,.4,r,r],[0,0,h,r,r],[0,0,h+1.4,r*.78,r*.78]],silo?'#b4aa8e':'#b8c5bc',16);
        body([[0,0,h+1.4,1,1],[0,0,h+2,1,1]],'#828b7c');
        if(!silo){
            panel(0,0,2.5,r*2+.07,.7,.36,'#6e847a');
            panel(r-.3,0,.5,.28,1.2,h-.2,'#778273');
        }
    }else if(kind==='crates'||kind==='steelStack'){
        if(kind==='crates'){
            for(const [x,y,w,h] of [[-4,-2,4,2.3],[1,-2,4,3.5],[4,3,4,2.2],[-2,3,4,2.5]]){
                panel(x,y,0,w,w,h,'#9b7950');
                panel(x,y,h,w*.25,w,.2,'#c3a77a');
            }
        }else{
            for(const y of [-3,-1,1,3])for(const z of [.18,1.02,1.86])
                panel(z*.32,y,z,13,.94,.68,'#9caaab');
        }
    }else if(kind==='loadingCanopy'){
        panel(0,0,0,15,7,.42,'#a39576');
        for(const x of [-6.5,6.5])for(const y of [-2.5,2.5])panel(x,y,.4,.55,.55,4,'#706c56');
        face([[-8,-4,5],[8,-4,5],[8,4,4.2],[-8,4,4.2]],'#7e9891');
        panel(0,4,4.05,16,.54,.33,'#525f58');
    }else if(kind==='townHall'||kind==='longhouse'||kind==='townTower'){
        const hall=kind==='townHall',tower=kind==='townTower',l=tower?7:hall?17:19,w=tower?7:hall?11:8,h=tower?11:5;
        const tile=[houseRoofs.cottage,houseRoofs.shaleHouse,houseRoofs.farmhouse][roofIndex];
        building(l,w,h,stone);
        roof(-l/2-.6,l/2+.6,-w/2-.6,w/2+.6,h,tower?4:3,tile);
        panel(0,w/2+.08,.28,2.6,.28,3.2,trim);
        for(const x of (tower?[0]:[-l*.35,l*.34]))panel(x,w/2+.08,tower?7:2,2,.24,1.8,glass);
        panel(l/2+.06,0,h-3,.25,2.3,1.8,glass);
        if(hall){
            panel(-3,0,6,4,4,4.5,stone);panel(-3,2,8.1,1.8,.22,1.6,trim);
            roof(-5.6,-.4,-2.6,2.6,10.5,2.4,tile);
        }
    }else if(kind==='warehouse'){
        building(15,11,5.5,'#aa9373');
        roof(-8,8,-6,6,5.5,2.5,'#997e65');
        panel(3,5.6,.3,4,.25,3.45,'#52574a');
        panel(3,5.8,3.84,5,.5,.45,'#b8a17f');
    }else if(kind==='workshop'){
        building(23,15.1,5,'#ab9678');
        for(let y=-8;y<8;y+=8)roof(-12,12,y,y+8,5,3.2,'#82735f',true);
        for(const x of [-8,0,8]){
            panel(x,7.61,.34,3.4,.17,3.05,'#414e45');
            panel(x,7.71,.73,2.7,.13,1.92,'#626958');
            panel(x,8.05,3.36,4.3,.76,.51,'#bdad91');
            panel(x-1.97,8.05,.31,.65,.72,3.08,'#aa997e');
            panel(x+1.97,8.03,.31,.54,.67,3.06,'#847962');
        }
        panel(-8,9.6,.05,4.75,3.5,.32,'#a69e87');
        panel(-8,11.2,.03,4.75,.57,.23,'#807761');
        panel(4,-5,6.35,3.1,2.2,.75,'#84958c');
        panel(4,-5,7.1,3.4,2.45,.3,'#a6ad96');
        panel(10.8,8.03,.35,.39,.4,4.2,'#756c5e');
    }else if(kind==='millShed'){
        building(29,15,6,'#827d69');
        roof(-15,15,-8,8,6,3.2,'#626e70');
        panel(14.6,0,.2,.22,6,4.4,'#3d4949');
        panel(15,0,4.6,.75,7,.4,'#a39d83');
        panel(-10,-4,6.2,2.2,2.2,6.1,'#847c69');
        panel(-10,-4,12.3,2.8,2.8,.6,'#9c9380');
        panel(-6,-3,7.7,10,.65,.48,'#889391');
    }else{
        const barn=kind==='barn',pump=kind==='pumpHouse';
        const length=barn?13:10,width=barn?8:7,height=barn?4.3:4.8;
        building(length,width,height,barn?'#9e795a':pump?'#a49d84':stone);
        roof(-length/2-.6,length/2+.6,-width/2-.5,width/2+.5,height,barn?3.7:3,houseRoofs[kind]);
        if(barn||pump)panel(length/2,0,.2,.17,barn?3.6:1.8,barn?3.1:2.4,trim);
        else panel(0,width/2,.2,2.15,.24,2.85,trim);
        for(const x of [-3,2.3])panel(x,width/2,2.1,1.8,.24,1.5,glass);
        if(!barn&&!pump){
            panel(-2,-1,5.9,1.3,1.3,2.6,'#887865');
            panel(-2,-1,8.45,1.7,1.7,.36,stone);
        }
    }
}
function buildingMiniature(kind,construction,{face,panel}){
    const wall='#a39c84',framework='#6d6b58',slate='#59686a',window='#33464a';
    const size=kind==='factory'?[30,23]:kind==='barracks'?[26,22]:kind==='airfield'?[34,19]:[23,19];
    panel(0,0,0,...size,.28,'#868577');
    if(construction){
        panel(0,0,.29,size[0]-4,size[1]-4,.5,'#a6a08a');
        for(const y of [-size[1]/2+3,size[1]/2-3]){
            panel(0,y,.76,size[0]-5,.52,.72,'#797764');
            for(const x of [-size[0]/2+4,0,size[0]/2-4])panel(x,y,.8,.52,.52,3.5,framework);
            panel(0,y,3.75,size[0]-6,.38,.4,'#958060');
        }
        return;
    }
    function gable(x,y,l,w,eave,ridge,color){
        const x0=x-l/2,x1=x+l/2,y0=y-w/2,y1=y+w/2;
        face([[x0,y0,eave],[x1,y0,eave],[x1,y,ridge],[x0,y,ridge]],color);
        face([[x0,y,ridge],[x1,y,ridge],[x1,y1,eave],[x0,y1,eave]],color);
        for(const edge of [x0,x1])face([[edge,y0,eave],[edge,y1,eave],[edge,y,ridge]],wall);
    }
    if(kind==='barracks'){
        panel(0,0,.29,23,4,.09,'#9c9179');
        for(const y of [-5.6,5.6]){
            panel(-1,y,.31,21,7.8,.11,'#666c58');
            panel(-1.5,y,.4,18,6.7,3.4,wall);
            gable(-1.5,y,19.5,7.7,3.8,5.45,'#787d63');
            for(const x of [-7,-4,0,3.5]){
                panel(x,y+3.38,1.8,1.75,.22,1.35,window);
                panel(x,y-3.38,1.8,1.75,.22,1.35,window);
            }
            panel(7.54,y,.42,.14,1.74,2.66,framework);
            panel(8.15,y,.29,1.15,2,.2,'#b5ab90');
            for(const x of [-4.5,1.5])panel(x,y,5.3,1.2,.83,.77,'#9eaa94');
        }
    }else if(kind==='armory'){
        panel(-3,0,.3,13,15,5.3,'#a1826e');
        gable(-3,0,14,16,5.6,7.8,'#6b7977');
        for(const x of [-7,-3,1])panel(x,7.54,2.6,2.3,.18,1.7,window);
        panel(3.55,0,.4,.25,6.6,4.2,'#414d49');
        panel(5.8,0,.3,4.6,9,1.15,'#928b77');
        face([[3.4,-4.8,5.5],[8.5,-4.8,4.8],[8.5,4.8,4.8],[3.4,4.8,5.5]],'#808f84');
        for(const y of [-4.4,4.4])panel(8.1,y,.45,.48,.48,4.4,framework);
        for(const [x,y,z] of [[7,6,.3],[9,3,.3],[7,6,1.9]]){
            panel(x,y,z,3,2.2,1.6,'#9c805b');panel(x,y,z+1.6,.64,2.2,.15,'#c2a57a');
        }
    }else if(kind==='airfield'){
        // A paved strip with centre marks along the front, an arched-roof hangar and a small control tower.
        panel(0,5,.29,33,6.2,.1,'#7f7f74');
        for(let x=-13.5;x<=13.5;x+=4.5)panel(x,5,.4,2.2,.42,.03,'#ddd6bf');
        for(const x of [-16,16])panel(x,5,.4,.4,4.6,.03,'#ddd6bf');
        panel(-5,-3.8,.3,13,9,.12,'#8e8a78');
        panel(-5,-3.8,.42,12,8.4,3.1,wall);
        for(let i=0;i<4;i++){
            const a0=i*Math.PI/4,a1=(i+1)*Math.PI/4,y=a=>-3.8-4.2*Math.cos(a),z=a=>3.52+2.6*Math.sin(a);
            face([[-11,y(a0),z(a0)],[1,y(a0),z(a0)],[1,y(a1),z(a1)],[-11,y(a1),z(a1)]],i%2?'#6f7d7b':'#7d8b88');
        }
        panel(1.05,-3.8,.42,.22,6.4,2.8,'#3f4a47');
        for(let z=.8;z<3;z+=.55)panel(1.12,-3.8,z,.1,6,.12,'#76827b');
        panel(9.5,-4.2,.3,3.2,3.2,5.4,wall);
        panel(9.5,-4.2,5.7,3.9,3.9,1.15,window);
        panel(9.5,-4.2,6.85,4.5,4.5,.32,slate);
        panel(13.5,-2.5,.3,.18,.18,4.2,framework);
        panel(14.2,-2.5,3.9,1.4,.32,.42,'#c4864c');
    }else if(kind==='factory'){
        panel(8.6,0,.29,12,17,.15,'#9a998c');
        panel(-4,0,.31,19,19.6,.11,'#686f60');
        panel(-4,0,.43,17.8,17,6.22,wall);
        const start=-9,step=6;
        for(let i=0;i<3;i++){
            const a=start+i*step,b=a+step;
            face([[-13.2,a,6.5],[5.2,a,6.5],[5.2,b,9.4],[-13.2,b,9.4]],slate);
            face([[-13.2,b,9.4],[5.2,b,9.4],[5.2,b,6.55],[-13.2,b,6.55]],'#74898a');
            for(const x of [-13.05,5.03])face([[x,a,6.48],[x,b,6.48],[x,b,9.38]],wall);
        }
        panel(5.08,0,.43,.4,9.1,4.65,'#373e3b');
        for(let z=1;z<4.7;z+=.64)panel(5.15,0,z,.11,7.65,.13,'#748177');
        panel(5.14,0,5.05,.25,8.75,.39,'#c0bba4');
        for(const y of [-5,5])panel(10,y,.45,6,.24,.05,'#c0b496');
    }else{
        panel(-1,0,.3,19,15,.11,'#6e7260');
        panel(-3.5,-1,.4,12,7.1,.17,'#575a4e');
        panel(-9.2,-1,.51,.6,8,4.28,wall);
        for(const y of [-4.48,2.48])panel(-3.5,y,.51,12,1.04,4.28,wall);
        panel(-3.5,-1,4.38,12,8,.47,wall);
        gable(-3.5,-1,13.2,8.9,4.8,6.25,'#877965');
        panel(2.64,-1,4.02,.22,6.5,.72,'#ada17e');
        panel(-5.1,.42,.57,2.9,1.7,1.29,'#958369');
        face([[-9,3,4.65],[2.9,3,4.65],[2.9,7,3.17],[-9,7,3.17]],'#707d73');
        for(const x of [-8.5,2.55])panel(x,6.7,.42,.55,.55,2.8,framework);
        for(const [x,y] of [[6,-5],[6.4,-2.8],[5.8,4.5]])panel(x,y,.38,1.66,1.43,1.1,'#a58f65');
    }
}
function rasterModel(type,side,heading,stride,design={},rig={}){
    const size=rig.size||modelRasterSize(type),density=size/(MODEL_SIZE*modelSpan(type)),pixels=new Uint8ClampedArray(size*size*4);
    const depth=new Float32Array(size*size).fill(-Infinity);
    const scenery=buildingKinds.includes(type)||additionKinds.includes(type)||sceneryKinds.includes(type)||reliefKinds.includes(type);
    const c=Math.cos(heading),s=Math.sin(heading);
    const scale=(scenery?1.86:balance.aircraft[type]?3.05:['tank','scout','carrier','truck','hauler','wheelgun','trackgun','cairnMedium'].includes(type)?2.18:type==='infantry'?3.06:2.55)*density;
    const zoom=design.previewZoom||1;
    function project([x,y,z]){
        const h=x*s+y*c;
        return [size*modelAnchor.x+(x*c-y*s)*scale*zoom,size*modelAnchor.y+(h*.48-z*.877)*scale*zoom,h*.877+z*.48];
    }
    function triangle(a,b,d,rgb,world){
        const det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
        if(Math.abs(det)<.00001)return;
        const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),x1=Math.min(size-1,Math.ceil(Math.max(a[0],b[0],d[0])));
        const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),y1=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],d[1])));
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
            const px=x+.5-d[0],py=y+.5-d[1],u=((b[1]-d[1])*px+(d[0]-b[0])*py)/det;
            const v=((d[1]-a[1])*px+(a[0]-d[0])*py)/det,w=1-u-v;
            if(Math.min(u,v,w)<-.00001)continue;
            const z=u*a[2]+v*b[2]+w*d[2],i=y*size+x;
            if(z<depth[i])continue;
            depth[i]=z;
            // Writes channel by channel: this loop runs per pixel, and a temporary array per pixel was its main cost.
            const o=i*4;
            if(world){
                // Camouflaged faces: tint by the pattern at this pixel's model-space position.
                const [p,q,r]=world,t=camoTint(u*p[0]+v*q[0]+w*r[0],u*p[1]+v*q[1]+w*r[1],u*p[2]+v*q[2]+w*r[2]);
                pixels[o]=rgb[0]*t[0];pixels[o+1]=rgb[1]*t[1];pixels[o+2]=rgb[2]*t[2];pixels[o+3]=255;
            }else{pixels[o]=rgb[0];pixels[o+1]=rgb[1];pixels[o+2]=rgb[2];pixels[o+3]=rgb[3]}
        }
    }
    const pigment=new Map();
    for(const {vertices,color,camo,ref} of miniature(type,side,stride,design,rig)){
        const [a,b,d]=vertices;
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        const length=Math.hypot(nx,ny,nz);if(!length)continue;
        const sign=(nx*s+ny*c)*.877+nz*.48<0?-1:1;
        const light=.68+.52*Math.max(0,sign*(-.46*(nx*c-ny*s)+.24*(nx*s+ny*c)+.85*nz)/length);
        if(!pigment.has(color))pigment.set(color,[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)));
        const rgb=pigment.get(color).map(value=>Math.round(value*light)).concat(255);
        const p=vertices.map(project);
        for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],rgb,camo&&[ref[0],ref[i],ref[i+1]]);
    }
    if(rig.muzzles)for(const [key,points] of Object.entries(rig.muzzles))rig.muzzles[key]=points.map(project);
    return pixels;
}
function modelFrame(u,angle,step,action={}){
    const direction=a=>(Math.round(a*8/Math.PI)%16+16)%16;
    const heading=direction(angle),stride=u.type==='infantry'?step:0;
    const fit=u.type==='tank'?tankFitting(u):u;
    const stage=action.stage||0;
    const swivel=u.type==='tank'&&action.aim!==undefined?(direction(action.aim)-heading)*Math.PI/8:0;
    return {heading,stride,stage,swivel,key:[u.type,u.side,heading,stride,u.base,fit.turret,fit.gun,u.kit,
        u.armor,u.engine,u.gunFamily,Number(!!u.longGun),u.previewZoom||1,Number(!!u.construction),Number(!!u.bareChassis),stage,swivel,
        u.gear?1:0,u.haul||'',u.blade??'',u.exhaust||0,u.ramp?1:0,u.bank||0,u.pitch||0].join('/')};
}
function modelImage(u,angle,step,frame=modelFrame(u,angle,step),raster=0){
    // Map scenery passes a raster size that puts model pixels on the map's art grid.
    const {heading,stride,stage,swivel}=frame,key=raster?frame.key+'@'+raster:frame.key;
    if(!modelImages.has(key)){
        const size=raster||modelRasterSize(u.type),canvas=document.createElement('canvas');
        canvas.width=canvas.height=size;
        const muzzles={};
        const pixels=rasterModel(u.type,u.side,heading*Math.PI/8,stride,u,{stage,swivel,muzzles,size:raster||undefined});
        let left=size,right=0;
        for(let i=3;i<pixels.length;i+=4)if(pixels[i]){
            const x=((i-3)/4)%size;
            left=Math.min(left,x);
            right=Math.max(right,x+1);
        }
        modelBounds.set(key,{left:left/size,right:right/size});
        modelMuzzles.set(key,muzzles);
        canvas.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0);
        modelImages.set(key,canvas.toDataURL());
        if(stage||swivel||u.blade!==undefined||u.exhaust||u.bank||u.pitch){
            combatModelKeys.add(key);
            if(combatModelKeys.size>384){
                const oldest=combatModelKeys.values().next().value;
                combatModelKeys.delete(oldest);modelImages.delete(oldest);modelBounds.delete(oldest);modelMuzzles.delete(oldest);
            }
        }
    }
    return modelImages.get(key);
}

// Preview boxes (research cards, panels, production rows) show an aircraft enlarged uniformly to fill the box: the
// zoom comes from its rendered bounds, so proportions are kept and neither side is clipped.
function aircraftPreviewZoom(type){
    const u={type,side:0},key=modelFrame(u,.58,0).key;
    if(!modelBounds.has(key))modelImage(u,.58,0);
    const {left,right}=modelBounds.get(key),a=modelAnchor.x;
    return Math.min(2.4,.94*a/(a-left),.94*(1-a)/(right-a));
}
function weaponMuzzle(part,angle,step,action,slot,pose,size){
    const frame=modelFrame(part,angle,step,action);
    if(!modelMuzzles.has(frame.key))modelImage(part,angle,step,frame);
    const barrel=modelMuzzles.get(frame.key)[slot];
    if(!barrel)return null;
    const [[x0,y0],[x,y]]=barrel,dx=x-x0,dy=y-y0;
    const resolution=modelRasterSize(part.type);
    return {x:pose.x+(x/resolution-modelAnchor.x)*size,y:pose.y+(y/resolution-modelAnchor.y)*size,
        angle:Math.atan2(dy,dx)};
}

function buildingImage(kind,construction=false,raster=0){
    return modelImage({type:kind,side:0,construction},.58,0,undefined,raster);
}
