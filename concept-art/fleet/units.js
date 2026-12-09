'use strict';
// Industrial Fleet Armor units (concept). Built with fleetBuilder from voxel.js; rules in UNIT_ART_STYLE.md.

const GUNSHIP_Z=26;     // gunship hover altitude, in model units (ground vehicles hover at 2)
const HOVER=2;

// Gun mounts sit in armoured recesses along the lower sides, plus one under the stepped nose. `normal` is the
// direction the recess faces; a mount turns up to 75 degrees either side of it and dips to 65 degrees.
const gunshipMounts=[
    {at:[2,6.75,GUNSHIP_Z+2.3],normal:Math.PI/2,twin:.48},{at:[-8,6.75,GUNSHIP_Z+2.3],normal:Math.PI/2,twin:.48},
    {at:[2,-6.75,GUNSHIP_Z+2.3],normal:-Math.PI/2,twin:.48},{at:[-8,-6.75,GUNSHIP_Z+2.3],normal:-Math.PI/2,twin:.48},
    {at:[16.4,0,GUNSHIP_Z+.3],normal:0,twin:0,heavy:true}];
function gunshipAim(m,target){
    if(!target)return {yaw:m.normal,pitch:-.18};
    const dx=target[0]-m.at[0],dy=target[1]-m.at[1],dz=-m.at[2];
    let yaw=Math.atan2(dy,dx),off=Math.atan2(Math.sin(yaw-m.normal),Math.cos(yaw-m.normal));
    const limit=m.heavy?Math.PI/2:Math.PI*75/180;
    if(Math.abs(off)>limit)off=Math.sign(off)*limit;
    return {yaw:m.normal+off,pitch:Math.max(-65*Math.PI/180,Math.atan2(dz,Math.hypot(dx,dy))),covered:Math.abs(Math.atan2(Math.sin(yaw-m.normal),Math.cos(yaw-m.normal)))<=limit};
}
const MUZZLE_END=3.4;   // short muzzles: they end close to the hull
function gunshipMuzzles(target){
    return gunshipMounts.flatMap(m=>{
        const a=gunshipAim(m,target);
        if(target&&!a.covered)return [];
        return (m.twin?[-m.twin,m.twin]:[0]).map(y=>{
            const x=MUZZLE_END+(m.heavy?.8:0),x1=x*Math.cos(a.pitch),z1=x*Math.sin(a.pitch);
            return [m.at[0]+x1*Math.cos(a.yaw)-y*Math.sin(a.yaw),m.at[1]+x1*Math.sin(a.yaw)+y*Math.cos(a.yaw),m.at[2]+z1];
        });
    });
}
// A bevelled block from a plan outline: straight sides up to z1, then the top inset by `bevel` at z2.
function bevelBlock({loft},outline,z0,z1,z2,bevel,color){
    const cx=outline.reduce((n,p)=>n+p[0],0)/outline.length,cy=outline.reduce((n,p)=>n+p[1],0)/outline.length;
    const inset=outline.map(([x,y])=>{const d=Math.hypot(x-cx,y-cy)||1;return [x-(x-cx)/d*bevel,y-(y-cy)/d*bevel]});
    loft([outline.map(([x,y])=>[x,y,z0]),outline.map(([x,y])=>[x,y,z1]),inset.map(([x,y])=>[x,y,z2])],color);
}
const mirror=outline=>outline.map(([x,y])=>[x,-y]).reverse();

fleetModels.gunship=({target=null}={})=>{
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark,mount}=m,Z=GUNSHIP_Z,F=FLEET;
    // Lower hull: the aft deck sits a step below the midship deck; the stern tapers around the outlets.
    hull([[-21.5,10.4,Z+1.4,Z+6.6,1.8],[-20,12.2,Z+.7,Z+7.2,2],[-9.4,13,Z+.3,Z+7.4,2],[-8.6,13,Z+.3,Z+8,2],[8,13,Z+.3,Z+7.8,2],[11,12.2,Z+.7,Z+7.2,2]],F.armorDark);
    // Stepped nose under an overlapping cap plate that overhangs its sides and rear edge.
    hull([[10.5,12,Z+.8,Z+5.4,1.8],[18,9.6,Z+1.6,Z+4.9,1.6],[20.8,7.2,Z+2.3,Z+4.3,1.2]],F.armor);
    hull([[8.5,11,Z+5,Z+8.6,1.6],[13.8,9.8,Z+5,Z+7.8,1.6],[15.8,8.4,Z+5,Z+6.3,1.3]],F.armor);
    hull([[7.9,11.8,Z+8.35,Z+9.05,1.5],[13.8,10.5,Z+7.55,Z+8.25,1.4],[15.5,9.1,Z+6.15,Z+6.85,1.2]],F.armorLight);
    box(9.3,0,Z+8.86,1.3,11,.12,F.stripe,.5);
    for(const y of [-1,1])box(10.8,y*5.6,Z+8.6,5.6,.3,.08,F.wear);
    face([[15.86,-3,Z+5.6],[15.86,3,Z+5.6],[14.6,3,Z+7.1],[14.6,-3,Z+7.1]],F.recess);
    face([[15.5,-2.4,Z+6],[15.5,2.4,Z+6],[15.05,2.4,Z+6.6],[15.05,-2.4,Z+6.6]],F.glass);
    for(const y of [-1,1])face([[20.85,y*1.8-.5,Z+3.2],[20.85,y*1.8+.5,Z+3.2],[20.85,y*1.8+.5,Z+3.7],[20.85,y*1.8-.5,Z+3.7]],F.glass);
    // Midship: a raised armour deck around the command position.
    loft([plate(-.4,0,Z+7.95,16.6,12.2,1.7),plate(-.4,0,Z+8.75,16,11.6,1.6)],F.armor);
    for(const y of [-1,1])box(-.4,y*5.7,Z+8.73,13,.26,.05,F.wear);
    // Aft engine deck, lower again, with the grille sunk into a deep framed pit.
    loft([plate(-14.6,0,Z+7.2,11.2,11.6,1.5),plate(-14.6,0,Z+7.6,10.8,11.2,1.4)],F.armorDark);
    box(-14.2,2.4,Z+7.6,6.4,4,.05,F.recess,.2);
    for(let x=-16.8;x<=-11.6;x+=.75)box(x,2.4,Z+7.64,.2,3.6,.14,F.seam);
    for(const [x,y,l,w] of [[-14.2,4.65,7.4,.5],[-14.2,.15,7.4,.5],[-17.65,2.4,.5,4],[-10.75,2.4,.5,4]])box(x,y,Z+7.6,l,w,.95,F.armorLight,.1);
    box(-15.4,-3.1,Z+7.6,3.6,3,.45,F.armor,.5);
    // Upper sides: two overlapping wrap panels with a recessed joint, the forward one thicker.
    for(const y of [-1,1]){
        sidePlate([[-8,Z+4.4],[1.8,Z+4.4],[1.8,Z+7.9],[-7.2,Z+7.9],[-8,Z+7.1]],y*6.5,y*.38,F.armorLight);
        sidePlate([[2.4,Z+4.3],[9,Z+4.3],[9.8,Z+5.1],[9.8,Z+7.2],[9,Z+8],[2.4,Z+8]],y*6.5,y*.5,F.armorLight);
        sidePlate([[1.8,Z+4.5],[2.4,Z+4.5],[2.4,Z+7.8],[1.8,Z+7.8]],y*6.5,y*.08,F.void);
        box(5.8,y*6.95,Z+7.98,6.4,.2,.05,F.wear);
        sidePlate([[9.9,Z+1],[11.3,Z+1],[11.3,Z+7.3],[9.9,Z+7.3]],y*6.02,y*.16,F.stripe);
        mark(-4.6,y*6.92,Z+5.4,.75,y);
        // Gun ports: a framed recess with an armoured lip overhanging the housing.
        for(const x of [2,-8]){
            sideRecess(x-2.3,x+2.3,Z+.9,Z+3.9,y*6.5,y,.45,.42);
            loft([[[x-2.9,y*6.5,Z+3.75],[x+2.9,y*6.5,Z+3.75],[x+2.9,y*7.55,Z+3.95],[x-2.9,y*7.55,Z+3.95]],
                [[x-2.9,y*6.5,Z+4.35],[x+2.9,y*6.5,Z+4.35],[x+2.9,y*7.55,Z+4.25],[x-2.9,y*7.55,Z+4.25]]],F.armor);
            box(x,y*7.5,Z+4.2,5.6,.12,.05,F.wear);
        }
        for(const x of [-18.6,-15.4]){sideRecess(x-1.1,x+1.1,Z+1.1,Z+2.4,y*6.1,y,.3,.3);sidePlate([[x-.8,Z+1.3],[x+.8,Z+1.3],[x+.8,Z+1.6],[x-.8,Z+1.6]],y*6.18,y*.02,F.glow)}
    }
    // Command section on the raised deck, offset to port.
    loft([plate(-3,-2.5,Z+8.75,8.6,5.8,1.3),plate(-3.2,-2.5,Z+11,7.8,5.2,1.2)],F.armor);
    loft([plate(-3.9,-2.5,Z+11,5.2,4.4,1),plate(-4.1,-2.5,Z+12.8,4.4,3.7,.9)],F.armorLight);
    face([[1.02,-4.3,Z+9.9],[1.02,-.7,Z+9.9],[.95,-.7,Z+10.55],[.95,-4.3,Z+10.55]],F.glass);
    face([[-1.62,-3.8,Z+11.8],[-1.62,-1.2,Z+11.8],[-1.66,-1.2,Z+12.3],[-1.66,-3.8,Z+12.3]],F.glass);
    sidePlate([[-1.4,Z+8.95],[-.6,Z+8.95],[-.6,Z+10.8],[-1.4,Z+10.8]],-5.38,-.06,F.stripe);
    rod([-5,-2.5,Z+12.8],[-5,-2.5,Z+15.3],.16,.1,F.metal,6);
    box(-3,-2.5,Z+12.8,1.6,1.4,.5,F.recess,.3);
    // Stern outlets in their framed recess.
    endPlate([[-4.3,Z+1.8],[4.3,Z+1.8],[4.3,Z+6.4],[-4.3,Z+6.4]],-21.5,-.06,F.recess);
    for(const [a,b,c,d] of [[-4.8,4.8,Z+6.4,Z+6.8],[-4.8,4.8,Z+1.4,Z+1.8],[-4.8,-4.3,Z+1.8,Z+6.4],[4.3,4.8,Z+1.8,Z+6.4]])
        endPlate([[a,c],[b,c],[b,d],[a,d]],-21.5,-.45,F.armorLight);
    for(const [y,z] of [[-1.6,5.6],[1.6,5.6],[-3.1,4.1],[0,4.1],[3.1,4.1],[-1.6,2.6],[1.6,2.6]])outlet(-21.5,y,Z+z,.7);
    for(const x of [6,-4,-14])for(const y of [-3.2,3.2])liftVent(x,y,Z+.3,3.6,2.4);
    // Gun mounts: compact housings under the lips, muzzles ending close to the hull.
    for(const g of gunshipMounts){
        const {yaw,pitch}=gunshipAim(g,target);
        mount(g.at,yaw,0,()=>rod([0,0,1.1],[0,0,-1.1],g.heavy?1.9:1.5,g.heavy?1.9:1.5,F.recess,14));
        mount(g.at,yaw,pitch,()=>{
            loft([plate(.3,0,-1.15,g.heavy?3.8:2.9,g.heavy?3.2:2.6,.75),plate(.1,0,1.1,g.heavy?3.2:2.4,g.heavy?2.8:2.2,.65)],F.gun);
            box(-.8,0,1.1,1.2,g.heavy?2:1.5,.2,F.armorLight,.3);
            for(const y of g.twin?[-g.twin,g.twin]:[0]){
                const r=g.heavy?.55:.36,end=MUZZLE_END+(g.heavy?.8:0);
                rod([1.5,y,0],[end-.5,y,0],r,r*.94,F.metal,10);
                rod([end-.5,y,0],[end,y,0],r*1.45,r*1.45,F.recess,10);
                rod([end+.01,y,0],[end-.25,y,0],r*.8,r*.8,F.void,10);
            }
        });
    }
    return m.faces;
};

fleetModels.tank=()=>{
    // Broad, low hover tank. The turret is assembled from a core, two angular cheek plates, a raised roof plate
    // (the red stripe runs along its step) and a rear bustle, and sits on a recessed ring above the hull.
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark}=m,z=HOVER,F=FLEET;
    hull([[-12,13.6,z+.6,z+4.6,1.4],[-10.5,15,z,z+5.2,1.6],[8,15,z,z+5.2,1.6],[11.5,13.4,z+.8,z+4.4,1.6],[12.8,11,z+1.6,z+3.6,1.2]],F.armorDark);
    // Deck: a glacis plate forward, an engine deck aft with a sunk grille, a joint between them.
    loft([plate(4.2,0,z+5.2,9,13.6,1.6),plate(4.4,0,z+5.55,8.4,13,1.5)],F.armorLight);
    loft([plate(-6.6,0,z+5.2,9.4,13,1.5),plate(-6.6,0,z+5.45,9.2,12.6,1.4)],F.armor);
    box(-8.6,0,z+5.45,4.2,7.4,.04,F.recess,.3);
    for(let x=-10.3;x<=-7;x+=.7)box(x,0,z+5.48,.18,6.8,.1,F.seam);
    for(const y of [-1,1]){
        box(5,y*6.55,z+5.53,6,.22,.05,F.wear);
        // Upper side plate and a heavier lower plate carrying the lift outlets.
        sidePlate([[-9.5,z+2.7],[8,z+2.7],[8.8,z+3.5],[8.8,z+4.9],[-9.5,z+4.9]],y*7.5,y*.32,F.armorLight);
        sidePlate([[-11,z+.15],[9.6,z+.15],[9.6,z+2.55],[-11,z+2.55]],y*7.5,y*.7,F.armorDark);
        for(const x of [-7,-.5,6]){
            sideRecess(x-1.6,x+1.6,z+.4,z+1.6,y*8.2,y,.28,.3);
            sidePlate([[x-1.3,z+.55],[x+1.3,z+.55],[x+1.3,z+.8],[x-1.3,z+.8]],y*8.25,y*.02,F.glow);
        }
        mark(-6,y*7.85,z+3.3,.6,y);
    }
    endPlate([[-3.6,z+1.4],[3.6,z+1.4],[3.6,z+4],[-3.6,z+4]],-12,-.06,F.recess);
    for(const y of [-2.2,0,2.2])outlet(-12,y,z+2.7,.7);
    for(const x of [6,-6])liftVent(x,0,z,4,7);
    // Turret ring: a dark band set in from the turret's edge, so a shadow line separates turret and hull.
    const tz=z+5.9;
    rod([-1.6,0,z+5.4],[-1.6,0,tz+.05],5.3,5.3,F.recess,20);
    loft([plate(-2.2,0,tz,10.4,9.4,1.6),plate(-2.4,0,tz+1.9,9.8,8.8,1.5)],F.armorDark);
    const cheek=[[4.8,1.9],[4.8,4.4],[1.4,6.4],[-4.2,6.4],[-4.2,4.6],[1.6,1.9]];
    for(const outline of [mirror(cheek),cheek])bevelBlock(m,outline,tz+.05,tz+1.65,tz+2.15,.6,F.armorLight);
    for(const y of [-1,1])sidePlate([[-4.25,tz+.2],[-4.05,tz+.2],[-4.05,tz+1.8],[-4.25,tz+1.8]],y*6.45,y*.06,F.void);
    for(const y of [-1,1])box(3.1,y*4.2,tz+2.14,2.6,.22,.05,F.wear);
    // Roof plate over the cheeks; its step face carries the red stripe.
    loft([plate(-1.4,0,tz+2.1,9.2,8.6,1.7),plate(-1.4,0,tz+2.42,9.2,8.6,1.7)],F.stripe);
    loft([plate(-1.4,0,tz+2.42,9.2,8.6,1.7),plate(-1.6,0,tz+2.72,8.6,8,1.6)],F.armor);
    box(-3.6,-2,tz+2.72,2.4,2.4,.35,F.armorLight,.5);
    // Rear bustle, a separate block behind a joint.
    loft([plate(-7.6,0,tz+.25,2.8,9,1),plate(-7.7,0,tz+1.85,2.6,8.4,.9)],F.armor);
    // Gun housed between the cheeks.
    loft([plate(4.9,0,tz+.35,2.4,3.4,.6),plate(4.8,0,tz+1.9,2.2,3,.55)],F.gun);
    rod([5.8,0,tz+1.15],[15.5,0,tz+1.15],.58,.52,F.metal,10);
    rod([15.5,0,tz+1.15],[16.3,0,tz+1.15],.82,.82,F.recess,10);
    rod([16.31,0,tz+1.15],[16,0,tz+1.15],.48,.48,F.void,10);
    return m.faces;
};

fleetModels.carrier=()=>{
    // Longer troop carrier: the side wall is two or three big panels with recessed joints, a heavier lower plate
    // carries the lift outlets, and the squad door sits deep in a framed opening with a threshold.
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark}=m,z=HOVER,F=FLEET;
    hull([[-16,12,z+.6,z+9.4,1.6],[-15,13,z,z+10,1.8],[8,13,z,z+10,1.8],[12,12.6,z+.4,z+7.4,1.6],[15.4,11,z+1.2,z+5,1.4]],F.armor);
    loft([plate(-3.5,0,z+10,21,11,1.4),plate(-3.5,0,z+10.3,20.6,10.6,1.3)],F.armorLight);
    loft([plate(-4,0,z+10.3,14,4,.8),plate(-4,0,z+11.2,13,3.4,.8)],F.armorDark);
    for(const x of [-11,4])box(x,0,z+10.3,2.8,2.8,.3,F.armorDark,.5);
    for(const y of [-1,1]){
        box(-3.5,y*5.35,z+10.28,18,.24,.05,F.wear);
        // Heavy lower plate around the lift outlets.
        sidePlate([[-15,z+.15],[11,z+.15],[11.6,z+.9],[11.6,z+3.3],[-15,z+3.3]],y*6.5,y*.75,F.armorDark);
        box(-2,y*7.2,z+3.28,25,.2,.05,F.wear);
        for(const x of [-11,-4,4]){
            sideRecess(x-1.6,x+1.6,z+.4,z+1.6,y*7.25,y,.3,.3);
            sidePlate([[x-1.3,z+.55],[x+1.3,z+.55],[x+1.3,z+.8],[x-1.3,z+.8]],y*7.3,y*.02,F.glow);
        }
        // Upper wall: big panels with dark joints; the starboard wall leaves room for the door.
        const panels=y>0?[[-14.6,-3.3],[3.3,9.8]]:[[-14.6,-2.2],[-1.6,9.8]];
        for(const [a,b] of panels)sidePlate([[a,z+3.6],[b,z+3.6],[b,z+9.3],[a+.6,z+9.6],[a,z+9.3]],y*6.5,y*.45,F.armor);
        if(y<0)sidePlate([[-2.2,z+3.7],[-1.6,z+3.7],[-1.6,z+9.4],[-2.2,z+9.4]],-6.5,-.08,F.void);
        for(const x of [-12,-8.5,6.5])sidePlate([[x-.7,z+8],[x+.7,z+8],[x+.7,z+8.7],[x-.7,z+8.7]],y*6.95,y*.04,F.glass);
        sidePlate([[10.2,z+1],[11.4,z+1],[11.4,z+7],[10.2,z+7]],y*6.22,y*.12,F.stripe);
        mark(-11,y*6.96,z+5.4,.7,y);
    }
    // Squad door, starboard: a heavy frame standing proud of the panels, the door set back at the hull face,
    // a threshold plate showing the armour's thickness, and a step below.
    for(const [a,b,c,d] of [[-3.1,3.1,z+9.3,z+9.9],[-3.1,-2.3,z+3.3,z+9.3],[2.3,3.1,z+3.3,z+9.3]])
        sidePlate([[a,c],[b,c],[b,d],[a,d]],6.5,.8,F.armorLight);
    sidePlate([[-2.3,z+3.3],[2.3,z+3.3],[2.3,z+9.3],[-2.3,z+9.3]],6.5,.06,F.armorDark);
    sidePlate([[-.8,z+7.2],[.8,z+7.2],[.8,z+8.2],[-.8,z+8.2]],6.56,.04,F.glass);
    box(1.6,6.62,z+5.6,.4,.2,.3,F.metal);
    box(0,6.95,z+3.05,4.6,.9,.3,F.armorLight,.1);
    box(0,7.2,z+3.32,4.4,.6,.04,F.wear);
    box(0,7.75,z+2,4.4,.9,.25,F.metal);
    for(const y of [-3.2,0,3.2])face([[14.1,y-1.1,z+4.6],[14.1,y+1.1,z+4.6],[13.2,y+1.1,z+5.9],[13.2,y-1.1,z+5.9]],F.glass);
    endPlate([[-5,z+.8],[5,z+.8],[5,z+6.6],[-5,z+6.6]],-16,-.12,F.armorLight);
    rod([-16.3,-5,z+.9],[-16.3,5,z+.9],.32,.32,F.metal,10);
    for(let k=z+1.8;k<z+6.4;k+=.9)box(-16.25,0,k,.12,9,.16,F.seam);
    for(const y of [-3.6,3.6])outlet(-16,y,z+8.1,.62);
    for(const x of [8,-2,-12])liftVent(x,0,z,4,7);
    return m.faces;
};
