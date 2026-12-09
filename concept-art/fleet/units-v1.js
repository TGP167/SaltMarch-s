'use strict';
// Frozen copy of the first geometry pass, kept only for before-and-after renders.
// Industrial Fleet Armor units (concept). Built with fleetBuilder from voxel.js; rules in UNIT_ART_STYLE.md.

const GUNSHIP_Z=26;     // gunship hover altitude, in model units (ground vehicles hover at 2)
const HOVER=2;

// Gun mounts sit in armoured recesses along the lower sides, plus one under the stepped nose. `normal` is the
// direction the recess faces; a mount turns up to 75 degrees either side of it and dips to 65 degrees.
const gunshipMounts=[
    {at:[2,6.95,GUNSHIP_Z+2.35],normal:Math.PI/2,twin:.5},{at:[-8,6.95,GUNSHIP_Z+2.35],normal:Math.PI/2,twin:.5},
    {at:[2,-6.95,GUNSHIP_Z+2.35],normal:-Math.PI/2,twin:.5},{at:[-8,-6.95,GUNSHIP_Z+2.35],normal:-Math.PI/2,twin:.5},
    {at:[16.4,0,GUNSHIP_Z+.3],normal:0,twin:0,heavy:true}];
function gunshipAim(m,target){
    if(!target)return {yaw:m.normal,pitch:-.18};
    const dx=target[0]-m.at[0],dy=target[1]-m.at[1],dz=-m.at[2];
    let yaw=Math.atan2(dy,dx),off=Math.atan2(Math.sin(yaw-m.normal),Math.cos(yaw-m.normal));
    const limit=m.heavy?Math.PI/2:Math.PI*75/180;
    if(Math.abs(off)>limit)off=Math.sign(off)*limit;
    return {yaw:m.normal+off,pitch:Math.max(-65*Math.PI/180,Math.atan2(dz,Math.hypot(dx,dy))),covered:Math.abs(Math.atan2(Math.sin(yaw-m.normal),Math.cos(yaw-m.normal)))<=limit};
}
const MUZZLE_END=4.1;
function gunshipMuzzles(target){
    return gunshipMounts.flatMap(m=>{
        const a=gunshipAim(m,target);
        if(target&&!a.covered)return [];
        return (m.twin?[-m.twin,m.twin]:[0]).map(y=>{
            const x=MUZZLE_END+(m.heavy?.6:0),x1=x*Math.cos(a.pitch),z1=x*Math.sin(a.pitch);
            return [m.at[0]+x1*Math.cos(a.yaw)-y*Math.sin(a.yaw),m.at[1]+x1*Math.sin(a.yaw)+y*Math.cos(a.yaw),m.at[2]+z1];
        });
    });
}

fleetModels.gunship=({target=null}={})=>{
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark,mount}=m,Z=GUNSHIP_Z,F=FLEET;
    // Lower hull: one continuous mass, tapering at the stern around the thrust outlets and at the bow into the prow.
    hull([[-21.5,10.4,Z+1.4,Z+7,1.8],[-20,12.2,Z+.7,Z+7.8,2],[-6,13,Z+.3,Z+8,2],[8,13,Z+.3,Z+7.8,2],[11,12.2,Z+.7,Z+7.2,2]],F.armorDark);
    // Stepped nose: a lower prow wedge, then a raised upper step with a sloped front and a vision slot.
    hull([[10.5,12,Z+.8,Z+5.4,1.8],[18,9.6,Z+1.6,Z+4.9,1.6],[20.8,7.2,Z+2.3,Z+4.3,1.2]],F.armor);
    hull([[8.5,11,Z+5,Z+8.6,1.6],[13.8,9.8,Z+5,Z+7.8,1.6],[15.8,8.4,Z+5,Z+6.3,1.3]],F.armor);
    face([[15.86,-3,Z+5.6],[15.86,3,Z+5.6],[14.6,3,Z+7.25],[14.6,-3,Z+7.25]],F.recess);
    face([[15.5,-2.4,Z+6.05],[15.5,2.4,Z+6.05],[15.05,2.4,Z+6.7],[15.05,-2.4,Z+6.7]],F.glass);
    for(const y of [-1,1])face([[20.85,y*1.8-.5,Z+3.2],[20.85,y*1.8+.5,Z+3.2],[20.85,y*1.8+.5,Z+3.7],[20.85,y*1.8-.5,Z+3.7]],F.glass);
    // Upper armour: a broad plate wrapping the top and the upper sides, lighter than the hull beneath.
    box(.5,0,Z+8,17,11.6,.32,F.armorLight,1.4);
    for(const y of [-1,1]){
        sidePlate([[-8,4.4+Z],[9,4.4+Z],[9.8,5.2+Z],[9.8,7.2+Z],[9,7.9+Z],[-7.2,7.9+Z],[-8,7.1+Z]],y*6.5,y*.36,F.armorLight);
        for(const x of [-2,4])sidePlate([[x-.06,4.6+Z],[x+.06,4.6+Z],[x+.06,7.7+Z],[x-.06,7.7+Z]],y*6.86,y*.03,F.seam);
        // Identification stripe wrapping the hull just behind the nose.
        sidePlate([[9.9,Z+1],[11.3,Z+1],[11.3,Z+7.3],[9.9,Z+7.3]],y*6.02,y*.16,F.stripe);
        mark(-4.6,y*6.86,Z+5.4,.75,y);
        // Gun recesses in the lower sides, framed by armour.
        for(const x of [2,-8])sideRecess(x-2.3,x+2.3,Z+.9,Z+3.9,y*6.5,y,.45,.42);
        // Side thrust slots low at the stern: dark openings with the glow set back inside.
        for(const x of [-18.6,-15.4]){sideRecess(x-1.1,x+1.1,Z+1.1,Z+2.4,y*6.1,y,.3,.3);sidePlate([[x-.8,Z+1.3],[x+.8,Z+1.3],[x+.8,Z+1.6],[x-.8,Z+1.6]],y*6.18,y*.02,F.glow)}
    }
    box(10.6,0,Z+7.76,1.4,11.4,.4,F.stripe,.6);
    // Command section, raised and offset to port: two stepped tiers with forward vision blocks and a mast.
    loft([plate(-3,-2.5,Z+8.2,8.6,5.8,1.3),plate(-3.2,-2.5,Z+10.5,7.8,5.2,1.2)],F.armor);
    loft([plate(-3.9,-2.5,Z+10.5,5.2,4.4,1),plate(-4.1,-2.5,Z+12.3,4.4,3.7,.9)],F.armorLight);
    face([[1.02,-4.3,Z+9.4],[1.02,-.7,Z+9.4],[.95,-.7,Z+10.05],[.95,-4.3,Z+10.05]],F.glass);
    face([[-1.62,-3.8,Z+11.3],[-1.62,-1.2,Z+11.3],[-1.66,-1.2,Z+11.8],[-1.66,-3.8,Z+11.8]],F.glass);
    sidePlate([[-1.4,Z+8.4],[-.6,Z+8.4],[-.6,Z+10.3],[-1.4,Z+10.3]],-5.38,-.06,F.stripe);
    rod([-5,-2.5,Z+12.3],[-5,-2.5,Z+14.8],.16,.1,F.metal,6);
    box(-3,-2.5,Z+12.3,1.6,1.4,.5,F.recess,.3);
    // Equipment deck to starboard aft: low boxes and a grille where panels meet.
    box(-12.5,2.6,Z+7.8,7,5,1,F.armorDark,.6);
    for(let x=-15.4;x<=-9.8;x+=.8)box(x,2.6,Z+8.8,.22,3.8,.1,F.seam);
    box(-12.5,-3,Z+7.8,4,3.2,.6,F.armor,.5);
    // Stern: the outlets sit in a framed recess inside the hull outline (2-3-2 cluster).
    endPlate([[-4.3,Z+1.8],[4.3,Z+1.8],[4.3,Z+6.8],[-4.3,Z+6.8]],-21.5,-.06,F.recess);
    for(const [a,b,c,d] of [[-4.8,4.8,Z+6.8,Z+7.2],[-4.8,4.8,Z+1.4,Z+1.8],[-4.8,-4.3,Z+1.8,Z+6.8],[4.3,4.8,Z+1.8,Z+6.8]])
        endPlate([[a,c],[b,c],[b,d],[a,d]],-21.5,-.45,F.armorLight);
    for(const [y,z] of [[-1.6,5.9],[1.6,5.9],[-3.1,4.3],[0,4.3],[3.1,4.3],[-1.6,2.7],[1.6,2.7]])outlet(-21.5,y,Z+z,.74);
    // Belly lift vents, inside the outline.
    for(const x of [6,-4,-14])for(const y of [-3.2,3.2])liftVent(x,y,Z+.3,3.6,2.4);
    // Gun mounts: housings in the plate colours, a step darker, with short heavy muzzles.
    for(const g of gunshipMounts){
        const {yaw,pitch}=gunshipAim(g,target);
        mount(g.at,yaw,0,()=>rod([0,0,1.2],[0,0,-1.2],g.heavy?1.9:1.6,g.heavy?1.9:1.6,F.recess,14));
        mount(g.at,yaw,pitch,()=>{
            loft([plate(.4,0,-1.25,g.heavy?3.8:3.2,g.heavy?3.2:2.8,.8),plate(.2,0,1.2,g.heavy?3.2:2.6,g.heavy?2.8:2.4,.7)],F.gun);
            box(-.9,0,1.2,1.4,g.heavy?2:1.6,.2,F.armorLight,.3);
            for(const y of g.twin?[-g.twin,g.twin]:[0]){
                const r=g.heavy?.55:.36,end=MUZZLE_END+(g.heavy?.6:0);
                rod([1.8,y,0],[end-.5,y,0],r,r*.94,F.metal,10);
                rod([end-.5,y,0],[end,y,0],r*1.45,r*1.45,F.recess,10);
                rod([end+.01,y,0],[end-.25,y,0],r*.8,r*.8,F.void,10);
            }
        });
    }
    return m.faces;
};

fleetModels.tank=()=>{
    // Broad, low hover tank: a wide hull, a broad low turret carrying the gun forward, thrust outlets at the stern.
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark}=m,z=HOVER,F=FLEET;
    hull([[-12,13.6,z+.6,z+4.6,1.4],[-10.5,15,z,z+5.2,1.6],[8,15,z,z+5.2,1.6],[11.5,13.4,z+.8,z+4.4,1.6],[12.8,11,z+1.6,z+3.6,1.2]],F.armorDark);
    box(-1,0,z+5.2,19,13.2,.3,F.armorLight,1.6);
    for(const y of [-1,1]){
        sidePlate([[-9.5,z+2.6],[8,z+2.6],[8.8,z+3.4],[8.8,z+4.9],[-9.5,z+4.9]],y*7.5,y*.3,F.armorLight);
        for(const x of [-7,-.5,6])sideRecess(x-1.6,x+1.6,z+.35,z+1.5,y*7.5,y,.3,.3);
        for(const x of [-7,-.5,6])sidePlate([[x-1.3,z+.5],[x+1.3,z+.5],[x+1.3,z+.75],[x-1.3,z+.75]],y*7.55,y*.02,F.glow);
        mark(-6,y*7.85,z+3.2,.6,y);
    }
    endPlate([[-3.6,z+1.4],[3.6,z+1.4],[3.6,z+4],[-3.6,z+4]],-12,-.06,F.recess);
    for(const y of [-2.2,0,2.2])outlet(-12,y,z+2.7,.7);
    for(const x of [6,-6])liftVent(x,0,z,4,7);
    // Broad turret, a step up, with the gun housed in its front armour.
    const tz=z+5.5;
    loft([plate(-2,0,tz,12.4,12.6,2),plate(-2.2,0,tz+2.4,11.4,11.4,1.9),plate(-2.6,0,tz+2.9,9.4,9.4,1.6)],F.armor);
    box(-2.6,0,tz+2.9,1.6,9.4,.06,F.stripe,.2);
    box(-5.5,2.6,tz+2.9,2.6,2.4,.4,F.armorLight,.5);
    loft([plate(4.6,0,tz+.3,2.6,4.4,.7),plate(4.4,0,tz+2.2,2.2,3.8,.6)],F.gun);
    rod([5.6,0,tz+1.25],[15.5,0,tz+1.25],.58,.52,F.metal,10);
    rod([15.5,0,tz+1.25],[16.3,0,tz+1.25],.82,.82,F.recess,10);
    rod([16.31,0,tz+1.25],[16,0,tz+1.25],.48,.48,F.void,10);
    for(const y of [-1,1])sidePlate([[-6,tz+.6],[2.2,tz+.6],[2.2,tz+1.1],[-6,tz+1.1]],y*6.25,y*.05,F.stripe);
    return m.faces;
};

fleetModels.carrier=()=>{
    // Longer troop carrier: a sloped cab, a tall compartment with a squad door, and a rear ramp under the outlets.
    const m=fleetBuilder(),{hull,box,loft,plate,rod,face,sidePlate,endPlate,sideRecess,outlet,liftVent,mark}=m,z=HOVER,F=FLEET;
    hull([[-16,12,z+.6,z+9.4,1.6],[-15,13,z,z+10,1.8],[8,13,z,z+10,1.8],[12,12.6,z+.4,z+7.4,1.6],[15.4,11,z+1.2,z+5,1.4]],F.armor);
    box(-3.5,0,z+10,21,11,.3,F.armorLight,1.4);
    loft([plate(-4,0,z+10.3,14,4,.8),plate(-4,0,z+11.2,13,3.4,.8)],F.armorDark);
    for(const x of [-11,4])box(x,0,z+10.3,2.8,2.8,.3,F.armorDark,.5);
    for(const y of [-1,1]){
        sidePlate([[-14,z+1],[7,z+1],[7,z+3],[-14,z+3]],y*6.5,y*.3,F.armorDark);
        for(const x of [-11,-4,4])sideRecess(x-1.6,x+1.6,z+.3,z+1.4,y*6.5,y,.3,.3);
        for(const x of [-11,-4,4])sidePlate([[x-1.3,z+.45],[x+1.3,z+.45],[x+1.3,z+.7],[x-1.3,z+.7]],y*6.55,y*.02,F.glow);
        sidePlate([[10.2,z+1],[11.4,z+1],[11.4,z+7],[10.2,z+7]],y*6.22,y*.12,F.stripe);
        mark(-10,y*6.85,z+5.6,.7,y);
    }
    // Squad door, starboard: a framed opening sized for a trooper (7 units tall), with a vision block and step.
    sideRecess(-2.2,2.2,z+2.6,z+9.4,6.5,1,.45,.4,F.armorDark);
    sidePlate([[-.8,z+7.3],[.8,z+7.3],[.8,z+8.3],[-.8,z+8.3]],6.96,.05,F.glass);
    box(0,7.4,z+2,4.4,1,.3,F.metal);
    // Cab vision blocks.
    for(const y of [-3.2,0,3.2])face([[14.1,y-1.1,z+4.6],[14.1,y+1.1,z+4.6],[13.2,y+1.1,z+5.9],[13.2,y-1.1,z+5.9]],F.glass);
    // Rear ramp in a framed recess, thrust outlets above it.
    endPlate([[-5,z+.8],[5,z+.8],[5,z+6.6],[-5,z+6.6]],-16,-.12,F.armorLight);
    rod([-16.3,-5,z+.9],[-16.3,5,z+.9],.32,.32,F.metal,10);
    for(let k=z+1.8;k<z+6.4;k+=.9)box(-16.25,0,k,.12,9,.16,F.seam);
    for(const y of [-3.6,3.6])outlet(-16,y,z+8.1,.62);
    for(const x of [8,-2,-12])liftVent(x,0,z,4,7);
    return m.faces;
};
