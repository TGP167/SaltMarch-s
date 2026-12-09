// Exports the concept light-tank redesign (light-tank.js) as a Z-up OBJ for render.py. Concept only.
// node concept-art/realistic/export-concept-tank.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM).
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);const {pathToFileURL}=require('node:url');const {resolve}=require('node:path');const fs=require('node:fs');
// Optional: --l1 exports the Leopard-1-layout version (light-tank-l1.js) instead of the first redesign.
// --variant=mineClear|thermobaric (with --l1) exports the role conversions as l1-mineClear / l1-thermobaric.
const variant=(process.argv.find(a=>a.startsWith('--variant='))||'').slice(10)||'tank';
const l1=process.argv.includes('--l1'),here=resolve(__dirname),tag=l1?(variant==='tank'?'l1-tank':'l1-'+variant):'concept-tank',file=l1?'light-tank-l1.js':'light-tank.js',fn=l1?'leopardLightTank':'conceptLightTank';
(async()=>{
    const b=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(pathToFileURL(resolve(here,'game.html')).href);if(l1)await p.addScriptTag({path:resolve(here,'../../armour-models.js')});   // the game's light chassis family
    await p.addScriptTag({path:resolve(here,file)});
    const faces=await p.evaluate(({fn,variant})=>window[fn]({variant}).map(f=>({v:f.vertices,c:f.color})),{fn,variant});
    if(errs.length)throw new Error(errs.join('\n'));
    const mats=new Map(),obj=[`mtllib ${tag}.mtl`,'o '+tag.replace(/-/g,'_')];let n=0,cur;
    for(const f of faces){const m='c'+f.c.slice(1);mats.set(m,f.c);
        for(const [x,y,z] of f.v)obj.push(`v ${x.toFixed(4)} ${(-y).toFixed(4)} ${z.toFixed(4)}`);   // y flips: model space is left-handed
        if(m!==cur)obj.push('usemtl '+m),cur=m;obj.push('f '+f.v.map((_,i)=>n+f.v.length-i).join(' '));n+=f.v.length}
    fs.writeFileSync(resolve(here,tag+'.obj'),obj.join('\n')+'\n');
    fs.writeFileSync(resolve(here,tag+'.mtl'),[...mats].map(([m,c])=>{const rgb=[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(4)).join(' ');return `newmtl ${m}\nKd ${rgb}\n`}).join('\n'));
    await b.close();console.log('faces',faces.length);
})();
