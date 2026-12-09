// Aircraft identity study: node concept-art/air-identities/render-air.cjs (needs SALTMARCH_PLAYWRIGHT and
// SALTMARCH_CHROMIUM; ffmpeg for the clips). Writes only into previews/ and blender/ in this folder.
// Every image comes from the models in aircraft.js through the shared renderer (../fleet/voxel.js): the game's
// three-quarter camera at heading 0.58, its light formula and cast shadows.
// Gameplay size: each roster row keeps the on-map footprint the unit has today. The Kestrel review measured that
// footprint (../kestrel/previews/scales.json); here one scale per row is chosen so the average visible area of the
// two new designs equals it, and both factions use that same scale.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(file,url)=>fs.writeFileSync(file,Buffer.from(url.split(',')[1],'base64'));
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'air.html')).href);
    const scales=Object.fromEntries(JSON.parse(fs.readFileSync(resolve(here,'../kestrel/previews/scales.json'),'utf8')).map(([n,k])=>[n,k]));
    const bg='data:image/png;base64,'+fs.readFileSync(resolve(here,'../fleet/previews/map-background.png')).toString('base64');
    const r=await page.evaluate(async ([scales,bg])=>{
        const H=.58,LIFT=8*1.7,img=new Image();img.src=bg;await img.decode();
        const render=(faces,o={})=>toCanvas(renderFaces(faces,{heading:H,shadow:false,pad:3,...o}));
        const black=faces=>faces.map(f=>({vertices:f.vertices,color:'#101010'}));
        const area=faces=>{const p=renderFaces(faces,{scale:4,pad:0,shadow:false,heading:H}).pixels;let n=0;for(let i=3;i<p.length;i+=4)if(p[i])n++;return n};
        const kGame=(oldName,a,b)=>{const row=ROSTER.find(x=>x.name===oldName);return scales[oldName]*Math.sqrt(area(kestrel[row.kestrel[0]](row.kestrel[1]))/((area(a)+area(b))/2))};
        // Flying height in world units: the game lifts every aircraft LIFT screen pixels above its shadow.
        const alt=k=>LIFT/(k*.877);
        // A gameplay cell: map terrain, the model lifted to flying height with its shadow on the ground.
        function onMap(list,k,w,h,crop=[250,250]){
            const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
            g.drawImage(img,crop[0],crop[1],w,h,0,0,w,h);
            for(const {faces,x=w/2,y=h*.68,heading=H,air=true} of list){
                const t=toCanvas(renderFaces(air?moveFaces(faces,0,0,alt(k)):faces,{scale:k,pad:2,heading,shadow:true}));
                g.drawImage(t,Math.round(x-t.anchor.x),Math.round(y-t.anchor.y));
            }
            return c;
        }
        // A comparison sheet: a label column, then one titled column per entry; cells centred on dark panels.
        function sheet({title,note,cols,rows,colours}){
            const cw=cols.map((_,j)=>Math.max(150,...rows.map(r=>r.cells[j].width))+16);
            const rh=rows.map(r=>Math.max(64,...r.cells.map(c=>c.height))+16),LW=230,top=note?74:56;
            const cv=document.createElement('canvas');cv.width=LW+cw.reduce((a,b)=>a+b+8,0)+8;cv.height=top+rh.reduce((a,b)=>a+b+8,0)+8;
            const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#232429';g.fillRect(0,0,cv.width,cv.height);
            g.fillStyle='#e7dfcf';g.font='600 17px system-ui,sans-serif';g.fillText(title,14,26);
            if(note){g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';g.fillText(note,14,46)}
            let x=LW;cols.forEach((t,j)=>{g.fillStyle=colours[j];g.font='600 13px system-ui,sans-serif';g.fillText(t,x+2,top-8);x+=cw[j]+8});
            let y=top;
            rows.forEach((row,i)=>{
                g.fillStyle='#e7dfcf';g.font='600 14px system-ui,sans-serif';
                const words=row.label.split(' ');let line='',ly=y+20;
                for(const w of words){if(g.measureText(line+' '+w).width>LW-24){g.fillText(line,14,ly);ly+=18;line=w}else line=line?line+' '+w:w}
                g.fillText(line,14,ly);
                if(row.sub){g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';row.sub.split('\n').forEach((s,k)=>g.fillText(s,14,ly+18+k*15))}
                let cx=LW;
                row.cells.forEach((c,j)=>{g.fillStyle='#34363b';g.fillRect(cx,y,cw[j],rh[i]);g.drawImage(c,Math.round(cx+(cw[j]-c.width)/2),Math.round(y+(rh[i]-c.height)/2));cx+=cw[j]+8});
                y+=rh[i]+8;
            });
            return cv.toDataURL();
        }
        const K='#e0a27e',V='#c3a8f0';
        const roleNames={interceptor:'Interceptor',tactical:'Tactical bomber',strategic:'Strategic bomber',light:'Light infantry transport',heavy:'Heavy tank transport'};
        // Cargo for the heavy transports: the existing concept medium tank of each side (weight 3), one in the
        // Pelican (capacity 4), two in the Stork (capacity 6). Sat in the cradle or the tunnel, hover base lifted 2.
        const tankK=kestrel.tank({base:'medium',turret:'mediumTurret',gun:'standard'}),tankV=veyran.tank({base:'medium',turret:'mediumTurret',gun:'standard'});
        const cargo=(tank,jet)=>(jet?[-15.5,15.5]:[0]).flatMap(x=>moveFaces(tank,x,0,1.2));
        const model=(side,key,jet,loaded=true)=>side==='k'?kc[key]({jet,cargo:key==='heavy'&&loaded?cargo(tankK,jet):[]}):vy[key]({jet,cargo:key==='heavy'&&loaded?cargo(tankV,jet):[]});

        // ---- Gunships ----
        const gK=kc.gunship({}),gV=vy.gunship({}),kG=kGame('Merlin jet bomber',gK,gV),GS=6.5;
        const views=[['Three-quarter (game camera)',{}],['Top (nose right)',{view:'top'}],['Side (nose right)',{view:'side'}]];
        const gunViews=sheet({title:'Hover gunships · same scale, camera and light',note:'Kestrel Ringframe on the left, Veyran Keelblade on the right. Untextured rows: every face flat black, shapes only.',
            cols:['Kestrel Compact','Veyran Directorate'],colours:[K,V],
            rows:[...views.map(([t,o])=>({label:t,cells:[render(gK,{scale:GS,...o}),render(gV,{scale:GS,...o})]})),
                ...views.map(([t,o])=>({label:t+', untextured',cells:[render(black(gK),{scale:GS,castShadows:false,...o}),render(black(gV),{scale:GS,castShadows:false,...o})]}))]});
        // Firing geometry: the target sits on the ground ahead of the nose; each weapon is aimed at it.
        const TX=46,ALT=alt(kG);   // flying height in world units (the same at every zoom)
        const aimK=Math.atan2(3.4+ALT-1.6,TX-17.5),aimV=Math.atan2(5.6+ALT-1.6,TX+12);
        const muzzleK=[17.5+6.4*Math.cos(aimK),0,3.4+ALT-6.4*Math.sin(aimK)],muzzleV=[-12+36*Math.cos(aimV),0,5.6+ALT-36*Math.sin(aimV)],tgt=[TX,0,1.6];
        const lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
        function effects(side,f){
            const m=fleetBuilder();
            if(side==='k'){
                // Sustained bursts: tracer dashes stream to the target, sparks and dust on it.
                if(f<18){for(let j=0;j<4;j++){const u=((f*.27)+j*.25)%1;const a=lerp(muzzleK,tgt,u),b=lerp(muzzleK,tgt,Math.min(1,u+.06));m.rod(a,b,.22,.22,KC.glowHot,6)}}
                if(f>=3&&f<21)for(let j=0;j<5;j++){const a=f*1.7+j*2.1;m.box(TX+Math.cos(a)*2.2,Math.sin(a)*2.6,1.4+((f+j)%3)*.9,.7,.7,.7,j%2?KC.glow:KC.glowHot,.2)}
                if(f>=4)for(let j=0;j<4;j++){const s=.8+((f+j*3)%8)*.35;m.box(TX-1+j*.8,(j-1.5)*1.6,2+s*.6,s*1.2,s*1.2,s,'#8b7f66',.3)}
            }else{
                // One heavy round: the channel charges, the round crosses in one frame, then a large flash.
                if(f===10||f===11){m.rod(muzzleV,tgt,.75,.75,VY.slot,8);m.rod(muzzleV,tgt,.35,.35,VY.slotHot,8)}
                if(f>=10&&f<17){const s=(f-9)*1.1;m.box(TX,0,1,s*1.6,s*1.6,s*1.2,f<13?VY.slotHot:VY.slot,s*.4)}
                if(f>=12)for(let j=0;j<5;j++){const s=1+(f-12)*.3+j*.2;m.box(TX-2+j,(j-2)*1.5,2.4+s*.5,s*1.3,s*1.3,s,'#5e5a55',.3)}
            }
            return m.faces;
        }
        const frame=(side,f,k,s=1)=>{
            const bob=.45*Math.sin(f/24*Math.PI*2),firing=side==='k'?f<18&&f%2===0:f===10||f===11;
            const ship=side==='k'?kc.gunship({pitch:aimK,firing}):vy.gunship({pitch:aimV,firing,charge:f>=2&&f<10});
            const shipFaces=moveFaces(ship,0,0,ALT+bob);
            return [...shipFaces,...moveFaces(groundTarget(),TX,0,0),...effects(side,f)];
        };
        // Gameplay stills: idle hover and mid-burst, both over the same terrain.
        const still=(side,f)=>{
            const faces=f<0?[...moveFaces(side==='k'?gK:gV,0,0,ALT),...moveFaces(groundTarget(),TX,0,0)]:frame(side,f,kG);
            return onMap([{faces,air:false,x:120,y:64}],kG,300,110,[240,300]);
        };
        const gunGame=sheet({title:'Hover gunships at gameplay zoom, over the map terrain',note:'Normal zoom (the size the unit has on the map today). Shadow on the ground under the hover point; the target is a neutral vehicle ahead.',
            cols:['Kestrel Compact','Veyran Directorate'],colours:[K,V],
            rows:[{label:'Hovering, idle',cells:[still('k',-1),still('v',-1)]},{label:'Firing',sub:'Kestrel: twin cannon bursts\nVeyran: one accelerator round',cells:[still('k',6),still('v',10)]}]});
        // Clip frames, 3x gameplay zoom over the 3x terrain: the shadow stays on one spot while the ship bobs.
        const Z=3,clip=side=>Array.from({length:24},(_,f)=>{
            const c=document.createElement('canvas');c.width=900;c.height=420;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
            g.drawImage(img,214,300,300,140,0,0,900,420);
            const t=toCanvas(renderFaces(frame(side,f,kG),{scale:kG*Z,pad:2,heading:H,shadow:true}));
            g.drawImage(t,Math.round(300-t.anchor.x),Math.round(270-t.anchor.y));
            g.fillStyle='rgba(20,21,24,.78)';g.fillRect(0,0,900,30);g.fillStyle=side==='k'?K:V;g.font='600 15px system-ui,sans-serif';
            g.fillText(side==='k'?'Kestrel Compact · hover gunship · twin cannon':'Veyran Directorate · hover gunship · accelerator',12,20);
            g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';g.fillText('3× gameplay zoom · holding position',620,20);
            return c.toDataURL();
        });

        // ---- Full roster ----
        const rows=AIR_ROWS.map(([type,name,key,jet])=>{
            const a=model('k',key,jet,false),b=model('v',key,jet,false),k=kGame(name,a,b);
            const la=model('k',key,jet),lb=model('v',key,jet);
            const wide=Math.max(render(la,{scale:4}).width,render(lb,{scale:4}).width),S=Math.min(6,4*250/wide);
            return {type,name,key,jet,k,S,la,lb,a,b};
        });
        const sub=x=>roleNames[x.key]+' · '+(x.jet?'advanced (jet)':'early (propeller)')+(x.key==='heavy'?'\nShown loaded: '+(x.jet?'two medium tanks':'one medium tank'):'');
        const lineup=sheet({title:'Air roster · Kestrel Compact against Veyran Directorate',note:'One row per aircraft in balance.aircraft. Each row shares one scale. Gameplay columns use the on-map size the unit has today.',
            cols:['Kestrel','Veyran','Kestrel untextured','Veyran untextured','Kestrel gameplay','Veyran gameplay'],colours:[K,V,K,V,K,V],
            rows:rows.map(x=>({label:x.name,sub:sub(x),cells:[render(x.la,{scale:x.S}),render(x.lb,{scale:x.S}),
                render(black(x.la),{scale:x.S,castShadows:false}),render(black(x.lb),{scale:x.S,castShadows:false}),
                onMap([{faces:x.la}],x.k,150,90),onMap([{faces:x.lb}],x.k,150,90)]}))});
        const outlines=sheet({title:'Outlines · flat black, top and side',note:'Top view nose right; side view nose right. Gunship first, then the roster.',
            cols:['Kestrel top','Veyran top','Kestrel side','Veyran side'],colours:[K,V,K,V],
            rows:[{label:'Hover gunship',cells:[gK,gV,gK,gV].map((f,j)=>render(black(f),{scale:4,view:j<2?'top':'side',castShadows:false}))},
                ...rows.map(x=>({label:x.name,sub:sub(x).split('\n')[0],cells:[x.la,x.lb,x.la,x.lb].map((f,j)=>render(black(f),{scale:x.S*.8,view:j<2?'top':'side',castShadows:false}))}))]});
        // World scale: every airframe beside a trooper and the medium tank, side view, one scale.
        const W=2.1,worldRow=side=>{
            const list=[[side==='k'?kestrel.trooper({}):veyran.trooper({}),'Trooper'],[side==='k'?tankK:tankV,'Medium tank'],[side==='k'?gK:gV,'Gunship'],
                ...rows.map(x=>[model(side,x.key,x.jet,false),x.name.split(' ')[0]])];
            return list.map(([f,t])=>({canvas:render(f,{scale:W,view:'side'}),title:t}));
        };
        const wk=board(worldRow('k'),{fill:'#2a2b2e',gap:14}),wv=board(worldRow('v'),{fill:'#2a2b2e',gap:14});
        const world=document.createElement('canvas');world.width=Math.max(wk.width,wv.width)+20;world.height=wk.height+wv.height+70;
        {const g=world.getContext('2d');g.fillStyle='#232429';g.fillRect(0,0,world.width,world.height);g.font='600 15px system-ui,sans-serif';
            g.fillStyle=K;g.fillText('Kestrel Compact · true size, side view (one model unit ≈ 0.25 m)',12,22);g.drawImage(wk,10,30);
            g.fillStyle=V;g.fillText('Veyran Directorate',12,wk.height+56);g.drawImage(wv,10,wk.height+62)}

        // ---- Both fleets over the same terrain at gameplay zoom ----
        const fleet=labels=>{
            const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);
            const spots=[[110,96],[60,150],[150,170],[90,232],[175,262],[60,300],[130,330],[205,370],[50,385],[240,120],[230,215]];
            const items=[];
            for(const side of ['k','v'])[...rows,{key:'gunship',name:'Hover gunship',k:kG}].forEach((x,i)=>{
                const [sx,sy]=spots[i],faces=x.key==='gunship'?(side==='k'?gK:gV):(side==='k'?x.la:x.lb);
                items.push({side,faces,k:x.k,label:x.name.replace(/ (jet )?(interceptor|tactical bomber|bomber|strategic bomber|light transport|transport|heavy transport)$/,''),x:side==='k'?sx:img.width-sx,y:sy});
            });
            items.sort((a,b)=>a.y-b.y);
            for(const it of items){
                const t=toCanvas(renderFaces(moveFaces(it.faces,0,0,alt(it.k)),{scale:it.k,pad:2,heading:it.side==='k'?H:Math.PI-H,shadow:true}));
                g.drawImage(t,Math.round(it.x-t.anchor.x),Math.round(it.y-t.anchor.y));
            }
            if(labels){g.font='600 10px system-ui,sans-serif';g.textBaseline='middle';
                for(const it of items){const text=it.label,w=g.measureText(text).width+8,x=Math.round(it.x-w/2),y=Math.round(it.y+9);
                    g.fillStyle=it.side==='k'?'rgba(142,74,60,.9)':'rgba(52,40,78,.9)';g.fillRect(x,y-7,w,14);g.fillStyle=it.side==='k'?'#f3e6dc':'#e4d9fb';g.fillText(text,x+4,y)}}
            return cv.toDataURL();
        };
        // Editable geometry for Blender: every model's faces.
        const exportList={'kestrel-gunship':gK,'veyran-gunship':gV};
        for(const x of rows){exportList['kestrel-'+x.type]=x.a;exportList['veyran-'+x.type]=x.b}
        const names={};for(const [pre,pal] of [['k_',KC],['v_',VY]])for(const [t,c] of Object.entries(pal))names[c]??=pre+t;
        return {gunViews,gunGame,clipK:clip('k'),clipV:clip('v'),lineup,outlines,world:world.toDataURL(),fleet:fleet(false),fleetLabelled:fleet(true),
            scales:{gunship:+kG.toFixed(3),...Object.fromEntries(rows.map(x=>[x.name,+x.k.toFixed(3)]))},
            exportList:Object.fromEntries(Object.entries(exportList).map(([n,f])=>[n,f.map(x=>({v:x.vertices,c:x.color}))])),names};
    },[scales,bg]);
    for(const [k,f] of [['gunViews','gunship-views.png'],['gunGame','gunship-gameplay.png'],['lineup','air-lineup.png'],['outlines','air-outlines.png'],['world','air-world-scale.png'],['fleet','fleets.png'],['fleetLabelled','fleets-labelled.png']])save(out(f),r[k]);
    fs.writeFileSync(out('scales.json'),JSON.stringify(r.scales,null,1));
    // Clips: GIF for quick viewing, VP9 WebM for quality.
    for(const [side,frames] of [['kestrel',r.clipK],['veyran',r.clipV]]){
        const dir=fs.mkdtempSync(resolve(os.tmpdir(),'airclip-'));
        frames.forEach((u,i)=>save(resolve(dir,`f${String(i).padStart(2,'0')}.png`),u));
        save(out(`gunship-${side}-frame.png`),frames[6]);
        execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','12','-stream_loop','2','-i',resolve(dir,'f%02d.png'),'-vf','split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none','-loop','0',out(`gunship-${side}.gif`)]);
        execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','12','-stream_loop','3','-i',resolve(dir,'f%02d.png'),'-c:v','libvpx-vp9','-pix_fmt','yuv420p','-crf','28','-b:v','0',out(`gunship-${side}.webm`)]);
        fs.rmSync(dir,{recursive:true});
    }
    // OBJ + MTL per model (File > Import > Wavefront in Blender, default axes).
    fs.mkdirSync(resolve(here,'blender'),{recursive:true});
    for(const [name,faces] of Object.entries(r.exportList)){
        const mats=new Map(),obj=[`mtllib ${name}.mtl`,`o ${name}`];let n=0,cur;
        for(const f of faces){
            const mat=r.names[f.c]??('c_'+f.c.replace(/[^0-9a-f]/gi,''));mats.set(mat,f.c);
            for(const [x,y,z] of f.v)obj.push(`v ${x.toFixed(4)} ${z.toFixed(4)} ${(-y).toFixed(4)}`);
            if(mat!==cur)obj.push(`usemtl ${mat}`),cur=mat;
            obj.push('f '+f.v.map((_,i)=>n+i+1).join(' '));n+=f.v.length;
        }
        fs.writeFileSync(resolve(here,'blender',name+'.obj'),obj.join('\n')+'\n');
        fs.writeFileSync(resolve(here,'blender',name+'.mtl'),[...mats].map(([m,c])=>{const h=c.replace('!',''),rgb=[1,3,5].map(i=>(parseInt(h.slice(i,i+2),16)/255).toFixed(4)).join(' ');
            return `newmtl ${m}\nKd ${rgb}\n`+(c[0]==='!'?`Ke ${rgb}\n`:'')}).join('\n'));
    }
    console.log(errors.length?errors:'ok',r.scales);
    await browser.close();
})();
