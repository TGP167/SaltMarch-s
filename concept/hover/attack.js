'use strict';
// Concept only: the hover-and-fire clip and the map lineup, drawn on a photograph of our map at normal zoom.
// Fixed camera. The gunship flies to the junction along its own axis, stops, holds station with a slight bob,
// turns its gun mounts toward a ground marker off its starboard side and fires three bursts. Its shadow stays on
// the junction for the whole firing sequence; it never circles or makes a second pass.

const K=2.3,HEADING=.58;          // in-game unit scale (pixels per model unit) and the three-quarter view
// Map direction -> model heading, as the game turns sprites to face along a road.
const headingFor=(dx,dy)=>Math.atan2(dy/.48,dx);
// Ground offset in the ship's frame for a screen offset from its ground origin (inverse of the ground projection).
function groundFrame(dx,dy,heading){
    const c=Math.cos(heading),s=Math.sin(heading),u=dx/K,v=dy/(.48*K);
    return [u*c+v*s,-u*s+v*c,0];
}
const spriteCache=new Map();
function sprite(name,params,options){
    const key=name+JSON.stringify(params)+JSON.stringify(options);
    if(!spriteCache.has(key))spriteCache.set(key,renderToCanvas(name,{scale:K,heading:HEADING,pad:2,...options},params));
    return spriteCache.get(key);
}
const drawAt=(ctx,canvas,x,y)=>ctx.drawImage(canvas,Math.round(x-canvas.anchor.x),Math.round(y-canvas.anchor.y));

function attackClip(canvas,background,scene){
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    const {junction,marker}=scene,forward=projectOffset([1,0,0],HEADING,K);
    const T={arrive:3.6,aimed:4.5,bursts:[4.7,5.9,7.1],burst:.66,end:9.2};
    const ease=t=>1-(1-t)**3;
    const scars=[];
    function shipGround(t){
        // Distance still to fly along the ship's axis, easing to a stop over the junction.
        const d=-95*(1-ease(Math.min(1,t/T.arrive)));
        return {x:junction.x+forward.x*d,y:junction.y+forward.y*d};
    }
    function frame(t){
        ctx.drawImage(background,0,0);
        const g=shipGround(t),bob=t>T.arrive*.8?Math.sin((t-T.arrive)*2.6)*.45:0;
        // Ground marker and the scars of earlier rounds.
        ctx.strokeStyle='#e8b04a';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(marker.x,marker.y-6);ctx.lineTo(marker.x+9,marker.y);ctx.lineTo(marker.x,marker.y+6);ctx.lineTo(marker.x-9,marker.y);ctx.closePath();ctx.stroke();
        for(const s of scars){ctx.fillStyle='rgba(58,48,36,.55)';ctx.fillRect(Math.round(s.x)-2,Math.round(s.y)-1,4,2)}
        // Shadow on the ground under the ship (it moves only while the ship is still flying in).
        drawAt(ctx,sprite('gunship',{},{shadow:'only'}),g.x,g.y);
        // Guns swing from forward rest to the marker once the ship has stopped.
        const rest=[60,6,0],aimed=groundFrame(marker.x-junction.x,marker.y-junction.y,HEADING);
        const turn=Math.max(0,Math.min(1,(t-T.arrive)/(T.aimed-T.arrive))),blend=turn*turn*(3-2*turn);
        const target=rest.map((r,i)=>Math.round(r+(aimed[i]-r)*blend));
        const firing=T.bursts.find(b=>t>=b&&t<b+T.burst),shotPhase=firing!==undefined?Math.floor((t-firing)/.09):-1;
        const recoil=firing!==undefined&&shotPhase%2===0?.5:0;
        const ship=sprite('gunship',{target,recoil},{shadow:false}),lift=bob*.877*K;
        drawAt(ctx,ship,g.x,g.y-lift);
        if(firing!==undefined){
            // Tracers from every muzzle to the marker, muzzle flashes, and impacts with dust.
            for(const [i,m] of gunshipMuzzles(target,recoil).entries()){
                const o=projectOffset([m[0],m[1],m[2]+bob],HEADING,K),mx=g.x+o.x,my=g.y+o.y;
                const k=((t-firing)/.09+i*.37)%1,hit={x:marker.x+((i*7+shotPhase*3)%9-4),y:marker.y+((i*5+shotPhase*2)%7-3)*.6};
                ctx.strokeStyle='rgba(255,226,150,.95)';ctx.lineWidth=1.3;
                ctx.beginPath();ctx.moveTo(mx+(hit.x-mx)*k,my+(hit.y-my)*k);ctx.lineTo(mx+(hit.x-mx)*Math.min(1,k+.22),my+(hit.y-my)*Math.min(1,k+.22));ctx.stroke();
                if(shotPhase%2===0){ctx.fillStyle='#fff1b8';ctx.fillRect(Math.round(mx)-1,Math.round(my)-1,3,3)}
                if(k>.75){
                    ctx.fillStyle='rgba(255,196,92,.9)';ctx.fillRect(Math.round(hit.x)-2,Math.round(hit.y)-2,4,4);
                    ctx.fillStyle='rgba(150,136,112,.6)';ctx.fillRect(Math.round(hit.x)-4,Math.round(hit.y)-6,6,4);
                    if(scars.length<40&&Math.random()<.2)scars.push(hit);
                }
            }
        }
    }
    let start=null,stopped=false;
    function loop(now){
        if(stopped)return;
        start??=now;
        let t=(now-start)/1000;
        if(t>T.end){start=now;t=0;scars.length=0}
        frame(t);requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return {frame,stop(){stopped=true},duration:T.end};
}

// The three units on the road at normal zoom: the gunship holding over the junction, the tank and the carrier
// hovering just above the road, each turned along it.
function mapLineup(canvas,background,scene){
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.drawImage(background,0,0);
    for(const {name,at,dir} of scene.ground){
        const heading=headingFor(dir.x,dir.y);
        const c=renderToCanvas(name,{scale:K,heading,pad:2});
        drawAt(ctx,c,at.x,at.y);
    }
    drawAt(ctx,sprite('gunship',{},{shadow:'only'}),scene.junction.x,scene.junction.y);
    drawAt(ctx,sprite('gunship',{},{shadow:false}),scene.junction.x,scene.junction.y);
}
