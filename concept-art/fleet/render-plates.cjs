// Before-and-after boards for the armour-plate pass: node concept-art/fleet/render-plates.cjs
// "Before" is the frozen first pass (units-v1.js); both sides use the same renderer, palette, light, angle and scale.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(name,url)=>fs.writeFileSync(out(name),Buffer.from(url.split(',')[1],'base64'));
(async()=>{
    const browser=await browser_();
    async function browser_(){return chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM})}
    const target=[12,110,0];
    const v1=await browser.newPage();
    await v1.goto(pathToFileURL(resolve(here,'fleet-v1.html')).href);
    const before=await v1.evaluate(t=>({gunship:fleetModels.gunship({target:t}),tank:fleetModels.tank(),carrier:fleetModels.carrier()}),target);
    await v1.close();
    const scene=JSON.parse(fs.readFileSync(out('scene.json'),'utf8'));
    scene.ground=scene.ground.map(g=>({...g,name:{ribTank:'tank',ribCarrier:'carrier'}[g.name]||g.name}));
    const bg='data:image/png;base64,'+fs.readFileSync(out('map-background.png')).toString('base64');
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'fleet.html')).href);
    const images=await page.evaluate(async ([before,target,bg,scene])=>{
        const views=[['three-quarter',{}],['top',{view:'top'}],['side',{view:'side'}]];
        const boards={};
        for(const [name,scale] of [['gunship',8],['tank',11],['carrier',9]]){
            const params=name==='gunship'?{target}:{};
            const rows=[['three-quarter',{}],['rear three-quarter',{heading:Math.PI+.58}]].map(([label,o])=>board([
                {canvas:toCanvas(renderFaces(before[name],{scale,shadow:false,...o})),title:'Before · '+label},
                {canvas:renderUnit(name,{scale,shadow:false,...o},params),title:'After · '+label}]));
            const c=document.createElement('canvas');c.width=Math.max(...rows.map(r=>r.width));c.height=rows.reduce((n,r)=>n+r.height,0);
            const x=c.getContext('2d');x.fillStyle='#3a3c38';x.fillRect(0,0,c.width,c.height);let y=0;for(const r of rows){x.drawImage(r,0,y);y+=r.height}
            boards[name]=c.toDataURL();
        }
        const img=new Image();img.src=bg;await img.decode();
        const lineup=document.createElement('canvas');lineup.width=img.width;lineup.height=img.height;mapLineup(lineup,img,scene);
        return {boards,lineup:lineup.toDataURL()};
    },[before,target,bg,scene]);
    for(const [name,url] of Object.entries(images.boards))save('plates-before-after-'+name+'.png',url);
    save('plates-map-lineup.png',images.lineup);
    if(errors.length)console.log(errors);
    await browser.close();
})();
