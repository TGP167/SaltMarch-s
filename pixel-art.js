'use strict';
// One pixel grid for the whole map. The road layer has always been drawn at
// three art pixels per map unit; every other map graphic now shares that grid,
// a single palette and hard (non anti-aliased) edges.
const ART_DENSITY=3;
const BAYER4=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const hexRGB=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
function colorRamp(base,steps=[-.46,-.24,0,.24],shadow='#28352f',light='#f6f0d8'){
    const b=hexRGB(base),d=hexRGB(shadow),l=hexRGB(light);
    return steps.map(t=>b.map((v,i)=>Math.round(t<0?v+(d[i]-v)*-t:v+(l[i]-v)*t)));
}
// Each base colour already used on the map contributes a four-step shading ramp.
const MAP_PALETTE=[
    // open land, by terrain
    '#c4c1a7','#b2af9e','#a4ad96','#a6b6a5','#8d9c78','#a2a07a','#b1aba2',
    // vegetation
    '#748957','#536d45','#9da76f','#61744e',
    // sea, river and shore
    '#2e4c57','#3a6069','#4a7076','#547e87','#769899','#cec49d','#849984',
    // roads, timber, stone, roofs, crops, snow, bark
    '#d4c5a3','#897e68','#b79a72','#71604b','#bbaf90','#7d7c67','#9f7058','#b3a374','#a4ad77','#e2dcc4','#4c493b'
].flatMap(c=>colorRamp(c));
const paletteCache=new Int16Array(1<<18).fill(-1);
function paletteColor(r,g,b){
    const key=(r>>2)<<12|(g>>2)<<6|(b>>2);
    let index=paletteCache[key];
    if(index<0){
        let best=Infinity;
        MAP_PALETTE.forEach(([pr,pg,pb],i)=>{
            const dr=pr-r,dg=pg-g,db=pb-b,error=2*dr*dr+4*dg*dg+3*db*db;
            if(error<best){best=error;index=i}
        });
        paletteCache[key]=index;
    }
    return MAP_PALETTE[index];
}
const clampByte=n=>n<0?0:n>255?255:n|0;
// Hardens a canvas into pixel art: alpha becomes on/off, colours snap to the
// shared palette, and gradients become ordered dither instead of blur.
function crispen(canvas,{dither=0,cut=128,alpha=255,color=null}={}){
    const ctx=canvas.getContext('2d'),{width,height}=canvas;
    const image=ctx.getImageData(0,0,width,height),d=image.data,fixed=color&&hexRGB(color);
    for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
        if(d[i+3]<cut){d[i+3]=0;continue}
        d[i+3]=alpha;
        if(fixed){d[i]=fixed[0];d[i+1]=fixed[1];d[i+2]=fixed[2];continue}
        const t=dither?(BAYER4[(y&3)<<2|(x&3)]/16-.47)*dither:0;
        const [r,g,b]=paletteColor(clampByte(d[i]+t),clampByte(d[i+1]+t),clampByte(d[i+2]+t));
        d[i]=r;d[i+1]=g;d[i+2]=b;
    }
    ctx.putImageData(image,0,0);
    return canvas;
}
// A one-pixel silhouette outline, the usual way pixel sprites separate from ground.
function outlinePixels(canvas,color){
    const ctx=canvas.getContext('2d'),{width,height}=canvas,[r,g,b]=hexRGB(color);
    const image=ctx.getImageData(0,0,width,height),d=image.data,solid=new Uint8Array(width*height);
    for(let i=0;i<solid.length;i++)solid[i]=d[i*4+3]>0?1:0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=y*width+x;
        if(solid[i])continue;
        if((x>0&&solid[i-1])||(x<width-1&&solid[i+1])||(y>0&&solid[i-width])||(y<height-1&&solid[i+width])){
            d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=255;
        }
    }
    ctx.putImageData(image,0,0);
    return canvas;
}
const artSnap=n=>Math.round(n*ART_DENSITY)/ART_DENSITY;
// Turns a ring into axis-aligned steps on the art grid, so vector clips and
// masks share the exact staircase edges of the painted coastline.
function pixelStair(points){
    const g=ART_DENSITY,out=[];
    const push=(x,y)=>{
        const n=out.length;
        if(n>=2){
            const [ax,ay]=out[n-2],[bx,by]=out[n-1];
            if(ax===bx&&bx===x||ay===by&&by===y){out[n-1]=[x,y];return}
        }
        out.push([x,y]);
    };
    let cx=Math.round(points[0][0]*g),cy=Math.round(points[0][1]*g);
    push(cx,cy);
    for(const [px,py] of points.slice(1).concat([points[0]])){
        const sx=cx,sy=cy,tx=Math.round(px*g),ty=Math.round(py*g),dx=tx-sx,dy=ty-sy;
        while(cx!==tx||cy!==ty){
            const stepX=Math.sign(tx-cx),stepY=Math.sign(ty-cy);
            const error=(x,y)=>Math.abs((x-sx)*dy-(y-sy)*dx);
            if(!stepY||stepX&&error(cx+stepX,cy)<=error(cx,cy+stepY))cx+=stepX;else cy+=stepY;
            push(cx,cy);
        }
    }
    return out.map(([x,y])=>[x/g,y/g]);
}
const ringPath=rings=>rings.map(ring=>'M'+ring.map(([x,y])=>+x.toFixed(4)+' '+(+y.toFixed(4))).join('L')+'Z').join('');
const pixelLand=pixelStair(worldLandmass);
const pixelWater=[...worldLakes,...waterShapes].map(pixelStair);
const pixelLandPathData=ringPath([pixelLand,...worldLakes.map(pixelStair)]);
// Map sprites are rasterised so one model pixel is exactly one art pixel.
const artSpriteSize=size=>Math.max(8,Math.round(size/2)*2);
const artRaster=size=>artSpriteSize(size)*ART_DENSITY;
function pixelShadow(cx,cy,rx,ry,opacity=.34,attrs={}){
    const w=Math.ceil(rx*2+1),h=Math.ceil(ry*2+1),key=[w,h,rx,ry].join('/');
    pixelShadow.cache??=new Map();
    if(!pixelShadow.cache.has(key)){
        const {canvas,ctx}=pixelCanvas(w,h,-w/2,-h/2,ART_DENSITY);
        ctx.fillStyle='#000';ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,2*Math.PI);ctx.fill();
        const image=ctx.getImageData(0,0,canvas.width,canvas.height),d=image.data;
        for(let y=0,i=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++,i+=4){
            // A checker fringe gives the shadow a dithered rim instead of a blur.
            const edge=d[i+3]<200&&d[i+3]>60;
            d[i+3]=d[i+3]>=200||edge&&(x+y)%2===0?255:0;
            d[i]=58;d[i+1]=66;d[i+2]=54;
        }
        ctx.putImageData(image,0,0);
        pixelShadow.cache.set(key,canvas.toDataURL());
    }
    return svg('image',{href:pixelShadow.cache.get(key),x:artSnap(cx-w/2),y:artSnap(cy-h/2),width:w,height:h,
        opacity,class:'map-pixel-art',...attrs});
}
// Clips a canvas to land with rivers and lakes cut out (two intersecting clips).
function clipToDryLand(ctx){
    ctx.clip(new Path2D(ringPath([pixelLand])));
    ctx.clip(new Path2D('M-100 -100H940V630H-100Z'+ringPath(pixelWater)),'evenodd');
}
// Province borders as pixels on the shared grid instead of smooth vector strokes.
function provinceBorderArt({color='#3f4c43',clip=clipToDryLand}={}){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#000';ctx.lineWidth=.62;
    ctx.save();clip(ctx);
    for(const edge of sharedEdges.values()){
        if(edge.cells.length<2)continue;
        terrainPath(ctx,edge.line);ctx.stroke();
    }
    ctx.restore();
    crispen(canvas,{cut:90,alpha:100,color});
    return svg('image',{href:canvas.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'});
}
// Territory outlines from territoryEdges(): one pixel line per side, green for the player, red for the enemy.
function territoryOutlineArt(edges){
    return ['#267744','#b83c32'].map((color,side)=>{
        const segments=[],atVertex=new Map();
        for(const edge of edges)if(edge.side===side){
            const line=edge.line,start=vertexKey(line[0]),end=vertexKey(line.at(-1));
            if(start===end)continue;
            const segment={line,start,end,used:false};
            segments.push(segment);
            for(const key of [start,end]){
                if(!atVertex.has(key))atVertex.set(key,[]);
                atVertex.get(key).push(segment);
            }
        }
        // A closed staircase clips its own stroke, keeping all ink inside even at frame corners and holes.
        const rings=[];
        for(let segment of segments){
            if(segment.used)continue;
            const points=[];
            let key=segment.start;
            while(segment){
                segment.used=true;
                const forward=key===segment.start;
                points.push(...(forward?segment.line:[...segment.line].reverse()).slice(0,-1));
                key=forward?segment.end:segment.start;
                segment=atVertex.get(key).find(next=>!next.used);
            }
            rings.push(pixelStair(points));
        }
        const id='frontierRing'+side,clip='frontierClip'+side;
        const use=svg('use',{href:'#'+id,'clip-rule':'evenodd'});
        return svg('defs',{},svg('path',{id,d:ringPath(rings),'clip-rule':'evenodd'})+svg('clipPath',{id:clip},use))+
            svg('use',{href:'#'+id,fill:'none',stroke:color,'stroke-width':2,'shape-rendering':'crispEdges','clip-path':'url(#'+clip+')','data-frontier':side});
    }).join('');
}
// The land layer: grass, ground patches, roads, foothills, mountains, trees and rocks, placed by landPlan()
// (land-plan.js). Province borders, territory outlines and units are separate layers drawn above it.
function grassFieldArt(ctx,random){
    const px=1/ART_DENSITY,side=26;
    ctx.fillStyle='#7d9856';ctx.fillRect(0,0,840,530);
    const tiles=Array.from({length:8},()=>{
        const tile=pixelCanvas(side,side,0,0,ART_DENSITY);
        for(let i=0;i<38;i++){
            const x=artSnap(random()*(side-2)),y=artSnap(1+random()*(side-2));
            tile.ctx.fillStyle=i%3?'#84a05c':'#738f4e';
            tile.ctx.fillRect(x,y,px*(1+Math.floor(random()*4)),px);
            if(i%13===0){
                tile.ctx.fillRect(x-px,y-px,px,px);
                tile.ctx.fillRect(x+2*px,y-2*px,px,2*px);
            }
        }
        return tile.canvas;
    });
    for(let y=0;y<530;y+=side)for(let x=0;x<840;x+=side)
        ctx.drawImage(tiles[Math.floor(random()*tiles.length)],x,y,side,side);
}
function meadowPatch(ctx,{x,y,size,kind},random){
    const dry=kind==='dry',px=1/ART_DENSITY;
    for(let i=0;i<size*(dry?7:1.5);i++){
        const angle=random()*Math.PI*2,r=size*random();
        const dx=artSnap(x+Math.cos(angle)*r),dy=artSnap(y+Math.sin(angle)*r*.53);
        ctx.fillStyle=dry?(i%3?'#a2a07a':'#9da76f'):(i%4?'#d4c5a3':'#b79a72');
        ctx.fillRect(dx,dy,px*(dry?3+Math.floor(random()*5):2),px*(dry?2:1));
        if(!dry){ctx.fillStyle='#748957';ctx.fillRect(dx,dy+px,px,2*px)}
    }
}
function dirtRoads(ctx,roads,random){
    const path=new Path2D();
    for(const {pts} of roads){
        path.moveTo(...pts[0]);
        for(let i=1;i<pts.length;i++)path.lineTo(...pts[i]);
    }
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [width,color] of [[3.7,'#897e68'],[2.9,'#b79a72']]){
        ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(path);
    }
    // Gravel stays on the carriageway, including where several routes share a fork.
    const px=1/ART_DENSITY;
    for(const {pts} of roads)for(let i=1;i<pts.length;i++){
        const [x,y]=pts[i-1],dx=pts[i][0]-x,dy=pts[i][1]-y,len=Math.hypot(dx,dy);
        for(let d=random()*2;d<len;d+=1+random()*2){
            const offset=(random()-.5)*1.7;
            ctx.fillStyle=random()<.5?'#bbaf90':'#a58e6d';
            ctx.fillRect(artSnap(x+(dx*d-dy*offset)/len),artSnap(y+(dy*d+dx*offset)/len),px*2,px);
        }
    }
}
// Roads the player built along unit paths, painted like the planned ones (dirtRoads). Around each end the carriageway of
// every road there is repainted over the new verge, so a junction reads as one fork rather than a road laid on top.
function builtRoadArt(routes,plan){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    dirtRoads(ctx,routes,rng(6007));
    const ends=new Path2D(),surface=new Path2D();
    for(const {pts} of routes)for(const [x,y] of [pts[0],pts.at(-1)]){ends.moveTo(x+4.5,y);ends.arc(x,y,4.5,0,2*Math.PI)}
    for(const {pts} of [...plan.roads,...routes]){surface.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)surface.lineTo(...pts[i])}
    ctx.save();ctx.clip(ends);ctx.lineWidth=2.9;ctx.strokeStyle='#b79a72';ctx.stroke(surface);ctx.restore();
    return svg('image',{href:canvas.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'});
}
function highlandGround(ctx,ranges){
    // Rasterize the union so adjoining mountain provinces share a continuous upland.
    const {canvas,ctx:mask}=pixelCanvas(842,532,-1,-1,1);
    const shapes=ranges.flatMap(range=>range.provinces.map(id=>'M'+provinces[id].poly+'Z'));
    mask.fill(new Path2D(shapes.join('')));
    const {width:w,height:h}=canvas,image=mask.getImageData(0,0,w,h),rgba=image.data;
    const depth=new Uint8Array(w*h);
    for(let i=0;i<depth.length;i++)depth[i]=rgba[i*4+3]>127?32:0;
    for(let i=w+1;i<depth.length-w-1;i++)if(depth[i])
        depth[i]=Math.min(depth[i],1+depth[i-1],1+depth[i-w]);
    for(let i=depth.length-w-2;i>w;i--)if(depth[i])
        depth[i]=Math.min(depth[i],1+depth[i+1],1+depth[i+w]);
    const random=rng(9327);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,k=i*4;
        rgba[k+3]=0;
        if(!depth[i])continue;
        const fold=Math.sin(x*.093+y*.051)*Math.cos(y*.081)+.6*Math.sin(x*.037-y*.13);
        const cover=Math.max(0,Math.min(1,(depth[i]-5+fold*3)/13));
        if(random()>cover)continue;
        const grain=Math.round(fold*3+(random()<.075?10:0));
        rgba[k]=162+grain;rgba[k+1]=161+grain;rgba[k+2]=133+grain;
        rgba[k+3]=Math.round(80+cover*130);
    }
    mask.putImageData(image,0,0);ctx.drawImage(canvas,-1,-1);
}
// Overlapping talus fans and low saddles join nearby peaks without filling a range's valleys.
function massifSkirt(ctx,peaks){
    const fan=[[-.85,.06],[-.67,-.19],[-.38,-.44],[.05,-.51],[.48,-.35],[.78,-.11],[.82,.08],[.48,.19],[.26,.17],[-.14,.24],[-.39,.17],[-.62,.18]];
    for(const [scale,color] of [[1.05,'#899567'],[.94,'#94947a'],[.78,'#a6a18a']]){
        for(const [i,p] of peaks.entries()){
            for(const q of peaks.slice(i+1)){
                const span=Math.hypot(q.x-p.x,q.y-p.y);
                if(span>(p.size+q.size)*.73)continue;
                const half=Math.min(p.size,q.size)*.30*scale;
                const dx=(q.x-p.x)/span*half,dy=(q.y-p.y)/span*half;
                terrainPath(ctx,[[p.x-dy,p.y+dx],[q.x-dy,q.y+dx],[q.x+dy,q.y-dx],[p.x+dy,p.y-dx]],color);
            }
            terrainPath(ctx,fan.map(([x,y])=>[artSnap(p.x+x*p.size*scale),artSnap(p.y+y*p.size*scale)]),color);
        }
    }
    const random=rng(381);
    for(const {x,y,size} of peaks)for(let i=0;i<size*3;i++){
        const a=random()*Math.PI*2,r=Math.sqrt(random());
        ctx.fillStyle=i%3?'#9e9c82':'#b2af9e';
        ctx.fillRect(artSnap(x+Math.cos(a)*r*.77*size),artSnap(y+(Math.sin(a)*r*.24-.045)*size),artSnap(.4+random()*1.2),1/ART_DENSITY);
    }
}
function landRelief(ctx,{x,y,size},kind,random){
    const peak=kind==='peak',hill=kind==='hill';
    const top=-.13+random()*.23,h=peak?.81+random()*.18:hill?.39:kind==='foothill'?.28:.24;
    ctx.save();ctx.translate(artSnap(x),artSnap(y));ctx.scale(size,size);
    ctx.fillStyle=peak?'#61744e55':'#61744e40';ctx.beginPath();
    ctx.ellipse(.04,.12,.55,.13,0,0,2*Math.PI);ctx.fill();
    if(hill||kind==='foothill'){
        ctx.fillStyle='#536d4550';ctx.beginPath();ctx.ellipse(.12,.12,.65,.14,0,0,2*Math.PI);ctx.fill();
        const brow=[[-.73,.10],[-.56,-h*.25],[-.37,-h*.72],[top-.10,-h*.96],[top+.035,-h],[top+.17,-h*.86]];
        terrainPath(ctx,brow.concat([[.38,-h*.59],[.57,-h*.13],[.71,.10],[.46,.14],[.18,.12],[-.08,.16],[-.45,.12]]),'#61744e');
        terrainPath(ctx,brow.concat([[.32,-h*.43],[.41,.02],[.14,-.005],[-.17,.07],[-.48,.095]]),'#93a569');
        terrainPath(ctx,brow.slice(0,5).concat([[top+.10,-h*.82],[-.18,-h*.53],[-.36,-h*.18],[-.55,.055]]),'#b0b781');
        if(!hill){ctx.restore();return}
    }else{
        const crest=[top,-h],ridge=[top+.045,-h*.49],spur=[top-.05,-h*.26];
        const left=[[-.54,.12],[-.36,-.035],[-.27,-h*.43],[-.20,-h*.45],crest];
        terrainPath(ctx,left.concat([[top+.15,-h*.58],[.24,-h*.49],[.34,-.055],[.53,.11],[.29,.16],[.07,.12],[-.22,.17]]),
            peak?'#7d7c67':'#897e68');
        terrainPath(ctx,left.concat([ridge,spur,[top+.025,.025],[-.18,.095],[-.30,.075]]),
            peak?'#b2af9e':'#b1aba2');
        terrainPath(ctx,[crest,[top+.15,-h*.58],[.24,-h*.49],[.31,.025],[.19,-h*.22],[.11,-h*.19]],'#a29e88');
        if(peak){
            terrainPath(ctx,[crest,ridge,spur,[top-.16,.018],[top-.095,-h*.34]],'#c4c1a7');
            if(size>16)terrainPath(ctx,[crest,[top+.08,-h*.78],[top+.025,-h*.82],[top-.014,-h*.69],[top-.038,-h*.76],[top-.105,-h*.65]],'#e2dcc4');
            terrainPath(ctx,[[.20,-h*.18],[.27,-.026],[.43,.09],[.33,.06]],'#686e5e');
        }
    }
    // Broken turf at the toe softens the transition from rock to meadow.
    for(let i=0;i<12;i++){
        ctx.fillStyle=i%3?'#748957':'#8d9c78';
        ctx.fillRect((random()-.5)*.86,.10+random()*.08,1/size,.34/size);
    }
    ctx.restore();
}
function townGround(ctx,{x,y,radius,province,buildings}){
    const random=rng(8123+province),r=Math.ceil(radius+5);
    // The yards merge around the houses and the market square, leaving an irregular verge.
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
        const gx=Math.floor(x)+dx,gy=Math.floor(y)+dy;
        let edge=Math.hypot(dx,dy*1.2)-8;
        for(const lot of buildings){
            const gap=Math.max(Math.abs(gx-lot.x)-lot.w/2,Math.abs(gy-lot.y)-lot.d/2);
            edge=Math.min(edge,gap);
        }
        if(edge>3.5||edge>1.2&&random()<(edge-1.2)/2.3)continue;
        ctx.fillStyle=random()<.10?'#9e9477':'#a49b7e';
        ctx.fillRect(gx,gy,1,1);
    }
    for(const lot of buildings){
        if(lot.kind!=='hall'&&lot.kind!=='longhouse')continue;
        const door=artSnap(lot.y+lot.d/2);
        terrainStroke(ctx,[[x,y],[(x+lot.x)/2,door],[lot.x,door]],'#b3aa8c',1);
        ctx.fillStyle='#bbb298';ctx.fillRect(artSnap(lot.x-lot.w*.4),door,artSnap(lot.w*.8),1.3);
        ctx.fillStyle='#d0c6a8';
        for(let k=0;k<5;k++)ctx.fillRect(artSnap(lot.x+(random()-.5)*lot.w*.7),artSnap(door+random()),2/ART_DENSITY,1/ART_DENSITY);
    }
}
const buildingSprites=new Map(),buildingModels=new Map();
const cityHouseModels=['cottage','shaleHouse','farmhouse'];
const townModels={hall:'townHall',longhouse:'longhouse',tower:'townTower'};
const productionModels={farm:'food',farmstead:'supplies',mine:'steel',oilwell:'fuel'};

// Cache the menu view before fitting it to individual lots, which vary slightly in width.
function buildingModel(kind,construction,roof){
    const key=[kind,construction,roof].join('/');
    if(buildingModels.has(key))return buildingModels.get(key);
    const size=128,{canvas,ctx}=pixelCanvas(size,size,0,0,1);
    const resource=productionModels[kind];
    if(resource&&!construction){
        const pieces=industryModels(resource,0).filter(([level,part])=>!level||resource==='supplies'&&part==='loadingCanopy');
        for(const [,part,x,y,span] of pieces.sort((a,b)=>a[3]-b[3])){
            const piece=buildingModel(part,false,0);
            // Menu compositions place each model by its original square's anchor.
            const scale=span*2/size;
            ctx.drawImage(piece.canvas,64+2*x+(piece.left-size*modelAnchor.x)*scale,
                72+2*y+(piece.top-size*modelAnchor.y)*scale,piece.canvas.width*scale,piece.canvas.height*scale);
        }
    }else{
        const type=construction&&!additionKinds.includes(kind)&&!buildingKinds.includes(kind)?'works':kind;
        ctx.putImageData(new ImageData(rasterModel(type,0,.58,0,{construction,roof},{size}),size,size),0,0);
    }
    const pixels=ctx.getImageData(0,0,size,size).data;
    let left=size,right=0,top=size,bottom=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*size+x)*4+3]){
        left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);
    }
    const cropped=pixelCanvas(right-left,bottom-top,0,0,1);
    cropped.ctx.drawImage(canvas,-left,-top);
    const model={canvas:cropped.canvas,left,top};
    buildingModels.set(key,model);return model;
}
function modelSprite(kind,width,construction=false,roof=0){
    const source=buildingModel(kind,construction,roof).canvas,height=width*source.height/source.width;
    const {canvas,ctx}=pixelCanvas(artSnap(width),artSnap(height),0,0,ART_DENSITY);
    ctx.imageSmoothingEnabled=true;
    // Keep small openings legible after reducing the menu model to a handful of map pixels.
    ctx.filter='contrast(130%) saturate(113%)';
    ctx.drawImage(source,0,0,canvas.width/ART_DENSITY,canvas.height/ART_DENSITY);
    crispen(canvas,{cut:88});
    return {canvas,width,height};
}
function buildingArt(kind,{w,roof=0},stage='complete'){
    const model=kind==='house'?cityHouseModels[roof]:townModels[kind]||kind;
    const key=[model,w,stage,roof].join('/');
    if(!buildingSprites.has(key))buildingSprites.set(key,modelSprite(model,w,stage==='foundation',roof));
    return buildingSprites.get(key);
}
function buildingSpriteImage(kind,lot,stage){
    const sprite=buildingArt(kind,lot,stage),{width,height}=sprite;
    return {href:sprite.href??=sprite.canvas.toDataURL(),x:-width/2,y:lot.d/2-height,width,height};
}
function cultivatedField(ctx,{x,y,w,d,crop}){
    const [soil,row,tip]=[
        ['#977c5d','#705e49','#b29770'],['#93855f','#637b4b','#9da76f'],['#ac995e','#cfb576','#e4ce91']
    ][crop];
    const random=rng(Math.round(x*37+y*71)),px=1/ART_DENSITY;
    ctx.save();ctx.translate(artSnap(x-w/2),artSnap(y-d/2));
    terrainPath(ctx,[[0,.7],[w-.8,0],[w,d-.7],[.5,d]],soil);ctx.clip();
    for(let v=1;v<d;v+=1.45){
        terrainStroke(ctx,[[.3,v+.45],[w-.3,v-.3]],row,.75);
        for(let u=.6;u<w-.4;u+=.9+random()) {
            ctx.fillStyle=tip;ctx.fillRect(artSnap(u),artSnap(v+.12-.75*u/w),2*px,px);
        }
    }
    for(let u=0;u<w;u+=.6+random()){
        ctx.fillStyle=random()<.5?'#748957':'#8d9c78';
        ctx.fillRect(artSnap(u),artSnap(d-.7-.25*u/w),.7,.7);
    }
    ctx.restore();
}
function landArt(plan){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY),random=rng(5113);
    grassFieldArt(ctx,random);
    for(const patch of plan.patches)meadowPatch(ctx,patch,random);
    highlandGround(ctx,plan.ranges);
    for(const {peaks} of plan.ranges)massifSkirt(ctx,peaks);
    for(const work of plan.works)for(const field of work.fields||[])cultivatedField(ctx,field);
    for(const city of plan.cities)townGround(ctx,{...city,buildings:[...city.buildings,...Object.values(city.facilities)]}); // facility lots are town ground, built or not
    dirtRoads(ctx,plan.roads,random);
    for(const mound of plan.mounds)landRelief(ctx,mound,'hill',random);
    for(const {peaks,foothills} of plan.ranges){
        for(const hill of foothills)landRelief(ctx,hill,'foothill',random);
        for(const peak of [...peaks].sort((a,b)=>a.y-b.y))landRelief(ctx,peak,'peak',random);
    }
    for(const rock of plan.outcrops)landRelief(ctx,rock,'rock',random);
    const trees=treeDefinitions();
    const scenery=[...plan.trees,...plan.cities.flatMap(city=>city.buildings),...plan.works];
    for(const {x,y,w,d,kind,roof} of scenery.sort((a,b)=>(a.y+(a.d||0)/2)-(b.y+(b.d||0)/2))){
        if(w){
            const {canvas,width,height}=buildingArt(kind,{w,d,roof}),foot=y+d/2;
            ctx.fillStyle='#536d4555';ctx.beginPath();ctx.ellipse(x+w*.09,foot-d*.08,w*.50,d*.20,0,0,2*Math.PI);ctx.fill();
            ctx.drawImage(canvas,artSnap(x-width/2),artSnap(foot-height),width,height);
            continue;
        }
        const variant=kind==='pine'?1:random()<.5?0:2;
        ctx.fillStyle='#536d4566';ctx.beginPath();ctx.ellipse(x+.7,y+1.9,2.6,.85,0,0,2*Math.PI);ctx.fill();
        ctx.drawImage(trees[variant*2+Math.floor(random()*2)],artSnap(x-3),artSnap(y-5.7),6,8);
    }
    return svg('image',{href:canvas.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'});
}
// Control points are small pixel discs, recoloured by ownership like before.
const controlPointPath=(()=>{
    const ring=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12)*1.55,Math.sin(i*Math.PI/12)*1.55]);
    return ringPath([pixelStair(ring)]);
})();
const bridgeDeckWidth=kind=>kind==='causeway'?4.4:kind==='stone'?3.9:3;
function roadRiverCrossing(route){
    for(let i=1;i<route.pts.length;i++){
        const a=route.pts[i-1],b=route.pts[i],dx=b.x-a.x,dy=b.y-a.y;
        for(const stream of streams)for(let k=1;k<stream.length;k++){
            const [sx,sy]=stream[k-1],[ex,ey]=stream[k],fx=ex-sx,fy=ey-sy,det=dx*fy-dy*fx;
            if(Math.abs(det)<1e-9)continue;
            const t=((sx-a.x)*fy-(sy-a.y)*fx)/det,u=((sx-a.x)*dy-(sy-a.y)*dx)/det;
            if(t<0||t>1||u<0||u>1)continue;
            const length=Math.hypot(dx,dy);
            return {x:a.x+dx*t,y:a.y+dy*t,ux:dx/length,uy:dy/length};
        }
    }
    return null;
}
function mapBridgeArt(){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    const probe=document.createElement('canvas').getContext('2d');
    const water=new Path2D(waterShapes.map(shape=>'M'+shape.map(p=>p.join(' ')).join('L')+'Z').join(' '));
    const markers=[];
    for(const route of authoredRoads.filter(r=>r.crossing)){
        const {name,kind}=route.crossing;
        // Centre the bridge where the painted road meets the river, along the road's own heading.
        const hit=roadRiverCrossing(route);
        if(!hit)continue;
        const {x:cx,y:cy,ux,uy}=hit,wetAt=t=>probe.isPointInPath(water,cx+ux*t,cy+uy*t);
        let back=0,forward=0;
        // Capped so a road skimming along the bank gets a short crossing, not a pier along the river.
        while(back<4&&wetAt(-back-.25))back+=.25;
        while(forward<4&&wetAt(forward+.25))forward+=.25;
        const W=bridgeDeckWidth(kind),half=W/2,timber=kind==='timber';
        const start=-back-1.5,span=back+forward+3,wet=[1.5,1.5+back+forward],end=start+span;
        ctx.save();
        ctx.translate(cx+ux*start,cy+uy*start);ctx.rotate(Math.atan2(uy,ux));
        const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
        rect(.5,-half+.9,span,W,'#253e42');                                  // shadow cast on the water
        if(timber){
            for(let x=1.2;x<span-.6;x+=2.1)rect(x-.33,-half-.55,.66,W+1.1,'#4a3d30');   // pile bents
        }else{
            const piers=[wet[0]+.4,span/2,wet[1]-.4];
            for(const x of piers){
                rect(x-.85,-half-.7,1.7,W+1.4,'#686b5b');
                rect(x-.85,half+.35,1.7,.5,'#4f5347');
            }
            // Arch openings read as dark half-moons between the piers.
            for(let i=0;i<2;i++){
                const left=piers[i]+.85,right=piers[i+1]-.85,mid=(left+right)/2;
                if(right-left<.7)continue;
                ctx.fillStyle='#253e42';ctx.beginPath();
                ctx.ellipse(mid,half+.2,(right-left)/2,1.1,0,0,Math.PI);ctx.fill();
            }
        }
        rect(0,-half,span,W,timber?'#71604b':'#7d7c67');                      // deck edge
        rect(.35,-half+.35,span-.7,W-.7,timber?'#b79a72':'#bbaf90');          // deck surface
        for(let x=.7;x<span-.5;x+=timber?1:1.35)
            rect(x,-half+.35,.34,W-.7,timber?'#8b7156':'#a19579');           // planks or paving joints
        if(timber){
            rect(0,-half-.4,span,.42,'#5b4a3a');rect(0,half-.02,span,.42,'#5b4a3a');
            for(let x=0;x<=span;x+=1.4){rect(x,-half-.75,.36,.8,'#3d3329');rect(x,half-.1,.36,.8,'#3d3329')}
        }else{
            rect(0,-half-.45,span,.55,'#d6cbab');rect(0,-half+.1,span,.3,'#8b8268');   // lit parapet
            rect(0,half-.15,span,.55,'#8b8268');
        }
        ctx.restore();
        markers.push(svg('g',{'data-bridge':route.a+'/'+route.b,'aria-label':name},svg('title',{},name)));
    }
    crispen(canvas,{cut:110});
    return svg('image',{href:canvas.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'})+markers.join('');
}
