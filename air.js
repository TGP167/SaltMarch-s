'use strict';
// Aircraft: seven airframes in four families (balance.aircraft), based at city airfields: interceptor, tactical
// bomber and strategic bomber (propeller, then jet) and the universal transport.
// A flight is a straight line on the shared simulation clock: u.flight={mission,from,to,start,end,...}. The position is
// interpolated from s.time (placeFlights), so Pause and every game speed apply, and each arrival is an event that
// tick() schedules like a march's end. Embarked stacks leave s.units for the aircraft's airCargo list, so they travel
// with it and cannot take ground orders; they come back unchanged when it lands. Ground formations (s.units) and land
// vehicles and artillery (s.assets) both embark.
const isAircraft=u=>!!u&&!!balance.aircraft[u.type];
// Air improvements researched by a side apply to every aircraft of that family it owns, already built or not.
const airUpgrades={
    fighterUpgrade:{role:'interceptor',apply:a=>({attack:Math.round(a.attack*1.25),speed:Math.round(a.speed*1.1),range:Math.round(a.range*1.15)})},
    bomberUpgrade:{role:'tactical',apply:a=>({attack:Math.round(a.attack*1.25),speed:Math.round(a.speed*1.1),range:Math.round(a.range*1.15)})},
    heavyBomberUpgrade:{role:'strategic',apply:a=>({speed:Math.round(a.speed*1.15),range:Math.round(a.range*1.2)})},
    transportCargo:{role:'transport',apply:a=>({capacity:a.capacity+4})},
    transportRange:{role:'transport',apply:a=>({speed:Math.round(a.speed*1.25),range:Math.round(a.range*1.3)})}
};
const airUpgradeKind=Object.fromEntries(Object.entries(airUpgrades).map(([k,v])=>[k,v.role]));
function airSpec(u,lab=typeof u!=='string'&&typeof state!=='undefined'?state.labs?.[u.side]:null){
    let spec=balance.aircraft[typeof u==='string'?u:u.type];
    for(const [k,up] of Object.entries(airUpgrades))if(up.role===spec.role&&lab?.known.includes(k))spec={...spec,...up.apply(spec)};
    // A stack of n airframes hits n times as hard, carries n times the cargo and burns n sorties of fuel.
    const n=typeof u==='string'?1:airframes(u);
    if(n>1)spec={...spec,attack:spec.attack*n,sortie:spec.sortie*n,strikes:(spec.strikes||1)*n,...spec.capacity?{capacity:spec.capacity*n}:{}};
    return spec;
}
const airframes=u=>u.roster?.length||1;
// Aircraft of one type parked at one airfield can be stacked into one flight: health, firepower, cargo space and fuel
// per sortie add up (airSpec). Each airframe is a roster entry; when damage passes a whole airframe's health, that
// airframe is lost (trimAirStack). Splitting parks every airframe as its own aircraft again.
function canStackPlanes(s,u,v){
    return v!==u&&isAircraft(u)&&isAircraft(v)&&v.side===u.side&&v.type===u.type&&!u.flight&&!v.flight&&v.pos===u.pos&&s.assets.includes(v);
}
function stackPlanes(s,u,v){
    if(!canStackPlanes(s,u,v))return false;
    u.roster=[...roster(u),...roster(v)];
    u.hp+=v.hp;u.maxHp=u.roster.length*craft[u.type][2];
    if(v.airCargo?.length)u.airCargo=[...(u.airCargo||[]),...v.airCargo];
    s.assets=s.assets.filter(w=>w!==v);
    for(const w of s.assets)if(w.escorting===v.id)w.escorting=u.id;
    return true;
}
function splitPlanes(s,u){
    if(!u.roster||u.flight||u.airCargo?.length)return false;
    const each=craft[u.type][2],count=u.roster.length;
    let hp=u.hp;
    delete u.roster;delete u.maxHp;
    u.hp=Math.min(each,hp);hp-=u.hp;
    for(let i=1;i<count&&hp>0;i++){
        const v=deploy(s,u.type,u.pos,u.side);
        if(!v)break;
        v.name=u.name;v.hp=Math.min(each,hp);hp-=v.hp;
    }
    return true;
}
function trimAirStack(s,u){
    if(!u.roster||u.hp<=0)return;
    const alive=Math.ceil(u.hp/craft[u.type][2]),lost=u.roster.length-alive;
    if(lost<=0)return;
    reportFormation(s,u,u.name+' lost '+lost+' aircraft.');
    if(alive>1){u.roster=u.roster.slice(0,alive);u.maxHp=alive*craft[u.type][2]}
    else{delete u.roster;delete u.maxHp}
}
const airRoleNames={interceptor:'Interceptor',tactical:'Tactical bomber',strategic:'Strategic bomber',transport:'Universal transport'};
const airMissions={interceptor:[['patrol','Patrol'],['rebase','Rebase']],tactical:[['strike','Strike'],['rebase','Rebase']],
    strategic:[['bomb','Bomb'],['rebase','Rebase']],transport:[['airlift','Fly to airfield']]};
const airMissionNames={patrol:'Patrol',station:'On patrol',rebase:'Rebasing',strike:'Strike',bomb:'Bombing raid',airlift:'Airlift',
    return:'Returning',escort:'Escorting',intercept:'Intercepting'};
const placeName=p=>cityNames[p]||names[p];

function airfieldPoint(p){
    const lot=landPlan().cities.find(c=>c.province===p)?.facilities.airfield;
    return lot?{x:lot.x,y:lot.y}:{x:provinces[p].x,y:provinces[p].y};
}
function hasAirfield(s,p,side){return s.owners[p]===side&&Number(s.sites[p]?.airfield)>=1}
// Parked aircraft line up beside the strip, one slot each.
function parkingPoint(s,p,side,u=null){
    const base=airfieldPoint(p),taken=s.assets.filter(v=>v!==u&&isAircraft(v)&&!v.flight&&v.pos===p&&v.side===side).length;
    return {x:base.x-8+(taken%4)*6,y:base.y+6+Math.floor(taken/4)*6};
}
function flightPoint(s,u){
    const f=u.flight;
    if(f.mission==='escort'){
        const lead=s.assets.find(v=>v.id===f.escort&&v.flight&&v.flight.mission!=='escort');
        if(lead){const p=flightPoint(s,lead);return {x:p.x-6,y:p.y+5}}
    }
    if(f.mission==='station'){const a=(s.time-f.start)/600;return {x:f.to.x+13*Math.cos(a),y:f.to.y+8*Math.sin(a)}}
    const k=Math.max(0,Math.min(1,(s.time-f.start)/Math.max(1,f.end-f.start)));
    return {x:f.from.x+(f.to.x-f.from.x)*k,y:f.from.y+(f.to.y-f.from.y)*k};
}
function placeFlights(s){
    for(const u of s.assets){
        if(!u.flight)continue;
        const p=flightPoint(s,u),dx=p.x-u.x,dy=p.y-u.y;
        if(Math.hypot(dx,dy)>.01)u.heading=Math.atan2(dy,dx)*180/Math.PI;
        u.x=p.x;u.y=p.y;
    }
}
const flightEnds=s=>s.assets.filter(u=>u.flight).map(u=>u.flight.end);
// Render-only animation state for an aircraft on the map (never stored on the unit): gear, propeller phase, jet
// exhaust, cargo ramp, bank, pitch, bob and lift (0 on the ground, 1 at cruise). Flights from the field climb out over
// the first eighth of the leg and flights to a field descend over the last eighth, with the gear down below a third.
// An escort flies at its charge's height. The map adds a turn bank from the heading change (map.js).
const landingMissions=['rebase','airlift','return'],airborneStarts=['station','escort','return'];
const easeStep=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
// Spinning propellers, flickering jet flames and the cruise bob run on the wall clock, so they stay smooth at every
// game speed. The game clock only drives where the aircraft is and how high.
const airClock=()=>typeof performance!=='undefined'?performance.now():0;
function airFrame(s,u,now=airClock()){
    const f=u.flight,spec=airSpec(u);
    if(!f)return {gear:1,lift:0,bob:0,ramp:spec.role==='transport'&&((u.airCargo||[]).length||airfieldCargo(s,u).length)?1:0};
    const k=Math.max(0,Math.min(1,(s.time-f.start)/Math.max(1,f.end-f.start)));
    // A short takeoff roll, then an eased climb over a fixed distance, so a long leg is flown level and a bomber is at
    // cruise height, nose on the target, well before it arrives. Landings mirror it. A chase or patrol leg flown on
    // from the air (f.airborne) starts at cruise.
    const c=Math.min(.45,28/Math.max(1,gap(f.from,f.to)));
    const up=airborneStarts.includes(f.mission)||f.airborne?1:easeStep((k-.01)/c),down=landingMissions.includes(f.mission)?easeStep((1-k-.01)/c):1;
    const lead=f.mission==='escort'&&s.assets.find(v=>v.id===f.escort&&v.flight&&v.flight.mission!=='escort');
    const lift=lead?airFrame(s,lead,now).lift:Math.min(up,down);
    const seed=[...String(u.id)].reduce((n,c)=>n+c.charCodeAt(0),0);
    // Nose up while climbing, down on the approach; level at cruise and on the ground.
    const pitch=lift>.02&&lift<.98?(up<down?.05:-.04):0;
    return {lift,gear:lift<.35?1:0,bob:lift*.7*Math.sin(now/650+seed),pitch,
        ...spec.jet?{exhaust:1+Math.floor(now/90+seed)%2}:{blade:Math.floor(now/45+seed)%3},bank:f.mission==='station'?-.2:0};
}

// Cargo weight (balance.cargoWeights): infantry 1; a tank by its hull class plus 1 for appliqué or 2 for composite
// armor; a land vehicle or gun by its own type. A formation weighs the sum of its members.
function partWeight(part){
    const w=balance.cargoWeights,plating=part.armor==='armor'?w.armor:part.armor==='compositeArmor'?w.armor+1:0;
    if(part.type==='infantry')return w.infantry;
    return (part.type==='tank'?w[part.base]??w.light:w[part.type]??w[part.base]??w.light)+plating;
}
const stackWeight=u=>roster(u).reduce((n,part)=>n+partWeight(part),0);
const cargoUsed=u=>(u.airCargo||[]).reduce((n,v)=>n+stackWeight(v),0);
const cargoKind=u=>landAsset(u)?'asset':'unit';
// Everything at this airfield that could board: friendly ground formations and land vehicles or guns.
const airfieldCargo=(s,plane)=>plane.flight?[]:[...s.units.filter(v=>v.side===plane.side&&v.pos===plane.pos),
    ...s.assets.filter(v=>v.side===plane.side&&v.pos===plane.pos&&landAsset(v))];
function cargoBlock(s,plane,unit){
    const spec=airSpec(plane);
    if(!spec.capacity)return 'Only transports carry cargo.';
    if(plane.flight)return 'The aircraft is airborne.';
    if(s.assets.some(v=>v.airCargo?.includes(unit)))return 'Already loaded.';
    if(!(landAsset(unit)?s.assets:s.units).includes(unit))return 'Not on the ground.';
    if(unit.side!==plane.side||unit.pos!==plane.pos)return 'Must be at this airfield.';
    if(movementLocked(unit))return 'In combat.';
    if(s.orders[unit.id]||unit.order)return 'Moving; stop it first.';
    const weight=stackWeight(unit),left=spec.capacity-cargoUsed(plane);
    if(weight>left)return 'Needs '+weight+' capacity, '+left+' of '+spec.capacity+' free.';
    return '';
}
function embark(s,plane,unit){
    if(cargoBlock(s,plane,unit))return false;
    if(landAsset(unit))s.assets=s.assets.filter(v=>v!==unit);else s.units=s.units.filter(v=>v!==unit);
    (plane.airCargo??=[]).push(unit);
    return true;
}
// Cargo comes off at the aircraft's field with its identity, class, stats and health as they were.
function setDown(s,plane,unit){
    unit.pos=plane.pos;
    if(landAsset(unit)){Object.assign(unit,{x:provinces[plane.pos].x,y:provinces[plane.pos].y,order:null});s.assets.push(unit)}
    else s.units.push(unit);
}
function disembark(s,plane,unit){
    if(plane.flight||!plane.airCargo?.includes(unit))return false;
    plane.airCargo=plane.airCargo.filter(v=>v!==unit);
    setDown(s,plane,unit);
    return true;
}
function unloadAll(s,plane){
    const cargo=plane.airCargo||[];
    for(const unit of cargo)setDown(s,plane,unit);
    plane.airCargo=[];
    return cargo;
}

// Mission planning: the preview and the launch share this, so what the panel shows is what flies.
function missionPlan(s,u,mode,target={}){
    const spec=airSpec(u),side=u.side,base=airfieldPoint(u.pos);
    const plan={ok:false,mode,range:spec.range,fuel:spec.sortie};
    const fail=reason=>Object.assign(plan,{reason});
    if(s.result)return fail('Campaign ended.');
    if(u.flight)return fail('Already airborne.');
    if(u.fight)return fail('Grounded by combat.');
    if(!airMissions[spec.role].some(([m])=>m===mode))return fail('Not a mission for this aircraft.');
    const p=target.p??null;
    if(mode==='patrol'){
        // Up to four patrol points, flown in a loop; one point is an orbit over it.
        const points=(target.points||(target.point?[target.point]:[])).slice(0,4).map(({x,y})=>({x,y}));
        if(!points.length)return fail('Pick up to 4 points on the map.');
        plan.to=points[0];plan.points=points;
        plan.label='Patrol over '+points.map(p=>placeName(provinceAt(p))).join(' → ');
    }else if(mode==='strike'){
        if(!target.point)return fail('Pick a point on the map.');
        plan.to={x:target.point.x,y:target.point.y};
        plan.label='Strike near '+placeName(provinceAt(plan.to));
    }else if(mode==='bomb'){
        if(p==null||!cityNames[p]||s.owners[p]===side)return fail('Pick an enemy city.');
        plan.p=p;plan.to={x:(citySites[p]||provinces[p]).x,y:(citySites[p]||provinces[p]).y};
        plan.label='Bombing raid on '+cityNames[p];
    }else{
        if(p==null||!hasAirfield(s,p,side))return fail('Pick a friendly city with an airfield.');
        if(p===u.pos)return fail('Pick a different airfield.');
        plan.p=p;plan.to=airfieldPoint(p);
        plan.label=(mode==='airlift'?'Fly to ':'Rebase to ')+cityNames[p];
    }
    plan.distance=Math.max(...(plan.points||[plan.to]).map(p=>gap(base,p)));
    plan.eta=gap(base,plan.to)/spec.speed*1000;
    if(plan.distance>spec.range)return fail('Out of range: '+Math.round(plan.distance)+' of '+spec.range+'.');
    if(s.stocks[side].fuel<spec.sortie)return fail('Needs '+spec.sortie+' Fuel per sortie.');
    plan.ok=true;
    return plan;
}
function startFlight(s,u,mission,to,extra={}){
    u.flight={mission,from:{x:u.x,y:u.y},to:{x:to.x,y:to.y},start:s.time,
        end:s.time+gap(u,to)/airSpec(u).speed*1000,...extra};
    u.heading=Math.atan2(to.y-u.y,to.x-u.x)*180/Math.PI;
}
// Returns '' when the aircraft is away, or the reason it cannot go.
function launchMission(s,u,mode,target={}){
    if(!isAircraft(u)||!s.assets.includes(u))return 'No aircraft selected.';
    const plan=missionPlan(s,u,mode,target);
    if(!plan.ok)return plan.reason;
    s.stocks[u.side].fuel-=plan.fuel;
    startFlight(s,u,mode,plan.to,{...plan.p!=null?{p:plan.p}:{},...plan.points?.length>1?{points:plan.points,leg:0}:{}});
    // Interceptors assigned as escorts take off with it while the target is inside their own radius.
    for(const v of s.assets.filter(v=>v.escorting===u.id&&!v.flight&&v.pos===u.pos)){
        delete v.escorting;
        if(gap(airfieldPoint(v.pos),plan.to)>airSpec(v).range||s.stocks[v.side].fuel<airSpec(v).sortie)continue;
        s.stocks[v.side].fuel-=airSpec(v).sortie;
        startFlight(s,v,'escort',plan.to,{escort:u.id,end:u.flight.end});
    }
    return '';
}
function returnHome(s,u){
    let home=u.pos;
    if(!hasAirfield(s,home,u.side)){
        // The home field was lost: divert to the nearest friendly airfield, or the aircraft is lost.
        home=Object.keys(cityNames).map(Number).filter(p=>hasAirfield(s,p,u.side))
            .sort((a,b)=>gap(u,airfieldPoint(a))-gap(u,airfieldPoint(b)))[0];
        if(home===undefined){u.hp=0;reportFormation(s,u,u.name+' had no friendly airfield to land at and was lost.');return}
    }
    startFlight(s,u,'return',airfieldPoint(home),{p:home});
}
function landAt(s,u,p){
    u.pos=p;u.flight=null;
    Object.assign(u,parkingPoint(s,p,u.side,u));u.heading=0;
    const cargo=unloadAll(s,u);
    if(cargo.length)reportFormation(s,u,u.name+' landed at '+placeName(p)+': '+cargo.map(v=>v.name).join(', ')+' disembarked.');
}
function airArrivals(s){
    const damage=new Map();
    const due=s.assets.filter(u=>u.flight&&u.flight.end<=s.time).sort((a,b)=>(a.flight.mission==='escort')-(b.flight.mission==='escort'));
    for(const u of due){
        const f=u.flight;
        if(f.mission==='patrol'&&f.points){
            // The loop repeats until the aircraft is recalled; each further loop burns another sortie of fuel, and
            // without it the patrol flies home.
            const leg=(f.leg+1)%f.points.length,sortie=airSpec(u).sortie;
            if(leg===0&&s.stocks[u.side].fuel<sortie){returnHome(s,u);reportFormation(s,u,u.name+' ended its patrol: no Fuel for another loop.')}
            else{
                if(leg===0)s.stocks[u.side].fuel-=sortie;
                startFlight(s,u,'patrol',f.points[leg],{points:f.points,leg,loops:(f.loops||1)+(leg===0),airborne:true});
            }
        }
        else if(f.mission==='patrol')startFlight(s,u,'station',f.to,{end:s.time+balance.airCombat.patrolMs,from:f.to});
        else if(f.mission==='intercept'){
            const target=s.assets.find(v=>v.id===f.target&&v.flight&&v.hp>0);
            if(target&&gap(airfieldPoint(u.pos),target)<=airSpec(u).range)startFlight(s,u,'intercept',target,{target:target.id,airborne:true});
            else returnHome(s,u);
        }
        else if(f.mission==='strike'){tacticalStrike(s,u,f.to,damage);returnHome(s,u)}
        else if(f.mission==='bomb'){strategicRaid(s,u,f.p);returnHome(s,u)}
        else if(f.mission==='rebase'||f.mission==='airlift'||f.mission==='return'){
            if(hasAirfield(s,f.p,u.side))landAt(s,u,f.p);else returnHome(s,u);
        }else if(f.mission==='escort'){
            // An escort follows its charge's next leg, or lands with it, or heads home if it is gone.
            const lead=s.assets.find(v=>v.id===f.escort&&v.hp>0);
            if(lead?.flight)startFlight(s,u,'escort',lead.flight.to,{escort:lead.id,end:lead.flight.end});
            else if(lead&&hasAirfield(s,lead.pos,u.side)&&gap(u,lead)<20)landAt(s,u,lead.pos);
            else returnHome(s,u);
        }else returnHome(s,u);
    }
    applySupportDamage(s,damage);
    s.assets=s.assets.filter(u=>u.hp>0);
    // Aircraft parked at a field that changes hands are lost on the ground.
    for(const u of s.assets.filter(u=>isAircraft(u)&&!u.flight&&s.owners[u.pos]!==u.side)){
        u.hp=0;reportFormation(s,u,u.name+' was captured on the ground at '+placeName(u.pos)+'.');
    }
    s.assets=s.assets.filter(u=>u.hp>0);
}

// Tactical bombers hit the nearest enemy ground stack near the aim point.
function tacticalStrike(s,u,point,damage){
    const radius=balance.airCombat.strikeRadius;
    const target=groundForces(s).filter(v=>v.side!==u.side&&v.hp>0&&gap(point,groundPosition(s,v))<=radius)
        .sort((a,b)=>gap(point,groundPosition(s,a))-gap(point,groundPosition(s,b)))[0];
    const at=target?groundPosition(s,target):point;
    for(let i=0;i<3;i++){
        const burst={x:at.x+(i-1)*3,y:at.y+(i%2)*2-1};
        addAirEffect(s,{kind:'bomb',x:burst.x,y:burst.y});
        markBattlefield(s.battlefield,burst,battleSurface(burst),'artillery',s.battlefield.nextId++);
    }
    if(!target){reportFormation(s,u,u.name+' found no target near '+placeName(provinceAt(point))+'.');return}
    const amount=airSpec(u).attack;
    damage.set(target,(damage.get(target)||0)+amount);
    reportFormation(s,u,u.name+' bombed '+(target.name||craft[target.type]?.[0])+' for '+amount+' damage.');
}
// Strategic bombers wreck production: the work in progress first, then a building level, then local industry.
const raidBuildings=['factory','works','airfield','barracks','armory'];
const raidNames={factory:'tank factory',works:'ordnance works',airfield:'airfield',barracks:'barracks',armory:'equipment factory'};
function strategicRaid(s,u,p){
    const site=s.sites[p],hits=[];
    if(s.owners[p]===u.side||!site)return;
    for(let i=0;i<(airSpec(u).strikes||1);i++){
        if(site.job){hits.push('work on '+(site.job.design?.name||jobRules[site.job.kind].label.replace(/^(Produce|Build|Train) /,''))+' destroyed');site.job=null;continue}
        const building=raidBuildings.find(k=>Number(site[k])>0);
        if(building){
            site[building]=Number(site[building])-1;
            hits.push(raidNames[building]+(site[building]?' reduced to level 1':' destroyed'));
            continue;
        }
        if(site.industry>0){site.industry--;hits.push('local industry reduced to level '+site.industry);continue}
    }
    const at=citySites[p]||provinces[p];
    for(let i=0;i<5;i++){
        const burst={x:at.x+Math.cos(i*1.9)*5,y:at.y+Math.sin(i*1.9)*3};
        addAirEffect(s,{kind:'raid',x:burst.x,y:burst.y});
        markBattlefield(s.battlefield,burst,battleSurface(burst),'artillery',s.battlefield.nextId++);
    }
    report(s,u.name+' raided '+cityNames[p]+': '+(hits.join(', ')||'nothing left to hit')+'.');
}
// Interceptors fire at enemy aircraft in the air near them: on patrol, escorting or flying any mission, or from the
// ground at raiders over their own airfield.
function airCombat(s,damage){
    const {reach,scramble,intervalMs}=balance.airCombat;
    const airborne=s.assets.filter(v=>isAircraft(v)&&v.flight&&v.hp>0);
    for(const f of s.assets){
        if(!isAircraft(f)||airSpec(f).role!=='interceptor'||f.hp<=0||f.cool>s.time)continue;
        const radius=f.flight?reach:scramble;
        const target=airborne.filter(v=>v.side!==f.side&&gap(f,v)<=radius).sort((a,b)=>gap(f,a)-gap(f,b))[0];
        if(!target)continue;
        damage.set(target,(damage.get(target)||0)+airSpec(f).attack);
        f.cool=s.time+intervalMs;
        addAirEffect(s,{kind:'tracer',x:f.x,y:f.y-8*!!f.flight,x2:target.x,y2:target.y-8});
    }
}
// Interceptors set to auto-intercept take off at an enemy aircraft their side has spotted inside their flight radius,
// chase it while it stays seen and in range, then fly home.
function autoIntercept(s){
    const ready=s.assets.filter(u=>u.autoIntercept&&isAircraft(u)&&!u.flight&&!u.fight&&u.hp>0);
    const chasing=s.assets.filter(u=>u.flight?.mission==='intercept');
    if(!ready.length&&!chasing.length)return;
    const seen=[];
    const targets=side=>seen[side]??=(({visible})=>s.assets.filter(v=>v.side!==side&&isAircraft(v)&&v.flight&&v.hp>0&&visible.has(v.id)))(visionFor(s,side));
    for(const u of ready){
        const spec=airSpec(u),base=airfieldPoint(u.pos);
        const target=targets(u.side).filter(v=>gap(base,v)<=spec.range).sort((a,b)=>gap(base,a)-gap(base,b))[0];
        if(!target||s.stocks[u.side].fuel<spec.sortie)continue;
        s.stocks[u.side].fuel-=spec.sortie;
        startFlight(s,u,'intercept',target,{target:target.id});
        reportFormation(s,u,u.name+' scrambled to intercept '+(target.name||craft[target.type][0])+'.');
    }
    for(const u of chasing){
        const target=targets(u.side).find(v=>v.id===u.flight.target);
        if(!target||gap(airfieldPoint(u.pos),target)>airSpec(u).range)returnHome(s,u);
        // The course follows the target once the climb-out is over.
        else if(u.flight.airborne||airFrame(s,u).lift>=1)startFlight(s,u,'intercept',target,{target:target.id,airborne:true});
    }
}
function addAirEffect(s,effect){
    const list=s.battlefield.air??=[];
    list.push({...effect,time:s.time});
    while(list.length>40)list.shift();
}
function airEffectsArt(s,vision){
    const list=(s.battlefield.air||[]).filter(e=>effectAge(s,e.time)<1400);
    s.battlefield.air=list;
    return list.map(e=>{
        const age=effectAge(s,e.time);
        if(e.kind==='tracer')return age<450?svg('path',{d:`M${e.x} ${e.y}L${e.x2} ${e.y2}`,stroke:'#ffe7a0','stroke-width':.9,
            'stroke-dasharray':'2 2.5',opacity:1-age/450,'data-air-effect':'tracer'}):'';
        if(!vision.sees(e))return '';
        const p=age/1400,r=(e.kind==='raid'?5:3.4)*(0.5+p),fade=1-p;
        return svg('g',{'data-air-effect':e.kind,opacity:fade},
            svg('rect',{x:e.x-r,y:e.y-r*.7-p*4,width:r*2,height:r*1.4,fill:p<.25?'#f6c46a':'#8b8070'})+
            svg('rect',{x:e.x-r*.45,y:e.y-r*.35-p*6,width:r*.9,height:r*.7,fill:p<.3?'#fff1b8':'#a9a08f'}));
    }).join('');
}
function airActivity(s,u){
    const f=u.flight;
    if(!f)return 'Parked at '+placeName(u.pos)+(u.escorting?' · escorting '+(s.assets.find(v=>v.id===u.escorting)?.name||'')+' on its next sortie':'');
    const where=f.p!=null?placeName(f.p):placeName(provinceAt(f.to));
    if(f.points)return 'Patrolling '+f.points.length+' points · loop '+(f.loops||1)+' · next point in '+duration(f.end-s.time);
    return airMissionNames[f.mission]+(f.mission==='station'?' over '+where+' · '+duration(f.end-s.time)+' left':
        f.mission==='escort'?' '+(s.assets.find(v=>v.id===f.escort)?.name||'')+' · '+duration(f.end-s.time):' · '+where+' · '+duration(f.end-s.time));
}
function airDescription(k){
    const a=airSpec(k);
    return [airRoleNames[a.role]+(a.jet?' (jet)':' (propeller)'),a.role==='interceptor'?'Intercepts enemy aircraft and escorts friendly flights':
        a.role==='tactical'?'Bombs enemy ground stacks':a.role==='strategic'?'Raids enemy cities: destroys work in progress, buildings and industry':
        'Carries any ground unit, capacity '+a.capacity+': infantry 1, light tank or Lynx 2, medium tank or Marten 3, heavy tank 4, +1 with armor',
        'Range '+a.range,'Speed '+Math.round(a.speed*TRAVEL/24000)+' per game hour','Fuel '+a.sortie+' per sortie'].join(' · ');
}

// Map preview: a dashed course from the airfield to the pending target.
let airPending=null;
function airPlanArt(s,u){
    if(!airPending||airPending.id!==u.id)return '';
    const plan=missionPlan(s,u,airPending.mode,airPending.target);
    if(!plan.to)return '';
    const from=airfieldPoint(u.pos),points=plan.points||[plan.to],color=plan.ok?'#fff4a0':'#f0a08a';
    const loop=points.length>1?points.map(p=>`L${p.x} ${p.y}`).join('')+`L${points[0].x} ${points[0].y}`:'';
    return svg('path',{d:`M${from.x} ${from.y}L${points[0].x} ${points[0].y}`+loop,stroke:color,'stroke-width':1.4,
        'stroke-dasharray':'5 3',fill:'none','pointer-events':'none','data-air-plan':''})+
        points.map(p=>svg('circle',{cx:p.x,cy:p.y,r:4,fill:'none',stroke:color,'stroke-width':1.4,'pointer-events':'none'})).join('');
}
function pickAirTarget(u,mode,target){
    airPending={id:u.id,mode,target};
    notice='';
}

// The right-hand panel: role and range, cargo loading with capacity and restrictions, escorts, and launch.
let airPanelKey='';
function refreshAirPanel(u){
    const panel=el('airPanel');
    if(!u||!isAircraft(u)||u.side){panel.hidden=true;airPanelKey='';return}
    panel.hidden=false;
    const s=state,spec=airSpec(u);
    if(airPending&&(airPending.id!==u.id||u.flight))airPending=null;
    const plan=airPending&&missionPlan(s,u,airPending.mode,airPending.target);
    const here=airfieldCargo(s,u);
    const escorts=spec.role==='interceptor'&&!u.flight?s.assets.filter(v=>isAircraft(v)&&!v.side&&v!==u&&!v.flight&&v.pos===u.pos&&airSpec(v).role!=='interceptor'):[];
    const mates=s.assets.filter(v=>canStackPlanes(s,u,v));
    const key=JSON.stringify([u.id,!!u.flight,u.escorting,airframes(u),u.hp,mates.map(v=>v.id),plan?.points?.length,(u.airCargo||[]).map(v=>v.id),here.map(v=>[v.id,cargoBlock(s,u,v)]),
        escorts.map(v=>v.id),plan&&[plan.ok,plan.reason,plan.label,Math.round(plan.distance||0),Math.round(plan.eta/1000||0)],s.stocks[0].fuel>=spec.sortie]);
    if(key===airPanelKey)return;
    airPanelKey=key;
    const rows=[];
    rows.push(`<p class="air-role">${airDescription(u)}</p>`);
    if(spec.capacity){
        // Capacity readout: total, used and free, with a bar; then what is aboard and what could board here.
        const used=cargoUsed(u),free=spec.capacity-used,label=v=>`<em class="air-unit"><img class="air-thumb" alt="" src="${modelImage(roster(v)[0],.58,0)}">${v.name||craft[v.type]?.[0]||v.type}</em>`;
        rows.push(`<h4 class="section-label">Cargo · <span id="airCapacity">${used} of ${spec.capacity} used · ${free} free</span></h4>`+
            `<div class="air-capacity" role="meter" aria-label="Cargo capacity" aria-valuemin="0" aria-valuemax="${spec.capacity}" aria-valuenow="${used}">`+
            `<span style="width:${Math.round(100*used/spec.capacity)}%"></span></div>`);
        if((u.airCargo||[]).length)rows.push('<h5 class="air-sub">Aboard</h5>');
        for(const v of u.airCargo||[])rows.push(`<div class="air-row" data-cargo="${v.id}"><span>${label(v)}needs ${stackWeight(v)} · ${v.hp} HP</span>${u.flight?'':`<button data-air="unload" data-unit="${v.id}">Unload</button>`}</div>`);
        if(here.length)rows.push('<h5 class="air-sub">At this airfield</h5>');
        for(const v of here){
            const block=cargoBlock(s,u,v);
            rows.push(`<div class="air-row${block?' air-blocked':''}"><span>${label(v)}needs ${stackWeight(v)}${block?`<small>${block}</small>`:''}</span>`+
                `<button data-air="load" data-unit="${v.id}"${block?' disabled':''}>Load</button></div>`);
        }
        if(!u.flight&&!here.length&&!(u.airCargo||[]).length)rows.push('<p class="subtle">No ground units at this airfield.</p>');
    }
    if(!u.flight&&(mates.length||u.roster)){
        rows.push(`<h4 class="section-label">Stack · ${airframes(u)} aircraft · ${u.hp} HP</h4>`);
        for(const v of mates)rows.push(`<div class="air-row"><span>${v.name} · ${v.hp} HP${v.roster?' · '+airframes(v)+' aircraft':''}</span><button data-air="stack" data-unit="${v.id}">Stack</button></div>`);
        if(u.roster)rows.push(`<div class="air-row"><span>Park each aircraft on its own</span><button data-air="split"${u.airCargo?.length?' disabled title="Unload the cargo first"':''}>Split</button></div>`);
    }
    if(escorts.length){
        rows.push('<h4 class="section-label">Escort</h4>');
        for(const v of escorts)rows.push(`<div class="air-row"><span>${v.name}</span><button data-air="escort" data-unit="${v.id}" aria-pressed="${u.escorting===v.id}">${u.escorting===v.id?'Escorting':'Escort'}</button></div>`);
    }
    if(plan){
        rows.push(`<div class="air-plan" data-ok="${plan.ok}"><b>${plan.label||airMissionNames[plan.mode]}</b>`+
            (plan.mode==='patrol'?`<span>Points ${plan.points?.length||0} of 4 · click the map to add more; they are flown in a loop</span>`:'')+
            (plan.distance!==undefined?`<span>Distance ${Math.round(plan.distance)} of ${plan.range} · ETA ${duration(plan.eta)} · Fuel ${plan.fuel}</span>`:'')+
            (plan.ok?'':`<span class="air-reason">${plan.reason}</span>`)+
            `<div><button id="airLaunch" data-air="launch"${plan.ok?'':' disabled'}>Launch</button> <button data-air="cancel">Cancel</button></div></div>`);
    }
    panel.innerHTML=rows.join('');
}
function initAirPanel(){
    el('airPanel').addEventListener('click',e=>{
        const b=e.target.closest('button[data-air]');if(!b||b.disabled)return;
        sync();
        const u=state.assets.find(v=>v.id===activeAsset);if(!u)return;
        const action=b.dataset.air,unit=b.dataset.unit;
        if(action==='load'){const v=airfieldCargo(state,u).find(w=>w.id===unit);if(v)embark(state,u,v)}
        else if(action==='unload'){const v=u.airCargo?.find(w=>w.id===unit);if(v)disembark(state,u,v)}
        else if(action==='stack'){const v=state.assets.find(w=>w.id===unit);if(v&&stackPlanes(state,u,v))notice=airframes(u)+' aircraft stacked.'}
        else if(action==='split'){if(splitPlanes(state,u))notice='Stack split.'}
        else if(action==='escort'){u.escorting=u.escorting===unit?undefined:unit;if(!u.escorting)delete u.escorting}
        else if(action==='cancel'){airPending=null;missionMode=null}
        else if(action==='launch'&&airPending){
            const reason=launchMission(state,u,airPending.mode,airPending.target);
            notice=reason||'Launched.';
            if(!reason){airPending=null;missionMode=null}
        }
        airPanelKey='';render();
    });
}

// The opponent: an airfield once it has aircraft research, one of each researched role, and missions on its turn.
function aiAir(s){
    const side=1,lab=s.labs[side],cities=Object.keys(cityNames).map(Number).filter(p=>s.owners[p]===side);
    const roles=['fighter','bomber','heavyBomber'].filter(k=>baseUnlocked(lab,k));
    if(!roles.length)return;
    const field=cities.find(p=>hasAirfield(s,p,side));
    if(field===undefined){
        const p=cities.find(p=>!s.sites[p].job&&s.sites[p].factory);
        if(p!==undefined)startWork(s,p,'airfield',side);
        return;
    }
    const want=roles.find(k=>!s.assets.some(v=>v.side===side&&v.type===k));
    if(want&&!s.sites[field].job)startWork(s,field,want,side);
    const {visible}=visionFor(s,side);
    for(const u of s.assets.filter(v=>v.side===side&&isAircraft(v)&&!v.flight)){
        const role=airSpec(u).role,base=airfieldPoint(u.pos);
        if(role==='interceptor')launchMission(s,u,'patrol',{point:citySites[capitals[side]]});
        else if(role==='tactical'){
            const target=s.units.filter(v=>!v.side&&visible.has(v.id)).map(v=>groundPosition(s,v))
                .filter(p=>gap(base,p)<=airSpec(u).range).sort((a,b)=>gap(base,a)-gap(base,b))[0];
            if(target)launchMission(s,u,'strike',{point:target});
        }else if(role==='strategic'){
            const p=Object.keys(cityNames).map(Number).filter(p=>s.owners[p]===0&&(s.sites[p].job||raidBuildings.some(k=>s.sites[p][k])))
                .sort((a,b)=>gap(base,provinces[a])-gap(base,provinces[b]))[0];
            if(p!==undefined)launchMission(s,u,'bomb',{p});
        }
    }
}
