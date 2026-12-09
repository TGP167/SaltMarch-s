'use strict';
const CROSSING_SECONDS = balance.daySeconds;
const TRAVEL = CROSSING_SECONDS * 1000;
const AI_INTERVAL = TRAVEL / balance.aiActionsPerDay;
// One shared clock. state.time counts simulation milliseconds, and every timer in balance.js is tuned in them. One
// simulation day (TRAVEL) is one 24-hour game day, so a single factor turns any simulation span into game time and
// every relative pace (roads, terrain, unit and building types, income per day) is kept. game.js applies the selected
// speed (game ms per real ms; Normal runs one simulation ms per real ms, a game day in 20 s) once, in sync().
const GAME_DAY_MS = 86400000, GAME_MS_PER_SIM_MS = GAME_DAY_MS / TRAVEL;
const gameMs = simMs => Math.round(simMs * GAME_MS_PER_SIM_MS);
const simMsForGame = ms => ms / GAME_MS_PER_SIM_MS;
function campaignDay(s){return Math.floor(gameMs(s.time)/GAME_DAY_MS)+1}
// Hours and minutes: at RTS speed a game minute passes in under a real second, so seconds would only blur.
function clockText(s){
    const minutes=Math.floor(gameMs(s.time)/60000),two=n=>String(n).padStart(2,'0');
    return 'Day '+(Math.floor(minutes/1440)+1)+' · '+two(Math.floor(minutes%1440/60))+':'+two(minutes%60);
}
// Income is tuned per simulation minute; the interface shows it per game day.
const perDay = perMinute => Number((perMinute*TRAVEL/60000).toFixed(1));
const rateText = perMinute => '+'+perDay(perMinute)+'/day';
const VOLLEY_MS = balance.volleyMs;
const unitStats = { infantry: { maxHp: 80, attack: 12 }, tank: { maxHp: 120, attack: 20 } };
const sides = ['Tidewatch', 'Cinder Pact'];
const sideName=side=>sides[side]||'Neutral';
const cityNames={13:'Vale Junction',30:'Highwatch City',45:'Copper Gate',38:'Emberhold City',59:'Fenport',72:'Drift Harbour',77:'Sable Station'};
const jobRules={
    roads:{label:'Improve roads',seconds:balance.work.roads[0]},barracks:{label:'Build barracks',seconds:balance.work.barracks[0]},
    factory:{label:'Build tank factory',seconds:balance.work.factory[0]},infantry:{label:'Train infantry',seconds:balance.work.infantry[0]},
    tank:{label:'Produce tank',seconds:balance.work.tank[0]}
};
for(const [k,label] of Object.entries(facilities))jobRules[k]={label:'Build '+label,seconds:balance.work[k][0]};
for(const [k,[label]] of Object.entries(craft))jobRules[k]={label:'Produce '+label,seconds:balance.work[k][0]};
const facilityUpgrades={
    barracks2:{base:'barracks',label:'Barracks wing',benefit:'Infantry training time ×'+balance.barracksTimeMultiplier},
    factory2:{base:'factory',label:'Assembly hall',benefit:'Medium and heavy chassis production'},
    works2:{base:'works',label:'Covered ordnance bay',benefit:'Long-range gun production'}
};
for(const [k,{label}] of Object.entries(facilityUpgrades))jobRules[k]={label:'Build '+label,seconds:balance.work[k][0]};
jobRules.industry={label:'Improve local industry',seconds:balance.work.industry[0]};
function unitFacility(kind,design){
    return design?.facility||({infantry:'barracks',tank:'factory',scout:'factory',carrier:'factory',truck:'factory',hauler:'factory'}[kind]||craft[kind]?.[1]);
}
function requiredFacilityLevel(design){return design?.level||1}
function factoryDesignProfile(s,side,design){
    if(typeof design?.name!=='string'||unitFacility(design.type)!=='factory'||
        unitFacility(design.type,design)!=='factory'||!s.labs[side].designs.includes(design))return null;
    const {name,base,gun,kit='none',armor='none',engine='none',turret}=design;
    const profile=blueprint(s,side,name,base,gun,kit,armor,engine,turret);
    return profile?.type===design.type?profile:null;
}
function fresh() {
    const deployment = [
        ['Breakwater Infantry', 0, 'infantry'], ['Vale Infantry', 1, 'infantry'], ['Eastmere Infantry', 2, 'infantry'], ['Marsh Infantry', 3, 'infantry'],
        ['Ember Guard', 0, 'infantry'], ['Ridge Infantry', 1, 'infantry'], ['Copper Infantry', 2, 'infantry'], ['Flint Infantry', 3, 'infantry']
    ].map(([name,slot,type],i)=>[name,[...(i<4?playerStart:enemyStart)][slot],type]);
    const s={ time: 0, battlefield:newBattlefield(), assets:[],nextSupport:balance.supportMs,stocks:balance.startingStocks.map(stockRecord),aiNeeds:{},roadLevels:Object.fromEntries([...premadeRoads].map(key=>[key,1])),labs:[0,1].map(()=>({known:[],jobs:Array(researchSlots).fill(null),designs:[]})), sites:names.map((_,p)=>({industry:0,barracks:0,factory:0,works:0,armory:Number(capitals.includes(p)),job:null})),nextUnitId:8, fights: [], nextFightId: 1, nextAI: AI_INTERVAL, nextDay: TRAVEL, day: 1, owners: startingOwners(), units: deployment.map(([name, pos, type], i) => ({ id: 'u' + i, name, pos, type, infantry:Number(type==='infantry'), tanks:Number(type==='tank'), ...unitStats[type], hp: unitStats[type].maxHp, side: Number(i >= 4) })), orders: {}, holds: [0, 0], result: '', logs: [[1, 'Tidewatch forces are in position. The road to Emberhold runs through Copper Gate.']] };
    s.combatSeed=1;
    return s;
}
function roster(u){
    if(u.roster)return u.roster;
    const {id,name,type,side,base,gun,gunFamily,longGun,kit,armor,engine,turret,className,range,fireInterval,support=0,defense=0,mud=1,mineClearing}=u;
    const maxHp=u.maxHp??unitStats[type]?.maxHp??craft[type][2];
    const attack=u.attack??unitStats[type]?.attack??craft[type][3];
    return [{id,name,type,side,base,gun,gunFamily,longGun,kit,armor,engine,turret,className,range,fireInterval,maxHp,attack,support,defense,mud,speed:u.pace?.[type]??u.speed??1,
        ...(mineClearing?{mineClearing}:{})}];
}
function configureGroup(u,parts,hp){
    const first=parts.find(p=>p.type==='tank')||parts.find(p=>p.type==='infantry')||parts[0];
    Object.assign(u,{roster:parts,members:parts.map(p=>p.name),name:first.name,type:first.type,
        base:first.base,gun:first.gun,kit:first.kit,turret:first.turret,armor:first.armor,engine:first.engine,hp,maxHp:0,attack:0,support:0,defense:0,infantry:0,tanks:0,
        pace:{infantry:Infinity,tank:Infinity}});
    for(const p of parts){
        u.maxHp+=p.maxHp;u.attack+=p.attack;u.support+=p.support||0;u.defense+=p.defense||0;
        u[p.type==='infantry'?'infantry':'tanks']++;u.pace[p.type]=Math.min(u.pace[p.type]??Infinity,p.speed);
    }
}
// Land vehicles other than artillery stack like any formation: a stationary Lynx or carrier (unloaded) in a province
// with another stackable ground formation of its side becomes a member of that stack. A vehicle split off on its own
// turns back into a vehicle (unstackVehicle), keeping its own abilities.
const stackableVehicle=a=>landAsset(a)&&!artilleryType(a.type)&&!a.cargo&&!a.edge&&!a.order&&!movementLocked(a);
function vehicleToUnit(s,a){
    const unit={id:a.id,side:a.side,pos:a.pos};
    configureGroup(unit,roster(a),a.hp);
    setOrganization(s,unit,organizationAt(s,a));
    s.assets=s.assets.filter(v=>v!==a);s.units.push(unit);
    return unit;
}
function unstackVehicle(s,u){
    const parts=roster(u);
    if(parts.length!==1||!landAsset(parts[0])||artilleryType(parts[0].type)||s.orders[u.id]||movementLocked(u))return u;
    const {x,y}=provinces[u.pos],vehicle={...parts[0],id:u.id,side:u.side,pos:u.pos,x,y,hp:u.hp,heading:0,cool:0,station:0};
    setOrganization(s,vehicle,organizationAt(s,u));
    s.units=s.units.filter(v=>v!==u);s.assets.push(vehicle);
    return vehicle;
}
function stackAt(s,p){
    const ready=u=>u.pos===p&&!u.detached&&!u.groupMarch&&!fieldArtillery(u)&&!movementLocked(u)&&!s.orders[u.id];
    const side=s.units.find(ready)?.side??s.assets.find(a=>a.pos===p&&stackableVehicle(a))?.side;
    const vehicles=s.assets.filter(a=>a.pos===p&&a.side===side&&stackableVehicle(a));
    if(vehicles.length&&s.units.filter(u=>ready(u)&&u.side===side).length+vehicles.length>=2)for(const a of vehicles)vehicleToUnit(s,a);
    const units=s.units.filter(ready);
    if(units.length<2||units.some(u=>u.side!==units[0].side))return;
    const [lead,...rest]=units;
    const organization=units.reduce((n,u)=>n+organizationAt(s,u)*u.maxHp,0)/units.reduce((n,u)=>n+u.maxHp,0);
    configureGroup(lead,units.flatMap(roster),units.reduce((n,u)=>n+u.hp,0));
    setOrganization(s,lead,organization);
    s.units=s.units.filter(u=>!rest.includes(u));
    reportFormation(s,lead,lead.name+' regrouped at '+placeName(p)+' ('+lead.roster.length+' units).');
}
function splitArmy(s,u,ids){
    // A stack standing on a road (a held order) splits in place: the detachment holds the same spot.
    const held=s.orders[u.id];
    if(!s.units.includes(u)||u.side||movementLocked(u)||held&&!held.held||s.result||u.hp<2)return null;
    const all=roster(u),take=all.filter(p=>ids.includes(p.id)),stay=all.filter(p=>!ids.includes(p.id));
    if(!take.length||!stay.length)return null;
    const share=Math.max(1,Math.min(u.hp-1,Math.round(u.hp*take.reduce((n,p)=>n+p.maxHp,0)/u.maxHp)));
    const detachment={id:'g'+s.nextUnitId++,side:u.side,pos:u.pos,detached:true};
    configureGroup(detachment,take,share);configureGroup(u,stay,u.hp-share);
    setOrganization(s,detachment,organizationAt(s,u));
    s.units.push(detachment);if(held)s.orders[detachment.id]={...held};
    report(s,detachment.name+' detached at '+placeName(u.pos)+'.');
    unstackVehicle(s,u);
    return unstackVehicle(s,detachment);
}
function canWork(s,p,kind,side,design=null,routeKey=null){
    const site=s.sites[p];
    if(!site||!jobRules[kind]||!campaignAllows(kind)||s.result||s.owners[p]!==side||site.job||s.fights.some(f=>f.province===p))return false;
    if(kind==='roads')return !!routeKey&&!roadBlock(s,p,routeKey);
    if(kind==='industry')return !!balance.provinces[p][1]&&(site.industry||0)<balance.maxIndustryUpgrades;
    if(!cityNames[p])return false;
    const upgrade=facilityUpgrades[kind];
    if(upgrade)return Number(site[upgrade.base])===1;
    const designRequired=side===0&&unitFacility(kind)==='factory';
    const vehicle=designRequired&&factoryDesignProfile(s,side,design);
    if(designRequired&&(!vehicle||vehicle.type!==kind))return false;
    const facility=unitFacility(kind,design);
    if(facility){
        if(Number(site[facility]||0)<Math.max(requiredFacilityLevel(design),vehicle?.level||1))return false;
        if(mobileArtillery(kind)&&(!design||!mobileGunOptions(kind).includes(savedGun(design))))return false;
        if(design)return design.type===kind&&s.labs[side].designs.includes(design);
        if(kind==='tank')return ['light','standard'].every(key=>s.labs[side].known.includes(key));
        return !craft[kind]||baseUnlocked(s.labs[side],kind);
    }
    return !site[kind]&&(kind!=='dock'||seaports.includes(p));
}
function startWork(s,p,kind,side,design=null,target=null){
    if(!canWork(s,p,kind,side,design,target))return false;
    const className=design?.name;
    if(kind==='tank'&&!design)design=blueprint(s,side,'Light armor','light','standard','none');
    const {price,seconds}=workQuote(s,p,kind,design,target);
    if(!pay(s,side,price))return false;
    s.sites[p].job={kind,side,constructionName:kind==='industry'?industryNames[balance.provinces[p][1]]:kind==='roads'?'Road to '+names[roadOther(routeByKey.get(target),p)]:null,design:design?{...design}:null,className,paid:price,seconds,
        roadKey:kind==='roads'?target:undefined,roadLevel:kind==='roads'?roadLevel(s,routeByKey.get(target))+1:null,
        start:s.time,end:s.time+1000*seconds};
    return true;
}
function finishWork(s){
    let roadsChanged=false;
    s.sites.forEach((site,p)=>{
        const job=site.job;if(!job||job.end>s.time)return;
        if(s.fights.some(f=>f.province===p)){job.end=s.time+VOLLEY_MS;return}
        site.job=null;
        if(job.side!==s.owners[p]||!job.paid||!campaignAllows(job.kind))return;
        const k=job.kind;
        if(craft[k]){
            const unit=deploy(s,k,p,job.side,job.design);
            reportFormation(s,unit,(job.className||craft[k][0])+' deployed at '+placeName(p)+'.');
        }else if(k==='infantry'||k==='tank'){
            const n=s.nextUnitId++,name=job.design?.name||cityNames[p]+' '+(k==='tank'?'Armor':'Infantry')+' '+n;
            const unit={id:'u'+n,name,pos:p,type:k,side:job.side,infantry:Number(k==='infantry'),tanks:Number(k==='tank'),
                ...unitStats[k],...job.design,className:job.className,pace:{[k]:job.design?.speed??1},hp:job.design?.maxHp??unitStats[k].maxHp};
            s.units.push(unit);
            reportFormation(s,unit,name+' ready.');stackAt(s,p);
        }else{
            if(k==='roads'){
                if(job.roadKey)s.roadLevels[job.roadKey]=Math.max(s.roadLevels[job.roadKey]||0,job.roadLevel);
                else site.roads=Math.max(site.roads||0,job.roadLevel);
                roadsChanged=true;
            }else if(k==='industry')site.industry=(site.industry||0)+1;
            else if(facilityUpgrades[k])site[facilityUpgrades[k].base]=2;
            else site[k]=1;
            if(!job.side||k==='roads'||k==='industry'||areaInSight(s,0,sightSources(s,0),citySites[p]||provinces[p])){
                report(s,placeName(p)+' completed '+(k==='roads'&&job.roadKey?'the road to '+placeName(roadOther(routeByKey.get(job.roadKey),p)):facilityUpgrades[k]?.label||facilities[k]||
                    ({roads:'road improvements',industry:'local industry',barracks:'a barracks',factory:'a tank factory'})[k])+'.');
            }
        }
    });
    if(roadsChanged){refreshMarchProfiles(s);refreshDriveProfiles(s);replanTrips(s)}
}
const terrainSlowdown=(type,p)=>balance.terrainSlowdown[terrain[p]]?.[type==='infantry'?'infantry':'tank']??1;
function marchProfile(s,u,route){
    const parts=roster(u).map(part=>[part.type,balance.landMobility[part.type]?route.length*1000/driveSpeed(part,route,routeSurface(s,route)):
        travelTime(part.type,route,routeSurface(s,route))/((part.speed||1)*(routeSurface(s,route)==='mud'?part.mud||1:1))]);
    // A formation moves at its slowest member's pace in each province it crosses.
    return roadProfile(s,route,p=>Math.max(...parts.map(([type,ms])=>ms*terrainSlowdown(type,p))));
}
function marchTime(s,u,route){return marchProfile(s,u,route).total}
function refreshMarchProfiles(s){
    for(const u of s.units){
        const r=s.orders[u.id];
        if(!r||r.held||u.fight)continue;
        const at=fraction(s,r);
        const goal=r.goal??Number(!r.returning);
        startSegment(s,u,{a:u.pos,b:r.to,f:at,g:goal});
    }
}
function power(u, to) {
    let value = u.attack * u.hp / u.maxHp;
    if (u.type === 'infantry' && to === u.pos)
        value += 3+(u.defense||0);
    if (u.type === 'tank' && u.attack>0) {
        if (road(u.pos, to))
            value += 3;
        if (terrain[to] === 'Mountain')
            value -= 3;
    }
    return Math.max(1, value);
}
// Speed in map units per campaign second, at the default playtest pace.
const travelSpeed=balance.marchSpeeds;
function travelTime(type,route,surface=route.surface){
    return Math.round(route.length/travelSpeed[type][surface]*1000*CROSSING_SECONDS/20);
}
function timeToCapital(type,goal){
    const remaining=new Set(names.keys()),dist=names.map(()=>Infinity);
    dist[goal]=0;
    while(remaining.size){
        let next=null;
        for(const i of remaining)if(next===null||dist[i]<dist[next])next=i;
        remaining.delete(next);
        for(const route of routeList){
            const to=route.a===next?route.b:route.b===next?route.a:null;
            if(to!==null)dist[to]=Math.min(dist[to],dist[next]+travelTime(type,route));
        }
    }
    return dist;
}
const approachTimes={infantry:timeToCapital('infantry',capitals[0]),tank:timeToCapital('tank',capitals[0])};
function ai(s) {
    const orders = {}, goal = capitals[0];
    const {visible}=visionFor(s,1);

    for (const u of s.units.filter(v => v.side === 1 && !movementLocked(v) && !s.orders[v.id])) {
        if (u.pos === goal || u.pos === capitals[1] && s.owners[capitals[1]] === 1)
            continue;
        let best = u.pos, score = -Infinity;
        for (let i = 0; i < names.length; i++) {
            if (i !== u.pos && !adjacent(u.pos, i))
                continue;
            const defense = s.units.filter(v => v.side === 0 && visible.has(v.id) && !movementLocked(v) && !s.orders[v.id] && v.pos === i).reduce((n, v) => n + power(v, i), 0);
            const allies = s.units.filter(v => orders[v.id] === i).reduce((n, v) => n + power(v, i), 0);
            const strength = power(u, i) + allies;
            const cost=approachTimes[u.type][i]+(i===u.pos?0:travelTime(u.type,routeBetween(u.pos,i),routeSurface(s,routeBetween(u.pos,i)))*.35);
            const [,material,yieldRate]=provinceYield(s,i),need=s.aiNeeds[material];
            const economic=s.owners[i]!==1&&need?.until>s.time&&need.count>1?Math.min(2,need.count*yieldRate/28):0;
            const value = economic-cost/TRAVEL * 3 + (s.owners[i] === 0 ? 2 : 0) + (i === goal ? 4 : 0) + (road(u.pos, i, s) && u.type === 'tank' ? 1 : 0) -
                (defense >= strength && defense > 0 ? 7 : 0) + (i === u.pos ? -1 : 0);
            if (value > score) {
                score = value;
                best = i;
            }
        }
        if (best !== u.pos)
            orders[u.id] = best;
    }
    return orders;
}

function fastestRoute(from,to,cost){
    if(!provinces[to]||to===from)return null;
    const dist=names.map(()=>Infinity),previous=[],open=new Set(names.keys());dist[from]=0;
    while(open.size){
        let a=null;for(const n of open)if(a===null||dist[n]<dist[a])a=n;
        if(a===to||!Number.isFinite(dist[a]))break;
        open.delete(a);
        for(const r of routeList){
            const b=r.a===a?r.b:r.b===a?r.a:null;
            if(!open.has(b))continue;
            const time=dist[a]+cost(r);
            if(time<dist[b]){dist[b]=time;previous[b]=a}
        }
    }
    if(!Number.isFinite(dist[to]))return null;
    const stops=[];for(let n=to;n!==from;n=previous[n])stops.unshift(n);
    return {stops,time:dist[to]};
}
function marchPlan(s,u,to){return fastestRoute(u.pos,to,r=>marchTime(s,u,r))}
function orderMarch(s,u,to){
    const plan=marchPlan(s,u,to);
    if(!plan||!dispatch(s,u,plan.stops[0]))return false;
    u.onward=plan.stops.slice(1);return true;
}
function continueMarch(s,u){
    if(u.trip?.length){startSegment(s,u,u.trip.shift());return}delete u.trip;
    if(u.onward?.length)dispatch(s,u,u.onward.shift());
}
function dispatch(s,u,to) {
    if(s.result || movementLocked(u) || s.orders[u.id] || !adjacent(u.pos,to)) return false;
    delete u.detached;
    startSegment(s,u,{a:u.pos,b:to,f:0,g:1});
    return true;
}
function fraction(s,r){
    if(r.frozen!==undefined)return r.frozen;
    const goal=r.goal??Number(!r.returning);
    const elapsed=Math.max(0,Math.min(r.end-r.start,s.time-r.start));
    if(s.time>=r.end)return goal;
    if(!r.profile)return r.from+(goal-r.from)*Math.min(1,elapsed/Math.max(.001,r.end-r.start));
    const forward=r.origin===r.route.a;
    const begin=roadClock(r.profile,canonicalFraction(r.route,r.origin,r.from));
    const sign=(forward?1:-1)*Math.sign(goal-r.from);
    return canonicalFraction(r.route,r.origin,roadDistance(r.profile,begin+sign*elapsed));
}
function recall(s,u){
    const r=s.orders[u.id];
    if(!r||r.returning||movementLocked(u))return;
    delete u.onward;
    const from=fraction(s,r);
    delete u.trip;delete r.goal;
    if(from===0){delete s.orders[u.id];return}
    startSegment(s,u,{a:u.pos,b:r.to,f:from,g:0});
}
function report(s,msg){s.logs.unshift([s.day,msg]);s.logs.length=Math.min(60,s.logs.length)}
function reportFormation(s,u,msg){
    if(!u.side||areaInSight(s,0,sightSources(s,0),groundPosition(s,u))||
        u.fight&&groundForces(s).some(v=>!v.side&&v.fight===u.fight))report(s,msg);
}
function capture(s,p,side){
    if(s.owners[p]===side)return;
    const before=incomeRates(s,side),previous=s.owners[p];
    s.owners[p]=side;
    s.sites[p].job=null;
    const [tax,material,yieldRate]=provinceYield(s,p),gain=provinceIncome(s,p);
    // Every province pays at least its Recruits, so a capture always moves some income.
    report(s,sideName(side)+' captured '+placeName(p)+' — '+[
        material&&resourceNames[material]+' income increased from '+perDay(before[material])+' to '+perDay(before[material]+yieldRate)+'/day',
        tax&&'taxes '+rateText(tax),gain.equipment&&'Equipment '+rateText(gain.equipment),'Recruits '+rateText(gain.recruits)].filter(Boolean).join(', ')+'. '+
        sideName(previous)+' loses '+provinceIncomeText(s,p)+'.');
    if(p===capitals[side])s.holds[1-side]=0;
}
function groundPosition(s,u){return s.assets.includes(u)?u:unitPosition(s,u)}
function groundForces(s){return [...s.units,...s.assets.filter(landAsset)]}
function groundOrder(s,u){return s.assets.includes(u)?u.edge:s.orders[u.id]}
function fieldArtillery(u){return artilleryType(u.type)||u.roster?.some(part=>artilleryType(part.type))}
function usesContactRadius(u){return u.type==='carrier'||u.type==='truck'||u.type==='hauler'||fieldArtillery(u)}
function movementLocked(u){return !!(u.fight||u.withdrawal||u.retreating)}
function withdrawingFrom(u,enemy){return u.retreating?.includes?.(enemy.id)}

// Road chainage is continuous and uses the same clock as the rendered position.
function roadMotion(s,u){
    const r=groundOrder(s,u);
    if(!r)return {unit:u,node:u.pos,stopped:true,end:Infinity,x:0};
    const asset=s.assets.includes(u);
    const route=routeBetween(u.pos,r.to),f=asset?r.t:fraction(s,r);
    const x=canonicalFraction(route,u.pos,f),goal=canonicalFraction(route,u.pos,r.goal??Number(!r.returning));
    const rate=r.profile?.sections||[{f:0,g:1,rate:r.duration}];
    const stopped=!!(u.fight||r.held||asset&&u.order?.mode!=='drive');
    return {unit:u,route,x,goal,rate,end:stopped?Infinity:r.end,stopped};
}
function motionStep(m,x,followBends=false){
    if(m.stopped)return {speed:0,time:Infinity};
    const direction=Math.sign(m.goal-x);
    if(Math.abs(m.goal-x)<1e-9)return {speed:0,time:Infinity};
    const section=m.rate.find(piece=>direction>0?piece.g>x+1e-9&&piece.f<=x+1e-9:piece.f<x-1e-9&&piece.g>=x-1e-9);
    if(!section)return {speed:0,time:Infinity};
    let edge=direction>0?Math.min(m.goal,section.g):Math.max(m.goal,section.f);
    if(followBends){
        const {dist,length}=m.route,at=x*length;
        const vertex=direction>0?dist.find(d=>d>at+1e-7):dist.findLast(d=>d<at-1e-7);
        if(vertex!==undefined)edge=direction>0?Math.min(edge,vertex/length):Math.max(edge,vertex/length);
    }
    return {speed:direction/section.rate,time:Math.abs(edge-x)*section.rate};
}
const roadEnds=m=>m.route?[m.route.a,m.route.b]:[m.node];
const distanceFromNode=(m,node,x)=>m.route?(node===m.route.a?x:1-x)*m.route.length:0;
function contactPath(a,b,proximity){
    if(a.route&&a.route===b.route)return {route:a.route};
    if(!proximity)return null;
    const node=roadEnds(a).find(p=>roadEnds(b).includes(p));
    return node===undefined?null:{node};
}
function contactDistance(path,a,b,x,y){
    return path.route?(x-y)*path.route.length:distanceFromNode(a,path.node,x)+distanceFromNode(b,path.node,y);
}
function dryRoadSegment(route,f,g){
    const count=Math.ceil(Math.abs(g-f)*route.length/2);
    for(let i=0;i<=count;i++){
        if(battleSurface(sampleRoute(route,route.a,count?f+(g-f)*i/count:f))==='water')return false;
    }
    return true;
}
function traversableContact(path,a,b,x,y){
    if(path.route)return dryRoadSegment(path.route,x,y);
    return [[a,x],[b,y]].every(([m,f])=>!m.route||dryRoadSegment(m.route,f,Number(path.node===m.route.b)));
}
function contactCoordinates(m,x,speed){
    if(!m.route)return {...provinces[m.node],vx:0,vy:0};
    const {route}=m;
    const point=sampleRoute(route,route.a,x);
    if(!speed)return {...point,vx:0,vy:0};
    // Sample the forward tangent on the current polyline segment at a vertex.
    const angle=sampleRoute(route,route.a,x+Math.sign(speed)*1e-9).angle;
    const horizontal=Math.cos(angle),vertical=Math.sin(angle)*.51;
    const scale=speed*route.length/Math.hypot(horizontal,vertical);
    return {...point,vx:horizontal*scale,vy:vertical*scale};
}
function proximityDelay(a,b,step,radius){
    const dx=a.x-b.x,dy=a.y-b.y,vx=a.vx-b.vx,vy=a.vy-b.vy;
    const c=dx*dx+dy*dy-radius*radius;
    if(c<=1e-7)return 0;
    const speedSquared=vx*vx+vy*vy,approach=dx*vx+dy*vy;
    const discriminant=approach*approach-speedSquared*c;
    if(approach>=0||discriminant<0)return Infinity;
    const delay=c/(-approach+Math.sqrt(discriminant));
    return delay<=step+1e-6?delay:Infinity;
}
function contactDelay(a,b,path,radius,limit){
    let x=a.x,y=b.x,elapsed=0;
    while(elapsed<=limit+1e-6){
        const followBends=!!(radius&&path.route);
        const left=motionStep(a,x,followBends),right=motionStep(b,y,followBends);
        const step=Math.min(left.time,right.time,limit-elapsed);
        const gap=contactDistance(path,a,b,x,y);
        const speed=path.route?(left.speed-right.speed)*path.route.length:
            (a.route?left.speed*a.route.length*(path.node===a.route.a?1:-1):0)+
            (b.route?right.speed*b.route.length*(path.node===b.route.a?1:-1):0);
        const graphRange=followBends?2*radius:radius;
        const graphDelay=Math.abs(gap)<=graphRange+1e-7?0:speed?(Math.sign(gap)*graphRange-gap)/speed:Infinity;
        let dt=graphDelay;
        if(followBends&&graphDelay>=0&&graphDelay<=step){
            dt+=proximityDelay(contactCoordinates(a,x+dt*left.speed,left.speed),
                contactCoordinates(b,y+dt*right.speed,right.speed),step-dt,radius);
        }
        if(dt>=-1e-6&&dt<=step+1e-6&&Number.isFinite(dt)){
            const offset=Math.max(0,dt),f=x+offset*left.speed,g=y+offset*right.speed;
            // Exact army-to-army junction contact is handled by arrivals.
            if(radius?Math.abs(contactDistance(path,a,b,f,g))<=graphRange+1e-6&&
                traversableContact(path,a,b,f,g):f>1e-8&&f<1-1e-8)return elapsed+offset;
        }
        if(!Number.isFinite(step)||step<=1e-6)break;
        x+=step*left.speed;y+=step*right.speed;elapsed+=step;
    }
    return Infinity;
}
function contact(s,until=Infinity){
    const tracks=groundForces(s).map(u=>roadMotion(s,u));
    let time=Infinity,pair,path;
    for(let i=0;i<tracks.length;i++)for(let j=i+1;j<tracks.length;j++){
        const a=tracks[i],b=tracks[j];
        if(a.unit.side===b.unit.side||a.unit.fight&&b.unit.fight||
            withdrawingFrom(a.unit,b.unit)||withdrawingFrom(b.unit,a.unit))continue;
        const proximity=usesContactRadius(a.unit)||usesContactRadius(b.unit);
        const shared=contactPath(a,b,proximity);
        if(!shared)continue;
        const delay=contactDelay(a,b,shared,proximity?balance.closeCombat.distance:0,Math.min(a.end,b.end,time,until)-s.time);
        if(s.time+delay<time){time=s.time+delay;pair=[a.unit,b.unit];path=shared}
    }
    return {time,pair,path};
}
function startFight(s,location){
    const fight={id:s.nextFightId++,next:s.time+VOLLEY_MS,...location};
    s.fights.push(fight);
    report(s,'Contact at '+fight.label+'.');
    return fight;
}
function joinFight(s,u,fight){
    if(u.fight)return;
    setOrganization(s,u,organizationAt(s,u));
    delete u.retreating;
    const order=groundOrder(s,u);
    if(order){
        order.frozen=s.assets.includes(u)?order.t:fraction(s,order);
        order.end=Infinity;
    }
    u.fight=fight.id;
}
function roadContact(s,{pair:[a,b],path}){
    const left=roadMotion(s,a),right=roadMotion(s,b);
    const route=path.route,roadFraction=(left.x+right.x)/2;
    const label=route?route.crossing&&bridgeDistance(route,roadFraction)<=0?route.crossing.name:
        names[route.a]+'–'+names[route.b]:names[path.node]+' junction';
    const location=route?{edge:roadKey(route),roadFraction,label}:{junction:path.node,label};
    const fight=s.fights.find(f=>f.id===(a.fight||b.fight))||startFight(s,location);
    joinFight(s,a,fight);joinFight(s,b,fight);
    for(const u of groundForces(s)){
        if(u.fight||u.retreating)continue;
        const ally=u.side===a.side?left:right;
        const track=roadMotion(s,u),proximity=usesContactRadius(a)||usesContactRadius(b)||usesContactRadius(u);
        const shared=contactPath(ally,track,proximity);
        if(shared&&contactDelay({...ally,stopped:true},{...track,stopped:true},shared,
            proximity?balance.closeCombat.distance:0,0)===0)joinFight(s,u,fight);
    }
}
function arrivals(s){
    // An order whose formation is gone would stay due forever and stall tick(); drop it.
    for(const id of Object.keys(s.orders))if(!s.units.some(u=>u.id===id))delete s.orders[id];
    const destinations=new Set();
    for(const u of s.units){
        const r=s.orders[u.id];
        if(!r || r.end>s.time)continue;
        if(r.goal>0&&r.goal<1){
            if(u.retreating)finishWithdrawal(s,u);
            holdPosition(s,u);continue;
        }
        u.approach=u.pos;u.pos=r.returning?u.pos:r.to;
        delete s.orders[u.id];
        if(u.retreating){
            const intercepted=s.units.some(v=>v.pos===u.pos&&v.side!==u.side&&!v.retreating&&
                !s.orders[v.id]&&!withdrawingFrom(u,v));
            if(!intercepted&&u.trip?.length){continueMarch(s,u);continue}
            finishWithdrawal(s,u);
            if(!intercepted)continue;
        }
        destinations.add(u.pos);
    }
    for(const p of destinations){
        const group=s.units.filter(u=>u.pos===p&&!u.retreating&&!s.orders[u.id]);
        if(!group.length)continue;
        if(group.some(u=>u.side!==group[0].side)){
            const fight=s.fights.find(f=>f.province===p||group.some(u=>u.fight===f.id))||
                startFight(s,{province:p,label:placeName(p)});
            for(const u of group)joinFight(s,u,fight);
        }else{
            capture(s,p,group[0].side);
            for(const u of group)if(u.approach!==undefined&&!u.fight){
                reportFormation(s,u,u.name+' arrived at '+placeName(p)+'.');delete u.approach;continueMarch(s,u);
            }
            // A group move ends at its destination; its members then stack like any other arrival.
            for(const u of group)if(!s.orders[u.id])delete u.groupMarch;
            stackAt(s,p);
        }
    }
}
function organizationAt(s,u){
    const {organization,recoveryPerSecond}=balance.closeCombat;
    if(u.organization===undefined)return organization;
    return Math.min(organization,u.organization+(movementLocked(u)?0:
        (s.time-(u.organizationTime??s.time))/1000*recoveryPerSecond));
}
function setOrganization(s,u,value){
    u.organization=value;u.organizationTime=s.time;
}
function bridgeDistance(route,f){
    const deck=route.dist.filter((_,i)=>route.pts[i].crossing);
    const at=f*route.length;
    return Math.max(deck[0]-at,at-deck.at(-1),0);
}
function battleGround(s,fight,group){
    const route=routeList.find(r=>roadKey(r)===fight.edge);
    const p=fight.province??fight.junction??(route&&roadPieces.get(route)
        .find(piece=>fight.roadFraction<=piece.g)?.province);
    return {terrain:terrain[p],paved:route&&routeSurface(s,route)==='paved'||group.some(u=>road(u.approach,u.pos,s))};
}
function supplyFactor(s,u){
    const {supplyReserve,lowSupplyFactor}=balance.closeCombat;
    return lowSupplyFactor+(1-lowSupplyFactor)*Math.min(1,s.stocks[u.side].supplies/supplyReserve);
}
function strengthRatio(u){return u.hp/(u.maxHp??craft[u.type][2])}
function armorThreshold(part){return part.type==='tank'?partProtection(part)-(part.armor==='compositeArmor'?1:0):0}
// Composite armor reduces damage more than appliqué, but its penetration rating stays at appliqué's, so the
// standard gun can still defeat it.
const armorProtection={armor:2,compositeArmor:3};
function partProtection(part){
    // The launcher rides an armoured tank hull, so it keeps a tank's base protection.
    const base=part.type==='infantry'?2:part.type==='tank'?4:0;
    return base+(part.defense||0)+(armorProtection[part.armor]||0);
}
function weaponPenetration(part){
    if(lightSupportVehicle(part))return vehicleWeapon(part)?.penetration;
    if(part.type==='tank')return balance.vehicleWeapons[tankFitting(part).gun]?.penetration;
}
function partAttack(part,ground,target,close=true){
    if(lightSupportVehicle(part)){
        const weapon=vehicleWeapon(part);
        return weapon&&weapon.penetration>=armorThreshold(target)?weapon.attack:0;
    }
    if(artilleryType(part.type))return landWeapon(part)?part.attack*(close?balance.closeCombat.artilleryAttack:1):0;
    const base=part.attack??unitStats[part.type]?.attack??craft[part.type]?.[3]??0;
    const attack=base+(part.support||0)*Number(target.type==='infantry');
    if(part.type!=='tank'||!base)return attack;
    if(weaponPenetration(part)<armorThreshold(target))return 0;
    return Math.max(0,attack+(ground.paved?4:0)-(ground.terrain==='Mountain'?6:0));
}
function formationAttackFactor(s,u){
    return (.35+.65*strengthRatio(u))*(.75+.25*organizationAt(s,u)/balance.closeCombat.organization)*supplyFactor(s,u);
}
function partDefense(s,fight,ground,{unit,part}){
    const entrenched=fight.province!==undefined&&unit.approach===undefined;
    const cover=ground.terrain==='Mountain'?3:ground.terrain==='Forest'||ground.terrain==='Marsh'?2:0;
    return (partProtection(part)+cover+(entrenched?3:0))*supplyFactor(s,unit);
}
function averageAttack(parts,ground,defenders,close=true){
    return parts.reduce((sum,part)=>sum+defenders.reduce((total,target)=>total+partAttack(part,ground,target,close),0)/defenders.length,0);
}
function attackPressure(attack,protection){return attack/(1+protection*.07)}
function combatDamage(pressure){return Math.max(1,Math.round(pressure*balance.closeCombat.strengthDamage))}
function stopBattleMarch(s,u){
    delete u.trip;delete u.onward;
    if(s.assets.includes(u)){stopSupport(u);return}
    const order=s.orders[u.id];
    if(order){
        order.frozen=fraction(s,order);
        order.held=true;
        order.end=Infinity;
    }
}
function canWithdraw(s,u){
    return !!(u?.fight&&u.hp>0&&!u.withdrawal&&!s.result&&groundForces(s).includes(u));
}
function orderWithdrawal(s,u,plan){
    if(!canWithdraw(s,u)||!plan?.legs.length)return false;
    u.withdrawal={end:s.time+balance.closeCombat.withdrawMs,plan};
    reportFormation(s,u,combatName(u)+' is withdrawing.');
    return true;
}
function departWithdrawals(s){
    const forces=groundForces(s);
    for(const u of forces){
        if(!u.withdrawal||u.withdrawal.end>s.time)continue;
        const {plan}=u.withdrawal;
        const organization=organizationAt(s,u);
        const position=groundPosition(s,u);
        // Leave the current opponents behind without triggering the same contact again on departure.
        const opponents=forces.filter(v=>v.side!==u.side&&(u.fight&&v.fight===u.fight||
            gap(position,groundPosition(s,v))<=balance.closeCombat.distance));
        delete u.withdrawal;delete u.fight;delete u.focusTarget;delete u.approach;
        setOrganization(s,u,organization);
        applyLandMove(s,u,plan,s.assets.includes(u),'withdraw');
        u.retreating=opponents.map(v=>v.id);
        reportFormation(s,u,combatName(u)+' withdrew from its position.');
    }
}
function finishWithdrawal(s,u){
    const organization=organizationAt(s,u);
    delete u.retreating;delete u.approach;
    setOrganization(s,u,organization);
}
function withdrawalCountdown(s,u){
    return u.withdrawal?'Withdrawing · '+duration(u.withdrawal.end-s.time):'';
}
function focusWithdrawal(s,attacker,target){
    if(!withdrawalTargets(s,attacker).includes(target))return false;
    attacker.focusTarget=target.id;
    return true;
}
function withdrawalTargets(s,u){
    if(!u?.fight)return [];
    return groundForces(s).filter(v=>v.fight===u.fight&&v.side!==u.side&&v.withdrawal);
}
function combatName(u){return u.name||craft[u.type][0]}
function finishBattles(s){
    for(const fight of [...s.fights]){
        const survivors=groundForces(s).filter(u=>u.fight===fight.id);
        const winner=survivors[0]?.side;
        if(survivors.some(u=>u.side!==winner))continue;
        s.fights=s.fights.filter(f=>f!==fight);
        for(const u of survivors){
            const organization=organizationAt(s,u);
            delete u.fight;delete u.focusTarget;delete u.approach;
            setOrganization(s,u,organization);
            if(u.withdrawal){stopBattleMarch(s,u);continue}
            const order=groundOrder(s,u);
            if(s.assets.includes(u)){
                if(u.order?.mode==='drive')setDriveCourse(s,u);
            }else if(order&&!order.held)startSegment(s,u,{a:u.pos,b:order.to,f:order.frozen,g:order.goal??Number(!order.returning)});
            else if(!order)continueMarch(s,u);
        }
        if(winner!==undefined&&fight.province!==undefined){
            capture(s,fight.province,winner);stackAt(s,fight.province);
        }
        report(s,fight.label+' cleared. '+(winner!==undefined?sides[winner]+' prevailed.':'Neither side held the position.'));
    }
}
function volley(s,fight){
    fight.rounds=(fight.rounds||0)+1;
    const group=groundForces(s).filter(u=>u.fight===fight.id),ground=battleGround(s,fight,group),hits=new Map();
    const tuning=balance.closeCombat,random=rng((s.combatSeed??1)*7139+fight.id*263+fight.rounds*941);
    for(const side of [0,1]){
        const enemies=group.filter(u=>u.side!==side);
        if(!enemies.length)continue;
        const attackers=group.filter(u=>u.side===side);
        for(const [i,u] of attackers.entries()){
            const target=enemies.find(v=>v.id===u.focusTarget&&v.withdrawal)||
                (side&&enemies.find(v=>v.withdrawal))||enemies[i%enemies.length];
            const defenders=roster(target),parts=roster(u);
            const attack=averageAttack(parts,ground,defenders)*formationAttackFactor(s,u)*(1+(2*random()-1)*tuning.variance);
            if(!attack)continue;
            const defense=defenders.reduce((total,part)=>total+partDefense(s,fight,ground,{unit:target,part}),0)/defenders.length;
            const pressure=attackPressure(attack,defense);
            const loss=hits.get(target)||{strength:0,organization:0};
            const damage=combatDamage(pressure);
            loss.strength+=damage;
            loss.organization+=pressure*tuning.organizationDamage*(artilleryType(target.type)?1.2:1);
            hits.set(target,loss);
            recordCloseVolley(s,fight,u,target,parts.filter(part=>defenders.some(defender=>partAttack(part,ground,defender)>0)),damage);
        }
    }
    for(const [u,loss] of hits){
        u.hp=Math.max(0,u.hp-loss.strength);
        setOrganization(s,u,Math.max(0,organizationAt(s,u)-loss.organization));
        if(!u.hp){
            delete s.orders[u.id];delete u.withdrawal;
            report(s,combatName(u)+' lost at '+fight.label+'.');
        }
    }
    s.units=s.units.filter(u=>u.hp>0);s.assets=s.assets.filter(u=>u.hp>0);
    fight.next+=VOLLEY_MS;
}
function tick(s,until){
    let changed=false;
    while(!s.result){
        refreshDriveProfiles(s);
        const scheduled=Math.min(s.nextSupport,...s.battlefield.shells.map(shot=>shot.landsAt),...s.labs.flatMap(l=>l.jobs.map(job=>job?.end??Infinity)),...s.sites.map(site=>site.job?.end??Infinity),...s.fights.map(f=>f.next),s.nextDay,s.nextAI,...Object.values(s.orders).map(r=>r.end),...s.assets.filter(u=>u.order?.mode==='drive').map(u=>u.edge.end),...flightEnds(s),...groundForces(s).map(u=>u.withdrawal?.end??Infinity));
        const hit=contact(s,Math.min(scheduled,until));
        const next=Math.min(scheduled,hit.time);
        if(next>until){advanceTime(s,until);break}
        advanceTime(s,next);changed=true;
        let meeting=hit;
        while(meeting.time===next){roadContact(s,meeting);meeting=contact(s,next)}
        arrivals(s);
        driveArrivals(s);
        airArrivals(s);
        for(const f of [...s.fights])if(f.next<=next)volley(s,f);
        resolveArtilleryLandings(s);
        finishResearch(s);
        if(next===s.nextSupport){supportTick(s);s.nextSupport+=balance.supportMs}
        // Resolve damage at the deadline before departing any surviving stacks.
        departWithdrawals(s);
        finishBattles(s);
        finishWork(s);
        if(next===s.nextDay){
            for(const i of [0,1])s.holds[i]=s.owners[capitals[1-i]]===i?s.holds[i]+1:0;
            if(s.holds.every(n=>n>=2))s.result='Campaign drawn';
            else if(s.holds[0]>=2)s.result='Tidewatch victory';
            else if(s.holds[1]>=2)s.result='Tidewatch defeated';
            if(s.result){report(s,s.result+'.');break}
            if(s.day%2===0){
                const p=Object.keys(cityNames).map(Number).find(i=>s.owners[i]===1&&!s.sites[i].job&&!s.fights.some(f=>f.province===i));
                if(p!==undefined){
                    const kind=!s.sites[p].barracks?'barracks':!s.sites[p].factory?'factory':s.day%4?'infantry':'tank';
                    startWork(s,p,kind,1);
                }
            }
            s.day++;s.nextDay+=TRAVEL;
        }
        if(next===s.nextAI){
            for(const u of s.assets.filter(v=>v.side&&!v.order&&campaignAllows(v.type))){
                if(craft[u.type][1]==='dock')issueMission(s,u,'sail',null,stations[0]);
            }
            if(s.day%2===1){
                for(const k of ['gun','cutter','sub','scout','carrier']){
                    if(!campaignAllows(k)||!baseUnlocked(s.labs[1],k)||s.assets.some(v=>v.side&&v.type===k))continue;
                    const facility=unitFacility(k),p=Object.keys(cityNames).map(Number).find(i=>s.owners[i]===1&&!s.sites[i].job&&(facility!=='dock'||seaports.includes(i)));
                    if(p!==undefined&&startWork(s,p,s.sites[p][facility]?k:facility,1))break;
                }
            }
            aiAir(s);
            const tech=['light','scoutChassis','wheeled','carrierModule','lightTurret','standard','gun','fighter','bomber','heavyBomber','fighterUpgrade','jetFighter','cutter','sub','secondary','medium','heavy','mediumTurret','heavyTurret','cannon','armor','engine','supportWeapon','engineer','wheelgun','trackgun','howitzer','longHowitzer','lightPack','protection'].find(k=>!researchBlock(s,1,k,false));
            if(tech)beginResearch(s,1,tech);
            for(const [id,to] of Object.entries(ai(s)))dispatch(s,s.units.find(u=>u.id===id),to);
            s.nextAI+=AI_INTERVAL;
        }
    }
    return changed;
}

function holdPosition(s,u){
    const r=s.orders[u.id];if(!r||movementLocked(u))return;
    const at=fraction(s,r);
    delete u.trip;delete u.onward;
    if(at===0){delete s.orders[u.id];return}
    r.frozen=at;r.held=true;r.end=Infinity;
}
function startSegment(s,u,l){
    u.pos=l.a;
    const route=routeBetween(l.a,l.b),profile=marchProfile(s,u,route);
    s.orders[u.id]={to:l.b,route,origin:l.a,profile,duration:profile.total,start:s.time,
        end:s.time+roadTimeBetween(profile,route,l.a,l.f,l.g),from:l.f,goal:l.g,returning:l.g<l.f};
}
// Endpoints connect partial road segments to the existing travel-time graph.
function landMovePlan(s,u,dest,support=false,cache,withdraw=false){
    if(!u||s.result||(withdraw?!canWithdraw(s,u):movementLocked(u)))return null;
    if(support?!s.assets.includes(u)||!campaignAllows(u.type)||craft[u.type][1]!=='works':
        !s.units.includes(u))return null;
    if(withdraw){
        const route=typeof dest==='object'&&dest&&routeBetween(dest.a,dest.b);
        const at=route&&canonicalFraction(route,dest.a,dest.t);
        const province=route?at===0?route.a:at===1?route.b:roadPieces.get(route).find(piece=>at<=piece.g)?.province:dest;
        if(s.owners[province]!==u.side)return null;
    }
    const order=support?u.edge:s.orders[u.id];
    const progress=support?order?.t??0:order?fraction(s,order):0;
    const profiles=new Map();
    const cost=(r,a=r.a,f=0,g=1)=>{
        if(!profiles.has(r))profiles.set(r,support?driveProfile(s,u,r):marchProfile(s,u,r));
        return roadTimeBetween(profiles.get(r),r,a,f,g);
    };
    const legs=roadItinerary(u,dest,order,progress,cost,cache);
    if(!legs?.length)return null;
    const time=legs.reduce((total,l)=>total+cost(routeBetween(l.a,l.b),l.a,l.f,l.g),0);
    return {legs,time};
}
// When a road opens, a marching unit finishes its current leg, then takes the fastest way on from that junction if it
// beats the rest of its planned trip. Same costs as the planner and the displayed estimate (marchProfile).
function replanTrips(s){
    for(const u of s.units){
        const r=s.orders[u.id];
        if(!r||r.held||u.fight||!u.trip?.length||(r.goal??Number(!r.returning))!==1)continue;
        const last=u.trip.at(-1),dest=last.g===1?last.b:{a:last.a,b:last.b,t:last.g};
        const profiles=new Map(),cost=(route,a=route.a,f=0,g=1)=>{
            if(!profiles.has(route))profiles.set(route,marchProfile(s,u,route));
            return roadTimeBetween(profiles.get(route),route,a,f,g);
        };
        const time=legs=>legs.reduce((total,l)=>total+cost(routeBetween(l.a,l.b),l.a,l.f,l.g),0);
        const legs=roadItinerary({pos:r.to},dest,null,0,cost);
        if(legs?.length&&time(legs)<time(u.trip)-1)u.trip=legs;
    }
}
function applyLandMove(s,u,plan,support=false,mode='move',group=false){
    if(movementLocked(u))return false;
    const legs=plan.legs.slice();
    if(group)u.groupMarch=true;
    else delete u.groupMarch;
    if(support){u.order={mode:'drive',legs};beginDriveLeg(s,u);return true}
    delete u.onward;
    delete u.detached;
    u.routeMode=mode;
    startSegment(s,u,legs.shift());
    u.trip=legs;
    return true;
}
function navigate(s,u,dest,mode='move'){
    if(!u||u.side)return false;
    const plan=landMovePlan(s,u,dest);
    return !!plan&&applyLandMove(s,u,plan,false,mode);
}

function roadItinerary(u,dest,r,f,edgeCost,cache){
    if(typeof dest==='number'? !provinces[dest]:
        !dest||!routeBetween(dest.a,dest.b)||!Number.isFinite(dest.t)||dest.t<0||dest.t>1)return null;
    const make=(a,b,f,g)=>({a,b,f,g});
    const starts=r?[[u.pos,[make(u.pos,r.to,f,0)]],[r.to,[make(u.pos,r.to,f,1)]]]:[[u.pos,[]]];
    const ends=typeof dest==='number'?[[dest,[]]]:[[dest.a,[make(dest.a,dest.b,0,dest.t)]],[dest.b,[make(dest.b,dest.a,0,1-dest.t)]]];
    const candidates=[];
    for(const [a,head] of starts)for(const [b,tail] of ends){
        const key=a+'/'+b;
        if(cache&&!cache.has(key))cache.set(key,a===b?{stops:[]}:fastestRoute(a,b,edgeCost));
        const plan=cache?cache.get(key):a===b?{stops:[]}:fastestRoute(a,b,edgeCost);
        if(!plan)continue;
        let prev=a;const mid=plan.stops.map(n=>{const l=make(prev,n,0,1);prev=n;return l});
        candidates.push([...head,...mid,...tail]);
    }
    if(r&&typeof dest==='object'&&routeBetween(u.pos,r.to)===routeBetween(dest.a,dest.b))
        candidates.push([make(u.pos,r.to,f,u.pos===dest.a?dest.t:1-dest.t)]);
    const cost=legs=>legs.reduce((sum,l)=>sum+edgeCost(routeBetween(l.a,l.b),l.a,l.f,l.g),0);
    return candidates.sort((a,b)=>cost(a)-cost(b))[0]?.filter(l=>Math.abs(l.g-l.f)>1e-8);
}
