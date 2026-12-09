'use strict';

const roadKey=r=>r.a+'/'+r.b;
// Road state, one level per route (s.roadLevels): 0 an unmarked unit path, 1 a road, 2 an improved road. The same
// level decides what is painted, what can be built, and how fast units travel. Every road drawn on a fresh map
// (landPlan().roads) starts at level 1.
const roadLevel=(s,r)=>s.roadLevels?.[roadKey(r)]||0;
const premadeRoads=new Set(landPlan().roads.map(r=>r.a+'/'+r.b));
const routeSurface=(s,r)=>roadLevel(s,r)>=1?'paved':'mud';
const roadPieces=new Map(),provinceRoads=provinces.map(()=>[]);
const provinceContext=document.createElement('canvas').getContext('2d');
const landPathData=[worldLandmass,...worldLakes].map(ring=>'M'+ring.map(point=>point.join(' ')).join('L')+'Z').join('');
const worldLandPath=new Path2D(landPathData);
const provinceShapes=provinces.map(({boundary,poly})=>{
    const xs=boundary.map(([x])=>x),ys=boundary.map(([,y])=>y);
    return {path:new Path2D('M'+poly+'Z'),left:Math.min(...xs),right:Math.max(...xs),
        top:Math.min(...ys),bottom:Math.max(...ys)};
});
function provinceAt({x,y}){
    if(!provinceContext.isPointInPath(worldLandPath,x,y,'evenodd'))return -1;
    return provinceShapes.findIndex(({path,left,right,top,bottom})=>
        x>=left&&x<=right&&y>=top&&y<=bottom&&provinceContext.isPointInPath(path,x,y));
}
function mapRoadPieces(){
    const allBorders=internalBorders.flatMap(line=>line.slice(1).map((p,i)=>[line[i],p]));
    for(const route of routeList){
        const pieces=[];
        const xs=route.pts.map(p=>p.x),ys=route.pts.map(p=>p.y);
        const [l,r,t,b]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
        const borders=allBorders.filter(([[x,y],[ex,ey]])=>Math.max(x,ex)>=l&&Math.min(x,ex)<=r&&Math.max(y,ey)>=t&&Math.min(y,ey)<=b);
        for(let i=1;i<route.pts.length;i++){
            const a=route.pts[i-1],b=route.pts[i],dx=b.x-a.x,dy=b.y-a.y,span=route.dist[i]-route.dist[i-1];
            if(span<=0)continue;
            const cuts=[0,1];
            for(const [[x,y],[ex,ey]] of borders){
                const sx=ex-x,sy=ey-y,cross=dx*sy-dy*sx;
                if(Math.abs(cross)<1e-9)continue;
                const t=((x-a.x)*sy-(y-a.y)*sx)/cross,u=((x-a.x)*dy-(y-a.y)*dx)/cross;
                if(t>1e-8&&t<1-1e-8&&u>=-1e-8&&u<=1+1e-8)cuts.push(t);
            }
            cuts.sort((x,y)=>x-y);
            for(let j=1;j<cuts.length;j++){
                const start=cuts[j-1],end=cuts[j];
                if(end-start<1e-8)continue;
                const t=(start+end)/2;
                const province=provinceAt({x:a.x+dx*t,y:a.y+dy*t});
                const f=(route.dist[i-1]+start*span)/route.length,g=(route.dist[i-1]+end*span)/route.length;
                const previous=pieces.at(-1);
                if(previous?.province===province)previous.g=g;
                else pieces.push({province,f,g});
            }
        }
        roadPieces.set(route,pieces);
        for(const p of new Set(pieces.map(piece=>piece.province)))if(p>=0)provinceRoads[p].push(route);
    }
}
mapRoadPieces();

function roadPieceLevel(s,route,piece){
    return Math.max(roadLevel(s,route),s.sites[piece.province]?.roads||0); // site.roads: older province-wide upgrades
}
function roadNetworkLevel(s,p){
    return Math.min(balance.maxRoadLevel,...provinceRoads[p].flatMap(r=>roadPieces.get(r)
        .filter(piece=>piece.province===p).map(piece=>roadPieceLevel(s,r,piece))));
}
// Roads are built one connection at a time along an existing unit path. A route joins two neighbouring provinces,
// so A-B and B-A are the same road (one key), and a road started from either end blocks the other.
const routeByKey=new Map(routeList.map(r=>[roadKey(r),r]));
const roadTargets=p=>routeList.filter(r=>r.a===p||r.b===p);
const roadOther=(route,p)=>route.a===p?route.b:route.a;
function roadBlock(s,p,key){
    const route=routeByKey.get(key);
    if(!route||route.a!==p&&route.b!==p)return 'Choose a neighbouring province joined by a unit path.';
    if(roadLevel(s,route)>=balance.maxRoadLevel)return 'This road is at maximum level.';
    if(s.sites.some(site=>site.job?.roadKey===key))return 'This road is already under construction.';
    return '';
}
// Without a chosen connection: whether any road from this province can still be built.
function roadProjectBlock(s,p){
    if(!roadTargets(p).length)return 'No unit paths leave this province.';
    return roadTargets(p).some(r=>!roadBlock(s,p,roadKey(r)))?'':'Every road from here is at maximum level or under construction.';
}
// baseMs is the whole-route time at normal pace: a number, or a function of the province a piece crosses (terrain).
function roadProfile(s,route,baseMs){
    let elapsed=0;
    const sections=roadPieces.get(route).map(piece=>{
        // A road (level 1) gives paved speed through the surface; each level above it adds the road bonus.
        const rate=(typeof baseMs==='function'?baseMs(piece.province):baseMs)/(1+balance.roadBonus*Math.max(0,roadPieceLevel(s,route,piece)-1));
        const section={...piece,rate,start:elapsed};
        elapsed+=(piece.g-piece.f)*rate;
        return section;
    });
    const total=Math.round(elapsed);
    // Keep whole-route times rounded as before, while retaining the local speed ratios.
    const scale=total/elapsed;
    return {total,sections:sections.map(section=>({...section,rate:section.rate*scale,start:section.start*scale}))};
}
function roadClock(profile,x){
    const section=profile.sections.find(section=>section.g>=x)||profile.sections.at(-1);
    return section.start+(x-section.f)*section.rate;
}
function roadDistance(profile,time){
    const section=profile.sections.find(section=>section.start+(section.g-section.f)*section.rate>=time)||profile.sections.at(-1);
    return Math.max(0,Math.min(1,section.f+(time-section.start)/section.rate));
}
function canonicalFraction(route,origin,f){return origin===route.a?f:1-f}
function roadTimeBetween(profile,route,origin,f,g){
    return Math.abs(roadClock(profile,canonicalFraction(route,origin,g))-roadClock(profile,canonicalFraction(route,origin,f)));
}
function roadPath(route,f,g){
    const start=sampleRoute(route,route.a,f),end=sampleRoute(route,route.a,g);
    return pathData([start,...route.pts.filter((_,i)=>route.dist[i]>f*route.length&&route.dist[i]<g*route.length),end]);
}
