// Renders the Industrial Fleet Armor previews into previews/: node concept-art/fleet/render.cjs
// (needs SALTMARCH_PLAYWRIGHT and SALTMARCH_CHROMIUM, plus ffmpeg for the clip). Reads, never writes, the game and
// the earlier concept (for the old gunship). previews/map-background.png and scene.json come from concept/hover.
const {chromium}=require(process.env.SALTMARCH_PLAYWRIGHT);
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const here=resolve(__dirname),out=f=>resolve(here,'previews',f);
const save=(name,url)=>fs.writeFileSync(out(name),Buffer.from(url.split(',')[1],'base64'));
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.SALTMARCH_CHROMIUM});
    // The previous gunship's geometry, exported from the earlier concept so both render with one camera.
    const old=await browser.newPage();
    await old.goto(pathToFileURL(resolve(here,'../../concept/hover/render.html')).href);
    const oldFaces=await old.evaluate(()=>conceptModels.gunship({target:[6,40,0]}));
    await old.close();
    const scene=JSON.parse(fs.readFileSync(out('scene.json'),'utf8'));
    scene.ground=scene.ground.map(g=>({...g,name:{ribTank:'tank',ribCarrier:'carrier'}[g.name]||g.name}));
    const bg='data:image/png;base64,'+fs.readFileSync(out('map-background.png')).toString('base64');

    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(here,'fleet.html')).href);
    const images=await page.evaluate(async ([bg,scene,oldFaces])=>{
        const img=new Image();img.src=bg;await img.decode();
        const blank=()=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;return c};
        const target=[12,110,0];
        const pair=(options,title)=>board([
            {canvas:toCanvas(renderFaces(oldFaces,{shadow:false,...options})),title:'Previous gunship · '+title},
            {canvas:renderUnit('gunship',{shadow:false,...options},{target}),title:'New gunship · '+title}]);
        const rows=[pair({scale:6},'three-quarter'),pair({scale:6,view:'top'},'top (nose right)'),pair({scale:6,view:'side'},'side (nose right)')];
        const compare=document.createElement('canvas');compare.width=Math.max(...rows.map(r=>r.width));compare.height=rows.reduce((n,r)=>n+r.height,0);
        let y=0;const cx=compare.getContext('2d');cx.fillStyle='#3a3c38';cx.fillRect(0,0,compare.width,compare.height);for(const r of rows){cx.drawImage(r,0,y);y+=r.height}
        const lineup=blank();mapLineup(lineup,img,scene);
        const clip=blank(),{frame,stop}=attackClip(clip,img,scene);stop();
        const frames=[1.2,4.1,5,7.3].map(t=>{frame(t);return clip.toDataURL()});
        return {
            closeup:renderUnit('gunship',{scale:12,shadow:false},{target}).toDataURL(),
            tank:renderUnit('tank',{scale:9,shadow:false}).toDataURL(),
            carrier:renderUnit('carrier',{scale:9,shadow:false}).toDataURL(),
            compare:compare.toDataURL(),lineup:lineup.toDataURL(),frames,
            style:labelled().map(c=>c.toDataURL())
        };
    },[bg,scene,oldFaces]);
    save('gunship-closeup.png',images.closeup);save('tank-closeup.png',images.tank);save('carrier-closeup.png',images.carrier);
    save('old-vs-new.png',images.compare);save('map-lineup.png',images.lineup);
    images.frames.forEach((f,i)=>save('clip-frame-'+(i+1)+'.png',f));
    ['front','rear','side'].forEach((v,i)=>save('style-rules-'+v+'.png',images.style[i]));

    // The clip, rendered at fixed 24 fps steps and encoded with ffmpeg.
    const dir=out('frames-tmp');fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);
    const count=await page.evaluate(async ([bg,scene])=>{
        const img=new Image();img.src=bg;await img.decode();
        window.clipCanvas=document.createElement('canvas');clipCanvas.width=img.width;clipCanvas.height=img.height;
        window.clip=attackClip(clipCanvas,img,scene);clip.stop();clip.reset();
        return Math.round(clip.duration*24);
    },[bg,scene]);
    for(let i=0;i<count;i++)save('frames-tmp/'+String(i).padStart(4,'0')+'.png',await page.evaluate(i=>{clip.frame(i/24);return clipCanvas.toDataURL()},i));
    execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','24','-i',resolve(dir,'%04d.png'),'-vf','scale=iw*2:ih*2:flags=neighbor','-c:v','libvpx-vp9','-b:v','0','-crf','20','-pix_fmt','yuv420p',out('gunship-attack.webm')]);
    execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','24','-i',resolve(dir,'%04d.png'),'-vf','fps=12,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none','-loop','0',out('gunship-attack.gif')]);
    fs.rmSync(dir,{recursive:true,force:true});
    if(errors.length)console.log(errors);
    await browser.close();
})();
