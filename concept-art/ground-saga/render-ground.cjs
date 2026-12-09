// Saga ground study: node concept-art/ground-saga/render-ground.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM;
// ffmpeg for the clips). Writes only into previews/ and blender/ in this folder. Models: vehicles.js here.
// Every image comes from the models through the shared renderer (../fleet/voxel.js): the game's three-quarter camera
// at heading 0.58, its light formula and cast shadows.
// Gameplay size: each roster row keeps the on-map footprint the unit has today (../kestrel/previews/scales.json);
// one scale per row is chosen so the average visible area of the two new designs equals it, shared by both factions.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(file,url)=>fs.writeFileSync(file,Buffer.from(url.split(',')[1],'base64'));
(async()=>{
    fs.mkdirSync(resolve(here,'previews'),{recursive:true});
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'ground.html')).href);
    const scales=Object.fromEntries(JSON.parse(fs.readFileSync(resolve(here,'../kestrel/previews/scales.json'),'utf8')).map(([n,k])=>[n,k]));
    const bg='data:image/png;base64,'+fs.readFileSync(resolve(here,'../fleet/previews/map-background.png')).toString('base64');
    const r=await page.evaluate(async ([scales,bg])=>{
        const H=.58,img=new Image();img.src=bg;await img.decode();
        const render=(faces,o={})=>toCanvas(renderFaces(faces,{heading:H,shadow:false,pad:3,...o}));
        const black=faces=>faces.map(f=>({vertices:f.vertices,color:'#101010'}));
        const area=faces=>{const p=renderFaces(faces,{scale:4,pad:0,shadow:false,heading:H}).pixels;let n=0;for(let i=3;i<p.length;i+=4)if(p[i])n++;return n};
        const K='#e0a27e',V='#c3a8f0';
        const make=(side,fn,params)=>(side==='k'?kg:vg)[fn](params);
        // Rows: both models, the gameplay scale.
        const rows=GROUND_ROWS.map(([name,fn,params])=>{
            const a=make('k',fn,params),b=make('v',fn,params),old=ROSTER.find(x=>x.name===name);
            const k=scales[name]*Math.sqrt(area(kestrel[old.kestrel[0]](old.kestrel[1]))/((area(a)+area(b))/2));
            return {name,fn,params,a,b,k,group:old.group};
        });
        const rowOf=name=>rows.find(x=>x.name===name);
        function onMap(list,w,h,crop=[250,250]){
            const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
            g.drawImage(img,crop[0],crop[1],w,h,0,0,w,h);
            for(const {faces,k,x=w/2,y=h*.62,heading=H} of list){
                const t=toCanvas(renderFaces(faces,{scale:k,pad:2,heading,shadow:true}));
                g.drawImage(t,Math.round(x-t.anchor.x),Math.round(y-t.anchor.y));
            }
            return c;
        }
        function sheet({title,note,cols,rows,colours}){
            const cw=cols.map((_,j)=>Math.max(120,...rows.map(r=>r.cells[j].width))+16);
            const rh=rows.map(r=>Math.max(56,...r.cells.map(c=>c.height))+14),LW=250,top=note?74:56;
            const cv=document.createElement('canvas');cv.width=LW+cw.reduce((a,b)=>a+b+8,0)+8;cv.height=top+rh.reduce((a,b)=>a+b+8,0)+8;
            const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#232429';g.fillRect(0,0,cv.width,cv.height);
            g.fillStyle='#e7dfcf';g.font='600 17px system-ui,sans-serif';g.fillText(title,14,26);
            if(note){g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';g.fillText(note,14,46)}
            let x=LW;cols.forEach((t,j)=>{g.fillStyle=colours[j];g.font='600 13px system-ui,sans-serif';g.fillText(t,x+2,top-8);x+=cw[j]+8});
            let y=top;
            rows.forEach((row,i)=>{
                g.fillStyle='#e7dfcf';g.font='600 13px system-ui,sans-serif';
                const words=row.label.split(' ');let line='',ly=y+18;
                for(const w of words){if(g.measureText(line+' '+w).width>LW-24){g.fillText(line,14,ly);ly+=17;line=w}else line=line?line+' '+w:w}
                g.fillText(line,14,ly);
                if(row.sub){g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';row.sub.split('\n').forEach((s,k)=>g.fillText(s,14,ly+17+k*15))}
                let cx=LW;
                row.cells.forEach((c,j)=>{g.fillStyle='#34363b';g.fillRect(cx,y,cw[j],rh[i]);g.drawImage(c,Math.round(cx+(cw[j]-c.width)/2),Math.round(y+(rh[i]-c.height)/2));cx+=cw[j]+8});
                y+=rh[i]+8;
            });
            return cv.toDataURL();
        }

        // ---- A: main vehicle showcase (MBT and heavy) ----
        const views=[['Three-quarter (game camera)',{}],['Top (nose right)',{view:'top'}],['Side (nose right)',{view:'side'}]];
        const showcase=['medium','heavy'].map(fn=>{
            const a=kg[fn]({}),b=vg[fn]({}),S=fn==='heavy'?5.5:6.5;
            return sheet({title:(fn==='medium'?'Main battle tank · Medium tracked tank':'Heavy tank · Heavy tracked tank')+' · same scale, camera and light',
                note:'Kestrel Corsair on the left, Veyran Dominion on the right. Untextured rows: every face flat black, shapes only.',
                cols:['Kestrel Compact','Veyran Directorate'],colours:[K,V],
                rows:[...views.map(([t,o])=>({label:t,cells:[render(a,{scale:S,...o}),render(b,{scale:S,...o})]})),
                    ...views.map(([t,o])=>({label:t+', untextured',cells:[render(black(a),{scale:S,castShadows:false,...o}),render(black(b),{scale:S,castShadows:false,...o})]}))]});
        });

        // ---- B: full roster ----
        const S0=x=>x.fn==='trooper'?7:3.4;
        const lineup=sheet({title:'Ground roster · Kestrel Compact against Veyran Directorate',note:'One row per ground unit in the roster, in-game names. Each row shares one scale. Gameplay columns use the on-map size the unit has today.',
            cols:['Kestrel','Veyran','Kestrel untextured','Veyran untextured','Kestrel gameplay','Veyran gameplay'],colours:[K,V,K,V,K,V],
            rows:rows.map(x=>({label:x.name,sub:x.group,cells:[render(x.a,{scale:S0(x)}),render(x.b,{scale:S0(x)}),
                render(black(x.a),{scale:S0(x),castShadows:false}),render(black(x.b),{scale:S0(x),castShadows:false}),
                onMap([{faces:x.a,k:x.k}],130,74),onMap([{faces:x.b,k:x.k}],130,74)]}))});
        const chassis=[['Standard Infantry','Trooper'],['Light tracked tank · Light turret, Standard gun','Light tank'],['Medium tracked tank · Medium turret, Standard gun','Medium tank'],
            ['Heavy tracked tank · Heavy turret, Heavy cannon','Heavy tank'],['Wheeled gun vehicle · Light turret, Standard gun','Wheeled gun vehicle'],['Lynx Scout · Light roof gun','Lynx Scout'],
            ['Marten Carrier · Infantry-support turret','Marten Carrier'],['Ridge towed artillery · Medium-range howitzer','Ridge towed'],['Bracken howitzer','Bracken'],['Cairn howitzer','Cairn']];
        const outlines=sheet({title:'Silhouettes · flat black, top and side, one per chassis',note:'Top view nose right; side view nose right. Every chassis differs in hull and drive, not only in turret.',
            cols:['Kestrel top','Veyran top','Kestrel side','Veyran side'],colours:[K,V,K,V],
            rows:chassis.map(([n,t])=>{const x=rowOf(n),s=x.fn==='trooper'?6:2.8;return {label:t,cells:[x.a,x.b,x.a,x.b].map((f,j)=>render(black(f),{scale:s,view:j<2?'top':'side',castShadows:false}))}})});
        // World scale: every chassis side by side with a trooper, true size.
        const W=2.4,worldRow=side=>chassis.map(([n,t])=>({canvas:render(side==='k'?rowOf(n).a:rowOf(n).b,{scale:W,view:'side'}),title:t}));
        const wk=board(worldRow('k'),{fill:'#2a2b2e',gap:14}),wv=board(worldRow('v'),{fill:'#2a2b2e',gap:14});
        const world=document.createElement('canvas');world.width=Math.max(wk.width,wv.width)+20;world.height=wk.height+wv.height+70;
        {const g=world.getContext('2d');g.fillStyle='#232429';g.fillRect(0,0,world.width,world.height);g.font='600 15px system-ui,sans-serif';
            g.fillStyle=K;g.fillText('Kestrel Compact · true size, side view (one model unit ≈ 0.25 m)',12,22);g.drawImage(wk,10,30);
            g.fillStyle=V;g.fillText('Veyran Directorate',12,wk.height+56);g.drawImage(wv,10,wk.height+62)}

        // ---- C: gameplay ----
        // Screen offset -> ground point in a unit's model space (inverse of the game camera at z=0).
        const toModel=(dx,dy,k,heading=H)=>{const c=Math.cos(heading),s=Math.sin(heading),X=dx/k,h=dy/(.48*k);return [X*c+h*s,-X*s+h*c,1.6]};
        // A formation: [row name, params override, screen x, screen y]. Kestrel deploys facing right, Veyran mirrored.
        const force=[
            ['Heavy tracked tank · Heavy turret, Heavy cannon',{},230,160],['Medium tracked tank · Medium turret, Standard gun',{},250,215],['Medium tracked tank · Medium turret, Standard gun',{},205,260],
            ['Light tracked tank · Light turret, Standard gun',{},285,300],['Light tracked tank · Secondary gun, Appliqué armor, Upgraded engine',null,250,335],
            ['Wheeled gun vehicle · Light turret, Standard gun',{},300,110],['Lynx Scout · Light roof gun',null,330,70],
            ['Marten Carrier · Infantry-support turret',null,150,215],['Marten Carrier · Light roof gun',null,120,300],
            ['Ridge towed artillery · Medium-range howitzer',null,70,120],['Bracken field gun',null,60,370],['Cairn howitzer',null,60,190],['Cairn Rocket Launcher',null,50,265],
            ...[['Standard Infantry',290,240],['Standard Infantry',300,252],['Infantry · Support weapon package',282,262],['Infantry · Compact SMG package',176,280],['Infantry · Grenade kit',188,292],
                ['Infantry · Protective gear',320,180],['Infantry · Engineer kit',330,192],['Infantry · Light field pack',312,198],['Standard Infantry',196,182],['Infantry · Light field pack',184,170]].map(([n,x,y])=>[n,null,x,y])
        ];
        const tgtK=[380,215];
        function battle(labels,sides=['k','v']){
            const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);
            const items=[];
            for(const side of sides)for(const [n,,sx,sy] of force){
                const x=rowOf(n),both=sides.length>1,px=side==='k'?(both?sx:sx+150):(both?img.width-sx:sx+150);
                items.push({side,faces:side==='k'?x.a:x.b,k:x.k,x:px,y:sy+(both?0:10),label:n.split(' · ')[0].replace(' tracked tank',' tank').replace(' (bare)',''),inf:x.fn==='trooper'});
            }
            items.sort((a,b)=>a.y-b.y);
            for(const it of items){const t=toCanvas(renderFaces(it.faces,{scale:it.k,pad:2,heading:it.side==='k'?H:Math.PI-H,shadow:true}));g.drawImage(t,Math.round(it.x-t.anchor.x),Math.round(it.y-t.anchor.y))}
            if(labels){g.font='600 10px system-ui,sans-serif';g.textBaseline='middle';
                for(const it of items){if(it.inf)continue;const w=g.measureText(it.label).width+8,x=Math.round(it.x-w/2),y=Math.round(it.y+10);
                    g.fillStyle=it.side==='k'?'rgba(142,74,60,.9)':'rgba(52,40,78,.9)';g.fillRect(x,y-7,w,14);g.fillStyle=it.side==='k'?'#f3e6dc':'#e4d9fb';g.fillText(it.label,x+4,y)}}
            return cv.toDataURL();
        }
        // Moving and firing: an armoured platoon with infantry advancing left to right at 2x gameplay zoom, every gun aimed
        // at a target ahead. Bolts are drawn from each real muzzle; Kestrel kicks up track dust, Veyran repulsors pulse.
        const Z=2,FR=24,clip=side=>{
            const unit=(n,p,x,y,fire)=>({n,p,x,y,fire});
            const plat=[unit('Medium tracked tank · Medium turret, Standard gun',{},250,190,0),unit('Light tracked tank · Light turret, Standard gun',{},180,270,6),
                unit('Heavy tracked tank · Heavy turret, Heavy cannon',{},120,140,12),
                ...[[300,250],[330,262],[290,272],[315,284]].map(([x,y],i)=>unit(i===2?'Infantry · Support weapon package':'Standard Infantry',null,x,y,3+i*5))];
            const tgt=[660,240];
            return Array.from({length:FR},(_,f)=>{
                const c=document.createElement('canvas');c.width=900;c.height=380;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
                g.drawImage(img,250,240,300,127,0,0,900,380);
                const dx=f*2.2*Z,list=[];
                for(const u of plat){
                    const x=rowOf(u.n),k=x.k*Z,ux=u.x+dx,uy=u.y,isInf=x.fn==='trooper';
                    const target=toModel(tgt[0]-ux,tgt[1]-uy,k);
                    const firing=!isInf&&(f-u.fire+FR)%FR<1;
                    const faces=isInf?(side==='k'?x.a:x.b):(side==='k'?kg:vg)[x.fn]({...x.params,target,firing});
                    list.push({faces,k,ux,uy,isInf,u,target,muzzles:faces.muzzles||[[4.5,.5,4.4]]});
                }
                // ground effects under the vehicles first
                for(const it of list){if(it.isInf)continue;
                    if(side==='k')for(let j=0;j<5;j++){const a=(f*3+j*7)%10;g.fillStyle=`rgba(196,182,150,${.55-a*.05})`;g.beginPath();g.arc(it.ux-it.k*14-a*6-j*4,it.uy+it.k*2+(j%2-.5)*it.k*6-a,3+a*1.8,0,7);g.fill()}
                    else{const p=.16+.1*Math.sin(f/FR*Math.PI*4);g.fillStyle=`rgba(190,228,255,${p})`;g.beginPath();g.ellipse(it.ux,it.uy+it.k*1.5,it.k*12,it.k*4.5,0,0,7);g.fill()}
                }
                list.sort((a,b)=>a.uy-b.uy);
                for(const it of list){const t=toCanvas(renderFaces(it.faces,{scale:it.k,pad:2,heading:H,shadow:true}));g.drawImage(t,Math.round(it.ux-t.anchor.x+(it.isInf?0:0)),Math.round(it.uy-t.anchor.y-(it.isInf&&f%6<3?1:0)))}
                // target
                {const t=toCanvas(renderFaces(groundTarget(),{scale:rowOf('Medium tracked tank · Medium turret, Standard gun').k*Z,pad:2,heading:H,shadow:true}));g.drawImage(t,Math.round(tgt[0]-t.anchor.x),Math.round(tgt[1]-t.anchor.y))}
                // bolts
                const [c1,c2]=side==='k'?['#ff4a36','#ffd6cc']:['#5dff74','#e0ffe3'];
                for(const it of list){
                    const age=(f-it.u.fire+FR)%FR;if(age>3)continue;
                    for(const mz of it.muzzles){
                        const o=projectOffset(mz,H,it.k),sx=it.ux+o.x,sy=it.uy+o.y,u0=age/4,u1=(age+1)/4;
                        const ex=tgt[0],ey=tgt[1]-10,L=(a,b,u)=>a+(b-a)*u;
                        for(const [col,w] of [[c1,it.isInf?2:4],[c2,it.isInf?1:1.6]]){g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(L(sx,ex,u0),L(sy,ey,u0));g.lineTo(L(sx,ex,u1),L(sy,ey,u1));g.stroke()}
                        if(age===3){g.fillStyle=c2;g.beginPath();g.arc(ex+((it.u.fire*7)%9-4),ey+((it.u.fire*5)%7-3),6,0,7);g.fill();g.fillStyle=c1;g.beginPath();g.arc(ex,ey,10,0,7);g.globalAlpha=.4;g.fill();g.globalAlpha=1}
                    }
                }
                g.fillStyle='rgba(20,21,24,.78)';g.fillRect(0,0,900,30);g.fillStyle=side==='k'?K:V;g.font='600 15px system-ui,sans-serif';
                g.fillText(side==='k'?'Kestrel Compact · heavy, medium and light tanks with a rifle squad, advancing and firing':'Veyran Directorate · heavy, medium and light tanks with a rifle squad, advancing and firing',12,20);
                g.fillStyle='#a49e92';g.font='12px system-ui,sans-serif';g.fillText('2× gameplay zoom',790,20);
                return c.toDataURL();
            });
        };
        // Editable geometry for Blender: one model per chassis and fitting.
        const exportList={};
        for(const x of rows){const slug=x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');exportList['kestrel-'+slug]=x.a;exportList['veyran-'+slug]=x.b}
        const names={};for(const [pre,pal] of [['k_',KS],['v_',VS]])for(const [t,c] of Object.entries(pal))names[c]??=pre+t;
        return {showcaseMBT:showcase[0],showcaseHeavy:showcase[1],lineup,outlines,world:world.toDataURL(),
            battle:battle(false),battleLabelled:battle(true),kestrelForce:battle(true,['k']),veyranForce:battle(true,['v']),
            clipK:clip('k'),clipV:clip('v'),
            scales:Object.fromEntries(rows.map(x=>[x.name,+x.k.toFixed(3)])),
            exportList:Object.fromEntries(Object.entries(exportList).map(([n,f])=>[n,f.map(x=>({v:x.vertices,c:x.color}))])),names};
    },[scales,bg]);
    if(errors.length)console.error(errors.join('\n'));
    for(const [k,f] of [['showcaseMBT','showcase-mbt.png'],['showcaseHeavy','showcase-heavy.png'],['lineup','ground-lineup.png'],['outlines','ground-outlines.png'],['world','ground-world-scale.png'],
        ['battle','battlefield.png'],['battleLabelled','battlefield-labelled.png'],['kestrelForce','kestrel-force.png'],['veyranForce','veyran-force.png']])save(out(f),r[k]);
    fs.writeFileSync(out('scales.json'),JSON.stringify(r.scales,null,1));
    for(const [side,frames] of [['kestrel',r.clipK],['veyran',r.clipV]]){
        const dir=fs.mkdtempSync(resolve(os.tmpdir(),'groundclip-'));
        frames.forEach((u,i)=>save(resolve(dir,`f${String(i).padStart(2,'0')}.png`),u));
        save(out(`advance-${side}-frame.png`),frames[2]);
        execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','12','-i',resolve(dir,'f%02d.png'),'-vf','split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none','-loop','0',out(`advance-${side}.gif`)]);
        execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','12','-i',resolve(dir,'f%02d.png'),'-c:v','libvpx-vp9','-pix_fmt','yuv420p','-crf','28','-b:v','0',out(`advance-${side}.webm`)]);
        fs.rmSync(dir,{recursive:true});
    }
    // OBJ + MTL per model (File > Import > Wavefront in Blender, default axes), plus ground.blend via make-blend.py.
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
    await browser.close();
    console.log('ok',Object.keys(r.exportList).length,'models');
})();
