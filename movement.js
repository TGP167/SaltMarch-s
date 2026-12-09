'use strict';

let hoverDestination=null,pinnedDestination=null,moveFrame=0;
const moveRouteCache=new Map();

function moveBlock(unit){
    return unit.withdrawal?'Withdrawing':unit.fight?'Locked in close combat':unit.retreating?'Retreating':'';
}
function moveOrder(){
    if(state.result)return null;
    if(groupSelection.size&&groundMode==='move')return {units:selectedLandArmies(),group:true,withdraw:false};
    const withdraw=groundMode==='withdraw'||missionMode==='withdraw';
    const support=missionMode==='drive'||missionMode==='withdraw';
    const unit=support?state.assets.find(u=>u.id===activeAsset):
        groundMode==='move'||withdraw?state.units.find(u=>u.id===selected):null;
    return unit&&!unit.side&&(withdraw?canWithdraw(state,unit):!movementLocked(unit))?{units:[unit],withdraw,group:false}:null;
}
// Aiming at a visible formation that stands in a province (its figure or tag) targets that province, so a move onto it
// stacks there instead of stopping at whichever road point lies under the figure's art. Hit-tested by box because
// figures ignore the pointer while a move is being aimed.
function standingFormationAt(e){
    if(e.clientX===undefined)return null;
    const {visible}=visionFor(state,0);
    for(const unit of groundForces(state)){
        if(groundOrder(state,unit)||!visible.has(unit.id))continue;
        for(const node of document.querySelectorAll(`[data-u="${unit.id}"],[data-asset="${unit.id}"],[data-tag-id="${unit.id}"]`)){
            const r=node.getBoundingClientRect();
            if(r.width&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)return unit.pos;
        }
    }
    return null;
}
function aimAtRoad(point,scale=el('map').getScreenCTM()?.a||1){
    return roadPoint(point,Math.max(3,Math.min(15,10/scale)));
}
function currentMovePlans(dest){
    const mover=moveOrder();
    if(!mover||dest===null)return null;
    const roads=[...Object.entries(state.roadLevels).flat(),...state.sites.map(site=>site.roads||0)];
    const point=typeof dest==='number'?provinces[dest]:sampleRoute(routeBetween(dest.a,dest.b),dest.a,dest.t);
    const entries=mover.units.map(unit=>{
        const support=state.assets.includes(unit);
        const block=mover.withdraw?'':moveBlock(unit);
        if(block)return {unit,support,block};
        const key=JSON.stringify([roads,roster(unit).map(({type,speed,mud})=>[type,speed,mud])]);
        let entry=moveRouteCache.get(unit.id);
        if(entry?.key!==key){entry={key,paths:new Map()};moveRouteCache.set(unit.id,entry)}
        const plan=landMovePlan(state,unit,dest,support,entry.paths,mover.withdraw);
        const reason=plan?'':gap(groundPosition(state,unit),point)<1e-6?'Already at the destination':'No reachable route';
        return {unit,support,plan,block:reason};
    });
    return {...mover,entries};
}
function clearMovePreview(){
    hoverDestination=pinnedDestination=null;
    moveRouteCache.clear();
}
function pinMove(dest){
    const current=currentMovePlans(dest);
    if(!current||!current.group&&!current.entries.some(entry=>entry.plan))return false;
    pinnedDestination=dest;
    return true;
}
function endMovePreview(){
    clearMovePreview();
    if(groundMode==='move'||groundMode==='withdraw')groundMode=null;
    if(missionMode==='drive'||missionMode==='withdraw')missionMode=null;
}
function refreshMovePreview(){
    const panel=el('moveConfirm'),dest=pinnedDestination??hoverDestination;
    const current=currentMovePlans(dest),ready=current?.entries.filter(entry=>entry.plan)||[];
    if(!moveOrder()&&dest!==null)clearMovePreview();
    panel.hidden=pinnedDestination===null;
    el('commitMove').disabled=!ready.length;
    setText(el('moveConfirmTitle'),current?.withdraw?'Confirm withdrawal':'Confirm movement');
    setText(el('commitMove'),current?.withdraw?'Begin withdrawal':'Confirm');
    el('map').classList.toggle('aiming-road',!!moveOrder());
    const details=el('movePlanRows');
    details.hidden=!current?.group;
    if(!current||!ready.length&&!current.group){
        setText(el('moveDetails'),'No route from the current position.');
        setLayer('movePreview','');
        return;
    }
    const target=typeof dest==='number'?names[dest]:roadLabel(dest.a,dest.b)+' waypoint';
    if(current.group){
        setText(el('moveDetails'),target+' · '+ready.length+' of '+current.entries.length+' ready');
        const rows=current.entries.map(({unit,plan,block},i)=>[combatName(unit),plan?duration(plan.time):block,groupRouteColor(i)]);
        const key=JSON.stringify(rows);
        if(details.dataset.rows!==key){
            details.dataset.rows=key;
            details.replaceChildren(...rows.map(([name,value,color])=>{
                const row=makeNode('li'),swatch=makeNode('span','route-swatch');
                swatch.style.backgroundColor=color;
                row.append(swatch,makeNode('span','',name),makeNode('b','',value));
                return row;
            }));
        }
        const paths=current.entries.map(({unit,plan},i)=>plan?previewPaths(unit,plan,groupRouteColor(i),i):'').join('');
        const end=ready[0]?.plan.legs.at(-1);
        const point=end&&sampleRoute(routeBetween(end.a,end.b),end.a,end.g);
        setLayer('movePreview',paths+(point?svg('circle',{cx:point.x,cy:point.y,r:2.25,class:'preview-point'}):''));
        return;
    }
    const [{unit,support,plan}]=ready;
    const {withdraw}=current;
    const end=plan.legs.at(-1);
    const point=sampleRoute(routeBetween(end.a,end.b),end.a,end.g);
    const angle=point.angle+(end.g<end.f?Math.PI:0);
    const eta=duration(plan.time);
    if(pinnedDestination!==null)setText(el('moveDetails'),target+' · '+eta+
        (withdraw?' after '+duration(balance.closeCombat.withdrawMs)+' under fire':''));
    const paths=previewPaths(unit,plan);
    const parts=support&&!unit.roster?[unit]:visualRoster(unit);
    const ghost=figureLayout(parts).map(({x,y,figureSize},index)=>{
        const size=figureSize*.8;
        return svg('image',{href:modelImage(parts[index],angle,0),x:point.x+x*.8-size*modelAnchor.x,
            y:point.y+y*.8-size*modelAnchor.y,width:size,height:size,class:'preview-unit'});
    }).join('');
    const marker=svg('circle',{cx:point.x,cy:point.y,r:2.25,class:'preview-point'});
    const estimate=svg('text',{x:point.x+7,y:point.y+10,class:'preview-eta'},eta);
    setLayer('movePreview',paths+ghost+marker+estimate);
}
const groupRouteColors=['#a5d2e2','#eed08a','#a9d69a','#efa79c','#d4b9ed','#a4dfd4'];
function groupRouteColor(i){return groupRouteColors[i%groupRouteColors.length]}
function previewPaths(unit,plan,color,index=0){
    return plan.legs.map((leg,i)=>{
        const points=roadLegPoints(leg);
        if(i===0)points[0]=groundPosition(state,unit);
        const d=color?points.map(({x,y},j)=>(j?'L':'M')+x+' '+y).join(' '):pathData(points);
        return svg('path',{d,class:'preview-track','data-preview-unit':unit.id,
            ...(color?{style:`stroke:${color};stroke-dashoffset:${index*2}`}:{})});
    }).join('');
}
function initMovePreview(){
    const map=el('map');
    map.addEventListener('pointermove',e=>{
        if(!moveOrder()||pinnedDestination!==null)return;
        if(moveFrame)cancelAnimationFrame(moveFrame);
        moveFrame=requestAnimationFrame(()=>{
            moveFrame=0;
            const view=map.getScreenCTM();
            const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(view.inverse());
            hoverDestination=e.buttons?null:standingFormationAt(e)??aimAtRoad(pt,view.a)??clickedCity(e.target);
            refreshMovePreview();
        });
    });
    map.addEventListener('pointerleave',()=>{
        if(moveFrame){cancelAnimationFrame(moveFrame);moveFrame=0}
        hoverDestination=null;
        refreshMovePreview();
    });
    el('commitMove').onclick=()=>{
        sync();
        const current=currentMovePlans(pinnedDestination);
        if(!current)return refreshMovePreview();
        const objections=[],ordered=[];
        for(const {unit,plan,support,block} of current.entries){
            if(!plan){objections.push(combatName(unit)+' · '+block);continue}
            if(current.withdraw)orderWithdrawal(state,unit,plan);
            else applyLandMove(state,unit,plan,support,'move',current.group);
            ordered.push(unit);
        }
        if(!ordered.length)return refreshMovePreview();
        endMovePreview();
        notice=current.group?[ordered.length+' orders issued.',...objections].join(' '):current.withdraw?'':'Order issued.';
        render();
    };
    el('cancelMove').onclick=()=>{endMovePreview();notice='';render()};
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&moveOrder()&&!document.querySelector('dialog:modal')){
            e.preventDefault();endMovePreview();notice='';render();
        }
    });
}
