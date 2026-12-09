'use strict';
// Aircraft miniatures: x forward, y starboard, z up, wheels on the ground at z=0. One shared scale (models.js draws
// every aircraft with the same scale and frame, so sizes compare directly).
// Families: interceptor (fighter -> jetFighter), tactical bomber (bomber -> jetBomber), strategic bomber
// (heavyBomber -> jetHeavyBomber), and the universal transport. The fictional names are in balance.aircraft; the only
// markings are the faction colour bands, never national or political insignia.
// Animation comes in through the design: gear (1 = down), blade (0-2, propeller phase; spinning while airborne),
// exhaust (1 = jets lit, 2 = flame flaring), ramp (1 = cargo ramp lowered), bank (roll, radians; models.js applies it).
const aircraftCamo=new Set();
function aircraftMiniature(type,side,design={}){
    const faces=[];
    const skin=side?'#8a8473':'#77836f',wingSkin=side?'#7f7966':'#6d7965',belly=side?'#9c9888':'#8f9a90',
        glass='#5a7a80',frame='#3a423f',metal='#5d6562',dark='#2b302e',rubber='#262a28',strutGrey='#7d837d',
        mark=side?'#a6503f':'#4d6f86',markPale=side?'#c9b79a':'#c4cdbf',blade='#2a2f2d',blur='#8d928a',
        flame='#f2b45e',flameCore='#fff0c0',ramp='#4a524d';
    aircraftCamo.add(skin);aircraftCamo.add(wingSkin);
    const gearDown=!!design.gear,spinning=design.blade!==undefined&&design.blade>=0,phase=(design.blade||0)*2*Math.PI/9,
        lit=!!design.exhaust,flare=design.exhaust===2?1.3:1,rampOpen=!!design.ramp;
    const face=(v,color)=>faces.push(aircraftCamo.has(color)?{vertices:v,color,camo:true,ref:v}:{vertices:v,color});
    function loft(rings,color){
        const last=rings.length-1,count=rings[0].length;
        face(rings[0].slice().reverse(),color);
        for(let j=0;j<last;j++)for(let i=0;i<count;i++){const k=(i+1)%count;face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color)}
        face(rings[last],color);
    }
    function rod(a,b,r,t,color,n=8){
        const v=b.map((c,i)=>c-a[i]),len=Math.hypot(...v),u=v.map(c=>c/len);
        const h=Math.hypot(u[0],u[1]),p=h?[-u[1]/h,u[0]/h,0]:[1,0,0];
        const q=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]];
        loft([a,b].map((c,j)=>Array.from({length:n},(_,i)=>c.map((k,d)=>k+(j?t:r)*(p[d]*Math.cos(i*2*Math.PI/n)+q[d]*Math.sin(i*2*Math.PI/n))))),color);
    }
    function panel(x,y,z,l,w,h,color){
        const box=zz=>[[x+l/2,y-w/2,zz],[x+l/2,y+w/2,zz],[x-l/2,y+w/2,zz],[x-l/2,y-w/2,zz]];
        loft([box(z),box(z+h)],color);
    }
    // Fuselage: a loft of stations [x, centre height, half width, half height, keel]. keel > 0 widens the lower half
    // (a flat-bottomed or triangular section), keel < 0 narrows it.
    const ring=([x,zc,ry,rz,keel=0],n)=>Array.from({length:n},(_,i)=>{const a=i*2*Math.PI/n,s=Math.sin(a);
        return [x,ry*Math.cos(a)*(1-keel*s),zc+rz*s]});
    const fuselage=(st,color=skin,n=16)=>loft(st.map(s=>ring(s,n)),color);
    const under=(st,x)=>{for(let i=1;i<st.length;i++){const [x0,z0,,r0]=st[i-1],[x1,z1,,r1]=st[i];
        if(x<=x0&&x>=x1){const t=(x0-x)/(x0-x1);return z0-r0+(z1-r1-z0+r0)*t}}return st.at(-1)[1]};
    // Glazed nose: glass stations with frame bars along them, so the nose reads as a greenhouse.
    function glazed(st,bars=6){
        fuselage(st,glass,16);
        for(let j=0;j<st.length-1;j++)for(let i=0;i<bars;i++){
            const a=-.35+i*(Math.PI+.7)/(bars-1),p=s=>{const [x,zc,ry,rz]=s;return [x,ry*Math.cos(a)*1.02,zc+rz*Math.sin(a)*1.02]};
            rod(p(st[j]),p(st[j+1]),.05,.05,frame,4);
        }
    }
    // A tapered surface: root leading edge x at span 'inner', tip chord at 'half', sweep moves the tip back. The top
    // carries the camouflage; a pale leading-edge strip and a faction band at the tip keep the planform readable.
    function wing({x,root,tip,half,sweep=0,z,tipZ=z,t=.36,inner=0,color=wingSkin,band=true,both=true}){
        for(const y of both?[-1,1]:[1]){
            const c=[[x,y*inner,z],[x-sweep,y*half,tipZ],[x-sweep-tip,y*half,tipZ],[x-root,y*inner,z]];
            loft([c,c.map(([a,b,h])=>[a,b,h+t])],color);
            face([c[0],c[1],[c[1][0]-.28,c[1][1],c[1][2]],[c[0][0]-.32,c[0][1],c[0][2]]].map(([a,b,h])=>[a,b,h+t+.02]),side?'#958f7d':'#8b9783');
            if(band){const k=.8,bx=x-sweep*k,by=y*(inner+(half-inner)*k),bz=z+(tipZ-z)*k,ch=root+(tip-root)*k;
                face([[bx+.05,by-y*.5,bz+t+.03],[bx+.05,by+y*.5,bz+t+.03],[bx-ch,by+y*.5,bz+t+.03],[bx-ch,by-y*.5,bz+t+.03]],mark)}
        }
    }
    const fin=(outline,t=.3,y=0,color=skin)=>loft([outline.map(([a,h])=>[a,y-t/2,h]),outline.map(([a,h])=>[a,y+t/2,h])],color);
    // A faction band around the fuselage: a slightly larger ring segment.
    const band=(st,x,w=.7)=>{const z=st.findIndex(s=>s[0]<x),s=st[Math.max(1,z)];fuselage([[x,s[1],s[2]*1.03+.02,s[3]*1.03+.02,s[4]||0],[x-w,s[1],s[2]*1.03+.02,s[3]*1.03+.02,s[4]||0]],mark)};
    function propeller(x,y,z,radius,blades,offset=0){
        rod([x+.75,y,z],[x-.1,y,z],.06,.45,dark,10);                                    // spinner
        const turn=offset+(spinning?phase:0);
        for(let k=0;k<blades;k++){const a=turn+k*2*Math.PI/blades,tip=[x+.18,y+radius*Math.cos(a),z+radius*Math.sin(a)];
            if(spinning){const b=a+.5,tb=[x+.18,y+radius*.9*Math.cos(b),z+radius*.9*Math.sin(b)];
                face([[x+.2,y,z],tip,tb],blur);face([[x+.16,y,z],tb,tip],blur)}            // motion smear behind each blade
            rod([x+.18,y,z],tip,.2,.1,blade,5);
        }
    }
    function jetPod(x,y,z,length,radius,{cone=true}={}){
        rod([x,y,z],[x-length,y,z],radius,radius*.85,metal,14);
        rod([x+.04,y,z],[x-.2,y,z],radius*.86,radius*.86,dark,14);                    // intake lip
        if(cone)rod([x+.35,y,z],[x-.2,y,z],.05,radius*.45,dark,8);                     // intake cone
        rod([x-length,y,z],[x-length-.45,y,z],radius*.72,radius*.5,dark,12);
        if(lit){rod([x-length-.45,y,z],[x-length-.45-1.15*flare,y,z],radius*.5,.05,flame,8);rod([x-length-.45,y,z],[x-length-.45-.5*flare,y,z],radius*.28,.05,flameCore,6)}
    }
    function wheel(x,y,z,r,w=.4){rod([x,y-w/2,z],[x,y+w/2,z],r,r,rubber,10);rod([x,y-w/2-.02,z],[x,y+w/2+.02,z],r*.45,r*.45,metal,8)}
    // Landing gear: drawn only when down (parked, taking off, landing). In the air it is retracted out of sight.
    function leg(x,y,zTop,r,{w=.4,twin=false}={}){
        if(!gearDown)return;
        rod([x,y,zTop],[x,y,r],.12,.1,strutGrey,6);
        if(twin){wheel(x,y-.32,r,r,w);wheel(x,y+.32,r,r,w)}else wheel(x,y,r,r,w);
    }
    function bubble(x0,x1,zBase,ry,rz){
        const n=12,steps=6;
        loft(Array.from({length:steps+1},(_,i)=>{const t=i/steps,x=x0+(x1-x0)*t,k=Math.sin(Math.PI*t)**.6;
            return Array.from({length:n},(_,j)=>{const a=Math.PI*j/(n-1);return [x,Math.cos(a)*ry*Math.max(.05,k),zBase+Math.sin(a)*rz*Math.max(.05,k)]})}),glass);
        rod([x0+(x1-x0)*.45,-ry*.95,zBase+.05],[x0+(x1-x0)*.45,ry*.95,zBase+.05],.05,.05,frame,4);
    }

    if(type==='fighter'){
        // Long-nosed high-altitude piston interceptor: inline engine behind an annular radiator, long narrow wings,
        // a bubble canopy well back and a tall fin. Wide-track main gear and a tail wheel.
        const n=6.4,zc=2.5,st=[[n,zc,.84,.86],[n-.7,zc,.86,.88],[n-3.4,zc+.05,.8,.86],[-1,zc+.1,.74,.84],[-4,zc+.3,.42,.5],[-n,zc+.45,.14,.2]];
        fuselage(st);
        rod([n+.03,0,zc],[n-.12,0,zc],.86,.86,dark,16);                                 // annular radiator
        for(const y of [-1,1])for(let i=0;i<5;i++)panel(n-1.4-i*.36,y*.82,zc+.15,.18,.1,.16,dark);   // exhaust stacks
        bubble(.9,-1.5,zc+.72,.5,.62);
        panel(-2.4,0,zc+.7,1.6,.3,.12,skin);                                             // canopy fairing
        wing({x:2.1,root:2.8,tip:.95,half:7.6,sweep:.7,z:zc-.7,tipZ:zc-.25,t:.26});
        fin([[-4.2,zc+.55],[-5.5,zc+2.75],[-6.3,zc+2.75],[-n,zc+.45]],.22);
        wing({x:-5,root:1.4,tip:.7,half:2.7,sweep:.2,z:zc+.35,t:.18,color:skin,band:false});
        band(st,-2.8);
        propeller(n+.4,0,zc,1.8,3);
        for(const y of [-1,1])leg(1.2,y*1.9,zc-.7,.55);
        leg(-5.6,0,zc+.3,.25,{w:.2});
        return faces;
    }
    if(type==='jetFighter'){
        // Twin-jet interceptor: a triangular fuselage, wings swept back from the engines out, two long underwing
        // turbojets with intake cones, a framed canopy and tricycle gear.
        const n=6.4,zc=2.75,st=[[n+.3,zc,.08,.08],[n-.6,zc,.48,.45,.35],[n-2.4,zc+.05,.78,.74,.38],[-1,zc+.1,.84,.8,.38],
            [-4,zc+.25,.5,.5,.3],[-n,zc+.45,.2,.24]];
        fuselage(st);
        bubble(1.2,-1.4,zc+.62,.48,.6);
        wing({x:1.8,root:3,tip:1.15,half:6.3,sweep:2.1,z:zc-.62,tipZ:zc-.42,t:.24});
        for(const y of [-1,1]){panel(.7,y*2.3,zc-.95,1.7,.22,.35,metal);jetPod(2.9,y*2.3,zc-1.12,4.4,.55)}
        fin([[-3.9,zc+.6],[-5.7,zc+2.65],[-6.5,zc+2.65],[-n,zc+.5]],.2);
        wing({x:-4.9,root:1.4,tip:.7,half:2.5,sweep:.7,z:zc+1.15,t:.16,color:skin,band:false});
        band(st,-2.6);
        leg(n-1.6,0,zc-.6,.38,{w:.25});
        for(const y of [-1,1])leg(-.2,y*1.25,zc-.6,.5);
        return faces;
    }
    if(type==='bomber'){
        // Twin-engine tactical bomber: a fully glazed, stepless round nose, a ventral gondola, broad tapered wings
        // with two inline engines behind annular radiators, and a single rounded fin. Tail-wheel gear.
        const n=8.2,zc=2.9,r=1.1;
        glazed([[n,zc-.1,.25,.3],[n-.5,zc,.72,.78],[n-1.3,zc+.04,1,1],[n-2.2,zc+.05,1.08,1.08]]);
        const st=[[n-2.2,zc+.05,1.08,1.08],[n-3.4,zc+.05,r,r],[-2,zc+.05,r,r],[-5,zc+.3,.7,.76],[-n,zc+.5,.24,.3]];
        fuselage(st);
        loft([[[n-3.2,-.45,zc-r+.2],[n-3.2,.45,zc-r+.2],[n-3.2,.45,zc-r-.45],[n-3.2,-.45,zc-r-.45]],
            [[-.2,-.45,zc-r+.15],[-.2,.45,zc-r+.15],[-.2,.45,zc-r-.2],[-.2,-.45,zc-r-.2]]],skin);   // ventral gondola
        face([[n-3.15,-.4,zc-r-.4],[n-3.15,.4,zc-r-.4],[n-3.15,.4,zc-r+.1],[n-3.15,-.4,zc-r+.1]],glass);
        bubble(-1.2,-2.6,zc+r-.1,.45,.45);                                               // dorsal gun position
        wing({x:3.4,root:4.4,tip:1.5,half:11.3,sweep:1.6,z:zc-.55,tipZ:zc-.05,t:.34});
        for(const y of [-1,1]){
            rod([6.3,y*3.3,zc-.35],[5.6,y*3.3,zc-.35],.8,.82,skin,14);
            rod([6.32,y*3.3,zc-.35],[6.1,y*3.3,zc-.35],.82,.82,dark,14);
            rod([5.6,y*3.3,zc-.35],[-.4,y*3.3,zc-.25],.82,.45,skin,14);
            propeller(6.7,y*3.3,zc-.35,1.8,3,y*.4);
            leg(1.8,y*3.3,zc-.9,.7,{w:.45});
        }
        fin([[-6.1,zc+.6],[-6.8,zc+2.5],[-7.5,zc+2.95],[-8.2,zc+2.75],[-n,zc+.5]],.24);
        wing({x:-6.4,root:2.1,tip:1.1,half:4.2,sweep:.4,z:zc+.35,t:.22,color:skin,band:false});
        band(st,-4);
        leg(-7.4,0,zc+.2,.3,{w:.2});
        return faces;
    }
    if(type==='jetBomber'){
        // Jet tactical bomber: the same greenhouse nose lineage on a slimmer body, a high shoulder wing with four
        // turbojets in two paired nacelles, a swept fin and tricycle gear.
        const n=8.4,zc=3,r=.98;
        glazed([[n,zc+.1,.2,.22],[n-.7,zc+.1,.72,.75],[n-1.8,zc+.08,.98,.98]],5);
        const st=[[n-1.8,zc+.08,.98,.98],[n-2.6,zc+.08,r,r],[-3,zc+.1,r,r],[-6,zc+.3,.55,.6],[-n,zc+.45,.22,.28]];
        fuselage(st);
        wing({x:2.4,root:3.3,tip:1.7,half:8.8,sweep:.6,z:zc+.6,tipZ:zc+.5,t:.3});
        for(const y of [-1,1])for(const d of [2.6,5]){panel(.9,y*d,zc+.25,1.6,.2,.4,metal);jetPod(2.7,y*d,zc-.05,3.6,.48)}
        fin([[-5.4,zc+.7],[-7.4,zc+3.3],[-8.3,zc+3.3],[-n,zc+.6]],.22);
        wing({x:-6.9,root:1.6,tip:.8,half:3.2,sweep:.8,z:zc+2.2,t:.18,color:skin,band:false});
        band(st,-3.6);
        leg(n-2.4,0,zc-r+.1,.4,{w:.25});
        for(const y of [-1,1])leg(-.4,y*1.2,zc-r+.1,.6,{twin:true,w:.3});
        return faces;
    }
    if(type==='heavyBomber'){
        // Four-engine long-range bomber: a long slim body with a stepless glazed nose, a very long straight tapered
        // wing, four radial engines in round cowls, twin fins on the tailplane tips, and tricycle gear.
        const n=10.6,zc=3.1,r=1.2;
        glazed([[n,zc-.1,.3,.35],[n-.7,zc,.85,.88],[n-1.8,zc+.04,1.15,1.15],[n-2.6,zc+.05,1.2,1.2]],6);
        const st=[[n-2.6,zc+.05,r,r],[-3,zc+.05,r,r],[-7,zc+.3,.75,.8],[-n,zc+.5,.28,.32]];
        fuselage(st);
        bubble(2.2,.8,zc+r-.12,.5,.48);
        wing({x:3.8,root:4.6,tip:1.35,half:19.6,sweep:1.9,z:zc-.35,tipZ:zc+.55,t:.36});
        for(const t of [.23,.45])for(const y of [-1,1]){
            const yy=y*19.6*t,le=3.8-1.9*t,wz=zc-.35+.9*t;
            rod([le+2.1,yy,wz],[le+1.3,yy,wz],.95,.98,skin,16);                             // radial cowl
            rod([le+2.12,yy,wz],[le+1.95,yy,wz],.7,.7,dark,14);
            rod([le+1.3,yy,wz],[le-2.2,yy,wz-.05],.92,.5,skin,14);
            propeller(le+2.5,yy,wz,1.85,4,t*3+y);
            if(t<.3)leg(le-.9,yy,wz-.4,.75,{twin:true,w:.4});
        }
        wing({x:-8.4,root:2.2,tip:1.6,half:4.6,sweep:.2,z:zc+.45,t:.24,color:skin,band:false});
        for(const y of [-4.5,4.5])fin([[-8.6,zc-.4],[-9,zc+2.3],[-10.2,zc+2.4],[-10.4,zc-.4]],.22,y);
        band(st,-5.2);
        leg(n-2.8,0,zc-r+.1,.5,{w:.3});
        return faces;
    }
    if(type==='jetHeavyBomber'){
        // Jet strategic bomber: a tailless flying wing. A central crew pod with a canopy, a deep swept centre
        // section with four buried jets (intakes in the leading edge, exhausts at the trailing edge), thin outer
        // panels and drooped tips. Tricycle gear.
        const zc=2.9;
        wing({x:7.4,root:12.6,tip:9.2,half:5.2,sweep:3.4,z:zc-.55,tipZ:zc-.45,t:1.1,band:false});
        wing({x:4,root:9.2,tip:1.8,half:19.5,inner:5.2,sweep:10.6,z:zc-.45,tipZ:zc,t:.42});
        for(const y of [-1,1])loft([[[-6.6,y*19.5,zc],[-8.4,y*19.5,zc],[-8.8,y*20.4,zc-.9],[-7.3,y*20.4,zc-.9]],
            [[-6.6,y*19.5,zc+.42],[-8.4,y*19.5,zc+.42],[-8.8,y*20.4,zc-.5],[-7.3,y*20.4,zc-.5]]],wingSkin);    // drooped tips
        fuselage([[8.6,zc+.1,.2,.2],[7.6,zc+.15,.95,.85],[5,zc+.2,1.25,1.05],[-2,zc+.2,1.25,1.05],[-5.4,zc+.15,.6,.6]]);
        bubble(7.4,5.2,zc+.8,.62,.62);
        for(const y of [-1,1])for(const d of [1.9,3.5]){
            const le=7.4-3.4*d/5.2;
            rod([le+.05,y*d,zc],[le-.3,y*d,zc],.42,.42,dark,10);                           // intake
            const te=le-12.6+(12.6-9.2)*d/5.2;
            rod([te+.3,y*d,zc],[te-.25,y*d,zc],.4,.32,dark,10);                            // exhaust
            if(lit){rod([te-.25,y*d,zc],[te-.25-1.25*flare,y*d,zc],.3,.05,flame,8);rod([te-.25,y*d,zc],[te-.25-.55*flare,y*d,zc],.18,.05,flameCore,6)}
        }
        for(const y of [-1,1])panel(-1,y*7.5,zc-.02+.5,1.6,1.1,.06,mark);
        leg(6.6,0,zc-.55,.45,{w:.3});
        for(const y of [-1,1])leg(.4,y*3,zc-.55,.62,{twin:true,w:.35});
        return faces;
    }
    // Universal transport: a long cargo body with a flat-sided belly, a high straight wing with four turboprops, an
    // upswept tail with a rear loading ramp, gear sponsons and a tall single fin. The ramp lowers on the ground.
    const L=30,r=2.15,zc=1.5+r,top=zc+r,n=L/2;
    const st=[[n,zc-.15,.85,.9],[n-.6,zc-.05,1.6,1.65,.08],[n-2,zc,2.05,2.1,.12],[n-3.4,zc,r,r,.14],[-4,zc,r,r,.14],
        [-7,zc+.35,2.05,1.8,.1],[-10,zc+1,1.6,1.2],[-13,zc+1.5,1.05,.75],[-n,zc+1.8,.45,.35]];
    fuselage(st);
    const r0=-4.4,r1=-10.2,w0=r*.66,h0=under(st,r0),h1=under(st,r1);
    if(rampOpen){
        face([[r0,-w0,h0+.02],[r0,w0,h0+.02],[r1,w0*.75,h1+.02],[r1,-w0*.75,h1+.02]].map(([x,y,z])=>[x,y,z-.06]),dark);   // open hold
        const foot=r0-4.6;
        loft([[[r0,-w0,h0],[r0,w0,h0],[foot,w0,.12],[foot,-w0,.12]],[[r0,-w0,h0+.18],[r0,w0,h0+.18],[foot,w0,.3],[foot,-w0,.3]]],ramp);
        for(const y of [-1,1])rod([r0-.4,y*w0*.9,h0],[foot+.3,y*w0*.9,.3],.07,.07,metal,4);  // ramp rails
    }else{
        face([[r0,-w0,h0-.03],[r0,w0,h0-.03],[r1,w0*.75,h1-.03],[r1,-w0*.75,h1-.03]],ramp);
        panel(r0,0,h0-.06,.25,w0*2.1,.05,dark);
    }
    for(const y of [-1,1])face([[n-1.1,y*1.2,zc+1.15],[n-2.6,y*1.95,zc+1.35],[n-2.6,y*1.8,zc+1.95],[n-1.4,y*1.05,zc+1.7]],glass);
    face([[n-1,-.95,zc+1.75],[n-1,.95,zc+1.75],[n-2.3,1.2,zc+2.1],[n-2.3,-1.2,zc+2.1]],glass);
    for(const y of [-1,1])for(let x=n-6;x>-3.5;x-=2.4)panel(x,y*(r+.01),zc+.55,.5,.06,.5,glass);   // cabin windows
    panel(n-4.6,-r-.02,zc-.8,1,.08,1.7,ramp);                                                    // crew door
    const s0=2.4,s1=-4.2;
    for(const y of [-1,1]){
        loft([[[s0,y*(r-.4),1.3],[s0,y*(r+.25),1.3],[s0,y*(r+.25),2.6],[s0,y*(r-.4),2.9]],[[s1,y*(r-.4),1.3],[s1,y*(r+.25),1.3],[s1,y*(r+.25),2.6],[s1,y*(r-.4),2.9]]],skin);
        for(const x of [s0-1.6,s1+1.6])leg(x,y*r,1.4,.7,{w:.5});
    }
    leg(n-3.3,0,zc-r+.2,.6,{twin:true,w:.35});
    wing({x:4,root:4.6,tip:2.6,half:18,sweep:.4,z:top-.2,t:.42});
    for(const t of [.3,.58])for(const y of [-1,1]){
        const yy=y*18*t,le=4-.4*t;
        rod([le+3.2,yy,top-.75],[le-3.4,yy,top-.55],.85,.5,skin,14);                              // nacelle
        rod([le+3.2,yy,top-.75],[le+2.6,yy,top-.75],.85,.85,dark,14);
        propeller(le+3.55,yy,top-.75,2.15,4,y*.4+t);
    }
    fin([[-7.4,top-.1],[-11.6,top+6.6],[-14.2,top+6.6],[-n+.3,top+.3]],.4);
    wing({x:-11.2,root:3.8,tip:2.1,half:6.6,sweep:.6,z:top+.2,t:.3,color:skin,band:false});
    band(st,-6.2,1);
    for(const y of [-1,1])panel(-12.6,y*.52,top+3.4,1.6,.06,1.2,markPale);                    // fin flash
    return faces;
}
