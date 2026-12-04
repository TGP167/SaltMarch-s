'use strict';
const mobileArtilleryGuns={
    brackenFieldGun:{base:'wheelgun',family:'fieldGun',name:'Bracken field gun'},
    brackenHowitzer:{base:'wheelgun',family:'howitzer',name:'Bracken howitzer'},
    cairnFieldGun:{base:'trackgun',family:'fieldGun',name:'Cairn field gun'},
    cairnHowitzer:{base:'trackgun',family:'howitzer',name:'Cairn howitzer'},
    cairnLongHowitzer:{base:'trackgun',family:'longHowitzer',name:'Cairn long-range howitzer'}
};
const mobileArtillery=base=>base==='wheelgun'||base==='trackgun';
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
    lightTurret:'Light turret',heavyTurret:'Heavy turret',standard:'Standard gun',wheeled:'Wheeled chassis',heavy:'Heavy Tank Chassis',cannon:'Heavy cannon',
    secondary:'Secondary gun',armor:'Appliqué armor',engine:'Engine upgrade',howitzer:'Medium howitzer',
    longHowitzer:'Long-range howitzer',
    ...Object.fromEntries(Object.entries(mobileArtilleryGuns).map(([key,gun])=>[key,gun.name]))
};
const projects=Object.fromEntries(Object.entries(componentNames).map(([k,label])=>[k,[label,balance.research[k][0]]]));
const parents={smg:'infantry',grenades:'infantry',supportWeapon:'infantry',lightPack:'smg',
    protection:'supportWeapon',engineer:'infantry',light:null,lightTurret:'light',standard:'lightTurret',wheeled:'light',
    medium:'light',heavy:'medium',secondary:'standard',heavyTurret:'heavy',cannon:'heavyTurret',armor:'light',engine:'light',
    howitzer:'gun',longHowitzer:'howitzer',
    ...Object.fromEntries(Object.entries(mobileArtilleryGuns).map(([key,gun])=>[key,gun.base]))};
const baseNames={infantry:'Standard Infantry',light:'Light tracked tank',wheeled:'Wheeled gun vehicle',
    medium:'Medium tracked tank',heavy:'Heavy tracked tank',scout:'Wheeled scout car',carrier:'Wheeled troop carrier',
    gun:'Towed artillery',wheelgun:'Bracken wheeled chassis',trackgun:'Cairn tracked chassis'};
const fittingNames={rifle:'Service rifle',smg:'Compact SMG package',supportWeapon:'Support weapon package',
    none:'None',grenades:'Grenade kit',lightPack:'Light field pack',protection:'Protective gear',engineer:'Engineer kit',
    lightTurret:'Light turret',heavyTurret:'Heavy turret',standard:'Standard gun',cannon:'Heavy cannon',secondary:'Secondary machine gun',armor:'Appliqué armor',
    engine:'Upgraded engine',crewGun:'Crew machine gun',fieldGun:'Short-range field gun',
    howitzer:'Medium-range howitzer',longHowitzer:'Long-range howitzer',
    ...Object.fromEntries(Object.keys(mobileArtilleryGuns).map(key=>[key,componentNames[key]]))};
const modularHull=base=>['light','wheeled','medium','heavy'].includes(base);
function tankFitting(design){
    // Older equipped blueprints store the gun but have no turret ID.
    const turret=design.turret??(design.gun==='standard'?'lightTurret':design.gun==='cannon'?'heavyTurret':'none');
    return {turret,gun:turret==='none'||design.gun==='bare'?'none':design.gun||'none'};
}
function fittingOptions(base,turret='none'){
    if(base==='infantry')return [['rifle','smg','supportWeapon'],['none','grenades','lightPack','protection','engineer'],['none'],['none']];
    if(mobileArtillery(base))return [['none',...mobileGunOptions(base)],['none'],['none'],['none']];
    if(base==='gun')return [['fieldGun','howitzer','longHowitzer'],['none'],['none'],['none']];
    if(['scout','carrier'].includes(base))return [['none','crewGun'],['none'],['none','armor'],['none','engine']];
    const guns=turret==='heavyTurret'?['none','standard','cannon']:turret==='lightTurret'?['none','standard']:['none'];
    return [guns,turret==='none'?['none']:['none','secondary'],['none','armor'],['none','engine']];
}
function turretOptions(base){
    return modularHull(base)?['none','lightTurret',...(['medium','heavy'].includes(base)?['heavyTurret']:[])]:['none'];
}
function componentUnlocked(lab,key){
    return key==='infantry'||!projects[key]||lab.known.includes(key)||
        (key==='lightTurret'&&lab.known.includes('standard'))||(key==='heavyTurret'&&lab.known.includes('cannon'));
}
function ready(lab,k){const p=parents[k];return !p||componentUnlocked(lab,p)}
const researchSlots=2;
function researchBlock(s,side,key,checkCost=true){
    const lab=s.labs[side];
    if(s.result)return 'Campaign ended.';
    if(key==='infantry'||lab.known.includes(key))return 'Research complete.';
    if(!Object.hasOwn(projects,key)||!campaignAllows(key))return 'Project unavailable.';
    if(lab.jobs.some(job=>job?.key===key))return 'Already researching.';
    if(!ready(lab,key))return 'Requires '+(projects[parents[key]]?.[0]||parents[key])+'.';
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
        }
    }
}
function designProfile(lab,base,gun,kit,armor='none',engine='none',turret){
    const start=balance.formations[base];
    if(!start||!componentUnlocked(lab,base)||!campaignAllows(base))return null;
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
        facility:foot?'barracks':artilleryType(base)?'works':'factory',
        ...(artilleryType(base)?{gunFamily,...(family?{range:missionRanges[base]+family.range,fireInterval:family.interval}:{})}:{}),
        seconds:blueprintBalance(fitting)[0]};
}
function blueprint(s,side,name,base,gun,kit,armor='none',engine='none',turret,existing){
    if(!/^[\p{L}\p{N} ._-]{1,32}$/u.test(name)||!name.trim())return null;
    if(mobileArtillery(base)&&gun==='none')return null;
    const spec=designProfile(fittingLab(s.labs[side],base,gun,existing),base,gun,kit,armor,engine,turret);
    return spec?{...spec,name:name.trim()}:null;
}
