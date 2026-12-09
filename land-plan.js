'use strict';
// Visual land placement (owned by Claude): WHERE roads, mountains, trees, rocks, meadow patches and buildings go.
// pixel-art.js (Codex) decides how they look. Visual only: movement, pathfinding, combat and capture never read this.
// Every drawn road is a real route, so marching units stay on it. Peaks, trees and rocks keep clear of every route
// and province centre, so units stay easy to spot wherever they stand or walk.
// map.js's row/column classes are only the design intent fed to placement. Once the land is placed, each province's
// gameplay terrain is re-derived from what is actually drawn inside it (classifyTerrain), so the map and the rules agree.
const terrainIntent=[...terrain];
const terrainThresholds={Mountain:.35,Forest:.2,Hill:.1};
const LAND_AREA=null; // a review rectangle [x0,y0,x1,y1], or null for the whole map
// One scale for every building on the map, generated or player-built: footprint [width along x, depth along y] in map
// units. pixel-art.js draws every kind with one voxel routine at this size, so an asset looks the same wherever it
// appears. New buildings get an entry here and a lot from the same placer below.
const buildingFootprints={
    hall:[8.5,6],longhouse:[7,4],house:[5,3.8],tower:[4,4],           // city houses
    farmstead:[8,6],mine:[8,6],oilwell:[8,6],farm:[7,5],              // production, by material
    barracks:[8,5],barracks2:[6,4],factory:[10,6.5],factory2:[7,5],works:[9,6],works2:[6,4],armory:[8,6],airfield:[9,5] // player-built, in cities
};
const landPlanData=buildLandPlan(LAND_AREA);
const landPlan=()=>landPlanData;
const terrainCoverage=classifyTerrain(landPlanData);
function buildLandPlan(area){
    const random=rng(40213);
    const inArea=(x,y,pad=0)=>!area||x>=area[0]-pad&&x<=area[2]+pad&&y>=area[1]-pad&&y<=area[3]+pad;
    // Where units stand or walk: province centres and every route, drawn or not, as distance fields in map units.
    const W=840,H=530;
    function distanceField(seed){
        const d=new Float32Array(W*H).fill(1e4),mark=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<W&&y<H)d[y*W+x]=0};
        seed(mark);
        const relax=(i,j,c)=>{if(d[j]+c<d[i])d[i]=d[j]+c};
        for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(x)relax(i,i-1,1);if(y){relax(i,i-W,1);if(x)relax(i,i-W-1,1.414);if(x<W-1)relax(i,i-W+1,1.414)}}
        for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const i=y*W+x;if(x<W-1)relax(i,i+1,1);if(y<H-1){relax(i,i+W,1);if(x<W-1)relax(i,i+W+1,1.414);if(x)relax(i,i+W-1,1.414)}}
        return (x,y)=>d[Math.max(0,Math.min(H-1,Math.round(y)))*W+Math.max(0,Math.min(W-1,Math.round(x)))];
    }
    const markLine=(mark,pts)=>{for(let i=1;i<pts.length;i++){
        const [ax,ay]=pts[i-1],[bx,by]=pts[i],n=Math.ceil(Math.hypot(bx-ax,by-ay)*2);
        for(let k=0;k<=n;k++)mark(ax+(bx-ax)*k/n,ay+(by-ay)*k/n);
    }};
    const routeDistance=distanceField(mark=>{for(const r of routeList)markLine(mark,r.pts.map(p=>[p.x,p.y]))});
    const borderDistance=distanceField(mark=>{for(const e of sharedEdges.values())markLine(mark,e.line)});
    const centreDistance=distanceField(mark=>provinces.forEach(p=>mark(p.x,p.y)));
    const unitClearance=(x,y,radius)=>centreDistance(x,y)>13+radius&&routeDistance(x,y)>4+radius;
    // The province under a point: the power-diagram cell the borders were bent from (exact away from the bends).
    const {sites,weights}=generatorSites;
    const provinceAt=(x,y)=>{let best=0,bd=Infinity;sites.forEach(([sx,sy],i)=>{const d=(x-sx)**2+(y-sy)**2-weights[i];if(d<bd){bd=d;best=i}});return best};
    const neighbours=(a,b)=>[...sharedEdges.values()].some(e=>e.cells.includes(a)&&e.cells.includes(b));

    // Roads: the highways plus the Highwatch to Drift Harbour route, which bends round the Ironback range.
    const drawn=new Set(routeList.filter(r=>r.surface==='paved'));
    for(const r of routeGraphPath(30,72))drawn.add(r);
    const roads=[...drawn].filter(r=>r.pts.some(p=>inArea(p.x,p.y,20))).map(r=>({a:r.a,b:r.b,pts:r.pts.map(p=>[p.x,p.y])}));
    const degree=new Map();
    for(const {a,b} of roads)for(const id of [a,b])degree.set(id,(degree.get(id)||0)+1);
    const junctions=[...degree].filter(([,n])=>n>=3).map(([id])=>({province:id,x:provinces[id].x,y:provinces[id].y}));

    // Mountain ranges: connected groups of Mountain provinces. Peaks grow toward a range's interior; foothills ring it.
    const mountains=provinces.filter(p=>terrainIntent[p.id]==='Mountain').map(p=>p.id),seen=new Set(),ranges=[];
    for(const start of mountains){
        if(seen.has(start))continue;
        const group=[start];seen.add(start);
        for(let k=0;k<group.length;k++)for(const id of mountains)if(!seen.has(id)&&neighbours(group[k],id)){seen.add(id);group.push(id)}
        // The range's own edge: borders between a member and a non-member (the map frame does not end a range).
        const rim=[...sharedEdges.values()].filter(e=>e.cells.length===2&&e.cells.filter(c=>group.includes(c)).length===1).map(e=>e.line);
        const depth=distanceField(mark=>rim.forEach(l=>markLine(mark,l)));
        const xs=group.flatMap(id=>provinces[id].boundary.map(p=>p[0])),ys=group.flatMap(id=>provinces[id].boundary.map(p=>p[1]));
        const peaks=[],foothills=[];
        // Peaks overlap into one massif; tall art rises above its foot, so clearance is tested over the whole silhouette.
        const fits=(x,y,size,list,k=.52)=>list.every(o=>Math.hypot(o.x-x,o.y-y)>k*(o.size+size));
        const clear=(x,y,size)=>unitClearance(x,y,size*.45)&&unitClearance(x,y-size*.5,size*.45);
        for(let n=0;n<2600;n++){
            const x=Math.min(...xs)-26+random()*(Math.max(...xs)-Math.min(...xs)+52);
            const y=Math.min(...ys)-26+random()*(Math.max(...ys)-Math.min(...ys)+52);
            if(x<-8||x>848||y<-8||y>538||!inArea(x,y))continue;
            const inside=group.includes(provinceAt(x,y)),d=depth(x,y);
            if(inside&&d>4){
                const size=Math.min(28,10+d*.55)*(.8+.35*random());
                if(clear(x,y,size)&&fits(x,y,size,peaks,.36))peaks.push({x,y,size});
            }else if(d<22&&random()<.25&&foothills.length<1.6*peaks.length+6){
                const size=5+5*random();
                if(unitClearance(x,y,size*.4)&&fits(x,y,size,[...peaks,...foothills]))foothills.push({x,y,size});
            }
        }
        if(peaks.length||foothills.length)ranges.push({provinces:group,peaks,foothills});
    }
    const tall=ranges.flatMap(r=>[...r.peaks,...r.foothills]);
    const openGround=(x,y,radius)=>inArea(x,y)&&unitClearance(x,y,radius)&&tall.every(o=>Math.hypot(o.x-x,o.y-y)>o.size*.6+radius);

    // Settlements and production buildings: visual stand-ins for existing data (city provinces, and each province's
    // output in balance.provinces). Placed before trees and hills, which then keep clear of them. They have their own
    // seeds per province, so every building lands in the same spot on every load whatever else changes.
    const lots=[]; // every building footprint, as {x,y,w,d} boxes centred on (x,y)
    const freeLot=(x,y,w,d,gap)=>lots.every(o=>Math.abs(o.x-x)>(o.w+w)/2+gap||Math.abs(o.y-y)>(o.d+d)/2+gap);
    // Roads are about 3.5 units wide: town buildings may line them (street), production buildings keep a verge.
    const lotClear=(x,y,w,d,id,street=0)=>routeDistance(x,y)>2.5-street+Math.max(w,d)/2&&
        Math.hypot(x-provinces[id].x,y-provinces[id].y)>6+Math.max(w,d)/2&&tall.every(o=>Math.hypot(o.x-x,o.y-y)>o.size*.6+Math.max(w,d)/2)&&
        provinceAt(x,y)===id; // the province lookup is the costly test, so it runs last
    // Every point of a footprint, its yard included: inside the province, off the roads and clear of the border.
    const footprintClear=(x,y,w,d,id,road,border=3)=>{
        for(let i=0;i<=4;i++)for(let j=0;j<=2;j++){const px=x-w/2+w*i/4,py=y-d/2+d*j/2;if(routeDistance(px,py)<road||borderDistance(px,py)<border)return false}
        return [[-1,-1],[1,-1],[-1,1],[1,1]].every(([sx,sy])=>provinceAt(x+sx*w/2,y+sy*d/2)===id);
    };
    const cities=[],works=[],workKinds={supplies:'farmstead',steel:'mine',fuel:'oilwell',food:'farm'};
    for(const id of cityTiles.filter(id=>inArea(provinces[id].x,provinces[id].y))){
        const draw=rng(7001+id*31),{x:cx,y:cy}=provinces[id],buildings=[];
        // A producing city's works go in the town's outer band, so the houses then close round them.
        const output=balance.provinces[id]?.[1];
        if(output&&balance.provinces[id][2]>0){
            const draw=rng(9103+id*17),[w,d]=buildingFootprints[workKinds[output]];
            let best=null;
            for(let n=0;n<600;n++){
                const a=draw()*Math.PI*2,r=12+22*Math.sqrt(draw()),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.8;
                if(!freeLot(x,y,w,d,1.5)||!lotClear(x,y,w,d,id,Math.max(w,d)/2)||!footprintClear(x,y,w,d,id,2.2,1.6))continue;
                const score=-r+(footprintClear(x,y,w,d,id,2.2)?0:20);
                if(!best||score<best.score)best={x,y,score};
            }
            if(best){const work={province:id,output,kind:workKinds[output],name:industryNames[output],x:best.x,y:best.y,w,d,inCity:true};works.push(work);lots.push(work)}
        }
        // Lots for the facilities a player can build (Barracks, Tank Factory, Ordnance Works), each with room for its
        // upgrade, are reserved among the blocks before the houses, so a built facility stands inside the town. Until it
        // is built the lot is open town ground. The models' doors and yards face east, so a lot with a street just past
        // its east side wins, then the lot nearest the centre; the upgrade goes west of, behind or in front of it.
        const reserve=rng(4409+id*13),facilities={};
        for(const kind of ['factory','works','barracks','armory','airfield']){ // largest first; the airfield last so the older lots stay put
            // A full town spills outward: each later pass reaches further, and the last keeps a narrower border margin.
            const [w,d]=buildingFootprints[kind],[aw,ad]=buildingFootprints[kind+'2']||[],passes=[[34,3],[48,3],[48,1.6],[56,1.2]];
            let best=null;
            for(let n=0;n<2800&&!(n%700===0&&n&&best);n++){
                const [reach,border]=passes[Math.floor(n/700)],fits=(x,y,w,d)=>
                    freeLot(x,y,w,d,1)&&lotClear(x,y,w,d,id,Math.max(w,d)/2)&&footprintClear(x,y,w,d,id,2.2,border); // roads: the exact footprint test
                const a=reserve()*Math.PI*2,r=7+reach*Math.sqrt(reserve()),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.8;
                const score=r+(routeDistance(x+w/2+2.5,y)<3?0:10);
                if(best&&score>=best.score||!fits(x,y,w,d))continue;
                if(!aw){best={score,lots:[{x,y,w,d}]};continue} // no upgrade, no annex lot
                // West first (the door faces east), then behind, in front, and east last; each may slide along that side.
                const sx=(w-aw)/2,sy=(d-ad)/2,wx=(w+aw)/2+1,wy=(d+ad)/2+1;
                const annex=[[x-wx,y+sy],[x-wx,y],[x-wx,y-sy],[x,y-wy],[x-sx,y-wy],[x+sx,y-wy],[x,y+wy],[x-sx,y+wy],[x+sx,y+wy],
                    [x+wx,y+sy],[x+wx,y],[x+wx,y-sy]].find(([ax,ay])=>fits(ax,ay,aw,ad));
                if(annex)best={score,lots:[{x,y,w,d},{x:annex[0],y:annex[1],w:aw,d:ad}]};
            }
            if(!best)continue;
            [facilities[kind],facilities[kind+'2']]=best.lots;if(!aw)delete facilities[kind+'2'];lots.push(...best.lots);
        }
        // A town hall or market first, close in; then houses of three sizes packed around the centre and along its roads.
        const kinds=['hall',...Array.from({length:34},(_,k)=>k%5===0?'longhouse':k%3===0?'tower':'house')].map(kind=>[kind,...buildingFootprints[kind]]);
        for(const [kind,w0,d0] of kinds){
            for(let n=0;n<200;n++){
                const a=draw()*Math.PI*2,r=kind==='hall'?9+2*draw():8.5+20*Math.sqrt(draw()),w=w0*(.85+.3*draw()),d=d0*(.85+.3*draw());
                const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.8;
                if(freeLot(x,y,w,d,.5)&&lotClear(x,y,w,d,id,.4)&&footprintClear(x,y,w,d,id,0,2)){const b={x,y,w,d,kind,roof:Math.floor(draw()*3)};buildings.push(b);lots.push(b);break}
            }
            if(buildings.length>=24)break;
        }
        const all=[...buildings,...Object.values(facilities)];
        cities.push({province:id,x:cx,y:cy,buildings,facilities,radius:Math.max(...all.map(b=>Math.hypot(b.x-cx,b.y-cy)+Math.max(b.w,b.d)/2))});
    }
    // Rural production: one building for the material the province yields (cities placed theirs above), standing on
    // its own a short walk from the centre.
    for(const p of provinces.filter(p=>balance.provinces[p.id]?.[1]&&balance.provinces[p.id][2]>0&&inArea(p.x,p.y)&&!cityTiles.includes(p.id))){
        const draw=rng(9103+p.id*17),output=balance.provinces[p.id][1],[w,d]=buildingFootprints[workKinds[output]];
        let best=null;
        for(let n=0;n<160;n++){
            const a=draw()*Math.PI*2,r=14+16*draw(),x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r*.85;
            if(!freeLot(x,y,w,d,3)||!openGround(x,y,0)||!lotClear(x,y,w,d,p.id)||!footprintClear(x,y,w,d,p.id,0,1.2))continue;
            const score=Math.abs(r-22)+Math.max(0,8-routeDistance(x,y))+ // not hard against a road
                (footprintClear(x,y,w,d,p.id,0)?0:20); // and well inside the border wherever there is room
            if(!best||score<best.score)best={x,y,score};
        }
        if(!best)continue;
        const work={province:p.id,output,kind:workKinds[output],name:industryNames[output],x:best.x,y:best.y,w,d,inCity:false};
        works.push(work);lots.push(work);
        // A farm works 2-4 cultivated fields beside the farmhouse: flat lots, clear of roads, borders and buildings.
        if(output==='food'){
            work.fields=[];
            for(let n=0;n<240&&work.fields.length<4;n++){
                const a=draw()*Math.PI*2,r=8+12*draw(),fw=9+6*draw(),fd=5+3*draw(),x=best.x+Math.cos(a)*r,y=best.y+Math.sin(a)*r*.8;
                if(!freeLot(x,y,fw,fd,.8)||!lotClear(x,y,fw,fd,p.id,Math.max(fw,fd)/2)||!footprintClear(x,y,fw,fd,p.id,2.4,2.5)||!openGround(x,y,0))continue;
                const field={x,y,w:fw,d:fd,kind:'field',crop:Math.floor(draw()*3)};work.fields.push(field);lots.push(field);
            }
        }
    }
    const clearOfBuildings=(x,y,radius)=>lots.every(o=>Math.abs(o.x-x)>o.w/2+radius+1||Math.abs(o.y-y)>o.d/2+radius+1);
    const open=(x,y,radius)=>openGround(x,y,radius)&&clearOfBuildings(x,y,radius);

    // Rolling hill country: clusters of low rounded bumps through Hill provinces.
    const mounds=[];
    // Land a building stands on keeps its type: trees and bumps it displaces are not drawn but still count toward the
    // province's terrain (classifyTerrain), so adding a settlement never changes movement in that province.
    const cleared={trees:[],mounds:[]};
    for(const p of provinces.filter(p=>terrainIntent[p.id]==='Hill'))for(let n=0;n<160&&mounds.filter(m=>m.province===p.id).length<12;n++){
        const x=p.x+(random()-.5)*76,y=p.y+(random()-.5)*60,size=6+5*random();
        if(provinceAt(x,y)===p.id&&openGround(x,y,size*.4)&&[...mounds,...cleared.mounds].every(m=>Math.hypot(m.x-x,m.y-y)>.75*(m.size+size)))
            (clearOfBuildings(x,y,size*.4)?mounds:cleared.mounds).push({x,y,size,province:p.id});
    }
    // Forests: dense stands of trees in Forest provinces, broken by clearings and the open ground around routes and
    // centres. Elsewhere only the odd lone tree or small clump, which leaves a province flatland.
    const trees=[];
    // Inside a forest the lanes kept clear for units are narrower: about one tree's width each side of a route.
    const thicket=(x,y)=>inArea(x,y)&&centreDistance(x,y)>11&&routeDistance(x,y)>4.5&&tall.every(o=>Math.hypot(o.x-x,o.y-y)>o.size*.6+2);
    const buckets=new Map(),bucket=(i,j)=>buckets.get(i+','+j)||[]; // 4-unit buckets: every spacing gap is under 4
    const crowded=(x,y,gap)=>{const i=Math.floor(x/4),j=Math.floor(y/4);
        for(let di=-1;di<2;di++)for(let dj=-1;dj<2;dj++)if(bucket(i+di,j+dj).some(t=>Math.hypot(t.x-x,t.y-y)<=gap))return true;return false};
    const plant=(x,y,kind,gap,dense)=>{if((dense?thicket(x,y):openGround(x,y,2))&&!crowded(x,y,gap)){
        const t={x,y,kind},key=Math.floor(x/4)+','+Math.floor(y/4);(clearOfBuildings(x,y,2)?trees:cleared.trees).push(t);buckets.set(key,[...bucket(Math.floor(x/4),Math.floor(y/4)),t])}};
    for(const p of provinces){
        if(terrainIntent[p.id]==='Forest'){
            // One stand fills the province, with a ragged edge a few units inside its border, broken by 2-4 clearings.
            const xs=p.boundary.map(q=>q[0]),ys=p.boundary.map(q=>q[1]),clearings=[],kind=random()<.55?'pine':'broadleaf',phase=random()*6;
            for(let n=0;n<30&&clearings.length<2+Math.floor(random()*3);n++){
                const x=Math.min(...xs)+random()*(Math.max(...xs)-Math.min(...xs)),y=Math.min(...ys)+random()*(Math.max(...ys)-Math.min(...ys));
                if(provinceAt(x,y)===p.id)clearings.push({x,y,r:5+5*random()});
            }
            for(let y=Math.min(...ys);y<=Math.max(...ys);y+=3)for(let x=Math.min(...xs);x<=Math.max(...xs);x+=3.2){
                const jx=x+(random()-.5)*1.8,jy=y+(random()-.5)*1.6;
                if(provinceAt(jx,jy)!==p.id||clearings.some(c=>Math.hypot(jx-c.x,jy-c.y)<c.r))continue;
                if(borderDistance(jx,jy)<3.5+3*(1+Math.sin(jx*.21+phase)*Math.sin(jy*.17-phase)))continue;
                plant(jx,jy,random()<.85?kind:kind==='pine'?'broadleaf':'pine',2.6,true);
            }
        }else if(random()<.3){
            const cx=p.x+(random()-.5)*44,cy=p.y+(random()-.5)*36,kind=random()<.5?'pine':'broadleaf',count=1+Math.floor(random()*3);
            if(provinceAt(cx,cy)!==p.id)continue;
            for(let k=0;k<count*3&&trees.filter(t=>Math.hypot(t.x-cx,t.y-cy)<10).length<count;k++)plant(cx+(random()-.5)*12,cy+(random()-.5)*9,kind,3.6);
        }
    }
    // Rocky outcrops: a few in Hill provinces and along the foothills.
    const outcrops=[];
    for(const p of provinces.filter(p=>terrainIntent[p.id]==='Hill'||terrainIntent[p.id]==='Mountain'))for(let n=0;n<12;n++){
        const x=p.x+(random()-.5)*56,y=p.y+(random()-.5)*44;
        if(provinceAt(x,y)===p.id&&open(x,y,3)&&outcrops.every(o=>Math.hypot(o.x-x,o.y-y)>30)){outcrops.push({x,y,size:3+3*random()});break}
    }
    // Ground patches the grass art blends in: dry earth and wildflower meadows. Flat, so units may stand on them.
    const patches=[];
    for(let n=0;n<220;n++){
        const x=random()*840,y=random()*530,kind=random()<.4?'dry':'flowers',size=kind==='dry'?5+8*random():10+18*random();
        if(inArea(x,y)&&patches.every(o=>Math.hypot(o.x-x,o.y-y)>o.size+size))patches.push({x,y,size,kind});
    }
    return {area,roads,junctions,ranges,mounds,trees,outcrops,patches,cities,works,cleared,provinceAt};
}
// Gameplay terrain from drawn coverage. Every province is sampled on a 2-unit grid and each sample is tested against
// the land art: rocky ground (the range's provinces, as drawn) and peaks are Mountain, tree canopy is Forest, hill
// bumps and foothills are Hill, including any a building displaced. Coverage is a share of the province's area, so big and small provinces compare fairly.
// Rule: score = coverage / threshold; the highest score of at least 1 wins, otherwise Flatland. Roads are ignored.
function classifyTerrain(plan){
    const step=2,W=420,H=265,cells=new Int16Array(W*H),masks={Mountain:new Uint8Array(W*H),Forest:new Uint8Array(W*H),Hill:new Uint8Array(W*H)};
    for(let j=0;j<H;j++)for(let i=0;i<W;i++)cells[j*W+i]=plan.provinceAt(i*step+1,j*step+1);
    const disc=(mask,x,y,r)=>{for(let j=Math.max(0,Math.floor((y-r)/step));j<=Math.min(H-1,Math.ceil((y+r)/step));j++)
        for(let i=Math.max(0,Math.floor((x-r)/step));i<=Math.min(W-1,Math.ceil((x+r)/step));i++)
            if(Math.hypot(i*step+1-x,j*step+1-y)<=r)mask[j*W+i]=1};
    for(const range of plan.ranges){
        for(let k=0;k<W*H;k++)if(range.provinces.includes(cells[k]))masks.Mountain[k]=1;
        for(const o of range.peaks)disc(masks.Mountain,o.x,o.y-o.size*.3,o.size*.55);
        for(const o of range.foothills)disc(masks.Hill,o.x,o.y,o.size*.6);
    }
    for(const o of [...plan.mounds,...plan.cleared.mounds])disc(masks.Hill,o.x,o.y,o.size*.6);
    for(const t of [...plan.trees,...plan.cleared.trees])disc(masks.Forest,t.x,t.y,2.6);
    const coverage=provinces.map(()=>({Mountain:0,Forest:0,Hill:0,area:0}));
    for(let k=0;k<W*H;k++){const c=coverage[cells[k]];c.area++;for(const kind in masks)c[kind]+=masks[kind][k]}
    coverage.forEach((c,id)=>{
        for(const kind in masks)c[kind]/=c.area||1;
        let best='Flatland',score=1-1e-9;
        for(const kind in terrainThresholds){const v=c[kind]/terrainThresholds[kind];if(v>score){best=kind;score=v}}
        terrain[id]=best;
    });
    return coverage;
}
