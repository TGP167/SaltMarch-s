'use strict';
// Relief map art: the land layer drawn as lit 3D terrain so it matches the faceted vehicle models. Same land plan
// (land-plan.js), same places, same roads, towns and fields as the pixel art (pixel-art.js landArt), which stays
// available with ?map=pixel. Visual only: movement, combat and capture never read anything here.
// - Ground: a height field (peaks, foothills, hill mounds, upland plateaus, gentle roll) on a 1-unit grid, cut into
//   triangles and flat-shaded with the vehicles' light, so slopes read as facets like a hull's plates.
// - Height lifts the ground up the screen (as the model camera does), so ranges stand up instead of lying flat.
//   Only relief features lift; open ground, roads and province centres stay at their map positions.
// - Trees, rocks and buildings are face models drawn by the same rasteriser and camera as the units.
const RELIEF_LIFT=.8;                  // screen lift per unit of height, in map units
const RELIEF_LIGHT=(()=>{const v=[-.46,.24,.85],l=Math.hypot(...v);return v.map(n=>n/l)})(); // models.js rasterModel's light, in map space
const reliefKinds=['pine','broadleaf','boulder'];
const reliefMix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const smooth01=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

// Face models for map scenery (model units, x forward, y right, z up; models.js rasterises them like buildings).
function reliefScenery(type,variant=0){
    const faces=[],face=(vertices,color)=>faces.push({vertices,color});
    const ring=(z,r,n,turn=0,sx=1,sy=1)=>Array.from({length:n},(_,i)=>{const a=turn+2*Math.PI*i/n;return [r*sx*Math.cos(a),r*sy*Math.sin(a),z]});
    const shift=(p,dx,dy)=>p.map(([x,y,z])=>[x+dx,y+dy,z]);
    function cone(z0,z1,r,n,color,turn){
        const base=ring(z0,r,n,turn);
        for(let i=0;i<n;i++)face([base[i],base[(i+1)%n],[0,0,z1]],color);
        face(base.slice().reverse(),color);
    }
    function blob(x,y,z,r,h,n,color,turn){
        // A faceted crown: four latitude rings between two poles.
        const rows=[-.85,-.35,.25,.8].map(t=>shift(ring(z+t*h,r*Math.sqrt(1-t*t),n,turn+t),x,y));
        const bottom=[x,y,z-h],top=[x,y,z+h];
        for(let i=0;i<n;i++){
            const k=(i+1)%n;
            face([rows[0][k],rows[0][i],bottom],color);face([rows[3][i],rows[3][k],top],color);
            for(let j=0;j<3;j++)face([rows[j][i],rows[j][k],rows[j+1][k],rows[j+1][i]],color);
        }
    }
    function trunk(h,w,color){
        const b=ring(0,w,4,Math.PI/4),t=ring(h,w*.8,4,Math.PI/4);
        for(let i=0;i<4;i++)face([b[i],b[(i+1)%4],t[(i+1)%4],t[i]],color);
        face(t,color);
    }
    const turn=variant*.7;
    if(type==='pine'){
        const leaf=['#3d5a3b','#45633f','#38533a'][variant%3];
        trunk(2,.45,'#4f4535');
        cone(1.4,6.4,3.1,7,leaf,turn);cone(3.6,8.4,2.4,7,leaf,turn+.4);cone(5.7,10.3,1.6,6,leaf,turn+.9);
    }else if(type==='broadleaf'){
        const leaf=['#5d7b45','#68864b','#56733f'][variant%3];
        trunk(3.2,.55,'#56493a');
        blob(0,0,5.6,3.1,2.4,7,leaf,turn);
        blob(.9,-1.4,4.6,2.2,1.8,6,leaf,turn+1);blob(-.8,1.5,4.9,2.1,1.7,6,leaf,turn+2);
    }else{
        // Boulder: a squat, irregular faceted stone.
        const stone=['#8b887a','#7f7d70','#96927f'][variant%3];
        const rows=[0,.9,1.9,2.6].map((z,j)=>ring(z,[2.4,2.6,1.9,.9][j],6,turn+j*.5,1+.12*Math.sin(variant+j),.8));
        for(let j=0;j<3;j++)for(let i=0;i<6;i++){const k=(i+1)%6;face([rows[j][i],rows[j][k],rows[j+1][k],rows[j+1][i]],stone)}
        face(rows[3],stone);
    }
    return faces;
}
// One cropped image per scenery model, rendered once by the unit rasteriser (heading .58, the map camera).
const reliefSprites=new Map();
function reliefSprite(kind,variant,roof=0){
    const key=kind+'/'+variant+'/'+roof;
    if(reliefSprites.has(key))return reliefSprites.get(key);
    const size=128,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const design=reliefKinds.includes(kind)?{roof:variant}:{roof};
    canvas.getContext('2d').putImageData(new ImageData(rasterModel(kind,0,.58,0,design,{size}),size,size),0,0);
    const px=canvas.getContext('2d').getImageData(0,0,size,size).data;
    let x0=size,y0=size,x1=0,y1=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(px[(y*size+x)*4+3]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    const out=document.createElement('canvas');out.width=x1-x0+1;out.height=y1-y0+1;
    out.getContext('2d').drawImage(canvas,-x0,-y0);
    const sprite={canvas:out,anchorX:(size*modelAnchor.x-x0)/out.width,anchorY:(size*modelAnchor.y-y0)/out.height};
    reliefSprites.set(key,sprite);return sprite;
}

function reliefHeights(plan){
    const W=841,H=531,lift=new Float32Array(W*H),roll=new Float32Array(W*H),rock=new Float32Array(W*H),scree=new Float32Array(W*H),upland=new Float32Array(W*H);
    const random=rng(7741),lattice=Array.from({length:4096},()=>random()),turns=new Map();
    function noise(x0,y0,s){
        // Each scale turns the lattice by its own angle, so no layer lines up with the map axes.
        const t=turns.get(s)||turns.set(s,[Math.cos(s*.61),Math.sin(s*.61)]).get(s),x=x0*t[0]-y0*t[1]+1000,y=x0*t[1]+y0*t[0]+1000;
        const c=Math.floor(x/s),r=Math.floor(y/s),e=t=>t*t*(3-2*t),dx=e(x/s-c),dy=e(y/s-r);
        const at=(i,j)=>lattice[((i*73+j*151)%4096+4096)%4096];
        return (at(c,r)*(1-dx)+at(c+1,r)*dx)*(1-dy)+(at(c,r+1)*(1-dx)+at(c+1,r+1)*dx)*dy;
    }
    // Upland: range provinces rise as a plateau, highest away from their rim (as highlandGround tints them).
    {
        const {canvas,ctx}=pixelCanvas(W,H,0,0,1);
        ctx.fill(new Path2D(plan.ranges.flatMap(r=>r.provinces.map(id=>'M'+provinces[id].poly+'Z')).join('')));
        const a=ctx.getImageData(0,0,W,H).data,depth=new Float32Array(W*H);
        for(let i=0;i<W*H;i++)depth[i]=a[i*4+3]>127?40:0;
        for(let i=W+1;i<W*H-W-1;i++)if(depth[i])depth[i]=Math.min(depth[i],1+depth[i-1],1+depth[i-W],1.414+depth[i-W-1],1.414+depth[i-W+1]);
        for(let i=W*H-W-2;i>W;i--)if(depth[i])depth[i]=Math.min(depth[i],1+depth[i+1],1+depth[i+W],1.414+depth[i+W+1],1.414+depth[i+W-1]);
        for(let i=0;i<W*H;i++)if(depth[i]){const x=i%W,y=(i-x)/W,t=smooth01(0,26,depth[i]);upland[i]=t;scree[i]=t*.7}
    }
    // Peaks join into one massif (max), each a crag with a few ridge spurs; foothills and mounds are rounded domes.
    function stamp(list,shape){
        for(const f of list){
            const R=f.size*shape.reach,top=f.size*shape.height,spin=random()*6.28,lobes=2+Math.floor(random()*2);
            for(let y=Math.max(0,Math.floor(f.y-R)),y1=Math.min(H-1,Math.ceil(f.y+R));y<=y1;y++)
                for(let x=Math.max(0,Math.floor(f.x-R)),x1=Math.min(W-1,Math.ceil(f.x+R));x<=x1;x++){
                    const dx=x-f.x,dy=(y-f.y)*1.15,a=Math.atan2(dy,dx);
                    let d=Math.hypot(dx,dy)/R;
                    if(shape.crag)d*=1-.16*Math.cos(lobes*a+spin)-.07*Math.cos(5*a+2*spin);
                    else d*=1-shape.lobe*Math.cos(2*a+spin)-.08*Math.cos(3*a+2*spin);
                    if(d>=1)continue;
                    const h=top*(shape.crag?Math.pow(1-d,1.35):Math.pow(1-d*d,2.2)),i=y*W+x;
                    if(shape.crag){if(h>lift[i])lift[i]=h;rock[i]=Math.max(rock[i],smooth01(.15,.6,1-d))}
                    else{lift[i]=Math.max(lift[i],h+lift[i]*.4);scree[i]=Math.max(scree[i],shape.scree*(1-d))}
                }
        }
    }
    for(const {peaks,foothills} of plan.ranges){stamp(foothills,{reach:.7,height:.32,scree:.7,lobe:.2});stamp(peaks,{reach:.74,height:.86,crag:true})}
    stamp(plan.mounds,{reach:.7,height:.36,scree:0,lobe:.24});
    // Gentle roll everywhere: shading only, so open ground never shifts under a unit.
    // Uplands get ridged, broken ground (light only, like the roll): folds and gullies under the peaks.
    const ridged=(x,y,s)=>1-Math.abs(2*noise(x+12*noise(x,y,s*1.4),y,s)-1);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;
        roll[i]=2.2*noise(x,y,41)+1.1*noise(x+300,y,17)+.45*noise(x,y+200,7)+upland[i]*(7*ridged(x,y,19)+2*noise(x+40,y,9))}
    return {W,H,lift,roll,rock,scree,noise};
}
function reliefGround(plan,noise){
    // The ground's own colour before light: grass of a few tones, then the plan's patches, fields, towns and roads.
    const D=ART_DENSITY,{canvas,ctx}=pixelCanvas(840,530,0,0,D),random=rng(5113);
    // Broad grass tones on the 1-unit grid, enlarged smoothly; then a fine grain so close views are not flat.
    const base=new ImageData(841,531),g=base.data,lush=[118,148,80],dry=[138,154,88],deep=[100,132,72];
    for(let y=0;y<531;y++)for(let x=0;x<841;x++){
        const a=noise(x,y,57),b=noise(x+90,y,13),c=reliefMix(reliefMix(deep,lush,smooth01(.25,.6,a)),dry,smooth01(.62,.9,a)*.8),grain=(b-.5)*14;
        const o=(y*841+x)*4;g[o]=c[0]+grain;g[o+1]=c[1]+grain;g[o+2]=c[2]+grain*.6;g[o+3]=255;
    }
    const small=pixelCanvas(841,531,0,0,1);small.ctx.putImageData(base,0,0);
    ctx.imageSmoothingEnabled=true;ctx.drawImage(small.canvas,0,0,841,531);
    const tile=pixelCanvas(64,64,0,0,1),ti=tile.ctx.createImageData(64,64);
    for(let i=0;i<64*64;i++){const v=random()<.5?0:255;ti.data.set([v,v,v,4+random()*6],i*4)}
    tile.ctx.putImageData(ti,0,0);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=ctx.createPattern(tile.canvas,'repeat');ctx.fillRect(0,0,840*D,530*D);ctx.restore();
    ctx.imageSmoothingEnabled=false;
    for(const patch of plan.patches)meadowPatch(ctx,patch,random);
    for(const work of plan.works)for(const field of work.fields||[])cultivatedField(ctx,field);
    // Town yards are painted on their own layer and softened, so their edge frays into the grass instead of stepping.
    // (townGround paints whole map units, so painting at map resolution and enlarging smoothly does the softening.)
    const yards=pixelCanvas(840,530,0,0,1);
    for(const city of plan.cities)townGround(yards.ctx,{...city,buildings:[...city.buildings,...Object.values(city.facilities)]});
    ctx.imageSmoothingEnabled=true;ctx.drawImage(yards.canvas,0,0,840,530);ctx.imageSmoothingEnabled=false;
    dirtRoads(ctx,plan.roads,random);
    return ctx.getImageData(0,0,840*D,530*D).data;
}
function reliefLandArt(plan){
    const D=ART_DENSITY,CW=840*D,CH=530*D;
    const {W,H,lift,roll,rock,scree,noise}=reliefHeights(plan);
    const albedo=reliefGround(plan,noise);
    // Flat-shaded triangles of the 1-unit grid: each cell splits along its diagonal into two lit faces.
    const shade=new Float32Array((W-1)*(H-1)*2),flat=.68+.52*RELIEF_LIGHT[2];
    const at=(x,y)=>{const i=y*W+x;return lift[i]+roll[i]};
    for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){
        const h00=at(x,y),h10=at(x+1,y),h01=at(x,y+1),h11=at(x+1,y+1);
        for(const [t,gx,gy] of [[0,h10-h00,h01-h00],[1,h11-h01,h11-h10]]){
            const n=Math.sqrt(gx*gx+gy*gy+1),dot=(-gx*RELIEF_LIGHT[0]-gy*RELIEF_LIGHT[1]+RELIEF_LIGHT[2])/n;
            shade[(y*(W-1)+x)*2+t]=(.68+.52*Math.max(0,dot))/flat;
        }
    }
    // Open ground is shaded smoothly (light per grid point, blended); rock keeps the flat facets.
    const smoothLight=new Float32Array(W*H);
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
        const gx=(at(x+1,y)-at(x-1,y))/2,gy=(at(x,y+1)-at(x,y-1))/2,n=Math.sqrt(gx*gx+gy*gy+1);
        smoothLight[y*W+x]=(.68+.52*Math.max(0,(-gx*RELIEF_LIGHT[0]-gy*RELIEF_LIGHT[1]+RELIEF_LIGHT[2])/n))/flat;
    }
    // Ground materials per grid point (scree and rock amounts, rock colour), blended per pixel below.
    const N=W*H,screeMix=new Float32Array(N),rockMix=new Float32Array(N),facetMix=new Float32Array(N),rockRGB=new Float32Array(N*3);
    const rockTone=[139,135,118],paleRock=[196,191,170],snow=[230,225,207],screeTone=[148,144,118];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        const i=y*W+x,h=lift[i];
        screeMix[i]=scree[i]>0?Math.min(.9,scree[i])*(.45+.55*noise(x,y,2.5)):0;
        rockMix[i]=rock[i];facetMix[i]=smooth01(.1,.5,rock[i]);
        if(rock[i]>0){const stone=reliefMix(rockTone,paleRock,smooth01(6,14,h)),c=reliefMix(stone,snow,smooth01(15.5,19,h+3*noise(x,y,4)));rockRGB.set(c,i*3)}
    }
    const out=new ImageData(CW,CH),o=out.data,source=new Float32Array(CW*CH).fill(-1);
    const [sr,sg,sb]=screeTone;
    const sample=(arr,x,y)=>{const i=Math.min(W-2,Math.floor(x)),j=Math.min(H-2,Math.floor(y)),fx=x-i,fy=y-j,q=j*W+i;
        return (arr[q]*(1-fx)+arr[q+1]*fx)*(1-fy)+(arr[q+W]*(1-fx)+arr[q+W+1]*fx)*fy};
    // Columns, painted from the near (south) edge back: each sample fills the screen rows it rises above, so nearer
    // ground hides what stands behind it, as on a real slope seen from the south.
    for(let X=0;X<CW;X++){
        const mx=(X+.5)/D,i=Math.min(W-2,Math.floor(mx)),fx=mx-i;let top=CH,pr=-1,pg=0,pb=0;
        for(let Y=CH-1;Y>=0;Y--){
            const my=(Y+.5)/D,j=Math.min(H-2,Math.floor(my)),fy=my-j,q=j*W+i;
            const w00=(1-fx)*(1-fy),w10=fx*(1-fy),w01=(1-fx)*fy,w11=fx*fy;
            const h=lift[q]*w00+lift[q+1]*w10+lift[q+W]*w01+lift[q+W+1]*w11,sy=Math.floor((my-RELIEF_LIFT*h)*D);
            if(sy>=top){pr=-1;continue}
            const facet=shade[(j*(W-1)+i)*2+(fx+fy<1?0:1)];
            const soft=smoothLight[q]*w00+smoothLight[q+1]*w10+smoothLight[q+W]*w01+smoothLight[q+W+1]*w11;
            const fm=facetMix[q]*w00+facetMix[q+1]*w10+facetMix[q+W]*w01+facetMix[q+W+1]*w11;
            const light=soft+(facet-soft)*fm;
            const ai=(Y*CW+X)*4;
            let r=albedo[ai],g=albedo[ai+1],b=albedo[ai+2];
            const sm=screeMix[q]*w00+screeMix[q+1]*w10+screeMix[q+W]*w01+screeMix[q+W+1]*w11;
            if(sm>0){r+=(sr-r)*sm;g+=(sg-g)*sm;b+=(sb-b)*sm}
            const rm=rockMix[q]*w00+rockMix[q+1]*w10+rockMix[q+W]*w01+rockMix[q+W+1]*w11;
            if(rm>0){
                const c=q*3,e=(q+1)*3,f=(q+W)*3,g3=(q+W+1)*3;
                r+=(rockRGB[c]*w00+rockRGB[e]*w10+rockRGB[f]*w01+rockRGB[g3]*w11-r)*rm;
                g+=(rockRGB[c+1]*w00+rockRGB[e+1]*w10+rockRGB[f+1]*w01+rockRGB[g3+1]*w11-g)*rm;
                b+=(rockRGB[c+2]*w00+rockRGB[e+2]*w10+rockRGB[f+2]*w01+rockRGB[g3+2]*w11-b)*rm;
            }
            r*=light;g*=light;b*=light;
            // A slope facing the viewer stretches one sample over several rows: blend toward the sample below it
            // (when that one was visible) instead of repeating one colour.
            const from=Math.max(0,sy),span=top-from;
            for(let row=from;row<top;row++){
                const t=pr<0||span<2?0:(row-from)/span,p=(row*CW+X)*4;
                o[p]=r+(pr-r)*t;o[p+1]=g+(pg-g)*t;o[p+2]=b+(pb-b)*t;o[p+3]=255;source[row*CW+X]=my;
            }
            pr=r;pg=g;pb=b;top=from;
        }
    }
    const canvas=document.createElement('canvas');canvas.width=CW;canvas.height=CH;
    const ctx=canvas.getContext('2d');ctx.putImageData(out,0,0);ctx.scale(D,D);ctx.imageSmoothingEnabled=true;
    // Scenery stands on the lifted ground. Anything whose foot is hidden by nearer ground is left out.
    const random=rng(902),hidden=(x,sy,foot)=>{const X=Math.round(x*D),Y=Math.round((sy-.3)*D);return X>=0&&Y>=0&&X<CW&&Y<CH&&source[Y*CW+X]>foot+1.2};
    const items=[
        ...plan.trees.map(t=>({x:t.x,y:t.y,kind:t.kind==='pine'?'pine':'broadleaf',w:t.kind==='pine'?5.2:6.2})),
        ...plan.outcrops.map(r=>({x:r.x,y:r.y,kind:'boulder',w:r.size*1.3})),
        ...plan.cities.flatMap(c=>c.buildings),...plan.works];
    for(const it of items.sort((a,b)=>(a.y+(a.d||0)/2)-(b.y+(b.d||0)/2))){
        const foot=it.y+(it.d||0)/2,h=sample(lift,Math.max(0,Math.min(839,it.x)),Math.max(0,Math.min(529,foot))),sy=foot-RELIEF_LIFT*h;
        if(hidden(it.x,sy,foot))continue;
        let sprite,width;
        if(it.d){
            // Buildings: the same composed models as the pixel map, at full resolution (no pixel crispening).
            const model=it.kind==='house'?cityHouseModels[it.roof]:townModels[it.kind]||it.kind,source=buildingModel(model,false,it.roof||0).canvas;
            const height=it.w*source.height/source.width;
            ctx.fillStyle='rgba(40,52,34,.32)';ctx.beginPath();ctx.ellipse(it.x+it.w*.09,sy-it.d*.08,it.w*.5,it.d*.2,0,0,2*Math.PI);ctx.fill();
            ctx.drawImage(source,it.x-it.w/2,sy-height,it.w,height);
            continue;
        }else{
            sprite=reliefSprite(it.kind,Math.floor(random()*3));width=it.w*(.85+.3*random());
            ctx.fillStyle='rgba(34,48,30,.30)';ctx.beginPath();ctx.ellipse(it.x+.9,sy+.5,width*.42,width*.14,0,0,2*Math.PI);ctx.fill();
        }
        const height=width*sprite.canvas.height/sprite.canvas.width;
        ctx.drawImage(sprite.canvas,it.x-width*sprite.anchorX,sy-height*sprite.anchorY,width,height);
    }
    // The land layer is opaque, so JPEG: a fraction of the PNG encode time at this size.
    return svg('image',{href:canvas.toDataURL('image/jpeg',.92),width:840,height:530,class:'map-relief','pointer-events':'none'});
}
