'use strict';
// Road construction one connection at a time: from province A the player picks a neighbour B joined by a unit path,
// previews the road along that path with its cost, then confirms or cancels. The job itself is a normal 'roads' work
// order at A targeting that route (engine.js startWork), so the existing construction rules, prices and duplicate
// checks (roadBlock) apply from either end.
let roadPick=null; // {from, key} while choosing; key is the chosen route's roadKey or null
function roadPickTargets(p){return roadTargets(p).filter(r=>!roadBlock(state,p,roadKey(r)))}
function beginRoadPick(p){
    groundMode=null;missionMode=null;endMovePreview();
    roadPick={from:p,key:null};
    if(el('commandWindow').open)el('commandWindow').close();
    notice='Choose a highlighted neighbouring province to build a road to.';
    render();
}
function endRoadPick(message=''){roadPick=null;notice=message;render()}
// Map click while choosing: a highlighted neighbour previews that road; anything else keeps the choice open.
function pickRoadTarget(p){
    const route=p===null?null:roadPickTargets(roadPick.from).find(r=>roadOther(r,roadPick.from)===p);
    if(route){roadPick.key=roadKey(route);notice=''}
    else notice='Choose a highlighted neighbouring province joined to '+names[roadPick.from]+' by a unit path.';
    render();
    if(route)el(el('commitRoad').getAttribute('aria-disabled')==='true'?'cancelRoad':'commitRoad').focus({preventScroll:true});
}
function refreshRoadPick(){
    if(roadPick&&(state.result||state.owners[roadPick.from]!==0||roadProjectBlock(state,roadPick.from)))roadPick=null;
    const eligible=new Set(roadPick?roadPickTargets(roadPick.from).map(r=>roadOther(r,roadPick.from)):[]);
    const chosen=roadPick?.key?routeByKey.get(roadPick.key):null;
    [...el('terrainLayer').children].forEach((node,i)=>{
        node.classList.toggle('road-eligible',eligible.has(i));
        node.classList.toggle('road-origin',roadPick?.from===i);
        node.classList.toggle('road-chosen',!!chosen&&roadOther(chosen,roadPick.from)===i);
    });
    el('map').classList.toggle('aiming-road',!!roadPick||el('map').classList.contains('aiming-road'));
    setLayer('roadPreview',chosen?svg('path',{d:pathData(chosen.pts),class:'road-preview-casing'})+svg('path',{d:pathData(chosen.pts),class:'road-preview'}):'');
    const panel=el('roadConfirm');
    panel.hidden=!chosen;
    if(!chosen)return;
    const from=roadPick.from,to=roadOther(chosen,from),level=roadLevel(state,chosen),quote=workQuote(state,from,'roads',null,roadPick.key);
    setText(el('roadDetails'),names[from]+' – '+names[to]+' · '+(level?'Improve the road: +'+Math.round(level*balance.roadBonus*100)+
        '% travel speed on it':'Build a road on the unit path: road speed for every unit')+' · '+duration(quote.seconds*1000));
    showPrice(el('roadPrice'),quote.price);
    const lock=workBlock(from,'roads',null,roadPick.key);
    setText(el('roadLock'),lock);el('roadLock').hidden=!lock;
    setAttr(el('commitRoad'),'aria-disabled',!!lock);
}
function initRoadPick(){
    el('commitRoad').onclick=()=>{
        sync();
        if(!roadPick?.key)return;
        const {from,key}=roadPick;
        if(workBlock(from,'roads',null,key)||!startWork(state,from,'roads',0,null,key))return render();
        endRoadPick(workName(state.sites[from].job)+' started.');
    };
    el('cancelRoad').onclick=()=>endRoadPick();
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&roadPick&&!document.querySelector('dialog:modal')){e.preventDefault();endRoadPick()}
    });
}
