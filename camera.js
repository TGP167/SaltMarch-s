'use strict';
let locateMapPoint;
function screenObscuresPoint(point){
    const p=new DOMPoint(point.x,point.y).matrixTransform(el('map').getScreenCTM());
    const panel=el('selectionPanel'),r=panel.getBoundingClientRect();
    const underPanel=!panel.hidden&&p.x>r.left-24&&p.x<r.right+24&&p.y>r.top-24&&p.y<r.bottom+24;
    return p.x<18||p.x>innerWidth-18||p.y<55||p.y>innerHeight-48||underPanel;
}
// Centre of the map left uncovered: left of the docked panel, or above it when it is a phone bottom sheet.
function openMapCenter(){
    const panel=el('selectionPanel'),r=panel.getBoundingClientRect();
    if(panel.hidden)return {x:innerWidth/2,y:Math.max(125,innerHeight*.5)};
    if(r.width>innerWidth*.6)return {x:innerWidth/2,y:Math.max(125,(r.top-46)*.56)};
    return {x:Math.max(innerWidth*.4,r.left-12)/2,y:Math.max(125,innerHeight*.5)};
}
{
    const map=document.getElementById('map');
    let zoom=1,x=0,y=0,drag=null,suppress=false;
    // The map is land from edge to edge: the home view covers the screen, and the camera never shows past the map.
    const minZoom=1,maxZoom=4;
    const panMargin={x:0,y:0};
    let frameWidth=840,frameHeight=530,homeX=0,homeY=0;
    function fit(){
        const bounds=map.getBoundingClientRect();
        const scale=Math.max(bounds.width/840,bounds.height/530);
        const centerX=x+frameWidth/(2*zoom),centerY=y+frameHeight/(2*zoom);
        frameWidth=bounds.width/scale;frameHeight=bounds.height/scale;
        homeX=(840-frameWidth)/2;
        homeY=(530-frameHeight)/2;
        x=zoom===1?homeX:centerX-frameWidth/(2*zoom);y=zoom===1?homeY:centerY-frameHeight/(2*zoom);
        apply();
    }
    // over: extra map units Locate may pan past the top or bottom edge, so a point under the HUD or panel comes clear.
    function apply(over={top:0,bottom:0,left:0,right:0}){
        const w=frameWidth/zoom,h=frameHeight/zoom;
        const marginX=panMargin.x+Math.max(0,(w-840)/2);
        const marginY=panMargin.y+Math.max(0,(h-530)/2);
        x=Math.max(-marginX-(over.left||0),Math.min(840-w+marginX+(over.right||0),x));
        y=Math.max(-marginY-over.top,Math.min(530-h+marginY+over.bottom,y));
        map.setAttribute('viewBox',[x,y,w,h].join(' '));
        if(el('positionDots')){fitFogToViewport();drawPositionDots(state)}
    }
    function position(e){
        return new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
    }
    function dragBounds(e){
        const start=drag.origin,end=position(e);
        return {x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),
            width:Math.abs(end.x-start.x),height:Math.abs(end.y-start.y)};
    }
    function scale(f,anchor={x:x+frameWidth/(2*zoom),y:y+frameHeight/(2*zoom)}){
        const previous=zoom;zoom=Math.min(maxZoom,Math.max(minZoom,zoom*f));
        x=anchor.x-(anchor.x-x)*previous/zoom;y=anchor.y-(anchor.y-y)*previous/zoom;apply();
    }
    locateMapPoint=point=>{
        zoom=Math.max(1.35,zoom);
        const c=openMapCenter(),target=new DOMPoint(c.x,c.y);
        apply();
        const real=target.matrixTransform(map.getScreenCTM().inverse());
        x+=point.x-real.x;y+=point.y-real.y;
        const wanted={x,y};apply();
        // Pan past the map edge only when the HUD or panel would otherwise still cover the point.
        if(!el('selectionPanel').hidden&&screenObscuresPoint(point)){
            const w=frameWidth/zoom,h=frameHeight/zoom;({x,y}=wanted);
            apply({top:Math.max(0,-y),bottom:Math.max(0,y-(530-h)),left:Math.max(0,-x),right:Math.max(0,x-(840-w))});
        }
    };
    new ResizeObserver(()=>{
        const panel=el('selectionPanel');
        document.documentElement.style.setProperty('--selection-offset',panel.hidden?'0px':panel.offsetHeight+6+'px');
    }).observe(el('selectionPanel'));
    map.addEventListener('wheel',e=>{e.preventDefault();scale(e.deltaY<0?1.18:1/1.18,position(e))},{passive:false});
    map.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary)return;
        suppress=false;
        const target=e.target.closest('[data-tag-id],[data-u],[data-asset],[data-city],[data-p]')||map;
        target.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,a:e.clientX,b:e.clientY,x,y,scale:map.getScreenCTM().a,origin:e.shiftKey?position(e):null};
    });
    map.addEventListener('pointermove',e=>{
        if(!drag||e.pointerId!==drag.id)return;
        const dx=e.clientX-drag.a,dy=e.clientY-drag.b;
        if(!suppress&&Math.hypot(dx,dy)<4)return;
        if(!suppress){suppress=true;map.setPointerCapture(e.pointerId)}
        if(drag.origin){
            setLayer('selectionBox',svg('rect',{...dragBounds(e),class:'selection-box'}));
            return;
        }
        x=drag.x-dx/drag.scale;y=drag.y-dy/drag.scale;apply();
    });
    function endDrag(e){
        if(drag?.id!==e.pointerId)return;
        if(drag.origin&&suppress&&e.type==='pointerup'){
            const bounds=dragBounds(e);
            sync();
            const armies=groundForces(state).filter(u=>{
                if(u.side||u.hp<=0)return false;
                const {x,y}=groundPosition(state,u);
                return formationSelected(u.id)||x>=bounds.x&&x<=bounds.x+bounds.width&&y>=bounds.y&&y<=bounds.y+bounds.height;
            });
            setArmySelection(armies);render();
        }
        drag=null;setLayer('selectionBox','');
    }
    window.addEventListener('pointerup',endDrag);
    window.addEventListener('pointercancel',endDrag);
    window.addEventListener('blur',()=>{drag=null;suppress=false;setLayer('selectionBox','')});
    map.addEventListener('click',e=>{if(suppress&&e.detail){e.stopImmediatePropagation();suppress=false}},true);
    new ResizeObserver(fit).observe(map);
    fit();
}
