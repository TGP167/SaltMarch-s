// Kestrel Compact vs Veyran Directorate: node concept-art/veyran/render-versus.cjs
// (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM). Writes only into previews/.
// Each pair is rendered with the same camera, light and world scale: the gameplay scale of each roster row comes
// from the Kestrel review (../kestrel/previews/scales.json), so both factions stand at the size the unit occupies
// on the map today.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(name,url)=>fs.writeFileSync(out(name),Buffer.from(url.split(',')[1],'base64'));
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'veyran.html')).href);
    const scales=Object.fromEntries(JSON.parse(fs.readFileSync(resolve(here,'../kestrel/previews/scales.json'),'utf8')).map(([n,k])=>[n,k]));
    const bg='data:image/png;base64,'+fs.readFileSync(resolve(here,'../fleet/previews/map-background.png')).toString('base64');
    const r=await page.evaluate(async ([scales,bg])=>{
        const H=.58,E=2.5,img=new Image();img.src=bg;await img.decode();
        const kFaces=row=>kestrel[row.kestrel[0]](row.kestrel[1]);
        const vFaces=row=>{const [k,p]=VEYRAN_FOR[row.name];return veyran[k](p)};
        const render=(faces,o)=>toCanvas(renderFaces(faces,{heading:H,shadow:false,pad:3,...o}));
        // Paired sheets: name | Kestrel close-up | Directorate close-up | Kestrel game size | Directorate game size.
        const sheets={};
        for(const group of ['Infantry','Armoured','Artillery','Air']){
            const list=ROSTER.filter(x=>x.group===group).map(row=>{
                const k=scales[row.name];
                return {row,k,kb:render(kFaces(row),{scale:k*E}),vb:render(vFaces(row),{scale:k*E}),kp:render(kFaces(row),{scale:k}),vp:render(vFaces(row),{scale:k})};
            });
            const cellW=Math.max(180,...list.map(x=>Math.max(x.kb.width,x.vb.width)))+20,cellH=Math.max(...list.map(x=>Math.max(x.kb.height,x.vb.height)))+20;
            const playW=170,playH=Math.max(90,Math.max(...list.map(x=>Math.max(x.kp.height,x.vp.height)))+24),nameW=280,rowH=Math.max(cellH,playH)+14;
            const cols=[nameW+10,nameW+cellW+20,nameW+cellW*2+30,nameW+cellW*2+playW+40];
            const cv=document.createElement('canvas');cv.width=cols[3]+playW+20;cv.height=70+list.length*rowH;
            const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#232429';g.fillRect(0,0,cv.width,cv.height);
            g.font='600 15px system-ui,sans-serif';
            [['Kestrel · close-up',cols[0],'#d79a7e'],['Directorate · close-up',cols[1],'#9fd3e6'],['Kestrel · game size',cols[2],'#d79a7e'],['Directorate · game size',cols[3],'#9fd3e6']]
                .forEach(([t,x,c])=>{g.fillStyle=c;g.fillText(t,x,40)});
            g.fillStyle='#e7dfcf';g.fillText(group,16,40);
            list.forEach((x,j)=>{
                const y=60+j*rowH;
                g.fillStyle='#e7dfcf';g.font='600 14px system-ui,sans-serif';
                const wrap=(text,w)=>{const lines=[];let l='';for(const word of text.split(' ')){if(g.measureText(l+' '+word).width>w){lines.push(l);l=word}else l=l?l+' '+word:word}return lines.concat(l)};
                const lines=wrap(x.row.name,nameW-30);lines.forEach((l,k)=>g.fillText(l,16,y+22+k*18));
                g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';
                wrap('Covers: '+x.row.uses,nameW-30).forEach((l,k)=>g.fillText(l,16,y+26+lines.length*18+k*15));
                for(const [cx,c] of [[cols[0],x.kb],[cols[1],x.vb]]){g.fillStyle='#34363b';g.fillRect(cx,y,cellW,cellH);g.drawImage(c,Math.round(cx+(cellW-c.width)/2),Math.round(y+(cellH-c.height)/2))}
                for(const [cx,c] of [[cols[2],x.kp],[cols[3],x.vp]]){g.drawImage(img,300,300,playW,playH,cx,y,playW,playH);g.drawImage(c,Math.round(cx+(playW-c.width)/2),Math.round(y+(playH-c.height)/2))}
            });
            sheets[group]=cv.toDataURL();
        }
        // The stationary gunship concept, outside the live roster: three views each, one scale.
        const gk=fleetModels.gunship({target:[12,110,0]}).map(f=>({vertices:f.vertices.map(([x,y,z])=>[x,y,z-GUNSHIP_Z]),color:f.color})),gv=veyran.gunship({});
        const views=[['three-quarter',{}],['top (nose right)',{view:'top'}],['side (nose right)',{view:'side'}]];
        const gunRows=views.map(([t,o])=>board([{canvas:render(gk,{scale:6,...o}),title:'Kestrel gunship · '+t},{canvas:render(gv,{scale:6,...o}),title:'Directorate gunship · '+t}],{fill:'#232429'}));
        const gs=document.createElement('canvas');gs.width=Math.max(...gunRows.map(x=>x.width));gs.height=gunRows.reduce((n,x)=>n+x.height,0);
        {const g=gs.getContext('2d');g.fillStyle='#232429';g.fillRect(0,0,gs.width,gs.height);let y=0;for(const x of gunRows){g.drawImage(x,0,y);y+=x.height}}
        // Silhouette test: every face painted black, the shapes alone.
        const black=faces=>faces.map(f=>({vertices:f.vertices,color:'#101010'}));
        const sil=[['Standard Infantry',9,'Infantry'],['Lynx Scout',4,'Scout'],['Medium tracked tank · Medium turret, Standard gun',4,'Tank'],['Marten Carrier',3.4,'Carrier'],['Cairn Rocket Launcher',3.6,'Rocket artillery']].map(([name,s,t])=>{
            const row=ROSTER.find(x=>x.name===name),pad=c=>{const o=document.createElement('canvas');o.width=Math.max(c.width,190);o.height=c.height;o.getContext('2d').drawImage(c,(o.width-c.width)/2,0);return o};
            return [{canvas:pad(render(black(kFaces(row)),{scale:s,castShadows:false})),title:'Kestrel · '+t},{canvas:pad(render(black(vFaces(row)),{scale:s,castShadows:false})),title:'Directorate · '+t}];
        });
        const silRows=sil.map(p=>board(p,{fill:'#c9c6bd'}));
        const ss=document.createElement('canvas');ss.width=Math.max(...silRows.map(x=>x.width));ss.height=silRows.reduce((n,x)=>n+x.height,0);
        {const g=ss.getContext('2d');let y=0;for(const x of silRows){g.drawImage(x,0,y);y+=x.height}}
        // Representative Directorate renders for the style guide.
        const rep=board([['Standard Infantry',10,'Trooper'],['Medium tracked tank · Medium turret, Standard gun',6,'Hover tank'],['Marten Carrier',4.6,'Troop carrier'],['Lynx Scout',6,'Scout']]
            .map(([n,s,t])=>({canvas:render(vFaces(ROSTER.find(x=>x.name===n)),{scale:s}),title:t})),{fill:'#34363b'});
        const repAir=board([{canvas:render(gv,{scale:5}),title:'Hover gunship'},{canvas:render(veyran.artillery({heavy:true,family:'rocket'}),{scale:5}),title:'Rocket artillery'},{canvas:render(veyran.fieldPiece({}),{scale:6}),title:'Field gun and crew'}],{fill:'#34363b'});
        // The encounter: the same mix on each side, Kestrel to the west facing east, Directorate to the east facing west.
        const mix=[['Standard Infantry','Infantry',[[246,246],[270,258],[246,270]]],['Infantry · Support weapon package','Support weapon',[[222,258]]],
            ['Medium tracked tank · Medium turret, Standard gun','Tank',[[300,205]]],['Lynx Scout · Light roof gun','Scout',[[338,150]]],
            ['Marten Carrier · Infantry-support turret','Carrier',[[230,330]]],['Ridge towed artillery · Short-range field gun','Field gun',[[150,214]]],
            ['Cairn Rocket Launcher','Rocket artillery',[[168,140]]],['Kite jet interceptor','Interceptor',[[320,92]]],['Merlin jet bomber','Gunship',[[205,80]]]];
        const encounter=labels=>{
            const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);
            const items=[];
            for(const side of ['kestrel','veyran'])for(const [name,label,spots] of mix){
                const row=ROSTER.find(x=>x.name===name);
                spots.forEach(([x,y],i)=>items.push({side,row,label:i?null:label,x:side==='kestrel'?x:img.width-x,y,heading:side==='kestrel'?H:Math.PI-H}));
            }
            items.sort((a,b)=>a.y-b.y);
            const tags=[];
            for(const it of items){
                const air=it.row.group==='Air',k=scales[it.row.name],faces=it.side==='kestrel'?kFaces(it.row):vFaces(it.row),lift=air?8*1.7:0;
                const ground=toCanvas(renderFaces(faces,{scale:k,pad:2,heading:it.heading,shadow:air?'only':true}));
                g.drawImage(ground,Math.round(it.x-ground.anchor.x),Math.round(it.y-ground.anchor.y));
                if(air){const s=toCanvas(renderFaces(faces,{scale:k,pad:2,heading:it.heading,shadow:false}));g.drawImage(s,Math.round(it.x-s.anchor.x),Math.round(it.y-s.anchor.y-lift))}
                if(it.label)tags.push(it);
            }
            if(labels){
                g.font='600 10px system-ui,sans-serif';g.textBaseline='middle';
                for(const it of tags){
                    const text=(it.side==='kestrel'?'K · ':'V · ')+it.label,w=g.measureText(text).width+8,air=it.row.group==='Air';
                    const x=Math.round(it.x-w/2),y=Math.round(it.y+(air?6:10));
                    g.fillStyle=it.side==='kestrel'?'rgba(142,74,60,.92)':'rgba(30,36,46,.92)';g.fillRect(x,y-7,w,14);
                    g.fillStyle=it.side==='kestrel'?'#f3e6dc':'#bfe6f2';g.fillText(text,x+4,y);
                }
            }
            return cv.toDataURL();
        };
        return {sheets,gunship:gs.toDataURL(),silhouettes:ss.toDataURL(),rep:rep.toDataURL(),repAir:repAir.toDataURL(),labelled:encounter(true),plain:encounter(false)};
    },[scales,bg]);
    for(const [g,url] of Object.entries(r.sheets))save('versus-'+g.toLowerCase()+'.png',url);
    save('versus-gunship.png',r.gunship);save('silhouettes.png',r.silhouettes);
    save('directorate-ground.png',r.rep);save('directorate-air-artillery.png',r.repAir);
    save('encounter-labelled.png',r.labelled);save('encounter.png',r.plain);
    console.log(errors.length?errors:'ok');
    await browser.close();
})();
