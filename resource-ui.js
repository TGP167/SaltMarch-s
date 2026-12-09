'use strict';

let chosenResource=null,resourceOverlay=null,lastResourceOwners='';
const resourceButtons=new Map();

function initResources(){
    const strip=el('resourceStrip'),dialog=el('resourceWindow');
    for(const key of resources){
        const b=makeNode('button','resource-chip'),label=makeNode('span','resource-label');
        label.append(resourceIcon(key,32),makeNode('span','resource-name',resourceNames[key]));
        b.title=resourceNames[key];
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
        setText(value,moneyFormat.format(Math.floor(state.stocks[0][key]+1e-8)));
        setText(rate,rateText(rates[key]));
        setAttr(b,'aria-pressed',resourceOverlay===key);
    }
    if(chosenResource){
        setText(el('resourceTitle'),resourceNames[chosenResource]+' income');
        setText(el('resourceSummary'),resourceAmount(state.stocks[0][chosenResource])+' in stock · '+rateText(rates[chosenResource])+' from Tidewatch provinces');
        setText(el('resourceToggle'),resourceOverlay===chosenResource?'Clear map highlight':'Highlight on map');
        const ownerKey=chosenResource+state.owners.join('')+state.sites.map((site,i)=>site.industry+'/'+armoryOperating(state,i)).join('');
        if(lastResourceOwners!==ownerKey){
            lastResourceOwners=ownerKey;
            const list=el('resourceProvinces');
            list.replaceChildren();
            const indices=provinces.map(p=>p.id).filter(i=>provinceIncome(state,i)[chosenResource]>0);
            indices.sort((a,b)=>state.owners[a]-state.owners[b]);
            for(const i of indices){
                const row=makeNode('div','resource-province');
                row.append(makeNode('span','',provinceTitle(i)+' · '+sideName(state.owners[i])),
                    makeNode('b','',rateText(provinceIncome(state,i)[chosenResource])));
                const locate=makeNode('button','','Locate');
                locate.onclick=()=>{el('resourceWindow').close();inspect(i);locateMapPoint(citySites[i]||provinces[i]);};
                row.append(locate);list.append(row);
            }
        }
    }
    const overlayKey=(resourceOverlay||'')+(resourceOverlay?lastResourceOwners:'');
    if(el('terrainLayer').dataset.resource===overlayKey)return;
    el('terrainLayer').dataset.resource=overlayKey;
    for(const [i,node] of Array.from(el('terrainLayer').children).entries())
        node.classList.toggle('resource-highlight',!!resourceOverlay&&provinceIncome(state,i)[resourceOverlay]>0);
}
