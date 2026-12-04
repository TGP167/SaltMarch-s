'use strict';

const formationTags=new Map();
const tagWidth=25,tagRowHeight=15,tagHealthWidth=4;

function mountFormationTag(id,kind){
    const node=addMapNode(el('formationTags'),svg('g',{
        class:'formation-tag','data-tag-id':id,'data-tag-kind':kind,'aria-hidden':'true'
    },svg('rect',{class:'tag-plate',width:tagWidth,rx:2})+
        svg('g',{class:'tag-rows'})+
        svg('rect',{class:'tag-health-track',x:tagWidth,width:tagHealthWidth,rx:1})+
        svg('rect',{class:'tag-health',x:tagWidth,width:tagHealthWidth,rx:.7})));
    const entry={node,rows:node.querySelector('.tag-rows'),plate:node.querySelector('.tag-plate'),
        track:node.querySelector('.tag-health-track'),bar:node.querySelector('.tag-health')};
    formationTags.set(id,entry);
    return entry;
}

function prepareFormationTag(entry,groups){
    if(entry.groups===groups)return;
    entry.groups=groups;
    entry.height=groups.length*tagRowHeight+2;
    entry.width=tagWidth+6*(Math.max(...groups.map(({count})=>String(count).length))-1);
    setAttr(entry.plate,'width',entry.width);
    setAttr(entry.track,'x',entry.width);
    setAttr(entry.bar,'x',entry.width);
    setAttr(entry.plate,'height',entry.height);
    setAttr(entry.track,'height',entry.height);
    entry.rows.innerHTML=groups.map(({part,count},i)=>{
        const y=1+i*tagRowHeight;
        return svg('image',{class:'tag-silhouette',href:modelImage(part,.58,0),
            x:-2,y:y-4,width:20,height:20})+
            svg('text',{x:entry.width-3,y:y+12,'text-anchor':'end'},count);
    }).join('');
}

function updateFormationTags(s,poses){
    pruneCounters(formationTags,poses.map(({unit})=>unit));
    const view=el('map').getScreenCTM();
    if(!view||view.a<=0)return;
    const labels=cityLabelObstacles(view.a);
    if(!poses.length)return;
    const screenScale=Math.max(.87,Math.min(1.55,Math.pow(view.a/2,.35)));
    const scale=screenScale/view.a;
    const screenBox=({left,right,top,bottom})=>({
        left:left*view.a+view.e,right:right*view.a+view.e,top:top*view.d+view.f,bottom:bottom*view.d+view.f
    });
    const obstacles=[
        ...Object.values(citySites).map(({x,y})=>({left:x-22,right:x+22,top:y-19,bottom:y+19})),
        ...labels
    ].map(screenBox);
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
        const anchors=[pose.x+right+6*scale,pose.x+left-width-6*scale];
        const toBox=(x,y)=>({left:x*view.a+view.e,right:(x+width)*view.a+view.e,
            top:y*view.d+view.f,bottom:(y+height*scale)*view.d+view.f});
        const placements=[];
        for(const [side,x] of anchors.entries()){
            const box=toBox(x,preferredY);
            if(box.left<4||box.right>innerWidth-4)continue;
            const blocked=obstacles.filter(city=>tagsOverlap(box,city));
            const alternatives=[preferredY];
            for(const city of blocked){
                alternatives.push((city.top-3-view.f)/view.d-height*scale,(city.bottom+3-view.f)/view.d);
            }
            for(const y of alternatives){
                const candidate=toBox(x,y);
                if(!obstacles.some(city=>tagsOverlap(candidate,city))){
                    placements.push({x,y,box:candidate,score:Math.abs(preferredY-y)*view.d+side});
                }
            }
        }
        const fallbackX=toBox(anchors[0],preferredY).right<=innerWidth-4?anchors[0]:anchors[1];
        const {x,y,box}=placements.sort((a,b)=>a.score-b.score)[0]||
            {x:fallbackX,y:preferredY,box:toBox(fallbackX,preferredY)};
        const held=pointers.some(id=>node.hasPointerCapture(id));
        const crowded=view.a<1.05&&visible.some(b=>tagsOverlap(box,b));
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
        const fill=height*Math.max(0,Math.min(1,unit.hp/maxHp));
        setAttr(entry.bar,'y',height-fill);
        setAttr(entry.bar,'height',fill);
        setAttr(entry.bar,'fill',fill>height*.50?'#527450':fill>height*.25?'#b18638':'#ab5445');
    }
}

function tagsOverlap(a,b){
    return a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
}
