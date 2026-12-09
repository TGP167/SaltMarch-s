'use strict';
// Industrial Fleet Armor: shared builder, palette and rasteriser for concept units (see UNIT_ART_STYLE.md).
// Faceted 3D shapes drawn onto a coarse pixel grid with the game's camera and light. Nothing here is loaded by
// the game. Model space: x forward (the nose), y to starboard, z up; one unit is about a quarter metre.

const FLEET={
    armor:'#8a8479',      // warm gray armor: broad plates
    armorLight:'#a19b8e', // wrap plates and raised edges
    armorDark:'#6d685f',  // lower hull, secondary masses
    recess:'#34322f',     // charcoal recesses around machinery
    void:'#1d1c1b',       // openings: muzzles, outlets, vents
    seam:'#4a4741',       // panel seams and grilles
    gun:'#59564f',        // weapon housings: the armor family, a step darker
    metal:'#76726a',      // exposed mechanisms, rams, axles
    stripe:'#8e4a3c',     // muted oxide-red identification stripe
    glass:'#3e4b4c',      // vision blocks
    glow:'!#d9963f',      // restrained amber thrust glow (emissive)
    glowHot:'!#f2be6a',   // glow core, used sparingly
    wear:'#b9b3a5',       // worn paint on exposed plate edges, used sparingly
    cloth:'#6a6458',boot:'#2f2d2a',skin:'#a88a70'
};

function fleetBuilder(){
    const faces=[];
    let transform=null;
    const face=(vertices,color)=>faces.push({vertices:transform?vertices.map(transform):vertices,color});
    function loft(rings,color){
        const last=rings.length-1,count=rings[0].length;
        face(rings[0].slice().reverse(),color);
        for(let j=0;j<last;j++)for(let i=0;i<count;i++){const k=(i+1)%count;face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color)}
        face(rings[last],color);
    }
    // Horizontal octagon (x length, y width, corners clipped by cut) at height z.
    function plate(x,y,z,l,w,cut){const a=l/2,b=w/2;
        return [[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b]].map(([i,j])=>[x+i,y+j,z])}
    const box=(x,y,z,l,w,h,color,cut=.06)=>loft([plate(x,y,z,l,w,cut),plate(x,y,z+h,l,w,cut)],color);
    // A vertical cross-section across the hull at x: width w, from zb to zt, corners clipped by cut. Lofting
    // sections along x builds hulls that taper, step and wrap: the main tool for every vehicle.
    function section(x,w,zb,zt,cut,y=0){const b=w/2;
        return [[x,y-b+cut,zb],[x,y+b-cut,zb],[x,y+b,zb+cut],[x,y+b,zt-cut],[x,y+b-cut,zt],[x,y-b+cut,zt],[x,y-b,zt-cut],[x,y-b,zb+cut]]}
    const hull=(stations,color,y=0)=>loft(stations.map(([x,w,zb,zt,cut])=>section(x,w,zb,zt,cut,y)),color);
    function rod(a,b,r,t,color,n=12){
        const v=b.map((c,i)=>c-a[i]),len=Math.hypot(...v),u=v.map(c=>c/len);
        const h=Math.hypot(u[0],u[1]),p=h?[-u[1]/h,u[0]/h,0]:[1,0,0];
        const q=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]];
        loft([a,b].map((c,j)=>Array.from({length:n},(_,i)=>c.map((k,d)=>k+(j?t:r)*(p[d]*Math.cos(i*2*Math.PI/n)+q[d]*Math.sin(i*2*Math.PI/n))))),color);
    }
    // A plate on a side face (y = const), outline in (x, z), standing out by t (sign gives the side).
    const sidePlate=(outline,y,t,color)=>loft([outline.map(([x,z])=>[x,y,z]),outline.map(([x,z])=>[x,y+t,z])],color);
    // A plate on an end face (x = const), outline in (y, z), standing out by t.
    const endPlate=(outline,x,t,color)=>loft([outline.map(([y,z])=>[x,y,z]),outline.map(([y,z])=>[x+t,y,z])],color);
    // A recess on a side: a raised frame of armor around a charcoal floor, so the opening reads as cut in.
    function sideRecess(x0,x1,z0,z1,y,sign,frame=.5,depth=.45,floor=FLEET.recess){
        sidePlate([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y,sign*.06,floor);
        for(const [a,b,c,d] of [[x0-frame,x1+frame,z1,z1+frame],[x0-frame,x1+frame,z0-frame,z0],[x0-frame,x0,z0,z1],[x1,x1+frame,z0,z1]])
            sidePlate([[a,c],[b,c],[b,d],[a,d]],y,sign*depth,FLEET.armorLight);
    }
    // Thrust outlet on a rear face: a short dark tube with an amber core set back inside.
    // The mouth stands just proud of the face: a charcoal collar, a dark throat, and the amber core inside it.
    function outlet(x,y,z,r){
        rod([x+.2,y,z],[x-.5,y,z],r*1.18,r*1.18,FLEET.recess,14);
        rod([x-.5,y,z],[x-.56,y,z],r*.92,r*.92,FLEET.void,14);
        rod([x-.56,y,z],[x-.58,y,z],r*.6,r*.6,FLEET.glow,14);
        rod([x-.58,y,z],[x-.6,y,z],r*.28,r*.28,FLEET.glowHot,10);
    }
    // Belly lift vent: a framed slot under the hull with louvres and a restrained glow.
    function liftVent(x,y,z,l,w){
        box(x,y,z-.32,l+.8,w+.8,.32,FLEET.recess,.2);
        box(x,y,z-.4,l,w,.1,FLEET.glow,.15);
        for(let k=-l/2+.5;k<l/2;k+=.9)box(x+k,y,z-.46,.18,w,.08,FLEET.void);
    }
    // The faction mark: an upward bar between two blocks (a stylised bastion), on a side face.
    function mark(x,y,z,s,sign){
        const o=y+sign*.05;
        for(const [a,b,c,d] of [[-1,-.45,0,1.1],[.45,1,0,1.1],[-.25,.25,0,1.7],[-1,1,-.35,-.12]])
            face([[x+a*s,o,z+c*s],[x+b*s,o,z+c*s],[x+b*s,o,z+d*s],[x+a*s,o,z+d*s]],FLEET.stripe);
    }
    // Draw a part in its own frame: yaw about z, then pitch about its y axis, moved to `at`.
    function mount(at,yaw,pitch,draw){
        const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),previous=transform;
        transform=([x,y,z])=>{const x1=x*cp-z*sp,z1=x*sp+z*cp;return [at[0]+x1*cy-y*sy,at[1]+x1*sy+y*cy,at[2]+z1]};
        draw();transform=previous;
    }
    return {faces,face,loft,plate,box,section,hull,rod,sidePlate,endPlate,sideRecess,outlet,liftVent,mark,mount};
}

// Cameras. 'game': the in-game three-quarter view (heading turns the model, elevation fixed by the .48/.877 terms).
// 'top': straight down, nose to the right. 'side': from the starboard side, nose to the right.
function projector(view,heading,scale){
    const c=Math.cos(heading),s=Math.sin(heading);
    if(view==='top')return ([x,y,z])=>[x*scale,y*scale,z];
    if(view==='side')return ([x,y,z])=>[x*scale,-z*scale,y];
    return ([x,y,z])=>{const h=x*s+y*c;return [(x*c-y*s)*scale,(h*.48-z*.877)*scale,h*.877+z*.48]};
}
// The game's light, per face; '!' colours glow at fixed brightness.
function faceLight(normal,view,heading){
    const [nx,ny,nz]=normal,len=Math.hypot(nx,ny,nz),c=Math.cos(heading),s=Math.sin(heading);
    // Orthographic views: turn the normal toward the camera, then light from above and slightly behind.
    if(view==='top'){const k=nz<0?-1:1;return .68+.52*Math.max(0,k*(.85*nz-.3*nx+.2*ny)/len)}
    if(view==='side'){const k=ny<0?-1:1;return .68+.52*Math.max(0,k*(.55*ny+.6*nz-.35*nx)/len)}
    const sign=(nx*s+ny*c)*.877+nz*.48<0?-1:1;
    return .68+.52*Math.max(0,sign*(-.46*(nx*c-ny*s)+.24*(nx*s+ny*c)+.85*nz)/len);
}
// Direction toward the light in model space, matching faceLight's weights for the preview heading.
function sunDirection(heading){
    const c=Math.cos(heading),s=Math.sin(heading),v=[-.46*c+.24*s,.46*s+.24*c,.85],n=Math.hypot(...v);
    return v.map(x=>x/n);
}
const SHADE=.66;   // brightness inside a cast shadow
// An orthographic depth map from the light: a point is shaded if armour nearer the light covers it.
function shadowMap(faces,L,cells=6){
    const up=Math.abs(L[2])>.9?[1,0,0]:[0,0,1];
    let U=[up[1]*L[2]-up[2]*L[1],up[2]*L[0]-up[0]*L[2],up[0]*L[1]-up[1]*L[0]];const nu=Math.hypot(...U);U=U.map(x=>x/nu);
    const V=[L[1]*U[2]-L[2]*U[1],L[2]*U[0]-L[0]*U[2],L[0]*U[1]-L[1]*U[0]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],to=p=>[dot(p,U)*cells,dot(p,V)*cells,dot(p,L)];
    const solid=faces.filter(f=>f.color[0]!=='!');
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const f of solid)for(const v of f.vertices){const [a,b]=to(v);x0=Math.min(x0,a);x1=Math.max(x1,a);y0=Math.min(y0,b);y1=Math.max(y1,b)}
    const ox=Math.floor(x0)-2,oy=Math.floor(y0)-2,w=Math.ceil(x1)-ox+3,h=Math.ceil(y1)-oy+3,map=new Float32Array(w*h).fill(-Infinity);
    for(const f of solid){
        const p=f.vertices.map(v=>{const [a,b,c]=to(v);return [a-ox,b-oy,c]});
        for(let i=1;i<p.length-1;i++){
            const a=p[0],b=p[i],d=p[i+1],det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
            if(Math.abs(det)<1e-6)continue;
            const xa=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),xb=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],d[0])));
            const ya=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),yb=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],d[1])));
            for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){
                const px=x+.5-d[0],py=y+.5-d[1],u=((b[1]-d[1])*px+(d[0]-b[0])*py)/det,v=((d[1]-a[1])*px+(a[0]-d[0])*py)/det,t=1-u-v;
                if(Math.min(u,v,t)<-1e-4)continue;
                const z=u*a[2]+v*b[2]+t*d[2],k=y*w+x;if(z>map[k])map[k]=z;
            }
        }
    }
    return {shaded(pt){
        const [a,b,c]=to(pt),x=Math.floor(a-ox),y=Math.floor(b-oy);
        if(x<0||y<0||x>=w||y>=h)return false;
        return map[y*w+x]>c+.22;   // bias: a plate never shades itself
    }};
}
function renderFaces(faces,{heading=.58,scale=4,pad=6,shadow=true,ground=0,view='game',castShadows=true}={}){
    const project=projector(view,heading,scale);
    if(view!=='game')shadow=false;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const {vertices} of faces)for(const v of vertices)for(const p of shadow?[v,[v[0],v[1],ground]]:[v]){
        const [px,py]=project(p);x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);
    }
    const ox=Math.floor(x0)-pad,oy=Math.floor(y0)-pad,w=Math.ceil(x1)-ox+pad,h=Math.ceil(y1)-oy+pad;
    const pixels=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h).fill(-Infinity),shade=new Uint8Array(w*h);
    function triangle(a,b,d,write){
        const det=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
        if(Math.abs(det)<1e-5)return;
        const xa=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),xb=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],d[0])));
        const ya=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),yb=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],d[1])));
        for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){
            const px=x+.5-d[0],py=y+.5-d[1],u=((b[1]-d[1])*px+(d[0]-b[0])*py)/det,v=((d[1]-a[1])*px+(a[0]-d[0])*py)/det,t=1-u-v;
            if(Math.min(u,v,t)<-1e-5)continue;
            write(y*w+x,u*a[2]+v*b[2]+t*d[2],u,v,t);
        }
    }
    const shift=([px,py,pz])=>[px-ox,py-oy,pz];
    if(shadow)for(const {vertices,color} of faces){
        if(color[0]==='!')continue;
        const p=vertices.map(([x,y])=>shift(project([x,y,ground])));
        for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],k=>{shade[k]=1});
    }
    // Cast shadows inside the model: a depth map seen from the light, so recesses, lips and the turret ring
    // throw real shadow lines. The light is the same direction the face shading uses.
    const sun=sunDirection(heading),sunMap=castShadows&&shadow!=='only'?shadowMap(faces,sun):null;
    if(shadow!=='only')for(const {vertices,color} of faces){
        const [a,b,d]=vertices;
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        const normal=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
        if(!Math.hypot(...normal))continue;
        const glow=color[0]==='!',hex=glow?color.slice(1):color,light=glow?1.05:faceLight(normal,view,heading);
        const rgb=[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*light)));
        const p=vertices.map(v=>shift(project(v)));
        for(let i=1;i<p.length-1;i++){
            const A=vertices[0],B=vertices[i],D=vertices[i+1];
            triangle(p[0],p[i],p[i+1],(k,z,u,v,t)=>{
                if(z<depth[k])return;
                depth[k]=z;
                const dark=!glow&&sunMap&&sunMap.shaded([u*A[0]+v*B[0]+t*D[0],u*A[1]+v*B[1]+t*D[1],u*A[2]+v*B[2]+t*D[2]])?SHADE:1;
                pixels[k*4]=rgb[0]*dark;pixels[k*4+1]=rgb[1]*dark;pixels[k*4+2]=rgb[2]*dark;pixels[k*4+3]=255;
            });
        }
    }
    for(let k=0;k<w*h;k++)if(shade[k]&&!pixels[k*4+3]){pixels[k*4]=24;pixels[k*4+1]=26;pixels[k*4+2]=20;pixels[k*4+3]=105}
    const [gx,gy]=project([0,0,ground]);
    return {pixels,width:w,height:h,anchor:{x:gx-ox,y:gy-oy},origin:{x:ox,y:oy},project};
}
// Screen offset of a model point from the model's ground origin in the game view (for overlays).
function projectOffset([x,y,z],heading=.58,scale=4){
    const c=Math.cos(heading),s=Math.sin(heading),h=x*s+y*c;
    return {x:(x*c-y*s)*scale,y:(h*.48-z*.877)*scale};
}
function toCanvas(r){
    const canvas=document.createElement('canvas');canvas.width=r.width;canvas.height=r.height;
    canvas.getContext('2d').putImageData(new ImageData(r.pixels,r.width,r.height),0,0);
    canvas.anchor=r.anchor;canvas.render=r;
    return canvas;
}
const fleetModels={};
const renderUnit=(name,options={},params={})=>toCanvas(renderFaces(fleetModels[name](params),options));
