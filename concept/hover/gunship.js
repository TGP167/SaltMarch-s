'use strict';
// Concept only: the ribbed heavy-hull family. A hovering gunship (a long central hull, raised spine, repeated flank
// ribs, short outriggers ending in bulky lift pods, and separate turning gun mounts), plus a hover tank and a troop
// carrier in the same armour language. Uses the builder and rasteriser from models.js.

const RIB={...PAINT,hull:'#5a6157',plate:'#6a7363',armour:'#4c534c',gun:'#42484a',gunEdge:'#5f676a',grid:'#2b302d'};
const GUNSHIP_Z=26;

// Gun mounts sit on the starboard flank and under the prow; each turns (yaw) and depresses (pitch) toward a ground
// target given in the ship's own frame. Lift pods are separate: boxy, louvred, with glowing wells underneath.
const gunMounts=[{at:[4,8.2,GUNSHIP_Z+.8],barrel:8.5,twin:.7},{at:[-7,8.2,GUNSHIP_Z+.8],barrel:8.5,twin:.7},
    {at:[15,0,GUNSHIP_Z-2.2],barrel:10,twin:0,heavy:true}];
function gunAim(mount,target,bob=0){
    if(!target)return {yaw:mount.at[1]>0?Math.PI/2:0,pitch:-.25};
    const dx=target[0]-mount.at[0],dy=target[1]-mount.at[1],dz=-(mount.at[2]+bob);
    return {yaw:Math.atan2(dy,dx),pitch:Math.atan2(dz,Math.hypot(dx,dy))};
}
function mountPoint(at,yaw,pitch,[x,y,z]){
    const x1=x*Math.cos(pitch)-z*Math.sin(pitch),z1=x*Math.sin(pitch)+z*Math.cos(pitch);
    return [at[0]+x1*Math.cos(yaw)-y*Math.sin(yaw),at[1]+x1*Math.sin(yaw)+y*Math.cos(yaw),at[2]+z1];
}
// Muzzle points in the ship frame, for tracers.
function gunshipMuzzles(target,recoil=0){
    return gunMounts.flatMap(m=>{
        const {yaw,pitch}=gunAim(m,target),tips=m.twin?[-m.twin,m.twin]:[0];
        return tips.map(y=>mountPoint(m.at,yaw,pitch,[m.barrel+1.6-recoil,y,0]));
    });
}
// Rows of small recessed squares: the fine texture on the prow blocks, only readable in close-up.
function gridPlate(face,x0,x1,y0,y1,z,step=.62,size=.34){
    for(let x=x0+step/2;x<x1;x+=step)for(let y=y0+step/2;y<y1;y+=step)
        face([[x-size/2,y-size/2,z],[x+size/2,y-size/2,z],[x+size/2,y+size/2,z],[x-size/2,y+size/2,z]],RIB.grid);
}
// Ribs along a flank: proud vertical plates with dark recesses between them.
function flankRibs({box,sidePlate},x0,x1,y,z0,z1,step,sign,rib=RIB.plate){
    sidePlate([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y,sign*.1,RIB.dark);
    for(let x=x0+step/2;x<x1;x+=step)box(x,y+sign*.42,z0-.15,step*.5,.66,z1-z0+.3,rib,.12);
}

conceptModels.gunship=({target=null,recoil=0,z:Z=GUNSHIP_Z}={})=>{
    const m=modelBuilder(),{loft,plate,box,rod,face,sidePlate,emblem,topEmblem,liftWell,mount}=m;
    // Central hull: long and heavy, chamfered, with a keel underneath.
    loft([plate(-1,0,Z,42,9.6,1.6),plate(0,0,Z+2,45,10.8,1.8),plate(0,0,Z+5.8,44,10.4,1.8),plate(-1.5,0,Z+7.2,40,8.6,1.6)],RIB.hull);
    box(-1,0,Z-1.3,34,6.2,1.32,RIB.dark,.6);
    // Prow: twin armoured blocks with a recessed grid face.
    for(const y of [-1,1]){
        loft([plate(23.2,y*2.75,Z+.4,7,4.8,1.3),plate(24.4,y*2.75,Z+3.4,8.4,5.2,1.6),plate(23.6,y*2.75,Z+6.6,6.6,4.6,1.4)],RIB.armour);
        gridPlate(face,21,26.2,y*2.75-2,y*2.75+2,Z+6.62);
    }
    // Raised spine with stepped segments, the bridge tower near the stern, and the faction stripe.
    loft([plate(-2,0,Z+7.2,32,4.6,1),plate(-2,0,Z+9.4,30,3.6,1)],RIB.plate);
    for(const x of [9,4,-1,-6])box(x,0,Z+9.4,3.6,3,.7,RIB.armour,.4);
    loft([plate(-12,0,Z+9.4,7,5.2,1.2),plate(-12.3,0,Z+12.4,6,4.4,1.1)],RIB.hull);
    face([[-8.75,-1.6,Z+10.6],[-8.75,1.6,Z+10.6],[-9.2,1.5,Z+11.8],[-9.2,-1.5,Z+11.8]],RIB.glass);
    rod([-13.4,0,Z+12.4],[-13.4,0,Z+15.4],.18,.12,RIB.metal,6);
    box(-1,0,Z+10.12,26,.6,.06,RIB.accent);
    topEmblem(-12.3,0,Z+12.42,1);
    // Repeated ribs along both flanks.
    for(const y of [-1,1])flankRibs(m,-19.5,17,y*5.3,Z+1.4,Z+5.8,2.3,y);
    // Stern: engine block and dimly glowing thrust vents.
    box(-23,0,Z+1,4,8,5.4,RIB.armour,.8);
    for(const y of [-2,2])rod([-25,y,Z+3.6],[-26.6,y,Z+3.6],1.3,1.15,RIB.black,12),rod([-26.4,y,Z+3.6],[-26.65,y,Z+3.6],.95,.95,RIB.glowDim,12);
    // Outriggers ending in bulky lift pods: louvred, chevron-marked, glowing wells underneath.
    const pod=12.4;
    for(const x of [11.5,-13.5])for(const y of [-1,1]){
        loft([[[x-1.8,y*5.2,Z+3],[x+1.8,y*5.2,Z+3],[x+1.8,y*5.2,Z+5.2],[x-1.8,y*5.2,Z+5.2]],
            [[x-1.3,y*(pod-2.4),Z+3.4],[x+1.3,y*(pod-2.4),Z+3.4],[x+1.3,y*(pod-2.4),Z+4.8],[x-1.3,y*(pod-2.4),Z+4.8]]],RIB.dark);
        loft([plate(x,y*pod,Z+1.6,6.6,4.6,1.2),plate(x,y*pod,Z+5,7,4.9,1.4),plate(x,y*pod,Z+5.9,5.8,4,1.1)],RIB.plate);
        for(let k=-1.8;k<=1.8;k+=.72)box(x+k,y*pod,Z+5.92,.24,3.2,.12,RIB.black);
        liftWell(x,y*pod,Z+.7,1.85,.95);
        box(x,y*(pod+2.47),Z+2.6,4.8,.14,.5,RIB.accent);
        emblem(x-1.3,y*(pod+2.47),Z+3.6,.6,y);
    }
    emblem(-4,5.3*1+.55,Z+4.2,1,1);emblem(-4,-5.3-.55,Z+4.2,1,-1);
    // Gun mounts: fixed sponson bases and separate turning turrets with long barrels.
    for(const g of gunMounts){
        const {yaw,pitch}=gunAim(g,target);
        // Fixed sponson: a stub from the hull side to the turret ring (gunmetal, unlike the olive lift pods).
        if(g.heavy)box(g.at[0],0,g.at[2]+.6,5,5,1.6,RIB.gun,.8);
        else{box(g.at[0],g.at[1]-1.6,g.at[2]-.3,4,3.4,2.2,RIB.gun,.6);box(g.at[0],g.at[1]-1.6,g.at[2]+1.9,4,3.4,.12,RIB.accent,.6)}
        mount(g.at,yaw,0,()=>rod([0,0,1.1],[0,0,-.5],g.heavy?2.4:2,g.heavy?2.4:2,RIB.gunEdge,16));
        mount(g.at,yaw,pitch,()=>{
            loft([plate(.3,0,-1.5,g.heavy?4.8:4.2,g.heavy?4:3.6,.9),plate(.5,0,1.3,g.heavy?4.2:3.6,g.heavy?3.6:3.2,.8)],RIB.gun);
            box(-1.6,0,-.4,1.2,g.heavy?3.4:3,1.4,RIB.accent,.3);
            for(const y of g.twin?[-g.twin,g.twin]:[0]){
                rod([2.2-recoil,y,0],[g.barrel-recoil,y,0],g.heavy?.62:.44,g.heavy?.56:.4,RIB.metal,8);
                box(g.barrel+.7-recoil,y,-(g.heavy?.75:.55),1.6,g.heavy?1.4:1.05,g.heavy?1.5:1.1,RIB.black,.25);
            }
        });
    }
    return m.faces;
};

conceptModels.ribTank=()=>{
    // A low hover tank: ribbed skirts with recessed lift housings along the lower edge, and a broad turret.
    const m=modelBuilder(),{loft,plate,box,rod,face,sidePlate,emblem,topEmblem}=m,z0=2.1,hz=z0+1.4;
    for(const y of [-1,1]){
        sidePlate([[-13.4,z0],[11.6,z0],[13.6,z0+2.6],[12.8,z0+4.3],[-13.6,z0+4.3],[-13.6,z0+.6]],y*8,y*.6,RIB.plate);
        flankRibs(m,-12,10.6,y*8.6,z0+1.5,z0+4.1,2.2,y);
        for(const x of [-8.5,-1.5,5.5]){
            sidePlate([[x-1.9,z0+.1],[x+1.9,z0+.1],[x+1.9,z0+1.25],[x-1.9,z0+1.25]],y*8.62,y*.02,RIB.black);
            box(x,y*8.4,z0-.02,3.6,.9,.14,RIB.glow);
        }
    }
    loft([plate(-.5,0,z0+.2,25.4,15.4,1),plate(-.5,0,hz,26,15.8,1.2)],RIB.dark);
    loft([plate(-.5,0,hz,25,14.8,1),plate(0,0,hz+2,26.2,15.2,1.2),plate(-.8,0,hz+3.6,23.6,14.2,1.6)],RIB.hull);
    face([[12.6,-6,hz+2.2],[12.6,6,hz+2.2],[10.8,5.8,hz+3.5],[10.8,-5.8,hz+3.5]],RIB.armour);
    box(-10.6,0,hz+3.6,4,10,.7,RIB.dark,.4);
    for(const x of [-12,-11.2,-10.4,-9.6])box(x,0,hz+4.3,.22,8.4,.1,RIB.black);
    // Broad, flat turret with a raised spine of its own and a heavy gun.
    const tz=hz+3.6;
    loft([plate(-1.6,0,tz,14,12.6,1.8),plate(-1.4,0,tz+2.8,13.4,12,2),plate(-2,0,tz+3.5,11.6,10.2,1.9)],RIB.hull);
    for(const y of [-1,1])flankRibs(m,-6.8,3.6,y*6.25,tz+.5,tz+2.6,1.7,y);
    box(-2.4,0,tz+3.5,7,2.6,.8,RIB.plate,.5);
    box(-2.4,0,tz+4.32,6,.5,.05,RIB.accent);
    box(5.8,0,tz+.5,2.2,5.6,2.6,RIB.armour,.5);
    rod([7,0,tz+1.8],[19.6,0,tz+1.8],.72,.64,RIB.metal,8);
    box(19.8,0,tz+1.05,1.8,1.8,1.5,RIB.black,.3);
    rod([7,2.1,tz+1.4],[10.5,2.1,tz+1.4],.2,.2,RIB.metal,6);
    for(const y of [-1,1])emblem(-1.4,y*6.85,tz+1.25,.7,y);
    topEmblem(-6.5,3.4,tz+3.52,.8);
    return m.faces;
};

conceptModels.ribCarrier=()=>{
    // A long troop carrier: a tall ribbed compartment with a raised roof spine, a squad door and a rear ramp.
    const m=modelBuilder(),{loft,plate,box,rod,face,sidePlate,emblem,topEmblem}=m,z0=2.1,cz=z0+3.4;
    for(const y of [-1,1]){
        sidePlate([[-17,z0+.2],[15.6,z0+.2],[17,z0+2.3],[16.2,z0+3.4],[-17,z0+3.4]],y*7.05,y*.5,RIB.plate);
        for(const x of [-12,-5,2,9]){
            sidePlate([[x-2,z0+.3],[x+2,z0+.3],[x+2,z0+1.5],[x-2,z0+1.5]],y*7.57,y*.02,RIB.black);
            box(x,y*7.3,z0-.02,3.8,.9,.14,RIB.glow);
        }
    }
    loft([plate(0,0,z0,32.6,13.6,1.2),plate(0,0,cz,33.4,14.2,1.3)],RIB.dark);
    loft([plate(-2.4,0,cz,28.4,14,1),plate(-2.4,0,cz+5.4,28.4,14,1),plate(-2.6,0,cz+6.4,27.6,12,1.6)],RIB.hull);
    // Ribs along the compartment, broken by the squad door on the starboard side.
    for(const y of [-1,1])for(const [x0,x1] of y>0?[[-16,-2.2],[4.4,11.4]]:[[-16,11.4]])flankRibs(m,x0,x1,y*7,cz+.6,cz+5,2.3,y);
    sidePlate([[-1.8,cz],[3.8,cz],[3.8,cz+6],[-1.8,cz+6]],7,.2,RIB.dark);
    sidePlate([[-1.4,cz+.2],[3.4,cz+.2],[3.4,cz+5.7],[-1.4,cz+5.7]],7.2,.12,RIB.plate);
    sidePlate([[-.2,cz+3.9],[2.2,cz+3.9],[2.2,cz+5],[-.2,cz+5]],7.32,.04,RIB.glass);
    box(2.9,7.45,cz+2.6,.5,.2,.3,RIB.accent);
    box(1,7.6,cz-.8,4.6,1,.3,RIB.metal);
    // Sloped cab with vision slits.
    loft([[[11.4,-7,cz],[16.8,-6.6,cz],[16.8,6.6,cz],[11.4,7,cz]],[[11.4,-6.8,cz+5],[13.4,-6.2,cz+4.2],[13.4,6.2,cz+4.2],[11.4,6.8,cz+5]]],RIB.hull);
    face([[16.4,-5.4,cz+1],[16.4,5.4,cz+1],[13.8,5,cz+3.8],[13.8,-5,cz+3.8]],RIB.armour);
    for(const y of [-3.2,0,3.2])face([[15.3,y-1.2,cz+2.5],[15.3,y+1.2,cz+2.5],[14.5,y+1.1,cz+3.4],[14.5,y-1.1,cz+3.4]],RIB.glass);
    // Raised roof spine with hatches and a small turret.
    loft([plate(-3,0,cz+6.4,22,4,.8),plate(-3,0,cz+7.8,20,3.2,.8)],RIB.plate);
    box(-3,0,cz+7.82,18,.5,.05,RIB.accent);
    for(const x of [-12,7])box(x,0,cz+6.4,3,3,.35,RIB.armour,.5);
    box(4,-4,cz+6.4,3.6,3.2,1.5,RIB.dark,.5);rod([5.4,-4,cz+7.2],[9.4,-4,cz+7.2],.22,.2,RIB.metal,8);
    // Rear ramp: hinge, treads, rams.
    loft([[[-16.55,-5,cz+.2],[-16.55,5,cz+.2],[-16.55,5,cz+5.6],[-16.55,-5,cz+5.6]],[[-16.85,-5,cz+.2],[-16.85,5,cz+.2],[-16.85,5,cz+5.6],[-16.85,-5,cz+5.6]]],RIB.plate);
    rod([-16.9,-5,cz+.3],[-16.9,5,cz+.3],.32,.32,RIB.metal,10);
    for(let z=cz+1.1;z<cz+5.4;z+=.9)box(-16.95,0,z,.12,9,.18,RIB.dark);
    for(const y of [-5.4,5.4])rod([-16.6,y,cz+5],[-17.1,y,cz+1],.2,.2,RIB.metal,8);
    box(-17,0,cz+5.6,.3,10.4,.35,RIB.accent);
    emblem(-9,-7.5,cz+2.3,.9,-1);emblem(8,7.5,cz+2.3,.9,1);
    topEmblem(-12,3.8,cz+6.42,.8);
    return m.faces;
};
