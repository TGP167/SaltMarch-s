// Renders the ribbed-hull concept previews: node concept/hover/render-gunship.cjs
// (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM). Reads the game only for the map photo and road positions.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const CLIP={x:330,y:220,width:760,height:440};
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    // Map photo and the junction/road geometry in the photo's pixels.
    const game=await browser.newPage({viewport:{width:1430,height:860}});
    await game.clock.install();
    await game.goto(pathToFileURL(resolve(here,'../../index.html')).href);
    await game.evaluate(()=>{state.units=[];state.assets=[];render()});
    await game.addStyleTag({content:'.topright,footer,#territoryLegend,#resourceStrip,#selectionPanel,#theatreUnits,#theatreAssets,[data-tag-id],.formation-tag,#positionDots,.city-name{display:none!important}'});
    await game.clock.runFor(300);
    await game.screenshot({path:out('map-background.png'),clip:CLIP});
    const scene=await game.evaluate(clip=>{
        const ctm=el('map').getScreenCTM(),scr=pt=>{const q=new DOMPoint(pt.x,pt.y).matrixTransform(ctm);return {x:q.x-clip.x,y:q.y-clip.y}};
        const junction=scr(provinces[45]);
        // Points along a road leaving the junction, with the road's direction there.
        const along=(to,f)=>{
            const road=routeBetween(45,to),pts=(road.a===45?road.pts:[...road.pts].reverse()).map(scr);
            const i=Math.min(pts.length-2,Math.floor(f*(pts.length-1))),a=pts[i],b=pts[i+1];
            return {at:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},dir:{x:b.x-a.x,y:b.y-a.y}};
        };
        return {junction,marker:{x:junction.x-95,y:junction.y+62},ground:[{name:'ribTank',...along(46,.8)},{name:'ribCarrier',...along(44,.55)}]};
    },CLIP);
    fs.writeFileSync(out('scene.json'),JSON.stringify(scene,null,1));
    await game.close();
    const bg='data:image/png;base64,'+fs.readFileSync(out('map-background.png')).toString('base64');

    const page=await browser.newPage({viewport:{width:1600,height:1000}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'render.html')).href);
    const images=await page.evaluate(async ([bg,scene])=>{
        const img=new Image();img.src=bg;await img.decode();
        const blank=()=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;return c};
        const closeup=renderToCanvas('gunship',{scale:11,shadow:false},{target:[14,160,0]});
        const tank=renderToCanvas('ribTank',{scale:9,shadow:false}),carrier=renderToCanvas('ribCarrier',{scale:9,shadow:false});
        const lineup=blank();mapLineup(lineup,img,scene);
        // Key frames of the clip: approach, guns turning, firing.
        const clip=blank(),{frame,stop}=attackClip(clip,img,scene);stop();
        const frames=[1.2,4.1,5.0,7.3].map(t=>{frame(t);return clip.toDataURL()});
        return {closeup:closeup.toDataURL(),tank:tank.toDataURL(),carrier:carrier.toDataURL(),lineup:lineup.toDataURL(),frames};
    },[bg,scene]);
    const save=(name,url)=>fs.writeFileSync(out(name),Buffer.from(url.split(',')[1],'base64'));
    save('gunship-closeup.png',images.closeup);save('rib-tank-closeup.png',images.tank);save('rib-carrier-closeup.png',images.carrier);
    save('ribbed-map-lineup.png',images.lineup);
    images.frames.forEach((f,i)=>save('clip-frame-'+(i+1)+'.png',f));
    await page.close();

    // The clip itself: frames rendered at fixed 24 fps steps, then encoded by ffmpeg (WebM and GIF).
    const frameDir=out('frames-tmp');fs.rmSync(frameDir,{recursive:true,force:true});fs.mkdirSync(frameDir);
    const clipPage=await browser.newPage();
    await clipPage.goto(pathToFileURL(resolve(here,'render.html')).href);
    const count=await clipPage.evaluate(async ([bg,scene])=>{
        const img=new Image();img.src=bg;await img.decode();
        window.clipCanvas=document.createElement('canvas');clipCanvas.width=img.width;clipCanvas.height=img.height;
        window.clip=attackClip(clipCanvas,img,scene);clip.stop();
        return Math.round(clip.duration*24);
    },[bg,scene]);
    for(let i=0;i<count;i++){
        const url=await clipPage.evaluate(i=>{clip.frame(i/24);return clipCanvas.toDataURL()},i);
        fs.writeFileSync(resolve(frameDir,String(i).padStart(4,'0')+'.png'),Buffer.from(url.split(',')[1],'base64'));
    }
    const {execFileSync}=require('node:child_process');
    execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','24','-i',resolve(frameDir,'%04d.png'),'-vf','scale=iw*2:ih*2:flags=neighbor','-c:v','libvpx-vp9','-b:v','0','-crf','20','-pix_fmt','yuv420p',out('gunship-attack.webm')]);
    execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','24','-i',resolve(frameDir,'%04d.png'),'-vf','fps=12,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none','-loop','0',out('gunship-attack.gif')]);
    fs.rmSync(frameDir,{recursive:true,force:true});
    if(errors.length)console.log(errors);
    await browser.close();
})();
