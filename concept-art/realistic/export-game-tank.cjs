// Exports the live game's light tank with the secondary gun (models.js miniature(), player side, unchanged) as a
// Z-up OBJ for render.py, plus the game's own pixel render of it for comparison. Reads the game code, changes nothing.
// node concept-art/realistic/export-game-tank.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM).
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);const {pathToFileURL}=require('node:url');const {resolve}=require('node:path');const fs=require('node:fs');
const reshape=process.argv.includes('--reshape'),skirts=reshape||process.argv.includes('--skirts');
const tag=reshape?'game-tank-reshaped':skirts?'game-tank-skirts':'game-tank';
// --reshape: the game's own tank code with only two numbers changed, applied to a copy in the page (models.js on disk is
// untouched): the light tank's track height 4.6 -> 3.0 (road wheels and sprocket shrink with it, as the code derives
// them from the height), and everything above the running gear lowered by the same 1.6 so the hull sits on the tracks.
const TRACK=3.0,DROP=4.6-TRACK;
const here=resolve(__dirname),design={base:'light',turret:'lightTurret',gun:'standard',kit:'secondary'};
(async()=>{
    const b=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    if(reshape){
        await p.goto(pathToFileURL(resolve(here,'game-base.html')).href);
        let src=fs.readFileSync(resolve(here,'../../models.js'),'utf8');
        const call='trackedRunningGear(heavy?',end='{halfLength:10,spacing:3.98,width:2.05,height:4.6});';
        if(!src.includes(call)||!src.includes(end))throw new Error('models.js changed: running-gear call not found');
        src=src.replace(call,'const __rg0=faces.length;'+call).replace(end,`{halfLength:10,spacing:3.98,width:2.05,height:${TRACK}});globalThis.__rg=[__rg0,faces.length];`);
        await p.addScriptTag({content:src});await p.addScriptTag({path:resolve(here,'../../doctrine.js')});
    }else await p.goto(pathToFileURL(resolve(here,'game.html')).href);
    const r=await p.evaluate(([d,skirts,reshape,DROP])=>{
        let faces=miniature('tank',0,0,d,{});
        if(reshape){const [a,b]=globalThis.__rg;faces=faces.map((f,i)=>i>=a&&i<b?f:{vertices:f.vertices.map(([x,y,z])=>[x,y,z-DROP]),color:f.color})}
        // Concept option only (not in the game): Abrams-style side skirts. Five bolted olive panels per side hang over
        // the upper track, so only the lower run of track shows; a lip along the top, the front panel tapered.
        if(skirts&&!reshape){const m=fleetBuilder();
            // Flush with the fender (y 5.26), hanging only to about wheel-hub height; the front panel sweeps up like an
            // Abrams skirt. Thin plates with fine seams and a few bolt heads, no lip, so it reads as part of the hull.
            const Y=5.24,top=4.95,bot=2.55;
            for(const s of [-1,1]){
                const segs=[[-9.6,-5.6],[-5.55,-1.55],[-1.5,2.5],[2.55,6.55]];
                for(const [x0,x1] of segs){m.sidePlate([[x0,bot],[x1,bot],[x1,top],[x0,top]],s*Y,s*.2,'#687461');
                    for(const x of [x0+.35,x1-.35])m.box(x,s*(Y+.2),top-.45,.16,.06,.16,'#56605e',.02)}
                m.sidePlate([[6.6,bot],[8.2,bot],[10.4,3.9],[10.4,top],[6.6,top]],s*Y,s*.2,'#687461');
                m.sidePlate([[-9.6,bot-.02],[8.2,bot-.02],[8.2,bot+.14],[-9.6,bot+.14]],s*(Y+.2),s*.02,'#4f594c');   // shaded lower edge
            }
            faces.push(...m.faces);
        }
        if(reshape){const m=fleetBuilder(),Y=5.27,top=3.55,bot=1.62,g='#687461';
            // The fender's outer edge continues straight down as the skirt: same plane, same paint, thin seams only.
            for(const s of [-1,1]){
                for(const [x0,x1] of [[-9.7,-5.62],[-5.58,-1.5],[-1.46,2.62],[2.66,6.74]]){m.sidePlate([[x0,bot],[x1,bot],[x1,top],[x0,top]],s*(Y-.02),s*.12,g);
                    for(const x of [x0+.3,x1-.3])m.box(x,s*(Y+.1),top-.42,.14,.05,.14,'#56605e',.02)}
                m.sidePlate([[6.78,bot],[8.3,bot],[10.2,2.75],[10.2,top],[6.78,top]],s*(Y-.02),s*.12,g);
                m.sidePlate([[-9.7,bot],[8.3,bot],[8.3,bot+.12],[-9.7,bot+.12]],s*(Y+.1),s*.02,'#4f594c');
            }
            faces.push(...m.faces);
        }
        const size=modelRasterSize('tank'),px=rasterModel('tank',0,.58,0,d,{});
        const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').putImageData(new ImageData(px,size,size),0,0);
        return {faces:faces.map(f=>({v:f.vertices,c:f.color})),sprite:c.toDataURL(),size};
    },[design,skirts,reshape,DROP]);
    if(errs.length)throw new Error(errs.join('\n'));
    const mats=new Map(),obj=['mtllib '+tag+'.mtl','o game_light_tank_secondary'];let n=0,cur;
    for(const f of r.faces){const m='c'+f.c.slice(1);mats.set(m,f.c);
        for(const [x,y,z] of f.v)obj.push(`v ${x.toFixed(4)} ${(-y).toFixed(4)} ${z.toFixed(4)}`);   // y flips: model space is left-handed
        if(m!==cur)obj.push('usemtl '+m),cur=m;obj.push('f '+f.v.map((_,i)=>n+f.v.length-i).join(' '));n+=f.v.length}
    fs.writeFileSync(resolve(here,tag+'.obj'),obj.join('\n')+'\n');
    fs.writeFileSync(resolve(here,tag+'.mtl'),[...mats].map(([m,c])=>{const rgb=[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(4)).join(' ');return `newmtl ${m}\nKd ${rgb}\n`}).join('\n'));
    fs.mkdirSync(resolve(here,'previews'),{recursive:true});
    if(!skirts&&!reshape)fs.writeFileSync(resolve(here,'previews','game-sprite.png'),Buffer.from(r.sprite.split(',')[1],'base64'));
    await b.close();console.log('faces',r.faces.length,'sprite',r.size,[...mats.keys()].join(' '));
})();
