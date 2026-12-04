'use strict';

function sightRange(u){
    return u.roster?.reduce((range,part)=>Math.max(range,part.hp<=0?0:balance.sight[part.type]),0)??balance.sight[u.type];
}
function sightSources(s,side,formations=[...s.units,...s.assets]){
    return formations.filter(u=>u.side===side&&u.hp>0).map(unit=>({
        unit,point:groundPosition(s,unit),range:sightRange(unit)
    }));
}
function inSight(sources,point){
    return sources.some(({point:origin,range})=>(origin.x-point.x)**2+(origin.y-point.y)**2<=range**2);
}
function areaInSight(s,side,sources,point){
    return s.owners[provinceAt(point)]===side||inSight(sources,point);
}
function visionFor(s,side){
    const formations=[...s.units,...s.assets],sources=sightSources(s,side,formations);
    const engagements=new Set(sources.map(({unit})=>unit.fight).filter(Boolean));
    const sees=point=>areaInSight(s,side,sources,point);
    const visible=new Set(formations.filter(u=>u.hp>0&&(u.side===side||engagements.has(u.fight)||
        sees(groundPosition(s,u)))).map(u=>u.id));
    return {sources,visible,sees};
}

// Explored terrain uses small world-space tiles. Live spotting uses the exact positions above.
const explorationTile=6;
function recordExploration(s,sources=sightSources(s,0)){
    const memory=s.exploration??={rows:new Map(),positions:new WeakMap(),revision:0};
    let changed=false;
    for(const {unit,point,range} of sources){
        const {x,y}=point,step=explorationTile;
        const sample=step/3;
        const key=[Math.floor(x/sample),Math.floor(y/sample),range].join('/');
        if(memory.positions.get(unit)===key)continue;
        memory.positions.set(unit,key);
        for(let rowIndex=Math.floor((y-range)/step);rowIndex<=Math.floor((y+range)/step);rowIndex++){
            const rowTop=rowIndex*step,dy=Math.max(rowTop-y,y-rowTop-step,0);
            const halfWidth=Math.sqrt(range**2-dy**2);
            const start=Math.floor((x-halfWidth)/step),end=Math.floor((x+halfWidth)/step);
            let row=memory.rows.get(rowIndex);
            if(!row)memory.rows.set(rowIndex,row=new Set());
            for(let column=start;column<=end;column++)if(!row.has(column)){
                row.add(column);changed=true;
            }
        }
    }
    if(changed)memory.revision++;
    return memory;
}

function exploredPath(memory){
    const step=explorationTile;
    let path='';
    for(const [y,row] of memory.rows){
        const columns=[...row].sort((a,b)=>a-b);
        for(let i=0;i<columns.length;){
            const start=columns[i++];
            while(columns[i]===columns[i-1]+1)i++;
            path+=`M${start*step} ${y*step}h${(columns[i-1]-start+1)*step}v${step}H${start*step}z`;
        }
    }
    return path;
}
