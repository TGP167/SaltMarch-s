'use strict';
const landmarkNames = ['Brinehook','Larch Vale','Ashen Tor','Frostcap','Highwatch','Eastmere','Copper Gate','Emberhold','Reedhaven','Mossbank','Flint Downs','Blackfen','Tern Point','Glasswick','Signal Fell','Rimehaven','Drift Quay','Morrow Fen','Sable Relay','Southreach','Gullmarsh','Alder Reach','Grey Shoals','Cairn Coast'];
const districts=['Salt','Hazel','Wick','Thorn','Briar','Alder','Rook','Ember','Kestrel','Sedge'];
const countryNames=['Head','Reach','Fell','Downs','Vale','Mere','Tor','Wold','Marsh','Haven'];
const names=Array.from({length:100},(_,i)=>landmarkNames[i]||districts[i%10]+countryNames[Math.floor(i/10)].toLowerCase());
const terrain=Array.from({length:100},(_,i)=>{
    const row=Math.floor(i/10),column=i%10;
    if(row===0||row===9||column===0||column===9)return 'Coast';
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
const northCoast=[167,136,99,104,66,48,84,142,164,148,176,121,83,98,70,30,47,88,109,80,112,153,126,118,148];
const southCoast=[358,376,403,453,481,459,402,368,389,418,391,331,348,399,437,418,454,490,471,419,397,337,311,326,305];
function geographyPoint(u,v){
    v=v+.019*Math.sin(2*Math.PI*v);
    const top=profile(northCoast,u),bottom=profile(southCoast,u);
    const interior=181+142*v+(top-181)*(1-v)**2+(bottom-323)*v*v;
    const y=.56*interior+.44*(top+(bottom-top)*v)+
        2.8*Math.sin(112*u+3*v)+1.6*Math.sin(226*u-3*v)+5*Math.sin(16*u-4*v);
    const latitude=(y-35)/442;
    const west=profile([62,79,44,12,56,104,137,108,88,123,87],latitude);
    const east=profile([742,810,786,755,798,829,783,724,704,735,689],latitude);
    const x=west+(east-west)*u+Math.sin(Math.PI*u)*(10*Math.sin(y*.044)+3*Math.sin(y*.105+u*8));
    return [x,y];
}
function traceAtlasEdge(start,end){
    const count=Math.max(2,Math.ceil(Math.hypot((end[0]-start[0])*800,(end[1]-start[1])*440)/3));
    return Array.from({length:count},(_,index)=>{
        const t=index/count;
        return geographyPoint(start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t);
    });
}
function outlineOf(vertices){
    return vertices.flatMap((point,index)=>traceAtlasEdge(point,vertices[(index+1)%vertices.length]));
}
const worldLandmass=outlineOf([[0,0],[1,0],[1,1],[0,1]]);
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
    return kind==='Mountain'?190:kind==='Forest'?120:kind==='Marsh'?90:kind==='Coast'?40:0;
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
const provinceCells=provinces.map((_,i)=>powerCell(generatorSites.sites,generatorSites.weights,i));
const vertexKey=([x,y])=>x.toFixed(3)+','+y.toFixed(3);
function noisyEdge(a,b,p,q,rand,out){
    // Midpoint displacement inside the quad a-p-b-q never crosses another border.
    if(Math.hypot(b[0]-a[0],b[1]-a[1])<3.2){out.push(a);return}
    const k=.5+(rand()-.5)*.52,m=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
    const half=(u,v)=>[(u[0]+v[0])/2,(u[1]+v[1])/2];
    noisyEdge(a,m,half(a,p),half(a,q),rand,out);
    noisyEdge(m,b,half(b,p),half(b,q),rand,out);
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
    const line=[];
    noisyEdge(a,b,generatorSites.sites[i],generatorSites.sites[j],rng(seed),line);
    line.push(b);
    // Rounded bumps instead of sharp zigzags; Chaikin keeps both endpoints fixed.
    // Adjacency and gates still use the raw line, so links and routes are unchanged.
    edge.raw=line;edge.line=chaikin(line.filter((_,k)=>k%2===0||k===line.length-1),3);edge.from=a;
    edge.land=line.filter(onLand);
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
const watersheds=new Map();
for(const edge of sharedEdges.values()){
    if(edge.cells.length<2||!onLand(edge.a)||!onLand(edge.b))continue;
    for(const [from,to] of [[edge.a,edge.b],[edge.b,edge.a]]){
        const key=vertexKey(from);
        if(!watersheds.has(key))watersheds.set(key,{point:from,links:[]});
        watersheds.get(key).links.push({key:vertexKey(to),edge});
    }
}
function watercourse(source,mouth,avoid=[]){
    const vertices=[...watersheds.keys()];
    const nearest=target=>vertices.reduce((best,key)=>{
        const distance=k=>Math.hypot(...watersheds.get(k).point.map((n,i)=>n-target[i]));
        return distance(key)<distance(best)?key:best;
    });
    const start=nearest(source),end=nearest(mouth),pending=new Set(vertices),cost=new Map([[start,0]]),previous=new Map();
    while(pending.size){
        const current=[...pending].reduce((a,b)=>(cost.get(a)??Infinity)<(cost.get(b)??Infinity)?a:b);
        if(current===end||!cost.has(current))break;
        pending.delete(current);
        const {point}=watersheds.get(current);
        for(const {key,edge} of watersheds.get(current).links){
            const next=watersheds.get(key).point;
            const near=avoid.some(p=>Math.hypot(next[0]-p[0],next[1]-p[1])<14)?40:0;
            const distance=cost.get(current)+Math.hypot((next[0]-point[0])*1.45,next[1]-point[1])+near;
            if(distance<(cost.get(key)??Infinity)){cost.set(key,distance);previous.set(key,{from:current,edge})}
        }
    }
    const chain=[];let key=end;
    while(key!==start){const step=previous.get(key);chain.unshift(step);key=step.from}
    const line=[];
    for(const {from,edge} of chain){
        const forward=vertexKey(edge.from)===from;
        line.push(...(forward?edge.raw??edge.line:[...(edge.raw??edge.line)].reverse()).slice(0,-1));
    }
    line.push(watersheds.get(end).point);
    const points=[start,...chain.map((_,k)=>k+1<chain.length?chain[k+1].from:end)].map(k=>watersheds.get(k).point);
    return {points,line};
}
const riverMouth=geographyPoint(.49,1);
const mainWater=watercourse(geographyPoint(.53,.14),riverMouth,cityTiles.map(id=>[provinces[id].x,provinces[id].y]));
mainWater.line.push(riverMouth);
{
    // The river ends where it first meets the sea, plus one short step outward.
    // The river turns into the sea at the first place its course comes within a
    // few units of the coast, so it meets the inlet instead of running beside it.
    const line=mainWater.line;
    for(let i=Math.floor(line.length*.4);i<line.length;i++){
        const [x,y]=line[i];
        const coast=worldLandmass.reduce((best,p)=>Math.hypot(p[0]-x,p[1]-y)<Math.hypot(best[0]-x,best[1]-y)?p:best);
        const gap=Math.hypot(coast[0]-x,coast[1]-y);
        if(gap>7&&i<line.length-1)continue;
        // Open water lies where probes around the coast point leave the land; the
        // river's last step heads that way so it runs into the bay, not along it.
        let dx=0,dy=0;
        for(let a=0;a<24;a++){
            const c=Math.cos(a*Math.PI/12),s=Math.sin(a*Math.PI/12);
            if(!onLand([coast[0]+c*6,coast[1]+s*6]))dx+=c,dy+=s;
        }
        const d=Math.hypot(dx,dy)||1;
        line.length=i+1;
        line.push(coast,[coast[0]+dx/d*4,coast[1]+dy/d*4],[coast[0]+dx/d*9,coast[1]+dy/d*9]);
        break;
    }
}
const worldRiver=mainWater.line;
const streams=[worldRiver,watercourse(geographyPoint(.27,.31),mainWater.points[Math.floor(mainWater.points.length*.54)]).line];
// Chaikin smoothing softens the border-following zigzags into natural meanders.
function chaikin(line,passes=2){
    for(let n=0;n<passes;n++)line=[line[0],...line.slice(0,-1).flatMap((p,i)=>{
        const q=line[i+1];
        return [[p[0]*.75+q[0]*.25,p[1]*.75+q[1]*.25],[p[0]*.25+q[0]*.75,p[1]*.25+q[1]*.75]];
    }),line.at(-1)];
    return line;
}
streams.forEach((stream,i)=>{streams[i]=chaikin(stream)});
const waterShapes=streams.map((stream,index)=>{
    const banks=[[],[]];
    stream.forEach(([x,y],i)=>{
        // Normals come from a wide window of the course, so tight meanders never
        // fold a bank back over itself.
        const next=stream[Math.min(i+4,stream.length-1)],last=stream[Math.max(0,i-4)];
        const dx=next[0]-last[0],dy=next[1]-last[1],length=Math.hypot(dx,dy)||1;
        const width=(index?.5:1)*(1.1+3.2*i/stream.length);
        banks.forEach((bank,side)=>bank.push([x+(side?1:-1)*dy*width/length,y-(side?1:-1)*dx*width/length]));
    });
    return [...banks[0],...banks[1].reverse()];
});
const source=worldRiver[0];
const worldLakes=[Array.from({length:45},(_,i)=>{
    const angle=i*Math.PI*2/45,radius=1+.17*Math.sin(3*angle)+.12*Math.cos(5*angle);
    return [source[0]+10*radius*Math.cos(angle),source[1]+6*radius*Math.sin(angle)];
})];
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
function road(a,b){return routeBetween(a,b)?.surface==='paved'}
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
function unitFigure(s,u,parts){
    const p=unitPose(s,u,true);
    const shadow=svg('ellipse',{cx:3,cy:1,rx:u.type==='tank'?11:5,ry:u.type==='tank'?3.7:2.4,fill:'#34382d',opacity:.24,filter:'url(#shadowSoft)'})+
        svg('ellipse',{cx:0,cy:0,rx:u.type==='tank'?7:2.8,ry:1.4,fill:'#292f24',opacity:.31});
    const cols=Math.min(4,parts.length);
    const image=figureLayout(parts).map(({x,y,figureSize},i)=>{
        const part=parts[i];
        return svg('image',{href:modelImage(part,p.angle,p.step),x:x-figureSize*modelAnchor.x,y:y-figureSize*modelAnchor.y,width:figureSize,height:figureSize,class:'miniature',style:'image-rendering:pixelated'});
    }).join('');
    const health=svg('rect',{x:-13,y:8,width:26,height:4,fill:'#24302b'})+
        svg('rect',{class:'health-fill',x:-12,y:9,width:24*u.hp/u.maxHp,height:2,fill:u.side?'#f19475':'#91d3e0'});
    const strength=svg('text',{x:16,y:14,class:'strength',stroke:u.side?'#733d32':'#204a61'},u.hp);
    return svg('g',{class:'counter','data-u':u.id,role:'button',tabindex:0,'aria-label':u.name+', '+u.hp+' health, '+u.attack+' attack',
        transform:transformPose(p)},shadow+image+svg('g',{class:'map-readout'},health+strength)+
        svg('ellipse',{class:'counter-hit',cx:(cols-1)*10,cy:-7,rx:(cols-1)*10+7,ry:u.type==='tank'?15:13,fill:'transparent'}));
}
function cityDistrict(i,instances){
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
    const data=target.closest('[data-city],[data-city-label]')?.dataset;
    return data?Number(data.city??data.cityLabel):null;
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
function mountMap() {
    const map=el('map');
    if(el('terrainLayer'))return;
    const defs='<filter id="shadowSoft" x="-50%" y="-70%" width="200%" height="240%"><feGaussianBlur stdDeviation="1.2"/></filter>';
    const {left,top,right,bottom}=landscapeExtent;
    const scenery=buildLandscape();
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
    let art=svg('defs',{},defs+landClip+politicalLand+bridgeScarClip+fogMask+scenery.treeDefs)+svg('image',{href:worldTerrainBackdrop(scenery),x:0,y:0,width:840,height:530,
        class:'map-pixel-art','pointer-events':'none'});
    art+='<g class="sea"><text x="328" y="82">Longsound</text><text x="686" y="509">Alder Estuary</text></g>'+
        '<g class="carto" transform="translate(785 62)"><text x="-3" y="-16">N</text><path d="M0 -9l-6 24 6-5 6 5Z" fill="none" stroke="#c0d0bd"/></g>'+
        `<g class="geography-label"><text x="${provinces[62].x}" y="${provinces[62].y+12}">Ironback Uplands</text></g>`;
    art+=svg('g',{id:'terrainLayer',mask:'url(#politicalLand)','clip-path':'url(#worldLandClip)'},provinces.map((p,i)=>svg('polygon',{
        class:'province','data-p':i,tabindex:0,role:'button','aria-label':p.name+', '+terrain[i],
        points:p.poly})).join(''));
    // Only the ownership tint needs a live mask; static art is clipped when it is painted.
    art+=svg('g',{'pointer-events':'none'},provinceBorderArt()+scenery.fields);
    art+=svg('g',{id:'controlPoints','pointer-events':'none'},provinces.map((p,i)=>
        svg('path',{class:'control-point','data-control':i,d:controlPointPath,transform:`translate(${artSnap(p.x)} ${artSnap(p.y)})`})).join(''));
    for(const id of ['industryYards','baseRoads','roadLayer','bridges','battleScars','scenery','cityLayer','fogLayer','groundRoutes','movePreview','groundUnits','supportGuides','theatreAssets','effects','formationTags','positionDots','labels','selectionBox'])
        art+=svg('g',{id,
            'pointer-events':['industryYards','baseRoads','bridges','battleScars','scenery','labels','effects','positionDots','groundRoutes','supportGuides','movePreview','fogLayer','selectionBox'].includes(id)?'none':'inherit'});
    map.innerHTML=art;
    map.insertBefore(el('controlPoints'),el('groundRoutes'));
    setLayer('baseRoads',mapRoadArt());
    setLayer('bridges',mapBridgeArt());
    // Intelligence hides formations through visionFor(). The terrain remains
    // visible so province colors never acquire hard sight-cutoff overlays.
    setLayer('fogLayer','');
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
function drawFog(){setLayer('fogLayer','')}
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
let roadLevels='',industryNodes=[],industryLevels='';
function updateBuilding(node,site){
    const kind=node.dataset.building;
    const upgrade=facilityUpgrades[kind];
    const complete=upgrade?Number(site?.[upgrade.base])>=2:!!site?.[kind];
    const stage=complete?'complete':site?.job?.kind===kind?'foundation':'empty';
    if(node.dataset.stage===stage)return;
    node.dataset.stage=stage;
    setAttr(node,'visibility',stage==='empty'?'hidden':'visible');
    setAttr(node.previousElementSibling,'visibility',stage==='complete'?'visible':'hidden');
    if(stage!=='empty')setAttr(node,'href',buildingImage(kind,stage==='foundation',artRaster(Number(node.getAttribute('width')))));
}
function drawMap(s) {
    mountMap();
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
    if(yields!==industryLevels){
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
        setLayer('roadLayer',(built.length?roadImage(roadArtCanvas(built)):'')+markers);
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
        groundNodes.set(u.id,{node,groups,parts,layout:figureLayout(parts),models:[...node.querySelectorAll('image')],readout:node.querySelector('.map-readout'),roster:u.roster});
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
            entry.roster=u.roster;
        }
        node.classList.toggle('selected-counter',formationSelected(u.id));
        setAttr(node,'aria-pressed',formationSelected(u.id));
        node.classList.toggle('fighting',!!u.fight);
        setAttr(node,'aria-label',u.name+', '+u.hp+' health, '+u.attack+' attack');
        setAttr(node.querySelector('.health-fill'),'width',24*u.hp/u.maxHp);
        setText(node.querySelector('.strength'),u.hp);
    }
    pruneCounters(assetNodes,assets);
    for(const u of assets){
        let entry=assetNodes.get(u.id);
        if(entry&&entry.roster===u.roster)continue;
        const groups=u.roster?visualGroups(u):[{part:u,count:1}],parts=groups.map(g=>g.part);
        const layout=figureLayout(parts);
        if(!landAsset(u))layout[0].figureSize=craft[u.type][1]==='airfield'?51:48;
        const art=assetFigure(u,parts,layout);
        if(entry)entry.node.innerHTML=art.slice(art.indexOf('>')+1,art.lastIndexOf('</g>'));
        else entry={node:addMapNode(el('theatreAssets'),art)};
        Object.assign(entry,{groups,parts,layout,roster:u.roster,models:[...entry.node.querySelectorAll('image')]});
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
    const frame=modelFrame(unit,angle,step,action);
    if(image.modelFrame!==frame.key||!modelBounds.has(frame.key)){
        setAttr(image,'href',modelImage(unit,angle,step,frame));
        image.modelFrame=frame.key;
    }
    return modelBounds.get(frame.key);
}
function placeCombatMuzzles(frames,action,part,angle,step,pose,size){
    if(!action)return;
    for(const shot of action.shots){
        const muzzle=weaponMuzzle(part,angle,step,action,shot.mount||'primary',pose,size);
        if(muzzle)frames.muzzles.set(shot.id,muzzle);
    }
}
function updateFormationModels(u,p,entry,frames){
    let left=0,right=0;
    entry.models.forEach((image,i)=>{
        const part=entry.parts[i],action=frames.actions.get(u.id+'/'+i);
        const angle=battleAngle(part,p.angle,action),step=action?0:p.step;
        const bounds=updateModel(image,part,angle,step,action);
        const {x,y,figureSize}=entry.layout[i],start=x-figureSize*modelAnchor.x;
        placeCombatMuzzles(frames,action,part,angle,step,{x:p.x+x*p.scale,y:p.y+y*p.scale},figureSize*p.scale);
        left=Math.min(left,start+bounds.left*figureSize);
        right=Math.max(right,start+bounds.right*figureSize);
    });
    return {left:left*p.scale,right:right*p.scale};
}
function updateMapPoses(s,frames=battlefieldFrames(s),vision=visionFor(s,0)){
    const units=s.units.filter(u=>vision.visible.has(u.id)),assets=s.assets.filter(u=>vision.visible.has(u.id));
    syncFormationCounters(s,units,assets);
    drawFog(s,vision.sources);
    for(const [i,buildings] of cityNodes){
        const {plots}=citySites[i];
        for(const [index,building] of buildings.entries()){
            const [x,y]=plots[Math.floor(index/2)];
            updateBuilding(building,s.owners[i]===0||vision.sees({x,y})?s.sites[i]:null);
        }
    }
    const poses=[],viewScale=el('map').getScreenCTM()?.a||1,readoutScale=Math.min(1,2.35/viewScale);
    for(const u of units){
        const entry=groundNodes.get(u.id),{node,groups,readout}=entry,p=unitPose(s,u,true);
        setAttr(node,'transform',transformPose(p));
        const bounds=updateFormationModels(u,p,entry,frames);
        node.classList.toggle('combat-hit',frames.hit.has(u.id));
        setAttr(readout,'transform',`translate(0 8) scale(${readoutScale}) translate(0 -8)`);
        poses.push({unit:u,pose:p,groups,...bounds,kind:'ground',maxHp:u.maxHp});
    }
    for(const u of assets){
        const entry=assetNodes.get(u.id),{node,groups}=entry,p={...assetPose(u),angle:assetHeading(u),step:0};
        setAttr(node,'transform',transformPose(p));
        node.classList.toggle('selected-counter',formationSelected(u.id));
        setAttr(node,'aria-pressed',formationSelected(u.id));
        node.classList.toggle('fighting',!!u.fight);
        node.classList.toggle('combat-hit',frames.hit.has(u.id));
        const bounds=updateFormationModels(u,p,entry,frames);
        poses.push({unit:u,pose:p,groups,...bounds,
            kind:'asset',maxHp:u.maxHp??craft[u.type][2]});
    }
    drawGroundRoutes(s,viewScale);
    updateFormationTags(s,poses);
    drawPositionDots(s,vision.visible);
}
