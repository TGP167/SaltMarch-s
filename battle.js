'use strict';

const battleEffectLifetime=1500;
// Effects are drawn on real time, not game time: a volley at 1x would otherwise take an hour to flash. The age of an
// event in real milliseconds at the current speed; it freezes with the simulation while paused.
const effectAge=(s,time)=>(s.time-time)*GAME_MS_PER_SIM_MS/gameSpeed;
// A shell's visible flight in real milliseconds (older saves stored only the landing time).
const shotFlight=shot=>shot.flight??(shot.landsAt===undefined?0:shot.landsAt-shot.time);
const lightSupportVehicle=part=>part.type==='scout'||part.type==='carrier';
function vehicleWeapon(part){
    return lightSupportVehicle(part)&&balance.vehicleWeapons[part.gun??'crewGun']||null;
}
function newBattlefield(){
    return {nextId:1,shots:[],shells:[],scars:[],revision:0};
}
function landWeapon(part){
    if(part.type==='tank'){
        const {gun}=tankFitting(part);
        return gun==='none'?null:{kind:'cannon',gun};
    }
    if(artilleryType(part.type)){
        const gun=fittedArtilleryFamily(part);
        return gun==='none'?null:{kind:'artillery',gun};
    }
    if(part.type==='infantry')return {kind:'small',gun:part.gun||'rifle'};
    if(vehicleWeapon(part)){
        const gun=part.gun??'crewGun';
        return {kind:['standard','cannon'].includes(gun)?'cannon':'small',gun};
    }
    return null;
}
function faceTarget(from,to,fallback){
    const dx=to.x-from.x,dy=to.y-from.y;
    return Math.hypot(dx,dy)<.1?fallback:Math.atan2(dy/.48,dx);
}
let battleSurfaceMasks;
function battleSurface({x,y}){
    if(!battleSurfaceMasks){
        const ctx=document.createElement('canvas').getContext('2d');
        const polygon=points=>{
            const path=new Path2D();
            for(const [i,[px,py]] of points.entries()){
                if(i)path.lineTo(px,py);else path.moveTo(px,py);
            }
            path.closePath();return path;
        };
        const paved=new Path2D(),mud=new Path2D(),bridges=[];
        for(const route of routeList){
            (route.surface==='paved'?paved:mud).addPath(new Path2D(pathData(route.pts)));
            if(route.crossing)bridges.push({path:new Path2D(pathData(route.pts.filter(pt=>pt.crossing))),width:bridgeDeckWidth(route.crossing.kind)});
        }
        ctx.lineJoin='round';
        const river=new Path2D();
        for(const water of [...worldLakes,...waterShapes])river.addPath(polygon(water));
        battleSurfaceMasks={ctx,paved,mud,bridges,land:polygon(worldLandmass),river};
    }
    const {ctx,paved,mud,bridges,land,river}=battleSurfaceMasks;
    if(bridges.some(({path,width})=>{ctx.lineWidth=width;return ctx.isPointInStroke(path,x,y)}))return 'deck';
    if(!ctx.isPointInPath(land,x,y)||ctx.isPointInPath(river,x,y))return 'water';
    ctx.lineWidth=5.3;
    if(ctx.isPointInStroke(paved,x,y))return 'paved';
    ctx.lineWidth=4.4;
    if(ctx.isPointInStroke(mud,x,y))return 'dirt';
    return 'grass';
}

function markBattlefield(field,point,surface,kind,seed){
    if(surface==='water')return;
    const nearby=field.scars.find(mark=>mark.surface===surface&&
        (mark.kind==='scrape')===(kind==='scrape')&&Math.hypot(mark.x-point.x,mark.y-point.y)<(kind==='scrape'?7:2.7));
    const force={small:1,cannon:4,artillery:7,scrape:4}[kind];
    if(nearby){
        const strength=Math.min(14,nearby.strength+force);
        if(strength===nearby.strength)return;
        nearby.strength=strength;
        if(kind==='artillery'||kind==='cannon'&&nearby.kind==='small')nearby.kind=kind;
    }else{
        field.scars.push({x:point.x,y:point.y,surface,kind,seed,strength:force});
        if(field.scars.length>260)field.scars.shift();
    }
    field.revision++;
}

function recordLandShot(s,attacker,part,slot,weapon,origin,hullAngle,size,aim,impact,result,delay=0,launch=null){
    const field=s.battlefield,id=field.nextId++,surface=battleSurface(impact);
    const shot={id,attacker:attacker.id,side:attacker.side,part,slot,...weapon,origin,hullAngle,size,
        aim:faceTarget(origin,aim,hullAngle),impact:{x:impact.x,y:impact.y},surface,
        result,delay,time:s.time,fight:attacker.fight};
    if(launch){
        shot.muzzle=shotMuzzle(shot,2);
        const distance=Math.hypot(shot.muzzle.x-impact.x,shot.muzzle.y-impact.y);
        // The shell is drawn in flight for this many real milliseconds and lands the same span of game time later.
        shot.flight=Math.round(Math.max(620,Math.min(1060,475+distance*2.75)));
        shot.landsAt=s.time+simMsForGame(shot.flight);
        shot.arc=Math.max(8,Math.min(24,7+distance*.075));
        shot.launch=launch;
        field.shells.push(shot);
    }else markBattlefield(field,shot.impact,surface,shot.kind,id);
    field.shots=field.shots.filter(previous=>effectAge(s,previous.time)-shotFlight(previous)<battleEffectLifetime);
    field.shots.push(shot);
    if(field.shots.length>280)field.shots.shift();
    return shot;
}

function recordCloseVolley(s,fight,u,target,active,damage){
    const victim=groundPosition(s,target);
    const pose=s.assets.includes(u)?{...assetPose(u),angle:assetHeading(u)}:unitPosition(s,u);
    const parts=visualRoster(u),layout=figureLayout(parts);
    const result={target:target.id,damage};
    const impactPoint=(kind,i)=>{
        const random=rng(s.battlefield.nextId*9143+fight.id*557);
        const radius=kind==='small'?5.5:4.5;
        const facing=faceTarget(victim,pose,0);
        const center={x:victim.x+Math.cos(facing)*3,y:victim.y+Math.sin(facing)*1.4};
        if(kind==='small'&&i%2===0)center.y-=1.3;
        return {x:center.x+(random()-.5)*radius*2,y:center.y+(random()-.5)*radius*.82};
    };
    for(const [i,part] of parts.entries()){
        if(!active.some(member=>modelFrame(member,0,0).key===modelFrame(part,0,0).key))continue;
        const {x,y,figureSize}=layout[i],origin={x:pose.x+x*pose.scale,y:pose.y+y*pose.scale};
        const weapon=landWeapon(part),delay=Math.min(i,7)*38;
        if(weapon&&(part.attack>0||part.support>0))
            recordLandShot(s,u,part,i,weapon,origin,pose.angle,figureSize*pose.scale,victim,impactPoint(weapon.kind,i),result,delay);
        if(part.type==='tank'&&part.kit==='secondary'&&tankFitting(part).turret!=='none'&&part.support>0&&target.infantry)
            recordLandShot(s,u,part,i,{kind:'small',gun:'secondary',mount:'secondary'},origin,pose.angle,
                figureSize*pose.scale,victim,impactPoint('small',i),result,delay+95);
    }
    // A sustained stationary fight can disturb the position even without cannon fire.
    if(fight.rounds>=3&&target.infantry&&!s.orders[target.id]&&target.approach===undefined&&fight.province!==undefined){
        const surface=battleSurface(victim);
        if(surface==='grass')markBattlefield(s.battlefield,victim,surface,'scrape',fight.id*19);
    }
}

function supportLandShot(s,u,aim,impact,result,launch=null,battery=u){
    const part=roster(battery)[0];
    const weapon=landWeapon(part);
    if(!weapon)return null;
    const parts=visualRoster(u),key=modelFrame(part,0,0).key;
    const slot=Math.max(0,parts.findIndex(p=>modelFrame(p,0,0).key===key));
    const {x,y,figureSize}=figureLayout(parts)[slot],pose=assetPose(u);
    const origin={x:pose.x+x*pose.scale,y:pose.y+y*pose.scale};
    return recordLandShot(s,u,part,slot,weapon,origin,assetHeading(u),figureSize*pose.scale,aim,impact,result,0,launch);
}

function battlefieldFrames(s){
    const shots=s.result?[]:s.battlefield.shots.filter(shot=>effectAge(s,shot.time)-shotFlight(shot)<battleEffectLifetime);
    const actions=new Map(),hit=new Set();
    const activeFights=new Set(s.fights.map(fight=>fight.id));
    for(const shot of shots){
        const age=effectAge(s,shot.time);
        const sinceImpact=age-shotFlight(shot);
        if(sinceImpact>=0&&sinceImpact<340&&shot.result.target&&shot.result.damage>0)hit.add(shot.result.target);
        const elapsed=age-shot.delay;
        const inFight=shot.fight!==undefined&&activeFights.has(shot.fight);
        if(age<0||elapsed>(inFight?VOLLEY_MS:500))continue;
        const key=shot.attacker+'/'+shot.slot;
        const previous=actions.get(key);
        const pulse=flashPulse(shot,elapsed);
        const stage=pulse&&shot.mount!=='secondary'?2:1;
        if(!previous||previous.time!==shot.time){
            actions.set(key,{shots:[shot],stage,aim:shot.aim,time:shot.time});
        }else{
            previous.shots.push(shot);
            previous.stage=Math.max(stage,previous.stage);
        }
    }
    return {shots,actions,hit,muzzles:new Map()};
}
function flashPulse(shot,t){
    if(t<0)return false;
    if(shot.kind!=='small')return t<(shot.kind==='artillery'?116:92);
    const pulse=shot.id%2?76:106;
    return t<47||t>=pulse&&t<pulse+39||shot.id%3===0&&t>=160&&t<189;
}
function battleAngle(part,angle,action){
    return part.type==='tank'||!action?angle:action.aim;
}
function shotMuzzle(shot,stage){
    const action={stage,aim:shot.aim};
    return weaponMuzzle(shot.part,battleAngle(shot.part,shot.hullAngle,action),0,action,shot.mount||'primary',shot.origin,shot.size);
}

// These cells share the two-map-unit grid used by the terrain canvas.
const scarPalettes={
    dirt:{d:'#78664f',s:'#99815f',l:'#b7a17b',g:'#aa946e'},
    paved:{d:'#736c59',s:'#92866c',l:'#c1b498',g:'#ac9f83'},
    grass:{d:'#655b43',s:'#8c7856',l:'#a69a6d',g:'#73825a'},
    deck:{d:'#786e60',s:'#9b8c72',l:'#bfb095',g:'#a79a81'}
};
const scarTiles={
    dirt:[
        ['..l....','.sdsg..','..ddss.','...l.g.'],
        ['...g.l.','..sds..','.g.dds.','..l.s..'],
        ['.l.g...','..sddg.','.s.dss.','....l..']
    ],
    paved:[
        ['.......','.sds.l.','..ddsg.','....s..'],
        ['..l....','.sds...','..gds..','...g.l.'],
        ['....l..','..ssdg.','.g.dds.','....s..']
    ],
    grass:[
        ['..g.l..','.gsdss.','..ddsg.','..gs.l.'],
        ['.g.....','..sdsl.','..gdds.','...s.gg'],
        ['...l.g.','.gsds..','..dds..','..gs.l.']
    ],
    deck:[
        ['....g..','..sdsg.','.g.dds.','.......'],
        ['.......','.g.dds.','..sds..','...g...']
    ],
    scrape:[['..g..g.','sdssdds','..s..g.','.......']]
};
const scarSprites=new WeakMap();
function scarArt(mark){
    const cached=scarSprites.get(mark);
    if(cached?.strength===mark.strength&&cached.kind===mark.kind)return cached.art;
    const {x,y,surface,kind,seed,strength}=mark;
    const centerX=terrainPixel(x),centerY=terrainPixel(y);
    const left=centerX-6,top=centerY-4;
    const {canvas,ctx}=pixelCanvas(16,12,left,top);
    const variants=scarTiles[kind==='scrape'?'scrape':surface];
    const pattern=kind==='small'?[['.......','...s...','..d.g..','.......']]:variants;
    const at=pattern[seed%pattern.length];
    for(const [row,line] of at.entries())for(const [col,ink] of Array.from(line).entries()){
        if(ink==='.'||(kind==='small'&&ink==='g'&&seed%3!==0))continue;
        const dx=left+col*2,dy=top+row*2,ground=battleSurface({x:dx+1,y:dy+1});
        if(ground==='water')continue;
        const color=scarPalettes[ground][ink];
        ctx.globalAlpha=kind==='small'?(ink==='d'?.33:.22):
            ink==='d'?Math.min(.81,.60+strength*.015):ink==='s'?.72:ink==='l'?.76:.46;
        ctx.fillStyle=color;ctx.fillRect(dx,dy,2,2);
    }
    const image=svg('image',{href:canvas.toDataURL(),x:left,y:top,width:16,height:12,
        class:'map-pixel-art','data-scar':surface,'data-scar-kind':kind});
    const art=surface==='deck'?svg('g',{'clip-path':'url(#bridgeScarClip)'},image):image;
    scarSprites.set(mark,{strength,kind,art});
    return art;
}
function drawBattleScars(field,vision){
    setLayer('battleScars',field.scars.filter(vision.sees).map(scarArt).join(''));
}

function effectCells(cells,anchor={x:0,y:0}){
    const visible=new Map();
    for(const [x,y,color] of cells){
        const worldX=terrainPixel(x),worldY=terrainPixel(y);
        visible.set(worldX+'/'+worldY,svg('rect',{x:worldX-anchor.x,y:worldY-anchor.y,width:2,height:2,fill:color}));
    }
    return [...visible.values()].join('');
}
function effectCluster(x,y,pattern,colors){
    return pattern.flatMap((row,dy)=>Array.from(row,(ink,dx)=>ink==='.'?null:[x+dx*2,y+dy*2,colors[Number(ink)]])
        .filter(Boolean));
}
function muzzleArt(shot,muzzle,elapsed){
    const light=shot.kind==='small';
    if(!muzzle)return '';
    let art='';
    const dx=Math.cos(muzzle.angle),dy=Math.sin(muzzle.angle);
    if(flashPulse(shot,elapsed)){
        const bright='#fff1c4',outer='#e5b973';
        const cells=[[muzzle.x,muzzle.y,bright],[muzzle.x+dx*2,muzzle.y+dy*2,outer]];
        if(!light){
            cells.push([muzzle.x+dx*4,muzzle.y+dy*4,bright],
                [muzzle.x+dx*2-dy*2,muzzle.y+dy*2+dx*2,outer]);
            if(shot.id%2===0)cells.push([muzzle.x+dx*2+dy*2,muzzle.y+dy*2-dx*2,outer]);
        }else if(shot.id%3===0){
            for(const distance of [7,9])cells.push([muzzle.x+dx*distance,muzzle.y+dy*distance,'#cead75']);
        }
        art+=svg('g',{'data-muzzle':shot.gun,'data-shot':shot.id,transform:`translate(${muzzle.x} ${muzzle.y})`},
            effectCells(cells,muzzle));
    }
    if(!light&&elapsed>=54&&elapsed<440){
        const stage=Math.min(2,Math.floor((elapsed-54)/120)),start=shotMuzzle(shot,2)||muzzle;
        const x=start.x+Math.cos(start.angle)*(2+stage*2),y=start.y-stage*2;
        const forms=[['.1','00'],['.11','001'],['.1.','00.','..0']];
        art+=svg('g',{opacity:[.72,.56,.33][stage],'data-muzzle-smoke':shot.id},
            effectCells(effectCluster(x,y,forms[stage],['#969184','#b2a896'])));
    }
    return art;
}
function impactArt(shot,elapsed){
    const {id,impact:{x,y},surface,kind}=shot,light=kind==='small',water=surface==='water';
    const life=kind==='artillery'?1000:light?232:590;
    if(elapsed<0||elapsed>=life)return '';
    const p=elapsed/life;
    let cells=[];
    if(water){
        const radius=2+Math.floor(p*5)*2;
        for(let i=0;i<12;i++){
            if(i%4===id%4)continue;
            const angle=i*Math.PI/6;
            cells.push([x+Math.cos(angle)*radius,y+Math.sin(angle)*radius*.45,'#a9c5b8']);
        }
        if(p<.38)cells.push([x,y-4-Math.floor(p*8)*2,'#c3d4c6']);
    }else{
        const ground=scarPalettes[surface],colors=[ground.d,ground.s,ground.l];
        if(light)cells=p<.53?[[x,y-(p<.23?0:2),colors[2]]]:[[x+2,y-2,colors[1]]];
        else{
            const stage=p<.13?0:p<.37?1:p<.66?2:3;
            const stageShapes=[
                {main:['.2.','110'],side:['1']},
                {main:['.2.','211','.10'],side:['.2','10']},
                {main:['.21','110','.0.'],side:['.1','11']},
                {main:['.1.','10.'],side:['1.','.0']}
            ];
            const plume=stageShapes[stage],rise=stage===0?0:stage*2+(kind==='artillery'?2:0);
            cells=effectCluster(x-2,y-2-rise,plume.main,colors)
                .concat(effectCluster(x+2+stage*2,y-rise/2,plume.side,colors));
            if(kind==='artillery'&&elapsed<70)cells.push([x,y,'#f3d798']);
            if(stage===1||stage===2)cells.push([x-4-stage*2,y-rise,colors[0]]);
        }
    }
    return svg('g',{'data-impact':id,'data-impact-surface':surface,opacity:water?1-p:Math.min(.94,(1-p)*1.8)},
        effectCells(cells));
}
function artilleryShellPoint(shot,progress){
    const {muzzle,impact,arc}=shot;
    return {x:muzzle.x+(impact.x-muzzle.x)*progress,
        y:muzzle.y+(impact.y-muzzle.y)*progress-4*arc*progress*(1-progress)};
}
function artilleryShellArt(shot,age){
    const p=age/shotFlight(shot);
    if(p<0||p>=1)return '';
    const {x,y}=artilleryShellPoint(shot,p);
    if(shot.gun==='rocket'){
        // A rocket: a pale body and a long grey smoke trail back towards the launcher.
        const smoke=[.03,.07,.12,.18,.25].flatMap((lag,i)=>{
            if(p<lag)return [];
            const point=artilleryShellPoint(shot,p-lag);
            return svg('rect',{x:point.x-1,y:point.y-1,width:2,height:2,fill:'#c9c4b4',opacity:.6-i*.11});
        }).join('');
        return smoke+svg('g',{'data-shell':shot.id,'data-rocket':'',transform:`translate(${x} ${y})`},
            svg('rect',{x:-1.4,y:-.8,width:2.8,height:1.6,fill:'#5a574a'})+
            svg('rect',{x:-.7,y:-.45,width:1.4,height:.9,fill:'#ffe39a'}));
    }
    const trail=[.024,.048,.078].flatMap((lag,i)=>{
        if(p<lag)return [];
        const point=artilleryShellPoint(shot,p-lag);
        return svg('rect',{x:point.x-.76,y:point.y-.62,width:1.5,height:1.25,fill:'#f5d48e',opacity:.75-i*.21});
    }).join('');
    return trail+svg('g',{'data-shell':shot.id,transform:`translate(${x} ${y})`},
        svg('rect',{x:-1.8,y:-1.55,width:3.6,height:3.1,fill:'#423c2f'})+
        svg('rect',{x:-1.15,y:-.9,width:2.3,height:1.8,fill:'#fff5c6'}));
}
function drawBattleEffects(s,frames,vision){
    let art='';
    for(const shot of frames.shots){
        const age=effectAge(s,shot.time),elapsed=age-shot.delay;
        if(elapsed>=0&&elapsed<515&&(!shot.side||vision.sees(shot.origin))){
            const muzzle=shot.muzzle||frames.muzzles.get(shot.id)||
                shotMuzzle(shot,flashPulse(shot,elapsed)&&shot.mount!=='secondary'?2:1);
            art+=muzzleArt(shot,muzzle,elapsed);
        }
        if(shot.landsAt!==undefined&&age<shotFlight(shot)&&(!shot.side||
            vision.sees(artilleryShellPoint(shot,age/shotFlight(shot)))))art+=artilleryShellArt(shot,age);
        if(!shot.side||vision.sees(shot.impact))art+=impactArt(shot,age-shotFlight(shot));
    }
    setLayer('effects',art+airEffectsArt(s,vision));
    drawBattleScars(s.battlefield,vision);
}
