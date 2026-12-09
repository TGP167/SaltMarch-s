// Induction lance, tank study: node concept-art/veyran/render-lance.cjs. The Kestrel medium tank, the reviewed
// Directorate medium tank, and the same Directorate tank with the induction lance (idle, and at the firing flash),
// at one angle, light and scale: a close-up row and a gameplay-zoom row on the map's own terrain.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'veyran.html')).href);
    const bg='data:image/png;base64,'+fs.readFileSync(resolve(here,'../fleet/previews/map-background.png')).toString('base64');
    const k=JSON.parse(fs.readFileSync(resolve(here,'../kestrel/previews/scales.json'),'utf8')).find(r=>r[0].startsWith('Medium tracked tank'))[1];
    const url=await page.evaluate(async ([bg,k])=>{
        const img=new Image();img.src=bg;await img.decode();
        const H=.58,CLOSE=6;
        const tank={base:'medium',turret:'mediumTurret',gun:'standard'};
        const units=[['Kestrel · medium tank',kestrel.tank(tank)],['Directorate · reviewed',veyran.tank(tank)],
            ['Directorate · lance, idle',veyran.tank({...tank,lance:true})],['Directorate · lance, firing',veyran.tank({...tank,lance:true,firing:true})]];
        const close=units.map(([t,f])=>toCanvas(renderFaces(f,{scale:k*CLOSE,heading:H,shadow:false,pad:6})));
        const play=units.map(([t,f])=>toCanvas(renderFaces(f,{scale:k,heading:H,pad:2})));
        const cellW=Math.max(...close.map(c=>c.width))+30,cellH=Math.max(...close.map(c=>c.height))+30,playH=110,W=cellW*4+50,Hh=70+cellH+40+playH+50;
        const cv=document.createElement('canvas');cv.width=W;cv.height=Hh;const g=cv.getContext('2d');g.imageSmoothingEnabled=false;
        g.fillStyle='#232429';g.fillRect(0,0,W,Hh);
        g.font='600 15px system-ui,sans-serif';
        units.forEach(([t],i)=>{const x=10+i*(cellW+10);g.fillStyle=i===0?'#d79a7e':'#9fd3e6';g.fillText(t,x,34)});
        g.fillStyle='#a49e92';g.font='13px system-ui,sans-serif';g.fillText('Close-up · '+CLOSE+'x gameplay scale',10,56);
        close.forEach((c,i)=>{const x=10+i*(cellW+10);g.fillStyle='#34363b';g.fillRect(x,64,cellW,cellH);g.drawImage(c,Math.round(x+(cellW-c.width)/2),Math.round(64+(cellH-c.height)/2))});
        const py=64+cellH+40;g.fillStyle='#a49e92';g.fillText('Actual gameplay zoom, on the map terrain',10,py-10);
        play.forEach((c,i)=>{const x=10+i*(cellW+10);g.drawImage(img,250,290,cellW,playH,x,py,cellW,playH);g.drawImage(c,Math.round(x+cellW/2-c.anchor.x),Math.round(py+playH*.62-c.anchor.y))});
        return cv.toDataURL();
    },[bg,k]);
    fs.writeFileSync(out('lance-tank-study.png'),Buffer.from(url.split(',')[1],'base64'));
    console.log(errors.length?errors:'ok');
    await browser.close();
})();
