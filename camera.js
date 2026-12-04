'use strict';
let locateMapPoint;
function screenObscuresPoint(point){
    const p=new DOMPoint(point.x,point.y).matrixTransform(el('map').getScreenCTM());
    return p.x<18||p.x>innerWidth-18||p.y<55||p.y>el('selectionPanel').getBoundingClientRect().top-48;
}
{
    const map=document.getElementById('map');
    let zoom=1,x=0,y=0,drag=null,suppress=false,padding=0;
    const minZoom=.82,maxZoom=4;
    const panMargin={x:68,y:60};
    let frameWidth=840,frameHeight=530,homeX=0,homeY=0;
    function fit(){
        const bounds=map.getBoundingClientRect(),xs=worldLandmass.map(point=>point[0]),ys=worldLandmass.map(point=>point[1]);
        const header=Math.min(bounds.height*.21,bounds.width<700?164:148),footer=45;
        const scale=Math.min((bounds.width-22)/(Math.max(...xs)-Math.min(...xs)),(bounds.height-header-footer)/(Math.max(...ys)-Math.min(...ys)));
        const centerX=x+frameWidth/(2*zoom),centerY=y+frameHeight/(2*zoom);
        frameWidth=bounds.width/scale;frameHeight=bounds.height/scale;
        homeX=(Math.min(...xs)+Math.max(...xs)-frameWidth)/2;
        homeY=(Math.min(...ys)+Math.max(...ys)-frameHeight)/2-(header-footer)/(2*scale);
        x=zoom===1?homeX:centerX-frameWidth/(2*zoom);y=zoom===1?homeY:centerY-frameHeight/(2*zoom);
        apply();
    }
    function apply(){
        const w=frameWidth/zoom,h=frameHeight/zoom;
        const marginX=panMargin.x+padding+Math.max(0,(w-840)/2);
        const marginY=panMargin.y+padding+Math.max(0,(h-530)/2);
        x=Math.max(-marginX,Math.min(840-w+marginX,x));
        y=Math.max(-marginY,Math.min(530-h+marginY,y));
        map.setAttribute('viewBox',[x,y,w,h].join(' '));
        if(el('positionDots')){fitFogToViewport();drawPositionDots(state)}
        el('zoomReset').textContent=Math.round(zoom*100)+'%';
        el('zoomOut').disabled=zoom<=minZoom;el('zoomIn').disabled=zoom>=maxZoom;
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
    el('zoomOut').onclick=()=>scale(1/1.35);el('zoomIn').onclick=()=>scale(1.35);
    el('zoomReset').onclick=()=>{zoom=1;padding=0;fit()};
    locateMapPoint=point=>{
        zoom=Math.max(1.35,zoom);
        padding=530/zoom;
        const bottom=el('selectionPanel').getBoundingClientRect().top-46;
        const target=new DOMPoint(innerWidth/2,Math.max(125,bottom*.56));
        apply();
        const real=target.matrixTransform(map.getScreenCTM().inverse());
        x+=point.x-real.x;y+=point.y-real.y;apply();
    };
    new ResizeObserver(()=>{
        const panel=el('selectionPanel');
        document.documentElement.style.setProperty('--selection-offset',panel.hidden?'0px':panel.offsetHeight+6+'px');
    }).observe(el('selectionPanel'));
    map.addEventListener('wheel',e=>{e.preventDefault();scale(e.deltaY<0?1.18:1/1.18,position(e))},{passive:false});
    map.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary)return;
        suppress=false;
        const target=e.target.closest('[data-tag-id],[data-u],[data-asset],[data-city],[data-city-label],[data-p]')||map;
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
