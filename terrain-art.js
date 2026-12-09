'use strict';

function pixelCanvas(width,height,left=0,top=0,density=.5){
    const canvas=document.createElement('canvas');
    canvas.width=width*density;canvas.height=height*density;
    const ctx=canvas.getContext('2d');
    ctx.scale(density,density);ctx.translate(-left,-top);ctx.imageSmoothingEnabled=false;
    return {canvas,ctx};
}
function terrainPath(ctx,points,fill){
    ctx.beginPath();
    for(let i=0;i<points.length;i++){
        const [x,y]=points[i];
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
}
function terrainStroke(ctx,points,color,width){
    terrainPath(ctx,points);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
const terrainPixel=n=>Math.round(n/2)*2;
// Sample the channel in map space. Its banks follow the centerline's normal
// through the bends, including where the last reach opens out into the inlet.
const alderBanks=(()=>{
    const course=riverLine.slice(0,-1).concat([[808,482]]);
    const widths=[2.5,3,3.8,5,5.7,6,6.2,6.5,7,7.6,8,9,10.5,11.5,13,14.5,15.5,17,19,21,24,25];
    const left=[],right=[];
    for(let i=0;i<course.length;i++){
        const a=course[Math.max(0,i-1)],b=course[Math.min(course.length-1,i+1)];
        const [x,y]=course[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
        const w=widths[i],offset=[dy*w/length,-dx*w/length];
        left.push([terrainPixel(x-offset[0]),terrainPixel(y-offset[1])]);
        right.push([terrainPixel(x+offset[0]),terrainPixel(y+offset[1])]);
    }
    return [stairEdge(left),stairEdge(right)];
})();
const alderWater=[...alderBanks[0],...alderBanks[1].slice().reverse()];
function atlasRelief(){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,1);
    const pixels=ctx.createImageData(840,530),random=rng(9128);
    const lattice=Array.from({length:20000},()=>random());
    function noise(x,y,scale){
        const col=Math.floor(x/scale),row=Math.floor(y/scale);
        const ease=t=>t*t*(3-2*t);
        const dx=ease(x/scale-col),dy=ease(y/scale-row);
        const at=(i,j)=>lattice[(i+200*j+20000)%20000];
        return (at(col,row)*(1-dx)+at(col+1,row)*dx)*(1-dy)+(at(col,row+1)*(1-dx)+at(col+1,row+1)*dx)*dy;
    }
    const heights=new Float32Array(840*530);
    for(let y=0;y<530;y++)for(let x=0;x<840;x++){
        const ridge=Math.abs(y-215-67*Math.sin(x*.0104)-26*Math.cos(x*.023));
        const highlands=Math.exp(-ridge*ridge/1850);
        const folds=1-Math.abs(2*noise(x+16*noise(x,y,38),y,18)-1);
        heights[y*840+x]=12*noise(x,y,76)+5*noise(x,y,25)+2*noise(x,y,8)+highlands*(14*folds+8*noise(x,y,32));
    }
    for(let i=841;i<heights.length;i++){
        const h=heights[i],light=heights[i-841]-h,contour=h%2.2<.13;
        const tint=light>0?245:58;
        pixels.data.set([tint,tint-4,tint-13,Math.min(108,Math.abs(light)*47+(contour?18:0)+random()*6)],i*4);
    }
    ctx.putImageData(pixels,0,0);return canvas;
}
// Mountains are painted into the terrain itself: each range sits on rocky
// foothill ground, so ownership tint and relief treat them as land, not a decal.
function paintMountains(ctx){
    const random=rng(2183),peaks=[];
    for(const province of provinces){
        const kind=terrain[province.id];
        if(kind!=='Mountain'&&kind!=='Hill')continue;
        const axis=(random()-.5)*1.1,count=kind==='Mountain'?9:4,length=kind==='Mountain'?44:26;
        for(let i=0;i<count;i++){
            const t=(i+.5)/count-.5,crest=1-Math.abs(t)*1.5;
            const along=t*length+(random()-.5)*5,across=(random()-.5)*9;
            const x=province.x+along*Math.cos(axis)-across*Math.sin(axis);
            const y=province.y+along*Math.sin(axis)+across*Math.cos(axis)*.6;
            if(provinceAt({x,y})!==province.id||nearDrawnRoad(x,y)||nearDrawnRoad(x,y-4)||nearWater(x,y))continue;
            const height=kind==='Mountain'?5+crest*7+random()*3:2.2+random()*2;
            peaks.push({x,y,height,kind});
        }
    }
    // Foothill ground first, under every peak, fading into the surrounding land.
    for(const {x,y,height:h} of peaks){
        for(const [scale,color] of [[1.25,'#a29d8770'],[.95,'#958f7b']]){
            ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y+h*.08,h*1.1*scale,h*.3*scale,0,0,2*Math.PI);ctx.fill();
        }
    }
    const ridge=[[-1.12,.18],[-.65,-.32],[-.47,-.37],[-.12,-.91],[0,-1],[.23,-.62],[.37,-.58],[.64,-.21],[1.1,.15]];
    for(const {x,y,height:h,kind} of peaks.sort((a,b)=>a.y-b.y)){
        ctx.save();ctx.translate(artSnap(x),artSnap(y));ctx.scale(h,h);
        // Strong value contrast keeps peaks legible under the ownership tint.
        terrainPath(ctx,ridge);ctx.closePath();ctx.strokeStyle='#4c4a40';ctx.lineWidth=.7/h;ctx.lineJoin='miter';ctx.stroke();
        terrainPath(ctx,ridge,'#6e6a5c');
        terrainPath(ctx,ridge.slice(0,5).concat([[-.07,-.48],[.05,-.35],[-.16,-.12],[-.6,.12]]),'#d9d3b8');
        terrainPath(ctx,[[0,-1],[.23,-.62],[.37,-.58],[.64,-.21],[.38,-.38],[.27,-.33]],'#8f8a78');
        if(kind==='Mountain'&&h>8)terrainPath(ctx,[[-.47,-.37],[-.12,-.91],[0,-1],[.22,-.63],[.02,-.77],[-.12,-.65],[-.14,-.74]],'#f2ecd4');
        // The base blends into the foothills instead of ending on a hard line.
        terrainPath(ctx,[[-1.12,.18],[-.6,.04],[0,.1],[.6,.02],[1.1,.15],[.6,.22],[-.6,.22]],'#8d8875');
        if(kind==='Mountain'){
            terrainPath(ctx,ridge);ctx.closePath();ctx.clip();
            ctx.fillStyle='#6c695d';
            for(let k=0;k<3;k++)ctx.fillRect(.08+k*.06+random()*.08,-.28-k*.17,.2+random()*.12,.34/h);
        }
        ctx.restore();
    }
}
function worldTerrainBackdrop(scenery){
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    const random=rng(22491),px=1/ART_DENSITY;
    ctx.fillStyle='#2e4c57';ctx.fillRect(0,0,840,530);
    // Sea swell: short horizontal pixel dashes, the same mark language as road grain.
    for(let i=0;i<5200;i++){
        const x=artSnap(random()*840),y=artSnap(random()*530);
        ctx.fillStyle=i%4?'#355661':'#41666d';ctx.fillRect(x,y,px*(2+Math.floor(random()*5)),px);
    }
    ctx.lineJoin='miter';ctx.lineCap='butt';
    const shore=[...pixelLand,pixelLand[0]];
    for(const [width,color] of [[17,'#365865'],[10,'#456b72'],[5,'#6f8e88'],[2.2,'#cec49d']])terrainStroke(ctx,shore,color,width);
    ctx.save();terrainPath(ctx,pixelLand);ctx.closePath();ctx.clip();
    const tones={Coast:'#c1bda4',Forest:'#a4ad96',Hill:'#b2af9e',Plain:'#c4c1a7',Mountain:'#b1aba2',Marsh:'#a6b6a5'};
    for(const province of provinces){
        const kind=terrain[province.id];
        terrainPath(ctx,province.boundary,tones[kind]);
    }
    ctx.imageSmoothingEnabled=true;ctx.drawImage(atlasRelief(),0,0,840,530);ctx.imageSmoothingEnabled=false;
    // Grass tufts: two-pixel marks with a lit top and a shaded base.
    for(let i=0;i<9000;i++){
        const x=artSnap(random()*840),y=artSnap(random()*530);
        ctx.fillStyle=i%2?'#7f8a6a55':'#f3efd544';ctx.fillRect(x,y,px*(1+Math.floor(random()*3)),px);
    }
    for(const paint of scenery.ground)paint(ctx);
    paintMountains(ctx);
    for(const shape of pixelWater){
        const loop=[...shape,shape[0]];
        terrainStroke(ctx,loop,'#849984',3.4);terrainStroke(ctx,loop,'#b7b496',1.6);
        terrainPath(ctx,shape,'#4f7a83');
        ctx.save();terrainPath(ctx,shape);ctx.closePath();ctx.clip();
        terrainStroke(ctx,loop,'#3e6670',1.4);
        const xs=shape.map(p=>p[0]),ys=shape.map(p=>p[1]);
        const [left,top,width,height]=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
        for(let i=0;i<width*height/9;i++){
            ctx.fillStyle=i%3?'#6f9393':'#8fb0aa';
            ctx.fillRect(artSnap(left+random()*width),artSnap(top+random()*height),px*(2+Math.floor(random()*3)),px);
        }
        ctx.restore();
    }
    ctx.restore();
    // Estuary: where the river crosses the beach, its water is repainted over the
    // shore bands and fades into the bay, so the river opens into the sea without
    // a sand line. Only a narrow band either side of the coastline is repainted.
    {
        const course=streams[0],n=course.length,shape=pixelWater[worldLakes.length];
        // The course ends seven units past the coast; the fade runs from a little
        // inland to a little offshore, finishing in the colour of the shallows.
        const along=d=>{let left=d;for(let i=n-1;i>0;i--){const step=Math.hypot(course[i][0]-course[i-1][0],course[i][1]-course[i-1][1]);if(step>=left)return course[i-1];left-=step}return course[0]};
        const from=along(11),to=along(3);
        const scratch=pixelCanvas(840,530,0,0,ART_DENSITY),sctx=scratch.ctx;
        const fade=sctx.createLinearGradient(from[0],from[1],to[0],to[1]);
        fade.addColorStop(0,'#4f7a83');fade.addColorStop(1,'#456b72');
        terrainPath(sctx,shape,fade);
        sctx.save();terrainPath(sctx,shape);sctx.closePath();sctx.clip();
        for(let i=0;i<40;i++){
            const t=Math.floor(n*(.95+random()*.05)),[x,y]=course[Math.min(n-1,t)];
            sctx.fillStyle=i%3?'#6f9393':'#5d8586';
            sctx.fillRect(artSnap(x+(random()-.5)*6),artSnap(y+(random()-.5)*6),px*(2+Math.floor(random()*3)),px);
        }
        sctx.restore();
        sctx.globalCompositeOperation='destination-in';
        sctx.strokeStyle='#000';sctx.lineWidth=6;sctx.lineJoin='round';
        terrainPath(sctx,[...pixelLand,pixelLand[0]]);sctx.stroke();
        ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scratch.canvas,0,0);ctx.restore();
    }
    crispen(canvas,{dither:7});
    return canvas.toDataURL();
}
function terrainBackdrop(scenery){
    const {left,right,top,bottom}=landscapeExtent;
    const {canvas,ctx}=pixelCanvas(right-left,bottom-top,left,top);
    const random=rng(1852);
    ctx.fillStyle='#2e4c57';
    ctx.fillRect(left,top,right-left,bottom-top);
    for(let i=0;i<430;i++){
        const x=terrainPixel(-340+random()*1580),y=terrainPixel(-220+random()*1060);
        ctx.fillStyle=i%5===0?'#3b5c64':'#35545e';
        ctx.fillRect(x,y,4+2*Math.floor(random()*5),2);
    }
    ctx.lineJoin='round';
    terrainStroke(ctx,seaFrontier,'#355660',9);
    terrainStroke(ctx,seaFrontier,'#496b6c',3.5);
    ctx.save();
    terrainPath(ctx,continent,'#959d76');ctx.clip();
    paintGround(ctx,random);
    for(const paint of scenery.ground)paint(ctx);
    paintAlderBanks(ctx);
    ctx.restore();
    paintAlderWater(ctx);
    return canvas.toDataURL();
}
function terrainClearings(scenery,trees){
    const {canvas,ctx}=pixelCanvas(980,610,-120,0);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const route of routeList){
        terrainStroke(ctx,route.pts.map(({x,y})=>[x,y]),'#fff',route.surface==='paved'?19:15);
    }
    for(const paint of scenery.clearings)paint(ctx);
    terrainPath(ctx,alderWater,'#fff');
    terrainPath(ctx,continent);ctx.closePath();
    ctx.rect(-120,0,980,610);ctx.fill('evenodd');
    for(const {x,y,rx,ry} of trees){
        ctx.beginPath();ctx.ellipse(x,y,rx+3,ry+3,0,0,2*Math.PI);
        ctx.fillStyle='#fff';ctx.fill();
    }
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    return (x,y)=>x>=-120&&x<860&&y>=0&&y<610&&pixels[4*(Math.floor(y/2)*canvas.width+Math.floor((x+120)/2))+3]>0;
}
function paintGround(ctx,random){
    // Keep the broad valley open and mark the uplands with a few large faces.
    const regions=[
        ['#8d9c78',[[303,215],[362,207],[399,215],[413,263],[435,295],[476,319],[533,349],
            [604,389],[681,426],[746,455],[769,478],[731,488],[671,464],[591,431],[504,393],
            [453,363],[405,337],[380,302],[358,277],[331,255]]],
        ['#a2a07a',[[258,253],[305,239],[335,248],[339,270],[314,286],[274,284],[254,269]]],
        ['#a2a27d',[[430,224],[477,219],[522,232],[578,243],[596,267],[555,283],[499,273],[455,260]]],
        ['#a6a37b',[[204,239],[252,226],[294,218],[330,225],[399,227],[462,217],[541,212],
            [599,226],[657,218],[724,224],[782,242],[770,281],[712,300],[661,294],[594,306],
            [548,296],[496,313],[455,307],[413,293],[344,297],[291,284],[247,290],[219,269]]],
        ['#8b986e',[[-308,220],[-240,182],[-130,178],[-57,190],[15,167],[89,172],[137,158],
            [172,136],[204,133],[257,150],[299,181],[261,214],[214,228],[153,225],[108,239],[17,223],[-102,239],[-224,257]]],
        ['#8c9872',[[-180,473],[-96,443],[-18,452],[36,422],[112,426],[171,444],[225,422],[279,429],
            [321,453],[389,454],[454,426],[525,435],[569,479],[624,516],[620,551],[545,558],[488,528],
            [429,516],[371,529],[304,487],[241,491],[182,507],[111,484],[30,508],[-61,498],[-148,516]]],
        ['#89a07a',[[635,174],[725,155],[794,170],[850,198],[850,440],[746,414],[705,379],[742,337],
            [725,311],[771,274],[760,233],[683,213]]]
    ];
    for(const [color,points] of regions)terrainPath(ctx,points,color);
    const ridges=[
        [[-143,287],[-106,265],[-64,250],[-27,254],[5,224],[47,205],[91,223],[119,252],[69,251],[16,273],[-45,276],[-98,297]],
        [[-44,366],[1,333],[32,310],[69,316],[105,294],[138,302],[159,318],[121,320],[94,341],[61,340],[36,355],[-4,381]],
        [[158,306],[183,277],[213,271],[245,284],[262,303],[228,298],[208,313],[182,321]],
        [[431,147],[463,119],[493,118],[543,99],[581,109],[609,140],[578,126],[552,135],[505,132],[478,149]],
        [[568,160],[599,132],[632,126],[676,136],[693,155],[660,151],[618,153],[593,169]]
    ];
    for(const ridge of ridges){
        terrainPath(ctx,ridge,'#a6a28a');
        const [first,second,third,fourth]=ridge;
        terrainPath(ctx,[first,second,third,fourth,[fourth[0]-18,fourth[1]+12],[third[0],third[1]+13],[second[0]+5,second[1]+11]],'#b5ae92');
        terrainPath(ctx,ridge.slice(-4).concat([ridge.at(-4).map((n,i)=>i?n-8:n-12)]),'#858d72');
    }
    // Copper Gate is a deliberately small voxel terrace, aligned to the
    // crossing approaches so it reads as ground shaping instead of a decal.
    const gateSteps=[
        ['#788966',[[337,259],[361,259],[361,264],[343,264]]],
        ['#98a071',[[341,264],[365,264],[365,269],[346,269]]],
        ['#71835f',[[410,270],[432,266],[436,271],[414,276]]],
        ['#9ba173',[[414,276],[438,271],[442,276],[419,282]]]
    ];
    for(const [color,points] of gateSteps){
        terrainPath(ctx,points,color);
        terrainStroke(ctx,[points[0],points[1]],'#bac08a88',1.5);
        terrainStroke(ctx,[points[1],points[2]],'#596c5377',1.5);
    }
    ctx.lineJoin='round';ctx.lineCap='round';
    terrainStroke(ctx,riverLine.slice(0,-1),'#748b6b38',27);
    terrainStroke(ctx,riverLine.slice(0,-1),'#687f6350',16);
    for(let i=0;i<600;i++){
        const x=terrainPixel(-310+random()*1320),y=terrainPixel(100+random()*670);
        ctx.fillStyle=i%3===0?'#77875b55':'#ced0a26b';
        ctx.fillRect(x,y,i%3===0?4:2,2);
        if(i%4===0)ctx.fillRect(x+4,y-2,2,2);
    }
}
const industryNames={supplies:'Supply Works',steel:'Steel Mill',fuel:'Fuel Depot',food:'Farm'};
const industryGround={supplies:'#a89a7d',steel:'#858471',fuel:'#9c9b83',food:'#a3a06f'};
function industryLevel(s,p){return s.sites[p].industry||0}
function industryModels(resource,index){
    const annex=index%2?8:-10,k=index%2;
    switch(resource){
    case 'food':
        return [[0,'farmhouse',-5,-1,45],[0,'barn',6,4,38],[1,'silo',-12,4,31],[2,'crates',2,10,19]];
    case 'supplies':
        return [[0,'workshop',-annex*.85,-5,45],[0,'crates',annex>0?-10:4,5,27],
            [1,'workshop',annex,-6,37],[1,'loadingCanopy',annex,3,31],[1,'crates',annex+4,7,23],
            [2,'warehouse',annex>0?-18:16,7,34],[2,'crates',0,10,23]];
    case 'steel':
        return [[0,'millShed',-5,-5,49],[0,'steelStack',10,6,35],
            [1,'millShed',13,-4,30],[1,'steelStack',-6,8,30],
            [2,'loadingCanopy',-13,1,32],[2,'steelStack',16,10,32]];
    case 'fuel':
        return [[0,'storageTank',-12,0,39],[0,'storageTank',0,-5,42],[0,'pumpHouse',0,8,31],
            [1,'storageTank',12,-2,39],[1,'pumpHouse',14,8,26],
            [2,'storageTank',-19,6,34],[2,'storageTank',6,5+k,31]];
    }
    return [];
}
function industrySprite(kind,x,y,size,onMap=false){
    if(!onMap)return svg('image',{href:buildingImage(kind),x:x-size*39/80,y:y-size*.75,width:size,height:size,class:'map-pixel-art'});
    size=artSpriteSize(size);
    return svg('image',{href:buildingImage(kind,false,artRaster(size)),x:artSnap(x-size*39/80),y:artSnap(y-size*.75),
        width:size,height:size,class:'map-pixel-art'});
}
function industryGalleryArt(resource,p,level){
    const ground=svg('path',{d:'M-25 5V-8L-18-13H15L24-7L26 7L18 13H-18Z',fill:industryGround[resource],opacity:.76})+
        svg('path',{d:level===2?'M-27 4L24 4L24 14L-23 15Z':'M-23 6L20 5L21 9L-20 11Z',fill:'#b2a081'});
    const art=industryModels(resource,p).filter(([min])=>min<=level).sort((a,b)=>a[3]-b[3])
        .map(([,kind,x,y,size])=>svg('ellipse',{cx:x+1,cy:y+1,rx:size*.19,ry:size*.06,fill:'#46503c',opacity:.33})+
            industrySprite(kind,x,y,size)).join('');
    return svg('svg',{viewBox:'-32 -25 64 42','aria-hidden':'true'},ground+art);
}
function buildLandscape(){
    const ground=[],clearings=[],sprites=[],shadows=[],fields=[];
    function surface(paint){
        ground.push(ctx=>paint(ctx,false));
        clearings.push(ctx=>paint(ctx,true));
    }
    function model(kind,x,y,size,heading=.58){
        sprites.push({kind,x,y,size,heading});
        const elongated=kind==='workshop'||kind==='millShed';
        shadows.push({x,y,rx:size*(elongated?.35:.17),ry:size*(elongated?.115:.083),angle:elongated?.17:0});
    }
    function lane(points,width,city=false){
        surface((ctx,mask)=>{
            ctx.lineJoin='round';ctx.lineCap='round';
            terrainStroke(ctx,points,mask?'#fff':city?'#b5aa896e':'#8e906548',width+5);
            if(mask)return;
            terrainStroke(ctx,points,city?'#82786265':'#9585669e',width+1.6);
            terrainStroke(ctx,points,city?'#b9ac8e':'#b3a181',width);
        });
    }
    function link(points,width){
        const [[x,y],...rest]=points;
        const road=roadPoint({x,y},15);
        const start=road===null?{x,y}:typeof road==='number'?provinces[road]:sampleRoute(routeBetween(road.a,road.b),road.a,road.t);
        lane([[start.x,start.y],...rest],width);
    }
    function patch(x,y,shape,color,seed,detail=true){
        const points=shape.map(([dx,dy])=>[x+dx,y+dy]);
        surface((ctx,mask)=>{
            if(mask){terrainPath(ctx,points,'#fff');return}
            ctx.lineJoin='round';
            terrainStroke(ctx,points.concat([points[0]]),'#a69e7855',4);
            terrainPath(ctx,points,color);
            if(detail)yardTexture(ctx,points,seed);
        });
    }

    const houses=['cottage','shaleHouse','farmhouse'];
    for(const [i,site] of Object.entries(citySites)){
        const street=Number(i)===6?routeBetween(5,6).pts.filter(({x})=>x>=409).map(({x,y})=>[x,y]):site.street;
        lane(street,2.5,true);
        for(const [index,[x,y]] of site.plots.entries()){
            link(site.lanes[index],1.4);
            const w=index===1?5:4;
            patch(x,y,[[-w,-3],[-w+5,-7],[w-2,-6],[w,1],[w-2,6],[0,6],[-w+2,4]],'#a39d83',x*y,false);
        }
        const random=rng(480+Number(i));
        for(const [dx,dy,facing] of site.houses){
            const x=site.x+dx,y=site.y+dy;
            if(site.plots.some(([px,py])=>Math.abs(px-x)<3&&Math.abs(py-y)<2)||!footprintClear(x,y,5,8,3))continue;
            const size=18+Math.floor(random()*5),front=facing??(dy<0?1:-1);
            patch(x,y,[[-6,-2],[-2,-4],[5,-3],[7,1],[5,4],[-4,4]],'#a39c7c',x*y,false);
            if(Number(i)===6){
                lane([[x,y],[x+1,y+6*front]],2.1,true);
                if(random()<.7)patch(x+4,y-4*front,[[-5,-2],[1,-3],[5,-1],[4,3],[-4,2]],'#7c8b60',x,false);
            }
            model(houses[Math.floor(random()*houses.length)],x,y,size,front>0?.42:Math.PI+.42);
        }
    }

    const industrialShape=[[-23,-4],[-19,-9],[-12,-11],[0,-10],[12,-9],[19,-7],[21,-2],
        [24,1],[22,6],[17,9],[8,12],[-2,11],[-9,9],[-18,10],[-23,6],[-25,1]];
    const industry=[];
    for(const [i,[x,y,roadX,roadY]] of industrySites.entries()){
        const resource=balance.provinces[i][1],random=rng(5523+i*73);
        const scale=.42+random()*.11,direction=roadX<x?-1:1;
        const spot=(dx,dy)=>[x+dx*scale,y+dy*scale];
        const outline=industrialShape.map(([dx,dy])=>[dx*scale,dy*scale]);
        if(citySites[i]||i%9===2){
            patch(x,y,outline,industryGround[resource],i+97);
            link([[roadX,roadY],spot(direction*23,7),spot(direction*13,9),spot(-1,7)],2);
            if(resource==='supplies')patch(...spot(-4,3),[[-7,-1],[-5,-4],[6,-4],[8,2],[4,5],[-5,4]],'#b5ab92',x);
            if(resource==='fuel'){
                const berm=[[9,9],[-4,10],[-17,8],[-22,3],[-22,-4],[-13,-10],[1,-11],[15,-9],[22,-3],[22,4],[18,8]];
                const points=berm.map(([dx,dy])=>spot(dx*direction,dy));
                surface((ctx,mask)=>{
                    terrainStroke(ctx,points,mask?'#fff':'#6f745e',3.6);
                    if(!mask)terrainStroke(ctx,points.map(([px,py])=>[px,py-1.3]),'#b4af90',2.25);
                });
            }
        }
        for(const [min,kind,dx,dy,size] of industryModels(resource,i)){
            const [px,py]=spot(dx,dy),scaled=size*scale;
            if(!min&&(citySites[i]||i%9===2)){model(kind,px,py,scaled);continue}
            const shadow=pixelShadow(px+1,py+1,scaled*.20,scaled*.075,.36);
            industry.push({y:py,art:svg('g',{'data-industry':i,'data-industry-level':Math.max(1,min),visibility:'hidden'},
                shadow+industrySprite(kind,px,py,scaled,true))});
        }
    }

    // Farms only go where the whole field and farmyard clear the roads and water.
    const farms=provinces.filter(p=>terrain[p.id]==='Plain'&&p.id%2===0&&!citySites[p.id]).map(p=>{
        const spot=clearSpot(p.x+7,p.y+2,p.id,15,11,14);
        return spot&&[spot[0],spot[1],.2*Math.sin(p.id),[p.x,p.y]];
    }).filter(Boolean);
    for(const [i,[x,y,tilt,access]] of farms.entries()){
        const fx=x-12,fy=y-3;
        link([access,[fx-6,fy-5],[fx-3,fy+2]],2.5);
        clearings.push(ctx=>paintFarm(ctx,x,y,tilt,i,true));
        const field=pixelCanvas(76,76,x-38,y-38,3);
        field.ctx.translate(x,y);field.ctx.scale(.54,.54);field.ctx.translate(-x,-y);
        paintFarm(field.ctx,x,y,tilt,i,false);
        crispen(field.canvas,{dither:6,cut:120});
        fields.push(svg('image',{href:field.canvas.toDataURL(),x:x-38,y:y-38,width:76,height:76,class:'map-pixel-art','pointer-events':'none'}));
        if(i%2===0){
            patch(fx,fy,[[-7,-2],[-3,-5],[5,-4],[8,1],[5,5],[-5,4]],'#a79d7d',i,false);
            model('barn',fx-1,fy,20);
            model('silo',fx+4,fy+2,14);
        }
    }

    const trees=placeTrees({clearings},shadows);
    ground.push(ctx=>{
        // Firm, single-tone cast shadows: pixel art avoids soft translucent halos.
        ctx.fillStyle='#6f7560';
        for(const {x,y,rx,ry,angle} of [...shadows,...trees.map(tree=>({x:artSnap(tree.x),y:artSnap(tree.y),rx:3.4,ry:1.3,angle:0}))]){
            ctx.beginPath();ctx.ellipse(x+1.4,y+.7,rx,ry,angle,0,2*Math.PI);ctx.fill();
        }
    });
    const instances=sprites.map(({kind,x,y,size:raw,heading})=>{const size=artSpriteSize(raw);return {y,art:svg('image',{
        href:modelImage({type:kind,side:0},heading,0,undefined,artRaster(size)),x:artSnap(x-size*39/80),y:artSnap(y-size*.75),width:size,height:size,
        class:'map-pixel-art','pointer-events':'none'
    })}});
    // All trees are baked into one pixel image: one element instead of hundreds keeps panning smooth.
    const sprites2=treeDefinitions(),forest=document.createElement('canvas');
    forest.width=840*ART_DENSITY;forest.height=530*ART_DENSITY;
    const fctx=forest.getContext('2d');fctx.imageSmoothingEnabled=false;
    for(const {x,y,variant,shade} of [...trees].sort((a,b)=>a.y-b.y))
        fctx.drawImage(sprites2[variant*2+shade],Math.round(x*ART_DENSITY)-TREE_GX,Math.round(y*ART_DENSITY)-TREE_GY);
    instances.unshift({y:-Infinity,art:svg('image',{href:forest.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'})});
    return {ground,fields:fields.join(''),instances:instances.concat(industry),treeDefs:''};
}
function yardTexture(ctx,points,seed){
    const random=rng(seed),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
    ctx.save();terrainPath(ctx,points);ctx.closePath();ctx.clip();
    for(let i=0;i<24;i++){
        const x=terrainPixel(left+random()*width),y=terrainPixel(top+random()*height);
        ctx.fillStyle=i%3===0?'#746e5939':'#d4c7aa64';
        ctx.fillRect(x,y,i%4===0?4:2,2);
    }
    ctx.restore();
    for(const [i,[x,y]] of points.entries()){
        if(i%3!==seed%3)continue;
        ctx.fillStyle='#77876183';ctx.fillRect(terrainPixel(x)-2,terrainPixel(y),6,2);
        ctx.fillStyle='#87966b';ctx.fillRect(terrainPixel(x),terrainPixel(y)-2,2,2);
    }
}
function paintFarm(ctx,cx,cy,tilt,index,mask){
    const point=(x,y)=>[cx+x-y*tilt,cy+y+x*tilt];
    const parcels=[
        [[-21,-13],[-6,-16],[-7,-3],[-21,-3]],
        [[-5,-16],[16,-14],[21,-5],[-6,-3]],
        [[-21,0],[-7,0],[-8,16],[-23,14]],
        [[-5,0],[9,-2],[11,12],[-7,16]],
        [[11,-2],[22,-4],[24,7],[13,12]],
        [[-21,16],[-8,18],[8,14],[6,23],[-9,25],[-20,23]]
    ];
    const crops=[
        ['#b3a374','#8c8055'],['#a4ad77','#879468'],['#bcb184','#a39368']
    ];
    const boundary=[[-21,-13],[-6,-17],[16,-15],[24,-6],[25,8],[11,14],[7,24],[-9,26],[-23,23],[-25,14],[-22,1],[-24,-4]];
    const footprint=boundary.map(([x,y])=>point(x,y));
    terrainPath(ctx,footprint,mask?'#fff':'#8d986d');
    if(mask)return;
    for(const [j,parcel] of parcels.entries()){
        const type=(j+index)%crops.length,[fill,row]=crops[type];
        const corners=parcel.map(([u,v])=>point(u,v));
        ctx.save();terrainPath(ctx,corners,fill);ctx.clip();
        ctx.fillStyle=row;
        if(type===1){
            const random=rng(19+index*27+j*17),[a,b]=parcel;
            for(let blade=0;blade<8;blade++){
                const [x,y]=point(a[0]+random()*(b[0]-a[0]),a[1]+random()*13);
                ctx.fillRect(x,y,2+(blade%3===0?2:0),2);
            }
        }else{
            const u=parcel[1][0]-parcel[0][0],v=parcel[1][1]-parcel[0][1];
            const [dx,dy]=Math.abs(u)>11?[u,v]:[1,15];
            const length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
            const [x,y]=parcel[0];
            for(let offset=2;offset<27;offset+=4)
                for(let along=-10;along<31;along+=2){
                    const [px,py]=point(x+along*ux-offset*uy,y+along*uy+offset*ux);
                    ctx.fillRect(px,py,2,2);
                }
        }
        // Low-contrast crop and soil marks add close-zoom texture while the
        // parcel clip keeps every mark inside its existing field geometry.
        const detail=rng(103+index*67+j*31);
        ctx.fillStyle=type===1?'#6e805653':'#776d4d62';
        for(let mark=0;mark<7;mark++){
            const [px,py]=point(-23+detail()*49,-18+detail()*45);
            ctx.fillRect(px,py,mark%3===0?4:2,2);
        }
        ctx.fillStyle=type===1?'#c1c58755':'#d2c2914c';
        for(let mark=0;mark<4;mark++){
            const [px,py]=point(-23+detail()*49,-18+detail()*45);
            ctx.fillRect(px,py,2,2);
        }
        ctx.restore();
        ctx.save();terrainPath(ctx,corners);ctx.closePath();ctx.clip();
        for(let v=-17;v<26;v+=2.7){
            terrainStroke(ctx,[point(-25,v),point(26,v+.65)],'#655e4140',.45);
            for(let u=-24;u<26;u+=3.2){
                const [x,y]=point(u+detail(),v-.5);
                ctx.fillStyle=type===1?'#cad09c':'#d4c38f';ctx.fillRect(x,y,.85,.55);
            }
        }
        ctx.restore();
    }
    const hedgeSegments=[[0,1,2],[5,6,7,8,9],[10,11]];
    for(const indices of hedgeSegments){
        const edge=indices.map(i=>footprint[i]);
        terrainStroke(ctx,edge,'#61744e',3.1);
        terrainStroke(ctx,edge.map(([x,y])=>[x,y-1]),'#7e905e',1.6);
    }
    terrainStroke(ctx,[point(-27,-2),point(-18,-1)],'#b3a184',3.3);
    ctx.fillStyle='#72694f';
    for(const [x,y] of [point(-22,-4),point(-22,2)])ctx.fillRect(x,y-2,2,4);
}
function nearWater(x,y){
    // One 1 px/unit lookup bitmap of water plus a five-unit margin.
    if(!nearWater.mask){
        const canvas=document.createElement('canvas');canvas.width=840;canvas.height=530;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle=ctx.strokeStyle='#000';ctx.lineWidth=10;ctx.lineJoin='round';
        for(const shape of [...waterShapes,...worldLakes]){terrainPath(ctx,shape);ctx.closePath();ctx.fill();ctx.stroke()}
        nearWater.mask=ctx.getImageData(0,0,840,530).data;
    }
    const ix=Math.round(x),iy=Math.round(y);
    return ix>=0&&iy>=0&&ix<840&&iy<530&&nearWater.mask[(iy*840+ix)*4+3]>0;
}
function nearDrawnRoad(x,y){
    // Trees keep clear of painted roads only; undrawn cross-country links stay wooded.
    if(!nearDrawnRoad.mask){
        const canvas=document.createElement('canvas');canvas.width=840;canvas.height=530;
        const ctx=canvas.getContext('2d');
        ctx.strokeStyle='#000';ctx.lineWidth=9;ctx.lineCap=ctx.lineJoin='round';
        for(const route of routeList)terrainStroke(ctx,route.pts.map(({x,y})=>[x,y]),'#000',9);
        nearDrawnRoad.mask=ctx.getImageData(0,0,840,530).data;
    }
    const ix=Math.round(x),iy=Math.round(y);
    return ix>=0&&iy>=0&&ix<840&&iy<530&&nearDrawnRoad.mask[(iy*840+ix)*4+3]>0;
}
function provinceAtPixel(x,y){
    // 1 px/unit province-id bitmap (land only), for fast placement tests.
    if(!provinceAtPixel.ids){
        const canvas=document.createElement('canvas');canvas.width=840;canvas.height=530;
        const ctx=canvas.getContext('2d');
        terrainPath(ctx,worldLandmass);ctx.closePath();ctx.clip();
        for(const p of provinces){terrainPath(ctx,p.boundary,`rgb(${p.id+1},0,0)`)}
        const data=ctx.getImageData(0,0,840,530).data,ids=new Int16Array(840*530);
        for(let i=0;i<ids.length;i++)ids[i]=data[i*4+3]===255?data[i*4]-1:-1;
        provinceAtPixel.ids=ids;
    }
    const ix=Math.round(x),iy=Math.round(y);
    return ix>=0&&iy>=0&&ix<840&&iy<530?provinceAtPixel.ids[iy*840+ix]:-1;
}
function footprintClear(x,y,halfWidth,up,down,id=null){
    for(let gx=-halfWidth;gx<=halfWidth;gx+=Math.max(2,halfWidth/3))
        for(let gy=-up;gy<=down;gy+=Math.max(2,(up+down)/4)){
            const px=x+gx,py=y+gy;
            if(nearDrawnRoad(px,py)||nearWater(px,py)||id!==null&&provinceAtPixel(px,py)!==id)return false;
        }
    return true;
}
function clearSpot(x0,y0,id,halfWidth,up,down){
    for(let r=0;r<=26;r+=2)for(let k=0;k<(r?14:1);k++){
        const angle=k*Math.PI*2/14,x=x0+Math.cos(angle)*r,y=y0+Math.sin(angle)*r*.7;
        if(footprintClear(x,y,halfWidth,up,down,id))return [x,y];
    }
    return null;
}
function placeTrees(scenery,shadows){
    // Forests grow as a few groves per province rather than an even scatter.
    const random=rng(6109),trees=[];
    for(const province of provinces.filter(p=>terrain[p.id]==='Forest')){
        const groves=3;
        for(let g=0;g<groves;g++){
            const gx=province.x+(random()-.5)*30,gy=province.y+(random()-.5)*20;
            for(let i=0,placed=0;i<30&&placed<4;i++){
                const angle=random()*Math.PI*2,radius=Math.sqrt(random())*14;
                const x=gx+Math.cos(angle)*radius,y=gy+Math.sin(angle)*radius*.6;
                // Spacing keeps crowns from stacking: a crown is ~8 units wide; pines stand ~9 tall.
                if(trees.some(t=>Math.abs(t.x-x)<8&&Math.abs(t.y-y)<9))continue;
                if(provinceAt({x,y})!==province.id||nearDrawnRoad(x,y)||nearDrawnRoad(x,y-6)||
                    nearWater(x,y)||nearWater(x,y-6))continue;
                trees.push({x,y,variant:(province.id+g)%3,shade:(i+g)%3===0?1:0});placed++;
            }
        }
    }
    return trees;
}
// Trees are purpose-made sprites on the shared 3 px/unit grid: shaded leaf
// clumps lit from the north-west, a dithered core and a dark outline.
const TREE_W=30,TREE_H=40,TREE_GX=15,TREE_GY=37;
function treeDefinitions(){
    const leaves=[
        ['#34432f','#4c6542','#64794d','#7a8c5b','#9da76f'],
        ['#2f3d2b','#40583a','#536d45','#677e52','#8b9765']
    ];
    const bark=['#3d3a30','#5a5140','#766c50'];
    const crowns=[
        [[15,19,9],[9,23,6.5],[21,23,6.5],[15,12,6.5],[10,15,5],[20,15,5]],
        null,
        [[15,15,8],[9,20,6],[21,19,6.5],[15,23,6.5]]
    ];
    const hash=(x,y,v)=>((Math.imul(x*73856093^y*19349663^v*83492791,2654435761)>>>0)%1000)/1000;
    return [0,1,2].flatMap(variant=>[0,1].map(shade=>{
        const canvas=document.createElement('canvas');canvas.width=TREE_W;canvas.height=TREE_H;
        const ctx=canvas.getContext('2d'),image=ctx.createImageData(TREE_W,TREE_H),d=image.data;
        const put=(x,y,color)=>{const [r,g,b]=hexRGB(color),i=(y*TREE_W+x)*4;d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=255};
        const lum=new Float32Array(TREE_W*TREE_H).fill(NaN);
        for(let y=0;y<TREE_H;y++)for(let x=0;x<TREE_W;x++){
            let light=NaN;
            if(variant===1){
                // Fir: three stacked tiers, each wider at its skirt.
                if(y<3||y>33)continue;
                const tier=Math.min(2,Math.floor((y-3)/10.4)),t=((y-3)-tier*10.4)/10.4;
                const halfWidth=(2.2+tier*2.6)+t*(3.2+tier*.8),dx=(x+.5-TREE_GX)/halfWidth;
                if(Math.abs(dx)>1)continue;
                light=-.62*dx+.55*(1-t)-.15;
            }else{
                let depth=-1;
                for(const [cx,cy,r] of crowns[variant]){
                    const dx=(x+.5-cx)/r,dy=(y+.5-cy)/r,q=1-dx*dx-dy*dy;
                    if(q<=0)continue;
                    const dz=Math.sqrt(q);
                    if(dz*r+cy*.1>depth){depth=dz*r+cy*.1;light=-.5*dx-.72*dy+.48*dz}
                }
            }
            if(Number.isNaN(light))continue;
            // Two-pixel leaf clumps break the shading into foliage texture.
            lum[y*TREE_W+x]=light+(hash(x>>1,y>>1,variant)-.5)*.42;
        }
        const ramp=leaves[shade];
        for(let y=0;y<TREE_H;y++)for(let x=0;x<TREE_W;x++){
            const value=lum[y*TREE_W+x];
            if(Number.isNaN(value))continue;
            const edge=[[1,0],[-1,0],[0,1],[0,-1]].some(([ox,oy])=>Number.isNaN(lum[(y+oy)*TREE_W+x+ox])||x+ox<0||x+ox>=TREE_W);
            if(edge){put(x,y,ramp[0]);continue}
            const level=Math.max(1,Math.min(4,Math.floor((value+.62)/.34+BAYER4[(y&3)<<2|(x&3)]/16-.5)));
            put(x,y,ramp[level]);
        }
        const trunkTop=variant===1?31:variant===2?27:26;
        for(let y=trunkTop;y<=TREE_GY;y++){
            if(!Number.isNaN(lum[y*TREE_W+14])&&y<trunkTop+2)continue;
            put(13,y,'#2c2a23');put(14,y,bark[2]);put(15,y,bark[1]);put(16,y,bark[0]);
        }
        put(12,TREE_GY,'#2c2a23');put(13,TREE_GY,bark[0]);put(17,TREE_GY,bark[0]);
        ctx.putImageData(image,0,0);
        return canvas;
    }));
}
function paintAlderBanks(ctx){
    ctx.lineJoin='round';
    for(const bank of alderBanks){
        const edge=bank.filter(([x])=>x<792);
        terrainStroke(ctx,edge,'#677e5a70',10);
        terrainStroke(ctx,edge,'#8f8d68',5.5);
        terrainStroke(ctx,edge.map(([x,y])=>[x+1,y+1]),'#536f62',3.5);
        // Exposed earth and small stones follow the existing stepped bank.
        for(const [i,[x,y]] of edge.entries()){
            if(i%11===3){ctx.fillStyle='#73765a';ctx.fillRect(x-2,y-2,4,2)}
            if(i%17===8){ctx.fillStyle='#aba37d';ctx.fillRect(x+2,y-4,2,2)}
            if(i%23===5){ctx.fillStyle='#596b52';ctx.fillRect(x-4,y+2,2,2)}
        }
    }
    // Sparse reeds at the water's edge. The channel fill covers any submerged bases.
    const [west,east]=alderBanks;
    for(const [bank,side,starts] of [[east,1,[241,295,320,365,434]],[west,-1,[245,298,352,381,450,474]]]){
        for(const start of starts){
            const edge=bank.find(([,y])=>y===start-(start%2));
            if(!edge)continue;
            const [x,y]=edge;
            ctx.fillStyle='#71825c';ctx.fillRect(x+side*3,y,2,4);ctx.fillRect(x+side*5,y+1,2,5);
            ctx.fillStyle='#a2a277';ctx.fillRect(x+side*3,y-1,2,2);
        }
    }
}
function paintAlderWater(ctx){
    const inlet=ctx.createLinearGradient(575,403,811,481);
    inlet.addColorStop(0,'#41666d');
    inlet.addColorStop(.54,'#3a6069');
    inlet.addColorStop(.86,'#34535d');
    inlet.addColorStop(1,'#2e4c57');
    terrainPath(ctx,alderWater,inlet);
    const shoals=[
        ['#527975',[[622,411],[643,418],[662,429],[687,434],[705,445],[687,441],[658,435],[638,424]]],
        ['#4d736f',[[668,460],[683,462],[711,472],[730,481],[742,491],[722,484],[697,474],[684,467]]],
        ['#44676b',[[721,429],[737,435],[759,446],[776,450],[785,459],[771,456],[748,447],[733,441]]],
        ['#395860',[[772,468],[795,470],[813,478],[826,484],[810,481],[798,478],[784,477]]]
    ];
    ctx.save();terrainPath(ctx,alderWater);ctx.closePath();ctx.clip();
    for(const [color,points] of shoals)terrainPath(ctx,points.map(p=>p.map(terrainPixel)),color);
    const random=rng(9291);
    for(let y=130;y<430;y+=4){
        const x=riverCenter(y);
        if(random()<.5)continue;
        const dx=terrainPixel((random()-.5)*7),w=random()<.55?6:4;
        ctx.fillStyle='#71918a71';ctx.fillRect(terrainPixel(x)+dx,terrainPixel(y),w,2);
    }
    ctx.restore();
}
// Road looks on the 3 px/unit grid. Mud tracks are rutted dirt, gravel is a
// built-up country road, paved is the stone highway.
const ROAD_STYLES={
    mud:{edge:'#94826a',bed:'#ad9c7e',edgeW:1.35,bedW:.9,grain:'#8a775d'},
    gravel:{edge:'#77705a',bed:'#bba98a',edgeW:2.5,bedW:1.8,grain:'#8d8269'},
    paved:{edge:'#7f7663',bed:'#d4c5a3',edgeW:2.9,bedW:2.05,grain:'#9a917a'}
};
function roadArtCanvas(roads){
    // roads: [{points:[[x,y]...], style}] — painted widest first so junctions merge.
    const {canvas,ctx}=pixelCanvas(840,530,0,0,ART_DENSITY);
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.clip(new Path2D(ringPath([pixelLand])));
    for(const {points,style} of roads)terrainStroke(ctx,points,ROAD_STYLES[style].edge,ROAD_STYLES[style].edgeW);
    for(const {points,style} of roads)terrainStroke(ctx,points,ROAD_STYLES[style].bed,ROAD_STYLES[style].bedW);
    const grain=rng(214),px=1/ART_DENSITY;
    for(const {points,style} of roads)for(let i=1;i<points.length;i++){
        const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,len=Math.hypot(dx,dy);
        if(!len)continue;
        const mud=style==='mud';
        for(let d=.6;d<len;d+=mud?.7:1.6+grain()*1.4){
            // Mud gets two wheel ruts and the odd puddle; built roads a scatter of stones.
            const side=mud?(Math.floor(d/.7)%2?.3:-.3):(grain()-.5)*ROAD_STYLES[style].bedW*.7;
            const cx=x+(dx*d-dy*side)/len,cy=y+(dy*d+dx*side)/len;
            ctx.fillStyle=mud&&grain()<.04?'#6f8079':ROAD_STYLES[style].grain;
            ctx.fillRect(artSnap(cx),artSnap(cy),px*(mud?1:2),px);
        }
    }
    return crispen(canvas,{cut:110});
}
const roadImage=canvas=>svg('image',{href:canvas.toDataURL(),width:840,height:530,class:'map-pixel-art','pointer-events':'none'});
function mapRoadArt(){
    return roadImage(roadArtCanvas(authoredRoads.map(route=>({style:route.surface==='paved'?'paved':'mud',points:route.pts.map(({x,y})=>[x,y])}))));
}

