'use strict';

const statDefinitions={
    health:['Health','Current and maximum formation health.','#e99888',[
        '.##...##.','####.####','#########','#########','.#######.','..#####..','...###...','....#....']],
    speed:['Speed','Base speed on pavement in map units per second. A stack moves at the pace of its slowest member.','#9fd6e5',[
        '.....#...','......#..','..#######','......#..','.....#...','...#.....','..#......','.#####...','..#......']],
    protection:['Protection','Average protection from the crew, chassis and fitted armor before terrain and entrenchment.','#c6d29b',[
        '#########','#.......#','#.#####.#','#.#####.#','#.#####.#','.#.###.#.','..#.#.#..','...#.#...','....#....']],
    antiInfantry:['Anti-infantry','Attack power against standard infantry at full health, organization and supply.','#ead18c',[
        '...###...','...###...','....#....','..#####..','.#..#..#.','....#....','...#.#...','...#.#...','..##.##..']],
    antiArmor:['Anti-armor','Attack power against a standard intact tank at full health, organization and supply.','#edac90',[
        '.........','...#####.','...###...','.#######.','#########','#########','.##.#.##.','.........']],
    range:['Range','Weapon reach in map units.','#9fd6e5',[
        '....#....','..#####..','.#..#..#.','.#.....#.','###.#.###','.#.....#.','.#..#..#.','..#####..','....#....']],
    penetration:['Penetration','Armor rating this weapon can defeat.','#ead18c',[
        '......##.','.....###.','....####.','...###...','..###....','.###.....','###..#...','##...#...','.....#...']],
    time:['Time','Time in simulation seconds.','#e4c784',[
        '..#####..','.#.....#.','#...#...#','#...#...#','#...###.#','#.......#','#.......#','.#.....#.','..#####..']],
    mounts:['Mount points','Equipment capacity on the chassis.','#c6d29b',[
        '.........','###...###','#.#...#.#','###...###','.........','###...###','#.#...#.#','###...###','.........']]
};
const statIcons=new Map();
function statIcon(key){
    if(!statIcons.has(key)){
        const [,,color,pixels]=statDefinitions[key];
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=11;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle=color;
        pixels.forEach((row,y)=>Array.from(row).forEach((pixel,x)=>{
            if(pixel==='#')ctx.fillRect(x+1,y+1,1,1);
        }));
        statIcons.set(key,canvas.toDataURL());
    }
    const icon=makeNode('img','stat-icon');
    icon.alt='';icon.src=statIcons.get(key);
    return icon;
}
function ratedSpeed(part,surface='paved'){
    const {type}=part;
    if(balance.landMobility[type])return driveSpeed(part,{surface});
    if(travelSpeed[type])return travelSpeed[type][surface]*20/CROSSING_SECONDS*(part.speed??1)*
        (surface==='mud'?part.mud??1:1);
    return craft[type]?.[4]??0;
}
function attackRatings(part,close){
    return [partAttack(part,{}, {type:'infantry'},close),partAttack(part,{}, {type:'tank'},close)];
}
function statNumber(value){return String(Number(value.toFixed(1)))}
function distinctStats(values){
    return [...new Set(values.filter(Number.isFinite))].sort((a,b)=>a-b).map(statNumber).join(' / ');
}
function formationStats(formation,live=false){
    const parts=roster(formation),close=!!formation.fight;
    const max=formation.maxHp??parts.reduce((sum,part)=>sum+part.maxHp,0);
    const power=parts.map(part=>attackRatings(part,close));
    const range=distinctStats(parts.map(part=>{
        if(artilleryType(part.type)&&landWeapon(part)||lightSupportVehicle(part)&&vehicleWeapon(part))return missionRadius(part);
        if(craft[part.type]?.[1]==='dock')return missionRadius(part);
    }));
    return {
        health:live?`${formation.hp} / ${max}`:String(max),
        speed:Math.min(...parts.map(part=>ratedSpeed(part))).toFixed(2),
        protection:statNumber(parts.reduce((total,part)=>total+partProtection(part),0)/parts.length),
        antiInfantry:statNumber(power.reduce((total,row)=>total+row[0],0)),
        antiArmor:statNumber(power.reduce((total,row)=>total+row[1],0)),
        range,
        penetration:distinctStats(parts.map(weaponPenetration))
    };
}
function statTile(key,value,selection){
    const [label,definition]=statDefinitions[key];
    const item=makeNode('span','class-stat');
    item.dataset.stat=key;
    item.title=definition;
    const number=makeNode('b','',value);
    if(selection&&key==='health')number.id='unitHealth';
    item.append(statIcon(key),makeNode('span','stat-label',label),number);
    return item;
}
function renderCombatStats(container,formation,live=false){
    const stats=formationStats(formation,live),key=JSON.stringify(stats);
    if(container.dataset.values===key)return;
    container.dataset.values=key;
    container.replaceChildren(...Object.entries(stats).filter(([,value])=>value!=='')
        .map(([stat,value])=>statTile(stat,value,container.id==='unitStats')));
}
function renderAttackBreakdown(container,formation){
    const parts=roster(formation),groups=new Map();
    container.hidden=parts.length<2;
    if(container.hidden)return;
    for(const part of parts){
        const name=typeLabel(part),gun=landWeapon(part)?.gun;
        const weapon=fittingNames[gun]||gun||'';
        const ratings=attackRatings(part,!!formation.fight);
        const key=JSON.stringify([name,weapon,ratings]);
        const entry=groups.get(key);
        if(entry)entry.count++;
        else groups.set(key,{name,weapon,ratings,count:1});
    }
    const rows=[...groups.values()],key=JSON.stringify(rows);
    if(container.dataset.rows===key)return;
    container.dataset.rows=key;
    container.replaceChildren(...rows.map(({name,weapon,ratings,count})=>{
        const row=makeNode('div','attack-row');
        const label=makeNode('span','attack-contributor',name+(count>1?' ×'+count:''));
        if(weapon)label.title=weapon;
        row.append(label,...['antiInfantry','antiArmor'].map((stat,i)=>{
            const value=statNumber(ratings[i]*count);
            const cell=makeNode('span','attack-value');
            cell.title=statDefinitions[stat][0]+' contribution';
            cell.append(statIcon(stat),makeNode('b','',value));
            return cell;
        }));
        return row;
    }));
}
