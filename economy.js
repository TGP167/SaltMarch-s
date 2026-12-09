'use strict';

const resources=['money','steel','fuel','supplies','food','equipment','recruits'];
const resourceNames={money:'Money',steel:'Steel',fuel:'Fuel',supplies:'Supplies',food:'Food',equipment:'Equipment',recruits:'Recruits'};
function resourceImage(key,size=16){return 'art/resources/'+key+'-'+size+'.png'}
function resourceIcon(key,size=16){
    const image=document.createElement('img');image.className='resource-icon';
    image.src=resourceImage(key,size);image.alt='';
    image.width=image.height=size;
    return image;
}
function showPrice(node,price,prefix='',suffix=''){
    const label=prefix+priceText(price)+suffix;
    if(node.dataset.price===label)return;
    node.dataset.price=label;
    node.replaceChildren(prefix);
    for(const key of resources.filter(k=>price[k])){
        if(node.querySelector('.price-resource'))node.append(' · ');
        const item=document.createElement('span'),name=document.createElement('span');
        item.className='price-resource';name.className='visually-hidden';
        name.textContent=' '+resourceNames[key];
        item.append(resourceIcon(key),String(price[key]),name);
        node.append(item);
    }
    if(suffix)node.append(suffix);
}

const moneyFormat=new Intl.NumberFormat('en',{maximumFractionDigits:2});
const resourceAmount=n=>moneyFormat.format(Math.floor((n+1e-8)*100)/100);
const stockRecord=values=>Object.fromEntries(resources.map((key,i)=>[key,values[i]||0]));

function provinceYield(s,p){
    const [tax,material,base]=balance.provinces[p];
    return [tax,material,Math.round(base*(1+balance.industryBonus*(s.sites[p].industry||0)))];
}
// Every province adds Recruits to its owner's pool; a city adds more.
const recruitRate=p=>cityNames[p]?balance.recruits.city:balance.recruits.province;
// An Equipment Factory pays only while it operates: built, and its province not under attack.
const armoryOperating=(s,p)=>Number(s.sites[p]?.armory)>=1&&!s.fights.some(f=>f.province===p);
// Everything a province pays its owner per minute, as a stock record: the one source for income, the panels and the map.
function provinceIncome(s,p){
    const [tax,material,yieldRate]=provinceYield(s,p),rate=stockRecord([]);
    rate.money=tax;
    if(material)rate[material]+=yieldRate;
    if(armoryOperating(s,p))rate.equipment+=balance.armory;
    rate.recruits=recruitRate(p);
    return rate;
}
// What a province pays its owner, worded the same everywhere it is shown.
function provinceIncomeText(s,p){
    const rate=provinceIncome(s,p);
    return resources.filter(key=>rate[key]).map(key=>(key==='money'?'Taxes':resourceNames[key])+' '+rateText(rate[key])).join(' · ');
}
function incomeRates(s,side){
    const rate=stockRecord([]);
    for(const [p,owner] of s.owners.entries()){
        if(owner!==side||!balance.provinces[p])continue;
        const income=provinceIncome(s,p);
        for(const key of resources)rate[key]+=income[key];
    }
    return rate;
}
function advanceTime(s,to){
    const elapsed=(to-s.time)/60000;
    if(elapsed>0)for(const [side,stock] of s.stocks.entries()){
        const rates=incomeRates(s,side);
        for(const key of resources)stock[key]+=elapsed*rates[key];
    }
    s.time=to;
    for(const u of s.assets)if(u.order?.mode==='drive')positionDrive(s,u);
    placeFlights(s);
    recordExploration(s);
}
function designBalance(base,...components){
    const spec=balance.chassis[base]||balance.work[base==='infantry'?'infantry':balance.work[base]?base:'tank'];
    return spec.map((n,i)=>n+components.reduce((sum,key)=>sum+(balance.equipment[key]?.[i]||0),0));
}
function blueprintBalance(design){
    const {base,gun,kit,armor,engine}=design;
    const keys=[artilleryFamily(gun),kit,armor,engine];
    if(modularHull(base)){
        const fitted=tankFitting(design);
        keys.push(fitted.turret==='none'?'emptyMount':fitted.turret);
        if(fitted.gun==='none'&&!roleMounts.includes(fitted.turret))keys.push('noMainGun');
    }
    return designBalance(base,...keys);
}
function workQuote(s,p,kind,design,routeKey){
    const spec=design?blueprintBalance(design):balance.work[kind==='industry'&&s.sites[p].industry?'industry2':kind];
    const extra=kind==='roads'&&routeKey&&roadLevel(s,routeByKey.get(routeKey))===1?balance.secondRoad:[];
    const seconds=((design?.seconds??spec[0])+(extra[0]||0))*
        (kind==='infantry'&&Number(s.sites[p]?.barracks)>=2?balance.barracksTimeMultiplier:1);
    const price=stockRecord(spec.slice(1).map((n,i)=>n+(extra[i+1]||0)));
    // Units also take Food, Equipment and Recruits, set per unit type.
    const [food=0,equipment=0,recruits=0]=balance.recruitment[design?.type??kind]||[];
    price.food+=food;price.equipment+=equipment;price.recruits+=recruits;
    return {seconds,price};
}
function workPrice(s,p,kind,design,routeKey){return workQuote(s,p,kind,design,routeKey).price}
function researchPrice(key){return stockRecord(balance.research[key]?.slice(1)||[])}
function shortages(s,side,price){
    const stock=s.stocks[side],rates=incomeRates(s,side);
    return resources.flatMap(key=>{
        const amount=price[key]-stock[key];
        return amount>1e-8?[{key,amount,wait:rates[key]?amount/rates[key]*60000:Infinity}]:[];
    });
}
function priceText(price){
    return resources.filter(k=>price[k]).map(k=>price[k]+' '+resourceNames[k]).join(' · ');
}
function shortageText(s,side,price){
    const missing=shortages(s,side,price);
    if(!missing.length)return '';
    const wait=Math.max(...missing.map(v=>v.wait));
    return 'Need '+missing.map(({key,amount})=>moneyFormat.format(Math.ceil((amount-1e-8)*100)/100)+' more '+resourceNames[key]).join(' + ')+
        (Number.isFinite(wait)?' · available in '+duration(wait)+' at current income':
            ' · no income for '+missing.filter(v=>!Number.isFinite(v.wait)).map(v=>resourceNames[v.key]).join(', ')+'. Use the resource strip to locate provinces.');
}
function pay(s,side,price){
    const missing=shortages(s,side,price);
    if(missing.length){
        if(side===1)for(const {key} of missing)if(key!=='money'){
            const prior=s.aiNeeds[key];
            s.aiNeeds[key]={count:Math.min(4,(prior&&prior.until>s.time?prior.count:0)+1),until:s.time+2*TRAVEL};
        }
        return false;
    }
    for(const key of resources)s.stocks[side][key]=Math.max(0,s.stocks[side][key]-price[key]);
    return true;
}
function jobRefund(job){
    return stockRecord(resources.map(key=>(job.paid?.[key]||0)*balance.refundRate));
}
function refund(s,side,job){
    const amount=jobRefund(job);
    for(const key of resources)s.stocks[side][key]+=amount[key];
}
function cancelWork(s,p,side,expected){
    const site=s.sites[p];
    if(s.result||!site||s.owners[p]!==side||!expected?.paid||site.job!==expected||expected.side!==side)return false;
    site.job=null;
    refund(s,side,expected);
    return true;
}
function cancelResearch(s,side,slot,expected){
    const jobs=s.labs[side].jobs;
    if(s.result||!expected?.paid||jobs[slot]!==expected)return false;
    jobs[slot]=null;
    refund(s,side,expected);
    return true;
}
