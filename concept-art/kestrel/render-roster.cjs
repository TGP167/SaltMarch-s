// Renders the roster comparison: node concept-art/kestrel/render-roster.cjs (needs SALTMARCH_PLAYWRIGHT and
// SALTMARCH_CHROMIUM). "Current" models come from the game's own renderer (index.html is opened read-only);
// Kestrel Compact models from roster.js. Writes only into previews/.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(name,url)=>fs.writeFileSync(out(name),Buffer.from(url.split(',')[1],'base64'));
const PX=1.7,ENLARGE=2.5,HEADING=.58;   // map pixels per map unit at normal zoom (the mock-map photo), enlargement factor
eval(fs.readFileSync(resolve(here,'roster-data.js'),'utf8').replace('const ROSTER','globalThis.ROSTER'));

(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    // 1. Current models, from the game: the sprite at its real on-map size, and a 4x re-rasterised view.
    const game=await browser.newPage();
    const errors=[];game.on('pageerror',e=>errors.push('game: '+e.message));
    await game.goto(pathToFileURL(resolve(here,'../../index.html')).href);
    const current=await game.evaluate(([rows,PX,E,H])=>rows.map(r=>{
        const design=typeof r.current==='string'?(([,t,k])=>({...sampleDesign(t,k),type:t}))(r.current.split(':')):{...r.current};
        design.side=0;
        const type=design.type,missing=!(type==='infantry'||type==='tank'||craft[type]);
        if(missing)return {missing:true};
        // On-map frame: ground figures 38 map units (infantry 64% of that); aircraft 51 x their wider frame.
        const frame=(type==='infantry'?38*.64:balance.aircraft[type]?51*modelSpan(type):38)*PX;
        const toCanvas=(pixels,size)=>{const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0);return c};
        const native=toCanvas(rasterModel(type,0,H,0,design,{}),modelRasterSize(type));
        const F=Math.round(frame),play=document.createElement('canvas');play.width=play.height=F;
        const px=play.getContext('2d');px.imageSmoothingEnabled=false;px.drawImage(native,0,0,F,F);
        const big=Math.round(frame*E),enlarged=toCanvas(rasterModel(type,0,H,0,design,{size:big}),big);
        const d=px.getImageData(0,0,F,F).data;let x0=F,x1=0,y0=F,y1=0,area=0;
        for(let i=0;i<F*F;i++)if(d[i*4+3]){area++;const x=i%F,y=Math.floor(i/F);x0=Math.min(x0,x);x1=Math.max(x1,x+1);y0=Math.min(y0,y);y1=Math.max(y1,y+1)}
        return {area,play:play.toDataURL(),enlarged:enlarged.toDataURL(),w:x1-x0,h:y1-y0,anchor:{x:modelAnchor.x*F,y:modelAnchor.y*F},bigAnchor:{x:modelAnchor.x*big,y:modelAnchor.y*big}};
    }),[ROSTER,PX,ENLARGE,HEADING]);
    await game.close();

    // 2. Kestrel models, sized so each sprite covers the same on-screen footprint as the one it replaces.
    const page=await browser.newPage({viewport:{width:1600,height:1000}});
    page.on('pageerror',e=>errors.push('kestrel: '+e.message));
    await page.goto(pathToFileURL(resolve(here,'kestrel.html')).href);
    const bg='data:image/png;base64,'+fs.readFileSync(resolve(here,'../fleet/previews/map-background.png')).toString('base64');
    const result=await page.evaluate(async ([current,E,H,bg])=>{
        const img=new Image();img.src=bg;await img.decode();
        const load=url=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=url});
        // Crop a sprite to its visible pixels, so enlarged views of both columns compare at one scale.
        const crop=im=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
            const d=x.getImageData(0,0,c.width,c.height).data;let x0=c.width,x1=0,y0=c.height,y1=0;
            for(let i=0;i<c.width*c.height;i++)if(d[i*4+3]){const px=i%c.width,py=Math.floor(i/c.width);x0=Math.min(x0,px);x1=Math.max(x1,px+1);y0=Math.min(y0,py);y1=Math.max(y1,py+1)}
            const o=document.createElement('canvas');o.width=x1-x0+8;o.height=y1-y0+8;o.getContext('2d').drawImage(c,x0,y0,x1-x0,y1-y0,4,4,x1-x0,y1-y0);return o};
        const rows=[];
        for(const [i,r] of ROSTER.entries()){
            const c=current[i],faces=kestrel[r.kestrel[0]](r.kestrel[1]);
            const unit=renderFaces(faces,{scale:1,pad:0,shadow:false,heading:H});
            // Footprint match: infantry by height, vehicles by width, aircraft by visible area (span-heavy current
            // aircraft would otherwise blow the compact Kestrel hulls up to oversized boxes).
            const infantry=r.group==='Infantry'||r.kestrel[0]==='trooper';
            let k=c.missing?2.3:infantry?c.h/unit.height:c.w/unit.width;
            if(!c.missing&&r.group==='Air'){const probe=renderFaces(faces,{scale:4,pad:0,shadow:false,heading:H});let n=0;for(let p=3;p<probe.pixels.length;p+=4)if(probe.pixels[p])n++;k=4*Math.sqrt(c.area/n)}
            const play=toCanvas(renderFaces(faces,{scale:k,pad:2,shadow:false,heading:H}));
            const big=toCanvas(renderFaces(faces,{scale:k*E,pad:4,shadow:false,heading:H}));
            rows.push({r,c,k,play,big,cur:c.missing?null:{play:await load(c.play),big:crop(await load(c.enlarged))}});
        }
        // Comparison sheets: name | current enlarged | Kestrel enlarged | current at game size | Kestrel at game size.
        const sheets={};
        for(const group of ['Infantry','Armoured','Artillery','Air']){
            const list=rows.filter(x=>x.r.group===group);
            const bigW=Math.max(...list.map(x=>Math.max(x.big.width,x.cur?x.cur.big.width:0))),bigH=Math.max(...list.map(x=>Math.max(x.big.height,x.cur?x.cur.big.height:0)));
            const cellW=Math.max(170,bigW+20),cellH=bigH+20,playW=170,playH=Math.max(90,Math.max(...list.map(x=>x.play.height))+24),nameW=290;
            const rowH=Math.max(cellH,playH)+16,W=nameW+cellW*2+playW*2+60,Hh=70+list.length*rowH;
            const cv=document.createElement('canvas');cv.width=W;cv.height=Hh;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;
            g.fillStyle='#2b2c29';g.fillRect(0,0,W,Hh);
            g.fillStyle='#e7dfcf';g.font='600 15px system-ui,sans-serif';
            const cols=[nameW+10,nameW+cellW+20,nameW+cellW*2+30,nameW+cellW*2+playW+40];
            [['Current · enlarged',cols[0]],['Kestrel · enlarged',cols[1]],['Current · game size',cols[2]],['Kestrel · game size',cols[3]]].forEach(([t,x])=>g.fillText(t,x,40));
            g.fillText(group,16,40);
            list.forEach((x,j)=>{
                const y=60+j*rowH;
                g.fillStyle='#e7dfcf';g.font='600 14px system-ui,sans-serif';
                const words=x.r.name.split(' '),lines=[];let line='';for(const w of words){if(g.measureText(line+' '+w).width>nameW-30){lines.push(line);line=w}else line=line?line+' '+w:w}lines.push(line);
                lines.forEach((l,k)=>g.fillText(l,16,y+24+k*18));
                g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';
                const uses=[],u=x.r.uses.split(' ');let ul='';for(const w of u){if(g.measureText(ul+' '+w).width>nameW-30){uses.push(ul);ul=w}else ul=ul?ul+' '+w:w}uses.push(ul);
                uses.forEach((l,k)=>g.fillText(l,16,y+28+lines.length*18+k*15));
                const cell=(cx,w,h,fill)=>{g.fillStyle=fill;g.fillRect(cx,y,w,h)};
                // Enlarged: both on the same dark ground, centred.
                cell(cols[0],cellW,cellH,'#3a3c38');cell(cols[1],cellW,cellH,'#3a3c38');
                if(x.cur){const b=x.cur.big;g.drawImage(b,Math.round(cols[0]+(cellW-b.width)/2),Math.round(y+(cellH-b.height)/2))}
                else{g.fillStyle='#e7dfcf';g.fillText('Original model not found',cols[0]+20,y+30)}
                g.drawImage(x.big,Math.round(cols[1]+(cellW-x.big.width)/2),Math.round(y+(cellH-x.big.height)/2));
                // Game size: on the map's own grass, 1:1.
                for(const [cx,sprite] of [[cols[2],x.cur?.play],[cols[3],x.play]]){
                    g.drawImage(img,300,300,playW,playH,cx,y,playW,playH);
                    if(sprite)g.drawImage(sprite,Math.round(cx+(playW-sprite.width)/2),Math.round(y+(playH-sprite.height)/2));
                }
            });
            sheets[group]=cv.toDataURL();
        }
        // Battlefields: same terrain, camera and unit positions; only the art changes.
        const placements=[
            ['Standard Infantry',[[230,262],[264,262],[298,262]]],['Infantry · Compact SMG package',[[214,300],[248,300]]],
            ['Infantry · Support weapon package',[[300,306]]],['Infantry · Engineer kit',[[168,272]]],
            ['Light tracked tank · Light turret, Standard gun',[[350,212]]],['Medium tracked tank · Medium turret, Standard gun',[[402,232]]],
            ['Heavy tracked tank · Heavy turret, Heavy cannon',[[452,254]]],['Lynx Scout · Light roof gun',[[520,196]]],
            ['Marten Carrier · Infantry-support turret',[[300,350]]],['Ridge towed artillery · Short-range field gun',[[176,206]]],
            ['Cairn Rocket Launcher',[[236,160]]],['Bracken howitzer',[[300,150]]],
            ['Kite jet interceptor',[[600,120]]],['Merlin jet bomber',[[470,110]]],['Stork jet heavy transport',[[640,290]]]];
        const battle=kestrelSide=>{
            const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;
            g.drawImage(img,0,0);
            const items=placements.flatMap(([name,spots])=>spots.map(p=>({x:rows.find(x=>x.r.name===name),p}))).sort((a,b)=>a.p[1]-b.p[1]);
            for(const {x,p:[px,py]} of items){
                const air=x.r.group==='Air';
                if(!kestrelSide){
                    // As the game draws it: a soft ellipse under ground units, aircraft raised 8 map units.
                    if(!air){g.fillStyle='rgba(41,47,36,.32)';g.beginPath();g.ellipse(px+3,py+1,x.r.group==='Infantry'?5:11,x.r.group==='Infantry'?2.4:3.7,0,0,7);g.fill()}
                    const s=x.cur.play,lift=air?8*1.7:0;g.drawImage(s,Math.round(px-x.c.anchor.x),Math.round(py-x.c.anchor.y-lift));
                }else{
                    // Kestrel: hover shadows on the ground; aircraft lifted to the same height with their shadow below.
                    const faces=kestrel[x.r.kestrel[0]](x.r.kestrel[1]),lift=air?8*1.7:0;
                    const shadowed=toCanvas(renderFaces(faces,{scale:x.k,pad:2,shadow:air?'only':true,heading:H}));
                    g.drawImage(shadowed,Math.round(px-shadowed.anchor.x),Math.round(py-shadowed.anchor.y));
                    if(air){const s=toCanvas(renderFaces(faces,{scale:x.k,pad:2,shadow:false,heading:H}));g.drawImage(s,Math.round(px-s.anchor.x),Math.round(py-s.anchor.y-lift))}
                }
            }
            return cv.toDataURL();
        };
        return {sheets,current:battle(false),kestrel:battle(true),scales:rows.map(x=>[x.r.name,+x.k.toFixed(2),x.c.missing?'missing':'ok'])};
    },[current,ENLARGE,HEADING,bg]);
    for(const [g,url] of Object.entries(result.sheets))save('compare-'+g.toLowerCase()+'.png',url);
    save('battlefield-current.png',result.current);save('battlefield-kestrel.png',result.kestrel);
    fs.writeFileSync(out('scales.json'),JSON.stringify(result.scales,null,1));
    console.log(errors.length?errors:'ok',result.scales.filter(s=>s[2]!=='ok'));
    await browser.close();
})();
