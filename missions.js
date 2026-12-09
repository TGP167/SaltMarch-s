'use strict';
function selectAsset(id){if(!state.assets.some(u=>u.id===id&&campaignAllows(u.type)))return;groupSelection.clear();clearMovePreview();groundMode=null;selected=null;inspected=null;notice='';activeAsset=id;missionMode=null;render()}
function assetCommands(actions,u){
 if(!campaignAllows(u.type))return;
 const modes={cutter:[['sail','Sail']],sub:[['sail','Sail']],
 scout:[['drive','Move']],carrier:[['drive','Move']],truck:[['drive','Move']],hauler:[['drive','Move']]};
 if(!u.side){
  if(!movementLocked(u)&&u.order?.mode==='drive')button(actions,'stopSupport','Stop',()=>{stopSupport(u);clearMovePreview();missionMode=null;notice='Holding position.';render()});
  if(u.type==='gun'&&!u.roster&&!u.gunFamily&&!movementLocked(u)&&u.order?.mode!=='drive'){
   button(actions,'barrel','Fit '+(u.longGun?'short':'long')+' gun',()=>{u.longGun=!u.longGun;notice=u.longGun?'Long gun: greater reach, slower volleys.':'Short gun: faster volleys.';render()});
  }
  const commands=artilleryType(u.type)?[['drive',u.type==='gun'?'Tow':'Move']]:isAircraft(u)?airMissions[airSpec(u).role]:modes[u.type];
  for(const [mode,label] of commands){
   const b=button(actions,'mission-'+mode,label,()=>{clearMovePreview();missionMode=mode;airPending=null;notice='';render()});
   b.setAttribute('aria-pressed',String(missionMode===mode));
   b.disabled=movementLocked(u)||mode==='sail'&&u.order?.mode==='sail'||isAircraft(u)&&!!u.flight;
   if(mode==='drive'&&u.type==='gun')b.title='Tow using the attached crew.';
   else b.title=movementLocked(u)?'Formation is locked in place':b.disabled?'Available when stationary':'';
  }
  if(artilleryType(u.type)){
   const hold=button(actions,'fireAtWill','Fire at will: '+(u.holdFire?'Off':'On'),()=>{u.holdFire=!u.holdFire;if(!u.holdFire)delete u.holdFire;
    notice=u.holdFire?'Holding fire: the battery fires only on a bombardment order.':'Firing at will on spotted enemies in range.';render()});
   hold.setAttribute('aria-pressed',String(!u.holdFire));
   hold.title='Fire automatically on enemies in sight and in range';
   const b=button(actions,'mission-bombard','Bombard area',()=>{clearMovePreview();missionMode='bombard';notice='';render()});
   b.setAttribute('aria-pressed',String(missionMode==='bombard'));b.disabled=movementLocked(u);
   b.title='Shell a chosen point, seen or not';
   if(u.bombard)button(actions,'stopBombard','Stop bombardment',()=>{delete u.bombard;notice='Bombardment stopped.';render()});
  }
  if(isAircraft(u)&&u.flight&&u.flight.mission!=='return')
   button(actions,'recall','Return to base',()=>{returnHome(state,u);notice='Returning to base.';render()});
  if(isAircraft(u)&&airSpec(u).role==='interceptor'){
   const b=button(actions,'autoIntercept','Auto-intercept: '+(u.autoIntercept?'On':'Off'),()=>{u.autoIntercept=!u.autoIntercept;if(!u.autoIntercept)delete u.autoIntercept;
    notice=u.autoIntercept?'Takes off at enemy aircraft spotted inside its flight radius.':'Auto-intercept off.';render()});
   b.setAttribute('aria-pressed',String(!!u.autoIntercept));
   b.title='Take off automatically when any friendly unit spots an enemy aircraft in range';
  }
  if(troopCarrier(u)&&!u.order){
   if(u.cargo)button(actions,'unload','Unload cargo',()=>{notice=unloadCargo(state,u)?'Unloaded.':'Unload in a secure friendly province.';render()});
   else for(const v of cargoCandidates(state,u))
    button(actions,'load-'+v.id,'Load '+(v.name||craft[v.type][0]),()=>{notice=loadCargo(state,u,v)?'Cargo loaded.':'Cargo must be stationary and at this province.';render()});
  }
 }

}
