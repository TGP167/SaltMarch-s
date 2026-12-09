// Concept models -> Blender: node concept-art/blender/export-obj.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM).
// Writes .obj + .mtl files here. Open in Blender with File > Import > Wavefront (.obj), default axis settings.
// One-way: the renders still come from the JS models, so edits in Blender do not reach the previews.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname);
const units={
    'kestrel-medium-tank':"kestrel.tank({base:'medium',turret:'mediumTurret',gun:'standard'})",
    'directorate-medium-tank':"veyran.tank({base:'medium',turret:'mediumTurret',gun:'standard'})",
    'directorate-medium-tank-lance':"veyran.tank({base:'medium',turret:'mediumTurret',gun:'standard',lance:true})",
};
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'../veyran/veyran.html')).href);
    for(const [name,expr] of Object.entries(units)){
        const {faces,names}=await page.evaluate(expr=>{
            const names={};
            for(const [pre,pal] of [['k_',FLEET],['v_',VEYRAN]])for(const [t,c] of Object.entries(pal))if(typeof c==='string')names[c]??=pre+t;
            return {faces:eval(expr).map(f=>({v:f.vertices,c:f.color})),names};
        },expr);
        const mats=new Map(),obj=[`mtllib ${name}.mtl`,`o ${name}`];let n=0,cur;
        for(const f of faces){
            const c=f.c,mat=names[c]??('c_'+c.replace(/[^0-9a-f]/gi,''));
            mats.set(mat,c);
            for(const [x,y,z] of f.v)obj.push(`v ${x.toFixed(4)} ${z.toFixed(4)} ${(-y).toFixed(4)}`);   // Y-up for the importer's defaults
            if(mat!==cur)obj.push(`usemtl ${mat}`),cur=mat;
            obj.push('f '+f.v.map((_,i)=>n+i+1).join(' '));n+=f.v.length;
        }
        const mtl=[...mats].map(([m,c])=>{
            const hex=c.replace('!',''),rgb=[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(' ');
            return `newmtl ${m}\nKd ${rgb}\n`+(c.startsWith('!')?`Ke ${rgb}\n`:'');
        });
        fs.writeFileSync(resolve(here,name+'.obj'),obj.join('\n')+'\n');
        fs.writeFileSync(resolve(here,name+'.mtl'),mtl.join('\n'));
        console.log(name,faces.length,'faces,',mats.size,'materials');
    }
    console.log(errors.length?errors:'ok');
    await browser.close();
})();
