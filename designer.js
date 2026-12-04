'use strict';
const fitFields=['gun','kit','armor','engine'];
const classBaseLabels={light:'Light Tracked Chassis',medium:'Medium Tracked Chassis',heavy:'Heavy Tracked Chassis',wheeled:'Wheeled Chassis'};
const classBaseName=base=>classBaseLabels[base]||baseNames[base];
const fittingWeight=key=>balance.artillery[artilleryFamily(key)]?.load||balance.modifiers[key]?.load||0;
const knownDesignParts={known:Object.keys(balance.research)};
function newClassDraft(base='infantry'){
    return {base,name:'',turret:'none',gun:fittingOptions(base)[0][0],kit:'none',armor:'none',engine:'none'};
}
let classDraft=newClassDraft(),classIndex=null,classSlot='base',classPreview=null;
const editedDesign=()=>state.labs[0].designs[classIndex];
const classLab=draft=>fittingLab(state.labs[0],draft.base,draft.gun,editedDesign());
const classProfile=(draft,lab=classLab(draft))=>designProfile(lab,draft.base,...fitFields.map(key=>draft[key]),draft.turret);
const designFor=draft=>blueprint(state,0,draft.name,draft.base,...fitFields.map(key=>draft[key]),draft.turret,editedDesign());
const techButtons=new Map(),researchPanes=new Map(),selectedTechnology=new Map();
const techLabel=k=>projects[k]?.[0]||'Standard infantry';
const researchCategories={
    Infantry:['infantry'],Armoured:['light'],Artillery:['gun','wheelgun','trackgun'],Aviation:['jet','lift'],Naval:['cutter']
};
const componentUse={
    infantry:'Service rifles and standard infantry training are available at campaign start.',
    smg:'A compact weapon trades protection for speed and a stronger attack.',
    supportWeapon:'A heavier weapon improves attack and province defense at the cost of speed.',
    lightPack:'A smaller pack makes infantry faster and less durable.',
    protection:'Protective gear raises HP and province defense and reduces speed.',
    engineer:'Engineers travel faster in mud.',
    grenades:'Grenades add attack against infantry.',
    light:'A quick-to-build tracked chassis with three mount points.',
    lightTurret:'A one-point turret shell. Fit a separately researched main gun to arm it.',
    heavyTurret:'A two-point turret shell for medium and heavy tracked vehicles.',
    standard:'A main gun that fits either turret in the class designer.',
    wheeled:'A wheeled gun vehicle and the route to scout and transport research.',
    medium:'More room for equipment and better mud mobility. Requires Tank Factory level 2 to produce.',
    scout:'A light, steel-efficient vehicle for paved roads. Produces at Tank Factory level 1.',
    carrier:'A wheeled troop compartment carries up to four infantry. Produces at Tank Factory level 1.',
    heavy:'Four mount points and the highest base HP. Requires Tank Factory level 2 to produce.',
    cannon:'A heavier main gun. Requires the heavy turret and one additional mount point.',
    armor:'Adds HP and weight and slows a vehicle.',
    engine:'Increases speed and upfront fuel cost.',
    secondary:'Adds attack against infantry and uses one mount point.',
    howitzer:'A longer-range gun with a slower firing cycle. Fits Ridge towed artillery.',
    longHowitzer:'The longest-range Ridge gun. Requires Ordnance Works level 2.',
    wheelgun:'A wheeled cab and rear gun platform. Research a Bracken gun to arm a Unit Class.',
    trackgun:'A tracked hull with an armored fighting compartment. Research a Cairn gun to arm a Unit Class.'
};
const childTech=k=>Object.keys(projects).filter(key=>parents[key]===k&&campaignAllows(key));
const slotNodes=[];
let inspectedTech;
const designStats=[['maxHp','HP','health'],['defense','province defense','protection'],
    ['speed','pace','speed'],['mud','mud multiplier','speed'],['range','range','range'],['fireInterval','volley interval','time'],
    ['seconds','build time','time'],['capacity','capacity','mounts'],['load','capacity used','mounts']];
function unitPrice(spec){
    return stockRecord(blueprintBalance(spec).slice(1));
}
function designDifferences(before,after){
    if(!before||!after)return [];
    const format=(key,value)=>key==='fireInterval'?value/1000+'s':key==='seconds'?value+'s':String(value);
    const changes=designStats.flatMap(([key,label,icon])=>{
        const a=before[key]??0,b=after[key]??0;
        return a!==b?[{label,icon,current:format(key,a),upgrade:format(key,b)}]:[];
    });
    const aStats=formationStats(before),bStats=formationStats(after);
    for(const key of ['protection','antiInfantry','antiArmor','penetration']){
        if(aStats[key]!==bStats[key])changes.push({label:statDefinitions[key][0],icon:key,
            current:aStats[key]||'—',upgrade:bStats[key]||'—'});
    }
    const [previousRoad]=designRoadRates(before),[nextRoad]=designRoadRates(after);
    if(previousRoad!==nextRoad)changes.push({label:'road speed',icon:'speed',current:previousRoad,upgrade:nextRoad});
    const a=unitPrice(before),b=unitPrice(after);
    for(const key of resources)if(a[key]!==b[key])changes.push({label:resourceNames[key],resource:key,current:a[key],upgrade:b[key]});
    return changes;
}
function designChanges(before,after){
    return designDifferences(before,after).map(({label,current,upgrade})=>`${label} ${current} → ${upgrade}`).join(' · ');
}
function renderTechComparison(before,after){
    const table=el('techCompare'),summary=el('techSummary'),rows=designDifferences(before,after);
    table.hidden=!rows.length;
    summary.hidden=!!rows.length||!after;
    table.tBodies[0].replaceChildren(...rows.map(({label,icon,resource,current,upgrade})=>{
        const row=makeNode('tr'),heading=makeNode('th');
        heading.scope='row';
        const name=label[0].toUpperCase()+label.slice(1)+(resource?' per unit':'');
        heading.append(resource?resourceIcon(resource):statIcon(icon),makeNode('span','',name));
        row.append(heading,makeNode('td','',String(current)),makeNode('td','',String(upgrade)));
        return row;
    }));
    setText(summary,after?[after.maxHp+' HP',after.range&&'Range '+after.range,after.seconds+'s production'].filter(Boolean).join(' · '):'');
}
function designRoadRates(spec){
    return ['paved','mud'].map(surface=>ratedSpeed(spec,surface).toFixed(2));
}
function sampleDesign(base,gun,kit='none',armor='none',engine='none',turret){
    const defaultGun=base==='infantry'?'rifle':base==='gun'?'fieldGun':mobileArtillery(base)?'none':
        ['scout','carrier'].includes(base)?'crewGun':'standard';
    return designProfile({known:Object.keys(projects)},base,gun||defaultGun,kit,armor,engine,turret);
}
function techDesign(k){
    const foot=['infantry','smg','supportWeapon','grenades','lightPack','protection','engineer'].includes(k);
    if(foot)return sampleDesign('infantry',['smg','supportWeapon'].includes(k)?k:'rifle',
        ['grenades','lightPack','protection','engineer'].includes(k)?k:'none');
    if(mobileArtilleryGuns[k])return sampleDesign(mobileArtilleryGuns[k].base,k);
    if(['howitzer','longHowitzer'].includes(k))return sampleDesign('gun',k);
    if(modularHull(k)||['scout','carrier'].includes(k))return sampleDesign(k,'none','none','none','none','none');
    if(Object.hasOwn(baseNames,k))return sampleDesign(k);
    if(k==='lightTurret'||k==='heavyTurret')
        return sampleDesign(k==='lightTurret'?'light':'heavy','none','none','none','none',k);
    if(k==='cannon')return sampleDesign('heavy','cannon');
    if(k==='secondary')return sampleDesign('light','none','secondary','none','none','lightTurret');
    if(k==='armor')return sampleDesign('light','none','none','armor','none','none');
    if(k==='engine')return sampleDesign('light','none','none','none','engine','none');
    if(k==='standard')return sampleDesign('light');
    return null;
}
function techModel(k){
    const spec=techDesign(k);
    return spec?{...spec,side:0}:craft[k]?{type:k,side:0}:{type:'tank',side:0,base:'light',gun:'bare'};
}
function mountResearchTree(){
    if(researchPanes.size)return;
    const tabs=el('researchTabs'),projectsPane=el('projects');
    handleTabKeys(tabs);
    for(const [name,roots] of Object.entries(researchCategories)){
        const keys=roots.filter(k=>k==='infantry'||projects[k]&&campaignAllows(k));
        if(!keys.length)continue;
        const pane=makeNode('section','tech-scroll');
        const board=makeNode('div','tech-board');
        pane.id='research-'+name.toLowerCase();
        pane.append(board);projectsPane.append(pane);
        const tab=tabButton(name,pane.id+'-tab',pane,()=>chooseResearchCategory(name));
        tabs.append(tab);
        researchPanes.set(name,{tab,panel:pane,board,roots:keys});
        selectedTechnology.set(name,keys[0]);

    }
    for(let i=0;i<researchSlots;i++){
        const box=makeNode('div','research-slot');
        const heading=makeNode('div','metric-line');
        const name=makeNode('strong'),time=makeNode('output'),bar=makeNode('progress');
        const title='Slot '+(i+1),cancel=makeNode('button','refund-action');
        bar.setAttribute('aria-label',title+' progress');
        box.append(makeNode('div','subtle',title),heading,bar,cancel);
        heading.append(name,time);el('researchSlots').append(box);
        slotNodes.push({name,time,bar,cancel});
    }
    const designer=tabButton('Unit Classes','classes',el('classWindow'),()=>chooseResearchCategory('Unit Classes'));
    tabs.append(designer);
    researchPanes.set('Unit Classes',{tab:designer,panel:el('classWindow')});
    const pane=researchPanes.get(category);
    mountTechBranch(pane.board,category,pane.roots);
    for(const [name,{tab,panel}] of researchPanes)selectTab(tab,panel,name===category);
}
function mountTechBranch(board,category,roots){
    const width=158,height=94,stepX=200,stepY=112,margin=18;
    const entries=[];
    let nextRow=0,columns=0;
    function place(key,depth,parent=null){
        const entry={key,depth,parent};
        columns=Math.max(columns,depth+1);
        entries.push(entry);
        const children=childTech(key).map(k=>place(k,depth+1,entry));
        entry.row=children.length?(children[0].row+children.at(-1).row)/2:nextRow++;
        return entry;
    }
    roots.forEach(key=>place(key,0));
    const x=entry=>margin+entry.depth*stepX;
    const y=entry=>margin+entry.row*stepY;
    const w=2*margin+width+(columns-1)*stepX,h=2*margin+height+(nextRow-1)*stepY;
    board.style.width=w+'px';board.style.height=h+'px';
    const svgNS='http://www.w3.org/2000/svg';
    const connectors=document.createElementNS(svgNS,'svg');
    connectors.setAttribute('viewBox','0 0 '+w+' '+h);
    connectors.setAttribute('width',w);
    connectors.setAttribute('height',h);
    connectors.setAttribute('class','tech-connectors');
    connectors.setAttribute('aria-hidden','true');
    board.append(connectors);
    for(const entry of entries){
        const {key,parent}=entry;
        if(parent){
            const link=document.createElementNS(svgNS,'path');
            const start=x(parent)+width,turn=(start+x(entry))/2;
            link.setAttribute('d','M'+start+' '+(y(parent)+height/2)+'H'+turn+'V'+(y(entry)+height/2)+'H'+x(entry));
            connectors.append(link);
        }
        const card=makeNode('button','tech-card');
        const title=makeNode('strong','',techLabel(key)),status=makeNode('span','tech-state');
        card.dataset.tech=key;
        card.style.cssText='left:'+x(entry)+'px;top:'+y(entry)+'px;width:'+width+'px;height:'+height+'px';
        card.append(imageFor(techModel(key)),title,status);
        card.onclick=()=>{selectedTechnology.set(category,key);showLab()};
        techButtons.set(key,{card,status});
        board.append(card);
    }
}
let category='Infantry';
function chooseResearchCategory(key){
    classPreview=null;
    category=key;
    const pane=researchPanes.get(key);
    if(pane.board&&!pane.board.childElementCount)mountTechBranch(pane.board,key,pane.roots);
    for(const [name,{tab,panel}] of researchPanes)selectTab(tab,panel,name===key);
    showLab();
}
function showLab(){
    mountResearchTree();
    const lab=state.labs[0],k=selectedTechnology.get(category);
    el('projects').hidden=category==='Unit Classes';
    el('researchInspector').hidden=category==='Unit Classes';
    el('classShelf').hidden=category!=='Unit Classes';
    el('lab').classList.toggle('classes-open',category==='Unit Classes');
    document.querySelector('.tech-inspection').hidden=!k;
    document.querySelector('.tech-action').hidden=!k;
    for(const [key,{card,status}] of techButtons){
        const stage=key==='infantry'||lab.known.includes(key)?'Complete':
            lab.jobs.some(job=>job?.key===key)?'Researching':ready(lab,key)?'Available':'Locked';
        setText(status,stage);
        card.dataset.stage=stage;
        setAttr(card,'aria-pressed',key===k);
    }
    for(const [i,{name,time,bar,cancel}] of slotNodes.entries()){
        const job=lab.jobs[i];
        setText(name,job?techLabel(job.key):'Available');
        setText(time,job?duration(job.end-state.time):'');
        bar.value=job?Math.max(0,(state.time-job.start)/(job.end-job.start)):0;
        cancel.hidden=!job?.paid||!!state.result;
        if(!cancel.hidden){
            showPrice(cancel,jobRefund(job),'Cancel research · Refund ');
            cancel.onclick=()=>{sync();if(cancelResearch(state,0,i,job))render()};
        }
    }
    if(!k){
        if(shownClassUnlocks!==lab.known.length||classCampaign!==state)showClasses();
        else renderClassPreview();
        return;
    }
    if(inspectedTech!==k){
        inspectedTech=k;
        const child=childTech(k).map(techLabel);
        setAttr(el('techPic'),'src',modelImage(techModel(k),.58,0));
        el('techPic').alt=techLabel(k)+' model';
        setText(el('techTitle'),techLabel(k));
        const spec=techDesign(k);
        const effect=mobileArtilleryGuns[k]?'Fits '+classBaseName(spec.base)+' only. Requires Ordnance Works level '+spec.level+' for production.':
            componentUse[k]||(craft[k]?'Unlocks '+(baseNames[k]||craft[k][0])+
            ' for '+facilityNames[unitFacility(k)]+' production.':'');
        const previous=spec&&!mobileArtillery(k)&&(modularHull(k)?(k==='light'?null:techDesign('light')):
            ['lightTurret','heavyTurret'].includes(k)?techDesign(spec.base):
            k==='standard'||k==='cannon'||k==='secondary'?techDesign(k==='cannon'?'heavyTurret':'lightTurret'):
            k==='armor'||k==='engine'?techDesign(spec.base):sampleDesign(spec.base));
        renderTechComparison(previous,spec);
        setText(el('techDetail'),[effect,child.length?'Leads to '+child.join(', ')+'.':''].filter(Boolean).join(' '));
        setText(el('techPrerequisite'),parents[k]?techLabel(parents[k]):'None');
        showPrice(el('techPrice'),researchPrice(k),k==='infantry'?'—':'');
        setText(el('techDuration'),projects[k]?duration(projects[k][1]*1000):'Complete at campaign start');
    }
    const lock=researchBlock(state,0,k,false)||shortageText(state,0,researchPrice(k));
    setText(el('techLock'),lock);
    el('techLock').hidden=!lock;
    setAttr(el('startTech'),'aria-disabled',!!lock);
}
let shownClassUnlocks,classCampaign;
const slotNames={base:'Formation',turret:'Turret',gun:'Primary gun',kit:'Equipment',armor:'Protection',engine:'Engine / Mobility'};
const assemblyFamilies=['Infantry','Armoured','Artillery'];
function classFamily(base){
    return base==='infantry'?'Infantry':artilleryType(base)?'Artillery':'Armoured';
}
function resetClassEditor(){
    classDraft=newClassDraft();
    classIndex=null;
    classSlot='base';
    classPreview=null;
    classCampaign=null;
}
function loadClass(index){
    const design=state.labs[0].designs[index];
    if(!design)return;
    classDraft={...newClassDraft(design.base),...design,gun:savedGun(design),turret:modularHull(design.base)?tankFitting(design).turret:'none'};
    classIndex=index;
    setText(el('saved'),'');
    classSlot='base';
    classPreview=null;
    showClasses();
}
function draftWithPart(slot,key){
    if(slot==='base')return {...newClassDraft(key),name:classDraft.name};
    const next={...classDraft,[slot]:key};
    if(slot==='turret'){
        const options=fittingOptions(next.base,next.turret);
        for(const [i,field] of fitFields.entries())if(!options[i].includes(next[field]))next[field]=options[i][0];
    }
    return next;
}
function classAppearance(draft){
    return {...draft,side:0,type:craft[draft.base]?draft.base:draft.base==='infantry'?'infantry':'tank',
        gunFamily:artilleryType(draft.base)?artilleryFamily(draft.gun):undefined};
}
function renderClassShelf(){
    const list=state.labs[0].designs;
    el('classCards').replaceChildren(...(list.length?list.map((design,index)=>{
        const card=makeNode('button','class-card');
        card.dataset.classIndex=index;
        card.setAttribute('aria-pressed',String(classIndex===index));
        const info=makeNode('span','class-card-info'),stats=makeNode('span','class-card-stats');
        const spec=classProfile(design,knownDesignParts)||design;
        renderCombatStats(stats,spec);
        info.append(makeNode('strong','',design.name),makeNode('span','class-family',classFamily(design.base)),stats);
        card.append(imageFor(classAppearance({...design,turret:tankFitting(design).turret})),info);
        card.onclick=()=>{loadClass(index);el('classCards').querySelector('[data-class-index="'+index+'"]')?.focus({preventScroll:true})};
        return card;
    }):[makeNode('p','class-empty','Saved classes appear here.')]));
}
function slotLabel(slot,base){
    if(slot==='base')return classFamily(base)==='Armoured'||mobileArtillery(base)?'Chassis':base==='gun'?'Carriage':'Formation';
    if(slot==='kit'&&classFamily(base)==='Armoured')return 'Auxiliary Equipment';
    return slot==='gun'&&!modularHull(base)?'Weapon':slotNames[slot];
}
function partName(slot,key){
    if(slot==='base')return classBaseName(key);
    return fittingNames[key];
}
function choiceKeys(slot){
    if(slot==='base')return Object.keys(baseNames).filter(key=>key==='infantry'||projects[key]&&campaignAllows(key));
    if(slot==='turret')return turretOptions(classDraft.base);
    return fittingOptions(classDraft.base,classDraft.turret)[fitFields.indexOf(slot)];
}
function partBlock(slot,key,next){
    const lab=classLab(next);
    if(!componentUnlocked(lab,key)){
        const title=techLabel(key),parent=parents[key];
        return 'Research '+title+(parent&&!componentUnlocked(lab,parent)?' after '+techLabel(parent):'')+'.';
    }
    const capacity=balance.formations[next.base].capacity;
    const used=[next.turret,...fitFields.map(field=>next[field])].reduce((sum,fitting)=>sum+fittingWeight(fitting),0);
    if(capacity&&used>capacity){
        const short=used-capacity;
        return 'Uses '+used+' of '+capacity+' mount points. Free '+short+' mount point'+(short===1?'':'s')+' to fit it.';
    }
    return '';
}
function drawClassTree(){
    const base=classDraft.base,branches=makeNode('div','assembly-branches');
    const lane=(slots)=>{
        const branch=makeNode('div','assembly-lane');
        branch.dataset.branch=slots[0];
        branch.append(...slots.map(partSlot));
        branches.append(branch);
    };
    lane(modularHull(base)?['turret','gun']:['gun']);
    for(const slot of ['engine','armor','kit'])if(choiceKeys(slot).length>1||classFamily(base)==='Armoured')lane([slot]);
    el('classTree').replaceChildren(partSlot('base'),branches);
}
function partSlot(slot){
    const key=classDraft[slot],base=classDraft.base;
    const tile=makeNode('button','part-slot');
    tile.dataset.partSlot=slot;
    tile.setAttribute('aria-expanded',String(classSlot===slot));
    tile.setAttribute('aria-controls','partChoices');
    const copy=makeNode('span','part-slot-text');
    copy.append(makeNode('span','part-role',slotLabel(slot,base)),
        makeNode('strong','',key==='none'?'Empty':partName(slot,key)));
    tile.append(partIcon(slot,key),copy);
    tile.onclick=()=>{
        classSlot=classSlot===slot?null:slot;
        classPreview=null;
        showClasses();
        el('classTree').querySelector('[data-part-slot="'+slot+'"]').focus({preventScroll:true});
    };
    return tile;
}
function drawPartChoices(){
    const choices=el('partChoices');
    choices.hidden=!classSlot;
    if(!classSlot){choices.replaceChildren();return}
    const slot=classSlot;
    const header=makeNode('h4','',slotLabel(slot,classDraft.base));
    const body=makeNode('div','part-options');
    const keys=choiceKeys(slot);
    if(keys.length===1&&keys[0]==='none'){
        body.append(makeNode('p','subtle',modularHull(classDraft.base)?'Fit a turret to open this slot.':'No compatible components.'));
    }else if(slot==='base'){
        for(const family of assemblyFamilies){
            const row=makeNode('div','part-family');
            row.append(makeNode('span','part-role',family));
            const tiles=makeNode('div','part-options');
            tiles.append(...keys.filter(key=>classFamily(key)===family).map(key=>partChoice(slot,key)));
            row.append(tiles);body.append(row);
        }
    }else body.append(...keys.map(key=>partChoice(slot,key)));
    choices.replaceChildren(header,body);
}
function partChoice(slot,key){
    const equipped=classDraft[slot]===key,next=draftWithPart(slot,key),block=partBlock(slot,key,next);
    const button=makeNode('button','part-choice');
    button.dataset.part=key;
    button.setAttribute('aria-pressed',String(equipped));
    button.setAttribute('aria-disabled',String(!!block));
    button.title=block;
    const caption=key==='none'?(equipped?'Empty slot':'Remove '+partName(slot,classDraft[slot])):partName(slot,key);
    button.append(partIcon(slot,key),makeNode('strong','',caption),
        makeNode('span','part-status',equipped?'Equipped':block?(componentUnlocked(state.labs[0],key)?'Over capacity':'Research required'):'Available'));
    const preview=()=>{
        classPreview={next:equipped?classDraft:next,block};
        renderClassPreview();
    };
    const clear=()=>{classPreview=null;renderClassPreview()};
    button.onfocus=button.onpointerenter=preview;
    button.onblur=()=>{if(!button.matches(':hover'))clear()};
    button.onpointerleave=()=>{if(!button.matches(':focus-visible'))clear()};
    button.onclick=()=>{
        if(block){preview();return}
        if(!equipped)classDraft=next;
        classPreview=null;
        showClasses();
        el('partChoices').querySelector('[data-part="'+key+'"]')?.focus({preventScroll:true});
    };
    return button;
}
function renderClassPreview(){
    const current=classProfile(classDraft),active=classPreview?.next||classDraft;
    const spec=classProfile(active,knownDesignParts),shown=spec||current;
    setAttr(el('designPic'),'src',modelImage(classAppearance(active),.58,0));
    const used=[active.turret,...fitFields.map(key=>active[key])].reduce((sum,key)=>sum+fittingWeight(key),0);
    const capacity=balance.formations[active.base].capacity;
    setText(el('designCapacity'),capacity?used+' of '+capacity+' mount points used':'');
    if(shown){
        renderCombatStats(el('estimate'),shown);
        const mobile=mobileArtillery(shown.base);
        if(mobile&&shown.gun==='none'){
            el('designCost').replaceChildren();
            setText(el('designFacility'),'Fit a researched gun to produce this class.');
        }else{
            const interval=vehicleWeapon(shown)?.interval;
            showPrice(el('designCost'),unitPrice(shown),'',' per unit');
            setText(el('designFacility'),shown.seconds+'s production · '+facilityNames[shown.facility]+
                (mobile||shown.level>1?' level '+shown.level:'')+
                (mobile||interval?' · '+(shown.fireInterval??interval)/1000+'s firing interval':''));
        }
    }
    const compare=classPreview?[classPreview.block,designChanges(current,spec)].filter(Boolean).join(' · '):'';
    setText(el('designCompare'),compare);
    const range=el('designRange');
    range.hidden=!shown?.range;
    if(!range.hidden){
        const maximum=Math.max(...['gun','wheelgun','trackgun'].map(k=>missionRanges[k]))+
            Math.max(...Object.values(balance.artillery).map(family=>family.range));
        setAttr(range.querySelector('.range-design'),'r',38*shown.range/maximum);
        setText(el('designRangeText'),'Range '+shown.range+' · Fixed scale 0–'+maximum);
    }
    const design=designFor(classDraft),list=state.labs[0].designs;
    const invalidName=classDraft.name.trim()&&current&&!design&&!(mobileArtillery(classDraft.base)&&classDraft.gun==='none');
    const duplicate=list.some((item,index)=>index!==classIndex&&item.name.toLowerCase()===design?.name.toLowerCase());
    if(invalidName)setText(el('saved'),'Use letters, numbers, spaces, periods, hyphens, or underscores.');
    else if(duplicate)setText(el('saved'),'A class already uses this name.');
    el('saveDesign').disabled=!design||duplicate||!!state.result;
    el('saveClassCopy').hidden=classIndex===null;
    el('saveClassCopy').disabled=!design||!!state.result;
    setText(el('saveDesign'),classIndex===null?'Save class':'Save changes');
}
function showClasses(){
    shownClassUnlocks=state.labs[0].known.length;
    classCampaign=state;
    if(el('designName').value!==classDraft.name)el('designName').value=classDraft.name;
    drawClassTree();
    drawPartChoices();
    renderClassShelf();
    renderClassPreview();
}
function saveClass(copy=false){
    sync();
    const design=designFor(classDraft),list=state.labs[0].designs;
    const index=copy||classIndex===null?list.length:classIndex;
    if(!design||state.result)return;
    if(list.some((item,i)=>i!==index&&item.name.toLowerCase()===design.name.toLowerCase())){
        setText(el('saved'),copy?'Enter a different name for the new class.':'A class already uses this name.');
        el('designName').focus();
        return;
    }
    list[index]=design;
    classIndex=index;
    management=null;
    showClasses();
    setText(el('saved'),design.name+' saved.');
}

el('research').onclick=()=>{showLab();el('lab').showModal()};
function openUnitClasses(){
    mountResearchTree();
    chooseResearchCategory('Unit Classes');
    el('lab').showModal();
}
el('exitLab').onclick=()=>el('lab').close();
el('designName').oninput=()=>{
    classDraft.name=el('designName').value;
    setText(el('saved'),'');
    renderClassPreview();
};
el('newClass').onclick=()=>{
    resetClassEditor();
    showClasses();
    setText(el('saved'),'');
    el('classTree').querySelector('[data-part-slot=base]').focus();
};
el('saveDesign').onclick=()=>saveClass();
el('saveClassCopy').onclick=()=>saveClass(true);
el('startTech').onclick=()=>{
    sync();
    if(beginResearch(state,0,selectedTechnology.get(category)))render();
    else showLab();
};

const partIconImages=new Map();
function partIcon(slot,key){
    if(slot==='base')return imageFor(classAppearance(newClassDraft(key)));
    if(!partIconImages.has(key)){
        const canvas=document.createElement('canvas');canvas.width=28;canvas.height=18;
        const ctx=canvas.getContext('2d');
        const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
        const dark='#424d43',olive='#829078',light='#aab29a',steel='#a4a9a0',tan='#a5916d';
        if(key==='none'){
            for(const [x,y] of [[7,5],[17,5],[7,11],[17,11]])rect(x,y,3,2,'#737d6b');
        }else if(key==='lightTurret'||key==='heavyTurret'){
            const wide=key==='heavyTurret'?2:0;
            rect(6-wide,7,15+wide*2,6,dark);
            rect(8-wide,5,12+wide*2,5,olive);
            rect(10-wide,4,8+wide*2,2,light);
            rect(18+wide,7,5,4,olive);rect(8,12,12,2,'#596858');
            rect(13,5,4,1,'#606f60');
        }else if(key==='standard'||key==='cannon'||balance.artillery[artilleryFamily(key)]){
            const length={standard:16,cannon:19,fieldGun:13,howitzer:16,longHowitzer:20}[artilleryFamily(key)];
            const y=key==='standard'||key==='cannon'?9:8;
            rect(4,8,8,5,dark);rect(5,7,5,3,olive);
            rect(7,y,length,2,steel);rect(16,y,length-10,1,light);
            rect(6+length,y-1,2,4,'#6e786e');
        }else if(['rifle','smg','supportWeapon','crewGun','secondary'].includes(key)){
            const length={rifle:18,smg:13,supportWeapon:19,crewGun:15,secondary:15}[key];
            rect(4,9,length,2,dark);rect(6,8,length-2,1,steel);
            rect(3,10,4,2,key==='rifle'?tan:olive);
            rect(10,10,3,3,olive);
            if(key==='secondary'||key==='crewGun'){rect(12,12,1,3,steel);rect(10,14,6,1,dark)}
            if(key==='supportWeapon'){rect(17,11,1,3,olive);rect(19,12,1,2,olive)}
        }else if(key==='armor'||key==='protection'){
            rect(7,4,15,10,dark);rect(8,5,11,7,olive);rect(8,5,11,1,light);
            rect(9,7,2,1,steel);rect(16,7,2,1,steel);
        }else if(key==='engine'){
            rect(6,6,15,8,dark);rect(7,6,12,5,steel);
            for(let x=9;x<18;x+=3)rect(x,7,1,5,dark);
            rect(19,9,4,3,olive);
        }else{
            rect(8,5,12,10,dark);rect(9,6,10,7,key==='grenades'?olive:tan);
            rect(10,5,7,2,light);rect(12,7,2,6,dark);rect(9,12,10,1,'#776949');
            if(key==='engineer')rect(17,4,2,7,steel);
        }
        partIconImages.set(key,canvas.toDataURL());
    }
    const image=makeNode('img','part-icon');
    image.alt='';
    image.src=partIconImages.get(key);
    return image;
}
