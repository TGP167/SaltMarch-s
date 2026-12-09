// Exports the Kestrel concept light tank with the secondary gun (roster row "Light tracked tank · Secondary gun,
// Appliqué armor, Upgraded engine") as a Z-up OBJ for render.py, plus the same tank in our pixel renderer for comparison.
// node concept-art/realistic/export-tank.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM). Writes only into this folder.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);const {pathToFileURL}=require('node:url');const {resolve}=require('node:path');const fs=require('node:fs');
const here=resolve(__dirname);
(async()=>{
    const b=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});const p=await b.newPage();
    await p.goto(pathToFileURL(resolve(here,'../ground-saga/ground.html')).href);
    const r=await p.evaluate(()=>{
        const faces=kestrel.tank({base:'light',turret:'lightTurret',gun:'standard',kit:'secondary',armor:'armor',engine:'engine'});
        const pix=s=>toCanvas(renderFaces(faces,{scale:s,pad:2,heading:.58,shadow:true})).toDataURL();
        const names=Object.fromEntries(Object.entries(FLEET).map(([k,c])=>[c,k]));
        return {faces:faces.map(f=>({v:f.vertices,c:f.color})),names,game:pix(2),big:pix(8)};
    });
    // Model space is x forward, y starboard, z up (left-handed); Blender is right-handed Z-up, so y flips.
    const mats=new Map(),obj=['mtllib tank.mtl','o kestrel_light_secondary'];let n=0,cur;
    for(const f of r.faces){const m=r.names[f.c]||'c'+f.c.replace(/\W/g,'');mats.set(m,f.c);
        for(const [x,y,z] of f.v)obj.push(`v ${x.toFixed(4)} ${(-y).toFixed(4)} ${z.toFixed(4)}`);
        if(m!==cur)obj.push('usemtl '+m),cur=m;obj.push('f '+f.v.map((_,i)=>n+f.v.length-i).join(' '));n+=f.v.length}
    fs.writeFileSync(resolve(here,'tank.obj'),obj.join('\n')+'\n');
    fs.writeFileSync(resolve(here,'tank.mtl'),[...mats].map(([m,c])=>{const h=c.replace('!',''),rgb=[1,3,5].map(i=>(parseInt(h.slice(i,i+2),16)/255).toFixed(4)).join(' ');return `newmtl ${m}\nKd ${rgb}\n`+(c[0]==='!'?`Ke ${rgb}\n`:'')}).join('\n'));
    fs.mkdirSync(resolve(here,'previews'),{recursive:true});
    for(const k of ['game','big'])fs.writeFileSync(resolve(here,'previews',`pixel-${k}.png`),Buffer.from(r[k].split(',')[1],'base64'));
    await b.close();console.log('faces',r.faces.length,[...mats.keys()].join(' '));
})();
