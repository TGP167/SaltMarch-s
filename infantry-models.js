'use strict';
// Infantry miniatures: one modern soldier figure per class, built from the shared face helpers in models.js (x forward,
// y starboard, z up, ground at z=0, helmet top near z=20, the same height the old figure had).
// The loadout drives the silhouette: the weapon (rifle, SMG, support weapon) and the kit (grenades, light pack,
// protection, engineer). The pose follows what the stack is doing:
//   idle   stride 0, no combat stage: weapon held low at the ready
//   march  stride ±1: legs swing, the weapon is carried (rifle slung, SMG across the chest, support weapon shouldered)
//   fire   rig.stage 1/2: weapon at the shoulder; stage 2 is the recoil frame. The muzzle is reported as 'primary'.
const infantryWeapons={
    // Polymer carbines: stock, receiver with top rail, handguard and barrel lengths and radii; grip and fore-grip positions.
    rifle:{stock:[0,2.6,.48,.4],body:[2.6,5.6,.56,.5],guard:[5.6,8.4,.46,.44],barrel:[8.4,10.4,.2,.18],mag:[4.4,1.5],grip:3.1,fore:7},
    smg:{stock:[0,1.6,.34,.3],body:[1.6,4.4,.56,.5],guard:[4.4,5.8,.44,.42],barrel:[5.8,6.8,.26,.24],mag:[3.6,2.1],grip:2,fore:5.2},
    supportWeapon:{stock:[0,2.6,.6,.52],body:[2.6,6.2,.78,.7],guard:[6.2,9.2,.52,.5],barrel:[9.2,12.2,.3,.26],mag:[4.4,1.5],grip:2.9,fore:7.8,bipod:11.6}
};
function infantryMiniature(side,stride,design,rig,{face,loft,body,rod,panel,plate,barrel}){
    const gun=infantryWeapons[design.gun]?design.gun:'rifle',kit=design.kit||'none',spec=infantryWeapons[gun];
    const stage=rig.stage||0,pose=stage?'fire':stride?'march':'idle';
    // Modern kit: field uniform, a plate carrier over it, a rounded ballistic helmet and black polymer weapons.
    // Bright enough to read on the map: a light field uniform with darker camouflage patches, a clearly darker plate
    // carrier and gear, tan boots, and a helmet with a cover a shade off the uniform.
    const tunic=side?'#a89a7c':'#8e9277',trousers=side?'#9a8d70':'#7d8268',camo=side?'#7a6c52':'#5c6147',
        webbing=side?'#5a4c38':'#4a4f36',helmet=side?'#9c8f72':'#7c8164',helmetEdge=side?'#7c6f55':'#5e634a',mark=side?'#c0553f':'#4f8fb8',
        armour=side?'#6a5c45':'#535a3e',armourEdge=side?'#5a4c38':'#42462f',skin='#c99173',boot='#6e5a40',steel='#2c302f',wood='#232625',dark='#1c1f1e',canvas=side?'#8a7a5c':'#6f7a52',glove='#3a3a30';
    const add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,k)=>a.map(v=>v*k),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    const unit=a=>scale(a,1/Math.hypot(...a));
    const heavy=kit==='protection',bulk=heavy?1.12:1;

    // Legs: a march swings them; firing takes a braced stance; idle stands at ease.
    const swing=pose==='march'?stride*1.25:pose==='fire'?.85:.25;
    for(const sign of [-1,1]){
        const s=sign*swing,y=sign*1.15;
        const hip=[-.4,y,9.2],knee=[.35+s*.75,y*1.18,5.3-(pose==='fire'?.35:0)],ankle=[-.35+s*1.15,y*1.3,1.5];
        rod(hip,knee,1.25,1.05,trousers);rod(knee,ankle,1.02,.78,trousers);
        rod(mix(hip,knee,.35),mix(hip,knee,.6),1.3,1.1,camo,6);                                     // camouflage patch
        // Laced combat boots up the ankle; protection adds knee guards.
        rod(add(ankle,[0,0,1.7]),add(ankle,[0,0,.5]),.95,.95,boot);
        loft([plate(ankle[0]+.45,ankle[1],0,2.9,1.5,.35),plate(ankle[0]+.35,ankle[1],1,2.5,1.4,.35)],boot);
        if(heavy)panel(knee[0]+.75,knee[1],knee[2]-.8,.6,1.4,1.8,armour);   // knee guard
    }

    // Torso: uniform top, a slim belt, and a plate carrier for everyone; protection adds heavier plates.
    loft([plate(-.15,0,8.6,2.9*bulk,3.9*bulk,.6),plate(0,0,11.2,3.1*bulk,4.4*bulk,.7),plate(.15,0,14.2,3.2*bulk,5*bulk,.85),
        plate(.1,0,15.1,2.4,3.6,.7)],tunic);
    panel(0,0,9.4,3.25*bulk,4.4*bulk,.55,dark);
    loft([plate(.05,0,9.9,3.6*bulk,4.8*bulk,.45),plate(.12,0,14.3,3.8*bulk,5.3*bulk,.55)],webbing);       // plate carrier
    for(const y of [-1.5,1.5])face([[1.2,y,14.6],[1.2,y+.7,14.6],[.9,y*.8+.7,15.6],[.9,y*.8,15.6]],webbing);   // shoulder straps
    panel(1.86*bulk,0,10.4,.18,4.2*bulk,.35,armourEdge);                                                 // cummerbund edge
    if(heavy){
        loft([plate(.2,0,10.1,4.1,5.3,.6),plate(.25,0,14.4,4.3,5.8,.75)],armour);
        for(const z of [11,12.6])panel(2.2,0,z,.14,3.4,.35,armourEdge);                                      // plate seams
        for(const y of [-1,1])loft([plate(.1,y*3,13,2.8,1.9,.45),plate(.1,y*3.2,15.1,3,2.3,.55)],armour);  // pauldrons
        panel(1.2,0,7.4,1.6,3,1.6,armour);   // groin plate
    }
    // Magazine pouches on the carrier show the weapon: three rifle magazines, tall SMG magazines, or a box-magazine pouch.
    {
        const front=(heavy?2.25:1.95);
        if(gun==='smg')for(const y of [-1.1,0,1.1])panel(front,y,10.6,.75,.85,2.2,armourEdge);
        else if(gun==='supportWeapon')panel(front,-.7,10.4,1.1,2.4,1.8,armourEdge);
        else for(const y of [-1.3,0,1.3])panel(front,y,10.5,.7,1,1.6,armourEdge);
        panel(front-.1,0,13.4,.35,2.6,.9,armourEdge);                                                    // admin pouch
    }
    if(kit==='grenades'){
        // Round fragmentation grenades in pouches on the carrier's sides.
        for(const y of [-2.2,2.2]){panel(1.4,y,11.2,1,.8,1.3,webbing);rod([1.4,y,12.1],[1.4,y,12.7],.42,.42,'#555c3e',8)}
        rod([2.25,1.9,12.9],[2.25,1.9,13.5],.4,.4,'#555c3e',8);
    }

    // Back: a low assault pack; the light pack is a hydration carrier; the engineer carries a frame pack and tools.
    if(kit==='lightPack')loft([plate(-2.05,0,11.3,1,2.4,.4),plate(-2.05,0,14.2,.9,2.2,.4)],canvas);
    else if(kit==='engineer'){
        loft([plate(-2.5,0,9.2,2.4,3.9,.5),plate(-2.6,0,15.6,2.6,4.1,.5)],canvas);
        rod([-3.9,-1.4,8],[-3.9,-1.4,16.2],.22,.22,wood);panel(-3.9,-1.4,6.6,.25,1.3,1.6,steel);         // shovel
        rod([-4,1.5,9.5],[-4,1.5,15],.2,.2,wood);panel(-4,1.5,14.8,1.8,.4,.4,steel);                    // pick
        panel(-3.9,0,12.4,.8,1.4,1.2,dark);                                                             // detonator kit
        panel(.4,-2.6,9.6,1.8,.4,1.4,canvas);                                                            // charge satchel
    }else{
        loft([plate(-2.25,0,10.6,1.6,3.3,.6),plate(-2.3,0,14.3,1.7,3.4,.6)],canvas);
        panel(-3.1,0,12.2,.25,2.2,2.2,webbing);                                                          // MOLLE panel on the pack
    }
    // Radio whip on the support gunner, so the support team reads at a glance.
    if(gun==='supportWeapon'&&kit!=='engineer')rod([-2.9,-1.3,14.5],[-3.4,-1.5,19.5],.1,.06,dark,5);

    // Head: a neck gaiter in the uniform colour, a small face set under a deep rounded helmet that covers the back
    // and sides of the head, ear protection under its rim, eye protection and a night-vision mount on the front.
    rod([.25,0,14.6],[.45,0,16.3],1.15,1,trousers,8);                                               // neck gaiter
    body([[.75,0,16,.85,.85],[.85,0,16.9,.95,.92],[.75,0,17.6,.85,.85]],'#b5826a',10);
    loft([plate(0,0,17.45,3,3.3,1.2),plate(.1,0,18.3,3.3,3.4,1.3),plate(.1,0,19.4,2.9,3,1.2),plate(.05,0,20.1,1.9,2,.95)],helmet);
    panel(0,0,17.4,3.05,3.35,.14,helmetEdge);                                                     // rim
    for(const y of [-1,1]){
        panel(.25,y*1.72,18,1.7,.14,.32,helmetEdge);                                                // side rail
        rod([-.45,y*1.45,16.9],[-.45,y*1.85,16.9],.5,.5,helmetEdge,8);                                    // ear protection
    }
    panel(1.8,0,18.6,.3,.8,.55,dark);                                                               // night-vision mount
    if(heavy){panel(1.75,0,15.9,.25,2.2,1.1,armour);panel(1.85,0,17,.1,1.7,.3,dark)}
    else panel(1.66,0,17.05,.14,1.6,.34,dark);                 // eye protection
    for(const y of [-1,1])panel(-.25,y*1.5,18.7,.7,.12,.45,mark);   // side marking: faction colour, no insignia

    // Weapon: placed by its butt point and direction, then the arms reach its grips.
    let butt,dir,up=[0,0,1];
    if(pose==='fire'){
        const kick=stage===2?.7:0;
        butt=[.9-kick,1.35,15.3];dir=[1,-.06,0];
        if(gun==='supportWeapon'){butt=[1-kick,1.4,13.6];dir=[1,-.05,-.02]}    // fired from the hip, bipod folded
    }else if(pose==='march'){
        if(gun==='rifle'){butt=[-.6,2.35,9.4];dir=unit([-.18,.05,1]);up=[-1,0,0]}            // slung on the shoulder
        else if(gun==='smg'){butt=[1.6,1.9,10.6];dir=unit([.35,-.9,.5]);up=[1,0,0]}           // across the chest
        else{butt=[-2.6,2.5,15.6];dir=unit([1,-.05,.28])}                                     // on the shoulder
    }else{
        butt=[1.3,1.8,10.3];dir=unit([.75,-.18,.55]);up=unit([-.55,0,.75]);                   // low ready
    }
    dir=unit(dir);
    const at=(t,lift=0)=>add(add(butt,scale(dir,t)),scale(up,lift));
    rod(at(spec.stock[0]),at(spec.stock[1]),spec.stock[2],spec.stock[3],wood,6);                   // collapsible stock
    rod(at(spec.body[0]),at(spec.body[1]),spec.body[2],spec.body[3],steel,8);
    rod(at(spec.guard[0]),at(spec.guard[1]),spec.guard[2],spec.guard[3],wood,8);                   // railed handguard
    rod(at(spec.body[0]+.6,.62),at(spec.body[1]-.4,.62),.3,.3,dark,6);                              // optic on the top rail
    barrel(at(spec.barrel[0]),at(spec.barrel[1]),spec.barrel[2],spec.barrel[3],dark,{sides:6});
    if(gun==='supportWeapon'){
        const side=unit([dir[1],-dir[0],0]);
        panel(...at(spec.mag[0],-1),1.3,1.1,1.3,'#3c4136');                                         // box magazine
        if(pose!=='march')for(const s of [-1,1])rod(at(spec.bipod),add(at(spec.bipod,-1.6),scale(side,s*.5)),.12,.1,dark,4);
    }else{
        // A curved polymer magazine.
        const mid=at(spec.mag[0]+.15,-spec.mag[1]*.55);
        rod(at(spec.mag[0]),mid,.36,.34,dark,4);rod(mid,at(spec.mag[0]+.45,-spec.mag[1]),.34,.3,dark,4);
    }

    // Arms: shoulder to elbow to hand. The grip hand holds the weapon; the other holds the fore-grip, or swings free
    // on the march when the weapon is slung.
    const shoulders={1:[.3,2.55*bulk,14.3],[-1]:[.3,-2.55*bulk,14.3]};
    const freeSwing=pose==='march'&&gun==='rifle';
    const hands={1:at(spec.grip,-.3),[-1]:freeSwing?[-stride*1.6,-2.9,9.6]:at(spec.fore,-.4)};
    if(pose==='march'&&gun==='rifle')hands[1]=at(5.3,0);                                         // hand on the sling
    for(const sign of [1,-1]){
        const sh=shoulders[sign],hand=hands[sign],mid=mix(sh,hand,.5);
        const elbow=add(mid,[-.6,sign*.9,-1.3]);
        rod(sh,elbow,1*bulk,.85,tunic,8);rod(elbow,hand,.82,.58,tunic,8);rod(mix(sh,elbow,.3),mix(sh,elbow,.65),1.05*bulk,.9,camo,6);
        rod(hand,add(hand,[.25,0,-.25]),.6,.55,glove,6);
    }
    if(heavy)for(const sign of [-1,1])rod(shoulders[sign],add(shoulders[sign],[0,sign*.4,-1.4]),1.4,1.3,armourEdge,8);
}
