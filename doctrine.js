'use strict';
const mobileArtilleryGuns={
    brackenFieldGun:{base:'wheelgun',family:'fieldGun',name:'Bracken field gun'},
    brackenHowitzer:{base:'wheelgun',family:'howitzer',name:'Bracken howitzer'},
    cairnHowitzer:{base:'trackgun',family:'howitzer',name:'Cairn howitzer'},
    cairnLongHowitzer:{base:'trackgun',family:'longHowitzer',name:'Cairn long-range howitzer'},
    // A parallel choice to the Cairn guns: a pod launcher that fires a salvo, then reloads for a long time.
    cairnRocket:{base:'trackgun',family:'rocket',name:'Cairn Rocket Launcher'},
    // The Medium Cairn: a larger Cairn hull that carries only the 24-tube thermobaric launcher.
    thermobaric:{base:'cairnMedium',family:'thermobaric',name:'Thermobaric Rocket Launcher'}
};
const mobileArtillery=base=>base==='wheelgun'||base==='trackgun'||base==='cairnMedium';
const artilleryFamily=gun=>mobileArtilleryGuns[gun]?.family??gun;
function mobileGunOptions(base){
    return Object.keys(mobileArtilleryGuns).filter(key=>mobileArtilleryGuns[key].base===base);
}
function savedGun(design){
    if(!mobileArtillery(design.base))return design.gun;
    return mobileGunOptions(design.base).find(key=>mobileArtilleryGuns[key].family===design.gun)??design.gun;
}
function fittingLab(lab,base,gun,existing){
    // A saved class can retain its original mount when edited.
    const keepMount=mobileArtillery(base)&&existing?.base===base&&savedGun(existing)===gun&&lab.designs.includes(existing);
    return keepMount?{known:[...lab.known,gun]}:lab;
}
const componentNames={
    smg:'Submachine guns',grenades:'Grenade kits',supportWeapon:'Support weapons',lightPack:'Light field packs',
    protection:'Protective gear',engineer:'Engineer kits',light:'Light Tank Chassis',medium:'Medium Tank Chassis',
    lightTurret:'Light turret',mediumTurret:'Medium turret',heavyTurret:'Heavy turret',standard:'Standard gun',scoutChassis:'Lynx Scout Hull',wheeled:'8x8 Wheeled Chassis',carrierModule:'Carrier module',truckChassis:'Ferret Chassis',troopModule:'Troop module',haulerModule:'Hauler module',trailer:'Lowboy trailer',gunHull:'Gun hull module',supportTurret:'Infantry-support turret',heavy:'Heavy Tank Chassis',cannon:'Heavy cannon',
    secondary:'Secondary gun',armor:'Appliqué armor',engine:'Engine upgrade',howitzer:'Medium howitzer',
    longHowitzer:'Long-range howitzer',
    // Light Tracked Chassis family: role mounts that replace the turret, a second protection tier, a mobility option.
    mineFlail:'Mine-clearing flail',thermobaric:'Thermobaric Rocket Launcher',compositeArmor:'Composite armor',suspension:'Improved suspension',
    ...Object.fromEntries(Object.entries(mobileArtilleryGuns).map(([key,gun])=>[key,gun.name])),
    // Air: an improvement step between each family's propeller aircraft and its jet, and the transport's two upgrades.
    fighterUpgrade:'Improved interceptor',bomberUpgrade:'Improved tactical bomber',heavyBomberUpgrade:'Improved strategic bomber',
    transportCargo:'Improved cargo capacity',transportRange:'Improved transport range'
};
const projects=Object.fromEntries(Object.entries(componentNames).map(([k,label])=>[k,[label,balance.research[k][0]]]));
const parents={smg:'infantry',grenades:'infantry',supportWeapon:'infantry',lightPack:'smg',
    protection:'supportWeapon',engineer:'infantry',light:null,lightTurret:'light',standard:'lightTurret',scoutChassis:null,wheeled:null,carrierModule:'wheeled',gunHull:'wheeled',truckChassis:null,troopModule:'truckChassis',haulerModule:'truckChassis',trailer:'haulerModule',supportTurret:'carrierModule',
    medium:'light',heavy:'medium',secondary:'standard',mediumTurret:'lightTurret',heavyTurret:'mediumTurret',cannon:'heavyTurret',armor:'light',engine:'light',
    howitzer:'gun',longHowitzer:'howitzer',
    // Protection, Mobility and Specialized Equipment each start from the hull, independent of the turret and gun line.
    compositeArmor:'armor',suspension:'light',mineFlail:'light',thermobaric:null,
    fighterUpgrade:'fighter',bomberUpgrade:'bomber',heavyBomberUpgrade:'heavyBomber',transportCargo:'transport',transportRange:'transportCargo',
    ...Object.fromEntries(Object.entries(mobileArtilleryGuns).map(([key,gun])=>[key,gun.base]))};
// Second prerequisites outside the single-parent tree line: a turret tier also needs the hull that carries it.
const alsoRequires={mediumTurret:'medium',heavyTurret:'heavy'};
const prerequisites=k=>[parents[k],alsoRequires[k]].filter(Boolean);
// The earliest game day each project can be started; edit the schedule here. The research tree's Day columns, the
// cards' "Available Day N" text and researchBlock all read this one value. Day 1 offers only the three starter hulls.
// Every prerequisite opens on an earlier day than the project that needs it (checked by a test), so tree lines run
// left to right. Reaching a day only makes a project eligible: prerequisites, price, a slot and research time remain.
const researchDays={
    light:1,scoutChassis:1,wheeled:1,
    // Day 2: first fittings for the starter hulls, basic infantry kit and the towed gun.
    truckChassis:2,smg:2,grenades:2,engineer:2,lightTurret:2,carrierModule:2,gunHull:2,armor:2,engine:2,gun:2,
    // Day 3: the first tank gun, the Marten's turret, heavier infantry weapons and the Bracken chassis.
    standard:3,supportTurret:3,troopModule:3,haulerModule:3,suspension:3,supportWeapon:3,lightPack:3,wheelgun:3,cutter:3,
    // Day 4: the medium hull, secondary guns, the medium howitzer and protective gear.
    trailer:4,medium:4,secondary:4,mineFlail:4,howitzer:4,brackenFieldGun:4,protection:4,
    // Day 5: the medium turret, the Bracken howitzer and the Cairn tracked chassis.
    mediumTurret:5,brackenHowitzer:5,trackgun:5,compositeArmor:5,
    // Day 6 onward: the heavy hull, then its turret and cannon, and the long-range guns.
    heavy:6,longHowitzer:6,cairnRocket:6,cairnMedium:6,sub:6,
    heavyTurret:7,cairnHowitzer:7,thermobaric:7,
    cannon:8,cairnLongHowitzer:8,
    // Air: each family's propeller aircraft opens early, its improvement a day or so later, then its jet.
    fighter:2,transport:2,bomber:3,heavyBomber:4,
    fighterUpgrade:3,transportCargo:3,bomberUpgrade:4,transportRange:4,heavyBomberUpgrade:5,
    jetFighter:5,jetBomber:6,jetHeavyBomber:7
};
const researchDay=key=>researchDays[key]??1;
const baseNames={infantry:'Standard Infantry',light:'Light tracked tank',wheeled:'Wheeled gun vehicle',
    medium:'Medium tracked tank',heavy:'Heavy tracked tank',scout:'Lynx Scout',carrier:'Marten Carrier',truck:'Ferret Carrier',hauler:'Ferret Hauler',
    gun:'Towed artillery',wheelgun:'Bracken wheeled chassis',trackgun:'Cairn tracked chassis',cairnMedium:'Medium Cairn chassis'};
const fittingNames={trailer:'Lowboy trailer',rifle:'Service rifle',smg:'Compact SMG package',supportWeapon:'Support weapon package',
    none:'None',grenades:'Grenade kit',lightPack:'Light field pack',protection:'Protective gear',engineer:'Engineer kit',
    lightTurret:'Light turret',mediumTurret:'Medium turret',heavyTurret:'Heavy turret',standard:'Standard gun',cannon:'Heavy cannon',secondary:'Secondary machine gun',armor:'Appliqué armor',
    engine:'Upgraded engine',crewGun:'Light roof gun',supportTurret:'Infantry-support turret',fieldGun:'Short-range field gun',
    howitzer:'Medium-range howitzer',longHowitzer:'Long-range howitzer',
    mineFlail:'Mine-clearing flail and dozer blade',thermobaric:'Thermobaric launcher, 24 tubes',compositeArmor:'Composite armor',suspension:'Improved suspension',
    ...Object.fromEntries(Object.keys(mobileArtilleryGuns).map(key=>[key,componentNames[key]]))};
const modularHull=base=>['light','wheeled','medium','heavy'].includes(base);
// Role mounts take the turret's place on a tracked tank hull: the mine flail, on the light and heavy hulls (breaching
// happens under fire, so it wants protection). The thermobaric launcher is no longer a tank mount: it has its own
// artillery hull, the Medium Cairn (mobileArtilleryGuns).
const roleMounts=['mineFlail'];
const roleMountHulls={mineFlail:['light','heavy']};
const protectionOptions=['none','armor','compositeArmor'],mobilityOptions=['none','engine','suspension'];
function tankFitting(design){
    // Older equipped blueprints store the gun but have no turret ID.
    const turret=design.turret??(design.gun==='standard'?'lightTurret':design.gun==='cannon'?'heavyTurret':'none');
    return {turret,gun:turret==='none'||design.gun==='bare'?'none':design.gun||'none'};
}
function fittingOptions(base,turret='none'){
    if(base==='infantry')return [['rifle','smg','supportWeapon'],['none','grenades','lightPack','protection','engineer'],['none'],['none']];
    if(mobileArtillery(base))return [['none',...mobileGunOptions(base)],['none'],['none'],['none']];
    if(base==='gun')return [['fieldGun','howitzer','longHowitzer'],['none'],['none'],['none']];
    // The Lynx takes only a roof gun; the Marten can carry the roof gun or a small turret. Tank guns stay on tanks.
    if(base==='scout')return [['none','crewGun'],['none'],['none','armor'],['none','engine']];
    if(base==='carrier')return [['none','crewGun','supportTurret'],['none'],['none','armor'],['none','engine']];
    if(base==='truck')return [['none'],['none'],['none'],['none']];   // the Ferret carrier carries troops and nothing else
    if(base==='hauler')return [['none'],['none','trailer'],['none'],['none']];   // the hauler's one fitting: the lowboy trailer
    if(turret==='mineFlail')return [['none'],['none','secondary'],protectionOptions,mobilityOptions];
    const guns=turret==='heavyTurret'?['none','standard','cannon']:['lightTurret','mediumTurret'].includes(turret)?['none','standard']:['none'];
    return [guns,turret==='none'?['none']:['none','secondary'],protectionOptions,mobilityOptions];
}
function turretOptions(base){
    return modularHull(base)?['none','lightTurret',...(['medium','heavy'].includes(base)?['mediumTurret','heavyTurret']:[]),...roleMounts.filter(k=>roleMountHulls[k].includes(base))]:['none'];
}
// Older saves: a known gun implies its turret, and a known higher turret tier implies the tiers below it.
const impliedBy={lightTurret:['standard','mediumTurret'],mediumTurret:['heavyTurret'],heavyTurret:['cannon']};
// Researching a wheeled hull unlocks its vehicle; the 8x8 chassis opens two hull modules, the carrier (the Marten) and
// the gun hull (takes a turret). Older saves researched the vehicle as a separate project.
const hullResearch={scout:'scoutChassis',carrier:'carrierModule',wheeled:'gunHull',truck:'troopModule',hauler:'haulerModule'};
const legacyHull={scoutChassis:'scout',wheeled:'carrier',carrierModule:'carrier'};
function componentUnlocked(lab,key){
    return key==='infantry'||!projects[key]||lab.known.includes(key)||lab.known.includes(legacyHull[key])||
        !!impliedBy[key]?.some(k=>componentUnlocked(lab,k));
}
const baseUnlocked=(lab,base)=>componentUnlocked(lab,hullResearch[base]??base);
function ready(lab,k){return prerequisites(k).every(p=>componentUnlocked(lab,p))}
const researchSlots=2;
function researchBlock(s,side,key,checkCost=true){
    const lab=s.labs[side];
    if(s.result)return 'Campaign ended.';
    if(componentUnlocked(lab,key))return 'Research complete.';
    if(!Object.hasOwn(projects,key)||!campaignAllows(key))return 'Project unavailable.';
    if(lab.jobs.some(job=>job?.key===key))return 'Already researching.';
    // A future day and a missing prerequisite are both reported.
    const waits=[];
    if(campaignDay(s)<researchDay(key))waits.push('Available Day '+researchDay(key)+'.');
    if(!ready(lab,key))waits.push('Requires '+prerequisites(key).filter(p=>!componentUnlocked(lab,p)).map(p=>projects[p]?.[0]||p).join(' and ')+'.');
    if(waits.length)return waits.join(' ');
    if(lab.jobs.every(Boolean))return 'Both research slots are occupied.';
    return checkCost&&shortages(s,side,researchPrice(key)).length?'Insufficient resources.':'';
}
function beginResearch(s,side,key){
    if(researchBlock(s,side,key,false))return false;
    const paid=researchPrice(key);
    if(!pay(s,side,paid))return false;
    const jobs=s.labs[side].jobs,slot=jobs.indexOf(null);
    jobs[slot]={key,paid,start:s.time,end:s.time+projects[key][1]*1000};
    return true;
}
function finishResearch(s){
    for(const [side,lab] of s.labs.entries()){
        for(const [index,job] of lab.jobs.entries()){
            if(!job||job.end>s.time)continue;
            lab.jobs[index]=null;
            if(lab.known.includes(job.key)||!job.paid||!campaignAllows(job.key))continue;
            lab.known.push(job.key);
            if(side===0)report(s,sides[side]+' researched '+projects[job.key][0]+'.');
            if(side===0)addHullClasses(s);
        }
    }
}
function designProfile(lab,base,gun,kit,armor='none',engine='none',turret){
    const start=balance.formations[base];
    if(!start||!baseUnlocked(lab,base)||!campaignAllows(base))return null;
    const installed=modularHull(base)?tankFitting({gun,turret}).turret:'none';
    if(!turretOptions(base).includes(installed)||!componentUnlocked(lab,installed))return null;
    const keys=[gun,kit,armor,engine],fits=fittingOptions(base,installed);
    if(keys.some((key,i)=>!fits[i].includes(key)||!componentUnlocked(lab,key)))return null;
    const gunFamily=artilleryFamily(gun),family=balance.artillery[gunFamily],stats={...start};
    if(gun==='none')stats.attack=0;
    for(const key of [...keys,installed])for(const [stat,value] of Object.entries(balance.modifiers[key]||{}))
        stats[stat]=(stats[stat]||0)+value;
    const load=(stats.load||0)+(family?.load||0);
    if(load>(start.capacity??Infinity))return null;
    const foot=base==='infantry',asset=!!craft[base],type=foot?'infantry':asset?base:'tank';
    const weapon=balance.vehicleWeapons[gun];
    if(weapon&&lightSupportVehicle({type}))stats.attack=weapon.attack;
    const fitting={base,gun,kit,armor,engine,turret:installed};
    return {...fitting,type,maxHp:stats.hp,attack:stats.attack,support:stats.support||0,
        defense:stats.defense||0,speed:Number((stats.pace+(family?.pace||0)).toFixed(2)),mud:Number(stats.mud.toFixed(2)),
        capacity:start.capacity||0,load,level:Math.max(start.level||1,family?.level||1),
        facility:foot?'barracks':artilleryType(type)?'works':'factory',
        ...(artilleryType(type)?{gunFamily,...(family?{range:missionRanges[type]+family.range,fireInterval:family.interval}:{})}:{}),
        // The flail's role: no minefields exist yet, so this marks the capability for a future engineering system.
        ...(installed==='mineFlail'?{mineClearing:true}:{}),
        seconds:blueprintBalance(fitting)[0]};
}
function blueprint(s,side,name,base,gun,kit,armor='none',engine='none',turret,existing){
    if(!/^[\p{L}\p{N} ._-]{1,32}$/u.test(name)||!name.trim())return null;
    if(mobileArtillery(base)&&gun==='none')return null;
    const spec=designProfile(fittingLab(s.labs[side],base,gun,existing),base,gun,kit,armor,engine,turret);
    return spec?{...spec,name:name.trim()}:null;
}
// A researched wheeled hull goes straight into production as a bare class; fitted classes are saved in Unit Classes.
const hullClassNames={scout:'Lynx Scout',carrier:'Marten Carrier',truck:'Ferret Carrier',hauler:'Ferret Hauler'};
function addHullClasses(s){
    const designs=s.labs[0].designs;
    for(const [base,name] of Object.entries(hullClassNames)){
        if(designs.some(d=>d?.base===base)||designs.some(d=>d?.name.toLowerCase()===name.toLowerCase()))continue;
        const design=blueprint(s,0,name,base,'none','none');
        if(design)designs.push(design);
    }
}
