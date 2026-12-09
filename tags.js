'use strict';

const formationTags=new Map();
const tagWidth=27,tagRowHeight=15,tagHealthWidth=0;

function mountFormationTag(id,kind){
    const node=addMapNode(el('formationTags'),svg('g',{
        class:'formation-tag','data-tag-id':id,'data-tag-kind':kind,'aria-hidden':'true'
    // A dark plate pinned beside the unit: a pointer at the unit, a side-colour stripe, then silhouette and count.
    },svg('path',{class:'tag-pointer'})+svg('rect',{class:'tag-plate',width:tagWidth,rx:2.5})+
        svg('rect',{class:'tag-stripe',x:1.2,y:1.2,width:2.4,rx:.8})+
        svg('g',{class:'tag-rows'})));
    const entry={node,rows:node.querySelector('.tag-rows'),plate:node.querySelector('.tag-plate'),
        pointer:node.querySelector('.tag-pointer'),stripe:node.querySelector('.tag-stripe')};
    formationTags.set(id,entry);
    return entry;
}

function prepareFormationTag(entry,groups){
    if(entry.groups===groups)return;
    entry.groups=groups;
    entry.height=groups.length*tagRowHeight+2;
    entry.width=tagWidth+6*(Math.max(...groups.map(({count})=>String(count).length))-1);
    setAttr(entry.plate,'width',entry.width);
    setAttr(entry.plate,'height',entry.height);
    setAttr(entry.stripe,'height',entry.height-2.4);
    setAttr(entry.pointer,'d','M0 '+(entry.height/2-3.5)+'L-4.5 '+entry.height/2+'L0 '+(entry.height/2+3.5)+'Z');
    entry.rows.innerHTML=groups.map(({part,count},i)=>{
        const y=1+i*tagRowHeight;
        return svg('image',{class:'tag-silhouette',href:modelImage(part,.58,0),
            x:5,y:y+.5,width:13,height:13})+
            svg('text',{x:entry.width-3,y:y+12,'text-anchor':'end'},count);
    }).join('');
    // Crop each silhouette to the model so it sits inside its row of the plate.
    for(const image of entry.rows.querySelectorAll('image'))fittedSrc(image.getAttribute('href'),src=>image.setAttribute('href',src));
}

function updateFormationTags(s,poses){
    pruneCounters(formationTags,poses.map(({unit})=>unit));
    const view=el('map').getScreenCTM();
    // "Low zoom" is relative to the home view, which fills the screen and is as far out as the camera goes.
    const frame=el('map').getBoundingClientRect(),lowZoom=view.a<1.05*Math.max(frame.width/840,frame.height/530);
    if(!view||view.a<=0)return;
    cityLabelObstacles(view.a);   // also sizes the city labels for this zoom
    if(!poses.length)return;
    const screenScale=Math.max(.87,Math.min(1.55,Math.pow(view.a/2,.35)));
    const scale=screenScale/view.a;
    const screenBox=({left,right,top,bottom})=>({
        left:left*view.a+view.e,right:right*view.a+view.e,top:top*view.d+view.f,bottom:bottom*view.d+view.f
    });
    const ordered=poses.slice().sort((a,b)=>Number(formationSelected(b.unit.id))-Number(formationSelected(a.unit.id)));
    const visible=[],pointers=[...heldPointers],coincident=new Map();
    for(const {unit,pose,groups,left,right,kind,maxHp} of ordered){
        const entry=formationTags.get(unit.id)||mountFormationTag(unit.id,kind);
        if(entry.fullGroups!==groups){
            entry.fullGroups=groups;
            entry.summary=[{part:groups[0].part,count:groups.reduce((total,g)=>total+g.count,0)}];
        }
        const chosen=formationSelected(unit.id);
        const distant=view.a<.85&&!chosen&&groups.length>1;
        prepareFormationTag(entry,distant?entry.summary:groups);
        entry.node.classList.toggle('compact-tag',distant);

        const {node,height}=entry,width=(entry.width+tagHealthWidth)*scale;
        let offset=0;
        if(unit.groupMarch||groupSelection.has(unit.id)){
            const position=[pose.x.toFixed(5),pose.y.toFixed(5)].join('/');
            offset=coincident.get(position)||0;
            coincident.set(position,offset+height+4);
        }
        const preferredY=pose.y-4-height*scale/2+offset*scale;
        // Locked to the unit: always the same spot on its right, so it travels with the unit instead of hopping
        // around city names.
        const x=pose.x+right+7*scale,y=preferredY;
        const box=screenBox({left:x,right:x+width,top:y,bottom:y+height*scale});
        const held=pointers.some(id=>node.hasPointerCapture(id));
        const crowded=lowZoom&&visible.some(b=>tagsOverlap(box,b));
        const show=chosen||held||!!unit.withdrawal||!crowded;
        setAttr(node,'visibility',show?'visible':'hidden');
        if(show)visible.push(box);
        setAttr(node,'transform','translate('+x+' '+y+') scale('+scale+')');
        node.classList.toggle('selected-tag',chosen);
        setAttr(node,'aria-pressed',chosen);
        node.classList.toggle('engaged-tag',!!unit.fight);
        if(unit.withdrawal){
            entry.withdrawal??=addMapNode(node,svg('g',{class:'withdrawal-tag'},
                svg('rect',{x:0,y:-16,width:96,height:14,rx:2})+svg('text',{x:5,y:-5})));
            setText(entry.withdrawal.lastElementChild,withdrawalCountdown(s,unit));
        }else if(entry.withdrawal){
            entry.withdrawal.remove();entry.withdrawal=null;
        }
        node.classList.toggle('enemy-tag',!!unit.side);
    }
}

function tagsOverlap(a,b){
    return a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
}
