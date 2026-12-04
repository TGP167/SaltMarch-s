'use strict';

let chosenResource=null,resourceOverlay=null,lastResourceOwners='';
const resourceButtons=new Map();

function initResources(){
    const strip=el('resourceStrip'),dialog=el('resourceWindow');
    for(const key of resources){
        const b=makeNode('button','resource-chip'),label=makeNode('span','resource-label',resourceNames[key]);
        label.prepend(resourceIcon(key,32));
        const value=makeNode('output'),rate=makeNode('small');
        b.append(label,value,rate);
        b.onclick=()=>{sync();chosenResource=key;lastResourceOwners='';refreshResources();dialog.showModal()};
        strip.append(b);resourceButtons.set(key,{value,rate,b});
    }
    el('resourceClose').onclick=()=>dialog.close();
    el('resourceToggle').onclick=()=>{
        resourceOverlay=resourceOverlay===chosenResource?null:chosenResource;
        refreshResources();
        dialog.close();
    };
}
function clearResourceView(){
    chosenResource=resourceOverlay=null;
    lastResourceOwners='';
}
function refreshResources(){
    const rates=incomeRates(state,0);
    for(const [key,{value,rate,b}] of resourceButtons){
        setText(value,resourceAmount(state.stocks[0][key]));
        setText(rate,'+'+rates[key]+'/min');
        setAttr(b,'aria-pressed',resourceOverlay===key);
    }
    if(chosenResource){
        setText(el('resourceTitle'),resourceNames[chosenResource]+' income');
        setText(el('resourceSummary'),resourceAmount(state.stocks[0][chosenResource])+' in stock · '+rates[chosenResource]+'/min from Tidewatch provinces');
        setText(el('resourceToggle'),resourceOverlay===chosenResource?'Clear map highlight':'Highlight on map');
        const ownerKey=chosenResource+state.owners.join('')+state.sites.map(site=>site.industry).join('');
        if(lastResourceOwners!==ownerKey){
            lastResourceOwners=ownerKey;
            const list=el('resourceProvinces');
            list.replaceChildren();
            const indices=balance.provinces.flatMap(([,material],i)=>chosenResource==='money'||material===chosenResource?[i]:[]);
            indices.sort((a,b)=>state.owners[a]-state.owners[b]);
            for(const i of indices){
                const [tax,,rate]=provinceYield(state,i),row=makeNode('div','resource-province');
                row.append(makeNode('span','',provinceTitle(i)+' · '+sideName(state.owners[i])),
                    makeNode('b','', '+'+(chosenResource==='money'?tax:rate)+'/min'));
                const locate=makeNode('button','','Locate');
                locate.onclick=()=>{el('resourceWindow').close();inspect(i);locateMapPoint(citySites[i]||provinces[i]);};
                row.append(locate);list.append(row);
            }
        }
    }
    if(el('terrainLayer').dataset.resource===(resourceOverlay||''))return;
    el('terrainLayer').dataset.resource=resourceOverlay||'';
    for(const [i,node] of Array.from(el('terrainLayer').children).entries())
        node.classList.toggle('resource-highlight',resourceOverlay==='money'||resourceOverlay===balance.provinces[i][1]);
}
