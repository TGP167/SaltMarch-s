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
function provinceBorderArt(){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#000';ctx.lineWidth=.62;
    ctx.save();clipToDryLand(ctx);
    for(const edge of sharedEdges.values()){
        if(edge.cells.length<2)continue;
        terrainPath(ctx,edge.line);ctx.stroke();
    }
    ctx.restore();
    crispen(canvas,{cut:90,alpha:150,color:'#3f4c43'});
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
