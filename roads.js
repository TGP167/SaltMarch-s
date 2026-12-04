'use strict';

const roadKey=r=>r.a+'/'+r.b;
const roadLevel=(s,r)=>s.roadLevels?.[roadKey(r)]||0; // Older saves bought whole routes.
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
    return Math.max(roadLevel(s,route),s.sites[piece.province]?.roads||0);
}
function roadNetworkLevel(s,p){
    return Math.min(balance.maxRoadLevel,...provinceRoads[p].flatMap(r=>roadPieces.get(r)
        .filter(piece=>piece.province===p).map(piece=>roadPieceLevel(s,r,piece))));
}
function roadProjectBlock(s,p){
    if(!provinceRoads[p]?.length)return 'No roads cross this province.';
    return roadNetworkLevel(s,p)>=balance.maxRoadLevel?'Road Network is at maximum level.':'';
}
function roadProfile(s,route,baseMs){
    let elapsed=0;
    const sections=roadPieces.get(route).map(piece=>{
        const rate=baseMs/(1+balance.roadBonus*roadPieceLevel(s,route,piece));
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
