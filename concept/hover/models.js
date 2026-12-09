'use strict';
// Concept only: an industrial hover faction, modelled and rasterised on its own (nothing here is loaded by the game).
// Same projection and lighting formula as the game's miniatures, so the look is comparable. Units: one model unit is
// about a quarter metre; the trooper (7 units tall) is the scale reference for doors, hatches and hulls.

const PAINT={
    hull:'#5d665a',plate:'#687262',dark:'#3a413b',edge:'#7e8874',metal:'#4a504d',black:'#23282a',
    glass:'#3d5960',accent:'#c4893a',accentDark:'#8f5f22',glow:'!#a9e4f0',glowDim:'!#6fb6c6',
    cloth:'#55604f',skin:'#b08c70',boot:'#2c302b',rubber:'#30363a'
};

function modelBuilder(){
    const faces=[];
    let transform=null;
    const face=(vertices,color)=>faces.push({vertices:transform?vertices.map(transform):vertices,color});
    // Draw a part in its own frame: yaw about z, then pitch about the part's y axis, then move it to `at`.
    function mount(at,yaw,pitch,draw){
        const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),previous=transform;
        transform=([x,y,z])=>{const x1=x*cp-z*sp,z1=x*sp+z*cp;return [at[0]+x1*cy-y*sy,at[1]+x1*sy+y*cy,at[2]+z1]};
        draw();transform=previous;
    }
    function loft(rings,color){
        const last=rings.length-1,count=rings[0].length;
        face(rings[0].slice().reverse(),color);
        for(let j=0;j<last;j++)for(let i=0;i<count;i++){
            const k=(i+1)%count;
            face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color);
        }
        face(rings[last],color);
    }
    // An octagonal section: length along x, width along y, corners cut by `cut`.
    function plate(x,y,z,length,width,cut){
        const a=length/2,b=width/2;
        return [[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b]].map(([i,j])=>[x+i,y+j,z]);
    }
    const box=(x,y,z,l,w,h,color,cut=.04)=>loft([plate(x,y,z,l,w,cut),plate(x,y,z+h,l,w,cut)],color);
    function rod(a,b,r,t,color,n=12){
        const v=b.map((c,i)=>c-a[i]),len=Math.hypot(...v),u=v.map(c=>c/len);
        const h=Math.hypot(u[0],u[1]),p=h?[-u[1]/h,u[0]/h,0]:[1,0,0];
        const q=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]];
        loft([a,b].map((c,j)=>Array.from({length:n},(_,i)=>c.map((k,d)=>k+(j?t:r)*(p[d]*Math.cos(i*2*Math.PI/n)+q[d]*Math.sin(i*2*Math.PI/n))))),color);
    }
    // A slab from an outline in plan view.
    const slab=(outline,z,t,color)=>loft([outline.map(([x,y])=>[x,y,z]),outline.map(([x,y])=>[x,y,z+t])],color);
    // A flat plate standing on the y = const side of a hull (outline in x, z), thickness t outward.
    const sidePlate=(outline,y,t,color)=>loft([outline.map(([x,z])=>[x,y,z]),outline.map(([x,z])=>[x,y+t,z])],color);
    // The faction mark: a split chevron over a bar, on a side face (y = const) facing outward by sign.
    function emblem(x,y,z,size,sign=1){
        const s=size,o=y+sign*.06;
        face([[x-s,o,z],[x,o,z+s*1.1],[x+s,o,z],[x+s*.62,o,z],[x,o,z+s*.62],[x-s*.62,o,z]],PAINT.accent);
        face([[x-s*.9,o,z-s*.55],[x+s*.9,o,z-s*.55],[x+s*.9,o,z-s*.3],[x-s*.9,o,z-s*.3]],PAINT.accent);
    }
    // The emblem on a top face.
    function topEmblem(x,y,z,size){
        const s=size,h=z+.04;
        face([[x-s,y-s,h],[x+s*1.1,y,h],[x-s,y+s,h],[x-s*.4,y,h]],PAINT.accent);
    }
    // A recessed lift well: an armoured collar, louvres, a dark throat and a glowing ring at the lower lip.
    function liftWell(x,y,z,r,h){
        rod([x,y,z+h],[x,y,z],r,r,PAINT.dark,20);
        rod([x,y,z+h+.02],[x,y,z+h-.4],r*.78,r*.78,PAINT.black,20);
        for(let i=0;i<6;i++){const a=i*Math.PI/3;box(x+Math.cos(a)*r*.4,y+Math.sin(a)*r*.4,z+h-.35,r*.75,.16,.3,PAINT.metal)}
        rod([x,y,z+.02],[x,y,z-.12],r*1.02,r*1.02,PAINT.glow,20);
        rod([x,y,z+.3],[x,y,z+.02],r*1.06,r*1.04,PAINT.edge,20);
    }
    return {faces,face,loft,plate,box,rod,slab,sidePlate,emblem,topEmblem,liftWell,mount};
}

const conceptModels={
    trooper(){
        const m=modelBuilder(),{box,rod,face}=m;
        for(const y of [-.55,.55]){
            box(.25,y,0,1.5,.85,.6,PAINT.boot,.18);                        // boots
            box(0,y,.6,.8,.75,1.3,PAINT.boot,.15);
            box(0,y,1.9,.95,.85,1.6,PAINT.cloth,.2);                        // legs
        }
        box(0,0,3.4,1.3,2.05,.6,PAINT.dark,.25);                            // belt
        box(0,0,3.95,1.45,2.15,2,PAINT.cloth,.35);                          // torso
        box(.35,0,4.2,.6,1.9,1.5,PAINT.plate,.2);                           // chest rig
        for(const y of [-.55,0,.55])box(.7,y,4.3,.25,.4,.55,PAINT.metal);   // pouches
        box(-.95,0,4,.9,1.7,1.9,PAINT.hull,.25);                            // field pack
        box(-1.05,0,5.95,.6,1.2,.35,PAINT.accent,.1);
        for(const y of [-1.25,1.25])rod([0,y,5.6],[.3,y*1.05,4.2],.3,.27,PAINT.cloth,8);
        rod([0,0,5.95],[0,0,6.3],.38,.38,PAINT.skin,8);                     // neck
        box(.05,0,6.25,1.45,1.35,.95,PAINT.hull,.35);                       // helmet
        box(.68,0,6.45,.12,1.15,.32,PAINT.glow.replace('!',''),.04);        // visor
        box(-.1,0,7.15,1.15,1.05,.12,PAINT.plate,.3);
        rod([1.2,.95,4.6],[-.4,.95,4.2],.16,.16,PAINT.black,6);             // carbine
        box(.35,.95,4.25,.9,.22,.5,PAINT.black);
        return m.faces;
    },
    scout(){
        // A narrow wedge with the cockpit offset to port, two exposed lift housings on outriggers at the rear,
        // and a nose prong: an asymmetric outline that reads at map zoom.
        const m=modelBuilder(),{loft,plate,box,rod,face,slab,emblem,liftWell}=m,z0=2.6;
        loft([plate(.5,0,z0,13,4.6,1.2),plate(.8,0,z0+1.2,14,5,1.4),plate(.2,0,z0+2,11.5,4.2,1.2)],PAINT.hull);
        slab([[7.3,-.9],[10.5,-.25],[10.5,.25],[7.3,.9]],z0+.6,.5,PAINT.plate);     // nose prong
        face([[10.5,-.25,z0+1.1],[11.3,0,z0+.9],[10.5,.25,z0+1.1]],PAINT.accent);
        // Offset cockpit to port.
        loft([plate(2.4,-1.3,z0+2,4.6,2.4,.6),plate(2,-1.3,z0+3.2,3.4,2,.55)],PAINT.plate);
        face([[4.25,-2.2,z0+2.35],[4.25,-.4,z0+2.35],[3.7,-.55,z0+3.15],[3.7,-2.05,z0+3.15]],PAINT.glass);
        for(const y of [-2.5,-.1])face([[3.9,y,z0+2.4],[2.2,y,z0+2.4],[2.2,y,z0+3.1],[3.6,y,z0+3.1]].map(([a,b,c])=>[a,b,c]),PAINT.glass);
        // Light gun on the starboard side.
        box(2.6,1.4,z0+2,2.4,1,.8,PAINT.dark);
        rod([3.6,1.4,z0+2.45],[8.4,1.4,z0+2.45],.22,.2,PAINT.metal,8);
        // Outriggers and the two exposed lift housings.
        for(const y of [-1,1]){
            box(-3.6,y*3.6,z0+1,2.2,3.4,.7,PAINT.dark);
            liftWell(-3.8,y*5.6,z0-.2,1.9,2.4);
            box(-3.8,y*5.6,z0+2.1,3,1,.35,PAINT.accent);
        }
        box(-5.3,0,z0+2,1.8,3.4,1.4,PAINT.dark);                                    // power pack
        for(const x of [-6.1,-5.6,-5.1,-4.6])box(x,0,z0+3.42,.18,2.8,.12,PAINT.black);
        emblem(-.5,2.52,z0+.9,.55,1);emblem(-.5,-2.52,z0+.9,.55,-1);
        return m.faces;
    },
    tankSkirted(){return hoverTank(true)},
    tankCorners(){return hoverTank(false)},
    carrier(){
        // A long enclosed compartment over armoured skirts: a sloped cab, a squad door sized for a trooper, roof
        // hatches, a rear ramp with its hinge and treads, and a small roof turret.
        const m=modelBuilder(),{loft,plate,box,rod,face,sidePlate,emblem,topEmblem}=m,z0=2.1;
        // Skirts with the glowing lift slit under them.
        for(const y of [-1,1]){
            sidePlate([[-16,z0+.2],[15,z0+.2],[16.4,z0+2.3],[15.6,z0+3.4],[-16,z0+3.4]],y*7.05,y*.5,PAINT.plate);
            box(0,y*7.2,z0+.02,30,.4,.16,PAINT.glow);
        }
        loft([plate(0,0,z0,31,13.6,1.2),plate(0,0,z0+3.4,32,14.2,1.3)],PAINT.dark);
        // Crew compartment: tall, slab-sided, chamfered top edges.
        loft([plate(-2.2,0,z0+3.4,27.2,14,1),plate(-2.2,0,z0+8.6,27.2,14,1),plate(-2.4,0,z0+9.6,26.4,12,1.6)],PAINT.hull);
        // Sloped cab at the front.
        loft([[[11.4,-7,z0+3.4],[16.3,-6.6,z0+3.4],[16.3,6.6,z0+3.4],[11.4,7,z0+3.4]],[[11.4,-6.8,z0+8.4],[13.2,-6.2,z0+7.6],[13.2,6.2,z0+7.6],[11.4,6.8,z0+8.4]]],PAINT.hull);
        face([[15.9,-5.4,z0+4.4],[15.9,5.4,z0+4.4],[13.6,5,z0+7.2],[13.6,-5,z0+7.2]],PAINT.plate);
        for(const y of [-3.2,0,3.2])face([[14.8,y-1.2,z0+5.9],[14.8,y+1.2,z0+5.9],[14.1,y+1.1,z0+6.8],[14.1,y-1.1,z0+6.8]],PAINT.glass);
        // Squad door on the starboard side: frame, panel, step, window and handle (the trooper is 7 units tall).
        const dx=1.2,dy=7.02;
        sidePlate([[dx-2.4,z0+3.4],[dx+2.4,z0+3.4],[dx+2.4,z0+11.2-1.8],[dx-2.4,z0+11.2-1.8]],dy,.18,PAINT.dark);
        sidePlate([[dx-2.05,z0+3.6],[dx+2.05,z0+3.6],[dx+2.05,z0+9.2],[dx-2.05,z0+9.2]],dy+.18,.12,PAINT.plate);
        sidePlate([[dx-1.1,z0+7.4],[dx+1.1,z0+7.4],[dx+1.1,z0+8.6],[dx-1.1,z0+8.6]],dy+.3,.04,PAINT.glass);
        box(dx+1.5,dy+.42,z0+6,.5,.2,.3,PAINT.accent);
        box(dx,dy+.6,z0+2.6,4.2,1,.3,PAINT.metal);
        for(const x of [-9,-5.5,6.5])sidePlate([[x-.9,z0+7.3],[x+.9,z0+7.3],[x+.9,z0+8.3],[x-.9,z0+8.3]],dy,.1,PAINT.glass);
        // Rear ramp: a recessed panel with hinge, treads and side rams.
        loft([[[-15.85,-5,z0+3.6],[-15.85,5,z0+3.6],[-15.85,5,z0+8.6],[-15.85,-5,z0+8.6]],[[-16.15,-5,z0+3.6],[-16.15,5,z0+3.6],[-16.15,5,z0+8.6],[-16.15,-5,z0+8.6]]],PAINT.plate);
        rod([-16.2,-5,z0+3.7],[-16.2,5,z0+3.7],.32,.32,PAINT.metal,10);
        for(let z=z0+4.5;z<z0+8.4;z+=.9)box(-16.25,0,z,.12,9,.18,PAINT.dark);
        for(const y of [-5.4,5.4])rod([-15.9,y,z0+8],[-16.4,y,z0+4.4],.2,.2,PAINT.metal,8);
        box(-16.3,0,z0+8.6,.3,10.4,.35,PAINT.accent);
        // Roof: two hatches, a small turret, vents.
        for(const x of [-8,-1])box(x,0,z0+9.6,3.2,3.2,.3,PAINT.plate,.5);
        box(6,0,z0+9.6,4.4,4,1.6,PAINT.dark,.6);
        rod([8,0,z0+10.5],[12,0,z0+10.5],.24,.22,PAINT.metal,8);
        for(const x of [-12.6,-12,-11.4,-10.8])box(x,-4.2,z0+9.6,.22,2.6,.15,PAINT.black);
        emblem(-8,7.05+.5,z0+5.2,.9,1);emblem(-8,-7.05-.5,z0+5.2,.9,-1);
        topEmblem(1,-3.6,z0+9.6,.8);
        return m.faces;
    },
    bomber(){
        // A flying bombardment platform: a deep central body, four short arms and widely spaced lift pods turned
        // downward to hold station, with the payload bay open and its rack lowered.
        const m=modelBuilder(),{loft,plate,box,rod,face,emblem,topEmblem}=m,Z=22;
        loft([plate(0,0,Z,15,8.4,1.6),plate(.3,0,Z+3,17,9.6,1.8),plate(0,0,Z+6.4,15.4,8.8,1.8),plate(-.4,0,Z+7.6,12,6.6,1.6)],PAINT.hull);
        // Armoured nose and cockpit glazing.
        loft([plate(8.4,0,Z+1.6,2.4,6.6,1.2),plate(9.6,0,Z+3.8,1.8,5,1),plate(8.4,0,Z+6,2.2,5.6,1)],PAINT.plate);
        face([[10.4,-1.9,Z+3.9],[10.4,1.9,Z+3.9],[9.6,1.7,Z+5.6],[9.6,-1.7,Z+5.6]],PAINT.glass);
        for(const y of [-1,1])face([[9.9,y*2.4,Z+3.9],[8.4,y*2.95,Z+3.9],[8.4,y*2.8,Z+5.5],[9.4,y*2.25,Z+5.6]],PAINT.glass);
        // Spine: sensor mast and the faction stripe.
        box(-1,0,Z+7.6,8,2.2,.9,PAINT.dark,.4);
        rod([-3.5,0,Z+8.5],[-3.5,0,Z+10.6],.2,.14,PAINT.metal,6);
        box(-.6,0,Z+8.52,6,.6,.06,PAINT.accent);
        topEmblem(3.4,0,Z+7.62,.9);
        // Arms and lift pods: each pod hangs in a yoke, axis turned straight down, louvred intake on top and
        // nozzle petals and a glow ring underneath.
        for(const [ax,ay] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
            const ex=ax*8.2,ey=ay*10.8;
            loft([[[ax*3.4,ay*3.9,Z+3.2],[ax*5.4,ay*3.9,Z+3.2],[ax*5.4,ay*3.9,Z+5.4],[ax*3.4,ay*3.9,Z+5.4]],
                [[ex-1,ey,Z+3.7],[ex+1,ey,Z+3.7],[ex+1,ey,Z+5.1],[ex-1,ey,Z+5.1]]],PAINT.dark);
            for(const d of [-1,1])box(ex,ey+d*2.75,Z+3.3,1.4,.45,2.6,PAINT.metal);           // yoke cheeks
            rod([ex,ey-2.9,Z+4.4],[ex,ey+2.9,Z+4.4],.42,.42,PAINT.edge,10);                // pivot axle
            // Pod turned down on its pivot, tipped 12 degrees forward to hold station into the wind.
            const t=.21,at=d=>[ex+Math.sin(t)*(d-4.4),ey,Z+4.4+Math.cos(t)*(d-4.4)];
            rod(at(6.3),at(1.4),2.45,2.15,PAINT.plate,20);
            rod(at(6.32),at(5.9),2,2,PAINT.black,20);
            for(let i=0;i<4;i++){const a=i*Math.PI/4,c=at(6.2);rod([c[0]+Math.cos(a)*1.9,c[1]+Math.sin(a)*1.9,c[2]],[c[0]-Math.cos(a)*1.9,c[1]-Math.sin(a)*1.9,c[2]],.12,.12,PAINT.metal,6)}
            rod(at(1.4),at(.5),2.15,1.6,PAINT.dark,20);
            rod(at(.52),at(.35),1.62,1.62,PAINT.glow,20);
            rod(at(4.9),at(4.4),2.5,2.5,PAINT.accent,20);
        }
        // Open payload bay: doors swung down on each side, and the lowered rack of bombardment shells.
        for(const y of [-1,1]){
            loft([[[5.2,y*3.1,Z+.05],[-5.6,y*3.1,Z+.05],[-5.6,y*3.25,Z+.05],[5.2,y*3.25,Z+.05]],
                [[5.2,y*5.4,Z-4],[-5.6,y*5.4,Z-4],[-5.6,y*5.55,Z-4],[5.2,y*5.55,Z-4]]],PAINT.plate);
            box(-.2,y*5.45,Z-4.1,10.8,.3,.3,PAINT.accent);
            rod([5.2,y*3.15,Z],[-5.6,y*3.15,Z],.18,.18,PAINT.metal,6);
        }
        box(-.2,0,Z-.15,11,5.6,.25,PAINT.black);
        // The rack is lowered well clear of the bay on four struts, so its rows of shells show from above.
        for(const x of [-4.4,4])for(const y of [-2,2])rod([x,y,Z],[x,y*1.1,Z-5.6],.24,.24,PAINT.metal,6);
        box(-.2,0,Z-6,10.4,5.8,.45,PAINT.dark);
        box(-.2,0,Z-5.55,10.4,.5,.12,PAINT.accent);
        for(const x of [-3.9,-1.3,1.3,3.9])for(const y of [-1.8,0,1.8]){
            rod([x,y,Z-6.05],[x,y,Z-8.6],.72,.72,PAINT.metal,12);
            rod([x,y,Z-8.6],[x,y,Z-9.8],.72,.1,PAINT.accent,12);
        }
        emblem(-3,4.8+.0,Z+3.8,1.1,1);emblem(-3,-4.8,Z+3.8,1.1,-1);
        return m.faces;
    }
};
function hoverTank(skirted){
    // Shared hull and turret; the two concepts differ only in how the lift is housed.
    const m=modelBuilder(),{loft,plate,box,rod,face,sidePlate,emblem,topEmblem,liftWell}=m,z0=skirted?2:3.7;
    const hullZ=z0+(skirted?1.4:0);
    if(skirted){
        // Lift hidden under heavy side skirts; only a glowing slit shows along their lower edge.
        for(const y of [-1,1]){
            sidePlate([[-13,z0],[11.6,z0],[13.4,z0+2.6],[12.6,z0+4.2],[-13.4,z0+4.2],[-13.4,z0+.6]],y*8,y*.7,PAINT.plate);
            for(const x of [-8,-2,4,10])sidePlate([[x-.12,z0+.4],[x+.12,z0+.4],[x+.12,z0+3.9],[x-.12,z0+3.9]],y*8.7,y*.04,PAINT.dark);
            box(-.6,y*8.3,z0+.02,25,.5,.16,PAINT.glow);
        }
        loft([plate(-.5,0,z0+.2,25,15.4,1),plate(-.5,0,z0+1.4,26,15.6,1.2)],PAINT.dark);
    }else{
        // Four separate corner housings on short pylons, with gaps between them showing the hull underside.
        for(const [x,y] of [[8.8,7.4],[8.8,-7.4],[-9.6,7.4],[-9.6,-7.4]]){
            box(x*.82,y*.8,hullZ+.6,3,2.4,1.4,PAINT.dark);
            loft([plate(x,y,z0-1.6,6.4,5.4,1.2),plate(x,y,z0+1.2,6.8,5.8,1.3),plate(x,y,z0+1.9,5.6,4.8,1)],PAINT.plate);
            liftWell(x,y,z0-1.75,2,1.4);
            box(x,y+Math.sign(y)*2.95,z0-.3,4.4,.12,.55,PAINT.accent);
            for(const d of [-1.4,-.7,0,.7,1.4])box(x+d,y,z0+1.92,.24,3.6,.1,PAINT.black);
        }
    }
    // Hull: a broad, low box with a chamfered glacis and flat armour faces.
    loft([plate(-.5,0,hullZ,25,14.6,1),plate(0,0,hullZ+2.2,26.4,15.2,1.2),plate(-.8,0,hullZ+4.2,23.4,14.4,1.6)],PAINT.hull);
    face([[12.6,-6,hullZ+2.4],[12.6,6,hullZ+2.4],[10.6,5.8,hullZ+4.1],[10.6,-5.8,hullZ+4.1]],PAINT.plate);
    box(-10.4,0,hullZ+4.2,4,10,.8,PAINT.dark,.4);                                         // engine deck
    for(const x of [-12,-11.2,-10.4,-9.6,-8.8])box(x,0,hullZ+5,.24,8.6,.1,PAINT.black);
    for(const y of [-1,1])box(9.6,y*5.6,hullZ+4.2,2.2,1.8,.5,PAINT.metal);               // headlamp boxes
    box(10.9,-3.4,hullZ+4.1,1.8,2.2,.4,PAINT.plate);                                      // driver hatch
    // Boxy turret with a heavy mantlet and a long, square-section main gun.
    const tz=hullZ+4.2;
    loft([plate(-1.4,0,tz,11.6,10.4,1.4),plate(-1.2,0,tz+3.2,11.2,9.8,1.6),plate(-1.8,0,tz+3.9,9.6,8.4,1.6)],PAINT.hull);
    box(5.2,0,tz+.6,2.2,5,2.6,PAINT.plate,.5);
    loft([plate(7.2,0,tz+1.6,4.4,1.5,.3),plate(7.2,0,tz+2.6,4.4,1.5,.3)],PAINT.dark);
    rod([8.8,0,tz+2.1],[18.4,0,tz+2.1],.62,.56,PAINT.metal,8);
    box(18.6,0,tz+1.5,1.6,1.6,1.2,PAINT.dark,.3);                                         // muzzle block
    box(-1.6,2.4,tz+3.9,3,2.8,.6,PAINT.plate,.6);                                         // commander's hatch
    box(-7.4,0,tz+.6,2.6,9,2.2,PAINT.dark,.4);                                            // rear bustle
    for(const y of [-1,1]){box(1,y*5.22,tz+1.2,4.6,.2,1.6,PAINT.plate);emblem(-3.4,y*5.2,tz+1.35,.75,y)}
    box(-1.2,0,tz+3.92,9,.7,.05,PAINT.accent);
    for(const y of [-1,1])emblem(-6,y*7.6,hullZ+1.4,.75,y);
    return m.faces;
}

// Rasteriser: the game's projection and light. Colours starting with '!' glow (fixed brightness, no shading).
function renderFaces(faces,{heading=.58,scale=4,pad=6,shadow=true,ground=0}={}){
    const c=Math.cos(heading),s=Math.sin(heading);
    const project=([x,y,z])=>{const h=x*s+y*c;return [(x*c-y*s)*scale,(h*.48-z*.877)*scale,h*.877+z*.48]};
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const all=faces.flatMap(f=>f.vertices).flatMap(v=>shadow?[v,[v[0],v[1],ground]]:[v]);
    for(const v of all){const [px,py]=project(v);x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)}
    const ox=Math.floor(x0)-pad,oy=Math.floor(y0)-pad,w=Math.ceil(x1)-ox+pad,h=Math.ceil(y1)-oy+pad;
    const pixels=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h).fill(-Infinity),shade=new Uint8Array(w*h);
    function triangle(a,b,d,write){
        const det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
        if(Math.abs(det)<1e-5)return;
        const xa=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),xb=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],d[0])));
        const ya=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),yb=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],d[1])));
        for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){
            const px=x+.5-d[0],py=y+.5-d[1],u=((b[1]-d[1])*px+(d[0]-b[0])*py)/det,v=((d[1]-a[1])*px+(a[0]-d[0])*py)/det,t=1-u-v;
            if(Math.min(u,v,t)<-1e-5)continue;
            write(y*w+x,u*a[2]+v*b[2]+t*d[2]);
        }
    }
    const shift=([px,py,pz])=>[px-ox,py-oy,pz];
    // The separated ground shadow: every face flattened onto the ground plane.
    if(shadow)for(const {vertices,color} of faces){
        if(shadow==='only'&&color[0]==='!')continue;
        // Lift glow lights a pool on the ground, larger than the ring that throws it.
        const glow=color[0]==='!',cx=vertices.reduce((n,v)=>n+v[0],0)/vertices.length,cy=vertices.reduce((n,v)=>n+v[1],0)/vertices.length;
        const p=vertices.map(([x,y])=>shift(project(glow?[cx+(x-cx)*1.5,cy+(y-cy)*1.5,ground]:[x,y,ground])));
        const level=glow?(vertices[0][2]>10?3:2):1;   // a lifter high above lights the ground only faintly
        for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],i=>{if(shade[i]!==2)shade[i]=Math.max(shade[i],level)});
    }
    if(shadow!=='only')for(const {vertices,color} of faces){
        const [a,b,d]=vertices;
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz);
        if(!len)continue;
        const glow=color[0]==='!',hex=glow?color.slice(1):color;
        const sign=(nx*s+ny*c)*.877+nz*.48<0?-1:1;
        const light=glow?1.08:.68+.52*Math.max(0,sign*(-.46*(nx*c-ny*s)+.24*(nx*s+ny*c)+.85*nz)/len);
        const rgb=[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*light)));
        const p=vertices.map(v=>shift(project(v)));
        for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],(k,z)=>{
            if(z<depth[k])return;
            depth[k]=z;pixels[k*4]=rgb[0];pixels[k*4+1]=rgb[1];pixels[k*4+2]=rgb[2];pixels[k*4+3]=255;
        });
    }
    // Shadow pixels sit under the model: dark and translucent where nothing is drawn on top.
    for(let k=0;k<w*h;k++)if(shade[k]&&!pixels[k*4+3]){
        if(shade[k]>=2){pixels[k*4]=150;pixels[k*4+1]=222;pixels[k*4+2]=228;pixels[k*4+3]=shade[k]===2?95:38}
        else{pixels[k*4]=22;pixels[k*4+1]=28;pixels[k*4+2]=20;pixels[k*4+3]=105}
    }
    // The ground point under the model origin, so sprites can be placed by where they stand.
    const [gx,gy]=project([0,0,ground]);
    return {pixels,width:w,height:h,anchor:{x:gx-ox,y:gy-oy}};
}
// Screen offset of a model-space point from the model's ground origin, for overlays such as tracers.
function projectOffset([x,y,z],heading=.58,scale=4){
    const c=Math.cos(heading),s=Math.sin(heading),h=x*s+y*c;
    return {x:(x*c-y*s)*scale,y:(h*.48-z*.877)*scale};
}
function renderToCanvas(name,options={},params){
    const r=renderFaces(conceptModels[name](params),options),canvas=document.createElement('canvas');
    canvas.width=r.width;canvas.height=r.height;
    canvas.getContext('2d').putImageData(new ImageData(r.pixels,r.width,r.height),0,0);
    canvas.anchor=r.anchor;
    return canvas;
}
