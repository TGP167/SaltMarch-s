'use strict';
// Game time per real time. Normal (4320) is the pace balance.js is tuned for: one game day per 20 real seconds.
let gameSpeed=4320,mapFrame=0;
let state=fresh(),selected=null,notice='',paused=false;
let activeAsset=null,missionMode=null,inspected=null;
const groupSelection=new Set();
let lastTime=performance.now(),visible=!document.hidden,worldDirty=true;
const el=id=>document.getElementById(id);
function setText(node,value){
    value=String(value);
    if(node.textContent!==value)node.textContent=value;
}
// A simulation span shown in game time: "45m", "6h 05m" or "2d 3h 05m". Minutes are always shown, so a countdown
// visibly runs faster at a higher speed even when it is days long.
function duration(ms){
    const minutes=Math.max(0,Math.ceil(gameMs(ms)/60000-1e-9)),d=Math.floor(minutes/1440),h=Math.floor(minutes%1440/60),m=minutes%60;
    const mm=String(m).padStart(2,'0')+'m';
    return d?d+'d '+h+'h '+mm:h?h+'h '+mm:m+'m';
}
const heldPointers=new Set();
document.addEventListener('pointerdown',e=>heldPointers.add(e.pointerId),true);
for(const event of ['pointerup','pointercancel'])
    window.addEventListener(event,e=>heldPointers.delete(e.pointerId),true);
window.addEventListener('blur',()=>heldPointers.clear());

function sync(){
    const now=performance.now(),delta=now-lastTime;
    lastTime=now;
    if(visible&&!paused&&!state.result&&tick(state,state.time+simMsForGame(delta*gameSpeed)))worldDirty=true;
}
document.addEventListener('visibilitychange',()=>{
    sync();
    visible=!document.hidden;
});
function choose(id){
    clearMovePreview();
    groupSelection.clear();
    groundMode=null;activeAsset=null;missionMode=null;inspected=null;selected=id;notice='';render();
}
function inspect(i){
    clearMovePreview();
    groupSelection.clear();
    groundMode=null;activeAsset=null;missionMode=null;selected=null;notice='';inspected=i;render();
}
function formationSelected(id){return selected===id||activeAsset===id||groupSelection.has(id)}
function selectedLandArmies(){
    return groundForces(state).filter(u=>!u.side&&u.hp>0&&formationSelected(u.id));
}
function setArmySelection(armies){
    clearMovePreview();
    groundMode=missionMode=inspected=selected=activeAsset=null;
    notice='';groupSelection.clear();
    if(armies.length===1){
        if(state.assets.includes(armies[0]))activeAsset=armies[0].id;
        else selected=armies[0].id;
    }else for(const unit of armies)groupSelection.add(unit.id);
}
function mapClick(e){
    sync();if(state.result)return;
    const tag=e.target.closest('[data-tag-id]')?.dataset;
    let icon=tag?.tagKind==='asset'?assetNodes.get(tag.tagId)?.node:e.target.closest('[data-asset]');
    let figure=tag?.tagKind==='ground'?groundNodes.get(tag.tagId)?.node:e.target.closest('[data-u]');
    if(icon||figure){
        const {visible}=visionFor(state,0);
        if(icon&&!visible.has(icon.dataset.asset))icon=null;
        if(figure&&!visible.has(figure.dataset.u))figure=null;
    }
    if(e.shiftKey){
        const id=figure?.dataset.u||icon?.dataset.asset;
        const unit=groundForces(state).find(u=>u.id===id&&!u.side);
        if(unit){
            const armies=selectedLandArmies();
            setArmySelection(armies.includes(unit)?armies.filter(u=>u!==unit):[...armies,unit]);
            render();
        }
        return;
    }
    const city=clickedCity(e.target);
    const mapPoint=e.type==='keydown'?null:new DOMPoint(e.clientX,e.clientY).matrixTransform(el('map').getScreenCTM().inverse());
    const province=e.target.closest('[data-p]')||(mapPoint&&document.elementsFromPoint(e.clientX,e.clientY).find(node=>node.hasAttribute('data-p')));

    if(roadPick){pickRoadTarget(city??(province?Number(province.dataset.p):null));return}
    const mover=moveOrder();
    if(mover){
        const explicit=city??(!mapPoint&&province?Number(province.dataset.p):null);
        const dest=standingFormationAt(e)??(mapPoint?aimAtRoad(mapPoint):null)??explicit;
        const pinned=dest!==null&&pinMove(dest);
        notice=pinned?'':mover.withdraw?'Choose a reachable road or junction on friendly ground.':'Choose a reachable road, trail or junction.';
        render();
        if(pinned)el(el('commitMove').disabled?'cancelMove':'commitMove').focus({preventScroll:true});
        return;
    }
    if(missionMode&&activeAsset&&isAircraft(state.assets.find(v=>v.id===activeAsset))){
        // Aircraft targets are previewed with range, ETA and fuel in the panel, and launched from there.
        const asset=state.assets.find(v=>v.id===activeAsset);
        const unit=figure&&state.units.find(v=>v.id===figure.dataset.u);
        const other=icon&&state.assets.find(v=>v.id===icon.dataset.asset&&v!==asset&&landAsset(v));
        const p=city??(unit?unit.pos:other?other.pos:province?Number(province.dataset.p):null);
        const point=unit?unitPosition(state,unit):other?{x:other.x,y:other.y}:mapPoint||(p!=null?provinces[p]:null);
        if(missionMode==='patrol'){
            // Each click adds a patrol point, up to four.
            const points=airPending?.id===asset.id&&airPending.mode==='patrol'?airPending.target.points||[]:[];
            if(points.length>=4)notice='A patrol has at most 4 points.';
            else if(point)pickAirTarget(asset,'patrol',{points:[...points,{x:point.x,y:point.y}]});
        }else pickAirTarget(asset,missionMode,{p,point});
        render();return;
    }
    if(missionMode&&activeAsset){
        const pt=mapPoint;
        const unit=figure&&state.units.find(v=>v.id===figure.dataset.u);
        const other=icon&&state.assets.find(v=>v.id===icon.dataset.asset);
        const asset=state.assets.find(v=>v.id===activeAsset);
        const p=city??(unit?unit.pos:other&&other!==asset?other.pos:province?Number(province.dataset.p):null);
        const point=pt||(p!=null?provinces[p]:other);
        if(point&&issueMission(state,asset,missionMode,p,point)){missionMode=null;notice='Order issued.'}
        else notice=missionPrompts[missionMode];
        render();return;
    }
    if(groundMode&&selected){
        const u=state.units.find(v=>v.id===selected);
        const v=figure?state.units.find(w=>w.id===figure.dataset.u):icon&&state.assets.find(w=>w.id===icon.dataset.asset&&landAsset(w));
        let dest=city??(v?v.pos:province?Number(province.dataset.p):null);
        if(groundMode==='attack'&&(!v&&state.owners[dest]!==1||v&&!v.side)){notice='Pick an enemy unit or enemy province.';render();return}
        if(v&&state.orders[v.id]){
            const r=state.orders[v.id];dest={a:v.pos,b:r.to,t:fraction(state,r)};
        }
        if(v?.edge)dest={a:v.pos,b:v.edge.to,t:v.edge.t};
        if(dest!==null&&navigate(state,u,dest,groundMode)){groundMode=null;notice='Order issued.'}
        else notice='Choose a different reachable destination.';
        render();return;
    }
    if(icon)selectAsset(icon.dataset.asset);
    else if(figure)choose(figure.dataset.u);
    else if(city!==null||province)inspect(city??Number(province.dataset.p));
}
el('map').onclick=mapClick;
el('map').onkeydown=e=>{if(!e.repeat&&['Enter',' '].includes(e.key)){e.preventDefault();mapClick(e)}};
function button(parent,id,label,action){
    const b=document.createElement('button');b.id=id;b.textContent=label;
    b.onclick=()=>{sync();if(!state.result)action()};parent.append(b);return b;
}

function splitDialog(u){
    const list=el('splitList');list.replaceChildren();el('splitNote').textContent='';
    for(const p of roster(u)){
        const label=document.createElement('label'),box=document.createElement('input');
        box.type='checkbox';box.value=p.id;
        label.append(box,document.createTextNode(p.name+' · '+p.type));list.append(label);
    }
    el('doSplit').onclick=()=>{
        sync();
        const ids=[...list.querySelectorAll(':checked')].map(b=>b.value);
        const group=splitArmy(state,u,ids);
        if(group){el('splitDialog').close();state.assets.includes(group)?selectAsset(group.id):choose(group.id)}
        else setText(el('splitNote'),'Select members for both groups. Both groups must be stationary and out of combat.');
    };
    el('splitDialog').showModal();
}
el('locateSelection').onclick=locateSelection;
el('cancelSplit').onclick=()=>el('splitDialog').close();

let controlsKey='';
const missionPrompts={
    drive:'Pick a different province or point on a road.',
    sail:'Pick a different coastal station while the ship is idle.',
    fly:'Pick a friendly province inside the flight radius.',
    reposition:'Pick a point inside the flight radius.',
    patrol:'Pick up to 4 points inside the flight radius to patrol in a loop.',
    bombard:'Pick a point inside the gun range to bombard.',
    strike:'Pick an enemy stack or a point inside the flight radius.',
    bomb:'Pick an enemy city inside the flight radius.',
    rebase:'Pick a friendly city with an airfield inside the flight radius.',
    airlift:'Pick a friendly city with an airfield inside the flight radius.',
    withdraw:'Pick a retreat destination on friendly ground.'
};
function selectedMapAsset(){
    return activeAsset&&state.assets.find(v=>v.id===activeAsset||v.roster?.some(gun=>gun.id===activeAsset));
}
function refreshControls(vision){
    if(groupSelection.size){
        const armies=selectedLandArmies();
        if(armies.length<2)setArmySelection(armies);
        else for(const id of groupSelection)if(!armies.some(u=>u.id===id))groupSelection.delete(id);
    }
    const u=state.units.find(v=>v.id===selected),asset=selectedMapAsset();
    if(asset)activeAsset=asset.id;
    if(!u){selected=null;if(!groupSelection.size)groundMode=null}
    if(!asset){activeAsset=null;missionMode=null}
    const cargo=asset&&cargoCandidates(state,asset).map(v=>v.id);
    const r=u&&state.orders[u.id];
    const formation=u||asset;
    const combatControls=formation&&[!!formation.withdrawal,!!formation.retreating,
        formation.focusTarget,withdrawalTargets(state,formation).map(v=>v.id)];
    const group=groupSelection.size?selectedLandArmies():[];
    const key=JSON.stringify([state.result,inspected,groundMode,missionMode,group.map(u=>[u.id,moveBlock(u)]),
        inspected!==null&&[state.owners[inspected],...Object.keys(facilityNames).map(k=>!!state.sites[inspected][k])],
        u?.id,u?.fight,u?.side,r?!!r.held:null,u&&u.hp>=2,u&&roster(u).length,
        combatControls,asset?.id,asset?.fight,asset?.roster?.length,asset?.order?.mode,asset?.longGun,asset?.cargo?.id,cargo,
        !!asset?.holdFire,!!asset?.bombard,!!asset?.autoIntercept,asset?.flight?.mission]);
    if(key!==controlsKey&&!heldPointers.size){
        syncSelectionCommands(u,asset,group);
        controlsKey=key;
    }
    updateSelection(u,asset,vision,group);
    refreshAirPanel(asset);
    el('pause').disabled=!!state.result;
    setText(el('pause'),paused?'Resume':'Pause');
    if(el('commandWindow').open)refreshCommandWindow();
    const info=el('infoWindow');
    if(info.open&&info.provinceId!=null)updateProvinceInfo(info.provinceId,vision);
    if(el('lab').open)showLab();

}
function render(){
    worldDirty=true;
    refresh();
}
function loseSightOfSelection(vision){
    const dialog=el('infoWindow');
    if(dialog.open&&dialog.enemyId&&!vision.visible.has(dialog.enemyId)){
        dialog.close();el('infoBody').replaceChildren();
    }
    const unit=state.units.find(u=>u.id===selected)||selectedMapAsset();
    if(!unit?.side||vision.visible.has(unit.id))return false;
    selected=activeAsset=groundMode=missionMode=null;
    notice='';clearMovePreview();el('selectionPanel').hidden=true;
    return true;
}
function refresh(vision=visionFor(state,0)){
    loseSightOfSelection(vision);
    if(worldDirty){drawMap(state);worldDirty=false}
    refreshControls(vision);
    updateLive(vision);
}
function drawFrame(vision){
    const frames=battlefieldFrames(state);
    updateMapPoses(state,frames,vision);
    drawBattleEffects(state,frames,vision);
}
function updateLive(vision){
    drawFrame(vision);
    refreshMovePreview();
    refreshRoadPick();
    refreshResources();
    setLayer('supportGuides',assetEffects(state));
    requestMapFrame();
    setText(el('day'),clockText(state)+(paused?' · Paused':''));
    // The selector always shows the speed in effect, even if the browser restored an old choice into it.
    if(el('gameSpeed').value!==String(gameSpeed))el('gameSpeed').value=String(gameSpeed);
    setText(el('holds'),'Tidewatch '+state.holds[0]+'/2 · Cinder Pact '+state.holds[1]+'/2');
}
el('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{el('fullscreen').title='Use F11 to enter fullscreen'}
};
const gameSpeeds=[2160,4320,8640];
// Progress already earned is kept: sync() settles the time at the old speed before the new one applies.
// While paused the choice is kept and applies on resume.
el('gameSpeed').oninput=el('gameSpeed').onchange=()=>{
    const speed=Number(el('gameSpeed').value);
    if(!gameSpeeds.includes(speed)||speed===gameSpeed)return;
    sync();gameSpeed=speed;render();
};
el('pause').onclick=()=>{sync();if(!state.result)paused=!paused;render()};
// Restart and Load both replace the campaign and clear everything the session kept about the old one.
function resetSession(next){
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    management=null;roadPick=null;
    resetClassEditor();
    clearResourceView();
    endMovePreview();
    // A loaded campaign resumes at its saved speed and pause state; a new one, or a save from the old 1x-24x
    // speeds, starts at Normal.
    const clock=next.savedClock;delete next.savedClock;
    gameSpeed=gameSpeeds.includes(clock?.speed)?clock.speed:4320;el('gameSpeed').value=String(gameSpeed);
    state=next;worldDirty=true;paused=!!clock?.paused;lastTime=performance.now();choose(null);
}
el('restart').onclick=()=>resetSession(fresh());
for(const section of document.querySelectorAll('[data-campaign-branch]'))section.hidden=!campaignBranches[section.dataset.campaignBranch];
el('guide').onclick=()=>el('manual').showModal();
el('close').onclick=()=>el('manual').close();
initMovePreview();initRoadPick();initAirPanel();
initResources();
render();

setInterval(()=>{
    if(!visible)return;
    sync();
    refresh();
},150);


// Interpolate live routes and effects between the normal campaign refreshes.
// Both refresh paths share sync(), so neither can advance a volley twice.
function requestMapFrame(){
    if(mapFrame||!visible||paused||state.result)return;
    const tail=state.battlefield.shots.at(-1);
    const lead=simMsForGame(200*gameSpeed);
    const firing=state.battlefield.shells.length||state.fights.some(f=>f.next-state.time<=lead);
    const moving=state.units.some(u=>state.orders[u.id]&&!state.orders[u.id].held&&!u.fight)||
        state.assets.some(u=>u.order?.mode==='drive'&&!u.fight||u.flight);
    if(!moving&&!firing&&(!tail||effectAge(state,tail.time)-shotFlight(tail)>=battleEffectLifetime))return;
    mapFrame=requestAnimationFrame(()=>{
        mapFrame=0;
        if(!visible||paused||state.result)return;
        sync();
        const vision=visionFor(state,0);
        if(worldDirty||loseSightOfSelection(vision))refresh(vision);else{
            drawFrame(vision);
            requestMapFrame();
        }
    });
}
