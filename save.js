'use strict';
// One campaign slot in browser storage. The HUD has no Save or Load button; the slot and its format are kept so
// existing saves stay readable. Orders hold route objects, stored by road key; the exploration memory (Maps and Sets of explored tiles) is stored as plain lists. Version 1 is a campaign state from before road
// state and the Food, Equipment and Recruits resources; migrateSave brings it up to date. JSON has no Infinity, which
// held orders use as their end time, so non-finite numbers are stored as {$number:'Infinity'}.
const SAVE_KEY='saltmarch-save',SAVE_VERSION=5;
function serializeCampaign(s){
    return JSON.stringify({version:SAVE_VERSION,state:s,clock:{speed:gameSpeed,paused}},(key,value)=>{
        if(key==='savedClock')return undefined; // a loaded save's clock travels in the envelope, not the state
        if(value&&typeof value==='object'&&value.pts&&routeByKey.get(roadKey(value))===value)return {$route:roadKey(value)};
        if(key==='exploration'&&value)return {rows:[...value.rows].map(([i,row])=>[i,[...row]]),revision:value.revision};
        if(typeof value==='number'&&!Number.isFinite(value))return {$number:String(value)};
        return value;
    });
}
function parseCampaign(text){
    const {version=1,state:s,clock}=JSON.parse(text,(key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?
        '$route' in value?routeByKey.get(value.$route):'$number' in value?Number(value.$number):value:value);
    if(s.exploration)s.exploration={rows:new Map(s.exploration.rows.map(([i,row])=>[i,new Set(row)])),positions:new WeakMap(),revision:s.exploration.revision};
    migrateSave(s,version);
    addHullClasses(s);
    // Speed and pause state travel with the save; resetSession applies them (older saves resume at 1x, running).
    if(clock)s.savedClock=clock;
    return s;
}
function migrateSave(s,version){
    // Version 2 saves researched the 8x8 as one project that already carried both hull modules.
    if(version<3)for(const lab of s.labs)if(lab.known.includes('wheeled'))lab.known.push('carrierModule','gunHull');
    if(version<4)migrateTransports(s);
    if(version<5)migrateCairns(s);
    if(version>=2)return;
    // Version 1 left the map's own roads out of roadLevels, and a level counted bonus steps on top of the route's
    // surface. Now level 1 is the road itself: the map's roads move up one level, player-built roads keep theirs, and
    // road work in progress on a map road finishes one level higher too.
    const old=s.roadLevels||{};s.roadLevels={};
    for(const r of routeList){
        const key=roadKey(r),level=premadeRoads.has(key)?Math.min(balance.maxRoadLevel,(old[key]||0)+1):old[key]||0;
        if(level)s.roadLevels[key]=level;
    }
    s.sites.forEach((site,p)=>{
        const job=site.job;
        if(job?.kind==='roads'&&job.roadKey&&premadeRoads.has(job.roadKey))job.roadLevel=Math.min(balance.maxRoadLevel,job.roadLevel+1);
        site.armory??=Number(capitals.includes(p));
    });
    // The new resources start from the opening stock.
    s.stocks.forEach((stock,side)=>resources.forEach((key,i)=>stock[key]??=balance.startingStocks[side][i]||0));
}
// Version 4 merged the light, jet light, heavy and jet heavy transports into one universal transport. Research carries
// over as the transport plus its upgrades (a heavy transport implies cargo capacity, a jet transport cargo and range),
// and a known jet implies its family's new improvement step. Aircraft keep their id, name, cargo and health share.
const legacyTransports={transport:{hp:60,known:[]},jetTransport:{hp:70,known:['transportCargo','transportRange']},
    airlifter:{hp:110,known:['transportCargo']},jetAirlifter:{hp:130,known:['transportCargo','transportRange']}};
const legacyTransportNames={transport:'Swift light transport',jetTransport:'Swallow jet transport',airlifter:'Pelican heavy transport',jetAirlifter:'Stork jet heavy transport'};
function migrateTransports(s){
    for(const [side,lab] of s.labs.entries()){
        const old=Object.keys(legacyTransports).filter(k=>lab.known.includes(k));
        const gained=['transport',...old.flatMap(k=>legacyTransports[k].known),
            ...[['jetFighter','fighterUpgrade'],['jetBomber','bomberUpgrade'],['jetHeavyBomber','heavyBomberUpgrade']].filter(([jet])=>lab.known.includes(jet)).map(([,up])=>up)];
        lab.known=[...new Set([...lab.known.filter(k=>!legacyTransports[k]||k==='transport'),...(old.length?gained:gained.slice(1))])];
        // Research in progress on a retired transport becomes the matching new project; when there is none left to
        // learn, the slot clears and the full price comes back.
        lab.jobs=lab.jobs.map(job=>{
            if(!job||!legacyTransports[job.key])return job;
            const next=['transport',...legacyTransports[job.key].known].find(k=>!lab.known.includes(k));
            if(next&&!lab.jobs.some(j=>j?.key===next))return {...job,key:next};
            const stock=s.stocks?.[side];
            if(stock)for(const [key,n] of Object.entries(job.paid||{}))stock[key]=(stock[key]||0)+n;
            return null;
        });
    }
    for(const u of s.assets)if(legacyTransports[u.type]){
        u.hp=Math.max(1,Math.round(u.hp/legacyTransports[u.type].hp*balance.aircraft.transport.hp));
        if(u.name===legacyTransportNames[u.type])u.name=balance.aircraft.transport.name;
        u.type='transport';
    }
    for(const site of s.sites)if(site.job&&legacyTransports[site.job.kind])site.job.kind='transport';
}
// Version 5 moved the thermobaric launcher off the Light and Medium Tank Chassis onto its own hull, the Medium Cairn,
// and retired the Cairn field gun. Launcher classes, production and vehicles become Medium Cairns with the same name,
// health and launcher (a side that knew the launcher also learns the hull). Field-gun Cairn classes and research
// are removed; field-gun Cairns already built keep fighting as they are.
const onMediumCairn=d=>d&&['light','medium'].includes(d.base)&&d.turret==='thermobaric';
function toMediumCairn(d){
    Object.assign(d,{type:'cairnMedium',base:'cairnMedium',gun:'thermobaric',turret:'none',kit:'none',armor:'none',engine:'none',gunFamily:'thermobaric'});
    return d;
}
function migrateCairns(s){
    for(const lab of s.labs){
        if(lab.known.includes('thermobaric')&&!lab.known.includes('cairnMedium'))lab.known.push('cairnMedium');
        lab.known=lab.known.filter(k=>k!=='cairnFieldGun');
        lab.jobs=lab.jobs.map(job=>job?.key==='cairnFieldGun'?null:job);
        lab.designs=lab.designs.filter(d=>d?.gun!=='cairnFieldGun');
        for(const d of lab.designs)if(onMediumCairn(d))toMediumCairn(d);
    }
    for(const u of s.assets)if(onMediumCairn(u))toMediumCairn(u);
    for(const site of s.sites){
        if(site.job?.design?.gun==='cairnFieldGun')site.job=null;
        else if(onMediumCairn(site.job?.design)){toMediumCairn(site.job.design);site.job.kind='cairnMedium'}
    }
}
function saveCampaign(){
    try{localStorage.setItem(SAVE_KEY,serializeCampaign(state));return true}catch{return false}
}
function savedCampaign(){
    try{const text=localStorage.getItem(SAVE_KEY);return text&&parseCampaign(text)}catch{return null}
}
