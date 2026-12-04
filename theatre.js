// Theatre support assets use aircraft coordinates, sea stations or ground routes.
'use strict';
const facilities={airfield:'Airfield',dock:'Shipyard',works:'Ordnance Works'};
const craft={
 jet:['Kite strike fighter','airfield',100,28,48],lift:['Heron tandem-rotor lift','airfield',115,0,34],
 cutter:['Sound patrol corvette','dock',145,16,18],sub:['Shoal submarine','dock',95,27,12],
 gun:['Ridge towed artillery','works',65,24,4],wheelgun:['Bracken wheeled artillery','works',90,22,9],trackgun:['Cairn tracked artillery','works',125,30,6],
 scout:['Lynx wheeled scout','works',85,balance.vehicleWeapons.crewGun.attack,11],
 carrier:['Marten troop carrier','works',125,balance.vehicleWeapons.crewGun.attack,8]
};
function campaignAllows(kind){
 const facility=craft[kind]?.[1]||kind;
 if(facility==='airfield')return campaignBranches.aviation;
 if(facility==='dock')return campaignBranches.naval;
 return true;
}
const missionRanges={jet:380,lift:260,...balance.artilleryRanges,cutter:55,sub:44};
const craftParents={jet:null,lift:null,cutter:null,sub:'cutter',gun:null,wheelgun:null,trackgun:null,scout:'wheeled',carrier:'scout'};
for(const [k,parent] of Object.entries(craftParents)){
    projects[k]=[mobileArtillery(k)?baseNames[k]:craft[k][0],balance.research[k][0]];
    parents[k]=parent;
}
const artilleryType=k=>['gun','wheelgun','trackgun'].includes(k);
const landAsset=u=>craft[u.type]?.[1]==='works';
function fittedArtilleryFamily(u){return artilleryFamily(u.gunFamily??u.gun??(u.longGun?'longHowitzer':'fieldGun'))}
function missionRadius(u){
 if(lightSupportVehicle(u))return vehicleWeapon(u)?.range??0;
 return u.range??(missionRanges[u.type]+(balance.artillery[fittedArtilleryFamily(u)]?.range??0));
}
function gunInterval(u){return u.fireInterval??balance.artillery[fittedArtilleryFamily(u)]?.interval}
function artilleryBatteries(u){return u.roster??[u]}
function driveSpeed(u,r){
 const [paved,mud]=balance.landMobility[u.type];
 return paved*(u.speed??1)*(r.surface==='mud'?mud:1);
}
function rangeOrigin(u){return craft[u.type][1]==='airfield'?provinces[u.pos]:u}
const stations=[[28,245],[44,73],[230,20],[540,12],[746,43],[806,154],[807,340],[759,467],[600,508],[320,508],[85,468],[27,360]].map(([x,y])=>({x,y}));
const seaports=[30,59,72];
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function deploy(s,type,p,side,design=null){
 if(!campaignAllows(type))return null;
 const site=provinces[p],naval=craft[type][1]==='dock';
 const station=stations.reduce((best,q,i)=>gap(site,q)<gap(site,stations[best])?i:best,0);
 const point=naval?stations[station]:site;
 const u={...(['scout','carrier'].includes(type)?{gun:'crewGun'}:{}),...design,id:'a'+s.nextUnitId++,type,side,pos:p,x:point.x,y:point.y,hp:design?.maxHp??craft[type][2],station,heading:0,cool:0};
 s.assets.push(u);return u;
}
function stackArtillery(s){
 const positions=new Map();
 for(const u of s.assets){
  if(!artilleryType(u.type)||u.groupMarch||movementLocked(u)||u.order?.mode==='drive')continue;
  const key=[u.side,u.x.toFixed(6),u.y.toFixed(6)].join('/');
  if(!positions.has(key))positions.set(key,[]);
  positions.get(key).push(u);
 }
 for(const group of positions.values()){
  if(group.length<2)continue;
  const [lead,...joined]=group;
  const parts=group.flatMap(u=>u.roster??[{...roster(u)[0],range:u.range,fireInterval:u.fireInterval,cool:u.cool}]);
  const maxHp=parts.reduce((total,gun)=>total+gun.maxHp,0);
  const organization=group.reduce((total,u)=>total+organizationAt(s,u)*(u.maxHp??craft[u.type][2]),0)/maxHp;
  Object.assign(lead,{roster:parts,maxHp,hp:group.reduce((total,u)=>total+u.hp,0),
   attack:parts.reduce((total,gun)=>total+gun.attack,0)});
  setOrganization(s,lead,organization);
  s.assets=s.assets.filter(u=>!joined.includes(u));
  reportFormation(s,lead,parts.length+' guns formed an artillery stack.');
 }
}
function drivePace(s,u,r){
 return r.length*1000/driveProfile(s,u,r).total;
}
function driveProfile(s,u,r){
 const speed=artilleryType(u.type)?Math.min(...artilleryBatteries(u).map(gun=>driveSpeed(gun,r))):driveSpeed(u,r);
 return roadProfile(s,r,r.length*1000/speed);
}
function issueMission(s,u,mode,p,point){
 if(!u||!campaignAllows(u.type)||!s.assets.includes(u)||u.hp<=0||s.result||movementLocked(u))return false;
 const radius=missionRadius(u),origin=rangeOrigin(u);
 if(['patrol','strike','fly','reposition'].includes(mode)){
    const aim=mode==='fly'?provinces[p]:point;
    if(!aim||!Number.isFinite(aim.x)||!Number.isFinite(aim.y)||gap(origin,aim)+(mode==='patrol'?18:0)>radius)return false;
 }
 if(mode==='patrol'&&u.type==='jet'){u.order={mode,x:point.x,y:point.y,phase:0};return true}
 if(mode==='reposition'&&u.type==='jet'){u.order={mode,x:point.x,y:point.y};return true}
 if(mode==='strike'&&u.type==='jet'){u.order={mode,x:point.x,y:point.y};return true}
 if(mode==='fly'&&u.type==='lift'){if(p==null||s.owners[p]!==u.side)return false;u.order={mode,p,...provinces[p]};return true}
 if(mode==='sail'&&craft[u.type][1]==='dock'){
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return false;
  const to=stations.reduce((best,q,i)=>gap(point,q)<gap(point,stations[best])?i:best,0);
  if(u.order||to===u.station)return false;
  const dir=(to-u.station+12)%12<=6?1:-1;u.order={mode,to,dir};return true;
 }
 if(mode==='drive'&&craft[u.type][1]==='works'&&p!=null){
  const plan=landMovePlan(s,u,p,true);
  return !!plan&&applyLandMove(s,u,plan,true);
 }
 return false;
}
function beginDriveLeg(s,u){
 const l=u.order.legs.shift();
 u.pos=l.a;
 u.edge={to:l.b,t:l.f,goal:l.g};
 delete u.fireHeading;
 setDriveCourse(s,u);
 positionDrive(s,u);
}
function driveRoadLevels(s,route){
 return roadPieces.get(route).map(piece=>roadPieceLevel(s,route,piece)).join('/');
}
function setDriveCourse(s,u){
 const e=u.edge,route=routeBetween(u.pos,e.to),profile=driveProfile(s,u,route);
 Object.assign(e,{route,origin:u.pos,profile,duration:profile.total,start:s.time,from:e.t,
    end:s.time+roadTimeBetween(profile,route,u.pos,e.t,e.goal),levels:driveRoadLevels(s,route)});
 delete e.frozen;
}
function refreshDriveProfiles(s){
 for(const u of s.assets){
  if(u.order?.mode==='drive'&&!u.fight&&u.edge.levels!==driveRoadLevels(s,u.edge.route))setDriveCourse(s,u);
 }
}
function positionDrive(s,u){
 const e=u.edge;
 e.t=fraction(s,e);
 const point=sampleRoute(e.route,u.pos,e.t);
 u.x=point.x;u.y=point.y;
 const angle=point.angle+(e.goal<e.from?Math.PI:0);
 u.heading=Math.atan2(Math.sin(angle)*.51,Math.cos(angle))*180/Math.PI;
}
function driveArrivals(s){
 for(const u of s.assets){
  if(u.order?.mode!=='drive'||u.edge.end>s.time)continue;
  if(u.order.legs.length)beginDriveLeg(s,u);
  else{stopSupport(u);if(u.retreating)finishWithdrawal(s,u)}
 }
}
function stopSupport(u){
 const e=u.edge;
 if(e?.t===0||e?.t===1){
  if(e.t===1)u.pos=e.to;
  delete u.edge;
 }
 u.order=null;
}
function canLoadCargo(s,u,target){
 if(!u||!target||!s.assets.includes(u)||u.edge||target.edge||u.order||u.cargo||movementLocked(target)||target.side!==u.side||target.pos!==u.pos)return false;
 if(u.type==='lift'&&target.type==='gun')return !target.roster&&target.order?.mode!=='drive'&&s.assets.includes(target);
 return ['carrier','lift'].includes(u.type)&&s.units.includes(target)&&!target.tanks&&!target.fight&&!s.orders[target.id]&&target.infantry<=4;
}
function cargoCandidates(s,u){
 if(u.side||!['carrier','lift'].includes(u.type)||u.order||u.cargo)return [];
 return [...s.units,...s.assets].filter(v=>canLoadCargo(s,u,v));
}
function loadCargo(s,u,target){
 if(!canLoadCargo(s,u,target))return false;
 const artillery=target.type==='gun';
 if(artillery){s.assets=s.assets.filter(v=>v!==target);target.order=null}else s.units=s.units.filter(v=>v!==target);
 u.cargo=target;return true;
}
function unloadCargo(s,u){
 if(!u.cargo||u.edge||u.order||s.owners[u.pos]!==u.side||s.fights.some(f=>f.province===u.pos))return false;
 const v=u.cargo;u.cargo=null;v.pos=u.pos;
 if(v.type==='gun'){Object.assign(v,{x:provinces[u.pos].x,y:provinces[u.pos].y});s.assets.push(v)}
 else{s.units.push(v);stackAt(s,u.pos)}return true;
}
function steer(u,pt,step){
 const dist=gap(u,pt),k=dist?Math.min(1,step/dist):1;
 if(dist>.01)u.heading=Math.atan2(pt.y-u.y,pt.x-u.x)*180/Math.PI;
 u.x+=(pt.x-u.x)*k;u.y+=(pt.y-u.y)*k;return k===1;
}
function supportGroundPosition(s,u){
 return groundPosition(s,u);
}
function supportTarget(s,side,source,aim,targets,range,reach=Infinity){
 const point=u=>supportGroundPosition(s,u);
 return targets.filter(u=>u.side!==side&&gap(aim,point(u))<=range&&gap(source,point(u))<=reach)
    .sort((a,b)=>gap(source,point(a))-gap(source,point(b)))[0];
}
function applySupportDamage(s,damage){
 if(!damage.size)return;
 for(const [u,d] of damage)u.hp=Math.max(0,u.hp-d);
 for(const u of [...s.assets,...s.units])if(!u.hp){
  reportFormation(s,u,combatName(u)+' lost.');delete s.orders[u.id];delete u.withdrawal;
 }
 s.assets=s.assets.filter(u=>u.hp);
 s.units=s.units.filter(u=>u.hp);
}
function resolveArtilleryLandings(s){
 const ready=s.battlefield.shells.filter(shot=>shot.landsAt<=s.time);
 if(!ready.length)return;
 s.battlefield.shells=s.battlefield.shells.filter(shot=>shot.landsAt>s.time);
 const targets=[...s.units,...s.assets.filter(v=>craft[v.type][1]==='works')],damage=new Map();
 for(const shot of ready){
    const {side,position,reach,attack}=shot.launch;
    const intended=targets.find(u=>u.id===shot.launch.target);
    const target=intended&&supportTarget(s,side,position,shot.impact,[intended],36,reach)||
        supportTarget(s,side,position,shot.impact,targets,36,reach);
    shot.result={target:target?.id??null,damage:target?attack:0};
    if(target)damage.set(target,(damage.get(target)||0)+attack);
    markBattlefield(s.battlefield,shot.impact,shot.surface,shot.kind,shot.id);
 }
 applySupportDamage(s,damage);
}
function fireArtillery(s,u,targets){
 for(const gun of artilleryBatteries(u)){
  if(gun.cool>s.time||fittedArtilleryFamily(gun)==='none'||gun.attack===0)continue;
  const reach=missionRadius(gun),target=supportTarget(s,u.side,u,u,targets,reach);
  if(!target)continue;
  const aim=groundPosition(s,target),attack=gun.attack??craft[gun.type][3];
  const launch={side:u.side,target:target.id,position:{x:u.x,y:u.y},reach,attack};
  const shot=supportLandShot(s,u,aim,aim,{target:null,damage:0},launch,gun);
  if(!shot)continue;
  gun.cool=s.time+gunInterval(gun);
  if(u.order?.mode!=='drive'&&!u.roster)u.fireHeading=shot.aim;
  u.shot={x:shot.muzzle.x,y:shot.muzzle.y,tx:aim.x,ty:aim.y,time:s.time,landsAt:shot.landsAt};
 }
}
function lightSupportShot(s,u,ground,damage){
 const part=roster(u)[0],weapon=vehicleWeapon(part);
 if(!weapon||u.cool>s.time)return;
 const power=target=>averageAttack([part],{},roster(target),false);
 const target=supportTarget(s,u.side,u,u,ground.filter(v=>v.side!==u.side&&power(v)>0),weapon.range);
 if(!target)return;
 const parts=roster(target),protection=parts.reduce((sum,member)=>sum+partProtection(member),0)/parts.length;
 const attack=power(target)*formationAttackFactor(s,u);
 const amount=combatDamage(attackPressure(attack,protection));
 u.cool=s.time+weapon.interval;
 damage.set(target,(damage.get(target)||0)+amount);
 const aim=groundPosition(s,target);
 supportLandShot(s,u,aim,aim,{target:target.id,damage:amount});
}
function supportTick(s){
 stackArtillery(s);
 const ground=groundForces(s);
 const spotted=[];
 const damage=new Map();
 function shoot(u,targets,range){
  if(u.cool>s.time)return;
  const t=supportTarget(s,u.side,u,u,targets,range);
  if(t){
   const amount=u.attack??craft[u.type][3];
   damage.set(t,(damage.get(t)||0)+amount);
   u.cool=s.time+gunInterval(u);
   return {target:t.id,damage:amount,position:supportGroundPosition(s,t)};
  }
 }
 for(const u of s.assets){
  if(artilleryType(u.type)){
   if(!u.fight&&!u.withdrawal){
    if(!spotted[u.side]){
     const {visible}=visionFor(s,u.side);
     spotted[u.side]=ground.filter(target=>target.side!==u.side&&visible.has(target.id));
    }
    fireArtillery(s,u,spotted[u.side]);
   }
   continue;
  }
  if(movementLocked(u))continue;
  const o=u.order,step=craft[u.type][4]*balance.supportMs/1000;
  if(o?.mode==='sail'){
   if(u.station===o.to)u.order=null;
   else{const n=(u.station+o.dir+12)%12;if(steer(u,stations[n],step))u.station=n}
  }else if(o?.mode==='reposition'){if(steer(u,o,step))u.order=null;
  }else if(o?.mode==='fly'){
   if(steer(u,o,step)){u.pos=o.p;u.order=null}
  }else if(o?.mode==='patrol'){
   const radius=18,pt={x:o.x+radius*Math.cos(o.phase),y:o.y+radius*Math.sin(o.phase)};
   if(steer(u,pt,step))o.phase+=step/radius;
   shoot(u,s.assets.filter(v=>craft[v.type][1]==='airfield'),52);
  }else if(o?.mode==='strike'&&steer(u,o,step)&&u.cool<=s.time){
   shoot(u,[...s.units,...s.assets.filter(v=>craft[v.type][1]==='works')],38);u.order=null;
  }
  if(craft[u.type][1]==='dock')shoot(u,s.assets.filter(v=>craft[v.type][1]==='dock'),u.type==='sub'?44:55);
  if(lightSupportVehicle(u))lightSupportShot(s,u,ground,damage);
 }
 applySupportDamage(s,damage);
}
function assetEffects(s){
 const selected=s.assets.find(v=>v.id===activeAsset);
 const origin=selected&&!movementLocked(selected)&&rangeOrigin(selected);
 if(!origin)return '';
 const ranges=[...new Set(artilleryType(selected.type)?artilleryBatteries(selected).map(missionRadius):[missionRadius(selected)])];
 return ranges.filter(r=>r>0).map(r=>svg('circle',{cx:origin.x,cy:origin.y,r,fill:'#ffffff','fill-opacity':.035,stroke:'white','stroke-width':1.5,'stroke-dasharray':'6 3','pointer-events':'none'})).join('');
}
function assetPose(u){
 const facility=craft[u.type][1],aircraft=facility==='airfield';
 let dx=0,dy=0;
 if(aircraft){
    dx=u.order?0:u.type==='jet'?-23:25;
    dy=u.order?-7:-23;
 }
 return {x:u.x+dx,y:u.y+dy,scale:1};
}
function assetHeading(u){
 const yaw=u.heading*Math.PI/180;
 const heading=landAsset(u)?Math.atan2(Math.sin(yaw)/.51,Math.cos(yaw)):yaw+.5;
 return u.fireHeading??heading;
}
function assetFigure(u,parts,layout){
 const sprite=layout.map(({x,y,figureSize:size},i)=>svg('image',{href:modelImage(parts[i],assetHeading(u),0),
  x:x-size*modelAnchor.x,y:y-size*modelAnchor.y,width:size,height:size,style:'image-rendering:pixelated'})).join('');
 const ring=craft[u.type][1]==='works'?'':svg('ellipse',{class:'selection-ring',cx:0,cy:0,rx:15,ry:5.5,fill:'none',stroke:'#fff4a0','stroke-width':1.6});
 const halfSpan=(Math.min(4,parts.length)-1)*10;
 return svg('g',{'data-asset':u.id,role:'button',tabindex:0,'aria-label':u.name||craft[u.type][0],class:'counter',transform:transformPose(assetPose(u))},
     svg('title',{},craft[u.type][0])+ring+sprite+svg('ellipse',{class:'counter-hit',cx:halfSpan,cy:-6,rx:halfSpan+(landAsset(u)?7:13),ry:14,fill:'transparent'}));
}
