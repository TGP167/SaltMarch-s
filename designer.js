'use strict';
const fitFields=['gun','kit','armor','engine'];
const classBaseLabels={light:'Light Tracked Chassis',medium:'Medium Tracked Chassis',heavy:'Heavy Tracked Chassis',wheeled:'8x8 Wheeled Chassis',
    scout:'Lynx Scout Hull',carrier:'8x8 Wheeled Chassis',truck:'Ferret Chassis',hauler:'Ferret Chassis'};
const classBaseName=base=>classBaseLabels[base]||baseNames[base];
// The 8x8 chassis is one lower hull with a swappable upper module: the carrier module makes the Marten (base 'carrier'),
// the gun hull module takes a turret (base 'wheeled'). Saved classes keep those two bases.
const hullModules={carrierModule:'carrier',gunHull:'wheeled'};
const eightWheel=base=>base==='carrier'||base==='wheeled';
const slotKey=slot=>slot==='module'?(classDraft.base==='carrier'?'carrierModule':'gunHull'):
    slot==='base'&&classDraft.base==='carrier'?'wheeled':classDraft[slot];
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
    Infantry:['infantry'],Armoured:['light','scoutChassis','wheeled','truckChassis'],Artillery:['gun','wheelgun','trackgun'],Air:['fighter','bomber','heavyBomber','transport'],Naval:['cutter']
};
const componentUse={
    ...Object.fromEntries(Object.keys(balance.aircraft).map(k=>[k,airDescription(k)+'. Produced at an Airfield.'])),
    fighterUpgrade:'Interceptors: attack +25%, speed +10%, range +15%, for propeller and jet aircraft alike. Leads to the jet interceptor.',
    bomberUpgrade:'Tactical bombers: attack +25%, speed +10%, range +15%, for propeller and jet aircraft alike. Leads to the jet bomber.',
    heavyBomberUpgrade:'Strategic bombers: speed +15%, range +20%, for propeller and jet aircraft alike. Leads to the jet strategic bomber.',
    transportCargo:'Universal transports: cargo capacity +4, enough for a heavy tank with a light escort.',
    transportRange:'Universal transports: speed +25%, range +30%.',
    infantry:'Service rifles and standard infantry training are available at campaign start.',
    smg:'A compact weapon trades protection for speed and a stronger attack.',
    supportWeapon:'A heavier weapon improves attack and province defense at the cost of speed.',
    lightPack:'A smaller pack makes infantry faster and less durable.',
    protection:'Protective gear raises HP and province defense and reduces speed.',
    engineer:'Engineers travel faster in mud.',
    grenades:'Grenades add attack against infantry.',
    light:'A quick-to-build tracked chassis with three mount points.',
    lightTurret:'A one-point turret shell. Fit a separately researched main gun to arm it.',
    mediumTurret:'A sloped one-point turret with extra armor for medium and heavy tracked vehicles. Carries the standard gun.',
    heavyTurret:'A two-point turret shell for medium and heavy tracked vehicles.',
    standard:'A main gun that fits either turret in the class designer.',
    truckChassis:'A cheap truck from the Bracken works: armoured cab, one steered axle and two dual-tyred rear axles. Faster than the Marten on roads, slower in mud, no gun.',
    troopModule:'A covered troop bed for up to eight infantry: the Ferret Carrier. Unlocks it at Tank Factory level 1.',
    haulerModule:'A flatbed with a winch that tows one towed gun: the Ferret Hauler. Unlocks it at Tank Factory level 1.',
    trailer:'A lowboy trailer for the Ferret Hauler: fitted in Unit Classes, it lets the hauler carry one tank at truck road speed.',
    scoutChassis:'A compact four-wheel recon vehicle on two axles. Unlocks the bare Lynx Scout at Tank Factory level 1. Two mount points: fit a light roof gun, appliqué armor or an engine upgrade in Unit Classes.',
    wheeled:'The lower hull of an eight-wheel vehicle on four axles. It opens two hull modules; in Unit Classes the chassis takes one of them.',
    carrierModule:'A raised troop compartment for up to four infantry on the 8x8 chassis: the Marten Carrier. Three mount points. Unlocks the bare Marten Carrier at Tank Factory level 1.',
    gunHull:'A low hull extension with a turret ring on the 8x8 chassis. Takes the Light turret.',
    supportTurret:'A small machine-gun turret for the Marten Carrier. Hits harder and further than the roof gun, and the troop compartment stays free.',
    medium:'More room for equipment and better mud mobility. Requires Tank Factory level 2 to produce.',
    heavy:'Four mount points and the highest base HP. Requires Tank Factory level 2 to produce.',
    cannon:'A heavier main gun. Requires the heavy turret and one additional mount point.',
    armor:'Bolted appliqué blocks on the skirts and turret. Adds HP and protection, uses a mount point and slows the vehicle.',
    compositeArmor:'Thicker composite skirts, nose wedge and turret modules. The most HP and protection, but two mount points, slower on roads and in mud, and costly in Steel.',
    engine:'A more powerful engine with a raised intake and twin exhausts. Faster on every surface at a higher Fuel cost.',
    suspension:'Hydraulic dampers on the road wheels. Much faster in mud and off-road, slightly slower on paved roads. Independent of the engine line.',
    mineFlail:'Replaces the turret on the Light or Heavy Tank Chassis with a low casemate, a front chain flail and a dozer blade. Takes the roof weapon station but no main gun. Produced at a Tank Factory. Minefields are not in this campaign yet, so the flail only marks the vehicle as a mine clearer for future engineering missions.',
    thermobaric:'A 24-tube thermobaric launcher on a turntable: an eight-rocket salvo at short range, then the longest reload. Fits the Medium Cairn chassis only. Produced at an Ordnance Works.',
    secondary:'Adds attack against infantry and uses one mount point.',
    howitzer:'A longer-range gun with a slower firing cycle. Fits Ridge towed artillery.',
    longHowitzer:'The longest-range Ridge gun. Requires Ordnance Works level 2.',
    wheelgun:'A wheeled cab and rear gun platform. Research a Bracken gun to arm a Unit Class.',
    trackgun:'A bare tracked hull with a deck and an empty top mount. Research a Cairn gun or the rocket launcher to arm a Unit Class.',
    cairnMedium:'A longer, wider and taller Cairn hull built to carry the thermobaric launcher: more HP, slower. Research the Thermobaric Rocket Launcher to arm a Unit Class.',
    cairnRocket:'Replaces the gun with a bank of launcher pods: a six-rocket salvo, then a long reload. Fits the Cairn tracked hull only.'
};
// The tab whose tree holds a project, so prerequisites from another tab can say where they are.
function techCategory(key){
    let k=key;
    while(parents[k])k=parents[k];
    return Object.entries(researchCategories).find(([,roots])=>roots.includes(k))?.[0];
}
const requirementLabel=(key,need)=>techLabel(need)+(techCategory(need)!==techCategory(key)?' ('+techCategory(need)+' tab)':'');
const childTech=k=>Object.keys(projects).filter(key=>parents[key]===k&&campaignAllows(key));
const slotNodes=[];
let inspectedTech;
const designStats=[['maxHp','HP','health'],['defense','province defense','protection'],
    ['speed','pace','speed'],['mud','mud multiplier','speed'],['range','range','range'],['fireInterval','volley interval','time'],
    ['seconds','build time','time'],['capacity','capacity','mounts'],['load','capacity used','mounts']];
function unitPrice(spec){
    // The same per-unit price production charges, Food, Equipment and Recruits included.
    const price=stockRecord(blueprintBalance(spec).slice(1)),[food=0,equipment=0,recruits=0]=balance.recruitment[spec.type]||[];
    price.food+=food;price.equipment+=equipment;price.recruits+=recruits;
    return price;
}
function designDifferences(before,after){
    if(!before||!after)return [];
    const format=(key,value)=>key==='fireInterval'?duration(value):key==='seconds'?duration(value*1000):String(value);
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
// A project with nothing to compare against (a chassis, a first gun) lists the unit's own statistics in the same table.
function designStatRows(spec){
    const format=(key,value)=>key==='fireInterval'?duration(value):key==='seconds'?duration(value*1000):String(value);
    const rows=designStats.filter(([key])=>spec[key]).map(([key,label,icon])=>({label,icon,value:format(key,spec[key])}));
    const stats=formationStats(spec);
    for(const key of ['protection','antiInfantry','antiArmor','penetration'])
        if(stats[key]!==undefined&&stats[key]!=='')rows.push({label:statDefinitions[key][0],icon:key,value:stats[key]||'—'});
    const price=unitPrice(spec);
    for(const key of resources)if(price[key])rows.push({label:resourceNames[key],resource:key,value:price[key]});
    return rows;
}
function renderTechComparison(before,after){
    const table=el('techCompare'),summary=el('techSummary'),diff=designDifferences(before,after);
    const own=!diff.length&&after?designStatRows(after):[];
    const rows=diff.length?diff:own;
    table.hidden=!rows.length;
    summary.hidden=true;
    setText(table.caption,diff.length?'Fitted unit comparison':'Unit statistics');
    const head=table.tHead.rows[0];
    head.cells[1].hidden=head.cells[2].hidden=false;
    setText(head.cells[1],diff.length?'Current':'Value');
    head.cells[2].hidden=!diff.length;
    table.tBodies[0].replaceChildren(...rows.map(({label,icon,resource,current,upgrade,value})=>{
        const row=makeNode('tr'),heading=makeNode('th');
        heading.scope='row';
        const name=label[0].toUpperCase()+label.slice(1)+(resource?' per unit':'');
        heading.append(resource?resourceIcon(resource):statIcon(icon),makeNode('span','',name));
        row.append(heading,...(diff.length?[makeNode('td','',String(current)),makeNode('td','',String(upgrade))]:[makeNode('td','',String(value))]));
        return row;
    }));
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
    // The wheeled hulls research their whole vehicle, shown bare.
    const hullOf={scoutChassis:'scout',carrierModule:'carrier',truckChassis:'truck',troopModule:'truck',haulerModule:'hauler'};
    if(hullOf[k])return sampleDesign(hullOf[k],'none');
    if(k==='trailer')return sampleDesign('hauler','none','trailer');
    if(k==='gunHull')return sampleDesign('wheeled','none','none','none','none','none');
    if(k==='supportTurret')return sampleDesign('carrier','supportTurret');
    if(modularHull(k))return sampleDesign(k,'none','none','none','none','none');
    if(Object.hasOwn(baseNames,k))return sampleDesign(k);
    if(['lightTurret','mediumTurret','heavyTurret'].includes(k))
        return sampleDesign({lightTurret:'light',mediumTurret:'medium',heavyTurret:'heavy'}[k],'none','none','none','none',k);
    if(k==='cannon')return sampleDesign('heavy','cannon');
    if(k==='secondary')return sampleDesign('light','none','secondary','none','none','lightTurret');
    // Protection and mobility packages are shown fitted to the gun tank; role mounts on the bare hull.
    if(['armor','compositeArmor'].includes(k))return sampleDesign('light','standard','none',k,'none','lightTurret');
    if(['engine','suspension'].includes(k))return sampleDesign('light','standard','none','none',k,'lightTurret');
    if(roleMounts.includes(k))return sampleDesign('light','none','none','none','none',k);
    if(k==='standard')return sampleDesign('light');
    return null;
}
// Air improvement cards show their family's propeller aircraft in the state the upgrade is about: engines running for
// performance, the cargo ramp lowered for capacity.
const airUpgradeModels={fighterUpgrade:['fighter',{blade:0}],bomberUpgrade:['bomber',{blade:0}],heavyBomberUpgrade:['heavyBomber',{blade:0}],
    transportCargo:['transport',{gear:1,ramp:1}],transportRange:['transport',{blade:0}]};
function techModel(k){
    if(airUpgradeModels[k]){const [type,pose]=airUpgradeModels[k];return {type,side:0,...pose,previewZoom:aircraftPreviewZoom(type)}}
    const spec=techDesign(k);
    return spec?{...spec,side:0,...k==='wheeled'||k==='truckChassis'?{bareChassis:true}:{},previewZoom:spec.base==='scout'?1.45:spec.base==='carrier'?1.15:1}:craft[k]?{type:k,side:0,...(balance.aircraft[k]?{previewZoom:aircraftPreviewZoom(k)}:{})}:{type:'tank',side:0,base:'light',gun:'bare'};
}
function mountResearchTree(){
    if(researchPanes.size)return;
    // The tree pans by dragging with the left button; a press that barely moves is still a click on a project.
    function dragToPan(pane){
        let drag=null;
        pane.addEventListener('pointerdown',e=>{
            if(e.button===0)drag={x:e.clientX,y:e.clientY,left:pane.scrollLeft,top:pane.scrollTop,id:e.pointerId,moved:false};
        });
        pane.addEventListener('pointermove',e=>{
            if(!drag)return;
            const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
            if(!drag.moved){
                if(Math.hypot(dx,dy)<5)return;
                drag.moved=true;pane.setPointerCapture(drag.id);pane.classList.add('dragging');
            }
            pane.scrollLeft=drag.left-dx;pane.scrollTop=drag.top-dy;
        });
        const end=()=>{
            if(drag?.moved){
                pane.classList.remove('dragging');
                const swallow=e=>{e.stopPropagation();e.preventDefault()};
                pane.addEventListener('click',swallow,{capture:true,once:true});
                setTimeout(()=>pane.removeEventListener('click',swallow,{capture:true}));
            }
            drag=null;
        };
        pane.addEventListener('pointerup',end);pane.addEventListener('pointercancel',end);
    }
    const tabs=el('researchTabs'),projectsPane=el('projects');
    handleTabKeys(tabs);
    for(const [name,roots] of Object.entries(researchCategories)){
        const keys=roots.filter(k=>k==='infantry'||projects[k]&&campaignAllows(k));
        if(!keys.length)continue;
        const pane=makeNode('section','tech-scroll');
        const board=makeNode('div','tech-board');
        pane.id='research-'+name.toLowerCase();
        pane.append(board);projectsPane.append(pane);dragToPan(pane);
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
    const width=158,height=94,stepX=200,stepY=112,margin=18,gutter=96;
    // Columns are game days: each card sits under the day its research opens (researchDay), and every tab spans the
    // same days. Prerequisites open on earlier days, so the tree still reads left to right.
    const days=Math.max(...Object.keys(projects).filter(campaignAllows).map(researchDay));
    // Each root (a chassis, a carriage) gets its own block of rows holding its whole branch, so one chassis's cards
    // never sit on another's rows and every line stays beside the card it comes from.
    const lanes=roots.map(root=>{const keys=[],walk=key=>{keys.push(key);childTech(key).forEach(walk)};walk(root);return {keys}});
    // Rows: a card continues its prerequisite's row when it can, else takes the first row in its lane that is free
    // from the column after its earliest prerequisite to its own. Lines then run along that empty stretch of the
    // row and turn only in the gaps between columns, so no line crosses a card.
    const entries=new Map();
    let top=margin;
    for(const lane of lanes){
        if(!lane.keys.length)continue;
        lane.top=top;
        const rows=[];
        for(const key of lane.keys){
            const day=researchDay(key),needs=prerequisites(key).filter(need=>entries.has(need));
            const from=Math.min(day,...needs.map(need=>researchDay(need)+1));
            const parent=entries.get(parents[key]);
            // Off its parent's row a card also needs the parent's column clear, so it never lines up beside a card
            // from another branch (Standard gun beside Appliqué armor).
            const start=row=>row===parent?.row||!needs.length?from:from-1;
            const free=row=>{for(let d=start(row);d<=day;d++)if(rows[row]?.has(d))return false;return true};
            const row=[...(parent?.lane===lane?[parent.row]:[]),...rows.keys(),rows.length].find(free);
            rows[row]??=new Set();
            for(let d=start(row);d<=day;d++)rows[row].add(d);
            entries.set(key,{key,lane,row,y:lane.top+row*stepY});
        }
        lane.rows=rows.length;
        top=lane.top+rows.length*stepY;
    }
    const dayLeft=day=>gutter+(day-1)*stepX;
    const x=key=>dayLeft(researchDay(key))+(stepX-width)/2;
    const y=key=>entries.get(key).y;
    const w=gutter+days*stepX,h=top-(stepY-height)+margin;
    // The day header scrolls sideways with the board and stays on top when the tree scrolls down.
    const header=makeNode('div','tech-days'),today=makeNode('div','tech-today');
    today.append(makeNode('span','','Today'),makeNode('b','tech-today-day'));
    header.style.width=w+'px';header.append(today);
    for(let day=1;day<=days;day++){
        const label=makeNode('span','tech-day','Day '+day),column=makeNode('div','tech-column');
        label.dataset.day=column.dataset.day=day;
        label.style.cssText=column.style.cssText='left:'+dayLeft(day)+'px;width:'+stepX+'px';
        header.append(label);board.append(column);
    }
    board.before(header);
    board.style.width=w+'px';board.style.height=h+'px';
    const svgNS='http://www.w3.org/2000/svg';
    const connectors=document.createElementNS(svgNS,'svg');
    connectors.setAttribute('viewBox','0 0 '+w+' '+h);
    connectors.setAttribute('width',w);
    connectors.setAttribute('height',h);
    connectors.setAttribute('class','tech-connectors');
    connectors.setAttribute('aria-hidden','true');
    board.append(connectors);
    const trunks=new Map();
    for(const {key} of entries.values()){
        for(const need of prerequisites(key)){
            if(!entries.has(need))continue;
            // Lines from one card share its trunk; lines from different cards through the same gap sit side by side.
            const gapDay=researchDay(need),slot=trunks.get(gapDay)??new Map();
            trunks.set(gapDay,slot);
            if(!slot.has(need))slot.set(need,slot.size);
            const offset=((slot.get(need)%5)-2)*5,second=need!==parents[key];
            const start=x(need)+width,turn=start+(stepX-width)/2+offset,level=second?.7:.5;
            const link=document.createElementNS(svgNS,'path');
            link.setAttribute('d','M'+start+' '+(y(need)+height*level)+'H'+turn+'V'+(y(key)+height*level)+'H'+x(key));
            if(second)link.setAttribute('class','tech-requirement-link');
            connectors.append(link);
        }
    }
    for(const {key} of entries.values()){
        const card=makeNode('button','tech-card');
        const title=makeNode('strong','',techLabel(key)),status=makeNode('span','tech-state');
        card.dataset.tech=key;
        card.style.cssText='left:'+x(key)+'px;top:'+y(key)+'px;width:'+width+'px;height:'+height+'px';
        card.append(imageFor(techModel(key)),title,status);
        // A prerequisite on another tab has no line: a tag on the card names it and its tab.
        const away=prerequisites(key).filter(need=>!entries.has(need));
        if(away.length){
            const tag=makeNode('span','tech-cross','+ '+away.map(need=>techCategory(need)).join(', '));
            tag.title='Also requires '+away.map(need=>requirementLabel(key,need)).join(' and ');
            card.append(tag);
        }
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
    const today=campaignDay(state);
    for(const node of el('projects').querySelectorAll('.tech-today-day'))setText(node,'Day '+today);
    for(const node of el('projects').querySelectorAll('.tech-day,.tech-column'))node.classList.toggle('today',Number(node.dataset.day)===today);
    for(const [key,{card,status}] of techButtons){
        const stage=componentUnlocked(lab,key)?'Complete':
            lab.jobs.some(job=>job?.key===key)?'Researching':today<researchDay(key)?'Scheduled':ready(lab,key)?'Available':'Locked';
        setText(status,stage==='Scheduled'?'Available Day '+researchDay(key):stage);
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
        // Rendered a little further out so long guns and wings stay inside the render before it is cropped.
        const model=techModel(k),pic=el('techPic'),key=modelImage(model,.58,0),src=modelImage({...model,previewZoom:(model.previewZoom||1)*.72},.58,0);
        // data-model names the plain render (the one the tree card shows); the picture is the zoomed-out crop.
        if(pic.dataset.model!==key){pic.dataset.model=key;fittedSrc(src,fitted=>{if(pic.dataset.model===key)pic.src=fitted})}
        el('techPic').alt=techLabel(k)+' model';
        setText(el('techTitle'),techLabel(k));
        const spec=techDesign(k);
        const effect=mobileArtilleryGuns[k]?'Fits '+classBaseName(spec.base)+' only. Requires Ordnance Works level '+spec.level+' for production.':
            componentUse[k]||(craft[k]?'Unlocks '+(baseNames[k]||craft[k][0])+
            ' for '+facilityNames[unitFacility(k)]+' production.':'');
        // The comparison: the same vehicle without this component (composite armor against appliqué).
        const without={armor:'none',compositeArmor:'armor',engine:'none',suspension:'none'}[k];
        const previous=spec&&!mobileArtillery(k)&&!legacyHull[k]&&(k==='supportTurret'?sampleDesign('carrier','none'):modularHull(k)?(k==='light'?null:techDesign('light')):
            roleMounts.includes(k)?techDesign('light'):
            without!==undefined?sampleDesign('light','standard','none',k.endsWith('rmor')?without:'none',k.endsWith('rmor')?'none':without,'lightTurret'):
            ['lightTurret','mediumTurret','heavyTurret'].includes(k)?techDesign(spec.base):
            k==='standard'||k==='cannon'||k==='secondary'?techDesign(k==='cannon'?'heavyTurret':'lightTurret'):
            sampleDesign(spec.base));
        renderTechComparison(previous,spec);
        setText(el('techDetail'),[effect,child.length?'Leads to '+child.join(', ')+'.':''].filter(Boolean).join(' '));
        setText(el('techPrerequisite'),prerequisites(k).map(need=>requirementLabel(k,need)).join(' and ')||'None');
        showPrice(el('techPrice'),researchPrice(k),k==='infantry'?'—':'');
        setText(el('techDuration'),projects[k]?duration(projects[k][1]*1000)+' of game time':'Complete at campaign start');
        setText(el('techDay'),projects[k]?'Day '+researchDay(k):'Campaign start');
    }
    const lock=researchBlock(state,0,k,false)||shortageText(state,0,researchPrice(k));
    setText(el('techLock'),lock);
    el('techLock').hidden=!lock;
    setAttr(el('startTech'),'aria-disabled',!!lock);
}
let shownClassUnlocks,classCampaign;
const slotNames={base:'Formation',turret:'Turret / Mount',gun:'Primary gun',kit:'Equipment',armor:'Protection',engine:'Engine / Mobility'};
const assemblyFamilies=['Infantry','Armoured','Artillery'];
function classFamily(base){
    return base==='infantry'?'Infantry':artilleryType(base)?'Artillery':'Armoured';
}
// A saved class's family: a light hull carrying the launcher is artillery.
const designFamily=design=>classFamily(design.base);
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
    if(slot==='module')return {...newClassDraft(hullModules[key]),name:classDraft.name};
    // The 8x8 starts with whichever module is researched, the gun hull first.
    if(key==='wheeled'&&!componentUnlocked(state.labs[0],'gunHull')&&componentUnlocked(state.labs[0],'carrierModule'))key='carrier';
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
        info.append(makeNode('strong','',design.name),makeNode('span','class-family',designFamily(design)),stats);
        card.append(imageFor(classAppearance({...design,turret:tankFitting(design).turret})),info);
        card.onclick=()=>{loadClass(index);el('classCards').querySelector('[data-class-index="'+index+'"]')?.focus({preventScroll:true})};
        return card;
    }):[makeNode('p','class-empty','Saved classes appear here.')]));
}
function slotLabel(slot,base){
    if(slot==='module')return 'Hull Module';
    if(slot==='base')return classFamily(base)==='Armoured'||mobileArtillery(base)?'Chassis':base==='gun'?'Carriage':'Formation';
    if(slot==='kit'&&classFamily(base)==='Armoured')return 'Auxiliary Equipment';
    if(slot==='gun'&&lightSupportVehicle({type:base}))return 'Roof Mount';
    return slot==='gun'&&!modularHull(base)?'Weapon':slotNames[slot];
}
function partName(slot,key){
    if(slot==='base')return classBaseName(key);
    return slot==='module'?techLabel(key):fittingNames[key];
}
function choiceKeys(slot){
    if(slot==='base')return Object.keys(baseNames).filter(key=>key!=='carrier'&&key!=='truck'&&(key==='infantry'||projects[hullResearch[key]??key]&&campaignAllows(key)));
    if(slot==='module')return Object.keys(hullModules);
    if(slot==='turret')return turretOptions(classDraft.base);
    return fittingOptions(classDraft.base,classDraft.turret)[fitFields.indexOf(slot)];
}
function partBlock(slot,key,next){
    const lab=classLab(next),research=partResearch(slot,key);
    if(!componentUnlocked(lab,research)){
        const missing=prerequisites(research).filter(p=>!componentUnlocked(lab,p));
        const tab=techCategory(research)!=='Armoured'&&classFamily(next.base)==='Armoured'?' on the '+techCategory(research)+' tab':'';
        return 'Research '+techLabel(research)+tab+(missing.length?' after '+missing.map(techLabel).join(' and '):'')+'.';
    }
    const capacity=balance.formations[next.base].capacity;
    const used=[next.turret,...fitFields.map(field=>next[field])].reduce((sum,fitting)=>sum+fittingWeight(fitting),0);
    if(capacity&&used>capacity){
        const short=used-capacity;
        return 'Uses '+used+' of '+capacity+' mount points. Free '+short+' mount point'+(short===1?'':'s')+' to fit it.';
    }
    return '';
}
const partResearch=(slot,key)=>slot==='base'?(key==='wheeled'?key:hullResearch[key]??key):key;
function drawClassTree(){
    const base=classDraft.base,branches=makeNode('div','assembly-branches');
    const lane=(slots)=>{
        const branch=makeNode('div','assembly-lane');
        branch.dataset.branch=slots[0];
        branch.append(...slots.map(partSlot));
        branches.append(branch);
    };
    lane([...eightWheel(base)?['module']:[],...modularHull(base)?['turret','gun']:['gun']]);
    for(const slot of ['engine','armor','kit'])if(choiceKeys(slot).length>1||classFamily(base)==='Armoured')lane([slot]);
    el('classTree').replaceChildren(partSlot('base'),branches);
}
function partSlot(slot){
    const key=slotKey(slot),base=classDraft.base;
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
        body.append(makeNode('p','subtle',roleMounts.includes(classDraft.turret)?fittingNames[classDraft.turret]+' has no '+(slot==='gun'?'main gun':'room for this')+'.':
            modularHull(classDraft.base)?'Fit a turret to open this slot.':'No compatible components.'));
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
    const equipped=slotKey(slot)===key,next=draftWithPart(slot,key),block=partBlock(slot,key,next);
    const button=makeNode('button','part-choice');
    button.dataset.part=key;
    button.setAttribute('aria-pressed',String(equipped));
    button.setAttribute('aria-disabled',String(!!block));
    button.title=block;
    const caption=key==='none'?(equipped?'Empty slot':'Remove '+partName(slot,classDraft[slot])):partName(slot,key);
    button.append(partIcon(slot,key),makeNode('strong','',caption),
        makeNode('span','part-status',equipped?'Equipped':block?(componentUnlocked(state.labs[0],partResearch(slot,key))?'Over capacity':'Research required'):'Available'));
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
        if(mobileArtillery(shown.base)&&shown.gun==='none'){
            el('designCost').replaceChildren();
            setText(el('designFacility'),'Fit a researched gun to produce this class.');
        }else{
            const interval=vehicleWeapon(shown)?.interval;
            showPrice(el('designCost'),unitPrice(shown),'',' per unit');
            setText(el('designFacility'),duration(shown.seconds*1000)+' production · '+facilityNames[shown.facility]+
                (mobile||shown.level>1?' level '+shown.level:'')+
                (mobile||interval?' · fires every '+duration(shown.fireInterval??interval):'')+
                (shown.mineClearing?' · mine clearing (no minefields in this campaign yet)':''));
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
    if(slot==='base'||slot==='module')return imageFor(classAppearance(newClassDraft(hullModules[key]??key)));
    if(!partIconImages.has(key)){
        const canvas=document.createElement('canvas');canvas.width=28;canvas.height=18;
        const ctx=canvas.getContext('2d');
        const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
        const dark='#424d43',olive='#829078',light='#aab29a',steel='#a4a9a0',tan='#a5916d';
        if(key==='none'){
            for(const [x,y] of [[7,5],[17,5],[7,11],[17,11]])rect(x,y,3,2,'#737d6b');
        }else if(key==='supportTurret'){
            rect(8,9,12,5,dark);rect(9,7,10,4,olive);rect(10,6,5,2,light);
            rect(18,8,8,1,steel);rect(17,7,2,3,dark);rect(9,13,10,1,'#596858');
        }else if(key==='lightTurret'||key==='mediumTurret'||key==='heavyTurret'){
            const wide=key==='heavyTurret'?2:key==='mediumTurret'?1:0;
            rect(6-wide,7,15+wide*2,6,dark);
            rect(8-wide,5,12+wide*2,5,olive);
            rect(10-wide,4,8+wide*2,2,light);
            rect(18+wide,7,5,4,olive);rect(8,12,12,2,'#596858');
            rect(13,5,4,1,'#606f60');
        }else if(key==='standard'||key==='cannon'||balance.artillery[artilleryFamily(key)]){
            const length={standard:16,cannon:19,fieldGun:13,howitzer:16,longHowitzer:20,rocket:0}[artilleryFamily(key)];
            if(!length){
                // Launcher pods on a raised cradle.
                rect(6,12,14,2,dark);rect(9,9,8,3,olive);
                for(const [x,y] of [[5,4],[12,4],[5,7],[12,7]]){rect(x,y,7,3,olive);rect(x+1,y+1,1,1,dark);rect(x+3,y+1,1,1,dark);rect(x+5,y+1,1,1,dark)}
            }else{
                const y=key==='standard'||key==='cannon'?9:8;
                rect(4,8,8,5,dark);rect(5,7,5,3,olive);
                rect(7,y,length,2,steel);rect(16,y,length-10,1,light);
                rect(6+length,y-1,2,4,'#6e786e');
            }
        }else if(['rifle','smg','supportWeapon','crewGun','secondary'].includes(key)){
            const length={rifle:18,smg:13,supportWeapon:19,crewGun:15,secondary:15}[key];
            rect(4,9,length,2,dark);rect(6,8,length-2,1,steel);
            rect(3,10,4,2,key==='rifle'?tan:olive);
            rect(10,10,3,3,olive);
            if(key==='secondary'||key==='crewGun'){rect(12,12,1,3,steel);rect(10,14,6,1,dark)}
            if(key==='supportWeapon'){rect(17,11,1,3,olive);rect(19,12,1,2,olive)}
        }else if(key==='mineFlail'){
            // Casemate, arm, rotor and hanging chains.
            rect(3,8,10,5,dark);rect(4,6,8,3,olive);rect(12,7,9,2,olive);rect(20,7,4,3,steel);
            for(let x=19;x<26;x+=2)rect(x,10,1,5,dark);rect(14,12,2,4,tan);
        }else if(key==='thermobaric'){
            // Raised launcher box with its tube faces.
            rect(4,12,14,3,dark);rect(7,10,6,2,olive);rect(6,4,15,6,olive);rect(20,3,4,8,dark);
            for(const [x,y] of [[21,4],[21,7],[23,4],[23,7]])rect(x,y,1,2,steel);
        }else if(key==='armor'||key==='protection'||key==='compositeArmor'){
            rect(7,4,15,10,dark);rect(8,5,11,7,olive);rect(8,5,11,1,light);
            rect(9,7,2,1,steel);rect(16,7,2,1,steel);
            if(key==='compositeArmor'){rect(5,6,2,8,olive);rect(20,6,3,8,olive);rect(8,9,11,1,light)}
        }else if(key==='suspension'){
            for(const x of [5,12,19]){rect(x,10,5,5,dark);rect(x+1,11,3,3,olive)}
            for(const x of [7,14,21])rect(x,5,2,5,steel);rect(4,4,21,2,olive);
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
