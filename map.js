'use strict';
const landmarkNames = ['Brinehook','Larch Vale','Ashen Tor','Frostcap','Highwatch','Eastmere','Copper Gate','Emberhold','Reedhaven','Mossbank','Flint Downs','Blackfen','Tern Point','Glasswick','Signal Fell','Rimehaven','Drift Quay','Morrow Fen','Sable Relay','Southreach','Gullmarsh','Alder Reach','Grey Shoals','Cairn Coast'];
const districts=['Salt','Hazel','Wick','Thorn','Briar','Alder','Rook','Ember','Kestrel','Sedge'];
const countryNames=['Head','Reach','Fell','Downs','Vale','Mere','Tor','Wold','Marsh','Haven'];
const names=Array.from({length:100},(_,i)=>landmarkNames[i]||districts[i%10]+countryNames[Math.floor(i/10)].toLowerCase());
const terrain=Array.from({length:100},(_,i)=>{
    const row=Math.floor(i/10),column=i%10;
    if((row===2&&column>5)||(row===6&&column<4)||(row===5&&column===7))return 'Mountain';
    if((column<4&&row>1&&row<6)||(column>5&&row>4&&row<8)||row===1&&column>3&&column<8)return 'Forest';
    if(row===7&&column>5)return 'Marsh';
    return row===3||column===4?'Hill':'Plain';
});
const capitals=[30,38];
function rng(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
function edge(a, b) {
    if (a[0] > b[0] || a[0] === b[0] && a[1] > b[1])
        return edge(b, a).reverse();
    const rand = rng(a[0] * 281 + b[1] * 39 + a[1]), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const pts = [a];
    for (let i = 1; i < 12; i++) {
        const t = i / 12, w = (Math.sin(t * Math.PI) * Math.sin(t * 6) * 9) + (rand() - .5) * 13;
        pts.push([Math.round(a[0] + dx * t - dy * w / len), Math.round(a[1] + dy * t + dx * w / len)]);
    }
    return [...pts, b];
}
const outline=Object.fromEntries(Object.entries(exteriorRuns).map(([side,runs])=>[side,runs.map(stairEdge)]));
const westEdges=[stairEdge(westCoast),...westDivides];
const southShore=outline.south[1];
const southwest=[landscapeExtent.left,landscapeExtent.bottom];
const seaFrontier=[...westEdges[0],...outline.north.flatMap(run=>run.slice(1)),
    ...outline.east.flatMap(run=>run.slice(1)),
    ...outline.south[3].slice(0,-1).reverse(),...outline.south[2].slice(0,-1).reverse(),
    ...southShore.slice(0,-1).reverse(),...outline.south[0].slice(0,-1).reverse()];
const continent=[...seaFrontier,southwest];
function provinceEdge(r,c,side){
    const p=geographyRows[r],q=geographyRows[r+1];
    if(side===0){
        const top=r===0?outline.north[c]:edge(p[c],p[c+1]);
        return c===0&&r<5?[...westEdges[r].slice(0,-1),...top]:top;
    }
    if(side===1){
        if(c===3)return outline.east[r];
        if(c===1&&riverSections[r])return riverSections[r];
        const east=edge(p[c+1],q[c+1]);
        return east;
    }
    if(side===2){
        if(r===5){
            if(c===0)return outline.south[0].slice().reverse();
            return (c===1?southShore:outline.south[c]).slice().reverse();
        }
        const bottom=edge(q[c+1],q[c]);
        return c===0&&r<4?[...bottom,...westEdges[r+1].slice(0,-1).reverse()]:bottom;
    }
    if(c===0)return r===5?[outline.south[0][0],p[0]]:r===4?[q[0],p[0]]:[westEdges[r+1][0],westEdges[r][0]];
    if(c===2&&riverSections[r])return riverSections[r].slice().reverse();
    const west=edge(q[c],p[c]);
    return west;
}
// Atlas coordinates preserve the campaign's province order and road topology.
function profile(values,t){
    const position=Math.max(0,Math.min(1,t))*(values.length-1);
    const index=Math.floor(position),fraction=position-index;
    const ease=fraction*fraction*(3-2*fraction);
    return values[index]+((values[index+1]??values[index])-values[index])*(.65*fraction+.35*ease);
}
// The theatre is all land: (u,v) maps onto the full 840 x 530 frame with a gentle wobble.
function geographyPoint(u,v){
    v=v+.019*Math.sin(2*Math.PI*v);
    const y=530*v+2.8*Math.sin(112*u+3*v)+1.6*Math.sin(226*u-3*v)+5*Math.sin(16*u-4*v)*Math.sin(Math.PI*v);
    const x=840*u+Math.sin(Math.PI*u)*(10*Math.sin(y*.044)+3*Math.sin(y*.105+u*8));
    return [x,y];
}
const worldLandmass=[[0,0],[840,0],[840,530],[0,530]];
const worldRng=rng(7819);
const provinces=Array.from({length:100},(_,id)=>{
    const row=Math.floor(id/10),column=id%10;
    const u=(column+.5+(worldRng()-.5)*.58)/10,v=(row+.5+(worldRng()-.5)*.64)/10;
    const [x,y]=geographyPoint(u,v);
    return {id,name:names[id],x,y,u,v,row,column};
});
const internalBorders=[];
function roundedRoad(points){
    const result=[points[0]],mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    for(let i=1;i<points.length-1;i++){
        const a=points[i-1],b=points[i],c=points[i+1];
        if(b.crossing){result.push(b);continue}
        const start=mix(b,a,.26),end=mix(b,c,.26);
        for(let j=0;j<=6;j++){
            const t=j/6;
            result.push(mix(mix(start,b,t),mix(b,end,t),t));
        }
    }
    result.push(points.at(-1));
    return result;
}
// Province geometry is built in map space, not in the warped (u,v) frame, so
// narrow parts of the coast no longer squeeze ten rows into thin stripes.
function insideRing(ring,[x,y]){
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [xi,yi]=ring[i],[xj,yj]=ring[j];
        if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
    }
    return inside;
}
const onLand=point=>insideRing(worldLandmass,point);
function clipConvex(subject,clip){
    // Sutherland-Hodgman: a non-convex subject clipped by a convex, clockwise-or-not clip polygon.
    const area=clip.reduce((sum,[x,y],i)=>{const [nx,ny]=clip[(i+1)%clip.length];return sum+x*ny-nx*y},0),turn=Math.sign(area)||1;
    let output=subject;
    for(let i=0;i<clip.length&&output.length;i++){
        const [ax,ay]=clip[i],[bx,by]=clip[(i+1)%clip.length];
        const side=([x,y])=>turn*((bx-ax)*(y-ay)-(by-ay)*(x-ax));
        const input=output;output=[];
        input.forEach((point,k)=>{
            const prev=input[(k+input.length-1)%input.length],sp=side(prev),sc=side(point);
            if((sc>=0)!==(sp>=0)){const t=sp/(sp-sc);output.push([prev[0]+(point[0]-prev[0])*t,prev[1]+(point[1]-prev[1])*t])}
            if(sc>=0)output.push(point);
        });
    }
    return output;
}
function ringCentroid(ring){
    let area=0,cx=0,cy=0;
    ring.forEach(([x,y],i)=>{const [nx,ny]=ring[(i+1)%ring.length],f=x*ny-nx*y;area+=f;cx+=(x+nx)*f;cy+=(y+ny)*f});
    return Math.abs(area)<1e-6?null:{area:Math.abs(area/2),x:cx/(3*area),y:cy/(3*area)};
}
const landBounds=(()=>{
    const xs=worldLandmass.map(p=>p[0]),ys=worldLandmass.map(p=>p[1]);
    return [Math.min(...xs)-60,Math.min(...ys)-60,Math.max(...xs)+60,Math.max(...ys)+60];
})();
function powerCell(sites,weights,i){
    // Weighted (power) Voronoi: rural provinces grow, dense city districts shrink.
    const [l,t,r,b]=landBounds,s=sites[i];
    let cell=[[l,t],[r,t],[r,b],[l,b]];
    sites.forEach((o,j)=>{
        if(j===i||!cell.length)return;
        const dx=o[0]-s[0],dy=o[1]-s[1];
        const c=(o[0]*o[0]+o[1]*o[1]-weights[j]-(s[0]*s[0]+s[1]*s[1]-weights[i]))/2;
        const side=([x,y])=>x*dx+y*dy-c;
        cell=cell.flatMap((point,k)=>{
            const next=cell[(k+1)%cell.length],a=side(point),e=side(next),out=a<=0?[point]:[];
            if((a<=0)!==(e<=0))out.push([point[0]+(next[0]-point[0])*a/(a-e),point[1]+(next[1]-point[1])*a/(a-e)]);
            return out;
        });
    });
    return cell;
}
const cityTiles=[13,30,45,38,59,72,77];
const provinceWeight=id=>{
    const kind=terrain[id];
    if(cityTiles.includes(id))return -150;
    return kind==='Mountain'?190:kind==='Forest'?120:kind==='Marsh'?90:0;
};
const generatorSites=(()=>{
    let sites=provinces.map(p=>[p.x,p.y]);
    const weights=provinces.map(p=>provinceWeight(p.id));
    for(let pass=0;pass<7;pass++){
        sites=sites.map((site,i)=>{
            const centre=ringCentroid(clipConvex(worldLandmass,powerCell(sites,weights,i)));
            if(!centre||!onLand([centre.x,centre.y]))return site;
            // Partial steps keep variety; full Lloyd steps converge on uniform cells.
            return [site[0]+(centre.x-site[0])*.8,site[1]+(centre.y-site[1])*.8];
        });
    }
    return {sites,weights};
})();
const provinceCells=provinces.map((_,i)=>clipConvex(powerCell(generatorSites.sites,generatorSites.weights,i),worldLandmass));
// Rounded to 0.001 with signed zero folded to 0: cells clipped at the frame meet at -0.000 and 0.000 otherwise.
const keyPart=v=>(Math.round(v*1000)/1000+0).toFixed(3);
const vertexKey=([x,y])=>keyPart(x)+','+keyPart(y);
// Province borders are broad, gently turning curves. The bow eases to zero slope at both corners, so borders leave
// each junction along the straight edge and never cross a neighbour; its height stays well inside the gap to both
// sites. The same line is the drawn border and the selectable polygon edge.
function gentleEdge(a,b,p,q,rand){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    if(len<6)return [a,b];
    const nx=-dy/len,ny=dx/len,reach=s=>Math.abs((s[0]-a[0])*nx+(s[1]-a[1])*ny);
    const room=Math.min(reach(p),reach(q),len)*.22,bow=(rand()-.5)*2*room,sway=(rand()-.5)*.8*room;
    const n=Math.ceil(len/2.5);
    return Array.from({length:n+1},(_,k)=>{
        const t=k/n,d=Math.sin(Math.PI*t)**2*(bow+sway*(2*t-1));
        return k===0?a:k===n?b:[a[0]+dx*t+nx*d,a[1]+dy*t+ny*d];
    });
}
const sharedEdges=new Map();
provinceCells.forEach((cell,i)=>cell.forEach((point,k)=>{
    const next=cell[(k+1)%cell.length],key=[vertexKey(point),vertexKey(next)].sort().join('|');
    if(!sharedEdges.has(key))sharedEdges.set(key,{a:point,b:next,cells:[]});
    sharedEdges.get(key).cells.push(i);
}));
for(const [key,edge] of sharedEdges){
    const [i,j]=edge.cells;
    if(j===undefined){edge.line=[edge.a,edge.b];continue}
    const [a,b]=vertexKey(edge.a)<vertexKey(edge.b)?[edge.a,edge.b]:[edge.b,edge.a];
    let seed=0;for(const ch of key)seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
    edge.line=gentleEdge(a,b,generatorSites.sites[i],generatorSites.sites[j],rng(seed));edge.from=a;
    edge.land=edge.line;
}
const provinceLinks=provinces.map(()=>new Map());
for(const edge of sharedEdges.values()){
    const [i,j]=edge.cells;
    if(j===undefined||edge.land.length<3)continue;
    const mid=edge.land[Math.floor(edge.land.length/2)];
    provinceLinks[i].set(j,mid);provinceLinks[j].set(i,mid);
}
provinces.forEach((province,i)=>{
    const cell=provinceCells[i],boundary=[];
    cell.forEach((point,k)=>{
        const next=cell[(k+1)%cell.length],edge=sharedEdges.get([vertexKey(point),vertexKey(next)].sort().join('|'));
        const forward=!edge.from||vertexKey(edge.from)===vertexKey(point);
        const line=forward?edge.line:[...edge.line].reverse();
        boundary.push(...line.slice(0,-1));
    });
    province.boundary=boundary;
    province.poly=boundary.map(point=>point.map(value=>value.toFixed(3)).join(',')).join(' ');
    internalBorders.push([...boundary,boundary[0]]);
    // The control point sits at the visual centre of the province's land.
    const land=ringCentroid(clipConvex(worldLandmass,cell));
    const site=generatorSites.sites[i];
    const centre=land&&onLand([land.x,land.y])&&insideRing(boundary,[land.x,land.y])?[land.x,land.y]:site;
    province.x=centre[0];province.y=centre[1];
    province.area=land?.area||0;
});
// All land: no rivers, streams or lakes. Every water-aware system reads these empty lists.
const streams=[],waterShapes=[],worldLakes=[];
// Chaikin smoothing// Chaikin smoothing softens the border-following zigzags into natural meanders.
function chaikin(line,passes=2){
    for(let n=0;n<passes;n++)line=[line[0],...line.slice(0,-1).flatMap((p,i)=>{
        const q=line[i+1];
        return [[p[0]*.75+q[0]*.25,p[1]*.75+q[1]*.25],[p[0]*.25+q[0]*.75,p[1]*.25+q[1]*.75]];
    }),line.at(-1)];
    return line;
}
const tileRoutes=[];
for(const tile of provinces){
    for(const [id,gate] of provinceLinks[tile.id]){
        if(id<tile.id)continue;
        const neighbour=provinces[id];
        // Each road passes through the land gap in the shared border, so it never jumps a bay.
        const ax=tile.x,ay=tile.y,bx=neighbour.x,by=neighbour.y,cx=2*gate[0]-(ax+bx)/2,cy=2*gate[1]-(ay+by)/2;
        const pts=Array.from({length:25},(_,i)=>{
            const t=i/24,s=1-t;
            return {x:s*s*ax+2*s*t*cx+t*t*bx,y:s*s*ay+2*s*t*cy+t*t*by};
        });
        const dist=[0];
        for(let i=1;i<pts.length;i++)dist.push(dist[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
        if(pts.filter(p=>!onLand([p.x,p.y])).length>4)continue;
        tileRoutes.push({a:tile.id,b:id,pts,dist,length:dist.at(-1),surface:'mud'});
    }
}
function routeGraphPath(from,to){
    const cost=new Map([[from,0]]),previous=new Map(),pending=new Set(provinces.map(p=>p.id));
    while(pending.size){
        const current=[...pending].reduce((a,b)=>(cost.get(a)??Infinity)<(cost.get(b)??Infinity)?a:b);
        if(current===to||!cost.has(current))break;
        pending.delete(current);
        for(const route of tileRoutes.filter(r=>r.a===current||r.b===current)){
            const next=route.a===current?route.b:route.a;
            const rough=terrain[next]==='Mountain'?2.4:terrain[next]==='Marsh'?1.7:terrain[next]==='Forest'?1.25:1;
            const total=cost.get(current)+route.length*rough;
            if(total<(cost.get(next)??Infinity)){cost.set(next,total);previous.set(next,route)}
        }
    }
    const path=[];let at=to;
    while(at!==from&&previous.has(at)){const route=previous.get(at);path.push(route);at=route.a===at?route.b:route.a}
    return path;
}
// Highways join each city to its nearest already-connected city, avoiding mountains.
const linkedCities=[cityTiles[0]];
for(const city of cityTiles.slice(1)){
    const path=linkedCities.map(other=>routeGraphPath(city,other)).sort((a,b)=>
        a.reduce((n,r)=>n+r.length,0)-b.reduce((n,r)=>n+r.length,0))[0];
    path.forEach(route=>route.surface='paved');
    linkedCities.push(city);
}
const routeList=tileRoutes;
const authoredRoads=tileRoutes;
for(const road of tileRoutes){
    for(let i=1;i<road.pts.length&&!road.crossing;i++){
        const a=road.pts[i-1],b=road.pts[i],dx=b.x-a.x,dy=b.y-a.y;
        for(const stream of streams){
            const crosses=stream.slice(1).some(([x,y],k)=>{
                const [sx,sy]=stream[k],ex=x-sx,ey=y-sy,det=dx*ey-dy*ex;
                if(Math.abs(det)<1e-8)return false;
                const t=((sx-a.x)*ey-(sy-a.y)*ex)/det,u=((sx-a.x)*dy-(sy-a.y)*dx)/det;
                return t>=0&&t<=1&&u>=0&&u<=1;
            });
            if(crosses){
                road.crossing={kind:road.surface==='paved'?'stone':'timber',name:road.a===44&&road.b===45?'Copper Gate Bridge':'River crossing'};
                road.pts.filter((_,k)=>Math.abs(road.dist[k]-road.dist[i])<8||k===i-1).forEach(point=>point.crossing=true);
                break;
            }
        }
    }
}
function startingRegion(capital,taken=new Set()){
    // Breadth-first growth keeps each faction's ten starting provinces contiguous.
    const region=[capital],queue=[capital];
    while(queue.length&&region.length<10){
        const at=queue.shift();
        const next=tileRoutes.filter(r=>r.a===at||r.b===at).map(r=>r.a===at?r.b:r.a)
            .filter(id=>!region.includes(id)&&!taken.has(id)&&!cityTiles.includes(id)||id===capital)
            .sort((a,b)=>Math.hypot(provinces[a].x-provinces[capital].x,provinces[a].y-provinces[capital].y)-
                Math.hypot(provinces[b].x-provinces[capital].x,provinces[b].y-provinces[capital].y));
        for(const id of next)if(region.length<10&&!region.includes(id)){region.push(id);queue.push(id)}
    }
    return new Set(region);
}
const playerStart=startingRegion(capitals[0]);
const enemyStart=startingRegion(capitals[1],playerStart);
const startingOwners=()=>provinces.map((_,i)=>playerStart.has(i)?0:enemyStart.has(i)?1:2);
const cityTileByOld={1:13,4:30,6:45,7:38,11:59,16:72,18:77};
for(const [oldIndex,newIndex] of Object.entries(cityTileByOld)){
    citySites[newIndex]=citySites[oldIndex];
    delete citySites[oldIndex];
    const site=citySites[newIndex],target=provinces[newIndex];
    const oldX=site.x,oldY=site.y;
    const relocate=([x,y])=>[target.x+(x-oldX)*.44,target.y+(y-oldY)*.44];
    site.houses=site.houses.map(([x,y,heading])=>[x*.52,y*.52,heading]);
    site.label=[target.x+(site.label[0]-site.x)*.36,target.y+(site.label[1]-site.y)*.63];
    site.x=target.x;site.y=target.y;
    for(const key of ['street','plots','lanes'])site[key]=site[key].map(points=>Array.isArray(points[0])?
        points.map(relocate):relocate(points));
}
provinces.forEach((province,id)=>{
    // Industry yards take the nearest spot whose whole footprint clears roads and water.
    const [x,y]=clearSpot(province.x+7,province.y-6,id,13,10,6)??clearSpot(province.x,province.y-4,id,8,7,4)??[province.x+7,province.y-6];
    industrySites[id]=[x,y,province.x,province.y];
});
function routeBetween(a,b){return routeList.find(r=>r.a===a&&r.b===b||r.a===b&&r.b===a)}
function adjacent(a,b){return !!routeBetween(a,b)}
function road(a,b,s=state){const r=routeBetween(a,b);return !!r&&routeSurface(s,r)==='paved'}
function pathData(pts){return pts.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ')}
function smoothBorderPath(points){
    if(points.length<2)return '';
    let d='M'+points[0][0]+' '+points[0][1];
    for(let i=1;i<points.length-1;i++){
        const [x,y]=points[i],[nextX,nextY]=points[i+1];
        d+='Q'+x+' '+y+' '+((x+nextX)/2)+' '+((y+nextY)/2);
    }
    const [x,y]=points.at(-1);
    return d+'L'+x+' '+y;
}
function sampleRoute(route,origin,fraction){
    const forward=route.a===origin,at=(forward?fraction:1-fraction)*route.length;
    let i=1;while(i<route.pts.length-1 && route.dist[i]<at)i++;
    const a=route.pts[i-1],b=route.pts[i],k=(at-route.dist[i-1])/(route.dist[i]-route.dist[i-1]);
    return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,angle:Math.atan2((b.y-a.y)/.51,b.x-a.x)+(forward?0:Math.PI)};
}
function svg(tag, attrs = {}, children = '') { return '<' + tag + ' ' + Object.entries(attrs).map(([k, v]) => k + '="' + v + '"').join(' ') + '>' + children + '</' + tag + '>'; }
function unitPosition(s,u){
    const order=s.orders[u.id];
    if(!order)return {x:provinces[u.pos].x,y:provinces[u.pos].y,angle:u.side?2.55:.59,scale:1,step:0};
    const point=sampleRoute(routeBetween(u.pos,order.to),u.pos,fraction(s,order));
    return {...point,angle:point.angle+(order.returning?Math.PI:0),scale:1,
        step:u.fight||order.held?0:(Math.floor(s.time/450)%2?1:-1)};
}
const unitPose=unitPosition;
function drawPositionDots(s,visible=visionFor(s,0).visible){
    const scale=el('map').getScreenCTM()?.a||1;
    const radius=3.5/scale,outer=5.8/scale,groups=new Map();
    const add=(u,position,chosen)=>{
        const {x,y}=position,key=x.toFixed(6)+'/'+y.toFixed(6);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push({u,x,y,chosen});
    };
    for(const unit of s.units)if(visible.has(unit.id))add(unit,unitPosition(s,unit),formationSelected(unit.id));
    for(const asset of s.assets)if(landAsset(asset)&&visible.has(asset.id))add(asset,asset,formationSelected(asset.id));
    const markup=[...groups.values()].flatMap(group=>{
        const opposing=new Set(group.map(({u})=>u.side)).size>1;
        return group.map(({u,x,y,chosen})=>{
            const color=u.side?'#e59a80':'#86ceee';
            const dot=opposing?svg('path',{d:`M0 ${-radius}A${radius} ${radius} 0 0 ${u.side?1:0} 0 ${radius}Z`,fill:color}):
                svg('circle',{r:radius,fill:color});
            const rim=svg('circle',{r:radius,fill:'none',stroke:'#272e2b','stroke-width':1.25,'vector-effect':'non-scaling-stroke'});
            const ring=chosen?svg('circle',{r:outer,fill:'none',stroke:'#fff0ad','stroke-width':1,'vector-effect':'non-scaling-stroke'}):'';
            return svg('g',{'data-unit-position':u.id,'data-contact':opposing||!!u.fight,transform:`translate(${x} ${y})`},dot+rim+ring);
        });
    }).join('');
    setLayer('positionDots',markup);
}
function transformPose(p){return 'translate('+p.x+' '+p.y+') scale('+p.scale+')'}
function visualGroups(u){
    const groups=new Map();
    for(const part of roster(u)){
        const key=part.className?['class',part.className,part.base,part.turret,part.gun,part.kit,part.armor,part.engine].join('/'):
            part.type==='tank'?'tank/'+(part.base||'light'):
            part.type+'/'+(artilleryType(part.type)?fittedArtilleryFamily(part):part.gun||'rifle')+'/'+(part.kit||'none');
        const rank=Number(part.kit==='secondary')*2+Number(part.gun==='cannon');
        const group=groups.get(key);
        if(!group)groups.set(key,{part,rank,count:1});
        else{
            group.count++;
            if(rank>group.rank)Object.assign(group,{part,rank});
        }
    }
    return [...groups.values()].sort((a,b)=>Number(a.part.type==='tank')-Number(b.part.type==='tank'));
}
function visualRoster(u){return visualGroups(u).map(g=>g.part)}
function figureLayout(parts){
    const cols=Math.min(4,parts.length),size=38;
    return parts.map((part,i)=>{
        const figureSize=size*(part.type==='infantry'?.64:1);
        const x=(i%cols+(cols-Math.min(cols,parts.length-Math.floor(i/cols)*cols))/2)*size*.53;
        const y=Math.floor(i/cols)*size*.39;
        return {x,y,figureSize};
    });
}
// Health reads as a row of boxes: four for a bare stack, six with appliqué armor, eight with composite.
function healthBoxCount(parts){
    return 4+2*Math.max(0,...parts.map(p=>p.armor==='compositeArmor'?2:p.armor==='armor'?1:0));
}
function healthBoxes(parts,side,share){
    const n=healthBoxCount(parts),w=(30-(n-1))/n,color=side?'#d9654f':'#62b552';
    let out=svg('rect',{x:-16,y:7.5,width:32,height:5,rx:1,fill:'#1b221b'});
    for(let i=0;i<n;i++){
        const x=-15+i*(w+1);
        out+=svg('rect',{x,y:8.5,width:w,height:3,fill:'#3a4437'})+
            svg('rect',{class:'health-fill','data-w':w,x,y:8.5,width:w*Math.max(0,Math.min(1,share*n-i)),height:3,fill:color});
    }
    return out;
}
function fillHealthBoxes(node,share){
    const fills=node.querySelectorAll('.health-fill'),n=fills.length;
    fills.forEach((fill,i)=>setAttr(fill,'width',Number(fill.dataset.w)*Math.max(0,Math.min(1,share*n-i))));
}
function unitFigure(s,u,parts){
    const p=unitPose(s,u,true);
    const shadow=svg('g',{class:'dust'})+svg('ellipse',{cx:3,cy:1,rx:u.type==='tank'?11:5,ry:u.type==='tank'?3.7:2.4,fill:'#34382d',opacity:.24,filter:'url(#shadowSoft)'})+
        svg('ellipse',{cx:0,cy:0,rx:u.type==='tank'?7:2.8,ry:1.4,fill:'#292f24',opacity:.31});
    const cols=Math.min(4,parts.length);
    const image=figureLayout(parts).map(({x,y,figureSize},i)=>{
        const part=parts[i];
        return svg('image',{href:modelImage(part,p.angle,p.step,undefined,mapRaster(part,figureSize)),x:x-figureSize*modelAnchor.x,y:y-figureSize*modelAnchor.y,width:figureSize,height:figureSize,class:'miniature',style:'image-rendering:pixelated'});
    }).join('');
    const health=healthBoxes(parts,u.side,u.hp/u.maxHp);
    return svg('g',{class:'counter','data-u':u.id,role:'button',tabindex:0,'aria-label':u.name+', '+u.hp+' health, '+u.attack+' attack',
        transform:transformPose(p)},shadow+image+svg('g',{class:'map-readout'},health)+
        svg('ellipse',{class:'counter-hit',cx:(cols-1)*10,cy:-7,rx:(cols-1)*10+7,ry:u.type==='tank'?15:13,fill:'transparent'}));
}
function cityDistrict(i,instances){
    if(BARE_FIELD)return cityLots(i);
    const {x:districtX,y:districtY,plots}=citySites[i];
    const facilities=plots.flatMap(([x,y],index)=>{
        const kind=buildingKinds[index];
        return [[kind,x,y,kind==='factory'?42:37],
            [additionKinds[index],x+(kind==='factory'?16:13),y+6,26]];
    }).map(([kind,x,y,size])=>{
        const id='plot-'+i+'-'+kind,dx=x-districtX,dy=y-districtY;
        size=artSpriteSize(size);
        const shadow=pixelShadow(dx+2,dy+2,size*.26,size*.105,.31,{visibility:'hidden'});
        const sprite=svg('image',{'data-building':kind,x:artSnap(dx-size*39/80),y:artSnap(dy-size*.75),
            width:size,height:size,visibility:'hidden',class:'facility-model'});
        instances.push({y,art:svg('use',{href:'#'+id,x:districtX,y:districtY})});
        return svg('g',{id},shadow+sprite);
    }).join('');
    const city=cityNames[i];
    return svg('g',{'data-city':i,role:'button',tabindex:0,'aria-label':city,class:'district',
        transform:'translate('+districtX+' '+districtY+')'},svg('title',{},city)+
        svg('rect',{class:'city-hit',x:-18,y:-14,width:i===6?62:37,height:29,fill:'transparent'})+
        svg('defs',{},facilities));
}
// Player-built facilities on the bare map: each stands on its lot from landPlan(), at the shared building scale, and
// stays hidden until it is built (updateBuilding). The empty <g> before each image is the shadow slot updateBuilding toggles.
function cityLots(i){
    const city=landPlan().cities.find(c=>c.province===i),name=cityNames[i];
    const lots=[...buildingKinds,...additionKinds].filter(kind=>city?.facilities[kind]).map(kind=>{
        const lot=city.facilities[kind],box=buildingSpriteImage(kind,lot,'complete');
        return svg('g',{visibility:'hidden'})+svg('image',{'data-building':kind,'data-lot-x':lot.x,'data-lot-y':lot.y,
            x:artSnap(lot.x+box.x),y:artSnap(lot.y+box.y),width:box.width,height:box.height,visibility:'hidden',class:'facility-model'});
    }).join('');
    const {x,y}=citySites[i]; // the city stays clickable and focusable as before
    return svg('g',{'data-city':i,role:'button',tabindex:0,'aria-label':name,class:'district'},svg('title',{},name)+
        svg('rect',{class:'city-hit',x:x-18,y:y-14,width:37,height:29,fill:'transparent'})+lots);
}
let cityLabelSize=0,cityLabelBounds=[];
function mapCityLabels(){
    return Object.entries(citySites).map(([index,{label:[x,y]}])=>{
        const capital=capitals.includes(Number(index));
        const mark=capital?svg('tspan',{class:'capital-mark'},'★ '):'';
        return svg('text',{class:'city-name'+(capital?' capital-name':''),'data-city-label':index,x,y,
            'text-anchor':'middle'},mark+cityNames[index]);
    }).join('');
}
function clickedCity(target){
    const data=target.closest('[data-city]')?.dataset;
    return data?Number(data.city):null;
}
function cityLabelObstacles(viewScale){
    // Grow labels on narrow screens while keeping their anchors fixed.
    const font=Math.max(8.6,Math.min(20,9.5/viewScale));
    if(font!==cityLabelSize){
        cityLabelSize=font;
        const layer=el('labels');
        layer.style.fontSize=font+'px';
        cityLabelBounds=Array.from(layer.children,label=>{
            const {x,y,width,height}=label.getBBox();
            return {left:x-2,right:x+width+2,top:y-2,bottom:y+height+2};
        });
    }
    return cityLabelBounds;
}
// The starting map is a bare grass field of province tiles: no water, roads, trees, buildings or decoration are
// drawn or placed at startup. The road network still exists for movement. Set false for the full painted landscape.
const BARE_FIELD=true;
// The land layer is drawn as lit 3D relief (relief-art.js); ?map=pixel restores the flat pixel-art land (pixel-art.js).
const RELIEF_MAP=!/[?&]map=pixel\b/.test(location.search);
const bareScenery={treeDefs:'',fields:'',instances:[]};
// Ownership frontier: every province edge where a territory meets a different owner or the map frame. Edges inside a
// territory are left out, so each connected territory gets one outline. Each owned side of an edge is its own record
// (cell = the owned province), so green and red can both run along an edge where two territories touch.
function territoryEdges(owners){
    const out=[];
    for(const edge of sharedEdges.values()){
        const [i,j]=edge.cells;
        for(const [cell,other] of [[i,j],[j,i]]){
            if(cell===undefined||owners[cell]!==0&&owners[cell]!==1)continue;
            if(other!==undefined&&owners[other]===owners[cell])continue;
            out.push({side:owners[cell],cell,line:edge.line});
        }
    }
    return out;
}
function mountMap() {
    const map=el('map');
    if(el('terrainLayer'))return;
    const defs='<filter id="shadowSoft" x="-50%" y="-70%" width="200%" height="240%"><feGaussianBlur stdDeviation="1.2"/></filter>';
    const {left,top,right,bottom}=landscapeExtent;
    const scenery=BARE_FIELD?bareScenery:buildLandscape();
    map.classList.toggle('bare-field',BARE_FIELD);
    const landClip=svg('clipPath',{id:'worldLandClip'},svg('path',{d:pixelLandPathData,'clip-rule':'evenodd'}));
    const politicalLand=svg('mask',{id:'politicalLand','maskUnits':'userSpaceOnUse',x:left,y:top,width:right-left,height:bottom-top},
        svg('path',{fill:'white',d:ringPath([pixelLand])})+
        pixelWater.map(lake=>svg('path',{fill:'black',d:ringPath([lake])})).join(''));
    const bridgeScarClip=svg('clipPath',{id:'bridgeScarClip'},authoredRoads.filter(route=>route.crossing).map(route=>{
        const joints=route.pts.filter(p=>p.crossing),a=joints[0],b=joints.at(-1);
        const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),width=bridgeDeckWidth(route.crossing.kind);
        return svg('rect',{x:0,y:-width/2,width:length,height:width,
            transform:`translate(${a.x} ${a.y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`});
    }).join(''));
    const extent={x:left,y:top,width:right-left,height:bottom-top};
    const fogMask=svg('mask',{id:'fogMask',maskUnits:'userSpaceOnUse'},
        svg('rect',{fill:'#b3b3b3'})+svg('path',{id:'exploredSight',fill:'#525252'})+
        svg('g',{id:'territorySight',fill:'black'})+svg('g',{id:'currentSight',fill:'black'}));
    const fieldClip=svg('clipPath',{id:'fieldClip'},svg('path',{d:ringPath([pixelLand])}));
    let art=svg('defs',{},defs+landClip+fieldClip+politicalLand+bridgeScarClip+fogMask+scenery.treeDefs)+(BARE_FIELD?(RELIEF_MAP?reliefLandArt(landPlan()):landArt(landPlan())):
        svg('image',{href:worldTerrainBackdrop(scenery),x:0,y:0,width:840,height:530,class:'map-pixel-art','pointer-events':'none'}));
    if(!BARE_FIELD)art+='<g class="sea"><text x="328" y="82">Longsound</text><text x="686" y="509">Alder Estuary</text></g>'+
        '<g class="carto" transform="translate(785 62)"><text x="-3" y="-16">N</text><path d="M0 -9l-6 24 6-5 6 5Z" fill="none" stroke="#c0d0bd"/></g>'+
        `<g class="geography-label"><text x="${provinces[62].x}" y="${provinces[62].y+12}">Ironback Uplands</text></g>`;
    art+=svg('g',{id:'terrainLayer',...(BARE_FIELD?{'clip-path':'url(#fieldClip)'}:{mask:'url(#politicalLand)','clip-path':'url(#worldLandClip)'})},provinces.map((p,i)=>svg('polygon',{
        class:'province','data-p':i,tabindex:0,role:'button','aria-label':p.name+', '+terrain[i],
        points:p.poly})).join(''));
    // Only the ownership tint needs a live mask; static art is clipped when it is painted.
    const borders=BARE_FIELD?provinceBorderArt({color:'#55703f',clip:ctx=>ctx.clip(new Path2D(ringPath([pixelLand])))}):provinceBorderArt();
    art+=svg('g',{'pointer-events':'none'},borders+scenery.fields);
    art+=svg('g',{id:'controlFrontiers','pointer-events':'none'},'');
    art+=svg('g',{id:'controlPoints','pointer-events':'none'},provinces.map((p,i)=>
        svg('path',{class:'control-point','data-control':i,d:controlPointPath,transform:`translate(${artSnap(p.x)} ${artSnap(p.y)})`})).join(''));
    for(const id of ['industryYards','baseRoads','roadLayer','bridges','battleScars','scenery','cityLayer','fogLayer','groundRoutes','roadPreview','movePreview','groundUnits','supportGuides','theatreAssets','effects','formationTags','positionDots','labels','selectionBox'])
        art+=svg('g',{id,
            'pointer-events':['industryYards','baseRoads','bridges','battleScars','scenery','labels','effects','positionDots','groundRoutes','supportGuides','movePreview','roadPreview','fogLayer','selectionBox'].includes(id)?'none':'inherit'});
    map.innerHTML=art;
    map.insertBefore(el('controlPoints'),el('groundRoutes'));
    if(!BARE_FIELD){
        setLayer('baseRoads',mapRoadArt());
        setLayer('bridges',mapBridgeArt());
    }
    setLayer('labels',mapCityLabels());
    for(const i of Object.keys(cityNames).map(Number)){
        const city=addMapNode(el('cityLayer'),cityDistrict(i,scenery.instances));
        cityNodes.set(i,[...city.querySelectorAll('[data-building]')]);
    }
    // Static raster sprites and live facilities share a ground-contact draw order.
    setLayer('scenery',scenery.instances.sort((a,b)=>a.y-b.y).map(instance=>instance.art).join(''));
    industryNodes=[...el('scenery').querySelectorAll('[data-industry]')];

}
function fitFogToViewport(){}
// Fog of war: land outside the player's territory is muted (partly greyed, slightly darkened); each player sight circle lightens it, and
// enemy land carries a translucent red tint that blends with the grey. Ownership paths redraw only on a capture.
const provincePath=ids=>ids.map(i=>'M'+provinces[i].poly.replaceAll(' ','L')+'Z').join('');
let fogOwners='';
function drawFog(s,sources=[]){
    if(!el('fogShade')){
        const box={x:0,y:0,width:840,height:530}; // the land art's extent; smaller masks repaint faster
        // No clipped wrapper group: one would isolate the saturation blend from the land beneath it.
        setLayer('fogLayer',svg('defs',{},svg('mask',{id:'fogSightMask',maskUnits:'userSpaceOnUse',...box},
            svg('path',{d:ringPath([pixelLand]),fill:'white'})+svg('g',{id:'fogCircles',fill:'#737373'})+svg('path',{id:'fogOwned',fill:'black'})))+
            svg('rect',{...box,fill:'#808080',opacity:.6,style:'mix-blend-mode:saturation',mask:'url(#fogSightMask)'})+
            svg('rect',{id:'fogShade',...box,fill:'#2a3029','fill-opacity':.3,mask:'url(#fogSightMask)'})+
            svg('path',{id:'fogEnemy',fill:'#b5503f','fill-opacity':.13,'shape-rendering':'crispEdges','clip-path':'url(#fieldClip)'}));
        fogOwners='';
    }
    const owners=s.owners.join('');
    if(owners!==fogOwners){
        const mine=[],theirs=[];
        s.owners.forEach((owner,i)=>owner===0?mine.push(i):owner===1&&theirs.push(i));
        setAttr(el('fogOwned'),'d',provincePath(mine));setAttr(el('fogEnemy'),'d',provincePath(theirs));
        fogOwners=owners;
    }
    setLayer('fogCircles',sources.map(({point,range})=>
        svg('circle',{cx:Math.round(point.x),cy:Math.round(point.y),r:range})).join(''));
}
function setAttr(node,key,value){
    value=String(value);
    if(node.getAttribute(key)!==value)node.setAttribute(key,value);
}
function setLayer(id,html){
    const layer=el(id);
    if(layer.mapMarkup===html)return;
    layer.innerHTML=html;
    layer.mapMarkup=html;
}
function addMapNode(parent,html){
    parent.insertAdjacentHTML('beforeend',html);
    return parent.lastElementChild;
}
const cityNodes=new Map(), groundNodes=new Map(), assetNodes=new Map();
function pruneCounters(nodes,units){
    const live=new Set(units.map(u=>u.id));
    for(const [id,entry] of nodes)if(!live.has(id)){entry.node.remove();nodes.delete(id)}
}
let roadLevels='',industryNodes=[],industryLevels='',frontierOwners='';
function updateBuilding(node,site){
    const kind=node.dataset.building;
    const upgrade=facilityUpgrades[kind];
    const complete=upgrade?Number(site?.[upgrade.base])>=2:!!site?.[kind];
    const stage=complete?'complete':site?.job?.kind===kind?'foundation':'empty';
    if(node.dataset.stage===stage)return;
    node.dataset.stage=stage;
    setAttr(node,'visibility',stage==='empty'?'hidden':'visible');
    setAttr(node.previousElementSibling,'visibility',stage==='complete'?'visible':'hidden');
    if(stage==='empty')return;
    if(node.dataset.lotX===undefined){setAttr(node,'href',buildingImage(kind,stage==='foundation',artRaster(Number(node.getAttribute('width')))));return}
    // The foundation model has its own silhouette, so the box is refitted to the lot as well as the picture.
    const [w,d]=buildingFootprints[kind],box=buildingSpriteImage(kind,{w,d},stage);
    setAttr(node,'href',box.href);setAttr(node,'width',box.width);setAttr(node,'height',box.height);
    setAttr(node,'x',artSnap(Number(node.dataset.lotX)+box.x));setAttr(node,'y',artSnap(Number(node.dataset.lotY)+box.y));
}
function drawMap(s) {
    mountMap();
    // Redrawn in the same refresh that changes owners, so a capture moves the outline immediately.
    const owners=s.owners.join('');
    if(BARE_FIELD&&owners!==frontierOwners){setLayer('controlFrontiers',territoryOutlineArt(territoryEdges(s.owners)));frontierOwners=owners}
    [...el('terrainLayer').children].forEach((node,i)=>{
        node.classList.toggle('selected-province',i===inspected);
        const owner=s.owners[i];
        setAttr(node,'fill',owner===0?'#32845a':owner===1?'#b45152':'#a4a6a6');
        node.classList.toggle('friendly-province',owner===0);
        node.classList.toggle('enemy-province',owner===1);
        node.classList.toggle('neutral-province',owner!==0&&owner!==1);
        const control=el('controlPoints')?.children[i];
        if(control)setAttr(control,'fill',owner===0?'#96ca91':owner===1?'#de8279':'#b8bcb6');
    });
    const yields=s.sites.map(site=>site.industry||0).join('/');
    if(!BARE_FIELD&&yields!==industryLevels){
        for(const node of industryNodes)setAttr(node,'visibility',
            industryLevel(s,Number(node.dataset.industry))>=Number(node.dataset.industryLevel)?'visible':'hidden');
        setLayer('industryYards',industrySites.map(([x,y],p)=>{
            const level=industryLevel(s,p);
            if(!level)return '';
            const {canvas,ctx}=pixelCanvas(56,20,-28,-10);
            terrainPath(ctx,[[-24,2],[16,0],[23,4],[22,9],[-20,8]],'#a99d7b');
            if(level>1)terrainPath(ctx,[[-25,3],[-14,4],[20,4],[27,7],[20,10],[-25,10]],'#b5a483');
            return svg('image',{href:canvas.toDataURL(),x:terrainPixel(x)-28,y:terrainPixel(y)+4,width:56,height:20,class:'map-pixel-art'});
        }).join(''));
        industryLevels=yields;
    }
    const levels=routeList.map(r=>roadPieces.get(r).map(piece=>roadPieceLevel(s,r,piece)).join('')).join('/');
    if(levels!==roadLevels){
        let markers='';const built=[];
        for(const route of routeList)for(const piece of roadPieces.get(route)){
            const level=roadPieceLevel(s,route,piece);
            if(!level)continue;
            const d=roadPath(route,piece.f,piece.g);
            markers+=svg('path',{d,'data-road-upgrade':level,'data-road-province':piece.province,'data-road':roadKey(route),fill:'none',stroke:'none'});
            const ends=[sampleRoute(route,route.a,piece.f),sampleRoute(route,route.a,piece.g)];
            const inner=route.pts.filter((_,i)=>route.dist[i]>piece.f*route.length&&route.dist[i]<piece.g*route.length);
            built.push({style:level===2?'paved':'gravel',points:[ends[0],...inner,ends[1]].map(({x,y})=>[x,y])});
        }
        // The bare map already paints its planned roads; a road built along an unmarked unit path is painted here.
        const planned=BARE_FIELD&&new Set(landPlan().roads.map(r=>r.a+'/'+r.b));
        const added=BARE_FIELD&&routeList.filter(r=>roadLevel(s,r)&&!planned.has(roadKey(r))).map(r=>({a:r.a,b:r.b,pts:r.pts.map(p=>[p.x,p.y])}));
        setLayer('roadLayer',(BARE_FIELD?added.length?builtRoadArt(added,landPlan()):'':built.length?roadImage(roadArtCanvas(built)):'')+markers);
        roadLevels=levels;
    }
}
function syncFormationCounters(s,units,assets){
    pruneCounters(groundNodes,units);
    const layer=el('groundUnits');
    const missing=units.filter(u=>!groundNodes.has(u.id)).sort((a,b)=>unitPose(s,a,true).y-unitPose(s,b,true).y);
    for(const u of missing){
        const groups=visualGroups(u),parts=groups.map(g=>g.part);
        const node=addMapNode(layer,unitFigure(s,u,parts));
        groundNodes.set(u.id,{node,groups,parts,layout:figureLayout(parts),models:[...node.querySelectorAll('image')],readout:node.querySelector('.map-readout'),
            dust:node.querySelector('.dust'),roster:u.roster});
    }
    for(const u of units){
        const entry=groundNodes.get(u.id),{node}=entry;
        if(entry.roster!==u.roster){
            entry.groups=visualGroups(u);
            entry.parts=entry.groups.map(g=>g.part);
            entry.layout=figureLayout(entry.parts);
            const figure=unitFigure(s,u,entry.parts);
            node.innerHTML=figure.slice(figure.indexOf('>')+1,figure.lastIndexOf('</g>'));
            entry.models=[...node.querySelectorAll('image')];
            entry.readout=node.querySelector('.map-readout');
            entry.dust=node.querySelector('.dust');
            entry.roster=u.roster;
        }
        node.classList.toggle('selected-counter',formationSelected(u.id));
        setAttr(node,'aria-pressed',formationSelected(u.id));
        node.classList.toggle('fighting',!!u.fight);
        setAttr(node,'aria-label',u.name+', '+u.hp+' health, '+u.attack+' attack');
        fillHealthBoxes(node,u.hp/u.maxHp);
    }
    pruneCounters(assetNodes,assets);
    for(const u of assets){
        let entry=assetNodes.get(u.id);
        if(entry&&entry.roster===u.roster)continue;
        const groups=u.roster?visualGroups(u):[{part:u,count:1}];
        // A stack of aircraft flies as a formation of up to three airframes; flyPose places them each frame.
        const parts=isAircraft(u)?Array(Math.min(3,airframes(u))).fill(groups[0].part):groups.map(g=>g.part);
        const layout=isAircraft(u)?parts.map(()=>({x:0,y:0,figureSize:51*modelSpan(u.type)})):figureLayout(parts);
        if(!landAsset(u)&&!isAircraft(u))layout[0].figureSize=48;
        const art=assetFigure(u,parts,layout);
        if(entry)entry.node.innerHTML=art.slice(art.indexOf('>')+1,art.lastIndexOf('</g>'));
        else entry={node:addMapNode(el('theatreAssets'),art)};
        Object.assign(entry,{groups,parts,layout,roster:u.roster,models:[...entry.node.querySelectorAll(':scope>image')],
            shadow:entry.node.querySelector('.air-shadow'),dust:entry.node.querySelector('.dust')});
        assetNodes.set(u.id,entry);
    }
}
function roadLegPoints({a,b,f,g}){
    const route=routeBetween(a,b);
    if(f===0&&g===1)return a===route.a?route.pts:[...route.pts].reverse();
    if(f===1&&g===0)return b===route.a?route.pts:[...route.pts].reverse();
    const start=canonicalFraction(route,a,f),end=canonicalFraction(route,a,g);
    const interior=route.pts.filter((_,i)=>{
        const t=route.dist[i]/route.length;
        return t>Math.min(start,end)&&t<Math.max(start,end);
    });
    return [sampleRoute(route,a,f),...(start<end?interior:interior.reverse()),sampleRoute(route,a,g)];
}
const remainingRouteNodes=new Map();
function drawGroundRoutes(s,viewScale){
    const routes=[];
    for(const unit of s.units){
        const order=s.orders[unit.id];
        if(unit.side||!order||order.held)continue;
        const goal=order.goal??Number(!order.returning);
        const legs=[{a:unit.pos,b:order.to,f:fraction(s,order),g:goal},...(unit.trip||[])];
        let from=goal===0?unit.pos:order.to;
        for(const to of unit.onward||[]){legs.push({a:from,b:to,f:0,g:1});from=to}
        routes.push({unit,legs});
    }
    for(const unit of s.assets)if(!unit.side&&unit.order?.mode==='drive'&&unit.edge){
        const {to,t,goal}=unit.edge;
        routes.push({unit,legs:[{a:unit.pos,b:to,f:t,g:goal},...unit.order.legs]});
    }
    const present=new Set();
    for(const {unit,legs} of routes){
        const points=legs.flatMap((leg,i)=>roadLegPoints(leg).slice(i?1:0));
        if(points.length<2)continue;
        points[0]=s.orders[unit.id]?unitPosition(s,unit):unit;
        const d=points.map(({x,y},i)=>(i?'L':'M')+x+' '+y).join(' ');
        const remaining=legs.reduce((length,{a,b,f,g})=>length+Math.abs(g-f)*routeBetween(a,b).length,0);
        const end=points.at(-1),attack=unit.side||unit.routeMode==='attack';
        const color=attack?'#ff655a':'#56b8ff',edge=attack?'#652f30':'#234b63';
        let entry=remainingRouteNodes.get(unit.id);
        if(!entry){
            const pathAttrs={fill:'none','vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-linecap':'round'};
            const node=addMapNode(el('groundRoutes'),svg('g',{'data-remaining-route':unit.id},
                svg('path',{...pathAttrs,'stroke-width':4})+
                svg('path',{...pathAttrs,'stroke-width':2.5,'data-route-line':''})+
                svg('path',{...pathAttrs,'stroke-linecap':'butt','stroke-width':1.65,
                    'stroke-dasharray':'5 11',opacity:.85,'data-route-flow':''})+
                svg('circle',{'data-route-end':'','vector-effect':'non-scaling-stroke','stroke-width':1.2})));
            const [outline,line,flow,destination]=node.children;
            entry={node,outline,line,flow,destination};
            remainingRouteNodes.set(unit.id,entry);
        }
        present.add(unit.id);
        setAttr(entry.node,'opacity',unit.fight?.77:.97);
        setAttr(entry.outline,'d',d);setAttr(entry.line,'d',d);setAttr(entry.flow,'d',d);
        setAttr(entry.flow,'stroke',attack?'#ffc2a7':'#c7edff');
        // Chainage comes from the same simulation position as the dot. The phase
        // moves forward through leg handoffs and holds when movement freezes.
        setAttr(entry.flow,'stroke-dashoffset',remaining*viewScale*.85);
        setAttr(entry.outline,'stroke',edge);setAttr(entry.line,'stroke',color);
        setAttr(entry.destination,'fill',color);setAttr(entry.destination,'stroke',edge);
        setAttr(entry.destination,'cx',end.x);setAttr(entry.destination,'cy',end.y);
        setAttr(entry.destination,'r',2.7/viewScale);
    }
    for(const [id,{node}] of remainingRouteNodes)if(!present.has(id)){
        node.remove();
        remainingRouteNodes.delete(id);
    }
}
function updateModel(image,unit,angle,step,action){
    const frame=modelFrame(unit,angle,step,action),raster=mapRaster(unit,Number(image.getAttribute('width')));
    const key=raster?frame.key+'@'+raster:frame.key;
    if(image.modelFrame!==key||!modelBounds.has(key)){
        setAttr(image,'href',modelImage(unit,angle,step,frame,raster));
        image.modelFrame=key;
    }
    return modelBounds.get(key);
}
function placeCombatMuzzles(frames,action,part,angle,step,pose,size){
    if(!action)return;
    for(const shot of action.shots){
        const muzzle=weaponMuzzle(part,angle,step,action,shot.mount||'primary',pose,size);
        if(muzzle)frames.muzzles.set(shot.id,muzzle);
    }
}
// Whole-sprite motion for vehicles and guns (the models themselves never change): a hull kick back from the shot
// while the gun fires, and a light engine shudder while driving. Infantry keeps its own pose frames.
function vehicleJolt(part,angle,action,moving,i){
    if(part.type==='infantry')return '';
    if(action?.stage===2){const a=action.aim??angle;return `translate(${(-Math.cos(a)*1.1).toFixed(2)} ${(-Math.sin(a)*.56).toFixed(2)})`}
    return moving?`translate(0 ${(.28*Math.sin(airClock()/70+i*1.7)).toFixed(2)})`:'';
}
// Dust kicked up behind a formation on the move: four puffs that drift back, swell and fade on the wall clock.
function placeDust(group,p,span){
    if(!group)return;
    if(!p.moving){if(group.firstChild)group.replaceChildren();return}
    if(!group.firstChild)group.innerHTML=[0,1,2,3].map(()=>svg('ellipse',{fill:'#b8a884'})).join('');
    const dx=Math.cos(p.angle),dy=Math.sin(p.angle)*.51,n=Math.hypot(dx,dy)||1,now=airClock();
    [...group.children].forEach((puff,i)=>{
        const t=(now/900+i/4)%1,back=8+14*t;
        setAttr(puff,'cx',(span-dx/n*back).toFixed(1));setAttr(puff,'cy',(1-dy/n*back-2.5*t).toFixed(1));
        setAttr(puff,'rx',(2+4*t).toFixed(1));setAttr(puff,'ry',(1.2+2.2*t).toFixed(1));
        setAttr(puff,'opacity',(.5*(1-t)*Math.min(1,t*6)).toFixed(2));
    });
}
function updateFormationModels(u,p,entry,frames){
    let left=0,right=0;
    entry.models.forEach((image,i)=>{
        const part=entry.parts[i],action=frames.actions.get(u.id+'/'+i);
        const angle=battleAngle(part,p.angle,action),step=action?0:p.step;
        const bounds=updateModel(image,part,angle,step,action);
        setAttr(image,'transform',vehicleJolt(part,angle,action,p.moving,i));
        const {x,y,figureSize}=entry.layout[i],start=x-figureSize*modelAnchor.x;
        placeCombatMuzzles(frames,action,part,angle,step,{x:p.x+x*p.scale,y:p.y+y*p.scale},figureSize*p.scale);
        left=Math.min(left,start+bounds.left*figureSize);
        right=Math.max(right,start+bounds.right*figureSize);
    });
    return {left:left*p.scale,right:right*p.scale};
}
// Aircraft animation for this frame only (never stored on the unit): the drawn heading eases towards the flight's
// heading in wall-clock time, and the airframe banks into the turn while it catches up.
function flyPose(s,u,entry,p){
    const air=airFrame(s,u),now=airClock(),dt=Math.min(.25,Math.max(0,now-(entry.clock??now))/1000);
    const yaw=u.flight&&entry.yaw!==undefined?entry.yaw:p.angle,turn=Math.atan2(Math.sin(p.angle-yaw),Math.cos(p.angle-yaw));
    // A reversal (or a frame long after the last) snaps instead of swinging the long way round.
    entry.clock=now;entry.yaw=Math.abs(turn)>2.4?p.angle:yaw+turn*Math.min(1,dt*6);
    const bank=u.flight?Math.max(-.3,Math.min(.3,(air.bank||0)-turn*.8)):0;
    entry.parts=entry.models.map(()=>({...u,...air,bank:+(Math.round(bank/.15)*.15).toFixed(2)||0}));
    // Wingmen fly a V behind the lead, turned with the drawn heading (the ground plane is squashed to .51 on screen).
    const c=Math.cos(entry.yaw),sn=Math.sin(entry.yaw);
    entry.layout.forEach((l,i)=>{
        if(!i)return;
        const side=i%2?1:-1;
        const back=l.figureSize*.36,wide=l.figureSize*.42;
        l.x=-c*back-side*sn*wide;l.y=(-sn*back+side*c*wide)*.51;
        setAttr(entry.models[i],'x',(l.x-l.figureSize*modelAnchor.x).toFixed(2));
        setAttr(entry.models[i],'y',(l.y-l.figureSize*modelAnchor.y).toFixed(2));
    });
    Object.assign(p,{angle:entry.yaw,y:p.y+air.bob,lift:air.lift,bob:air.bob});
}
// The shadow stays on the ground under the aircraft: down by its height, offset away from the light, paler and smaller
// the higher it flies.
function placeAirShadow(entry,lift,bob){
    const href=entry.models[0].getAttribute('href'),k=1-.25*lift;
    // Each airframe's shadow sits at its ground offset; the group's squash is undone for the offsets.
    [...entry.shadow.children].forEach((image,i)=>{
        if(image.getAttribute('href')!==href)image.setAttribute('href',href);
        const {x,y,figureSize}=entry.layout[i];
        setAttr(image,'x',(x/k-figureSize*modelAnchor.x).toFixed(2));setAttr(image,'y',(y/(k*.5)-figureSize*modelAnchor.y).toFixed(2));
    });
    setAttr(entry.shadow,'transform',`translate(${(1.5+5*lift).toFixed(2)} ${(1+airHeight*lift-bob).toFixed(2)}) scale(${k.toFixed(3)} ${(k*.5).toFixed(3)})`);
    setAttr(entry.shadow,'opacity',(.3-.08*lift).toFixed(3));
}
function updateMapPoses(s,frames=battlefieldFrames(s),vision=visionFor(s,0)){
    const units=s.units.filter(u=>vision.visible.has(u.id)),assets=s.assets.filter(u=>vision.visible.has(u.id));
    syncFormationCounters(s,units,assets);
    drawFog(s,vision.sources);
    for(const [i,buildings] of cityNodes){
        const {plots}=citySites[i];
        for(const [index,building] of buildings.entries()){
            const [x,y]=building.dataset.lotX!==undefined?[+building.dataset.lotX,+building.dataset.lotY]:plots[Math.floor(index/2)];
            updateBuilding(building,s.owners[i]===0||vision.sees({x,y})?s.sites[i]:null);
        }
    }
    const poses=[],viewScale=el('map').getScreenCTM()?.a||1,readoutScale=Math.min(1,2.35/viewScale);
    for(const u of units){
        const entry=groundNodes.get(u.id),{node,groups,readout}=entry,p=unitPose(s,u,true);
        const order=s.orders[u.id];
        // Foot columns raise no dust; the dust trails from behind the formation's vehicles.
        p.moving=!!order&&!order.held&&!u.fight;
        const wheels=entry.layout.filter((_,i)=>entry.parts[i].type!=='infantry');
        placeDust(entry.dust,{...p,moving:p.moving&&wheels.length>0},wheels.reduce((n,l)=>n+l.x,0)/(wheels.length||1));
        setAttr(node,'transform',transformPose(p));
        const bounds=updateFormationModels(u,p,entry,frames);
        node.classList.toggle('combat-hit',frames.hit.has(u.id));
        setAttr(readout,'transform',`translate(0 8) scale(${readoutScale}) translate(0 -8)`);
        poses.push({unit:u,pose:p,groups,...bounds,kind:'ground',maxHp:u.maxHp});
    }
    for(const u of assets){
        const entry=assetNodes.get(u.id),{node,groups}=entry,p={...assetPose(u,s),angle:assetHeading(u),step:0};
        if(isAircraft(u))flyPose(s,u,entry,p);
        else if(landAsset(u)){p.moving=u.order?.mode==='drive'&&!u.fight;placeDust(entry.dust,p,0)}
        setAttr(node,'transform',transformPose(p));
        node.classList.toggle('selected-counter',formationSelected(u.id));
        setAttr(node,'aria-pressed',formationSelected(u.id));
        node.classList.toggle('fighting',!!u.fight);
        node.classList.toggle('combat-hit',frames.hit.has(u.id));
        const bounds=updateFormationModels(u,p,entry,frames);
        if(entry.shadow)placeAirShadow(entry,p.lift,p.bob);
        poses.push({unit:u,pose:p,groups,...bounds,
            kind:'asset',maxHp:u.maxHp??craft[u.type][2]});
    }
    drawGroundRoutes(s,viewScale);
    updateFormationTags(s,poses);
    drawPositionDots(s,vision.visible);
}
