'use strict';
let groundMode=null;
function roadPoint(pt,tolerance=5){
    let best=tolerance,result=null;
    for(const r of routeList)for(let i=1;i<r.pts.length;i++){
        const a=r.pts[i-1],b=r.pts[i],x=b.x-a.x,y=b.y-a.y;
        const k=Math.max(0,Math.min(1,((pt.x-a.x)*x+(pt.y-a.y)*y)/(x*x+y*y)));
        const d=Math.hypot(pt.x-a.x-k*x,pt.y-a.y-k*y);
        if(d<best){best=d;result={a:r.a,b:r.b,t:(r.dist[i-1]+k*Math.hypot(x,y))/r.length}}
    }
    if(!result)return null;
    const end=routeBetween(result.a,result.b).length;
    if(result.t*end<tolerance*.75)return result.a;
    if((1-result.t)*end<tolerance*.75)return result.b;
    return result;
}
function facilityArt(kind){
    if(buildingKinds.includes(kind)||additionKinds.includes(kind))return '<img src="'+buildingImage(kind)+'" alt="">';
    const colors={roads:'#80796a',dock:'#727f84',airfield:'#929a91'};
    const details={roads:'<path d="M3 41L65 6" stroke="#5e6157" stroke-width="12"/><path d="M3 41L65 6" stroke="#ded7ad" stroke-dasharray="5 4"/>',
        airfield:'<path d="M5 40l52-13" stroke="#62685e" stroke-width="5"/>',dock:'<path d="M34 36l27-11m-23 15 27-11" stroke="#856e51" stroke-width="3"/>'};
    return '<svg viewBox="0 0 68 46" aria-hidden="true"><ellipse cx="35" cy="33" rx="26" ry="8" fill="#53604b"/>'+
        (kind==='roads'?'':'<path d="M10 22l25-10 20 7-25 11z" fill="'+colors[kind]+'"/><path d="M10 22v10l20 8V30z" fill="#69695c"/><path d="M30 30l25-11v10L30 40z" fill="#555c50"/>')+details[kind]+'</svg>';
}
let management;
function openManagement(title){
    const d=el('commandWindow');
    d.classList.add('management-window');
    setText(el('commandTitle'),title);
    el('infoWindow').close();
    if(!d.open)d.show();
    el('commandClose').onclick=()=>d.close();
}
// The command and info windows are non-modal (the map stays live behind them), so Escape closes them by hand,
// after any move or road pick in progress has had its own Escape.
document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog:modal')||moveOrder()||roadPick)return;
    const open=['commandWindow','infoWindow'].map(id=>document.getElementById(id)).find(d=>d?.open);
    if(open){e.preventDefault();open.close()}
});
function commandWindow(title,fill){
    const body=el('infoBody'),dialog=el('infoWindow');
    dialog.enemyId=null;
    dialog.provinceId=null;
    setText(el('infoTitle'),title);
    body.replaceChildren();delete body.dataset.shown;
    fill(body);
    el('commandWindow').close();
    dialog.show();
    el('infoClose').onclick=()=>dialog.close();
}
function makeNode(tag,className='',text=''){
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=text;
    return node;
}
function tabButton(label,id,panel,pick){
    const tab=makeNode('button','category-tab',label);
    tab.id=id;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',id);
    tab.onclick=pick;
    return tab;
}
function selectTab(tab,panel,active){
    setAttr(tab,'aria-selected',active);
    tab.tabIndex=active?0:-1;
    panel.hidden=!active;
}
function handleTabKeys(list){
    list.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        const tabs=[...list.querySelectorAll('[role="tab"]:not([hidden])')],i=tabs.indexOf(e.target);
        if(i<0)return;
        e.preventDefault();
        const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:
            (i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
        tabs[next].click();tabs[next].focus();
    });
}
const buildingDescriptions={
    roads:'Build one road at a time to a neighbouring province: a road gives road speed, and improving it adds '+(balance.roadBonus*100)+'% on that road.',
    barracks:'Trains infantry and custom infantry classes.',
    factory:'Produces saved tank, scout and troop carrier classes.',
    works:'Produces towed and self-propelled artillery.',
    armory:'Produces '+perDay(balance.armory)+' Equipment per game day while it operates: built, held, and not under attack.',
    airfield:'Bases, produces and loads aircraft: interceptors, bombers and transports.',
    dock:'Produces corvettes and submarines.'
};
function workBlock(i,k,design,target){
    const site=state.sites[i];
    if(state.result)return 'Campaign ended.';
    if(state.owners[i]!==0)return 'Requires Tidewatch control.';
    if(site.job)return 'Already working: '+workName(site.job)+'.';
    if(state.fights.some(f=>f.province===i))return 'Work suspended during combat.';
    if(k==='roads'){
        const lock=target?roadBlock(state,i,target):roadProjectBlock(state,i);
        if(lock||!target)return lock; // without a chosen connection, only whether one can be chosen
    }
    if(k==='industry'&&industryLevel(state,i)>=balance.maxIndustryUpgrades)return 'Local industry is at maximum level.';
    const upgrade=facilityUpgrades[k];
    if(upgrade&&Number(site[upgrade.base]||0)!==1)
        return site[upgrade.base]?'Already at level 2.':'Requires '+facilityNames[upgrade.base]+' level 1.';
    if(k in facilityNames&&site[k])return 'Already built.';
    // A light-hull launcher is tracked artillery without the Cairn hull: its own class decides what it needs.
    if(craft[k]&&!baseUnlocked(state.labs[0],k))return 'Requires '+projects[hullResearch[k]??k][0]+' research.';
    if(unitFacility(k)==='factory'&&!design)return 'Save a vehicle class in Unit Classes.';
    if(design&&Number(site[design.facility]||0)<design.level)return 'Requires '+facilityNames[design.facility]+' level '+design.level+'.';
    return canWork(state,i,k,0,design,target)?shortageText(state,0,workPrice(state,i,k,design,target)):'Required facility unavailable.';
}
function roadSummary(i){
    return 'Roads built · '+roadTargets(i).filter(r=>roadLevel(state,r)).length+' of '+roadTargets(i).length+' connections';
}
function workDescription(i,k,design){
    const site=state.sites[i],upgrade=facilityUpgrades[k];
    if(upgrade){
        const current=Number(site[upgrade.base]||0);
        const benefit=k==='barracks2'?' · Standard infantry '+duration(balance.work.infantry[0]*1000)+' → '+
            duration(balance.work.infantry[0]*balance.barracksTimeMultiplier*1000):'';
        return 'Level '+current+(current<2?' → 2':'')+' · '+upgrade.benefit+benefit+(current<2?' · Requires '+facilityNames[upgrade.base]+' level 1':'');
    }
    if(k in facilityNames)return 'Level '+Number(site[k]||0)+(!site[k]?' → 1':'')+' · '+buildingDescriptions[k];
    if(balance.aircraft[k])return airDescription(k)+' · '+craft[k][2]+' HP';
    const spec=design||unitStats[k];
    const values=craft[k];
    if(spec)return [design&&mobileArtillery(k)&&fittingNames[savedGun(design)],spec.maxHp+' HP',spec.attack+' attack',spec.range&&'Range '+spec.range,
        spec.fireInterval&&'Volley every '+duration(spec.fireInterval),spec.defense&&'Defense +'+spec.defense,
        spec.speed&&'Pace '+spec.speed+'×',spec.support&&'+'+spec.support+' vs infantry'].filter(Boolean).join(' · ');
    return values?values[2]+' HP · '+values[3]+' attack · Range '+missionRadius({type:k}):'';
}
// Production is a grid of unit pictures, three rows deep: pressing a picture produces that unit; its "i" button opens
// a card with the stats, time, price and anything blocking it.
function addWorkRow(view,panel,k,design=null){
    const grid=panel.querySelector(':scope>.work-grid')||panel.appendChild(makeNode('div','work-grid'));
    const row=makeNode('article','work-row work-card'),art=makeNode('div','work-art'),details=makeNode('div','work-details work-action');
    const label=design?.name||craft[k]?.[0]||'Infantry',name=makeNode('h3','',label);
    const vehicle=design&&unitFacility(k,design)==='factory';
    const stats=vehicle?makeNode('div','class-metrics work-vehicle-stats'):makeNode('p','subtle');
    if(vehicle)renderCombatStats(stats,design);
    const controls=makeNode('div','work-action-line'),time=makeNode('output');
    const reason=makeNode('div','subtle work-lock'),price=makeNode('div','work-price');
    const trigger=button(row,'work-'+k+'-'+view.rows++,'',()=>{
        if(workBlock(view.i,k,design)||!startWork(state,view.i,k,0,design))return;
        setText(view.feedback,workName(state.sites[view.i].job)+' started.');
        render();
    });
    trigger.classList.add('work-pick');
    art.append(fittedImage(design?{...design,side:0}:{type:k,side:0}));
    trigger.append(art);
    const info=makeNode('button','work-info','i');
    info.type='button';info.setAttribute('aria-label','Details');info.title='Details: '+label;info.setAttribute('aria-expanded','false');
    info.onclick=e=>{e.stopPropagation();toggleWorkInfo(row,info,details)};
    controls.append(time,price);
    details.append(makeNode('strong','',label),stats,controls,reason);
    row.append(name,info,details);
    grid.append(row);
    trigger.setAttribute('aria-label','Produce '+label);
    view.update.push(()=>{
        // Only researched units are offered.
        row.hidden=!!(craft[k]&&!baseUnlocked(state.labs[0],k))||row.hidden&&!!design;
        if(!vehicle)setText(stats,workDescription(view.i,k,design));
        const quote=workQuote(state,view.i,k,design);
        setText(time,duration(quote.seconds*1000));
        showPrice(price,quote.price);
        const lock=workBlock(view.i,k,design);
        setText(reason,lock);reason.hidden=!lock;
        setAttr(trigger,'aria-disabled',!!lock);
        setAttr(trigger,'title',lock||label+' · '+duration(quote.seconds*1000));
    });
    return row;
}
// The details card floats beside the picture. While open it is lifted onto the page so the scrolling side panel
// does not clip it, and it goes back into its card when closed.
function closeWorkInfo(except){
    for(const row of document.querySelectorAll('.work-card.show-info'))if(row!==except){
        row.classList.remove('show-info');row.querySelector('.work-info').setAttribute('aria-expanded','false');
        const details=row.workDetails;details.classList.remove('floating');row.append(details);
    }
}
function toggleWorkInfo(row,info,details){
    closeWorkInfo(row);
    if(row.classList.contains('show-info'))return closeWorkInfo();
    row.classList.add('show-info');info.setAttribute('aria-expanded','true');
    row.workDetails=details;details.classList.add('floating');document.body.append(details);
    placeWorkInfo(row,details);
}
function placeWorkInfo(row,details){
    const box=row.getBoundingClientRect(),width=Math.min(280,innerWidth-16);
    details.style.width=width+'px';
    details.style.left=(box.left-width-8>=8?box.left-width-8:Math.min(box.right+8,innerWidth-width-8))+'px';
    details.style.top=Math.max(8,Math.min(box.top,innerHeight-details.offsetHeight-8))+'px';
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('.work-details,.work-info'))closeWorkInfo()});
document.getElementById('commandWindow').addEventListener('close',()=>closeWorkInfo());
// An open card follows its picture when the panel or grid scrolls.
document.addEventListener('scroll',()=>{for(const row of document.querySelectorAll('.work-card.show-info'))placeWorkInfo(row,row.workDetails)},true);
function constructionArt(p,key,level){
    if(key==='industry')return industryGalleryArt(balance.provinces[p][1],p,level);
    if(key==='roads'){
        const {canvas,ctx}=pixelCanvas(64,38);
        terrainPath(ctx,[[1,23],[20,8],[51,6],[63,16],[57,26],[34,35],[11,33]],'#788763');
        const points=[[5,27],[20,23],[33,19],[43,12],[57,11]];
        terrainStroke(ctx,points,'#94876a',level?10:8);
        terrainStroke(ctx,points,level===2?'#b5b29a':level===1?'#b9a786':'#aa946d',level?6:4);
        if(level===2)terrainStroke(ctx,[[12,27],[27,22],[45,13]],'#cdc2a4',1);
        return svg('img',{src:canvas.toDataURL(),alt:'',class:'map-pixel-art'});
    }
    if(!buildingKinds.includes(key))return facilityArt(key);
    const main=industrySprite(key,29,27,52);
    const annex=level>=2?industrySprite(key+'2',47,29,29):'';
    return svg('svg',{viewBox:'0 0 62 38','aria-hidden':'true'},
        svg('ellipse',{cx:31,cy:27,rx:19,ry:5,fill:'#59634e',opacity:.5})+main+annex);
}
function addConstructionGallery(view,panel){
    const p=view.i,site=state.sites[p],resource=balance.provinces[p][1];
    panel.classList.add('construction-layout');
    const gallery=makeNode('div','construction-gallery'),detail=makeNode('article','construction-detail');
    const title=makeNode('h3'),models=makeNode('div','construction-models'),benefit=makeNode('p','construction-benefit');
    const price=makeNode('div','work-price'),time=makeNode('output'),reason=makeNode('p','work-lock subtle');
    const startSelected=()=>{
        const {kind}=selectedJob();
        if(kind==='roads'){if(!workBlock(p,kind)){closeWorkInfo();beginRoadPick(p)}return}
        if(!workBlock(p,kind)&&startWork(state,p,kind,0)){
            setText(view.feedback,workName(site.job)+' started.');
            render();
        }
    };
    const action=button(detail,'buildSelected','Build',startSelected);
    detail.classList.add('work-details');
    const cards=new Map(),categories=makeNode('nav','construction-categories'),groups=[];
    categories.setAttribute('aria-label','Building categories');
    function group(label,keys){
        if(!keys.length)return;
        const section=makeNode('section','construction-group'),row=makeNode('div','construction-cards');
        section.setAttribute('aria-label',label);
        section.append(row);gallery.append(section);
        const tab=makeNode('button','construction-category',label);
        tab.onclick=()=>{if(!keys.includes(view.building))view.building=keys[0];refreshCommandWindow()};
        categories.append(tab);groups.push({section,tab,keys});
        for(const key of keys){
            // Same card as production: the picture starts the work, the "i" opens the details with the Build button.
            const card=makeNode('article','construction-card work-card'),pick=makeNode('button','construction-pick work-pick'),art=makeNode('span','construction-art');
            const name=key==='roads'?'Road Network':key==='industry'?industryNames[resource]:facilityNames[key];
            const status=makeNode('span','subtle'),info=makeNode('button','work-info','i');
            card.dataset.construction=key;
            pick.type=info.type='button';
            pick.setAttribute('aria-label',(key==='roads'?'Upgrade Road':'Build '+name));
            info.setAttribute('aria-label','Details');info.title='Details: '+name;info.setAttribute('aria-expanded','false');
            pick.append(art);
            card.append(pick,makeNode('strong','',name),status,info);
            pick.onclick=()=>{closeWorkInfo();view.building=key;refreshCommandWindow();startSelected()};
            info.onclick=e=>{e.stopPropagation();view.building=key;refreshCommandWindow();toggleWorkInfo(card,info,detail)};
            row.append(card);cards.set(key,{card,pick,art,name,status,last:-1});
        }
    }
    group('Infrastructure',jobRules.roads?['roads']:[]);
    group('Local Industry',jobRules.industry&&resource?['industry']:[]);
    group('Military Buildings',Object.keys(facilityNames).filter(key=>cityNames[p]&&jobRules[key]&&
        campaignAllows(key)&&(key!=='dock'||seaports.includes(p))));
    if(!cards.size){panel.append(makeNode('p','subtle','No construction is available.'));return}
    view.building=cards.has('industry')?'industry':cards.keys().next().value;
    const levelFor=key=>key==='roads'?0:key==='industry'?industryLevel(state,p):Number(site[key]||0);
    const maxLevel=key=>key==='roads'?balance.maxRoadLevel:key==='industry'?balance.maxIndustryUpgrades:facilityUpgrades[key+'2']?2:1;
    const jobFor=key=>key in facilityNames&&levelFor(key)===1&&maxLevel(key)===2?key+'2':key;
    function selectedJob(){
        const key=view.building;
        return {key,kind:jobFor(key),level:levelFor(key),max:maxLevel(key)};
    }
    const costs=makeNode('div','construction-cost');
    costs.append(time,price);
    detail.prepend(title,models,benefit,costs,reason);
    panel.append(categories,gallery);
    cards.values().next().value.card.append(detail);
    let lastDiagram='';
    view.update.push(()=>{
        for(const {section,tab,keys} of groups){
            const active=keys.includes(view.building);
            section.hidden=!active;setAttr(tab,'aria-pressed',active);
        }
        for(const [key,entry] of cards){
            const level=levelFor(key),shown=key==='industry'?level+1:level;
            setAttr(entry.pick,'aria-disabled',!!(levelFor(key)>=maxLevel(key)||workBlock(p,jobFor(key))));
            setText(entry.status,key==='roads'?roadTargets(p).filter(r=>roadLevel(state,r)).length+' of '+roadTargets(p).length+' roads built':
                shown?'Level '+shown:'Available to build');
            if(level!==entry.last){entry.art.innerHTML=constructionArt(p,key,level);entry.last=level}
        }
        const {key,kind,level,max}=selectedJob(),name=cards.get(key).name;
        const finished=level>=max,verb=key in facilityNames&&!level?'Build':'Upgrade';
        setText(title,name);
        const diagram=key+'/'+level;
        if(diagram!==lastDiagram){
            lastDiagram=diagram;
            const stages=key in facilityNames&&!level?[1]:finished?[level]:[level,level+1];
            models.replaceChildren(...stages.map(stage=>{
                const tile=makeNode('div','construction-stage'),art=makeNode('div','construction-art');
                art.innerHTML=constructionArt(p,key,stage);
                tile.append(art,makeNode('span','',('Level '+(key==='industry'?stage+1:stage))));
                return tile;
            }));
        }
        if(key==='industry'){
            const output=provinceYield(state,p)[2],base=balance.provinces[p][2];
            const next=Math.round(base*(1+balance.industryBonus*(level+1)));
            setText(benefit,resourceNames[resource]+' '+rateText(output)+(finished?'':' → '+rateText(next)));
        }else if(key==='roads'){
            setText(benefit,'Choose a neighbouring province on the map. A new road follows the unit path between them at road speed; improving a road adds '+
                Math.round(balance.roadBonus*100)+'% travel speed on that road only.');
        }else setText(benefit,facilityUpgrades[kind]?workDescription(p,kind):buildingDescriptions[key]||'');
        const lock=finished?'Maximum level reached.':workBlock(p,kind);
        const quote=workQuote(state,p,kind);
        setText(time,duration(quote.seconds*1000)+' construction');
        showPrice(price,quote.price);
        costs.hidden=finished;
        setText(reason,lock);reason.hidden=!lock;
        const label=key==='roads'?'Upgrade Road':verb+' '+(facilityUpgrades[kind]?.label||name);
        setText(action,label);
        action.hidden=finished;
        setAttr(action,'aria-disabled',!!lock);
    });
}
function makeManagement(i){
    const body=el('commandBody'),site=state.sites[i];
    body.replaceChildren();
    const summary=makeNode('section','work-summary'),art=makeNode('div','work-art');
    const activity=makeNode('div','work-current'),name=makeNode('strong'),remaining=makeNode('output');
    const progress=makeNode('progress'),feedback=makeNode('div','subtle');
    progress.setAttribute('aria-label','Current work progress');
    feedback.setAttribute('role','status');
    const cancel=makeNode('button','refund-action');
    cancel.id='cancelWorkOrder';
    activity.append(makeNode('h3','section-label','Current work'),name,progress,feedback,cancel);
    summary.append(art,activity,remaining);
    const tabs=makeNode('div','category-tabs'),panes=makeNode('div','work-panes');
    tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Management categories');
    handleTabKeys(tabs);
    body.append(summary,tabs,panes);
    const view={state,i,pages:new Map(),update:[],rows:0,active:'build',lastProduction:null,feedback};
    const production=new Map(),addedDesigns=new Map();
    let factoryEmpty,factoryHint;
    let shownJob,cancelledJob;
    view.update.push(()=>{
        const job=site.job;
        if(shownJob!==job){
            art.replaceChildren(...(job?[workArt(job,i)]:[]));
            art.hidden=!job;summary.classList.toggle('idle',!job);
            if(shownJob&&!job)setText(feedback,shownJob===cancelledJob?'Order cancelled. Refund returned.':
                state.owners[i]===shownJob.side?'Work complete.':'Work lost on capture.');
            shownJob=job;
        }
        setText(name,job?workName(job):'Idle');
        setText(remaining,job?(state.fights.some(f=>f.province===i)?'Suspended':duration(job.end-state.time)):'');
        progress.hidden=!job;
        if(job)progress.value=workProgress(job);
        cancel.hidden=!job?.paid||job.side!==0||state.owners[i]!==0||!!state.result;
        if(!cancel.hidden){
            showPrice(cancel,jobRefund(job),'Cancel job · Refund ');
            cancel.onclick=()=>{sync();if(cancelWork(state,i,0,job)){cancelledJob=job;render()}};
        }
    });
    function addTab(key,label){
        const panel=makeNode('section','work-list');
        panel.id='management-'+key;
        const tab=tabButton(label,'management-tab-'+key,panel,()=>selectManagement(view,key));
        tabs.append(tab);panes.append(panel);
        view.pages.set(key,{tab,panel});
        return panel;
    }
    const buildings=addTab('build','Buildings');
    addConstructionGallery(view,buildings);
    for(const [k,label] of Object.entries(facilityNames)){
        if(!cityNames[i]||!jobRules[k]||k==='dock'&&!seaports.includes(i))continue;
        const units=k==='factory'?[]:['infantry',...Object.keys(craft)].filter(t=>
            !mobileArtillery(t)&&jobRules[t]&&campaignAllows(t)&&unitFacility(t)===k);
        if(!units.length&&k!=='factory')continue;
        const list=addTab(k,label);
        if(k==='factory'){
            factoryEmpty=makeNode('div','factory-empty');
            factoryHint=makeNode('p');
            factoryEmpty.append(factoryHint);
            button(factoryEmpty,'openUnitClasses','Open Unit Classes',()=>{
                const lab=el('lab');
                lab.addEventListener('close',()=>{
                    if(state===view.state&&!state.result&&state.owners[i]===0&&state.sites[i].factory){
                        provinceMenu(i,'Produce','factory');
                    }
                },{once:true});
                el('commandWindow').close();
                openUnitClasses();
            });
            list.append(factoryEmpty);
        }
        for(const t of units)addWorkRow(view,list,t);
        production.set(k,list);
    }
    view.syncDesigns=()=>{
        let eligible=0,higherLevel=false;
        for(const design of state.labs[0].designs){
            if(!design)continue;
            const facility=unitFacility(design.type,design),list=production.get(facility);
            if(!list)continue;
            let row=addedDesigns.get(design);
            if(facility==='factory'){
                const profile=factoryDesignProfile(state,0,design);
                const available=profile&&Number(site.factory)>=Math.max(profile.level,requiredFacilityLevel(design));
                if(row)row.hidden=!available;
                if(!available){higherLevel||=!!profile;continue}
                eligible++;
            }
            if(!row)addedDesigns.set(design,addWorkRow(view,list,design.type,design));
        }
        if(factoryEmpty){
            factoryEmpty.hidden=!!eligible;
            setText(factoryHint,higherLevel?'Your saved classes require a higher Tank Factory level.':
                'Save a tank, scout or troop carrier class to start production.');
        }
    };
    return view;
}
function selectManagement(view,key){
    closeWorkInfo();
    view.active=key;
    el('commandWindow').classList.toggle('construction-window',key==='build');
    if(key!=='build')view.lastProduction=key;
    for(const [id,{tab,panel}] of view.pages)selectTab(tab,panel,id===key);
}
function refreshCommandWindow(){
    if(!management||management.state!==state)return;
    const view=management,site=state.sites[view.i];
    if(state.owners[view.i]!==0){el('commandWindow').close();return}
    const [tax,resource]=provinceYield(state,view.i),income=provinceIncomeText(state,view.i);
    const specialty=el('commandSpecialty');
    if(specialty.dataset.output!==income){
        specialty.dataset.output=income;
        specialty.replaceChildren(...(resource||tax?[resourceIcon(resource||'money')]:[]),income);
    }
    for(const [key,{tab}] of view.pages)tab.hidden=key!=='build'&&!site[key];
    if(view.pages.get(view.active).tab.hidden)selectManagement(view,'build');
    view.syncDesigns();
    for(const update of view.update)update();
}
function visibleProvinceSite(i,vision){
    return state.owners[i]===0||vision.sees(citySites[i]||provinces[i])?state.sites[i]:null;
}
function updateProvinceInfo(i,vision){
    const site=visibleProvinceSite(i,vision);
    const summary=[sideName(state.owners[i]),terrain[i],cityNames[i]||'Rural province',roadSummary(i),
        ...Object.keys(facilityNames).filter(k=>site?.[k]).map(k=>facilityNames[k]),
        site?site.job?workName(site.job):'Idle':'Military activity unknown'].join(' · ');
    // Your own province's output lives here rather than above the Build and Produce grids.
    const income=state.owners[i]===0?provinceIncomeText(state,i):'',body=el('infoBody'),key=summary+'|'+income;
    if(body.dataset.shown===key)return;
    body.dataset.shown=key;
    const [tax,resource]=provinceYield(state,i),line=makeNode('p','province-income');
    if(income)line.append(...(resource||tax?[resourceIcon(resource||'money')]:[]),income);
    body.replaceChildren(makeNode('p','',summary),...(income?[line]:[]));
}
function provinceMenu(i,mode,preferred){
    if(mode==='Info'){
        commandWindow(provinceTitle(i),()=>updateProvinceInfo(i,visionFor(state,0)));
        el('infoWindow').provinceId=i;
        return;
    }
    if(state.owners[i]!==0)return;
    if(!management||management.state!==state||management.i!==i)management=makeManagement(i);
    const site=state.sites[i];
    const production=[preferred,management.lastProduction,...management.pages.keys()].find(k=>k&&k!=='build'&&site[k]);
    selectManagement(management,mode==='Produce'&&production?production:'build');
    refreshCommandWindow();
    openManagement(provinceTitle(i));
    el('selectionPanel').scrollTop=management.scrolls?.[management.active]??0;
}
// The management window docks in the selection panel, which does the scrolling: remember where each facility's list
// was left so reopening it returns there.
document.getElementById('selectionPanel').addEventListener('scroll',()=>{
    if(management&&el('commandWindow').open)(management.scrolls??={})[management.active]=el('selectionPanel').scrollTop;
});
function syncButtons(container,next){
    const previous=new Map([...container.children].map(b=>[b.id,b]));
    const buttons=[...next.children];
    if(!buttons.length){
        setText(container,next.textContent);
        return;
    }
    for(const child of [...container.childNodes])if(child.nodeType!==Node.ELEMENT_NODE)child.remove();
    const nextIds=new Set(buttons.map(b=>b.id));
    for(const [id,node] of previous)if(!nextIds.has(id))node.remove();
    let position=container.firstElementChild;
    for(const candidate of buttons){
        const existing=previous.get(candidate.id),node=existing||candidate;
        if(existing){
            previous.delete(candidate.id);
            setText(node,candidate.textContent);
            node.onclick=candidate.onclick;
            node.disabled=candidate.disabled;
            node.title=candidate.title;
            if(candidate.hasAttribute('aria-pressed'))
                setAttr(node,'aria-pressed',candidate.getAttribute('aria-pressed'));
        }
        if(node!==position)container.insertBefore(node,position);
        position=node.nextElementSibling;
    }
}
const facilityNames={barracks:'Barracks',factory:'Tank Factory',...Object.fromEntries(Object.entries(facilities).filter(([kind])=>campaignAllows(kind)))};
const militaryEmblems=['✥','✦'];
const provinceTitle=i=>cityNames[i]||names[i];
const workName=job=>job.design?.name?'Produce '+job.design.name:job.constructionName?'Upgrade '+job.constructionName:jobRules[job.kind].label;
function workProgress(job){
    const total=job.seconds*1000;
    return Math.max(0,Math.min(1,(state.time-(job.start??job.end-total))/total));
}
function imageFor(unit){
    const img=document.createElement('img');
    if(balance.aircraft[unit.type])unit={...unit,previewZoom:aircraftPreviewZoom(unit.type)};
    img.alt='';img.src=modelImage(unit,.58,0);
    return img;
}
// Picture cards show the whole model: the render is cropped to its visible pixels so it fills the box unclipped.
const fittedImages=new Map();
function fittedSrc(src,done){
    if(fittedImages.has(src))return done(fittedImages.get(src));
    const raw=new Image();
    raw.onload=()=>{
        const c=document.createElement('canvas'),w=c.width=raw.width,h=c.height=raw.height,ctx=c.getContext('2d');
        ctx.drawImage(raw,0,0);
        const data=ctx.getImageData(0,0,w,h).data;
        let l=w,r=0,t=h,b=0;
        for(let i=3;i<data.length;i+=4)if(data[i]){const x=(i>>2)%w,y=(i>>2)/w|0;l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)}
        if(r<=l){fittedImages.set(src,src);return done(src)}
        const pad=2,out=document.createElement('canvas');
        out.width=r-l+pad*2;out.height=b-t+pad*2;
        out.getContext('2d').drawImage(c,l,t,r-l,b-t,pad,pad,r-l,b-t);
        fittedImages.set(src,out.toDataURL());done(fittedImages.get(src));
    };
    raw.src=src;
}
function fittedImage(unit){
    const img=document.createElement('img'),src=modelImage(unit,.58,0);
    img.alt='';img.dataset.model=src;
    fittedSrc(src,fitted=>{img.src=fitted});
    return img;
}
function workArt(job,p){
    return job.kind==='roads'||job.kind in facilityNames||job.kind in facilityUpgrades
        ?document.createRange().createContextualFragment(facilityArt(job.kind))
        :job.kind==='industry'?document.createRange().createContextualFragment(industryGalleryArt(balance.provinces[p][1],p,industryLevel(state,p))):imageFor(job.design?{...job.design,side:job.side}:{type:job.kind,side:job.side});
}
function armyInfo(u,asset){
    const formation=u||asset;
    if(formation.side&&!visionFor(state,0).visible.has(formation.id))return refresh();
    commandWindow(combatName(formation),body=>{
        const stats=makeNode('div','class-metrics'),breakdown=makeNode('div','attack-breakdown');
        renderCombatStats(stats,formation,true);
        renderAttackBreakdown(breakdown,formation);
        body.append(makeNode('p','subtle',sides[formation.side]),stats,breakdown);
    });
    if(formation.side)el('infoWindow').enemyId=formation.id;
}
// The build and info views live inside the selection panel: a new selection carries the open view over
// (Build/Produce for another owned province, Info for another province or formation) or returns to the summary.
let panelTarget;
function followSelection(u,asset,group,visible){
    const key=visible?group.length?'group':u?.id||asset?.id||'p'+inspected:'';
    if(key===panelTarget)return;
    panelTarget=key;
    const command=el('commandWindow'),info=el('infoWindow'),place=visible&&!group.length&&!u&&!asset;
    if(command.open){
        const active=management.active;
        if(place&&state.owners[inspected]===0)provinceMenu(inspected,active==='build'?'Build':'Produce',active);
        else command.close();
    }
    if(info.open){
        const unit=!group.length&&(u||asset);
        if(place&&info.provinceId!=null)provinceMenu(inspected,'Info');
        else if(unit&&info.provinceId==null&&(!unit.side||visionFor(state,0).visible.has(unit.id)))armyInfo(u,asset);
        else info.close();
    }
}
function syncSelectionCommands(u,asset,group){
    const tools=document.createDocumentFragment(),next=document.createDocumentFragment();
    const visible=(u||asset||group.length||inspected!==null)&&!state.result;
    el('selectionPanel').hidden=!visible;
    followSelection(u,asset,group,visible);
    if(visible){
        if(group.length){
            const move=button(next,'cmdmove','Move',()=>{clearMovePreview();groundMode='move';notice='';render()});
            move.disabled=group.every(moveBlock);
            move.setAttribute('aria-pressed',String(groundMode==='move'));
        }else if(asset)assetCommands(next,asset);
        else if(!u){
            const p=inspected;
            for(const label of ['Build','Produce','Info']){
                const b=button(next,'cmd'+label,label,()=>provinceMenu(p,label));
                if(label==='Produce')b.disabled=state.owners[p]!==0||!cityNames[p]||!Object.keys(facilityNames).some(k=>jobRules[k]&&state.sites[p][k]);
                if(label==='Build')b.disabled=state.owners[p]!==0;
            }
        }else{
            const r=state.orders[u.id];
            for(const m of ['move','attack']){
                const b=button(next,'cmd'+m,m==='move'?'Move':'Attack',()=>{clearMovePreview();groundMode=m;notice='';render()});
                b.disabled=!!(u.side||movementLocked(u));b.title=u.side?'Enemy formation':movementLocked(u)?'Formation is locked in place':'';
                b.setAttribute('aria-pressed',String(groundMode===m));
            }
            const split=button(next,'cmdSplit','Split',()=>splitDialog(u));
            split.disabled=!!(u.side||r&&!r.held||movementLocked(u)||roster(u).length<2||u.hp<2);
            split.title=split.disabled?'Requires a stationary friendly stack with at least 2 HP.':'';
            if(r&&!u.side&&!movementLocked(u)&&!r.held)button(next,'cmdStop','Stop',()=>{
                holdPosition(state,u);clearMovePreview();groundMode=null;notice='Holding position.';render();
            });
        }
        const unit=u||asset;
        if(unit&&!unit.side){
            if(canWithdraw(state,unit)){
                const withdraw=button(next,'cmdWithdraw','Withdraw',()=>{
                    clearMovePreview();
                    if(asset)missionMode='withdraw';else groundMode='withdraw';
                    notice='';render();
                });
                withdraw.setAttribute('aria-pressed',String((asset?missionMode:groundMode)==='withdraw'));
            }
            for(const target of withdrawalTargets(state,unit)){
                const focus=button(next,'focus-'+target.id,'Focus '+combatName(target),()=>{
                    if(focusWithdrawal(state,unit,target)){notice='Focusing '+combatName(target)+'.';render()}
                });
                focus.setAttribute('aria-pressed',String(unit.focusTarget===target.id));
            }
        }
        if(u||asset)button(tools,asset?'assetInfo':'cmdInfo','Info',()=>armyInfo(u,asset));
        button(tools,'clearSelection','Close',()=>choose(null));
    }
    syncButtons(el('selectionTools'),tools);
    syncButtons(el('commandButtons'),next);
}
function roadLabel(a,b){
    return names[a]+'–'+names[b]+' road';
}
function armyActivity(unit,order){
    if(!order)return 'Ready at '+provinceTitle(unit.pos);
    if(order.held)return 'Holding on the '+roadLabel(unit.pos,order.to);
    const end=unit.trip?.at(-1)||{a:unit.pos,b:order.to,g:order.goal??Number(!order.returning)};
    const destination=unit.onward?.length?provinceTitle(unit.onward.at(-1)):
        end.g===0?provinceTitle(end.a):end.g===1?provinceTitle(end.b):'a waypoint on the '+roadLabel(end.a,end.b);
    let eta=order.end-state.time;
    for(const leg of unit.trip||[]){
        const route=routeBetween(leg.a,leg.b);
        eta+=roadTimeBetween(marchProfile(state,unit,route),route,leg.a,leg.f,leg.g);
    }
    return 'Moving to '+destination+' · '+duration(eta);
}
function combatActivity(u){
    if(u.withdrawal)return withdrawalCountdown(state,u);
    if(u.retreating)return 'Withdrawing along the selected route';
    if(!u.fight)return '';
    const fight=state.fights.find(f=>f.id===u.fight);
    const enemies=groundForces(state).filter(v=>v.fight===u.fight&&v.side!==u.side)
        .map(v=>combatName(v)+(v.withdrawal?' ('+withdrawalCountdown(state,v)+')':''));
    return 'Engaged with '+enemies.join(', ')+' · '+fight.label;
}
function assetActivity(asset){
    if(isAircraft(asset))return airActivity(state,asset);
    const order=asset.order;
    if(!order){
        const position=asset.edge?'Holding on the '+roadLabel(asset.pos,asset.edge.to):'';
        const fire=!artilleryType(asset.type)?'':asset.bombard?'Bombarding near '+placeName(provinceAt(asset.bombard)):
            asset.holdFire?'Holding fire':'Automatic bombardment ready';
        return [position,fire].filter(Boolean).join(' · ')||'Ready';
    }
    const speed=craft[asset.type][4];
    if(order.mode==='drive'){
        const first={a:asset.pos,b:asset.edge.to,f:asset.edge.t,g:asset.edge.goal};
        const end=order.legs.at(-1)||first;
        const destination=end.g===0?names[end.a]:end.g===1?names[end.b]:'a waypoint on the '+roadLabel(end.a,end.b);
        let remaining=asset.edge.end-state.time;
        for(const leg of order.legs){
            const route=routeBetween(leg.a,leg.b);
            remaining+=roadTimeBetween(driveProfile(state,asset,route),route,leg.a,leg.f,leg.g);
        }
        return (asset.type==='gun'?'Towing to ':'Moving to ')+destination+' · '+duration(remaining);
    }
    if(order.mode==='fly')return 'Flying to '+names[order.p]+' · '+duration(1000*gap(asset,order)/speed);
    if(order.mode==='sail'){
        let station=asset.station,remaining=0,point=asset;
        while(station!==order.to){
            station=(station+order.dir+stations.length)%stations.length;
            remaining+=gap(point,stations[station]);
            point=stations[station];
        }
        return 'Underway to coastal station '+(order.to+1)+' · '+duration(1000*remaining/speed);
    }
    return {patrol:'Patrolling airspace',strike:'On a strike mission',
        reposition:'Repositioning'}[order.mode];
}
function typeLabel(part){
    if(part.className||part.name&&craft[part.type])return part.className||part.name;
    if(craft[part.type])return craft[part.type][0];
    if(part.type==='tank'&&part.turret==='mineFlail')return 'Mine-clearing Vehicle';
    if(part.type==='tank')return ({heavy:'Heavy',medium:'Medium',wheeled:'Wheeled'}[part.base]||'Light')+' Tank';
    return part.gun==='smg'?'SMG Infantry':part.kit==='grenades'?'Grenade Infantry':'Infantry';
}
function updateComposition(u,asset){
    const strip=el('composition'),groups=asset&&!asset.roster?[{part:asset,count:1}]:visualGroups(u||asset);
    const key=JSON.stringify(groups.map(({part,count})=>[modelFrame(part,.58,0).key,count]));
    if(strip.dataset.groups===key)return;
    strip.dataset.groups=key;
    strip.replaceChildren(...groups.map(({part,count})=>{
        const card=document.createElement('article'),label=document.createElement('span'),number=document.createElement('b');
        label.textContent=typeLabel(part);number.textContent='×'+count;
        card.className='unit-card';card.append(imageFor(part),label,number);
        return card;
    }));
}
function selectionPoint(u,asset){
    if(u)return unitPose(state,u,true);
    if(asset)return asset;
    return citySites[inspected]||provinces[inspected];
}
function updateSelection(u,asset,vision,group){
    const result=el('campaignResult');
    result.hidden=!state.result;
    setText(result,state.result);
    el('selectionPanel').classList.toggle('group-selection',!!group.length);
    el('groupArmies').hidden=!group.length;
    if(group.length&&!state.result){
        setText(el('selectionTitle'),group.length+' stacks selected');
        setText(el('selectionLocation'),sides[0]);
        setText(el('selectionEmblem'),militaryEmblems[0]);
        el('selectionEmblem').dataset.side=0;
        setText(el('selectionStatus'),group.filter(u=>!moveBlock(u)).length+' of '+group.length+' ready to move');
        setText(el('selectionNotice'),notice||(groundMode==='move'?'Pick a road point or junction.':''));
        setText(el('commandHint'),'');
        el('provinceProgress').hidden=el('locateSelection').hidden=true;
        const rows=group.map(u=>{
            const order=state.orders[u.id];
            const activity=order&&!order.held?armyActivity(u,order):u.order?.mode==='drive'?assetActivity(u):'';
            return [combatName(u),moveBlock(u)||activity];
        });
        const list=el('groupArmies'),key=JSON.stringify(rows);
        if(list.dataset.rows!==key){
            list.dataset.rows=key;
            list.replaceChildren(...rows.map(([name,block])=>{
                const item=makeNode('li','',name);
                if(block)item.append(makeNode('small','',block));
                return item;
            }));
        }
        return;
    }
    if(state.result||!u&&!asset&&inspected===null)return;
    const place=!u&&!asset,site=place&&visibleProvinceSite(inspected,vision),order=u&&state.orders[u.id];
    const side=u?.side??asset?.side??state.owners[inspected];
    const location=place?(cityNames[inspected]?(cityNames[inspected]===names[inspected]?'':names[inspected]):'Rural province'):
        order?roadLabel(u.pos,order.to):asset?.edge?roadLabel(asset.pos,asset.edge.to):
        asset&&craft[asset.type][1]==='dock'?'Coastal station '+(asset.station+1):provinceTitle((u||asset).pos);
    setText(el('selectionEmblem'),militaryEmblems[side]??'');
    el('selectionEmblem').dataset.side=side;
    setText(el('selectionTitle'),place?provinceTitle(inspected):u?.name||asset.name||craft[asset.type][0]);
    setText(el('selectionLocation'),place?location:location+' · '+sideName(side));
    setText(el('compositionHeading'),place?'Territory':'Composition');
    setText(el('conditionHeading'),place?'Infrastructure':'Combat statistics');
    for(const id of ['composition','condition'])el(id).hidden=place;
    if(place)el('attackBreakdown').hidden=true;
    for(const id of ['territory','infrastructure','provinceEconomy'])el(id).hidden=!place;
    const progress=el('provinceProgress');
    progress.hidden=!site?.job;
    if(place){
        setText(el('territory'),sideName(side)+' · '+terrain[inspected]);
        const material=balance.provinces[inspected][1];
        const output=el('provinceEconomy'),text=(side?'Capture gain · ':'')+provinceIncomeText(state,inspected);
        if(output.dataset.output!==text){
            output.dataset.output=text;
            output.replaceChildren(resourceIcon(material||(balance.provinces[inspected][0]?'money':'recruits'),32),text);
        }
        setText(el('roadLevel'),roadSummary(inspected));
        const built=Object.keys(facilityNames).filter(k=>site?.[k]),strip=el('facilityStrip');
        const key=site?built.map(k=>k+site[k]).join('/'):'unknown';
        if(strip.dataset.built!==key){
            strip.dataset.built=key;
            strip.replaceChildren(...(built.length?built.map(k=>{
                const item=document.createElement('div');
                item.innerHTML=facilityArt(k);
                item.append(facilityNames[k]+' · L'+Number(site[k]));
                return item;
            }):[site?'No buildings':'Buildings unknown']));
        }
        const job=site?.job;
        const suspended=job&&state.fights.some(f=>f.province===inspected);
        setText(el('selectionStatus'),job?workName(job)+' · '+(suspended?'Suspended':duration(job.end-state.time)):
            site?'Idle':'Military activity unknown');
        if(job)progress.value=workProgress(job);
    }else{
        updateComposition(u,asset);
        const unit=u||asset,artillery=fieldArtillery(unit);
        renderCombatStats(el('unitStats'),unit,true);
        renderAttackBreakdown(el('attackBreakdown'),unit);
        el('unitOrganization').hidden=!!asset&&!landAsset(asset);
        const org=organizationAt(state,unit),maxOrg=balance.closeCombat.organization;
        setText(el('organizationValue'),Math.round(org)+' / '+maxOrg);
        el('organizationBar').value=org/maxOrg;
        const penalty=unit.fight&&artillery?Math.round((1-balance.closeCombat.artilleryAttack)*100):0;
        const interval=asset&&!asset.roster&&(vehicleWeapon(asset)?.interval??(artillery?gunInterval(asset):null));
        const aptitude=asset?[
            craft[asset.type][1]==='airfield'?'Flight radius '+missionRadius(asset):'',
            interval?'Support fire every '+duration(interval):'',
            asset.cargo?'Carrying '+combatName(asset.cargo):'',
            asset.airCargo?.length?'Carrying '+asset.airCargo.map(v=>v.name||craft[v.type][0]).join(', '):''
        ].filter(Boolean).join(' · '):'';
        const condition=penalty?'Artillery attack −'+penalty+'% at close range'+
            (asset?' · Bombardment suspended':''):aptitude;
        setText(el('unitAttribute'),[condition,'Sight '+sightRange(unit)].filter(Boolean).join(' · '));
        const combat=combatActivity(unit);
        setText(el('selectionStatus'),combat||(u?armyActivity(u,order):assetActivity(asset)));
    }
    const prompt=missionMode?missionPrompts[missionMode]:groundMode==='withdraw'?missionPrompts.withdraw:groundMode==='move'?
        'Pick a province or a point on a road.':groundMode==='attack'?'Pick an enemy formation or province.':'';
    setText(el('selectionNotice'),notice||prompt);
    const hint=place?(side?'Friendly control required.':!cityNames[inspected]?'Production requires a city.':
        !Object.keys(facilityNames).some(k=>jobRules[k]&&site[k])?'Build a production facility first.':''):'';
    setText(el('commandHint'),hint);
    const point=selectionPoint(u,asset);
    const locate=el('locateSelection');
    locate.hidden=!point||typeof screenObscuresPoint!=='function'||!screenObscuresPoint(point);
}
function locateSelection(){
    const point=selectionPoint(state.units.find(u=>u.id===selected),state.assets.find(u=>u.id===activeAsset));
    if(point)locateMapPoint(point);
}
