// Renders the concept previews: node concept/hover/render.cjs (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM).
// Reads the game only to photograph an empty stretch of map for the mock gameplay view; writes nothing outside here.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    // 1. A clean map background at normal zoom, from the game with units, labels and HUD hidden.
    const game=await browser.newPage({viewport:{width:1430,height:860}});
    await game.clock.install();
    await game.goto(pathToFileURL(resolve(here,'../../index.html')).href);
    await game.evaluate(()=>{state.units=[];state.assets=[];render()});
    await game.addStyleTag({content:'.topright,footer,#territoryLegend,#resourceStrip,#selectionPanel,#theatreUnits,#theatreAssets,[data-tag-id],.formation-tag,#positionDots,.city-name{display:none!important}'});
    await game.clock.runFor(300);
    const box={x:330,y:220,width:760,height:440};
    await game.screenshot({path:out('map-background.png'),clip:box});
    await game.close();

    const page=await browser.newPage({viewport:{width:2200,height:1400}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'render.html')).href);
    const bg=require('node:fs').readFileSync(out('map-background.png')).toString('base64');
    const images=await page.evaluate(async bg=>{
        const shot=(canvas)=>canvas.toDataURL('image/png');
        const sheet=(w,h,fill)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=fill;x.fillRect(0,0,w,h);x.imageSmoothingEnabled=false;return [c,x]};
        // Lineup: one scale, the in-game three-quarter angle, everyone standing on one ground line.
        const names=['trooper','scout','tankSkirted','tankCorners','carrier','bomber'];
        const sprites=names.map(n=>renderToCanvas(n,{scale:5}));
        const gap=36,width=sprites.reduce((n,c)=>n+c.width,0)+gap*(sprites.length+1),base=Math.max(...sprites.map(c=>c.anchor.y))+30;
        const [line,lx]=sheet(width,base+Math.max(...sprites.map(c=>c.height-c.anchor.y))+30,'#748b5a');
        lx.fillStyle='#6a8052';lx.fillRect(0,base-6,width,line.height);
        let x=gap;for(const c of sprites){lx.drawImage(c,x,base-c.anchor.y);x+=c.width+gap}
        // Tank comparison: the two lift layouts side by side, larger, same paint and light.
        const tanks=['tankSkirted','tankCorners'].map(n=>renderToCanvas(n,{scale:9}));
        const side=['tankSkirted','tankCorners'].map(n=>renderToCanvas(n,{scale:9,heading:0}));
        const tw=Math.max(...tanks.map(c=>c.width),...side.map(c=>c.width));
        const [cmp,cx]=sheet(tw*2+90,tanks[0].height+side[0].height+90,'#748b5a');
        tanks.forEach((c,i)=>cx.drawImage(c,30+i*(tw+30),20));
        side.forEach((c,i)=>cx.drawImage(c,30+i*(tw+30),tanks[0].height+50));
        // Mock gameplay view: the game's map at normal zoom, sprites at the game's unit scale, no labels.
        const img=new Image();img.src='data:image/png;base64,'+bg;await img.decode();
        const [map,mx]=sheet(img.width,img.height,'#000');mx.drawImage(img,0,0);
        const k=2.3,place=(name,x,y,heading)=>{const c=renderToCanvas(name,{scale:k,heading,pad:2});mx.drawImage(c,Math.round(x-c.anchor.x),Math.round(y-c.anchor.y))};
        place('carrier',150,250,.58);
        place('tankSkirted',300,205,.9);
        place('tankCorners',345,300,.3);
        place('scout',520,170,1.2);
        for(const [x,y] of [[200,330],[214,338],[228,330]])place('trooper',x,y,.58);
        place('bomber',560,330,.58);
        return {lineup:shot(line),compare:shot(cmp),map:shot(map)};
    },bg);
    const fs=require('node:fs');
    for(const [name,url] of Object.entries(images))fs.writeFileSync(out(name+'.png'),Buffer.from(url.split(',')[1],'base64'));
    if(errors.length)console.log(errors);
    await browser.close();
})();
