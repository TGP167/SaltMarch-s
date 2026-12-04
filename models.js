// Faceted 3D miniatures, rasterized at low resolution for crisp pixel silhouettes.
'use strict';
const modelImages = new Map(), modelBounds = new Map();
const MODEL_SIZE = 80;
const modelAnchor={x:39/MODEL_SIZE,y:60/MODEL_SIZE};
const detailedVehicles=new Set(['tank','scout','carrier','wheelgun','trackgun']);
const modelRasterSize=type=>detailedVehicles.has(type)?120:MODEL_SIZE;
const modelMuzzles=new Map(), combatModelKeys=new Set();
const buildingKinds=['barracks','factory','works'];
const additionKinds=['barracks2','factory2','works2'];
const houseRoofs={cottage:'#9f7058',shaleHouse:'#657674',farmhouse:'#867859',barn:'#875c49',pumpHouse:'#7d8477'};
const sceneryKinds=[...Object.keys(houseRoofs),'workshop','millShed','storageTank','silo','crates','steelStack','loadingCanopy','warehouse'];

function miniature(type, side, stride, design={}, rig={}) {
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
    function hatch(x,y,z,l,w){
        loft([plate(x,y,z,l+.28,w+.28,.38),plate(x,y,z+.18,l+.28,w+.28,.38)],gasket);
        loft([plate(x,y,z+.17,l,w,.34),plate(x,y,z+.39,l-.14,w-.14,.29)],armorEdge);
        panel(x-l*.43,y,z+.36,.35,w*.62,.15,steel);
        panel(x+l*.25,y,z+.39,.18,w*.31,.17,hullShade);
    }
    function frontVisionPort(x,y,z,w,h){
        panel(x,y,z,.17,w+.36,h+.32,armorEdge);
        panel(x+.10,y,z+.14,.09,w,h,gasket);
        panel(x+.15,y,z+.20,.05,w-.23,h*.40,lens);
        panel(x+.18,y,z+h+.09,.20,w+.30,.19,hullShade);
    }
    function sideVisionPort(x,y,z,w,h){
        const flank=Math.sign(y);
        panel(x,y,z,w+.36,.17,h+.32,armorEdge);
        panel(x,y+flank*.10,z+.14,w,.09,h,gasket);
        panel(x,y+flank*.15,z+.20,w-.23,.05,h*.40,lens);
        panel(x,y+flank*.18,z+h+.09,w+.30,.20,.19,hullShade);
    }
    function towEyes(x,z,width){
        for(const flank of [-1,1]){
            const y=flank*width;
            panel(x,y,z,.42,.93,.34,hullShade);
            for(const side of [-1,1])panel(x+.27,y+side*.25,z+.04,.46,.15,.29,steel);
            panel(x+.48,y,z+.05,.15,.56,.27,steel);
        }
    }
    function wheelRunningGear(axles,{radius=2.19,inside=3.03,outside=5.04}={}){
        for(const flank of [-1,1])for(const x of axles){
            const axle=y=>[x,flank*y,radius];
            rod(axle(inside),axle(inside+.23),radius*.88,radius,rubber,12);
            rod(axle(inside+.23),axle(outside-.25),radius,radius,rubber,12);
            rod(axle(outside-.25),axle(outside),radius,radius*.88,tireEdge,12);
            rod(axle(outside),axle(outside+.09),radius*.55,radius*.52,hullShade,12);
            rod(axle(outside+.09),axle(outside+.18),radius*.42,radius*.36,armorEdge,12);
            rod(axle(outside+.18),axle(outside+.24),radius*.19,radius*.16,steel,8);
            for(let i=0;i<12;i++){
                const angle=(i+.5)*Math.PI/6,radial=radius*Math.cos(Math.PI/12)-.015;
                const tread=(u,y)=>[x+Math.cos(angle)*radial-Math.sin(angle)*u,flank*y,
                    radius+Math.sin(angle)*radial+Math.cos(angle)*u];
                face([tread(-.11,inside+.41),tread(.12,inside+.39),
                    tread(.34,outside-.31),tread(.10,outside-.29)],grease);
            }
        }
    }
    function trackedRunningGear({halfLength=10,spacing=4.15,width=2.35,height=4.82}={}){
        const length=halfLength,outer=[[-length,2.44],[-length+.66,1.08],[-length+1.92,.04],
            [length-1.85,.04],[length-.59,1.19],[length,2.53],[length-.60,3.85],[length-1.85,height],
            [-length+1.52,height],[-length+.47,3.84]];
        const inner=outer.map(([x,z])=>[x*.924,2.46+(z-2.46)*.754]);
        for(const flank of [-1,1]){
            const edge=flank*(spacing+width/2),inboard=flank*(spacing-width/2);
            const at=([x,z],y)=>[x,y,z];
            for(let i=0;i<outer.length;i++){
                const j=(i+1)%outer.length,a=outer[i],b=outer[j],c=inner[i],d=inner[j];
                face([at(a,edge),at(b,edge),at(b,inboard),at(a,inboard)],i%3===0?grease:rubber);
                face([at(c,inboard),at(d,inboard),at(d,edge),at(c,edge)],gasket);
                for(const y of [edge,inboard])face([at(a,y),at(b,y),at(d,y),at(c,y)],tireEdge);
            }
            for(let i=0;i<6;i++){
                const x=(i-2.5)*length*.309,end=i===0||i===5,z=end?2.66:2.16,r=end?1.51:1.42;
                const axle=y=>[x,y,z];
                rod(axle(inboard-.06*flank),axle(edge-.06*flank),r,r,tireEdge,12);
                rod(axle(edge-.06*flank),axle(edge+.04*flank),r*.81,r*.74,hullShade,12);
                rod(axle(edge+.04*flank),axle(edge+.10*flank),r*.56,r*.49,armorEdge,12);
                rod(axle(edge+.10*flank),axle(edge+.15*flank),r*.21,r*.20,steel,8);
            }
            for(let x=-length+2;x<length-1.7;x+=.88){
                panel(x,flank*spacing,.045,.45,width+.04,.075,grease);
                panel(x,flank*spacing,height-.018,.33,width+.04,.096,grease);
            }
            const y=flank*(spacing+.10);
            loft([plate(-.2,y,height+.21,length*1.89,width+.32,.59),
                plate(-.2,y,height+.57,length*1.83,width+.30,.48)],green);
            panel(-.2,flank*(spacing+width*.54),height+.24,length*1.54,.21,.24,armorEdge);
        }
    }
    // Silhouette-defining equipment is separate from the body and suspension.
    function turretModule(heavy){
        const wheeled=design.base==='wheeled',top=heavy?10.12:wheeled?9.28:9.64;
        const width=heavy?9.28:wheeled?6.48:7.36,length=heavy?12.3:wheeled?9.2:10.05;
        body([[1,0,6.75,width*.53,width*.51],[1,0,7.14,width*.53,width*.51]],hullShade,14);
        loft([plate(.15,0,7.10,length-.72,width-.3,1.48),plate(.24,0,7.59,length,width,1.72),
            plate(-.13,0,top-.39,length-1.49,width-1.47,1.28),plate(-.36,0,top,length-1.80,width-1.81,1.1)],green);
        panel(-1.65,-.75,top,3.47,2.02,.38,hullShade);
        hatch(-1.6,-.76,top+.34,2.62,1.68);
        panel(1.67,-1.56,top-.03,1.15,1.14,.51,green);
        frontVisionPort(2.22,-1.56,top+.06,.84,.24);
        panel(.04,1.58,top,.75,1.31,.24,steel);
        const sideAt=z=>width*.5-.735*(z-7.59)/(top-.39-7.59)+.018;
        for(const flank of [-1,1]){
            face([[-.93,flank*sideAt(7.81),7.81],[.52,flank*sideAt(7.81),7.81],
                [.52,flank*sideAt(8.18),8.18],[-.93,flank*sideAt(8.18),8.18]],marking);
        }
        panel(-2.17,1.33,top-.04,.51,.42,.22,hullShade);
        rod([-2.17,1.33,top+.15],[-3.00,1.46,top+3.27],.13,.069,rubber);
        if(heavy){
            loft([plate(-5.26,0,7.44,2.9,6.5,.45),plate(-4.96,0,9.44,2.55,6.8,.42)],hullShade);
            for(const y of [-2.05,2.05])panel(-5.15,y,9.44,2.04,1.88,.31,armorEdge);
        }
    }
    function infantryKit(){
        // Angular carrier, rigid comms pack, sealed visor and shoulder ID plates.
        loft([plate(.8,0,10.4,3.6,4.6,.6),plate(.7,0,13.8,4.4,5.35,.85),
              plate(.65,0,14.65,3.7,4.65,.85)],green);
        panel(2.65,0,12.5,.45,2.55,.55,marking);
        loft([plate(-2.8,0,10,2.3,3.6,.5),plate(-2.8,0,14.8,2.5,4,.55)],cloth);
        rod([-3.3,1.35,14.3],[-3.7,1.35,17.15],.18,.1,steel);
        loft([plate(.9,0,16.35,3.65,3.3,.6),plate(.65,0,18.8,4.5,3.95,.85),
              plate(.3,0,19.85,3.1,2.95,.75)],green);
        panel(2.75,0,17.15,.38,3.25,1.02,rubber);
        panel(2.97,0,17.45,.17,2.95,.44,marking);
        for(const flank of [-1,1]){
            panel(1.68,flank*1.79,17.45,2,.23,.42,marking);
            loft([plate(.25,flank*2.55,13.35,2.3,1.75,.35),
                  plate(.25,flank*2.55,14.65,2,1.6,.35)],green);
        }
    }
    function wheeledHull(scout=false){
        const length=scout?16.6:20.2,width=scout?7.0:8.8,fender=scout?3.95:4.53,top=scout?5.76:6.79;
        const axles=scout?[-5.02,5.34]:[-7.22,-2.48,2.48,7.22];
        panel(-.1,0,2.08,length*.77,width*.69,1.02,hullShade);
        loft([plate(-.38,0,2.62,length-3,width-2.05,1.20),plate(.07,0,4.33,length,width,1.42),
            plate(-.24,0,fender+.15,length-.59,width-.02,1.36),
            plate(-.9,0,top-.37,length-2.28,width-1.1,1.04),plate(-1,0,top,length-3.45,width-1.62,.91)],green);
        wheelRunningGear(axles,scout?{radius:1.99,inside:2.63,outside:4.37}:undefined);
        for(const flank of [-1,1]){
            const y=flank*(width/2+.05),split=scout?4.88:5.35;
            for(const x of [-split,split])loft([
                plate(x,y,fender+.06,length*.461,1.64,.51),
                plate(x-.10,y,fender+.48,length*.428,1.67,.52)],green);
            panel(-.22,y+flank*.73,fender+.13,length*.78,.17,.22,armorEdge);
            panel(length*.402,flank*width*.30,fender+.39,.77,.68,.38,'#c5bb96');
            panel(-length*.434,flank*width*.31,fender+.28,.57,.61,.29,side?'#a87566':'#997365');
            panel(-length*.34,y-flank*.07,fender+.60,2.65,.63,.33,hullShade);
        }
        towEyes(length*.465,3.35,width*.226);
        panel(-length*.305,.13,top+.015,length*.224,width*.54,.20,hullShade);
        for(let i=0;i<5;i++)panel(-length*.39+i*length*.043,.13,top+.206,.25,width*.47,.11,gasket);
        hatch(length*.234,1.48,top,2.24,1.85);
        frontVisionPort(length*.291,-1.30,top-.25,1.53,.26);
    }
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
        for(const y of [-4,0,4])panel(7.05,y,1,.16,1.35,h*.55,'#404e47');
        face([[-9.7,-5.8,h],[7.7,-5.8,h],[7.7,0,h+2],[-9.7,0,h+2]],roof);
        face([[-9.7,0,h+2],[7.7,0,h+2],[7.7,5.8,h],[-9.7,5.8,h]],roof);
        for(const x of [-9.05,7.03])face([[x,-5,h],[x,5,h],[x,0,h+2]],'#9d967e');
        if(type==='barracks2'){
            for(const x of [-6,-2,3])panel(x,5.08,1.6,1.45,.14,1.15,'#52645e');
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
        landscapeMiniature(type,{face,panel,body});
        return faces;
    }
    if(buildingKinds.includes(type)){
        buildingMiniature(type,design.construction,{face,panel});
        return faces;
    }
    if(mobileArtillery(type)){
        const wheeled=type==='wheelgun',glass='#4e6668';
        if(wheeled){
            panel(0,0,2.47,22.4,5.7,1.52,hullShade);
            wheelRunningGear([-8.06,-3.48,7.05],{radius:2.22,inside:2.67,outside:4.73});
            for(const flank of [-1,1]){
                loft([plate(7,flank*3.85,4.46,5.72,2.02,.6),plate(6.8,flank*3.85,4.87,5.28,1.96,.54)],green);
                loft([plate(-5.7,flank*3.91,4.47,10.9,2.06,.52),plate(-5.7,flank*3.91,4.87,10.44,2,.5)],green);
                panel(4.6,flank*4.27,2.78,2.6,.92,.25,steel);
                panel(7.08,flank*3.61,7.35,2.6,.22,1.87,gasket);
                panel(7.13,flank*3.75,7.63,2.08,.094,1.33,glass);
                panel(7.29,flank*3.79,7.61,.15,.10,1.32,armorEdge);
                panel(6.21,flank*3.64,6.76,.6,.16,.18,steel);
                panel(10.58,flank*2.61,4.86,.51,.9,.52,'#c5ba96');
                panel(-8.55,flank*3.26,5.42,2.9,.94,.67,hullShade);
            }
            loft([plate(7.05,0,4.43,7.58,7.05,.69),plate(7.12,0,6.77,7.34,7.25,.67),
                plate(6.66,0,7.31,6.94,7.19,.62),plate(6.21,0,9.93,5.9,6.55,.57),
                plate(6.13,0,10.19,5.57,6.23,.52)],green);
            for(const y of [-1.57,1.57]){
                face([[10.06,y-1.45,7.45],[10.06,y+1.45,7.45],[9.01,y+1.34,9.69],[9.01,y-1.34,9.69]],gasket);
                face([[10.03,y-1.23,7.66],[10.03,y+1.23,7.66],[9.11,y+1.15,9.48],[9.11,y-1.15,9.48]],glass);
            }
            panel(10.91,0,4.72,.24,2.7,1.51,gasket);
            for(const y of [-.77,-.37,.03,.43,.83])panel(11.05,y,4.81,.12,.095,1.26,steel);
            towEyes(10.63,3.63,2.22);
            hatch(5.8,-1.30,10.19,2.05,1.35);
            panel(-4.8,0,4.57,13.3,8.18,.74,green);
            for(const y of [-3.83,3.83]){
                panel(-5.0,y,5.22,12.37,.44,.55,hullShade);
                panel(-4.93,y,5.72,12.16,.46,.16,armorEdge);
            }
            for(const x of [-9.9,-8.35,-6.8,-5.25,-3.7,-2.15,-.6])panel(x,0,5.31,.16,6.74,.08,steel);
        }else{
            trackedRunningGear({halfLength:10.99,spacing:4.2,width:2.44,height:4.69});
            for(const flank of [-1,1]){
                panel(-5.67,flank*4.38,5.21,3.62,1.03,.66,hullShade);
                panel(-5.67,flank*4.43,5.81,3.43,1,.16,armorEdge);
                sideVisionPort(1.84,flank*4.06,8.58,2.12,.34);
            }
            loft([plate(-.14,0,3.26,18.7,7.6,1.45),plate(0,0,4.65,22,9.4,1.6),
                plate(-.6,0,6.57,20.0,8.82,1.36),plate(-1.0,0,7.05,18.6,8.4,1.19)],green);
            loft([plate(-.91,0,6.91,13.15,8.44,1.46),plate(-1.29,0,10.76,11.5,7.03,1.02),
                plate(-1.73,0,11.35,10.72,6.55,.87)],green);
            hatch(-3.71,1.13,11.34,2.94,2.32);
            panel(-.2,-1.6,11.22,2.1,1.52,.68,rubber);
            for(const x of [-9.58,-9.09,-8.59,-8.1])panel(x,0,7.015,.21,4.25,.14,hullShade);
            for(const y of [-3.1,3.1])panel(8.3,y,6.3,1,.65,.42,'#c5b085');
            towEyes(9.98,4.26,2.74);
        }
        const family=fittedArtilleryFamily(design);
        if(family==='none')return faces;
        const reach={fieldGun:13,howitzer:15.5,longHowitzer:18}[family];
        const options={kick:rig.stage===2?2.6:0};
        const mount=wheeled?[-4.8,0,9.65]:[4.6,0,8.8];
        if(wheeled){
            body([[-4.8,0,5.3,2.43,2.25],[-4.8,0,6,2.43,2.25]],rubber);
            loft([plate(-4.8,0,6,3.44,3.14,.46),plate(-4.63,0,9.43,2.83,2.80,.39)],green);
            loft([plate(-4.51,0,8.09,3.09,4.52,.56),plate(-4.32,0,10.78,2.48,3.78,.44)],steel);
            for(const y of [-2.35,2.35])rod([-6.38,y,5.57],[-5.27,y*.71,8.75],.27,.22,hullShade);
        }else{
            loft([plate(4.6,0,7.42,2.23,4.5,.56),plate(4.35,0,10.3,2.42,3.65,.6)],steel);
            panel(4.28,0,9.84,.96,3.21,.51,armorEdge);
        }
        const tip=[reach,0,(wheeled?13.4:11.1)+(reach-13)*.3];
        barrel(mount,tip,1.04,.5,steel,options);
        if(family!=='fieldGun')barrel([reach-1.3,0,tip[2]-.19],[reach+.25,0,tip[2]],.8,.7,rubber,options);
        return faces;
    }
    if(type==='scout'||type==='carrier'){
        const scout=type==='scout';
        wheeledHull(scout);
        if(scout){
            loft([plate(-.91,0,5.62,7.52,5.36,.80),plate(-1.17,0,7.43,5.87,4.55,.71),
                plate(-1.23,0,7.74,5.52,4.37,.59)],green);
            frontVisionPort(2.02,-1.04,6.52,1.47,.50);
            for(const y of [-2.31,2.31])sideVisionPort(-.9,y,6.81,2.33,.32);
            hatch(-2.12,-.52,7.72,2.42,1.53);
            rod([-4.58,1.87,6.25],[-5.19,1.99,9.96],.13,.067,rubber);
            panel(-6.45,1.71,5.61,1.95,1.20,.48,hullShade);
        }else{
            loft([plate(-2.35,0,6.36,14.5,7.73,.64),plate(-2.87,0,8.97,13.68,7.43,.61),
                plate(-3.16,0,10.31,12.1,6.51,.56),plate(-3.26,0,10.58,11.73,6.2,.48)],green);
            for(const y of [-1.44,1.44])hatch(-3.37,y,10.55,5.23,2.31);
            for(const flank of [-1,1]){
                for(const x of [-5.9,-2.48,.45])sideVisionPort(x,flank*3.66,8.32,1.03,.30);
                panel(-6.47,flank*3.98,6.66,2.93,.31,.32,hullShade);
                panel(-8.32,flank*3.36,6.51,.28,.3,2.58,steel);
            }
            panel(-9.77,0,5.38,.28,5.37,4.43,gasket);
            panel(-9.95,0,5.52,.26,4.89,4.08,green);
            panel(-10.115,0,5.57,.1,.095,3.81,hullShade);
            for(const y of [-1.98,1.98])for(const z of [6.02,8.95])panel(-10.11,y,z,.21,.35,.27,steel);
            panel(-10.17,-.62,7.18,.20,.52,.23,armorEdge);
            panel(-10.17,0,4.76,.78,5.12,.31,hullShade);
            frontVisionPort(4.48,-1.38,7.78,1.45,.45);
        }
        if(['crewGun','standard','cannon'].includes(design.gun)){
            const z=scout?7.77:10.58,cannon=design.gun!=='crewGun',y=scout?.65:1;
            body([[-.58,y,z,.68,.63],[-.58,y,z+.45,.52,.48]],hullShade,10);
            panel(-.39,y,z+.28,cannon?1.68:1.2,.83,.65,rubber);
            barrel([.1,y,z+.73],[cannon?9:4.1,y,z+.82],cannon?.56:.25,cannon?.39:.14,steel,
                {kick:rig.stage===2?(cannon?1.8:.35):0});
        }
        if(design.armor==='armor')for(const sign of [-1,1])panel(-1,sign*4.64,5.55,12.8,1,1.25,steel);
        if(design.engine==='engine')panel(-6,0,7.0,3.8,3.1,1.1,rubber);
        return faces;
    }
    if(['jet','lift','sub','cutter','gun'].includes(type)){
        const glass='#55747a',deck=green;
        if(type==='jet'){
            loft([plate(0,0,1,23,3,1),plate(1,0,3,18,2,.8)],deck);
            for(const y of [-1,1]){
                face([[8,0,2],[-6,11*y,1],[-8,10*y,1],[-5,0,2]],deck);
                face([[-7,y,2],[-12,4*y,5],[-10,4*y,5],[-4,y,2]],steel);
            }
            for(const side of [-1,1]){rod([-5,side*1.15,2],[-10.6,side*1.15,2],1.15,.85,steel);face([[-8,side,2],[-11,side*5.4,1.8],[-7.4,side*4.4,2]],deck)}
            body([[4,0,2.9,3.4,1.25],[4,0,4.3,1.6,.72]],glass);
        }else if(type==='lift'){
            body([[0,0,1,6.6,2.3],[0,0,3.2,9.2,3.4],[0,0,6,7.4,2.8]],deck);
            for(const side of [-1,1]){for(const x of [-5,-2,1,4])panel(x,side*2.98,3.9,1.45,.38,1.1,glass);for(const x of [-5.4,5.4])rod([x,side*2,.8],[x,side*2.8,.8],.85,.85,rubber)}
            panel(6,0,5.3,3.5,4.7,1.3,glass);
            for(const x of [-6.7,6.7]){
                const z=x<0?9:7.5;rod([x,0,5],[x,0,z],.65,.55,steel);
                for(let k=0;k<3;k++){const a=k*2*Math.PI/3+(x<0?.4:0);rod([x,0,z],[x+9*Math.cos(a),9*Math.sin(a),z],.47,.33,rubber)}
            }
        }else if(type==='cutter'||type==='sub'){
            const sub=type==='sub';
            loft([plate(0,0,0,20,3,1),plate(0,0,2.3,27,5.4,2.65),plate(-.5,0,3,sub?19:24,4,1.95)],sub?rubber:steel);
            loft([plate(-1,0,3,sub?5:10,3,1),plate(-1,0,sub?5.7:6,sub?3:6,2.4,.8)],deck);
            if(!sub){panel(.5,0,5.8,2.6,2.5,.75,glass);rod([-3,0,5],[-3,0,10],.35,.18,steel);panel(-3,0,9.4,1,4,.5,steel)}
            if(sub){for(const side of [-1,1])face([[-9,0,2],[-12,4*side,1],[-8,3*side,1.2]],steel)}else{panel(-4,0,5.1,2,1.8,2.6,steel);body([[7.2,0,3,1.6,1.3],[7.2,0,4.4,1,.85]],deck)}
            if(sub)rod([0,0,5],[0,0,7],.25,.18,steel);
        }else{
            for(const sign of [-1,1]){
                rod([0,sign*2.25,2],[0,sign*3.7,2],2,2,rubber,14);
                rod([0,sign*3.7,2],[0,sign*3.86,2],1.07,1,steel);
                rod([0,sign,2.2],[-8,sign*4,.5],.68,.48,deck);
                panel(-8,sign*4,.15,2.1,1.6,.5,steel);
            }
            panel(0,0,2.5,4.6,3.6,1.5,deck);
            const family=design.gunFamily||(design.longGun?'longHowitzer':'fieldGun');
            const reach={fieldGun:12,howitzer:14.5,longHowitzer:17}[family];
            const options={kick:rig.stage===2?2.6:0};
            const tip=[reach,0,7.2+(reach-12)*.28];
            barrel([-1,0,4],tip,.96,.47,steel,options);
            if(family!=='fieldGun')barrel([reach-1,0,tip[2]-.2],[reach+.25,0,tip[2]],.71,.68,rubber,options);
            rod([-.8,0,3.2],[5.6,0,4.8],.71,.61,deck);
        }
        return faces;
    }
    if(type==='tank'){
        if(design.base==='wheeled')wheeledHull();
        else{
            const heavy=design.base==='heavy',medium=design.base==='medium';
            trackedRunningGear(heavy?{halfLength:10.38,spacing:4.40,width:2.56}:
                medium?{halfLength:10.16,spacing:4.24,width:2.42}:undefined);
            panel(-.27,0,2.85,16.4,7.41,1.38,hullShade);
            loft([plate(-.32,0,3.18,17.34,7.53,1.33),plate(-.03,0,4.98,20.13,8.99,1.51),
                plate(-.27,0,5.35,19.17,8.89,1.41),plate(-1.05,0,6.52,17.32,8.35,1.14),
                plate(-1.19,0,6.78,16.67,8.11,.98)],green);
            for(const flank of [-1,1]){
                for(const x of [-6.2,-2.0,2.09,6.13]){
                    loft([plate(x,flank*(heavy?4.78:4.34),5.01,3.57,.77,.34),
                        plate(x-.15,flank*(heavy?4.65:4.32),5.68,3.51,.71,.30)],green);
                }
                panel(-4.98,flank*3.84,6.43,3.27,.61,.35,hullShade);
            }
            panel(-6.58,0,6.78,4.18,4.71,.15,hullShade);
            for(let x=-8.19;x<-4.69;x+=.58)panel(x,0,6.91,.23,4.42,.11,steel);
            hatch(5.26,1.41,6.73,2.17,1.83);
            frontVisionPort(6.10,-1.31,6.42,1.42,.32);
            towEyes(8.91,4.40,2.73);
        }
        if(design.base==='medium'){
            for(const y of [-4.53,4.53])panel(-1.26,y,5.08,14.8,.88,1.04,green);
            panel(-4,0,6.7,8,7.1,.55,green);
        }
        if(design.base==='heavy'){
            for(const y of [-5,5])panel(-.57,y,4.71,18.54,1.41,1.41,green);
        }
        if(design.armor==='armor')for(const y of [-4.5,4.5])panel(1,y,5,13,1.2,1.8,steel);
        if(design.engine==='engine'){
            panel(-6.8,0,6.8,3.6,4.2,.9,steel);
            for(const y of [-1.25,-.4,.4,1.25])panel(-6.8,y,7.7,3.4,.23,.18,rubber);
        }
        const {turret,gun}=tankFitting(design);
        if(design.base!=='wheeled')for(const sign of [-1,1])panel(7,sign*3.15,6.39,.90,.66,.43,'#c5ba96');
        // The turret pivot is a coordinate within a continuous painted deck.
        panel(1,0,6.77,10.4,6.7,.11,green);
        if(turret==='none'){
            panel(-2.9,0,6.88,.18,4.8,.04,side?'#766e5d':'#63705e');
            return faces;
        }
        if(rig.swivel){
            const c=Math.cos(rig.swivel),s=Math.sin(rig.swivel);
            turn=([x,y,z])=>[1+(x-1)*c-y*s,(x-1)*s+y*c,z];
        }
        turretModule(turret==='heavyTurret');
        if(gun==='none')panel(5.25,0,7.8,.44,2.48,1.52,rubber);
        if(design.kit==='secondary'){
            // A low pintle, receiver and feed box sit on the right turret shoulder.
            body([[.05,2.42,8.95,.75,.64],[.05,2.42,10.03,.44,.41]],steel);
            panel(.35,2.42,9.94,2.05,.84,.62,rubber);
            panel(-.35,3.12,9.68,1.17,.72,.83,'#777c62');
            barrel([1.15,2.42,10.26],[4.78,2.42,10.26],.20,.14,'#4e5751',{key:'secondary',sides:6});
        }
        for(const flank of [-1,1])panel(-4,flank*2.35,8.1,2.6,1.3,1.05,cloth);
        const options={kick:rig.stage===2?2.45:0};
        if(gun==='cannon'){
            barrel([5,0,8.9],[19,0,9.5],1.22,.81,steel,options);
            barrel([17.8,0,9.45],[19.6,0,9.5],1.02,.94,green,options);
            barrel([19.596,0,9.5],[19.6,0,9.5],.52,.49,gasket,options);
        }else if(gun==='standard'){
            const end=design.base==='wheeled'?16.27:18.56;
            barrel([4.1,0,8.5],[7.6,0,8.78],design.base==='wheeled'?.94:1.17,.71,green,options);
            barrel([7.35,0,8.77],[end-.43,0,9.38],.59,.38,steel,options);
            barrel([end-2.24,0,9.22],[end-.06,0,9.4],.67,.60,hullShade,options);
            barrel([end-.038,0,9.4],[end,0,9.4],.39,.36,gasket,options);
            if(rig.muzzles)rig.muzzles.primary[0]=turn?turn([4.1-options.kick,0,8.5]):[4.1-options.kick,0,8.5];
        }
    }else{
        const skin='#ce9877', leather='#564939';
        for(const sign of [-1,1]){
            const swing=sign*(1.1+stride*1.05),y=sign*1.12;
            const hip=[-.45,y,9],knee=[swing+.6,y*1.2,5.2],ankle=[swing-.55,y*1.35,1.6];
            body([[knee[0]+.25,y*1.2,4.85,1,.86],[knee[0]+.45,y*1.2,5.8,1.12,.94]],cloth);
            rod(hip,knee,1.45,1.14,fatigues);rod(knee,ankle,1.16,.76,cloth);
            body([[ankle[0]+.43,ankle[1],.1,1.67,1.0],[ankle[0]+.5,ankle[1],1.1,1.72,.96],[ankle[0]-.2,ankle[1],2.35,.88,.8]],leather);
        }
        body([[-.5,0,8,1.8,2.05],[0,0,10,2,2.15],[.3,0,14,2,2.85],[.5,0,15,1.55,2.15]],fatigues);
        body([[-.15,0,9.15,2.15,2.2],[0,0,9.85,2.15,2.25]],leather);
        for(const y of [-1.45,0,1.45])panel(1.95,y,10.1,1.2,1.13,2.1,'#827851');
        if(design.kit!=='lightPack')body([[-2.35,0,9.7,1.2,1.75],[-2.45,0,10.7,1.55,2],[-2.2,0,14.3,1.4,1.85],[-2.1,0,14.75,1,1.6]],'#726c4d');
        for(const y of [-1.4,1.4])rod([1.75,y,10.7],[1.63,y,14.7],.29,.35,'#534e39');
        body([[.7,0,14.65,.9,.95],[.9,0,16.2,1.06,1]],skin);
        body([[1.5,0,15.55,1.02,1.03],[1.25,0,16.45,1.55,1.39],[1,0,18.35,1.52,1.45]],skin);
        panel(2.6,0,16.65,.63,.68,.63,skin);
        infantryKit();
        if(design.kit==='protection')panel(.1,0,10.3,5.3,5.5,3.45,'#83866c');
        if(design.kit==='engineer'){
            panel(-3.6,1.9,9.5,2.0,1.2,4.4,'#887c5c');
            rod([-3.7,-1.8,8.4],[-3.7,-1.8,15],.39,.3,steel);
        }
        const options={kick:rig.stage===2?.65:0,raise:rig.stage?.9:0};
        for(const sign of [-1,1]){
            const shoulder=[.3,sign*2.52,14.1],elbow=[sign>0?1.5:2.4,sign*3,11.6];
            const hand=sign>0?[4.2,1.35,13.05]:[6.9,.88,13.65];
            shoulder[0]-=options.kick*.65;
            elbow[2]+=options.raise*.7;
            hand[0]-=options.kick;hand[2]+=options.raise;
            rod(shoulder,elbow,1.22,.94,fatigues);
            rod(shoulder,[.52,sign*2.65,13.4],1.25,1.2,marking);
            rod(elbow,hand,.89,.6,cloth);
            rod(hand,[hand[0]+.55,hand[1],hand[2]+.3],.7,.64,skin);
        }
        barrel([1.55,1.7,14.15],[4.5,1.45,13.78],.67,.57,leather,options);
        barrel([4,1.45,13.9],[8.1,1.24,14.0],.58,.46,rubber,options);
        if(design.gun==='supportWeapon'){
            panel(5.6,2.05,12.1,2.6,1.35,1.55,steel);
            barrel([7.5,1.2,14],[13.2,1.1,14],.53,.36,rubber,options);
            for(const y of [.35,2.2])rod([9.15,1.2,13.8],[10.2,y,11.4],.22,.18,steel);
        }
        rod([5.5,1.45,13.8],[5,1.5,12.45],.4,.35,steel);
        if(design.kit==="grenades")for(const y of [-2,0,2])panel(2.3,y,9.6,1.4,1.35,2.4,leather);
        if(design.gun!=='smg'&&design.gun!=='supportWeapon')
            barrel([7.5,1.25,14],[12.1,1.07,14.05],.32,.22,steel,options);
        if(design.gun!=="smg")panel(10.8,1.08,14,.25,.25,.63,rubber);
    }
    return faces;
}
function landscapeMiniature(kind,{face,panel,body}){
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
        else panel(0,width/2,.2,1.65,.16,2.35,trim);
        for(const x of [-3,2.3])panel(x,width/2,2.1,1.4,.14,1.2,glass);
        if(!barn&&!pump){
            panel(-2,-1,5.9,1.3,1.3,2.6,'#887865');
            panel(-2,-1,8.45,1.7,1.7,.36,stone);
        }
    }
}
function buildingMiniature(kind,construction,{face,panel}){
    const wall='#a39c84',framework='#6d6b58',slate='#59686a',window='#405257';
    const size=kind==='factory'?[30,23]:kind==='barracks'?[26,22]:[23,19];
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
                panel(x,y+3.38,1.8,1.15,.16,.89,window);
                panel(x,y-3.38,1.8,1.15,.16,.89,window);
            }
            panel(7.54,y,.42,.14,1.74,2.66,framework);
            panel(8.15,y,.29,1.15,2,.2,'#b5ab90');
            for(const x of [-4.5,1.5])panel(x,y,5.3,1.2,.83,.77,'#9eaa94');
        }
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
        panel(4.98,0,.43,.31,8.2,4.52,'#454c45');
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
    const size=rig.size||modelRasterSize(type),density=size/MODEL_SIZE,pixels=new Uint8ClampedArray(size*size*4);
    const depth=new Float32Array(size*size).fill(-Infinity);
    const scenery=buildingKinds.includes(type)||additionKinds.includes(type)||sceneryKinds.includes(type);
    const c=Math.cos(heading),s=Math.sin(heading);
    const scale=(scenery?1.86:['tank','scout','carrier','lift'].includes(type)?2.18:type==='infantry'?3.06:2.55)*density;
    function project([x,y,z]){
        const h=x*s+y*c;
        return [size*modelAnchor.x+(x*c-y*s)*scale,size*modelAnchor.y+(h*.48-z*.877)*scale,h*.877+z*.48];
    }
    function triangle(a,b,d,rgb){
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
            depth[i]=z;pixels.set(rgb,i*4);
        }
    }
    const pigment=new Map();
    for(const {vertices,color} of miniature(type,side,stride,design,rig)){
        const [a,b,d]=vertices;
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        const length=Math.hypot(nx,ny,nz);if(!length)continue;
        const sign=(nx*s+ny*c)*.877+nz*.48<0?-1:1;
        const light=.68+.52*Math.max(0,sign*(-.46*(nx*c-ny*s)+.24*(nx*s+ny*c)+.85*nz)/length);
        if(!pigment.has(color))pigment.set(color,[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)));
        const rgb=pigment.get(color).map(value=>Math.round(value*light)).concat(255);
        const p=vertices.map(project);
        for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],rgb);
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
        u.armor,u.engine,u.gunFamily,Number(!!u.longGun),Number(!!u.construction),stage,swivel].join('/')};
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
        if(stage||swivel){
            combatModelKeys.add(key);
            if(combatModelKeys.size>384){
                const oldest=combatModelKeys.values().next().value;
                combatModelKeys.delete(oldest);modelImages.delete(oldest);modelBounds.delete(oldest);modelMuzzles.delete(oldest);
            }
        }
    }
    return modelImages.get(key);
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
