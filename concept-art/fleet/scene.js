'use strict';
// Concept scenes: the hover-and-fire clip, the map lineup, the labelled style sheet and the comparison boards.

const K=2.3,HEADING=.58;    // in-game unit scale (pixels per model unit) and the three-quarter camera
const headingFor=(dx,dy)=>Math.atan2(dy/.48,dx);   // map direction -> model heading, as the game turns sprites
function groundFrame(dx,dy,heading){                // screen offset -> ground point in the unit's own frame
    const c=Math.cos(heading),s=Math.sin(heading),u=dx/K,v=dy/(.48*K);
    return [u*c+v*s,-u*s+v*c,0];
}
const cache=new Map();
function sprite(name,params,options){
    const key=name+JSON.stringify(params)+JSON.stringify(options);
    if(!cache.has(key))cache.set(key,renderUnit(name,{scale:K,heading:HEADING,pad:2,...options},params));
    return cache.get(key);
}
const drawAt=(ctx,c,x,y)=>ctx.drawImage(c,Math.round(x-c.anchor.x),Math.round(y-c.anchor.y));

// Fixed camera. The gunship flies in along its own axis, stops over the junction, holds with a slight bob,
// turns its starboard mounts and the chin gun toward the marker and fires three bursts, then holds.
function attackClip(canvas,background,scene){
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    const {junction,marker}=scene,forward=projectOffset([1,0,0],HEADING,K);
    const T={arrive:3.6,aimed:4.5,bursts:[4.7,5.9,7.1],burst:.66,end:9.2};
    const ease=t=>1-(1-t)**3,scars=[];
    const shipGround=t=>{const d=-95*(1-ease(Math.min(1,t/T.arrive)));return {x:junction.x+forward.x*d,y:junction.y+forward.y*d}};
    function frame(t){
        ctx.drawImage(background,0,0);
        const g=shipGround(t),bob=t>T.arrive*.8?Math.sin((t-T.arrive)*2.6)*.45:0;
        ctx.strokeStyle='#e4a548';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(marker.x,marker.y-6);ctx.lineTo(marker.x+9,marker.y);ctx.lineTo(marker.x,marker.y+6);ctx.lineTo(marker.x-9,marker.y);ctx.closePath();ctx.stroke();
        for(const s of scars){ctx.fillStyle='rgba(58,48,36,.55)';ctx.fillRect(Math.round(s.x)-2,Math.round(s.y)-1,4,2)}
        drawAt(ctx,sprite('gunship',{},{shadow:'only'}),g.x,g.y);
        const rest=[80,0,0],aimed=groundFrame(marker.x-junction.x,marker.y-junction.y,HEADING);
        const turn=Math.max(0,Math.min(1,(t-T.arrive)/(T.aimed-T.arrive))),blend=turn*turn*(3-2*turn);
        const target=t<T.arrive?null:rest.map((r,i)=>Math.round(r+(aimed[i]-r)*blend));
        const firing=T.bursts.find(b=>t>=b&&t<b+T.burst),shot=firing!==undefined?Math.floor((t-firing)/.09):-1;
        drawAt(ctx,sprite('gunship',{target},{shadow:false}),g.x,g.y-bob*.877*K);
        if(firing===undefined)return;
        for(const [i,m] of gunshipMuzzles(target).entries()){
            const o=projectOffset([m[0],m[1],m[2]+bob],HEADING,K),mx=g.x+o.x,my=g.y+o.y;
            const k=((t-firing)/.09+i*.37)%1,hit={x:marker.x+((i*7+shot*3)%9-4),y:marker.y+((i*5+shot*2)%7-3)*.6};
            ctx.strokeStyle='rgba(255,214,140,.95)';ctx.lineWidth=1.3;
            ctx.beginPath();ctx.moveTo(mx+(hit.x-mx)*k,my+(hit.y-my)*k);ctx.lineTo(mx+(hit.x-mx)*Math.min(1,k+.22),my+(hit.y-my)*Math.min(1,k+.22));ctx.stroke();
            if(shot%2===0){ctx.fillStyle='#ffe6a8';ctx.fillRect(Math.round(mx)-1,Math.round(my)-1,3,3)}
            if(k>.75){
                ctx.fillStyle='rgba(240,176,84,.9)';ctx.fillRect(Math.round(hit.x)-2,Math.round(hit.y)-2,4,4);
                ctx.fillStyle='rgba(150,136,112,.6)';ctx.fillRect(Math.round(hit.x)-4,Math.round(hit.y)-6,6,4);
                if(scars.length<40&&(i+shot)%5===0)scars.push(hit);
            }
        }
    }
    let start=null,stopped=false;
    function loop(now){
        if(stopped)return;
        start??=now;let t=(now-start)/1000;
        if(t>T.end){start=now;t=0;scars.length=0}
        frame(t);requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return {frame,stop(){stopped=true},duration:T.end,reset(){scars.length=0}};
}

// All three at normal zoom: the gunship holding over the junction, the tank and carrier just above their roads.
function mapLineup(canvas,background,scene){
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.drawImage(background,0,0);
    for(const {name,at,dir} of scene.ground)drawAt(ctx,renderUnit(name,{scale:K,heading:headingFor(dir.x,dir.y),pad:2}),at.x,at.y);
    drawAt(ctx,sprite('gunship',{},{shadow:'only'}),scene.junction.x,scene.junction.y);
    drawAt(ctx,sprite('gunship',{},{shadow:false}),scene.junction.x,scene.junction.y);
}

// The style sheet: the gunship with callouts naming each rule, plus rear and side views for what the front hides.
function labelled(){
    const Z=GUNSHIP_Z,scale=11;
    const views=[
        {options:{scale,shadow:false},labels:[
            ['Stepped nose: the facing reads at a glance',[17.5,0,Z+5.6],[60,-70]],
            ['Command section, raised and offset to port',[-3.6,-2.5,Z+12.7],[-30,-95]],
            ['Nose cap overlaps the nose',[12,0,Z+8.4],[40,-80]],
            ['Raised midship deck, lower aft deck',[-8.8,0,Z+8.4],[-170,-80]],
            ['Wrap panels with a recessed joint',[2.1,6.9,Z+6.3],[-60,-110]],
            ['Wrap plate: one broad, quiet surface',[-3,6.9,Z+7],[-170,-40]],
            ['Armoured lip over the gun port',[-8,7.5,Z+4.2],[-160,40]],
            ['Oxide-red ID stripe wraps the hull',[10.6,6.2,Z+3.6],[90,30]],
            ['Gun housing seated in a framed recess',[2,7.4,Z+2],[-40,90]],
            ['Short, heavy muzzle: purpose readable',[5.6,7.1,Z+1.3],[110,70]],
            ['Grille sunk in a framed pit',[-14.2,2.4,Z+7.8],[-170,-110]],
            ['Faction mark',[-4.6,6.9,Z+5.8],[-150,200]],
            ['Thrust slot: dark opening, amber set back',[-17,6.3,Z+1.8],[-170,95]]]},
        {options:{scale:7,heading:Math.PI+.58,shadow:false},labels:[
            ['Thrust outlets inside a framed recess (2-3-2)',[-21.5,0,Z+4.3],[-40,-90]],
            ['Stern armour tapers around the outlets',[-20,-6,Z+6],[-120,40]]]},
        {options:{scale:7,view:'side',shadow:false},labels:[
            ['Belly lift vents: glow under the outline',[-4,3.2,Z-.2],[-40,95]],
            ['Gun recess along the lower side',[-8,7,Z+2.4],[-120,50]],
            ['Muzzles turn and dip within the recess',[2,7,Z+2.4],[150,45]]]}
    ];
    return views.map(({options,labels})=>{
        const unit=renderUnit('gunship',options,{target:[12,110,0]}),r=unit.render,padX=300,padY=120;
        const c=document.createElement('canvas');c.width=unit.width+padX*2;c.height=unit.height+padY*2;
        const ctx=c.getContext('2d');ctx.fillStyle='#3a3c38';ctx.fillRect(0,0,c.width,c.height);
        ctx.imageSmoothingEnabled=false;ctx.drawImage(unit,padX,padY);
        ctx.font='600 13px system-ui,sans-serif';ctx.textBaseline='middle';
        for(const [text,point,[dx,dy]] of labels){
            const [px,py]=r.project(point),x=px-r.origin.x+padX,y=py-r.origin.y+padY,tx=x+dx,ty=y+dy;
            ctx.strokeStyle='#e7dfcf';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke();
            ctx.fillStyle='#e7dfcf';ctx.beginPath();ctx.arc(x,y,2.5,0,7);ctx.fill();
            const w=ctx.measureText(text).width,left=Math.max(4,Math.min(c.width-w-14,dx<0?tx-w-10:tx));
            ctx.fillStyle='rgba(30,29,27,.88)';ctx.fillRect(left,ty-11,w+10,22);
            ctx.fillStyle='#e7dfcf';ctx.fillText(text,left+5,ty);
        }
        return c;
    });
}

// A row of renders on one background, each labelled, at one scale.
function board(items,{fill='#3a3c38',gap=28,label='#e7dfcf'}={}){
    const h=Math.max(...items.map(i=>i.canvas.height))+60,w=items.reduce((n,i)=>n+i.canvas.width+gap,gap);
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d');ctx.fillStyle=fill;ctx.fillRect(0,0,w,h);ctx.imageSmoothingEnabled=false;
    ctx.font='600 14px system-ui,sans-serif';ctx.fillStyle=label;
    let x=gap;for(const {canvas,title} of items){ctx.drawImage(canvas,x,20+(h-60-canvas.height)/2);ctx.fillText(title,x,h-18);x+=canvas.width+gap}
    return c;
}
