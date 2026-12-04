'use strict';
function selectAsset(id){if(!state.assets.some(u=>u.id===id&&campaignAllows(u.type)))return;groupSelection.clear();clearMovePreview();groundMode=null;selected=null;inspected=null;notice='';activeAsset=id;missionMode=null;render()}
function assetCommands(actions,u){
 if(!campaignAllows(u.type))return;
 const modes={jet:[['reposition','Move'],['patrol','Patrol'],['strike','Strike']],lift:[['fly','Fly']],
 cutter:[['sail','Sail']],sub:[['sail','Sail']],
 scout:[['drive','Move']],carrier:[['drive','Move']]};
 if(!u.side){
  if(!movementLocked(u)&&u.order?.mode==='drive')button(actions,'stopSupport','Stop',()=>{stopSupport(u);clearMovePreview();missionMode=null;notice='Holding position.';render()});
  if(u.type==='gun'&&!u.roster&&!u.gunFamily&&!movementLocked(u)&&u.order?.mode!=='drive'){
   button(actions,'barrel','Fit '+(u.longGun?'short':'long')+' gun',()=>{u.longGun=!u.longGun;notice=u.longGun?'Long gun: greater reach, slower volleys.':'Short gun: faster volleys.';render()});
  }
  const commands=artilleryType(u.type)?[['drive',u.type==='gun'?'Tow':'Move']]:modes[u.type];
  for(const [mode,label] of commands){
   const b=button(actions,'mission-'+mode,label,()=>{clearMovePreview();missionMode=mode;notice='';render()});
   b.setAttribute('aria-pressed',String(missionMode===mode));
   b.disabled=movementLocked(u)||mode==='sail'&&u.order?.mode==='sail';
   if(mode==='drive'&&u.type==='gun')b.title='Tow using the attached crew.';
   else b.title=movementLocked(u)?'Formation is locked in place':b.disabled?'Available when stationary':'';
  }
  if(['lift','carrier'].includes(u.type)&&!u.order){
   if(u.cargo)button(actions,'unload','Unload cargo',()=>{notice=unloadCargo(state,u)?'Unloaded.':'Unload in a secure friendly province.';render()});
   else for(const v of cargoCandidates(state,u))
    button(actions,'load-'+v.id,'Load '+(v.name||craft[v.type][0]),()=>{notice=loadCargo(state,u,v)?'Cargo loaded.':'Cargo must be stationary and at this province.';render()});
  }
 }

}
