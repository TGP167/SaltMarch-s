// Run with node --test tests/playtest.cjs. Playwright and Chromium are test-only.
const assert = require('node:assert/strict');
const {after, before, test} = require('node:test');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.SALTMARCH_PLAYWRIGHT || 'playwright');

const game = pathToFileURL(resolve(__dirname, '../index.html')).href;
const referenceScreenshots=process.env.SALTMARCH_REFERENCE_SCREENSHOTS;
let browser;
before(async () => {
    browser = await chromium.launch({
        executablePath: process.env.SALTMARCH_CHROMIUM || undefined
    });
});
after(async () => { await browser?.close(); });

async function campaign(run, viewport = {width: 1920, height: 1080}) {
    const context = await browser.newContext({viewport});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.clock.install();
        await page.goto(game);
        await run(page);
        assert.deepEqual(errors, []);
    } finally {
        await context.close();
    }
}
async function mapScreen(page, x, y) {
    return page.evaluate(([x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform(el('map').getScreenCTM());
        return {x: point.x, y: point.y};
    }, [x, y]);
}
async function clickMap(page, x, y) {
    const point = await mapScreen(page, x, y);
    await page.mouse.click(point.x, point.y);
}
async function clickCity(page, province) {
    const point = await page.evaluate(i => {
        const city = document.querySelector('[data-city="'+i+'"]');
        const point = new DOMPoint(10, 0).matrixTransform(city.getScreenCTM());
        return {x: point.x, y: point.y};
    }, province);
    await page.mouse.click(point.x, point.y);
}
async function pickConstruction(page,key){
    await page.locator('[data-construction="'+key+'"]').click();
    return page.locator('#buildSelected');
}
function ground(page, id) {
    return page.locator('[data-u="' + id + '"] .counter-hit');
}
function stateTime(page) {
    return page.evaluate(() => state.time);
}
function text(page, id) {
    return page.locator('#' + id).textContent();
}

test('moving counters, focused commands and terrain survive updates, and one click issues each order', async () => {
    await campaign(async page => {
        await page.evaluate(() => {
            window.provinceNode = document.querySelector('[data-p="4"]');
            window.cityNode = document.querySelector('[data-city="4"]');
        });
        await ground(page, 'u0').click();
        assert.match(await text(page, 'selectionTitle'), /Breakwater Infantry/);
        await page.locator('#cmdmove').focus();
        await page.clock.runFor(2200);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'cmdmove');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#cmdmove').getAttribute('aria-pressed'), 'true');
        await clickCity(page,1);
        await page.locator('#commitMove').click();
        assert.match(await text(page, 'selectionNotice'), /Order issued/);
        assert.ok(await page.locator('#groundRoutes [stroke="#56b8ff"]').count());

        await page.locator('#clearSelection').click();
        assert.equal(await page.evaluate(()=>selected),null);
        await page.clock.runFor(2300);
        const rect = await ground(page, 'u0').boundingBox();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.mouse.down();
        const old = await page.evaluate(() => {
            window.movingNode = document.querySelector('[data-u="u0"]');
            return {t: state.time, pose: movingNode.getAttribute('transform')};
        });
        await page.clock.runFor(3200);
        const during = await page.evaluate(() => ({
            connected: movingNode.isConnected,
            pose: movingNode.getAttribute('transform'),
            t: state.time
        }));
        assert.ok(during.connected && during.t - old.t >= 3000);
        assert.notEqual(during.pose, old.pose);
        await page.mouse.up();
        assert.equal(await page.evaluate(() => selected), 'u0');

        await page.locator('#cmdStop').click();
        assert.match(await text(page, 'selectionNotice'), /Holding position/);
        const stop = await page.evaluate(() => {
            const unit = state.units.find(v => v.id === 'u0');
            return unitPose(state, unit);
        });
        await page.clock.runFor(1300);
        assert.deepEqual(await page.evaluate(() => unitPose(state, state.units.find(v => v.id === 'u0'))), stop);
        const nodes = await page.evaluate(() => ({
            province: provinceNode === document.querySelector('[data-p="4"]'),
            city: cityNode === document.querySelector('[data-city="4"]')
        }));
        assert.deepEqual(nodes, {province:true, city:true});
    });
});

test('drag suppresses orders, campaign pause and hidden-tab clock suspend cleanly', async () => {
    await campaign(async page => {
        await page.locator('#zoomIn').click();
        const camera = await page.locator('#map').getAttribute('viewBox');
        const t = await stateTime(page);
        await page.mouse.move(950,525);
        await page.mouse.down();
        await page.mouse.move(1050,565,{steps: 4});
        await page.clock.runFor(2300);
        await page.mouse.up();
        assert.notEqual(await page.locator('#map').getAttribute('viewBox'),camera);
        assert.ok(await stateTime(page)-t>=2100);
        assert.equal(await page.evaluate(() => inspected), null);
        await page.locator('#zoomReset').click();
        assert.equal(await page.locator('#map').getAttribute('viewBox'),'0 0 840 530');

        await ground(page,'u0').click();
        await page.locator('#cmdmove').click();
        await clickCity(page,1);
        await page.locator('#commitMove').click();
        assert.ok(await page.evaluate(()=>[0,1].every(side=>state.units.some(u=>u.side===side&&state.orders[u.id]))));
        await page.locator('#pause').click();
        const paused = await page.evaluate(() => [state.time,...state.units.map(u=>unitPose(state,u))]);
        await page.clock.runFor(2900);
        assert.deepEqual(await page.evaluate(() => [state.time,...state.units.map(u=>unitPose(state,u))]),paused);
        await page.locator('#pause').click();
        await page.clock.runFor(1500);
        assert.ok(await stateTime(page)-paused[0]<1700);

        // Playwright's headless pages stay visible on tab switches. Exercise the
        // browser visibility event with a suspended clock and a second page.
        const other = await page.context().newPage();
        await other.bringToFront();
        await page.evaluate(()=>{
            Object.defineProperty(document,'hidden',{configurable:true,value:true});
            document.dispatchEvent(new Event('visibilitychange'));
        });
        const hidden=await stateTime(page);
        await page.clock.fastForward(60000);
        assert.equal(await stateTime(page),hidden);
        await page.bringToFront();
        await page.evaluate(()=>{
            delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.clock.runFor(1200);
        const elapsed=await stateTime(page)-hidden;
        assert.ok(elapsed>=1000&&elapsed<1400);
    },{width:1024,height:640});
});

test('research branches, class input, and production work through the offline interface', async () => {
    await campaign(async page => {
        const lab=page.locator('#lab');
        await page.locator('#research').click();
        const branch=lab.getByRole('tab',{name:'Armoured'});
        await branch.click();
        await lab.getByRole('button',{name:/Standard gun/}).click();
        assert.equal(await lab.locator('#startTech').isDisabled(),true);
        await lab.getByRole('button',{name:/Light Tank Chassis/}).click();
        await page.locator('#startTech').click();
        const tech=lab.getByRole('button',{name:/Light Tank Chassis/});
        const rect=await tech.boundingBox();
        await page.evaluate(()=>{window.lightNode=techButtons.get('light').card});
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.mouse.down();
        await page.clock.runFor(12500);
        assert.equal(await page.evaluate(()=>lightNode===document.activeElement&&lightNode.isConnected),true);
        assert.equal(await tech.getAttribute('data-stage'),'Complete');
        await page.mouse.up();
        await learn(page,'Armoured','lightTurret');
        await lab.getByRole('button',{name:/Standard gun/}).click();
        await page.locator('#startTech').click();
        await page.clock.runFor(6200);
        await page.locator('#classes').click();
        await pickPart(page,'base','light');
        await pickPart(page,'turret','lightTurret');
        await pickPart(page,'gun','standard');
        await page.locator('#designName').fill('Kestrel Guard');
        await page.clock.runFor(1300);
        assert.equal(await page.locator('#designName').inputValue(),'Kestrel Guard');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'designName');
        assert.equal(await page.locator('#estimate [data-stat=health] b').textContent(),'95');
        assert.match(await text(page,'designFacility'),/12s production/);
        await page.locator('#saveDesign').click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        assert.equal(await lab.locator('[data-tech=standard]').getAttribute('aria-pressed'),'true');
        await page.locator('#exitLab').click();

        await clickCity(page,4);
        assert.match(await text(page,'selectionTitle'),/Highwatch City/);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        await page.clock.runFor(20400);
        assert.ok(await page.evaluate(()=>state.sites[4].factory));

        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        assert.equal(await page.getByRole('tab',{name:'Tank Factory'}).getAttribute('aria-selected'),'true');
        const produce=page.getByRole('button',{name:/Kestrel Guard/});
        await produce.focus();
        await page.clock.runFor(1200);
        assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),/Kestrel Guard/);
        await produce.click();
        assert.match(await text(page,'selectionStatus'),/Produce Kestrel Guard/);
        await page.keyboard.press('Escape');
        await page.clock.runFor(12400);
        const unit=await page.evaluate(()=>state.units.find(u=>roster(u).some(p=>p.name==='Kestrel Guard'))?.id);
        assert.ok(unit);
        const formation=page.locator('[data-u="'+unit+'"]');
        await formation.focus();
        await page.keyboard.press('Enter');
        await page.locator('#cmdmove').click();
        await clickCity(page,1);
        await page.locator('#commitMove').click();
        assert.ok(await page.evaluate(id=>!!state.orders[id],unit));
    },{width:1024,height:640});
});

test('infantry, mixed tanks and road support march, stop, and reroute without jumping', async () => {
    await campaign(async page => {
        const failures=await page.evaluate(()=>{
            const failures=[],check=(valid,message)=>{if(!valid)failures.push(message)};
            const same=(a,b)=>gap(a,b)<.001;
            const r=routeList[0],from=r.a,to=r.b;
            const mid=t=>({a:from,b:to,t});
            const quiet=()=>Object.assign(fresh(),{units:[],orders:{},nextAI:Infinity});
            const far=12; // Several legs away without passing through a victory capital.
            for(const type of ['infantry','tank']){
                const s=quiet(),part={...unitStats[type],id:type,type,name:type,side:0,
                    base:type==='tank'?'heavy':undefined,speed:type==='tank'?.7:1,support:0};
                const u={id:type,side:0,pos:from};
                configureGroup(u,type==='tank'?[part,{...part,id:'light',base:'light',speed:1.15}]:[part],part.maxHp);
                s.units.push(u);
                check(navigate(s,u,far),type+' distant march');
                const firstLeg=s.orders[u.id];
                check(firstLeg.duration===marchTime(s,u,routeBetween(u.pos,firstLeg.to)),type+' uses stack speed');
                for(let leg=0;leg<provinces.length&&s.orders[u.id];leg++)tick(s,s.orders[u.id].end);
                check(u.pos===far,type+' completes distant march');
                u.pos=from;
                check(navigate(s,u,mid(.5)),type+' halfway march');
                const first=s.orders[u.id];
                tick(s,first.end);
                const pose=unitPose(s,u);
                check(same(pose,sampleRoute(r,from,.5))&&s.orders[u.id].held,type+' rests at road midpoint');
                check(navigate(s,u,mid(.8))&&same(pose,unitPose(s,u)),type+' forward reroute');
                tick(s,s.time+s.orders[u.id].duration*.12);
                holdPosition(s,u);
                const parked=unitPose(s,u);
                s.roadLevels[roadKey(r)]=2;
                check(navigate(s,u,mid(.2))&&same(parked,unitPose(s,u)),type+' reverse reroute');
                check(s.orders[u.id].duration<first.duration,type+' improved roads speed later orders');
                tick(s,s.orders[u.id].end);
                check(same(unitPose(s,u),sampleRoute(r,from,.2)),type+' reaches reverse destination');
                check(navigate(s,u,from),type+' returns to origin');
                tick(s,s.orders[u.id].end);
                check(!s.orders[u.id]&&u.pos===from,type+' arrives at a province');
                check(!navigate(s,u,null)&&!navigate(s,u,mid(Infinity)),type+' rejects invalid destinations');
            }
            for(const type of ['gun','wheelgun','scout','carrier']){
                const distant=quiet(),driver=deploy(distant,type,from,0);
                check(issueMission(distant,driver,'drive',far,provinces[far]),type+' distant march');
                for(let i=0;i<2000&&driver.order;i++)tick(distant,distant.time+250);
                check(driver.pos===far&&!driver.order,type+' completes distant march');
                const s=quiet(),u=deploy(s,type,from,0);
                issueMission(s,u,'drive',far,provinces[far]);
                stopSupport(u);
                check(!u.edge,type+' immediate stop stays in province');
                check(issueMission(s,u,'drive',mid(.5),null),type+' halfway march');
                const initial={x:u.x,y:u.y},oldSpeed=drivePace(s,u,r);
                s.roadLevels[roadKey(r)]=2;
                check(same(u,initial),type+' upgrade preserves current position');
                tick(s,250);
                const progress=roadDistance(driveProfile(s,u,r),250);
                check(Math.abs(u.edge.t-progress)<1e-8,type+' applies the upgraded speed from the same point');
                while(u.order)tick(s,s.time+250);
                const pose={x:u.x,y:u.y};
                check(same(pose,sampleRoute(r,from,.5)),type+' reaches halfway point');
                check(issueMission(s,u,'drive',mid(.8),null)&&same(u,pose)&&drivePace(s,u,r)>oldSpeed,type+' forward reroute at new speed');
                tick(s,s.time+250);
                stopSupport(u);
                const parked={x:u.x,y:u.y};
                tick(s,s.time+500);
                check(same(u,parked),type+' stop preserves road position');
                check(issueMission(s,u,'drive',mid(.2),null)&&same(u,parked),type+' reverse reroute');
                while(u.order)tick(s,s.time+250);
                check(same(u,sampleRoute(r,from,.2)),type+' reaches reverse destination');
            }
            return failures;
        });
        assert.deepEqual(failures,[]);
    });
});

test('road reinforcements, simultaneous arrivals and damaged custom stacks preserve combat and roster state', async () => {
    await campaign(async page => {
        const failures=await page.evaluate(()=>{
            const failures=[],check=(valid,message)=>{if(!valid)failures.push(message)};
            const setup=()=>Object.assign(fresh(),{units:[],orders:{},nextAI:Infinity});
            const add=(s,id,pos,side,attack=12,hp=80)=> {
                const u={id,name:id,pos,side,attack,hp,maxHp:80,infantry:1,tanks:0,type:'infantry'};
                s.units.push(u);return u;
            };
            const s=setup(),r=routeList[0],a=add(s,'a',r.a,0,16),b=add(s,'b',r.b,1,12,55);
            dispatch(s,a,r.b);dispatch(s,b,r.a);
            const half=s.orders.a.duration/2;
            tick(s,half);
            check(s.fights.length===1&&a.fight===b.fight,'opposing marchers meet in one road fight');
            check(a.hp===80&&b.hp===55,'contact deals no instant damage');
            const reinforce=add(s,'c',r.a,0,32);
            navigate(s,reinforce,{a:r.a,b:r.b,t:.8});
            const o=s.orders.c;
            o.from=.48;o.end=s.time+o.duration*(o.goal-o.from);
            const meet=s.time+.02*o.duration;
            tick(s,meet+.01);
            check(reinforce.fight===a.fight,'reinforcements join the existing road fight');
            tick(s,s.fights[0].next);
            check(a.hp<80&&b.hp<55&&a.hp>60&&b.hp>20&&a.organization<100&&b.organization<a.organization,
                'first timed volley simultaneously reduces organization and strength');
            for(let i=0;s.fights.length&&i<20;i++)tick(s,s.fights[0].next);
            check(!s.fights.length&&b.hp===0&&!s.units.includes(b)&&!s.orders.b&&!a.fight&&s.orders.a.end>s.time,
                'the destroyed unit is removed and the winner continues its order');
            check(fraction(s,s.orders.a)>=.5,'survivor resumes at the contact point');

            const arrivalsState=setup(),junction=r.a;
            const approaches=routeList.filter(e=>e.a===junction||e.b===junction).slice(0,2);
            const arrivals=approaches.map((e,side)=>add(arrivalsState,'arrival'+side,e.a===junction?e.b:e.a,side));
            for(const unit of arrivals){
                dispatch(arrivalsState,unit,junction);
                const order=arrivalsState.orders[unit.id];
                order.start=16000-order.duration;order.end=16000;
            }
            tick(arrivalsState,16000);
            check(arrivalsState.fights.length===1&&arrivalsState.fights[0].province===junction&&arrivals.every(u=>u.fight),
                'simultaneous arrivals start one province fight');

            const city=setup();city.owners[4]=0;
            city.sites[4].factory=true;
            city.labs[0].known=['light','standard','heavy','cannon','secondary'];
            const heavy=blueprint(city,0,'Heavy Guard','heavy','cannon','secondary');
            const light=blueprint(city,0,'Light Guard','light','standard','none');
            check(heavy&&light&&!blueprint(city,0,'Overweight','light','cannon','none'),'mount capacity enforced');
            for(const [i,design] of [heavy,light,light].entries()){
                const u={...design,id:'tank'+i,side:0,pos:4,infantry:0,tanks:1,hp:30+i*10,pace:{tank:design.speed}};
                city.units.push(u);
            }
            stackAt(city,4);
            const stack=city.units[0];
            check(city.units.length===1&&stack.hp===120&&stack.attack===heavy.attack+2*light.attack&&stack.pace.tank===heavy.speed,
                'damaged custom tanks merge with correct HP, attack and pace');
            check(visualRoster(stack).map(u=>u.base).join(',')==='heavy,light','one heavy and one light model');
            const group=splitArmy(city,stack,['tank0']);
            check(group.hp+stack.hp===120&&group.attack+stack.attack===heavy.attack+2*light.attack,
                'splitting conserves group HP and attack');
            check(group.name==='Heavy Guard'&&group.gun==='cannon'&&group.kit==='secondary'&&stack.pace.tank===light.speed,
                'split preserves name, equipment and speed');
            const exits=routeList.filter(e=>e.a===4||e.b===4).slice(0,2).map(e=>e.a===4?e.b:e.a);
            check(navigate(city,stack,exits[0])&&navigate(city,group,exits[1])&&city.orders[group.id].to!==city.orders[stack.id].to,
                'split groups march independently');
            const foot=setup();
            for(let i=0;i<4;i++)add(foot,'infantry'+i,4,0);
            stackAt(foot,4);
            check(foot.units[0].infantry===4&&visualRoster(foot.units[0]).length===1,'four identical infantry draw one model');

            const cancelled=blueprint(city,0,'Cancelled Armor','light','standard','none');
            city.labs[0].designs.push(cancelled);
            check(startWork(city,4,'tank',0,cancelled),'saved tank production begins');
            tick(city,4000);
            capture(city,4,1);
            tick(city,13000);
            check(!city.sites[4].job&&!city.units.flatMap(roster).some(u=>u.name==='Cancelled Armor'),'capture cancels the production job');
            return failures;
        });
        assert.deepEqual(failures,[]);
    });
});

test('air, artillery, cargo and navy orders use the expected ranges and timing', async () => {
    await campaign(async page => {
        const failures=await page.evaluate(()=>{
            const failures=[],check=(valid,message)=>{if(!valid)failures.push(message)};
            Object.assign(campaignBranches,{aviation:true,naval:true});
            const setup=()=>Object.assign(fresh(),{units:[],orders:{},nextAI:Infinity});
            const target=(s,p,side,id)=>{const u={...fresh().units[0],id,pos:p,side};s.units.push(u);return u};
            const s=setup(),base=4,jet=deploy(s,'jet',base,0),origin=rangeOrigin(jet);
            const boundary=(u,d)=>({x:rangeOrigin(u).x+d,y:rangeOrigin(u).y});
            const hostile=deploy(s,'lift',base,1);
            check(!issueMission(s,jet,'patrol',null,boundary(jet,missionRadius(jet)-17)),'patrol orbit must fit inside the ring');
            check(issueMission(s,jet,'patrol',null,origin),'fighter patrol accepted');
            tick(s,250);
            check(hostile.hp<craft.lift[2],'fighter patrol engages hostile aircraft');
            const infantry=target(s,base,1,'hostileFoot');
            check(!issueMission(s,jet,'strike',null,boundary(jet,missionRadius(jet)+1)),'strike outside ring rejected');
            check(issueMission(s,jet,'strike',base,origin),'fighter strike accepted');
            tick(s,3500);
            check(infantry.hp<80&&!jet.order,'strike deals damage then completes');

            const g=setup(),gun=deploy(g,'gun',base,0),enemy=target(g,5,1,'bombardment');
            deploy(g,'scout',8,0);
            tick(g,250);
            check(gun.shot.time===250&&enemy.hp===80,'automatic shell launches before damage');
            tick(g,gun.shot.landsAt);
            check(enemy.hp===56,'first shell deals damage at landing');
            tick(g,1250);
            check(enemy.hp===56,'gun respects volley cooldown');
            enemy.pos=7;
            tick(g,6500);
            check(enemy.hp===56&&gun.shot.time===250,'out of range ends further shots');
            gun.longGun=true;
            check(missionRadius(gun)===270,'long gun has greater range');

            const haul=setup(),lift=deploy(haul,'lift',base,0),cargo=deploy(haul,'gun',base,0);
            const friendly=provinces.findIndex((p,i)=>i!==base&&!haul.owners[i]&&gap(p,lift)<missionRadius(lift));
            check(loadCargo(haul,lift,cargo)&&!haul.assets.includes(cargo),'helicopter loads and removes towed gun');
            check(issueMission(haul,lift,'fly',friendly,provinces[friendly])&&!unloadCargo(haul,lift),'in-flight unloading rejected');
            tick(haul,10000);
            check(unloadCargo(haul,lift)&&cargo.pos===friendly&&haul.assets.includes(cargo),'gun unloads at friendly landing point');
            check(gap(rangeOrigin(lift),provinces[friendly])===0,'lift range recenters on its landing point');
            const foot=target(haul,friendly,0,'transportedFoot');
            const carrier=deploy(haul,'carrier',friendly,0);
            check(loadCargo(haul,carrier,foot)&&unloadCargo(haul,carrier),'carrier loads and unloads infantry');
            check(loadCargo(haul,lift,foot)&&unloadCargo(haul,lift),'helicopter loads and unloads infantry');

            const sea=setup(),sub=deploy(sea,'sub',base,0),ship=deploy(sea,'cutter',base,1);
            const station=(sub.station+1)%stations.length;
            check(issueMission(sea,sub,'sail',null,stations[station]),'submarine sailing order accepted');
            tick(sea,250);
            check(ship.hp<craft.cutter[2]&&sub.hp<craft.sub[2],'submarine and ship fire within combat range');
            while(sub.order&&sea.assets.includes(sub))tick(sea,sea.time+250);
            check(sub.station===station&&gap(sub,stations[station])<.001,'submarine reaches requested coastal station');
            const cruise=setup(),corvette=deploy(cruise,'cutter',base,0);
            check(issueMission(cruise,corvette,'sail',null,stations[station]),'corvette sails to an adjacent station');
            tick(cruise,30000);
            check(corvette.station===station&&gap(corvette,stations[station])<.001,'corvette completes sea route');
            return failures;
        });
        assert.deepEqual(failures,[]);
    });
});

test('AI, victory, loss, restart and the narrow layout run in Chromium', async () => {
    await campaign(async page => {
        await page.clock.runFor(2500);
        assert.ok(await page.evaluate(()=>state.units.some(u=>u.side&&state.orders[u.id])));
        const result=await page.evaluate(()=>{
            return [0,1].map(side=>{
                const s=fresh();
                s.nextAI=Infinity;
                capture(s,capitals[1-side],side);
                tick(s,TRAVEL*2);
                return s.result;
            });
        });
        assert.deepEqual(result,['Tidewatch victory','Tidewatch defeated']);

        await page.evaluate(()=>{
            state.sites[4].barracks=true;
            startWork(state,4,'infantry',0);
            const u=state.units[0],v=state.units[4];v.pos=u.pos;
            const f=startFight(state,{province:4,label:names[4]});
            u.fight=v.fight=f.id;tick(state,f.next+32);choose(u.id);
        });
        assert.ok(await page.locator('#effects [data-impact]').count());
        assert.ok(await page.locator('#battleScars [data-scar]').count());
        await page.locator('#restart').click();
        assert.ok(await page.evaluate(()=>!selected&&!state.fights.length&&!state.sites.some(s=>s.job)&&!Object.keys(state.orders).length));
        assert.equal(await page.locator('#effects [data-impact],#battleScars [data-scar]').count(),0);
        const reset=await stateTime(page);
        await page.clock.runFor(1000);
        assert.ok(await stateTime(page)-reset<1200);
        await clickCity(page,4);
        const layout=await page.evaluate(()=>{
            const rect=node=>node.getBoundingClientRect();
            return [...document.querySelectorAll('.topright button,#commandButtons button,footer button,.camera button')]
                .every(b=>rect(b).left>=0&&rect(b).right<=innerWidth&&rect(b).bottom<=innerHeight);
        });
        assert.equal(layout,true);
        assert.match(await text(page,'selectionTitle'),/Highwatch City/);
    },{width:390,height:740});
});
test('support targets remain clickable and map range rings match the orders accepted', async () => {
    await campaign(async page => {
        const {scout,gun,route,mid}=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const r=routeList.find(r=>r.a===0);
            const scout=deploy(state,'scout',r.a,0),gun=deploy(state,'gun',4,0);
            render();
            const point=sampleRoute(r,r.a,.5);
            return {scout:scout.id,gun:gun.id,route:[r.a,r.b],mid:{x:point.x,y:point.y}};
        });
        const asset=id=>page.locator('[data-asset="'+id+'"] .counter-hit');
        await asset(scout).click();
        assert.match(await text(page,'selectionTitle'),/Lynx wheeled scout/);
        await page.locator('#mission-drive').click();
        await clickMap(page,mid.x,mid.y);
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionNotice'),/Order issued/);
        assert.equal(await page.evaluate(id=>state.assets.find(u=>u.id===id).edge.to,scout),route[1]);
        assert.ok(await page.locator('#groundRoutes path[stroke="#56b8ff"]').count());
        await page.clock.runFor(1900);
        const rect=await asset(scout).boundingBox();
        await page.locator('#clearSelection').click();
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.mouse.down();
        await page.clock.runFor(2250);
        await page.mouse.up();
        assert.equal(await page.evaluate(()=>activeAsset),scout);
        await page.locator('#stopSupport').click();

        await asset(gun).click();
        const ring=page.locator('#supportGuides circle[stroke="white"]');
        assert.equal(Number(await ring.getAttribute('r')),185);
        const target=await page.evaluate(id=>{
            const u=state.assets.find(v=>v.id===id);
            const enemy={...fresh().units[6],id:'range-target'};
            state.units.push(enemy);
            startSegment(state,enemy,{a:5,b:6,f:.25,g:1});
            holdPosition(state,enemy);
            render();
            return {id:enemy.id,distance:gap(u,unitPosition(state,enemy))};
        },gun);
        assert.ok(target.distance>185&&target.distance<270);
        await page.clock.runFor(350);
        assert.equal(await page.evaluate(id=>state.assets.find(v=>v.id===id).shot,gun),undefined);
        await page.locator('#barrel').click();
        assert.equal(Number(await ring.getAttribute('r')),270);
        await page.clock.runFor(350);
        assert.ok(await page.locator('#effects [data-shell]').count());
        const shot=await page.evaluate(id=>state.assets.find(u=>u.id===id).shot.time,gun);
        await page.evaluate(id=>{
            state.units=state.units.filter(v=>v.id!==id);
            delete state.orders[id];
            render();
        },target.id);
        await page.clock.runFor(5500);
        assert.equal(await page.evaluate(id=>state.assets.find(u=>u.id===id).shot.time,gun),shot);
    });
});

test('the army panel counts mixed tanks and stops a road-point order without click-through', async () => {
    await campaign(async page=>{
        const point=await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.labs[0].known=['light','standard','heavy'];
            const tank=state.units[0];
            const models=[['light','Iron Lancers'],['light','Vale Irons'],['heavy','Breakwater Heavy']];
            const parts=models.map(([base,name],i)=>({
                ...blueprint(state,0,name,base,'standard','none'),id:'tank-'+i,side:0
            }));
            configureGroup(tank,parts,280);
            const route=routeList.find(r=>r.a===tank.pos||r.b===tank.pos);
            render();
            return sampleRoute(route,tank.pos,.5);
        });
        await ground(page,'u0').click();
        assert.equal(await text(page,'selectionTitle'),'Iron Lancers');
        assert.deepEqual(await page.locator('[data-tag-id=u0] text').allTextContents(),['2','1']);
        assert.deepEqual(await page.locator('.unit-card').allTextContents(),['Light Tank×2','Heavy Tank×1']);
        assert.equal(await text(page,'unitHealth'),'280 / 380');
        assert.equal(await page.locator('#unitStats [data-stat=antiArmor] b').textContent(),'54');
        assert.deepEqual(await page.locator('#attackBreakdown .attack-row').evaluateAll(rows=>rows.map(row=>[
            row.querySelector('.attack-contributor').textContent,...[...row.querySelectorAll('b')].map(b=>b.textContent)
        ])),[['Light Tank ×2','32','32'],['Heavy Tank','22','22']]);
        assert.match(await text(page,'selectionStatus'),/Ready/);
        const panel=await page.locator('#selectionPanel').boundingBox();
        assert.ok(panel.height>=150&&panel.height<=180);
        await page.locator('#cmdmove').click();
        await page.locator('#compositionHeading').click();
        assert.equal(await page.evaluate(()=>state.orders.u0),undefined);
        await clickMap(page,point.x,point.y);
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionStatus'),/Moving to .*road · 0:/);
        const before=await text(page,'selectionStatus');
        await page.clock.runFor(1400);
        assert.notEqual(await text(page,'selectionStatus'),before);
        await page.locator('#cmdStop').click();
        assert.match(await text(page,'selectionStatus'),/^Holding on the .* road$/);
        const held=await page.evaluate(()=>state.orders.u0.frozen);
        await page.clock.runFor(1500);
        assert.equal(await page.evaluate(()=>state.orders.u0.frozen),held);
    });
});

test('province panels share the city and land selection and track live barracks work', async () => {
    await campaign(async page=>{
        await clickCity(page,4);
        const read=()=>page.evaluate(()=>[inspected,el('selectionTitle').textContent,el('territory').textContent]);
        const city=await read();
        const land=await page.evaluate(()=>({x:provinces[4].x-17,y:provinces[4].y+14}));
        await clickMap(page,land.x,land.y);
        assert.deepEqual(await read(),city);
        assert.match(await page.locator('[data-p="4"]').getAttribute('class'),/selected-province/);
        const other=await page.evaluate(()=>({x:provinces[5].x+18,y:provinces[5].y+12}));
        await clickMap(page,other.x,other.y);
        assert.notDeepEqual(await read(),city);
        assert.match(await text(page,'commandHint'),/requires a city/);
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        assert.equal(await page.getByRole('tab',{name:'Buildings'}).getAttribute('aria-selected'),'true');
        await (await pickConstruction(page,'barracks')).click();
        assert.match(await page.locator('.work-current').textContent(),/Build barracks started/);
        const lock=await pickConstruction(page,'roads');
        assert.equal(await lock.isDisabled(),true);
        assert.match(await lock.locator('..').locator('..').textContent(),/Already working: Build barracks/);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'cmdBuild');
        await page.clock.runFor(7000);
        const progress=await page.locator('#provinceProgress').evaluate(p=>p.value);
        assert.ok(progress>.4&&progress<.7);
        await page.clock.runFor(7250);
        assert.equal(await text(page,'selectionStatus'),'Idle');
        assert.match(await text(page,'facilityStrip'),/Barracks/);
        await page.locator('#cmdProduce').click();
        assert.equal(await page.getByRole('tab',{name:'Barracks'}).getAttribute('aria-selected'),'true');
        await page.getByRole('button',{name:'Produce Infantry'}).click();
        assert.match(await page.locator('.work-current').textContent(),/Train infantry started/);
        await page.keyboard.press('Escape');
        await page.clock.runFor(12400);
        assert.ok(await page.evaluate(()=>state.units.some(u=>roster(u).some(p=>p.name.includes('Highwatch City Infantry')))));
    });
});

test('research slots advance independently, block duplicates and reset alongside province jobs', async () => {
    await campaign(async page=>{
        await page.locator('#zoomIn').click();
        const camera=await page.locator('#map').getAttribute('viewBox');
        await page.locator('[data-p="4"]').focus();
        await page.keyboard.press('Enter');
        await page.evaluate(()=>{state.sites[4].barracks=true;render()});
        await page.locator('#cmdProduce').click();
        await page.getByRole('button',{name:'Produce Infantry'}).click();
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        const tech=key=>page.locator('[data-tech="'+key+'"]');
        const start=page.locator('#startTech');
        const slotJobs=()=>page.evaluate(()=>state.labs[0].jobs.map(job=>job?.key??null));
        await tech('grenades').click();
        await start.click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        await tech('light').click();
        await start.click();
        assert.deepEqual(await slotJobs(),['grenades','light']);
        assert.equal(await start.isDisabled(),true);
        assert.match(await text(page,'techLock'),/Already researching/);
        await page.getByRole('tab',{name:'Artillery'}).click();
        await tech('gun').click();
        assert.equal(await start.isDisabled(),true);
        assert.match(await text(page,'techLock'),/Both research slots/);
        await page.clock.runFor(4500);
        const bars=page.locator('#researchSlots progress');
        const values=await bars.evaluateAll(nodes=>nodes.map(p=>p.value));
        assert.ok(values[0]>values[1]&&values[1]>0);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#map').getAttribute('viewBox'),camera);
        assert.equal(await text(page,'selectionTitle'),'Highwatch City');
        await page.locator('#pause').click();
        await page.locator('#research').click();
        assert.equal(await page.getByRole('tab',{name:'Artillery'}).getAttribute('aria-selected'),'true');
        const frozen=await bars.evaluateAll(nodes=>nodes.map(p=>p.value));
        await page.clock.runFor(3000);
        assert.deepEqual(await bars.evaluateAll(nodes=>nodes.map(p=>p.value)),frozen);
        await page.keyboard.press('Escape');
        await page.locator('#pause').click();
        await page.locator('#research').click();
        await page.clock.runFor(3800);
        assert.deepEqual(await slotJobs(),[null,'light']);
        await start.click();
        assert.deepEqual(await slotJobs(),['gun','light']);
        assert.ok(await page.evaluate(()=>state.labs[1].jobs.filter(Boolean).length===2));
        assert.equal(await page.evaluate(()=>state.labs[0].known.filter(k=>k==='grenades').length),1);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>state.sites[4].job?.kind),'infantry');
        await page.locator('#restart').click();
        assert.deepEqual(await slotJobs(),[null,null]);
        assert.equal(await page.evaluate(()=>state.sites.some(site=>site.job)),false);
        assert.ok(await page.evaluate(()=>state.labs.every(lab=>!lab.known.length)));
    });
});

test('research tree scroll, focus, and selected technology survive updates and reopening', async () => {
    await campaign(async page=>{
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        const tree=page.locator('#research-armoured');
        await tree.locator('[data-tech="carrier"]').click();
        assert.match(await text(page,'techLock'),/Requires Lynx wheeled scout/);
        assert.ok(await tree.locator('svg path').count());
        const scroll=await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]);
        assert.ok(scroll.some(Boolean));
        await page.clock.runFor(2300);
        assert.deepEqual(await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]),scroll);
        assert.equal(await page.evaluate(()=>document.activeElement.dataset.tech),'carrier');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'research');
        await page.locator('#research').click();
        assert.deepEqual(await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]),scroll);
        assert.equal(await tree.locator('[data-tech="carrier"]').getAttribute('aria-pressed'),'true');
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        assert.equal(await page.locator('#researchSlots').isVisible(),false);
        assert.ok(await page.locator('#classShelf').isVisible());
        await page.getByRole('tab',{name:'Armoured'}).click();
        assert.ok(await page.locator('#researchSlots').isVisible());
        assert.deepEqual(await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]),scroll);
    },{width:390,height:740});
});

test('the reduced infantry and barracks playtest keeps building, training and research available', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            for(const key of Object.keys(craft))delete craft[key];
            for(const key of Object.keys(projects))if(!['smg','grenades'].includes(key))delete projects[key];
            for(const key of Object.keys(jobRules))if(!['roads','barracks','infantry'].includes(key))delete jobRules[key];
        });
        await page.locator('#research').click();
        assert.deepEqual(await page.getByRole('tab').allTextContents(),['Infantry','Unit Classes']);
        await page.locator('[data-tech="smg"]').click();
        await page.locator('#startTech').click();
        await page.keyboard.press('Escape');
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await page.clock.runFor(14500);
        assert.deepEqual(await page.getByRole('tab').allTextContents(),['Buildings','Barracks']);
        await page.getByRole('tab',{name:'Barracks'}).click();
        await page.getByRole('button',{name:'Produce Infantry'}).click();
        assert.equal(await page.evaluate(()=>state.sites[4].job.kind),'infantry');
    });
});

test('the management list retains its facility and scroll when closed and reopened', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            state.sites[4].barracks=state.sites[4].factory=true;
            for(let i=0;i<13;i++)state.labs[0].designs.push(blueprint(state,0,'Infantry Class '+i,'infantry','rifle','none'));
            render();
        });
        await page.locator('#zoomIn').click();
        const camera=await page.locator('#map').getAttribute('viewBox');
        await page.locator('[data-city="4"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('#cmdProduce').click();
        await page.getByRole('tab',{name:'Tank Factory'}).click();
        assert.ok(await page.getByRole('button',{name:'Open Unit Classes'}).isVisible());
        assert.equal(await page.locator('#management-factory .work-row').count(),0);
        await page.getByRole('tab',{name:'Barracks'}).click();
        const row=page.getByRole('button',{name:'Produce Infantry Class 10'});
        await row.focus();
        await row.scrollIntoViewIfNeeded();
        const list=page.locator('#management-barracks');
        const offset=await list.evaluate(node=>node.scrollTop);
        assert.ok(offset>0);
        await page.clock.runFor(2250);
        assert.equal(await row.evaluate(node=>document.activeElement===node),true);
        assert.equal(await list.evaluate(node=>node.scrollTop),offset);
        await page.keyboard.press('Escape');
        await page.locator('#cmdInfo').click();
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        assert.equal(await page.getByRole('tab',{name:'Buildings'}).getAttribute('aria-selected'),'true');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        assert.equal(await page.getByRole('tab',{name:'Barracks'}).getAttribute('aria-selected'),'true');
        assert.equal(await list.evaluate(node=>node.scrollTop),offset);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#map').getAttribute('viewBox'),camera);
        assert.equal(await text(page,'selectionTitle'),'Highwatch City');
    },{width:1024,height:640});
});

test('Locate pans an obscured selection above the panel on a short window', async () => {
    await campaign(async page=>{
        const province=await page.evaluate(()=>provinces.reduce((last,p,i)=>p.y>provinces[last].y?i:last,0));
        await page.locator('[data-p="'+province+'"]').focus();
        await page.keyboard.press('Enter');
        const locate=page.locator('#locateSelection'),map=page.locator('#map');
        assert.ok(await locate.isVisible());
        const previous=await map.getAttribute('viewBox');
        await locate.click();
        assert.notEqual(await map.getAttribute('viewBox'),previous);
        assert.equal(await page.evaluate(()=>screenObscuresPoint(provinces[inspected])),false);
    },{width:390,height:520});
});

test('formation tags select, update in place, and follow detached troops until they merge', async () => {
    await campaign(async page=>{
        const point=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const u=state.units[0];
            const foot=roster(u)[0];
            const infantry=['First Infantry','Second Infantry','Third Infantry'].map((name,i)=>({...foot,id:'p'+i,name}));
            const tank={...unitStats.tank,id:'t1',name:'Road Guard',type:'tank',base:'light',side:0,speed:1,support:0};
            configureGroup(u,[...infantry,tank],180);
            render();
            return sampleRoute(routeBetween(4,5),4,.5);
        });
        const tag=id=>page.locator('[data-tag-id="'+id+'"]');
        const counts=id=>tag(id).locator('text').allTextContents();
        await tag('u0').locator('.tag-plate').click();
        assert.equal(await page.evaluate(()=>selected),'u0');
        assert.deepEqual(await counts('u0'),['3','1']);
        assert.equal(await text(page,'unitHealth'),'180 / 360');
        const health=tag('u0').locator('.tag-health');
        assert.equal(Number(await health.getAttribute('height'))/Number(await tag('u0').locator('.tag-plate').getAttribute('height')),.5);

        await page.locator('#cmdSplit').click();
        await page.getByLabel(/Second Infantry/).check();
        await page.locator('#doSplit').click();
        const split=await page.evaluate(()=>selected);
        assert.deepEqual(await counts('u0'),['2','1']);
        assert.deepEqual(await counts(split),['1']);
        await page.locator('#cmdmove').click();
        await clickMap(page,point.x,point.y);
        await page.locator('#commitMove').click();
        assert.ok(Math.abs(await page.evaluate(id=>state.orders[id].goal,split)-.5)<.01);
        await page.locator('#clearSelection').click();
        const original=await tag(split).getAttribute('transform');
        const rect=await tag(split).locator('.tag-plate').boundingBox();
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.mouse.down();
        await page.evaluate(id=>{window.pressedTag=formationTags.get(id).node},split);
        await page.clock.runFor(3200);
        assert.notEqual(await tag(split).getAttribute('transform'),original);
        assert.equal(await page.evaluate(id=>pressedTag===formationTags.get(id).node,split),true);
        await page.mouse.up();
        assert.equal(await page.evaluate(()=>selected),split);
        await page.locator('#cmdStop').click();
        const stopped=await tag(split).getAttribute('transform');
        await page.clock.runFor(1000);
        assert.equal(await tag(split).getAttribute('transform'),stopped);
        await page.locator('#cmdmove').click();
        const junction=await page.evaluate(()=>provinces[4]);
        await clickMap(page,junction.x,junction.y);
        await page.locator('#commitMove').click();
        const returnMs=await page.evaluate(id=>state.orders[id].end-state.time,split);
        assert.ok(Number.isFinite(returnMs)&&returnMs>0,'return order is active');
        await page.clock.runFor(Math.ceil(returnMs)+300);
        assert.equal(await tag(split).count(),0);
        assert.deepEqual(await counts('u0'),['3','1']);
    });
});

test('the land campaign hides and rejects both disabled branches while the AI researches and produces', async () => {
    await campaign(async page=>{
        await page.locator('#research').click();
        assert.deepEqual(await page.getByRole('tab').allTextContents(),['Infantry','Armoured','Artillery','Unit Classes']);
        await page.keyboard.press('Escape');
        await page.locator('#guide').click();
        assert.equal(await page.locator('[data-campaign-branch="aviation"]').isVisible(),false);
        assert.equal(await page.locator('[data-campaign-branch="naval"]').isVisible(),false);
        await page.keyboard.press('Escape');
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        assert.equal(await page.getByRole('button',{name:'Build Airfield'}).count(),0);
        assert.equal(await page.getByRole('button',{name:'Build Shipyard'}).count(),0);
        await page.keyboard.press('Escape');

        const status=await page.evaluate(()=>{
            const s=fresh(),disabled=['jet','lift','cutter','sub'];
            return {
                research:disabled.every(k=>[0,1].every(side=>!beginResearch(s,side,k))),
                deployment:disabled.every(k=>deploy(s,k,4,0)===null),
                work:['airfield','dock',...disabled].every(k=>!startWork(s,4,k,0))
            };
        });
        assert.deepEqual(status,{research:true,deployment:true,work:true});

        const tow=await page.evaluate(()=>{
            const gun=deploy(state,'gun',4,0),point=sampleRoute(routeBetween(4,5),4,.68);
            render();
            return {id:gun.id,point};
        });
        await page.locator('[data-tag-id="'+tow.id+'"] .tag-plate').click();
        await page.locator('#mission-drive').click();
        await clickMap(page,tow.point.x,tow.point.y);
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionStatus'),/Towing to/);
        await page.clock.runFor(2300);
        await page.locator('#stopSupport').click();
        assert.match(await text(page,'selectionStatus'),/Holding on/);
        await page.clock.runFor(81000);
        assert.deepEqual(await page.evaluate(()=>{
            const disabled=['jet','lift','cutter','sub','airfield','dock'];
            return {
                severalDays:state.day>=4,
                aiResearched:state.labs[1].known.includes('gun'),
                aiProduced:state.assets.some(u=>u.side===1&&craft[u.type][1]==='works')||
                    state.logs.some(([,message])=>message.includes('Ridge towed artillery deployed')),
                noDisabledAssets:state.assets.every(u=>!disabled.includes(u.type)),
                noDisabledResearch:state.labs.every(lab=>[...lab.known,...lab.jobs.map(job=>job?.key)].every(k=>!disabled.includes(k))),
                noDisabledWork:state.sites.every(site=>!site.dock&&!site.airfield&&!disabled.includes(site.job?.kind))
            };
        }),{severalDays:true,aiResearched:true,aiProduced:true,noDisabledAssets:true,noDisabledResearch:true,noDisabledWork:true});
    });
});

test('factory and barracks keep their plots, construction renders, and completed art after capture', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{state.nextAI=Infinity});
        await clickCity(page,4);
        const model=kind=>page.locator('[data-city="4"] [data-building="'+kind+'"]');
        const position=kind=>model(kind).evaluate(n=>['x','y','width','height'].map(a=>n.getAttribute(a)));
        const plots=[await position('barracks'),await position('factory')];
        const build=async(kind,label,ms)=>{
            await page.locator('#cmdBuild').click();
            const button=await pickConstruction(page,kind);
            const art=await page.locator('.construction-models image').first().getAttribute('href');
            await button.click();
            const built=model(kind);
            assert.equal(await built.getAttribute('data-stage'),'foundation');
            assert.notEqual(await built.getAttribute('href'),art);
            await page.keyboard.press('Escape');
            await page.clock.runFor(ms+250);
            assert.equal(await built.getAttribute('data-stage'),'complete');
            assert.equal(await built.getAttribute('href'),art);
            return art;
        };
        for(const order of [[['barracks','Barracks',14000],['factory','Tank Factory',20000]],
            [['factory','Tank Factory',20000],['barracks','Barracks',14000]]]){
            const art={};
            for(const item of order)art[item[0]]=await build(...item);
            await page.evaluate(()=>{capture(state,4,1);render()});
            assert.match(await text(page,'territory'),/Cinder Pact/);
            for(const k of ['barracks','factory']){
                assert.equal(await model(k).getAttribute('data-stage'),'complete');
                assert.equal(await model(k).getAttribute('href'),art[k]);
            }
            assert.deepEqual([await position('barracks'),await position('factory')],plots);
            await page.locator('#restart').click();
            await page.evaluate(()=>{state.nextAI=Infinity});
            await clickCity(page,4);
        }
    });
});

test('at low zoom overlapping tags favor the selection and flip inward at the viewport edge', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            const route=routeList.find(r=>r.a===0);
            state.units=state.units.slice(0,2);
            for(const u of state.units){
                u.pos=route.a;
                dispatch(state,u,route.b);
                Object.assign(state.orders[u.id],{held:true,frozen:.5,end:Infinity});
            }
            state.nextAI=Infinity;
            render();
        });
        const tag=id=>page.locator('[data-tag-id="'+id+'"]');
        assert.equal(await tag('u0').getAttribute('visibility'),'visible');
        assert.equal(await tag('u1').getAttribute('visibility'),'hidden');
        await page.locator('[data-u="u1"]').focus();
        await page.keyboard.press('Enter');
        assert.equal(await tag('u1').getAttribute('visibility'),'visible');
        assert.equal(await tag('u0').getAttribute('visibility'),'hidden');
        const unitX=await page.evaluate(()=>{
            const point=unitPose(state,state.units[1]);
            el('map').setAttribute('viewBox',[point.x-826,point.y-265,840,530].join(' '));
            updateMapPoses(state);
            return new DOMPoint(point.x,point.y).matrixTransform(el('map').getScreenCTM()).x;
        });
        const plate=await tag('u1').locator('.tag-plate').boundingBox();
        assert.ok(plate.x+plate.width<unitX&&plate.x>0);
    },{width:390,height:740});
});

test('hover, pin, cancel, confirm, and reroute use the same curved-road endpoint', async () => {
    await campaign(async page=>{
        const points=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const u=state.units[0],p=roster(u)[0];
            configureGroup(u,[p,{...p,id:'tank',type:'tank',base:'light',name:'Tank',speed:1.15}],110);
            render();
            const r=routeBetween(4,5);
            return {half:sampleRoute(r,4,.5),far:provinces[13],near:sampleRoute(r,4,.21)};
        });
        const hover=async point=>{
            const screen=await mapScreen(page,point.x,point.y);
            await page.mouse.move(screen.x,screen.y);
            await page.clock.runFor(50);
        };
        const move=page.locator('#cmdmove'),confirm=page.locator('#commitMove');
        await ground(page,'u0').click();
        await move.click();
        await hover(points.half);
        assert.ok(await page.locator('#movePreview path').count());
        assert.ok(await page.locator('#movePreview image').count());
        assert.equal(await page.evaluate(()=>state.orders.u0),undefined);
        await clickMap(page,points.half.x,points.half.y);
        assert.match(await text(page,'moveDetails'),/waypoint/);
        await confirm.click();
        const order=()=>page.evaluate(()=>({...state.orders.u0}));
        const first=await order();
        await page.clock.runFor(1100);
        await move.click();
        await hover(points.far);
        assert.ok(await page.locator('#movePreview path').count()>1);
        await clickMap(page,points.far.x,points.far.y);
        await page.locator('#cancelMove').click();
        assert.deepEqual(await order(),first);
        await move.click();
        await clickMap(page,points.far.x,points.far.y);
        await confirm.click();
        assert.ok(await page.evaluate(()=>state.units[0].trip.length>1));
        await page.clock.runFor(1700);
        await page.locator('#cmdStop').click();
        const parked=await page.evaluate(()=>unitPose(state,state.units[0]));
        await move.click();
        await hover(points.near);
        const start=await page.locator('#movePreview path').first().evaluate(path=>{
            const {x,y}=path.getPointAtLength(0);return {x,y};
        });
        assert.ok(Math.hypot(start.x-parked.x,start.y-parked.y)<.01);
        await clickMap(page,points.near.x,points.near.y);
        const ghost=await page.locator('.preview-point').evaluate(node=>({x:+node.getAttribute('cx'),y:+node.getAttribute('cy')}));
        await confirm.click();
        const end=await page.evaluate(()=>state.orders.u0.end-state.time);
        await page.clock.runFor(Math.ceil(end)+220);
        const actual=await page.evaluate(()=>unitPose(state,state.units[0]));
        assert.ok(Math.hypot(actual.x-ghost.x,actual.y-ghost.y)<.015);
        assert.ok(await page.evaluate(()=>state.orders.u0.held));
        await move.click();
        await hover({x:15,y:20});
        assert.equal(await page.locator('#movePreview path').count(),0);
    });
});

test('mobile artillery confirms its preview and parks at the ghost endpoint', async () => {
    await campaign(async page=>{
        const fixture=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const gun=deploy(state,'wheelgun',4,0);
            render();
            return {id:gun.id,point:sampleRoute(routeBetween(4,5),4,.34)};
        });
        await page.locator('[data-tag-id="'+fixture.id+'"] .tag-plate').click();
        await page.locator('#mission-drive').click();
        const screen=await mapScreen(page,fixture.point.x,fixture.point.y);
        await page.mouse.move(screen.x,screen.y);
        await page.clock.runFor(50);
        assert.ok(await page.locator('#movePreview path').count());
        await clickMap(page,fixture.point.x,fixture.point.y);
        const ghost=await page.locator('.preview-point').evaluate(n=>({x:+n.getAttribute('cx'),y:+n.getAttribute('cy')}));
        await page.locator('#commitMove').click();
        const remaining=await page.evaluate(id=>{
            const u=state.assets.find(a=>a.id===id);
            return landMovePlan(state,u,{a:u.pos,b:u.edge.to,t:u.edge.goal},true).time;
        },fixture.id);
        await page.clock.runFor(Math.ceil(remaining)+400);
        const actual=await page.evaluate(id=>state.assets.find(a=>a.id===id),fixture.id);
        assert.equal(actual.order,null);
        assert.ok(Math.hypot(actual.x-ghost.x,actual.y-ghost.y)<.015);
    });
});

test('paid orders show shortages, quote exact costs, and refund once after a double-click', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const stocks=()=>page.evaluate(()=>({...state.stocks[0]}));
        await page.evaluate(()=>{
            state.stocks[0].money=5;state.stocks[0].supplies=2;
            state.sites[4].barracks=true;
            state.labs[0].known=['smg'];
            render();
        });
        await clickCity(page,4);
        await page.locator('#cmdProduce').click();
        const train=page.getByRole('button',{name:'Produce Infantry'});
        assert.equal(await train.isDisabled(),true);
        assert.match(await page.locator('#management-barracks .work-lock').textContent(),/7 more Money \+ 14 more Supplies.*available in/);
        assert.ok(await page.evaluate(()=>!state.sites[4].job));
        await page.keyboard.press('Escape');
        await page.evaluate(()=>{state.stocks[0].money=100;state.stocks[0].supplies=100;render()});
        await page.locator('#research').click();
        await page.locator('#classes').click();
        await pickPart(page,'gun','smg');
        await page.locator('#designName').fill('Pioneer');
        const before=await stocks();
        await page.locator('#saveDesign').click();
        await page.locator('#designName').fill('Pioneer Section');
        await page.locator('#saveDesign').click();
        assert.deepEqual(await stocks(),before);
        const quoted=await text(page,'designCost');
        assert.match(quoted,/15 Money · 18 Supplies per unit/);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        const build=page.getByRole('button',{name:'Produce Pioneer Section'});
        const rect=await build.boundingBox();
        await page.mouse.dblclick(rect.x+rect.width/2,rect.y+rect.height/2);
        assert.equal((await stocks()).money,before.money-15);
        assert.equal((await stocks()).supplies,before.supplies-18);
        const refund=page.locator('#cancelWorkOrder');
        assert.match(await refund.textContent(),/7.5 Money · 9 Supplies/);
        await refund.click();
        assert.equal((await stocks()).money,before.money-7.5);
        assert.equal((await stocks()).supplies,before.supplies-9);
        assert.ok(await page.evaluate(()=>!state.sites[4].job));
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Infantry'}).click();
        await page.locator('[data-tech="grenades"]').click();
        const previous=await stocks();
        assert.match(await text(page,'techPrice'),/12 Money · 9 Supplies/);
        await page.locator('#startTech').click();
        assert.equal((await stocks()).money,previous.money-12);
        await page.getByRole('button',{name:/Cancel research · Refund/}).click();
        assert.equal((await stocks()).money,previous.money-6);
    });
});

test('capturing Copper Gate transfers steel income without transferring stock and shortens tank wait', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const dest=await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.units=state.units.slice(0,1);
            const u=state.units[0];
            u.pos=5;
            dispatch(state,u,6);
            Object.assign(state.orders.u0,{held:true,frozen:.99,end:Infinity});
            state.labs[0].known=['light','standard'];
            state.sites[4].factory=true;
            const design=blueprint(state,0,'Copper Tank','light','standard','none');
            state.labs[0].designs.push(design);
            window.conquest=null;
            const original=capture;
            const record=()=>({
                stock:state.stocks.map(n=>n.steel),
                income:[0,1].map(side=>incomeRates(state,side).steel),
                wait:shortages(state,0,workPrice(state,4,'tank',design)).find(x=>x.key==='steel')?.wait
            });
            capture=(s,p,side)=>{
                if(p!==6||side!==0)return original(s,p,side);
                const before=record();original(s,p,side);window.conquest={before,after:record()};
            };
            render();
            return provinces[6];
        });
        await ground(page,'u0').click();
        await page.locator('#cmdmove').click();
        await clickMap(page,dest.x,dest.y);
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{
            const ms=state.orders.u0.end-state.time;
            state.stocks[0].steel=7-incomeRates(state,0).steel*ms/60000;
        });
        await page.locator('#gameSpeed').selectOption('2');
        await page.locator('#pause').click();
        await page.clock.runFor(650);
        const record=await page.evaluate(()=>window.conquest);
        assert.ok(record);
        assert.deepEqual(record.before.income,[17,65]);
        assert.deepEqual(record.after.income,[25,57]);
        assert.ok(Math.abs(record.before.stock[0]-7)<1e-6);
        assert.deepEqual(record.before.stock,record.after.stock);
        assert.ok(Math.abs(record.before.wait-18*60000/17)<1e-6);
        assert.ok(Math.abs(record.after.wait-18*60000/25)<1e-6);
        assert.match(await text(page,'log'),/Copper Gate — Steel income increased from 17 to 25\/min/);
        console.log('Copper Gate steel',JSON.stringify(record));
        await page.locator('#resourceStrip button').filter({hasText:'Steel'}).click();
        assert.match(await text(page,'resourceProvinces'),/Copper Gate · Tidewatch/);
        await page.locator('#resourceToggle').click();
        const highlights=await page.locator('#terrainLayer .resource-highlight').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.p)));
        assert.deepEqual(highlights,await page.evaluate(()=>balance.provinces.flatMap(([,key],i)=>key==='steel'?[i]:[])));
        await page.locator('#restart').click();
        assert.deepEqual(await page.evaluate(()=>[state.owners[6],state.labs[0].jobs,!!state.sites[4].job,gameSpeed]),[1,[null,null],false,1]);
        assert.ok(await page.evaluate(()=>Math.abs(state.stocks[0].steel-balance.startingStocks[0][1])<.25));
    });
});

test('resource shortages with no income lead to enemy sources on the map', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await page.evaluate(()=>{
            for(const [i,[,material]] of balance.provinces.entries())if(material==='steel')state.owners[i]=1;
            state.stocks[0].steel=0;render();
        });
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        const factory=await pickConstruction(page,'factory');
        assert.equal(await factory.isDisabled(),true);
        assert.match(await factory.locator('xpath=ancestor::article').locator('.work-lock').textContent(),/Need 22 more Steel · no income for Steel/);
        await page.keyboard.press('Escape');
        await page.locator('#resourceStrip button').filter({hasText:'Steel'}).click();
        const copper=page.locator('.resource-province').filter({hasText:'Copper Gate'});
        await copper.getByRole('button',{name:'Locate'}).click();
        assert.equal(await text(page,'selectionTitle'),'Copper Gate');
        assert.match(await text(page,'provinceEconomy'),/Capture gain · Steel \+8\/min · Taxes \+10\/min/);
    });
});

test('income and job progress use the same paused and accelerated simulation clock', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await page.keyboard.press('Escape');
        const read=()=>page.evaluate(()=>[state.time,state.stocks[0].steel,state.sites[4].job.end,incomeRates(state,0).steel]);
        const frozen=await read();
        await page.clock.runFor(2000);
        assert.deepEqual(await read(),frozen);
        await page.locator('#gameSpeed').selectOption('2');
        await page.locator('#pause').click();
        await page.clock.runFor(1550);
        await page.locator('#pause').click();
        const advanced=await read();
        const elapsed=advanced[0]-frozen[0];
        assert.ok(elapsed>3000&&elapsed<3650);
        assert.equal(advanced[2],frozen[2]);
        assert.ok(Math.abs(advanced[1]-frozen[1]-elapsed*advanced[3]/60000)<1e-8);
        assert.ok(await page.locator('#provinceProgress').evaluate(bar=>bar.value)>.2);
    });
});

async function upgradeFixture(page){
    await page.evaluate(()=>{
        state.nextAI=Infinity;
        Object.assign(state.stocks[0],{money:900,steel:600,fuel:500,supplies:600});
        render();
    });
}
async function learn(page,tab,key){
    await page.getByRole('tab',{name:tab}).click();
    await page.locator('[data-tech="'+key+'"]').click();
    await page.locator('#startTech').click();
    const ms=await page.evaluate(key=>projects[key][1]*1000,key);
    await page.clock.runFor(ms+400);
    assert.ok(await page.evaluate(key=>state.labs[0].known.includes(key),key),key);
}
async function openPartSlot(page,slot){
    const node=page.locator('[data-part-slot="'+slot+'"]');
    if(await node.getAttribute('aria-expanded')!=='true')await node.click();
}
async function pickPart(page,slot,key){
    await openPartSlot(page,slot);
    await page.locator('[data-part="'+key+'"]').click();
}
async function design(page,{name,base='infantry',gun,kit,armor,engine}){
    await page.getByRole('tab',{name:'Unit Classes'}).click();
    await page.locator('#newClass').click();
    await pickPart(page,'base',base);
    if(gun==='standard'||gun==='cannon')await pickPart(page,'turret',gun==='standard'?'lightTurret':'heavyTurret');
    if(gun)await pickPart(page,'gun',gun);
    if(kit)await pickPart(page,'kit',kit);
    if(armor)await pickPart(page,'armor',armor);
    if(engine)await pickPart(page,'engine',engine);
    await page.locator('#designName').fill(name);
    await page.locator('#saveDesign').click();
}
async function finishCurrentWork(page,province){
    const ms=await page.evaluate(p=>state.sites[p].job.end-state.time,province);
    await page.clock.runFor(Math.ceil(ms)+300);
}

test('research shows a per-stat before-and-after comparison and separate research requirements', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        await page.locator('[data-tech=secondary]').click();
        assert.equal(await text(page,'techDetail'),'Adds attack against infantry and uses one mount point.');
        const table=page.getByRole('table',{name:'Fitted unit comparison'});
        assert.deepEqual(await table.locator('thead th').allTextContents(),['Stat','Current','With upgrade']);
        const rows=await table.locator('tbody tr').evaluateAll(nodes=>nodes.map(row=>({
            values:[...row.cells].map(cell=>cell.textContent),icon:row.querySelector('th img')?.className
        })));
        assert.deepEqual(rows.map(row=>row.values),[
            ['Build time','10s','12s'],['Capacity used','1','2'],['Anti-infantry','0','8'],
            ['Money per unit','20','25'],['Steel per unit','22','27'],['Supplies per unit','0','2']
        ]);
        assert.deepEqual(rows.map(row=>row.icon),Array(3).fill('stat-icon').concat(Array(3).fill('resource-icon')));
        const research=page.getByRole('region',{name:'Research requirements'});
        assert.equal(await research.locator('#techPrerequisite').textContent(),'Standard gun');
        assert.equal(await research.locator('#techDuration').textContent(),'0:12');
        assert.match(await research.locator('#techPrice').textContent(),/14 Money.*6 Steel.*4 Supplies/);
        if(referenceScreenshots)await page.locator('#researchInspector').screenshot({path:resolve(referenceScreenshots,'01-secondary-gun-research.png')});
        await page.locator('[data-tech=armor]').click();
        assert.equal(await table.getByRole('rowheader',{name:'HP',exact:true}).count(),1);
        assert.ok(await table.getByRole('rowheader',{name:'Steel per unit'}).isVisible());
        await page.locator('[data-tech=light]').click();
        assert.equal(await table.isVisible(),false);
        assert.ok(await page.locator('#techSummary').isVisible());
    },{width:1640,height:1000});
});

test('Vale Junction produces only eligible saved vehicle classes and preserves fitted vehicles', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await upgradeFixture(page);
        const authorized=await page.evaluate(()=>{
            state.nextDay=Infinity;
            state.sites[1].factory=1;
            const lab=state.labs[0];
            lab.known=['light','lightTurret','standard','secondary','wheeled','scout','carrier','medium','armor'];
            lab.designs.push(blueprint(state,0,'Higher-level design','medium','standard','none'));
            const invalid={...blueprint(state,0,'Invalid mounting','light','standard','none'),gun:'cannon'};
            lab.designs.push(invalid);
            render();
            return [canWork(state,1,'tank',0,invalid),...['tank','scout','carrier'].map(kind=>canWork(state,1,kind,0))];
        });
        assert.deepEqual(authorized,[false,false,false,false]);
        await clickCity(page,1);
        await page.locator('#cmdProduce').click();
        const factory=page.locator('#management-factory');
        const names=()=>factory.locator('.work-row h3').allTextContents();
        assert.deepEqual(await names(),[]);
        assert.match(await factory.textContent(),/require a higher Tank Factory level/);
        await page.getByRole('button',{name:'Open Unit Classes'}).click();
        assert.equal(await page.getByRole('tab',{name:'Unit Classes'}).getAttribute('aria-selected'),'true');
        await design(page,{name:'T21A',base:'light',gun:'standard',kit:'secondary'});
        const quoted={time:parseFloat(await text(page,'designFacility')),price:(await text(page,'designCost')).replace(/ per unit$/,'')};
        await page.locator('#exitLab').click();
        await page.getByRole('tab',{name:'Tank Factory'}).waitFor({state:'visible'});
        assert.deepEqual(await names(),['T21A']);
        assert.deepEqual(quoted,{time:14,price:'27 Money · 30 Steel · 8 Fuel · 2 Supplies'});
        assert.equal(await factory.locator('.work-action output').textContent(),'14s');
        assert.equal(await factory.locator('.work-price').textContent(),quoted.price);
        assert.equal(await factory.locator('[data-stat=antiInfantry] b').textContent(),'24');
        assert.equal(await factory.locator('[data-stat=antiArmor] b').textContent(),'16');
        if(referenceScreenshots)await page.locator('#commandWindow').screenshot({path:resolve(referenceScreenshots,'02-vale-junction-tank-factory.png')});

        await page.getByRole('button',{name:'Produce T21A',exact:true}).click();
        const job=await page.evaluate(()=>state.sites[1].job);
        assert.deepEqual([job.seconds,job.paid],[quoted.time,{money:27,steel:30,fuel:8,supplies:2}]);
        await page.locator('#commandClose').click();
        await page.locator('#research').click();
        await page.locator('.class-card').filter({hasText:'T21A'}).click();
        await pickPart(page,'kit','none');
        await page.locator('#saveDesign').click();
        await design(page,{name:'Vale Lynx',base:'scout',gun:'crewGun'});
        await design(page,{name:'Vale Marten',base:'carrier',gun:'crewGun',armor:'armor'});
        await page.locator('#exitLab').click();
        const complete=()=>page.evaluate(()=>{tick(state,state.sites[1].job.end);render()});
        await complete();
        const tank=await page.evaluate(()=>{
            const built=state.units.flatMap(roster).find(part=>part.name==='T21A');
            const current=state.labs[0].designs.find(variant=>variant.name==='T21A');
            return {gun:built.gun,turret:built.turret,kit:built.kit,hp:built.maxHp,speed:built.speed,futureKit:current.kit};
        });
        assert.deepEqual(tank,{gun:'standard',turret:'lightTurret',kit:'secondary',hp:95,speed:1.15,futureKit:'none'});
        await page.locator('#cmdProduce').click();
        assert.deepEqual(await names(),['T21A','Vale Lynx','Vale Marten']);
        for(const name of ['Vale Lynx','Vale Marten']){
            await page.getByRole('button',{name:'Produce '+name,exact:true}).click();
            await complete();
        }
        const variants=await page.evaluate(()=>state.assets.map(u=>[u.name,u.type,u.gun,u.armor,u.maxHp]));
        assert.deepEqual(variants,[['Vale Lynx','scout','crewGun','none',85],['Vale Marten','carrier','crewGun','armor',149]]);
    },{width:1640,height:1000});
});

test('standalone and stacked land sprites use the Vale Junction formation scale', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const readings=await page.evaluate(()=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity});
            state.labs[0].known=['light','standard','secondary'];
            state.sites[1].factory=1;
            const armor=blueprint(state,0,'T21A','light','standard','secondary');
            const tank=(id,pos)=>({...armor,id,pos,side:0,hp:armor.maxHp});
            const foot=(id,pos)=>({...state.units[1],id,pos});
            const mixed=foot('vale-mixed',1),highwatch=tank('highwatch-tank',4),eastmere=foot('eastmere-infantry',5);
            const infantry=foot('single-type',9);
            configureGroup(mixed,[...roster(mixed),...roster(tank('vale-tank',1))],175);
            configureGroup(infantry,[...roster(infantry),...roster(foot('another-infantry',9))],160);
            state.units=[mixed,highwatch,eastmere,infantry];
            render();
            const read=unit=>{
                const images=[...document.querySelectorAll(`[data-u="${unit.id}"] .miniature`)];
                const widths=images.map(img=>Number(img.getAttribute('width')));
                const lead=images[0],dot=document.querySelector(`[data-unit-position="${unit.id}"]`);
                const imageOrigin=new DOMPoint(Number(lead.getAttribute('x'))+widths[0]*modelAnchor.x,
                    Number(lead.getAttribute('y'))+widths[0]*modelAnchor.y).matrixTransform(lead.getScreenCTM());
                const dotOrigin=new DOMPoint().matrixTransform(dot.getScreenCTM());
                const dotRadius=Number(dot.querySelector('circle').getAttribute('r'))*dot.getScreenCTM().a;
                const badge=document.querySelector(`[data-tag-id="${unit.id}"]`);
                return {widths,aligned:gap(imageOrigin,dotOrigin)<.001,dotRadius,
                    badge:badge.getAttribute('visibility')==='visible',counts:[...badge.querySelectorAll('text')].map(node=>node.textContent)};
            };
            return state.units.map(read);
        });
        const [mixed,tank,foot,stack]=readings;
        assert.deepEqual(mixed.widths,[24.32,38]);
        assert.deepEqual(tank.widths,[mixed.widths[1]]);
        assert.deepEqual(foot.widths,[mixed.widths[0]]);
        assert.deepEqual(stack.widths,foot.widths);
        assert.ok(readings.every(row=>row.aligned&&row.badge&&Math.abs(row.dotRadius-3.5)<.001));
        assert.deepEqual(readings.map(row=>row.counts),[['1','1'],['1'],['1'],['2']]);
        if(referenceScreenshots){
            await page.evaluate(()=>{el('map').setAttribute('viewBox','91 138 267 154');render()});
            await page.screenshot({path:resolve(referenceScreenshots,'03-vale-junction-unit-scale.png'),
                clip:{x:55,y:81,width:1330,height:710},style:'.mission,.topright,#resourceStrip,.camera,footer { visibility:hidden }'});
        }
    },{width:1440,height:860});
});

test('infantry research creates different classes and queued builds retain their original fitting', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        for(const key of ['smg','lightPack','supportWeapon','protection','engineer'])await learn(page,'Infantry',key);
        await design(page,{name:'Storm Troopers',gun:'smg',kit:'lightPack'});
        await design(page,{name:'Line Guard',gun:'supportWeapon',kit:'protection'});
        await page.locator('[data-part=none]').focus();
        assert.match(await text(page,'designCompare'),/province defense 6 → 4/);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        const storm=page.getByRole('button',{name:'Produce Storm Troopers'});
        const line=page.getByRole('button',{name:'Produce Line Guard'});
        assert.ok(await storm.isVisible()&&await line.isVisible());
        await storm.click();
        const queued=await page.evaluate(()=>state.sites[4].job.design);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        await page.locator('#classCards .class-card').filter({hasText:'Storm Troopers'}).click();
        await pickPart(page,'kit','engineer');
        await page.locator('#saveDesign').click();
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.evaluate(()=>state.sites[4].job.design),queued);
        await finishCurrentWork(page,4);
        await page.locator('#cmdBuild').click();
        const wing=await pickConstruction(page,'barracks');
        assert.match(await wing.locator('xpath=ancestor::article').textContent(),/12s → 9.6s/);
        await wing.click();
        await finishCurrentWork(page,4);
        assert.equal(await page.locator('[data-city="4"] [data-building=barracks2]').getAttribute('data-stage'),'complete');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await line.click();
        assert.equal(await page.evaluate(()=>Number(state.sites[4].job.seconds.toFixed(1))),13.6);
        await finishCurrentWork(page,4);
        const record=await page.evaluate(()=>{
            const parts=state.units.flatMap(roster);
            const storm=parts.find(p=>p.name==='Storm Troopers'),line=parts.find(p=>p.name==='Line Guard');
            const future=state.labs[0].designs.find(d=>d.name==='Storm Troopers');
            return {storm:[storm.maxHp,storm.speed,storm.defense,storm.kit],line:[line.maxHp,line.speed,line.defense,line.kit],
                future:[future.mud,future.kit],distinct:modelImage(storm,.58,0)!==modelImage(line,.58,0)};
        });
        assert.deepEqual(record,{storm:[61,1.45,0,'lightPack'],line:[96,.7,6,'protection'],future:[1.35,'engineer'],distinct:true});
        console.log('Infantry fitting',JSON.stringify(record));
    });
});

test('Armoured research produces a wheeled scout and a medium tracked tank with different terrain strengths', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        for(const key of ['light','lightTurret','standard','wheeled','scout','medium','armor','engine'])await learn(page,'Armoured',key);
        await design(page,{name:'Road Lynx',base:'scout',gun:'crewGun'});
        await design(page,{name:'Fen Tank',base:'medium',gun:'standard'});
        assert.match(await text(page,'designCapacity'),/1 of 3/);
        await openPartSlot(page,'armor');
        await page.locator('[data-part=armor]').focus();
        assert.match(await text(page,'designCompare'),/HP 143 → 167.*Steel 33 → 42/);
        await pickPart(page,'armor','armor');
        await pickPart(page,'engine','engine');
        assert.match(await text(page,'designCapacity'),/3 of 3/);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        const scout=page.getByRole('button',{name:'Produce Road Lynx'});
        const med=page.getByRole('button',{name:'Produce Fen Tank'});
        assert.equal(await med.count(),0);
        await scout.click();
        await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        assert.equal(await page.locator('[data-city="4"] [data-building=factory2]').getAttribute('data-stage'),'foundation');
        await finishCurrentWork(page,4);
        assert.equal(await page.locator('[data-city="4"] [data-building=factory2]').getAttribute('data-stage'),'complete');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await med.click();
        await finishCurrentWork(page,4);
        const record=await page.evaluate(()=>{
            const scout=state.assets.find(u=>u.name==='Road Lynx'),tank=state.units.flatMap(roster).find(u=>u.name==='Fen Tank');
            const paved=routeBetween(4,5),mud=routeBetween(0,1);
            const group={roster:[tank]};
            const tankSpeed=r=>Number((r.length*1000/marchTime(state,group,r)).toFixed(2));
            const design=state.labs[0].designs.find(d=>d.name==='Fen Tank');
            return {scout:[drivePace(state,scout,paved),drivePace(state,scout,mud),workPrice(state,4,'scout',scout).steel],
                tank:[tankSpeed(paved),tankSpeed(mud),workPrice(state,4,'tank',design).steel]};
        });
        assert.ok(record.scout[0]>record.tank[0]&&record.scout[1]<record.tank[1]&&record.scout[2]<record.tank[2]);
        console.log('Armor road, mud, steel',JSON.stringify(record));
    });
});

test('Artillery research compares ranges, enforces compatibility, and deploys the selected gun', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await clickCity(page,4);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'works')).click();
        await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        for(const key of ['gun','wheelgun','howitzer','longHowitzer'])await learn(page,'Artillery',key);
        await design(page,{name:'Ridge Short',base:'gun',gun:'fieldGun'});
        const circle=page.locator('#designRange .range-design');
        const before=Number(await circle.getAttribute('r'));
        await openPartSlot(page,'gun');
        await page.locator('[data-part=longHowitzer]').focus();
        assert.match(await text(page,'designCompare'),/range 185 → 270.*volley interval 3s → 5s/);
        await design(page,{name:'Ridge Long',base:'gun',gun:'longHowitzer'});
        assert.ok(Number(await circle.getAttribute('r'))>before);
        await pickPart(page,'base','wheelgun');
        await openPartSlot(page,'gun');
        assert.equal(await page.locator('[data-part=longHowitzer]').count(),0);
        assert.equal(await page.evaluate(()=>designProfile(state.labs[0],'wheelgun','longHowitzer','none')),null);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        const short=page.getByRole('button',{name:'Produce Ridge Short'}),long=page.getByRole('button',{name:'Produce Ridge Long'});
        assert.equal(await long.isDisabled(),true);
        await short.click();await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'works')).click();
        await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await long.click();await finishCurrentWork(page,4);
        await page.keyboard.press('Escape');
        const stackId=await page.evaluate(()=>{
            tick(state,state.time+balance.supportMs);render();
            return state.assets.find(u=>u.roster?.some(gun=>gun.name==='Ridge Long')).id;
        });
        await page.locator('[data-asset="'+stackId+'"]').focus();
        await page.keyboard.press('Enter');
        const ring=page.locator('#supportGuides circle[stroke=white]');
        assert.deepEqual(await ring.evaluateAll(circles=>circles.map(c=>+c.getAttribute('r')).sort((a,b)=>a-b)),[185,270]);
        const target=await page.evaluate(()=>{
            const enemy={...fresh().units[6],id:'long-range-target'};
            state.units.push(enemy);
            startSegment(state,enemy,{a:5,b:6,f:.3,g:1});holdPosition(state,enemy);
            render();
            return unitPosition(state,enemy);
        });
        await page.clock.runFor(300);
        const toLanding=await page.evaluate(id=>state.assets.find(u=>u.id===id).shot.landsAt-state.time,stackId);
        await page.clock.runFor(Math.ceil(toLanding)+120);
        const shots=await page.evaluate(id=>{
            const stack=state.assets.find(u=>u.id===id);
            return {ranges:stack.roster.map(missionRadius),intervals:stack.roster.map(gunInterval),shot:stack.shot,
                firing:state.battlefield.shots.filter(shot=>shot.attacker===id).map(shot=>shot.part.name)};
        },stackId);
        assert.deepEqual(shots.ranges,[185,270]);
        assert.deepEqual(shots.intervals,[3000,5000]);
        assert.deepEqual(shots.firing,['Ridge Long']);
        assert.ok(Math.hypot(shots.shot.tx-target.x,shots.shot.ty-target.y)<1);
        assert.ok(await page.locator('#effects [data-impact]').count());
        console.log('Artillery ranges and interval',JSON.stringify({ranges:shots.ranges,intervals:shots.intervals}));
    });
});

test('Vale Junction construction raises supplies and upgrades only its portions of multiple roads', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.locator('#pause').click();
        await clickCity(page,1);
        await page.locator('#cmdBuild').click();
        const industry=await pickConstruction(page,'industry');
        assert.equal(await industry.textContent(),'Upgrade Supply Works');
        assert.match(await page.locator('.construction-benefit').textContent(),/Supplies \+12\/min → \+18\/min/);
        assert.equal(await page.locator('.construction-models .construction-stage').count(),2);
        const before=await page.evaluate(()=>({stock:{...state.stocks[0]},income:incomeRates(state,0).supplies}));
        await industry.dblclick();
        const started=await page.evaluate(()=>({stock:state.stocks[0],paid:state.sites[1].job.paid}));
        for(const key of Object.keys(started.paid))assert.equal(before.stock[key]-started.stock[key],started.paid[key]);
        await page.evaluate(()=>{tick(state,state.sites[1].job.end);render()});
        assert.equal(await page.evaluate(()=>incomeRates(state,0).supplies),before.income+6);
        assert.ok(await page.locator('[data-industry="1"][data-industry-level="1"][visibility="visible"]').count());
        assert.match(await page.locator('.construction-benefit').textContent(),/Supplies \+18\/min → \+24\/min/);
        await industry.click();
        await page.evaluate(()=>{tick(state,state.sites[1].job.end);render()});
        assert.equal(await page.evaluate(()=>incomeRates(state,0).supplies),before.income+12);
        assert.ok(await page.locator('[data-industry="1"][data-industry-level="2"][visibility="visible"]').count());

        const road=await pickConstruction(page,'roads');
        assert.equal(await road.textContent(),'Upgrade Road Network');
        await road.click();
        const roads=await page.evaluate(()=>{
            const s=state,tank=state.units.find(u=>u.id==='u1');
            const r=routeBetween(1,13),other=routeBetween(0,1),job=s.sites[1].job;
            s.units=s.units.filter(u=>!u.side);
            dispatch(s,tank,13);
            const endBefore=s.orders[tank.id].end;
            // Inspect the route at completion just before applying the job, then complete it.
            advanceTime(s,job.end);
            const at=unitPosition(s,tank);
            finishWork(s);
            const after=unitPosition(s,tank);
            const sections=road=>roadPieces.get(road).map(piece=>[piece.province,roadPieceLevel(s,road,piece)]);
            render();
            return {at,after,endBefore,endAfter:s.orders[tank.id].end,r:sections(r),other:sections(other)};
        });
        assert.ok(Math.hypot(roads.at.x-roads.after.x,roads.at.y-roads.after.y)<1e-6);
        assert.ok(roads.endAfter<roads.endBefore);
        for(const route of [roads.r,roads.other]){
            assert.ok(route.some(([province,level])=>province===1&&level===1));
            assert.ok(route.some(([province,level])=>province!==1&&level===0));
        }
        assert.ok(await page.locator('[data-road-upgrade="1"][data-road-province="1"]').count()>=2);

        const legacy=await page.evaluate(()=>{
            const s=fresh(),r=routeBetween(1,13);
            s.sites[1].industry=1;s.roadLevels[roadKey(r)]=1;
            const old=roadPieces.get(r).map(piece=>roadPieceLevel(s,r,piece));
            startWork(s,1,'roads',0);tick(s,s.sites[1].job.end);
            return {old,merged:roadPieces.get(r).map(piece=>roadPieceLevel(s,r,piece)),
                output:provinceYield(s,1)[2]};
        });
        assert.ok(legacy.old.every(level=>level===1)&&legacy.merged.every(level=>level===1));
        assert.equal(legacy.output,18);
    });
});

test('resource PNGs remain in the economy UI and material highlights preserve city selection', async () => {
    await campaign(async page=>{
        const icons=page.locator('#resourceStrip img');
        assert.equal(await icons.count(),4);
        assert.deepEqual(await icons.evaluateAll(nodes=>nodes.map(img=>[img.naturalWidth,img.naturalHeight])),[[32,32],[32,32],[32,32],[32,32]]);
        await clickCity(page,4);
        assert.match(await page.locator('#provinceEconomy img').getAttribute('src'),/supplies-32.png$/);
        await page.locator('#cmdBuild').click();
        const factory=await pickConstruction(page,'factory');
        const price=factory.locator('xpath=ancestor::article').locator('.work-price img');
        assert.deepEqual(await price.evaluateAll(nodes=>nodes.map(img=>img.getAttribute('src').split('/').at(-1))),
            ['money-16.png','steel-16.png','fuel-16.png']);
        await page.keyboard.press('Escape');
        await page.locator('#resourceStrip button').filter({hasText:'Supplies'}).click();
        await page.locator('#resourceToggle').click();
        assert.equal(await page.locator('[data-p="4"]').evaluate(node=>node.classList.contains('resource-highlight')),true);
        await page.locator('#clearSelection').click();
        await page.locator('[data-city-label="4"]').click();
        assert.equal(await text(page,'selectionTitle'),'Highwatch City');
        assert.match(await text(page,'provinceEconomy'),/Supplies \+14\/min/);
    });
});

test('fresh research and the designer keep chassis bare until individual parts are fitted', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.locator('#research').click();
        const armour=page.getByRole('tab',{name:'Armoured'}),classes=page.getByRole('tab',{name:'Unit Classes'});
        const tech=key=>page.locator('[data-tech="'+key+'"]');
        const researchPreview=()=>page.locator('#techPic').getAttribute('src');
        const designerPreview=()=>page.locator('#designPic').getAttribute('src');

        await armour.click();
        await tech('light').click();
        const hull=await researchPreview();
        assert.equal(await tech('light').locator('img').getAttribute('src'),hull);
        const bareModel=await page.evaluate(()=>modelImage({type:'tank',side:0,base:'light',turret:'none',gun:'none',kit:'none',armor:'none',engine:'none'},.58,0));
        assert.equal(hull,bareModel);
        await tech('lightTurret').click();
        const shell=await researchPreview();
        assert.notEqual(shell,hull);
        assert.equal(await tech('lightTurret').locator('img').getAttribute('src'),shell);
        await tech('standard').click();
        const armed=await researchPreview();
        assert.notEqual(armed,shell);
        assert.match(await text(page,'techPrerequisite'),/Light turret/);

        await learn(page,'Armoured','light');
        await classes.click();
        await pickPart(page,'base','light');
        assert.match(await page.locator('[data-part-slot=turret]').textContent(),/Empty/);
        assert.match(await page.locator('[data-part-slot=gun]').textContent(),/Empty/);
        assert.equal(await designerPreview(),hull);
        await learn(page,'Armoured','lightTurret');
        await tech('light').click();
        assert.equal(await researchPreview(),hull);
        await classes.click();
        assert.match(await page.locator('[data-part-slot=turret]').textContent(),/Empty/);
        assert.equal(await designerPreview(),hull);
        await pickPart(page,'turret','lightTurret');
        assert.equal(await designerPreview(),shell);
        await openPartSlot(page,'gun');
        assert.equal(await page.locator('[data-part=standard]').getAttribute('aria-disabled'),'true');
        await learn(page,'Armoured','standard');
        await classes.click();
        await pickPart(page,'gun','standard');
        assert.equal(await designerPreview(),armed);
        await pickPart(page,'gun','none');
        assert.equal(await designerPreview(),shell);
        await pickPart(page,'turret','none');
        assert.equal(await designerPreview(),hull);

        await design(page,{name:'Bridge Guard',base:'light',gun:'standard'});
        await page.locator('#newClass').click();
        await page.locator('#classCards .class-card').filter({hasText:'Bridge Guard'}).click();
        assert.match(await page.locator('[data-part-slot=turret]').textContent(),/Light turret/);
        assert.equal(await designerPreview(),armed);
        // An equipped design from before turret IDs also reopens equipped.
        await page.evaluate(()=>{
            const {turret,...old}=state.labs[0].designs[0];
            state.labs[0].designs.push({...old,name:'Legacy tank'});
            showClasses();
        });
        await page.locator('#classCards .class-card').filter({hasText:'Legacy tank'}).click();
        assert.match(await page.locator('[data-part-slot=turret]').textContent(),/Light turret/);
        assert.equal(await designerPreview(),armed);
        await pickPart(page,'turret','none');
        assert.equal(await designerPreview(),hull);
        await page.keyboard.press('Escape');

        await page.evaluate(()=>{state.sites[4].factory=1;render()});
        await clickCity(page,4);
        await page.locator('#cmdProduce').click();
        const build=page.getByRole('button',{name:'Produce Bridge Guard'});
        assert.equal(await build.locator('xpath=ancestor::article').locator('.work-art img').getAttribute('src'),armed);
        await build.click();
        await finishCurrentWork(page,4);
        const deployed=await page.evaluate(()=>{
            const part=state.units.flatMap(roster).find(p=>p.name==='Bridge Guard');
            return {turret:part.turret,gun:part.gun,art:modelImage(part,.58,0)};
        });
        assert.deepEqual(deployed,{turret:'lightTurret',gun:'standard',art:armed});
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        await armour.click();
        await tech('light').click();
        assert.equal(await researchPreview(),hull);
    });
});

test('province landscapes stay selectable and only cities receive map labels', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const checks=await page.evaluate(()=>{
            const invalid=provinces.flatMap((p,i)=>{
                const wet=Math.abs(p.x-riverCenter(p.y))<=riverWidth(p.y);
                const connected=capitals.every(capital=>i===capital||fastestRoute(i,capital,r=>r.length));
                const [x,y]=industrySites[i];
                const polygon=el('terrainLayer').children[i];
                return wet||!polygon.isPointInFill(new DOMPoint(p.x,p.y))||!polygon.isPointInFill(new DOMPoint(x,y))||!connected?[i]:[];
            });
            const extras=routeList.filter(r=>{
                const signs=r.pts.map(p=>Math.sign(p.x-riverCenter(p.y))).filter(Boolean);
                const count=signs.slice(1).filter((v,i)=>v!==signs[i]).length;
                return count!==Number(!!r.crossing);
            }).map(r=>[r.a,r.b]);
            window.originalScenery=el('scenery').firstElementChild;
            return {invalid,extras};
        });
        assert.deepEqual(checks,{invalid:[],extras:[]});
        assert.equal(await page.locator('#bridges [data-bridge]').count(),4);
        assert.deepEqual(await page.locator('#labels text').allTextContents(),
            await page.evaluate(()=>Object.entries(cityNames).map(([i,name])=>capitals.includes(+i)?'★ '+name:name)));
        assert.equal(await page.locator('.province-specialty,.province-dot').count(),0);

        for(const [x,y,province,title,yieldText] of [
            [346,241,5,'Eastmere','Steel +12/min'],
            [196,367,8,'Reedhaven','Supplies +8/min'],
            [298,374,9,'Mossbank','Fuel +10/min'],
            [427,267,6,'Copper Gate','Steel +8/min']
        ]){
            await clickMap(page,x,y);
            assert.equal(await page.evaluate(()=>inspected),province);
            assert.equal(await text(page,'selectionTitle'),title);
            assert.ok((await text(page,'provinceEconomy')).includes(yieldText));
            assert.ok(await page.locator('#provinceEconomy img').count());
            assert.ok(await page.locator('[data-p="'+province+'"].selected-province').count());
            await page.locator('#clearSelection').click();
        }
        await page.locator('#zoomOut').click();
        assert.ok(Number((await text(page,'zoomReset')).replace('%',''))<100);
        await page.setViewportSize({width:390,height:740});
        await page.locator('#zoomReset').click();
        assert.equal(await page.evaluate(()=>originalScenery===el('scenery').firstElementChild),true);
        const coast=await page.evaluate(()=>provinces[17]);
        await clickMap(page,coast.x,coast.y+10);
        assert.equal(await page.evaluate(()=>inspected),17);
    });
});

test('outer provinces remain selectable beyond the old perimeter at full zoom and while panned', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const select=async (x,y,i)=>{
            await clickMap(page,x,y);
            assert.equal(await page.evaluate(()=>inspected),i);
            assert.equal(await page.locator('.selected-province').evaluate(node=>getComputedStyle(node).stroke),'none');
            await page.locator('#clearSelection').click();
        };
        await select(-20,310,4);
        await select(305,491,17);
        assert.equal(await page.locator('#provinceBorders').evaluate(node=>node.getAttribute('d').match(/M/g).length),31);

        await page.mouse.move(960,540);
        await page.mouse.down();
        await page.mouse.move(1720,210,{steps:6});
        await page.mouse.up();
        assert.equal(await page.locator('#map').getAttribute('viewBox'),'-68 60 840 530');
        await select(-81,510,16);
    });
});

test('wheeled armor follows the preview across Copper Gate Bridge and can stop on the crossing', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const route=await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.units=[];
            state.labs[0].known=['light','lightTurret','standard','wheeled'];
            const d=blueprint(state,0,'Bridge Armor','wheeled','standard','none');
            const tank={...d,id:'bridge-test',pos:5,side:0,hp:d.maxHp,tanks:1,infantry:0};
            state.units.push(tank);
            const r=routeBetween(5,6),crossing=r.crossing.points[1];
            const i=r.pts.findIndex(p=>p.x===crossing[0]&&p.y===crossing[1]);
            const paths=[{type:'infantry',side:0,pos:4},{type:'tank',side:0,pos:4}].map(u=>marchPlan(state,u,9));
            render();
            return {duration:marchTime(state,tank,r),bridgeFraction:r.dist[i]/r.length,paths};
        });
        assert.deepEqual(route.paths.map(path=>path.stops),[[8,9],[5,9]]);
        await ground(page,'bridge-test').click();
        await page.locator('#cmdmove').click();
        // The junction remains usable with no marker drawn on it.
        const dest=await page.evaluate(()=>provinces[6]);
        const screen=await mapScreen(page,dest.x,dest.y);
        await page.mouse.move(screen.x,screen.y);
        await page.clock.runFor(50);
        assert.match(await page.locator('#movePreview path').first().getAttribute('d'),/L389\.00 270\.00/);
        await clickMap(page,dest.x,dest.y);
        assert.match(await text(page,'moveDetails'),/Copper Gate/);
        await page.locator('#commitMove').click();
        assert.equal(await page.evaluate(()=>state.orders['bridge-test'].duration),route.duration);
        await page.evaluate(bridgeFraction=>{
            const order=state.orders['bridge-test'];
            tick(state,order.start+roadTimeBetween(order.profile,order.route,order.origin,order.from,bridgeFraction));
            render();
        },route.bridgeFraction);
        await page.locator('#cmdStop').click();
        const stop=await page.evaluate(()=>{
            const u=state.units[0],r=state.orders[u.id],p=unitPose(state,u);
            return {x:p.x,y:p.y,f:r.frozen,held:r.held};
        });
        assert.ok(stop.held&&Math.abs(stop.x-389)<.001&&Math.abs(stop.y-270)<.001,JSON.stringify(stop));
        await page.locator('#cmdmove').click();
        await clickMap(page,dest.x,dest.y);
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{tick(state,state.orders['bridge-test'].end);render()});
        assert.equal(await page.evaluate(()=>state.units[0].pos),6);
        console.log('Copper Gate bridge',JSON.stringify({crossing:route.duration,stop,paths:route.paths}));
    });
});

test('resolved land volleys animate each armed class and leave cosmetic scars at their impacts', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const report=await page.evaluate(()=>{
            state=fresh();state.nextAI=state.nextDay=Infinity;
            const foot={id:'foot',type:'infantry',gun:'smg',side:0,attack:9,maxHp:80};
            const tank={id:'heavy',type:'tank',base:'heavy',turret:'heavyTurret',gun:'cannon',kit:'secondary',
                side:0,attack:27,support:8,maxHp:145};
            const group={id:'mixed',name:'Mixed stack',pos:5,side:0};
            configureGroup(group,[foot,tank],190);
            const enemy={id:'road-guard',name:'Road guard',pos:6,type:'infantry',gun:'rifle',side:1,
                attack:12,hp:80,maxHp:80,infantry:1,tanks:0};
            state.units=[group,enemy];
            dispatch(state,enemy,5);tick(state,16500);dispatch(state,group,6);
            tick(state,contact(state).time);
            const next=state.fights[0].next;
            const initialHp=enemy.hp;
            tick(state,next+55);render();
            const shot=state.battlefield.shots.find(shot=>shot.gun==='cannon');
            const weapons=state.battlefield.shots.filter(shot=>shot.attacker===group.id).map(shot=>shot.gun);
            const recoil=shotMuzzle(shot,2),rest=shotMuzzle(shot,1);
            const standard=shotMuzzle({...shot,part:{...shot.part,gun:'standard'}},2);
            const frame=modelFrame(tank,0,0,{aim:Math.PI/2,stage:2});
            const before={hp:enemy.hp,serial:state.battlefield.nextId,scars:state.battlefield.scars.length};
            inspect(5);render();render();
            const after={hp:enemy.hp,serial:state.battlefield.nextId,scars:state.battlefield.scars.length};
            return {initialHp,before,after,weapons,shot,recoilDistance:Math.hypot(recoil.x-rest.x,recoil.y-rest.y),
                fittingDistance:Math.hypot(recoil.x-standard.x,recoil.y-standard.y),hull:frame.heading,swivel:frame.swivel,
                visible:!!document.querySelector('[data-muzzle="cannon"]'),
                anchored:state.battlefield.scars.some(mark=>mark.x===shot.impact.x&&mark.y===shot.impact.y)};
        });
        assert.deepEqual(report.weapons,['smg','cannon','secondary']);
        assert.equal(report.before.hp,report.initialHp-report.shot.result.damage);
        assert.deepEqual(report.after,report.before);
        assert.ok(report.visible&&report.anchored&&report.recoilDistance>1&&report.fittingDistance>.25);
        assert.equal(report.hull,0);
        assert.equal(report.swivel,Math.PI/2);
        const frozenAt=await stateTime(page),effect=await page.locator('#effects').innerHTML();
        await page.clock.runFor(650);
        assert.equal(await stateTime(page),frozenAt);
        assert.equal(await page.locator('#effects').innerHTML(),effect);
        await page.locator('#zoomIn').click();
        await page.locator('#zoomReset').click();
        await page.locator('#restart').click();
        assert.equal(await page.locator('#battleScars [data-scar]').count(),0);
    });
});

test('artillery records independent muzzle and impact positions and leaves water unscarred', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const fixture=await page.evaluate(()=>{
            state=fresh();state.units=[];state.nextAI=state.nextDay=Infinity;
            state.labs[0].known=['trackgun','cairnLongHowitzer'];
            const fitting=blueprint(state,0,'Copper Long Gun','trackgun','cairnLongHowitzer','none');
            const gun=deploy(state,'trackgun',5,0,fitting);
            const unarmed=deploy(state,'carrier',6,1,{gun:'none',attack:0});
            const scout=deploy(state,'scout',5,0);
            scout.order={mode:'drive',legs:[{a:5,b:6,f:.35,g:.35}]};
            beginDriveLeg(state,scout);stopSupport(scout);
            tick(state,284);
            render();
            const shot=state.battlefield.shots[0];
            return {id:gun.id,gun:gun.shot,shot,unarmed:unarmed.id};
        });
        assert.deepEqual(fixture.shot.impact,{x:474,y:268});
        assert.equal(fixture.shot.result.damage,0);
        assert.ok(Math.hypot(fixture.gun.tx-fixture.gun.x,fixture.gun.ty-fixture.gun.y)>100);
        assert.ok(await page.locator('[data-muzzle="longHowitzer"]').isVisible());
        assert.ok(await page.locator('#effects [data-shell]').isVisible());
        assert.equal(await page.locator('#effects [data-impact]').count(),0);
        await page.locator('[data-asset="'+fixture.id+'"]').focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('#supportGuides circle[stroke=white]').isVisible());
        const surfaces=await page.evaluate(({id,unarmed})=>{
            const gun=state.assets.find(u=>u.id===id);
            const count=state.battlefield.nextId,first=state.battlefield.shots[0];
            tick(state,first.landsAt);
            const landed=first.result.target===unarmed&&first.result.damage===30;
            state.assets=state.assets.filter(u=>u.id!==unarmed);
            tick(state,6500);render();
            const stopped=count===state.battlefield.nextId&&!el('effects').children.length;
            const impact={x:402,y:294};
            const water=supportLandShot(state,gun,impact,impact,{target:null,damage:0},
                {side:gun.side,position:gun,reach:missionRadius(gun),attack:30});
            tick(state,water.landsAt+50);render();
            return {landed,stopped,water:water.surface,shoreScar:state.battlefield.scars.some(mark=>mark.surface==='water'),
                noUnarmedFire:state.battlefield.shots.every(shot=>shot.attacker!==unarmed),
                deck:battleSurface({x:389,y:270}),dirt:battleSurface(sampleRoute(routeBetween(5,9),5,.5)),
                paved:battleSurface({x:352,y:273}),grass:battleSurface({x:440,y:305})};
        },fixture);
        assert.deepEqual(surfaces,{landed:true,stopped:true,water:'water',shoreScar:false,noUnarmedFire:true,
            deck:'deck',dirt:'dirt',paved:'paved',grass:'grass'});
        assert.ok(await page.locator('#effects [data-impact-surface=water]').isVisible());
    });
});

test('illustrated assembly saves a separate variant with matching shelf and factory quotes while research runs', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.labs[0].known=['light','lightTurret','standard','secondary'];
            state.sites[4].factory=1;
            render();
        });
        await page.locator('#research').click();
        await page.locator('[data-tech=grenades]').click();
        await page.locator('#startTech').click();
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        assert.ok(await page.locator('#classShelf').isVisible());
        assert.equal(await page.locator('#researchSlots').isVisible(),false);
        await pickPart(page,'base','light');
        const artwork=()=>page.locator('#designPic').getAttribute('src');
        const bare=await artwork();
        await openPartSlot(page,'turret');
        const turret=page.locator('[data-part=lightTurret]');
        await turret.focus();
        assert.notEqual(await artwork(),bare);
        assert.match(await page.locator('[data-part-slot=turret]').textContent(),/Empty/);
        await turret.press('Enter');
        await pickPart(page,'gun','standard');
        await page.locator('#designName').fill('Vale Standard');
        const armed=await artwork(),price=await text(page,'designCost');
        await page.clock.runFor(1300);
        await page.getByRole('tab',{name:'Infantry'}).click();
        assert.ok(await page.locator('#researchSlots').isVisible());
        assert.ok(await page.locator('#researchSlots progress').first().evaluate(bar=>bar.value>0));
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        assert.equal(await page.locator('#designName').inputValue(),'Vale Standard');
        assert.equal(await artwork(),armed);
        await page.locator('#saveDesign').click();
        const cards=page.locator('.class-card');
        await cards.first().click();
        await pickPart(page,'kit','secondary');
        await page.locator('#designName').fill('Vale Secondary');
        const armedVariant=await artwork(),variantPrice=await text(page,'designCost');
        assert.notEqual(armedVariant,armed);
        assert.match(await text(page,'designCapacity'),/2 of 3/);
        await page.locator('#saveClassCopy').click();
        assert.deepEqual(await cards.locator(':scope > img').evaluateAll(nodes=>nodes.map(node=>node.src)),[armed,armedVariant]);
        await page.locator('#exitLab').click();
        await clickCity(page,4);
        await page.locator('#cmdProduce').click();
        for(const [name,image,quote] of [['Vale Standard',armed,price],['Vale Secondary',armedVariant,variantPrice]]){
            const row=page.getByRole('button',{name:'Produce '+name,exact:true}).locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-art img').getAttribute('src'),image);
            assert.equal(await row.locator('.work-price').textContent(),quote.trim().replace(/ per unit$/,''));
        }
    });
});

test('land dots follow exact graph contact and remain centered when a mixed stack stops on a bridge', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const scenarios=await page.evaluate(()=>{
            const foot=(id,pos,side)=>({id,pos,side,type:'infantry',name:id,attack:12,hp:80,maxHp:80,infantry:1,tanks:0});
            const setup=()=>{
                const s=fresh();
                s.nextAI=s.nextDay=Infinity;s.units=[];
                return s;
            };
            const route=routeBetween(5,6);
            const head=setup(),a=foot('alpha',5,0),b=foot('bravo',6,1);
            head.sites[5].roads=2;
            head.units=[a,b];dispatch(head,a,6);dispatch(head,b,5);
            const at=contact(head).time;
            tick(head,at-10);
            const before=head.fights.length;
            // Carry both armies over the predicted crossing in a single 2× simulation update.
            tick(head,head.time+900*2);
            const pa=unitPosition(head,a),pb=unitPosition(head,b);

            const held=setup(),mover=foot('approaching',5,0),guard=foot('holding',6,1);
            held.units=[mover,guard];
            startSegment(held,guard,{a:6,b:5,f:.39,g:.39});holdPosition(held,guard);
            dispatch(held,mover,6);tick(held,Math.ceil(contact(held).time)+10);
            const first=unitPosition(held,mover),second=unitPosition(held,guard);

            const separate=setup(),left=foot('northbound',1,0),right=foot('eastbound',1,1);
            separate.units=[left,right];
            startSegment(separate,left,{a:1,b:13,f:.015,g:1});
            startSegment(separate,right,{a:1,b:2,f:.015,g:1});
            const gapAtStart=Math.hypot(unitPosition(separate,left).x-unitPosition(separate,right).x,
                unitPosition(separate,left).y-unitPosition(separate,right).y);
            const noContact=contact(separate).time===Infinity;
            tick(separate,3000);

            state=setup();
            const mixed=foot('mixed',5,0);
            configureGroup(mixed,[{...roster(mixed)[0],id:'foot'},
                {type:'tank',id:'armor',name:'Medium Guard',base:'medium',gun:'standard',turret:'lightTurret',
                    side:0,maxHp:143,attack:22,speed:1.2},
                {type:'gun',id:'towed',name:'Ridge gun',gunFamily:'fieldGun',side:0,maxHp:65,attack:24,speed:1}],255);
            state.units=[mixed];
            const gun=deploy(state,'gun',4,0);
            const bridge=route.pts.findIndex(p=>p.x===389&&p.y===270),fractionHere=route.dist[bridge]/route.length;
            startSegment(state,mixed,{a:5,b:6,f:0,g:1});
            tick(state,roadTimeBetween(state.orders.mixed.profile,route,5,0,fractionHere));
            choose(mixed.id);
            return {before,heads:head.fights.length,same:Math.hypot(pa.x-pb.x,pa.y-pb.y),
                held:held.fights.length,stationary:Math.hypot(first.x-second.x,first.y-second.y),
                near:gapAtStart,noContact,unrelated:separate.fights.length,gun:gun.id};
        });
        assert.deepEqual([scenarios.before,scenarios.heads,scenarios.held,scenarios.unrelated],[0,1,1,0]);
        assert.ok(scenarios.same<1e-7&&scenarios.stationary<1e-7&&scenarios.near<10&&scenarios.noContact);
        await page.locator('#cmdStop').click();
        const dot=page.locator('[data-unit-position=mixed]');
        assert.equal(await page.locator('[data-unit-position]').count(),2);
        assert.ok(await page.locator('[data-unit-position="'+scenarios.gun+'"]').count());
        const location=await dot.getAttribute('transform');
        assert.match(location,/translate\(389(?:\.0+)? 270(?:\.0+)?\)/);
        await page.locator('#zoomIn').click();
        await page.clock.runFor(800);
        assert.equal(await dot.getAttribute('transform'),location);
        assert.ok(await dot.evaluate(node=>{
            const c=node.querySelector('circle');
            return Math.abs(2*c.r.baseVal.value*c.getScreenCTM().a-7)<.02;
        }));
    });
});

test('the live route starts at the infantry dot and ends at the confirmed road waypoint', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const target=await page.evaluate(()=>{
            state.nextAI=state.nextDay=Infinity;
            const u=state.units.find(v=>v.id==='u2');
            state.units=[u];
            choose(u.id);
            return sampleRoute(routeBetween(6,10),6,.5);
        });
        await page.locator('#cmdmove').click();
        await clickMap(page,target.x,target.y);
        const confirmed=await page.locator('#movePreview .preview-point').evaluate(marker=>
            ({x:+marker.getAttribute('cx'),y:+marker.getAttribute('cy')}));
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{
            const r=state.orders.u2,route=routeBetween(5,6);
            const span=route.pts.findIndex(p=>p.x===389&&p.y===270);
            tick(state,r.start+roadTimeBetween(r.profile,route,5,0,route.dist[span]/route.length));
            render();
        });
        const read=()=>page.evaluate(()=>{
            const path=document.querySelector('[data-remaining-route=u2] [data-route-line]');
            const flow=document.querySelector('[data-remaining-route=u2] [data-route-flow]');
            const end=document.querySelector('[data-remaining-route=u2] [data-route-end]');
            const marker=document.querySelector('[data-unit-position=u2]');
            const dot=unitPosition(state,state.units[0]);
            const tail=path?.getAttribute('d');
            const vertices=tail?.split(/[ML]/).slice(1).map(point=>point.split(' ').map(Number));
            const start=vertices?.[0],finish=vertices?.at(-1);
            return {dot:{x:dot.x,y:dot.y},start:start&&{x:start[0],y:start[1]},vertices,
                finish:finish&&{x:finish[0],y:finish[1]},stroke:path?.getAttribute('stroke'),
                width:path?.getAttribute('stroke-width'),outline:path?.previousElementSibling.getAttribute('stroke-width'),
                flow:flow?.getAttribute('stroke-dashoffset'),flowPattern:flow?.getAttribute('stroke-dasharray'),
                markerAbove:!!path&&(path.compareDocumentPosition(marker)&Node.DOCUMENT_POSITION_FOLLOWING)!==0,
                end:end&&{x:+end.getAttribute('cx'),y:+end.getAttribute('cy')}};
        });
        const crossing=await read();
        assert.ok(Math.hypot(crossing.start.x-389,crossing.start.y-270)<1e-8);
        assert.ok(Math.hypot(crossing.end.x-target.x,crossing.end.y-target.y)<1.4);
        assert.deepEqual(crossing.end,confirmed);
        assert.ok(!crossing.vertices.some(([x,y])=>x===369&&y===270));
        assert.deepEqual([crossing.stroke,crossing.width,crossing.outline,crossing.markerAbove],['#56b8ff','2.5','4',true]);
        assert.equal(crossing.flowPattern,'5 11');
        await page.evaluate(()=>{tick(state,state.time+300);render()});
        const advanced=await read();
        assert.ok(advanced.start.x>crossing.start.x);
        assert.ok(Number(advanced.flow)<Number(crossing.flow));
        assert.deepEqual(advanced.start,advanced.dot);
        assert.deepEqual(advanced.end,crossing.end);
        assert.deepEqual(advanced.finish,advanced.end);
        const pausedFlow=advanced.flow,pausedTime=await stateTime(page);
        await page.clock.runFor(800);
        assert.deepEqual(await page.evaluate(()=>({flow:document.querySelector('[data-remaining-route=u2] [data-route-flow]')?.getAttribute('stroke-dashoffset'),time:state.time})),
            {flow:pausedFlow,time:pausedTime});
        await page.locator('#cmdattack').click();
        await clickCity(page,6);
        const attack=await read();
        assert.equal(attack.stroke,'#ff655a');
        assert.ok(Math.hypot(attack.start.x-advanced.dot.x,attack.start.y-advanced.dot.y)<1e-8);
        await page.locator('#cmdStop').click();
        const stopped=await read();
        assert.equal(stopped.start,undefined);
        assert.deepEqual(stopped.dot,attack.dot);
        await page.locator('#cmdmove').click();
        await clickMap(page,target.x,target.y);
        await page.locator('#commitMove').click();
        assert.ok(Math.hypot((await read()).start.x-stopped.dot.x,(await read()).start.y-stopped.dot.y)<.02);
        await page.evaluate(()=>{
            while(state.orders.u2&&!state.orders.u2.held)tick(state,state.orders.u2.end);
            render();
        });
        const arrived=await read();
        assert.equal(arrived.start,undefined);
        assert.ok(Math.hypot(arrived.dot.x-crossing.end.x,arrived.dot.y-crossing.end.y)<1e-6);
    });
});

test('light engine and armor fit independently and production keeps earlier equipment snapshots', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{state.sites[4].factory=1;render()});
        await page.locator('#research').click();
        await learn(page,'Armoured','light');
        await learn(page,'Armoured','engine');
        const className='Larch Runner';
        await design(page,{name:className,base:'light',engine:'engine'});
        const first=await page.evaluate(()=>state.labs[0].designs[0]);
        assert.deepEqual([first.engine,first.armor,first.kit,first.load],['engine','none','none',1]);
        await learn(page,'Armoured','lightTurret');
        await learn(page,'Armoured','standard');
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('.class-card').filter({hasText:className}).click();
        await pickPart(page,'turret','lightTurret');
        await pickPart(page,'gun','standard');
        await page.locator('#saveDesign').click();
        const branches=await page.locator('#classTree [data-branch]').evaluateAll(nodes=>nodes.map(lane=>
            [...lane.querySelectorAll('[data-part-slot]')].map(slot=>slot.dataset.partSlot)));
        assert.deepEqual(branches,[['turret','gun'],['engine'],['armor'],['kit']]);
        const viewport=page.viewportSize();
        await page.setViewportSize({width:360,height:760});
        const clipped=await page.locator('#classTree').evaluate(tree=>{
            const bounds=tree.getBoundingClientRect();
            return [...tree.querySelectorAll('.part-slot')].filter(slot=>{
                const rect=slot.getBoundingClientRect();
                const label=slot.querySelector('.part-slot-text');
                return rect.left<bounds.left||rect.right>bounds.right+1||
                    label.getBoundingClientRect().right>rect.right||label.scrollWidth>label.clientWidth+1;
            }).map(slot=>slot.dataset.partSlot);
        });
        assert.deepEqual(clipped,[],'each assembly slot fits at 360px');
        await page.setViewportSize(viewport);
        const quote=async()=>{
            const cost=(await text(page,'designCost')).trim().replace(/ per unit$/,'');
            const health=await page.locator('#estimate [data-stat=health] b').textContent();
            const speed=await page.locator('#estimate [data-stat=speed] b').textContent();
            return {cost,health,speed,seconds:parseFloat(await text(page,'designFacility'))};
        };
        const produce=async (expected,price)=>{
            await page.locator('#exitLab').click();
            await clickCity(page,4);
            await page.locator('#cmdProduce').click();
            const button=page.getByRole('button',{name:'Produce '+className});
            const row=button.locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-price').textContent(),expected.cost);
            assert.equal(parseFloat(await row.locator('.work-action output').textContent()),expected.seconds);
            await button.click();
            const job=await page.evaluate(()=>state.sites[4].job);
            assert.equal(job.end-job.start,expected.seconds*1000);
            assert.deepEqual([job.paid.money,job.paid.steel,job.paid.fuel],price);
            await finishCurrentWork(page,4);
            await page.keyboard.press('Escape');
        };
        const firstQuote=await quote();
        assert.deepEqual([firstQuote.seconds,firstQuote.health,firstQuote.speed],[15,'95','10.96']);
        await produce(firstQuote,[28,29,13]);
        await page.locator('#research').click();
        await learn(page,'Armoured','armor');
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('.class-card').filter({hasText:className}).click();
        await openPartSlot(page,'armor');
        await page.locator('[data-part=armor]').focus();
        assert.match(await text(page,'designCompare'),/HP 95 → 119.*build time .*road speed/);
        await pickPart(page,'armor','armor');
        const armoredQuote=await quote();
        assert.deepEqual([armoredQuote.seconds,armoredQuote.health,armoredQuote.speed],[19,'119','10.00']);
        await page.locator('#saveDesign').click();
        await learn(page,'Armoured','secondary');
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('.class-card').filter({hasText:className}).click();
        await openPartSlot(page,'kit');
        const secondary=page.locator('[data-part=secondary]');
        await secondary.focus();
        assert.equal(await secondary.getAttribute('aria-disabled'),'true');
        assert.match(await text(page,'designCompare'),/Uses 4 of 3 mount points\. Free 1 mount point to fit it\./);
        await produce(armoredQuote,[33,38,13]);
        const parts=await page.evaluate(name=>{
            const route=routeList.find(r=>r.surface==='paved');
            return state.units.flatMap(roster).filter(p=>p.name===name).map(p=>{
                const field={...p,roster:[p]};
                const roadSpeed=route.length*1000/marchProfile(state,field,route).total;
                return [p.turret,p.gun,p.engine,p.armor,p.maxHp,roadSpeed.toFixed(2)];
            });
        },className);
        assert.deepEqual(parts,[['lightTurret','standard','engine','none',95,'10.96'],
            ['lightTurret','standard','engine','armor',119,'10.00']]);
    });
});

test('artillery shells leave their fitted muzzles, pause in world space, and resolve once on landing', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const launch=await page.evaluate(()=>{
            const trials=[];
            for(const [type,gun] of [['gun','longHowitzer'],['wheelgun','brackenHowitzer'],['trackgun','cairnLongHowitzer']]){
                const fixture=fresh();
                fixture.nextAI=fixture.nextDay=Infinity;
                fixture.units=fixture.units.filter(u=>u.id==='u6');
                fixture.labs[0].known=[type,gun];
                const design=blueprint(fixture,0,'River Battery',type,gun,'none');
                const battery=deploy(fixture,type,5,0,design);
                const scout=deploy(fixture,'scout',5,0);
                scout.order={mode:'drive',legs:[{a:5,b:6,f:.35,g:.35}]};
                beginDriveLeg(fixture,scout);stopSupport(scout);
                const target=provinces[6];
                tick(fixture,250);
                const shot=fixture.battlefield.shells[0],start=artilleryShellPoint(shot,0);
                const middle=artilleryShellPoint(shot,.5),end=artilleryShellPoint(shot,1);
                const forward=shotMuzzle(shot,1);
                const short=shotMuzzle({...shot,part:{...shot.part,gunFamily:'fieldGun',longGun:false}},2);
                trials.push({type,start:Math.hypot(start.x-shot.muzzle.x,start.y-shot.muzzle.y),
                    arc:(shot.muzzle.y+end.y)/2-middle.y,end:Math.hypot(end.x-target.x,end.y-target.y),
                    recoil:Math.hypot(forward.x-start.x,forward.y-start.y),
                    barrel:Math.hypot(short.x-start.x,short.y-start.y)});
                if(type==='trackgun'){
                    state=fixture;
                    selectAsset(battery.id);
                }
            }
            render();
            const shot=state.battlefield.shells[0];
            return {trials,time:state.time,end:shot.landsAt,muzzle:shot.muzzle,impact:shot.impact};
        });
        assert.equal(launch.trials.length,3);
        assert.ok(launch.trials.every(trial=>trial.start===0&&trial.arc>8&&trial.end<1e-8&&trial.recoil>0&&trial.barrel>0));
        const shell=page.locator('#effects [data-shell]');
        const original=await shell.getAttribute('transform');
        assert.equal(original,`translate(${launch.muzzle.x} ${launch.muzzle.y})`);
        assert.equal(await page.locator('#effects [data-muzzle=longHowitzer]').getAttribute('transform'),original);
        const assertAligned=async()=>{
            const actual=await shell.evaluate(node=>{
                const p=new DOMPoint().matrixTransform(node.getScreenCTM());
                return {x:p.x,y:p.y};
            });
            const expected=await mapScreen(page,launch.muzzle.x,launch.muzzle.y);
            assert.ok(Math.hypot(actual.x-expected.x,actual.y-expected.y)<.001);
            return actual;
        };
        const normal=await assertAligned();
        await page.locator('#zoomIn').click();
        const zoomed=await assertAligned();
        assert.notDeepEqual(zoomed,normal);
        const drag=await mapScreen(page,420,160);
        await page.mouse.move(drag.x,drag.y);
        await page.mouse.down();
        await page.mouse.move(drag.x+70,drag.y+35);
        await page.mouse.up();
        assert.notDeepEqual(await assertAligned(),zoomed);
        await page.clock.runFor(300);
        assert.equal(await shell.getAttribute('transform'),original);
        assert.equal(await page.evaluate(()=>state.units[0].hp),80);
        assert.equal(await page.locator('#battleScars [data-scar]').count(),0);

        await page.locator('#gameSpeed').selectOption('2');
        await page.locator('#pause').click();
        await page.clock.runFor(175);
        assert.notEqual(await shell.getAttribute('transform'),original);
        const mid=await stateTime(page);
        assert.ok(mid-launch.time>=315&&mid<launch.end);
        await page.locator('#gameSpeed').selectOption('1');
        const midflight=await shell.getAttribute('transform');
        await page.clock.runFor(75);
        assert.notEqual(await shell.getAttribute('transform'),midflight);
        const slow=await stateTime(page);
        assert.ok(slow-mid>=60&&slow-mid<140);
        await page.locator('#pause').click();
        await page.evaluate(end=>{tick(state,end-1);render()},launch.end);
        assert.equal(await shell.count(),1);
        assert.equal(await page.locator('#effects [data-impact]').count(),0);
        assert.equal(await page.evaluate(()=>state.units[0].hp),80);
        await page.evaluate(end=>{tick(state,end);render()},launch.end);
        assert.equal(await shell.count(),0);
        assert.equal(await page.locator('#effects [data-impact]').count(),1);
        const landed=await page.evaluate(()=>{
            const {x,y}=state.battlefield.scars[0];
            return {impact:{x,y},hp:state.units[0].hp,revision:state.battlefield.revision};
        });
        assert.deepEqual(landed,{impact:launch.impact,hp:50,revision:1});
        await page.evaluate(()=>{state.units[0].pos=7;tick(state,state.time+gunInterval(state.assets[0])+1000);render()});
        assert.deepEqual(await page.evaluate(()=>[state.units[0].hp,state.battlefield.revision,state.battlefield.nextId]),[50,1,2]);
        assert.equal(await page.locator('#effects [data-impact]').count(),0);
    });
});

test('Bracken and Cairn research, assemble and fire their own factory-fitted guns', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{
            state.nextDay=Infinity;
            state.sites[4].works=1;
            state.units.find(u=>u.id==='u6').pos=5;
            render();
        });
        const cases=[
            {base:'wheelgun',gun:'brackenHowitzer',family:'howitzer',foreign:'cairnHowitzer',
                name:'Bracken Battery',range:195,interval:3750,level:1},
            {base:'trackgun',gun:'cairnLongHowitzer',family:'longHowitzer',foreign:'brackenHowitzer',
                name:'Cairn Battery',range:255,interval:5000,level:2}
        ];
        for(const {base,gun,family,foreign,name,range,interval,level} of cases){
            await page.locator('#research').click();
            await page.getByRole('tab',{name:'Artillery'}).click();
            await page.locator('[data-tech="'+gun+'"]').click();
            assert.equal(await page.locator('#startTech').getAttribute('aria-disabled'),'true');
            assert.match(await text(page,'techPrerequisite'),/chassis/);
            await learn(page,'Artillery',base);
            const bare=await page.locator('#techPic').getAttribute('src');
            assert.equal(await page.evaluate(base=>weaponMuzzle(techModel(base),.58,0,{},'primary',{x:0,y:0},80),base),null);
            assert.equal(await page.evaluate(base=>canWork(state,4,base,0),base),false);
            await page.getByRole('tab',{name:'Unit Classes'}).click();
            await page.locator('#newClass').click();
            await pickPart(page,'base',base);
            await page.locator('#designName').fill(name);
            assert.equal(await page.locator('#designPic').getAttribute('src'),bare);
            assert.equal(await page.locator('#saveDesign').isDisabled(),true);
            await openPartSlot(page,'gun');
            assert.equal(await page.locator('[data-part="'+gun+'"]').getAttribute('aria-disabled'),'true');
            await learn(page,'Artillery',gun);
            assert.match(await text(page,'techDetail'),new RegExp('only.*Ordnance Works level '+level));
            await page.getByRole('tab',{name:'Unit Classes'}).click();
            await openPartSlot(page,'gun');
            assert.equal(await page.locator('[data-part="'+foreign+'"]').count(),0);
            assert.equal(await page.evaluate(([base,foreign])=>designProfile(state.labs[0],base,foreign,'none'),[base,foreign]),null);
            await pickPart(page,'gun',gun);
            const armed=await page.locator('#designPic').getAttribute('src');
            assert.notEqual(armed,bare);
            const designerCost=(await text(page,'designCost')).trim().replace(/ per unit$/,'');
            const designerFacility=await text(page,'designFacility');
            assert.match(designerFacility,new RegExp('Ordnance Works level '+level+' · '+interval/1000+'s firing interval'));
            assert.match(await text(page,'designRangeText'),new RegExp('Range '+range));
            await page.locator('#saveDesign').click();
            await page.locator('#exitLab').click();
            await clickCity(page,4);
            await page.locator('#cmdProduce').click();
            const produce=page.getByRole('button',{name:'Produce '+name,exact:true});
            const row=produce.locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-art img').getAttribute('src'),armed);
            assert.equal(await row.locator('.work-price').textContent(),designerCost);
            assert.equal(parseFloat(await row.locator('.work-action output').textContent()),parseFloat(designerFacility));
            assert.match(await row.locator('.work-details p').textContent(),new RegExp('Range '+range+' · Volley '+interval/1000+'s'));
            assert.equal(await page.getByRole('button',{name:/^Produce (Bracken wheeled|Cairn tracked) artillery$/}).count(),0);
            if(level===2){
                assert.equal(await produce.isDisabled(),true);
                assert.match(await row.locator('.work-lock').textContent(),/Requires Ordnance Works level 2/);
                await page.evaluate(()=>{state.sites[4].works=2;render()});
            }
            await produce.click();
            await finishCurrentWork(page,4);
            await page.keyboard.press('Escape');
            const deployed=await page.evaluate(name=>{
                const asset=state.assets.find(v=>v.name===name||v.roster?.some(gun=>gun.name===name));
                const {id,gun,gunFamily,range,fireInterval}=artilleryBatteries(asset).find(gun=>gun.name===name);
                return {id:asset.id,part:id,gun,gunFamily,range,fireInterval};
            },name);
            assert.deepEqual(deployed,{id:deployed.id,part:deployed.part,gun,gunFamily:family,range,fireInterval:interval});
            await page.locator('[data-asset="'+deployed.id+'"]').focus();
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('#barrel').count(),0);
            await page.evaluate(()=>{
                state.units.push({...fresh().units[6],id:'range-check',pos:5});
                for(const asset of state.assets)for(const gun of artilleryBatteries(asset))gun.cool=state.time;
                render();
            });
            await page.clock.runFor(300);
            const shot=await page.evaluate(id=>{
                const shot=state.battlefield.shells.find(shot=>shot.part.id===id);
                return shot&&{id:shot.id,family:shot.gun,muzzle:shot.muzzle,rig:shotMuzzle(shot,2),
                    landing:shot.landsAt-state.time};
            },deployed.part);
            assert.equal(shot.family,family);
            assert.deepEqual(shot.muzzle,shot.rig);
            await page.clock.runFor(Math.ceil(shot.landing)+120);
            assert.equal(await page.locator('[data-shell="'+shot.id+'"]').count(),0);
            assert.equal(await page.locator('[data-impact="'+shot.id+'"]').count(),1);
            await page.evaluate(()=>{state.units=state.units.filter(u=>u.id!=='range-check');render()});
        }
        assert.equal(await page.evaluate(()=>state.labs[0].known.includes('gun')),false);
        const legacy=await page.evaluate(()=>{
            const original=designProfile({known:['wheelgun','brackenFieldGun']},'wheelgun','brackenFieldGun','none');
            const design={...original,name:'Old Bracken',gun:'fieldGun'};
            state.labs[0].designs.push(design);
            showClasses();
            const asset=deploy(state,'trackgun',4,0);
            asset.longGun=true;
            selectAsset(asset.id);
            return {canProduce:canWork(state,4,design.type,0,design),range:missionRadius(asset),interval:gunInterval(asset)};
        });
        assert.deepEqual(legacy,{canProduce:true,range:255,interval:5000});
        assert.equal(await page.locator('#barrel').count(),0);
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.getByRole('button',{name:/Old Bracken/}).click();
        assert.equal(await page.locator('#saveDesign').isEnabled(),true);
        assert.match(await page.locator('[data-part-slot=gun]').textContent(),/Bracken field gun/);
        await page.locator('#saveDesign').click();
        assert.equal(await page.evaluate(()=>state.labs[0].designs.find(d=>d.name==='Old Bracken').gun),'brackenFieldGun');
        assert.equal(await page.evaluate(()=>state.labs[0].known.includes('brackenFieldGun')),false);
    },{width:1600,height:1180});
});

test('seeded Copper Gate encounters destroy exposed guns and let escorts fight alongside them', async () => {
    await campaign(async page=>{
        const results=await page.evaluate(()=>{
            const route=routeBetween(5,6);
            const middle=route.dist[route.pts.findIndex(p=>p.x===389&&p.y===270)];
            const at=offset=>(middle+offset)/route.length;
            const results=[];
            for(const seed of [1,7,29,83])for(const type of ['infantry','tank']){
                for(const gunType of ['gun','wheelgun','trackgun'])for(const mode of ['parked','moving','escorted']){
                    const s=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity,combatSeed:seed});
                    const add=(id,side)=>{
                        const u={...unitStats[type],hp:unitStats[type].maxHp,id,name:id,type,side,pos:side?6:5};
                        s.units.push(u);return u;
                    };
                    const attacker=add('Assault',0),gun=deploy(s,gunType,6,1);
                    gun.cool=Infinity;
                    gun.order={mode:'drive',legs:[{a:5,b:6,f:at(17),g:mode==='moving'?0:at(17)}]};
                    beginDriveLeg(s,gun);
                    if(mode!=='moving')stopSupport(gun);
                    const escort=mode==='escorted'?add('Escort',1):null;
                    if(escort){
                        startSegment(s,escort,{a:5,b:6,f:at(17),g:1});
                        holdPosition(s,escort);
                    }
                    startSegment(s,attacker,{a:5,b:6,f:at(-17),g:1});
                    const hit=contact(s).time;
                    tick(s,hit-1);
                    const before=s.fights.length;
                    tick(s,hit+50);
                    const fight=s.fights[0];
                    const frozenGap=gap(unitPosition(s,attacker),gun);
                    const joined=!!fight&&gun.fight===attacker.fight&&(!escort||escort.fight===fight.id);
                    for(let i=0;fight&&s.fights.includes(fight)&&i<100;i++)tick(s,fight.next);
                    results.push({seed,type,gunType,mode,before,joined,frozenGap,rounds:fight?.rounds,
                        gunHp:gun.hp,gunPresent:s.assets.includes(gun),attackerHp:attacker.hp,
                        withdrew:s.logs.some(([,line])=>line.includes('withdr')),
                        next:s.nextFightId,remaining:s.fights.length});
                }
            }
            return results;
        });
        assert.equal(results.length,72);
        for(const result of results){
            const {mode,joined,frozenGap,before,next,remaining,gunHp,gunPresent,attackerHp,withdrew}=result;
            const detail=JSON.stringify(result);
            assert.ok(joined&&Math.abs(frozenGap-10)<.001&&!withdrew,detail);
            assert.deepEqual([before,next,remaining],[0,2,0],detail);
            assert.equal(gunPresent,gunHp>0,detail);
            if(mode==='escorted')assert.equal(attackerHp,0,detail);
            else assert.ok(gunHp===0&&attackerHp>0,detail);
        }
    });
});

test('all engaged stacks can fire and close contact respects local road connectivity', async () => {
    await campaign(async page=>{
        const result=await page.evaluate(()=>{
            const fixture=()=>Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const put=(s,id,side,r,f,g=f,type='infantry')=>{
                const u={...unitStats[type],hp:unitStats[type].maxHp,name:id,id,side,type,pos:r.a};
                s.units.push(u);
                startSegment(s,u,{a:r.a,b:r.b,f,g});
                if(f===g)holdPosition(s,u);
                return u;
            };
            const park=(s,r,f)=>{
                const gun=deploy(s,'gun',r.a,1);
                gun.order={mode:'drive',legs:[{a:r.a,b:r.b,f,g:f}]};
                beginDriveLeg(s,gun);stopSupport(gun);
                return gun;
            };
            const bridge=routeBetween(5,6),center=bridge.dist[bridge.pts.findIndex(p=>p.x===389&&p.y===270)],at=d=>(center+d)/bridge.length;
            const s=fixture(),gun=park(s,bridge,at(5));
            const lead=put(s,'Lead escort',1,bridge,at(5));
            const second=put(s,'Second escort',1,bridge,at(5));
            const assault=put(s,'Assault',0,bridge,at(-3),at(-3),'tank');
            Object.assign(assault,{base:'light',turret:'lightTurret',gun:'standard'});
            setOrganization(s,lead,1);
            tick(s,0);
            const fight=s.fights[0];
            const joined=[gun,lead,second,assault].every(u=>u.fight===fight?.id);
            if(fight)tick(s,fight.next);
            const volley=[lead.organization,!!lead.retreating,s.fights.length,
                new Set(s.battlefield.shots.map(shot=>shot.attacker)).size];

            const roads=fixture(),a=routeBetween(12,13),b=routeBetween(13,1);
            const nearby=park(roads,b,.05),passing=put(roads,'Passing',0,a,.94,0);
            const nearGap=gap(nearby,unitPosition(roads,passing));
            tick(roads,3000);

            const banks=fixture(),west=routeBetween(1,5),east=routeBetween(2,6);
            const eastGun=park(banks,east,.28),westArmy=put(banks,'West bank',0,west,.2,.8);
            tick(banks,6000);
            const fast=fixture(),fastGun=park(fast,bridge,at(17));
            const sprint=put(fast,'Fast armor',0,bridge,at(-17),1,'tank');
            sprint.pace={tank:100};
            startSegment(fast,sprint,{a:bridge.a,b:bridge.b,f:at(-17),g:1});
            const unobstructedArrival=fast.orders[sprint.id].end;
            tick(fast,balance.supportMs);
            return {joined,volley,nearGap,roadFights:roads.nextFightId-1,bankFights:banks.nextFightId-1,
                bankPositions:[unitPosition(banks,westArmy).x,eastGun.x],unobstructedArrival,
                fastContact:[fast.fights.length,sprint.fight===fastGun.fight,gap(unitPosition(fast,sprint),fastGun)]};
        });
        assert.ok(result.joined);
        assert.deepEqual(result.volley,[0,false,1,4]);
        assert.ok(result.nearGap<10);
        assert.equal(result.roadFights,0);
        assert.equal(result.bankFights,0);
        assert.ok(result.bankPositions[0]<350&&result.bankPositions[1]>450);
        assert.ok(result.unobstructedArrival<250);
        assert.deepEqual(result.fastContact.slice(0,2),[1,true]);
        assert.ok(Math.abs(result.fastContact[2]-10)<.001);
    });
});

test('mountain cover and low stocks affect timed combat', async () => {
    await campaign(async page=>{
        const results=await page.evaluate(()=>{
            return [[6,130],[2,130],[6,0]].map(([pos,supplies])=>{
                const s=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
                s.stocks[0].supplies=supplies;
                const make=(type,side)=>({...unitStats[type],hp:unitStats[type].maxHp,type,side,pos,id:type,name:type});
                const [armor,foot]=s.units=[make('tank',0),make('infantry',1)];
                const fight=startFight(s,{label:names[pos],province:pos});
                joinFight(s,armor,fight);joinFight(s,foot,fight);
                tick(s,fight.next);
                return [foot.hp,foot.organization,armor.organization];
            });
        });
        const [plain,mountain,lowSupply]=results;
        assert.ok(plain[0]<mountain[0]&&plain[1]<mountain[1]);
        assert.ok(plain[0]<lowSupply[0]&&plain[1]<lowSupply[1]&&plain[2]>lowSupply[2]);
    });
});

test('artillery in flight lands once after a fast encounter and Pause, 1× and 2× agree', async () => {
    await campaign(async page=>{
        await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
        await page.locator('#pause').click();
        async function play(speed){
            await page.evaluate(()=>{
                state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity,combatSeed:29});
                const r=routeBetween(5,6),center=r.dist[r.pts.findIndex(p=>p.x===389&&p.y===270)];
                const at=d=>(center+d)/r.length;
                const battery=deploy(state,'gun',6,1);
                battery.order={mode:'drive',legs:[{a:5,b:6,f:at(17),g:at(17)}]};
                beginDriveLeg(state,battery);stopSupport(battery);
                const tank={...unitStats.tank,id:'fast',name:'Fast Armor',type:'tank',side:0,pos:5,hp:120,pace:{tank:6},tanks:1};
                state.units.push(tank);
                startSegment(state,tank,{a:5,b:6,f:at(-17),g:1});
                selectAsset(battery.id);
            });
            await page.locator('#gameSpeed').selectOption(String(speed));
            await page.locator('#pause').click();
            await page.clock.runFor(1400/speed);
            await page.locator('#pause').click();
            const snapshot=()=>page.evaluate(()=>{
                const [gun]=state.assets,[tank]=state.units;
                const shell=state.battlefield.shots.find(shot=>shot.launch);
                return {time:Math.round(state.time),hp:tank.hp,gunHp:gun.hp,fights:state.fights.length,next:state.nextFightId,
                    damage:shell?.result.damage,inFlight:state.battlefield.shells.length,
                    shots:state.battlefield.shots.filter(shot=>shot.launch).length,scars:state.battlefield.scars.length,
                    status:el('selectionStatus').textContent,attack:el('unitAttribute').textContent};
            });
            const result=await snapshot();
            await page.clock.runFor(700);
            assert.deepEqual(await snapshot(),result);
            return result;
        }
        const normal=await play(1);
        assert.deepEqual(await play(2),normal);
        assert.deepEqual([normal.time,normal.hp,normal.gunHp,normal.fights,normal.next,normal.damage,
            normal.inFlight,normal.shots,normal.scars],[1400,96,65,1,2,24,0,1,1]);
        assert.match(normal.status,/Engaged with Fast Armor.*Copper Gate Bridge/);
        assert.match(normal.attack,/86% at close range.*Bombardment suspended/);
    });
});

test('the lead model, live position and remaining route share one anchor through bends, stops and arrivals', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const samples=await page.evaluate(()=>{
            const route=routeBetween(5,6),deckIndex=route.pts.findIndex(p=>p.x===389&&p.y===270);
            const deck=route.dist[deckIndex]/route.length;
            const samples=[];
            for(const type of ['infantry','tank','wheeled','scout','carrier','gun','wheelgun','trackgun','mixed']){
                state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
                const isAsset=!!craft[type];
                const groundType=type==='tank'||type==='wheeled'?'tank':'infantry';
                const unit=isAsset?deploy(state,type,5,0):{...unitStats[groundType],
                    id:'bridge-lead',name:'Bridge lead',type:groundType,side:0,pos:5,hp:80};
                if(type==='wheeled')Object.assign(unit,{base:'wheeled',turret:'lightTurret',gun:'standard'});
                if(!isAsset)state.units.push(unit);
                if(type==='mixed'){
                    const armor={...unitStats.tank,id:'armor',name:'Armor',type:'tank',side:0,speed:1};
                    const gun={id:'gun',name:'Gun',type:'gun',side:0,maxHp:65,attack:24,speed:1};
                    configureGroup(unit,[...roster(unit),armor,gun],245);
                }
                const check=phase=>{
                    render();
                    const dot=document.querySelector('[data-unit-position="'+unit.id+'"]');
                    const node=document.querySelector('['+(isAsset?'data-asset':'data-u')+'="'+unit.id+'"]');
                    const sprite=node.querySelector('image');
                    const matrix=node.transform.baseVal.consolidate().matrix;
                    const width=+sprite.getAttribute('width'),height=+sprite.getAttribute('height');
                    const foot=new DOMPoint(+sprite.getAttribute('x')+width*modelAnchor.x,
                        +sprite.getAttribute('y')+height*modelAnchor.y).matrixTransform(matrix);
                    const position=groundPosition(state,unit);
                    const shownDot=dot.transform.baseVal.consolidate().matrix;
                    const remaining=document.querySelector('[data-remaining-route="'+unit.id+'"] [data-route-line]');
                    const line=remaining?.getAttribute('d');
                    samples.push({type,phase,foot:gap(foot,position),dot:gap({x:shownDot.e,y:shownDot.f},position),
                        route:line?line.startsWith('M'+position.x+' '+position.y+' '):null,
                        surface:battleSurface(position),position:{x:position.x,y:position.y}});
                };
                const order=()=>groundOrder(state,unit);
                const move=dest=>isAsset?issueMission(state,unit,'drive',dest,null):navigate(state,unit,dest);
                move(6);
                tick(state,roadTimeBetween(order().profile,route,5,0,.24));
                check('bend');
                tick(state,roadTimeBetween(order().profile,route,5,0,deck));
                check('deck');
                if(isAsset)stopSupport(unit);else holdPosition(state,unit);
                check('stop');
                move({a:5,b:6,t:.32});
                check('reverse');
                tick(state,order().end);
                move(6);
                tick(state,order().end);
                check('arrival');
            }
            return samples;
        });
        for(let i=0;i<samples.length;i+=5){
            const [bend,deck,stop,reverse,arrival]=samples.slice(i,i+5);
            assert.ok([bend,deck,stop,reverse,arrival].every(sample=>sample.foot<1e-4&&sample.dot<1e-4),
                JSON.stringify(samples.slice(i,i+5)));
            assert.deepEqual([bend.route,deck.route,stop.route,reverse.route,arrival.route],[true,true,null,true,null]);
            assert.equal(deck.surface,'deck');
            assert.deepEqual(deck.position,stop.position);
            assert.ok(Math.hypot(stop.position.x-reverse.position.x,stop.position.y-reverse.position.y)<1e-8);
            assert.deepEqual(arrival.position,{x:474,y:268});
        }
    });
});

test('mixed artillery stacks fire automatically on range entry and switch to reduced fire in contact', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const outcome=await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const lead=deploy(state,'gun',5,0);
            deploy(state,'wheelgun',5,0);deploy(state,'trackgun',5,0);
            const escort={...fresh().units[2],name:'Escort'};
            const enemy={...fresh().units[6],hp:500,maxHp:500,defense:20,pace:{infantry:10}};
            state.units=[escort,enemy];
            deploy(state,'scout',2,0);
            tick(state,250);selectAsset(lead.id);
            const initial={assets:state.assets.filter(u=>artilleryType(u.type)).length,models:document.querySelectorAll('[data-asset="'+lead.id+'"] image').length,
                escort:state.units.includes(escort),guns:lead.roster.map(gun=>gun.type),shots:state.battlefield.nextId-1};
            dispatch(state,enemy,5);
            const contactTime=contact(state).time;
            tick(state,1250);
            const projectiles=state.battlefield.shots.filter(shot=>shot.launch);
            const firstShots=Object.fromEntries(lead.roster.map(gun=>[gun.type,projectiles.find(shot=>shot.part.type===gun.type)?.time]));
            tick(state,contactTime-1);
            const launches=state.battlefield.nextId;
            const reloads=lead.roster.map(gun=>gun.cool);
            tick(state,contactTime+1100);render();
            const fight=state.fights[0];
            const result={initial,firstShots,engaged:lead.fight===fight?.id&&escort.fight===fight?.id,
                newLaunches:state.battlefield.shots.filter(shot=>shot.launch&&shot.id>=launches).length,
                direct:state.battlefield.shots.filter(shot=>!shot.launch&&shot.attacker===lead.id).length,
                damage:state.battlefield.shots.find(shot=>!shot.launch&&shot.attacker===lead.id)?.result.damage,
                penalty:el('unitAttribute').textContent};
            tick(state,contactTime+4000);render();
            return {...result,suspended:lead.fight===fight?.id&&lead.roster.every((gun,i)=>gun.cool===reloads[i])};
        });
        assert.deepEqual(outcome.initial,{assets:1,models:3,escort:true,guns:['gun','wheelgun','trackgun'],shots:0});
        assert.ok(outcome.firstShots.gun<outcome.firstShots.wheelgun,JSON.stringify(outcome));
        assert.ok(outcome.firstShots.gun<=outcome.firstShots.trackgun);
        assert.ok(outcome.engaged&&outcome.suspended,JSON.stringify(outcome));
        assert.deepEqual([outcome.newLaunches,outcome.direct],[0,3]);
        assert.ok(outcome.damage>0&&outcome.damage<12);
        assert.match(outcome.penalty,/86%.*Bombardment suspended/);

        assert.equal(await page.locator('#mission-drive').isDisabled(),true);
        await page.locator('#cmdWithdraw').click();
        await clickCity(page,1);
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        assert.match(await text(page,'selectionStatus'),/Withdrawing · 3s/);
        const retreat=await page.evaluate(()=>{
            const lead=state.assets[0],end=lead.withdrawal.end,goal=lead.withdrawal.plan.legs.at(-1);
            const position={x:lead.x,y:lead.y};
            const shotId=state.battlefield.nextId;
            tick(state,end-1);
            const waiting=lead.x===position.x&&lead.y===position.y&&!!lead.fight;
            const launchedInCombat=state.battlefield.shots.some(shot=>shot.launch&&shot.id>=shotId);
            tick(state,end+balance.supportMs);
            const resumed=state.battlefield.shots.some(shot=>shot.launch&&shot.id>=shotId);
            const moving=!!lead.retreating&&!lead.fight&&lead.order?.mode==='drive'&&gap(position,lead)>0;
            for(let i=0;i<names.length&&lead.order?.mode==='drive'&&Number.isFinite(lead.edge.end);i++){
                tick(state,lead.edge.end);
            }
            const target=sampleRoute(routeBetween(goal.a,goal.b),goal.a,goal.g);
            render();
            return {waiting,launchedInCombat,resumed,moving,arrived:gap(lead,target)<1e-8&&!lead.retreating};
        });
        assert.deepEqual(retreat,{waiting:true,launchedInCombat:false,resumed:true,moving:true,arrived:true});
    });
});

test('an overwhelmed formation keeps fighting at zero organization until it is destroyed', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const position=await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const player={...fresh().units[2],id:'player',name:'Player infantry',hp:42};
            const enemy={...fresh().units[6],id:'enemy',name:'Enemy infantry',attack:70};
            setOrganization(state,player,1);
            state.units=[player,enemy];
            startSegment(state,player,{a:5,b:6,f:.53,g:1});
            startSegment(state,enemy,{a:5,b:6,f:.53,g:0});
            tick(state,1000);choose(player.id);
            return unitPosition(state,player);
        });
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        assert.equal(await text(page,'organizationValue'),'0 / 100');
        assert.equal(await page.locator('#cmdmove').isDisabled(),true);
        assert.equal(await page.locator('#cmdattack').isDisabled(),true);
        assert.equal(await page.evaluate(()=>navigate(state,state.units[0],5)),false);
        const second=await page.evaluate(()=>{
            const [player,enemy]=state.units;
            const health=[player.hp,enemy.hp];
            tick(state,2000);render();
            return {fighting:!!player.fight&&player.fight===enemy.fight,present:state.units.includes(player),
                damage:[health[0]-player.hp,health[1]-enemy.hp],position:unitPosition(state,player),
                withdrawing:!!(player.withdrawal||player.retreating)};
        });
        assert.ok(second.fighting&&second.present&&second.damage.every(value=>value>0)&&!second.withdrawing);
        assert.deepEqual(second.position,position);
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        const destroyed=await page.evaluate(()=>{
            const [player,enemy]=state.units;
            for(let i=0;state.fights.length&&i<10;i++)tick(state,state.fights[0].next);
            render();
            return {hp:player.hp,present:state.units.includes(player),order:!!state.orders.player,
                battles:state.fights.length,enemyResumed:state.orders.enemy.end>state.time,
                withdrew:state.logs.some(([,line])=>line.includes('withdr'))};
        });
        assert.deepEqual(destroyed,{hp:0,present:false,order:false,battles:0,enemyResumed:true,withdrew:false});
        assert.equal(await page.locator('[data-u=player]').count(),0);
    });
});

test('a confirmed withdrawal fights through its countdown while the other stacks stay engaged', async () => {
    await campaign(async page=>{
        await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
        await page.locator('#pause').click();
        const position=await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const player={...fresh().units[2],id:'player',name:'Player infantry'};
            const escort={...player,id:'escort',name:'Escort'};
            const enemy={...fresh().units[6],id:'enemy',name:'Enemy infantry'};
            state.units=[player,escort,enemy];
            for(const u of state.units){startSegment(state,u,{a:5,b:6,f:.53,g:1});holdPosition(state,u)}
            tick(state,0);choose(player.id);
            return unitPosition(state,player);
        });
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        await page.locator('#cmdWithdraw').click();
        await clickMap(page,288,271);
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        const countdown=()=>text(page,'selectionStatus');
        assert.match(await countdown(),/Withdrawing · 3s/);
        assert.equal(await page.locator('#cmdmove').isDisabled(),true);
        const tag=page.locator('[data-tag-id=player] .withdrawal-tag');
        assert.match(await tag.textContent(),/Withdrawing · 3s/);
        await page.clock.runFor(1300);
        assert.match(await countdown(),/Withdrawing · 3s/);
        assert.deepEqual(await page.evaluate(()=>unitPosition(state,state.units[0])),position);
        await page.locator('#pause').click();
        await page.clock.runFor(1200);
        await page.locator('#pause').click();
        assert.match(await countdown(),/Withdrawing · 2s/);
        const waiting=await page.evaluate(()=>({hp:state.units[0].hp,position:unitPosition(state,state.units[0]),
            fired:state.battlefield.shots.some(shot=>shot.attacker==='player'&&shot.result.target==='enemy')}));
        assert.ok(waiting.hp<80&&waiting.fired);
        assert.deepEqual(waiting.position,position);
        await page.clock.runFor(1800);
        assert.match(await countdown(),/Withdrawing · 2s/);
        const departed=await page.evaluate(()=>{
            const [u,escort,enemy]=state.units,end=u.withdrawal.end;
            tick(state,end-1);
            const before=unitPosition(state,u);
            tick(state,end);
            const at=unitPosition(state,u),hp=u.hp;
            tick(state,end+250);render();
            const after=unitPosition(state,u),remaining=[escort.hp,enemy.hp];
            tick(state,state.fights[0].next);render();
            return {before,at,after,hp,fights:state.fights.length,retreating:!!u.retreating,
                left:!u.fight&&!u.withdrawal,remainingFought:escort.fight===enemy.fight&&
                    escort.hp<remaining[0]&&enemy.hp<remaining[1]};
        });
        assert.deepEqual([departed.before.x,departed.at.x],[position.x,position.x]);
        assert.ok(departed.after.x<position.x&&departed.hp<waiting.hp&&departed.retreating);
        assert.ok(departed.left&&departed.remainingFought);
        assert.equal(departed.fights,1);
        assert.equal(await tag.count(),0);
        const intercepted=await page.evaluate(()=>{
            const roadblock={...fresh().units[6],id:'roadblock',name:'Roadblock'};
            state.units.push(roadblock);
            startSegment(state,roadblock,{a:5,b:6,f:.43,g:1});holdPosition(state,roadblock);
            const hit=contact(state).time;
            if(!Number.isFinite(hit))return false;
            tick(state,hit+1);render();
            const player=state.units[0];
            return !!player.fight&&player.fight===roadblock.fight&&!player.retreating;
        });
        assert.ok(intercepted);
    });
});

test('the opponent sees a withdrawal countdown and can focus the withdrawing stack before it leaves', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const hunter={...fresh().units[2],id:'hunter',name:'Hunter',attack:64};
            const guard={...fresh().units[6],id:'guard',name:'Guard'};
            const target={...guard,id:'target',name:'Breakaway',hp:8};
            state.units=[hunter,guard,target];
            for(const u of state.units){startSegment(state,u,{a:5,b:6,f:.55,g:1});holdPosition(state,u)}
            tick(state,0);
            orderWithdrawal(state,target,landMovePlan(state,target,6,false,null,true));
            choose(hunter.id);
        });
        assert.match(await text(page,'selectionStatus'),/Breakaway \(Withdrawing · 3s\)/);
        assert.match(await page.locator('[data-tag-id=target] .withdrawal-tag').textContent(),/Withdrawing · 3s/);
        await page.getByRole('button',{name:'Focus Breakaway'}).click();
        assert.equal(await page.locator('#focus-target').getAttribute('aria-pressed'),'true');
        const fought=await page.evaluate(()=>{
            const target=state.units.find(u=>u.id==='target');
            tick(state,1000);render();
            const first=state.battlefield.shots.find(shot=>shot.attacker==='hunter');
            tick(state,3500);render();
            return {target:first?.result.target,hp:target.hp,withdrawing:!!target.withdrawal,departed:!!target.retreating,
                live:state.units.includes(target),order:!!state.orders.target,
                loss:state.logs.some(([,line])=>line.startsWith('Breakaway lost'))};
        });
        assert.deepEqual(fought,{target:'target',hp:0,withdrawing:false,departed:false,live:false,order:false,loss:true});
        assert.equal(await page.locator('#focus-target').count(),0);

        await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const battered={...fresh().units[2],id:'battered',name:'Battered infantry',hp:8};
            const escort={...fresh().units[2],id:'escort',name:'Escort',attack:5};
            const enemy={...fresh().units[6],id:'enemy',name:'Enemy infantry',attack:64};
            setOrganization(state,battered,1);
            state.units=[escort,battered,enemy];
            for(const u of state.units){startSegment(state,u,{a:5,b:6,f:.53,g:1});holdPosition(state,u)}
            tick(state,1000);choose(battered.id);
        });
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        await page.locator('#cmdWithdraw').click();
        await clickMap(page,288,271);
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        await page.locator('[data-u=enemy]').focus();
        await page.keyboard.press('Enter');
        assert.match(await text(page,'selectionStatus'),/Battered infantry \(Withdrawing · 3s\)/);
        const aiFocus=await page.evaluate(()=>{
            tick(state,2000);render();
            const last=state.battlefield.shots.filter(shot=>shot.attacker==='enemy').at(-1);
            return {target:last.result.target,battered:state.units.some(u=>u.id==='battered'),
                escort:state.units.find(u=>u.id==='escort').hp,battles:state.fights.length,
                withdrew:state.logs.some(([,line])=>line.startsWith('Battered infantry withdrew'))};
        });
        assert.equal(aiFocus.target,'battered');
        assert.deepEqual([aiFocus.battered,aiFocus.battles,aiFocus.withdrew],[false,1,false]);
        assert.ok(aiFocus.escort>0&&aiFocus.escort<80);
    });
});

test('Copper Gate reveals an intruder at the border and hides it on withdrawal', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const crossings=await page.evaluate(()=>[1,0].map(side=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity,nextSupport:Infinity});
            const unit=state.units[side?6:2],viewer=1-side;
            state.units=[unit];
            const route=routeBetween(5,6);
            const bridgeCenter=route.pts.findIndex(p=>p.x===389&&p.y===270);
            const border=route.dist[bridgeCenter]/route.length;
            const offset=side ? .005 : -.005;
            const home=border+offset,away=border-offset;
            const read=()=>{
                render();
                return {seen:visionFor(state,viewer).visible.has(unit.id),
                    displayed:document.querySelectorAll(`[data-u="${unit.id}"], [data-tag-id="${unit.id}"], [data-unit-position="${unit.id}"]`).length,
                    origin:unit.pos};
            };
            const stepTo=f=>{
                const order=state.orders[unit.id],target=canonicalFraction(route,unit.pos,f);
                tick(state,order.start+roadTimeBetween(order.profile,route,unit.pos,order.from,target));
            };
            dispatch(state,unit,side?5:6);
            stepTo(home); const before=read();
            stepTo(away); const inside=read();
            recall(state,unit);
            stepTo(home); const returned=read();
            return {before,inside,returned,sources:sightSources(state,viewer).length};
        }));
        assert.deepEqual(crossings,[
            {before:{seen:false,displayed:0,origin:6},inside:{seen:true,displayed:3,origin:6},
                returned:{seen:false,displayed:0,origin:6},sources:0},
            {before:{seen:false,displayed:3,origin:5},inside:{seen:true,displayed:3,origin:5},
                returned:{seen:false,displayed:3,origin:5},sources:0}
        ]);
        assert.equal(await page.locator('#territorySight [data-sight-province="5"]').count(),1);
        assert.equal(await page.locator('#territorySight [data-sight-province="6"]').count(),0);
        assert.ok(await page.locator('#baseRoads').isVisible());
        assert.ok(await page.locator('[data-city-label="6"]').isVisible());
    });
});

test('a Lynx advancing from Eastmere spots the Copper Gate defenders before infantry does', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const [infantry,scout]=await page.evaluate(()=>['infantry','scout'].map(type=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity,nextSupport:Infinity});
            const foot=state.units[2],defender=state.units[6];
            state.units=type==='infantry'?[foot,defender]:[defender];
            const unit=type==='infantry'?foot:deploy(state,'scout',5,0);
            const start=groundPosition(state,unit),target=groundPosition(state,defender);
            const initiallyHidden=!visionFor(state,0).visible.has(defender.id);
            applyLandMove(state,unit,landMovePlan(state,unit,6,type==='scout'),type==='scout');
            const end=groundOrder(state,unit).end;
            while(!visionFor(state,0).visible.has(defender.id)&&state.time<end){
                tick(state,Math.min(end,state.time+25));
            }
            render();
            const position=groundPosition(state,unit);
            return {initiallyHidden,province:provinceAt(position),distance:gap(start,position),
                range:gap(position,target),displayed:!!document.querySelector(`[data-unit-position="${defender.id}"]`)};
        }));
        assert.ok(infantry.initiallyHidden&&scout.initiallyHidden);
        assert.ok(infantry.displayed&&scout.displayed);
        assert.ok(infantry.range>91&&infantry.range<=92);
        assert.ok(scout.range>149&&scout.range<=150);
        assert.equal(scout.province,5);
        assert.ok(infantry.distance-scout.distance>50);
    });
});

test('capturing and losing Copper Gate changes full visibility immediately', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const result=await page.evaluate(()=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity,nextSupport:Infinity});
            const attacker=state.units[2],sentry=state.units[4],recapturer=state.units[5],patrol=state.units[7];
            state.units=[attacker,sentry,recapturer];
            const east=roadPieces.get(routeBetween(6,7)).find(piece=>piece.province===6);
            const f=east.g-.02;
            startSegment(state,sentry,{a:6,b:7,f,g:f});holdPosition(state,sentry);
            state.sites[6].works=1;
            const sentryPoint=groundPosition(state,sentry);
            markBattlefield(state.battlefield,sentryPoint,'paved','cannon',1);
            const isShown=selector=>!!document.querySelector(selector);
            const read=()=>{
                render();
                return {owner:state.owners[6],full:isShown('#territorySight [data-sight-province="6"]'),
                    sentry:isShown(`[data-unit-position="${sentry.id}"]`),scar:isShown('#battleScars [data-scar]')};
            };
            inspect(6);provinceMenu(6,'Info');
            const initialInfo=el('infoBody').textContent;
            dispatch(state,attacker,6);
            const arrival=state.orders[attacker.id].end;
            tick(state,arrival-1);
            const marching=read();
            tick(state,arrival);
            const captured=read();
            const capturedInfo=el('infoBody').textContent;
            dispatch(state,attacker,5);
            tick(state,state.orders[attacker.id].end);
            const vacated=read();
            startSegment(state,attacker,{a:5,b:6,f:.22,g:.22});holdPosition(state,attacker);
            state.units.push(patrol);
            startSegment(state,patrol,{a:5,b:6,f:.66,g:.66});holdPosition(state,patrol);
            dispatch(state,recapturer,6);
            const returnArrival=state.orders[recapturer.id].end;
            tick(state,returnArrival-1);
            read();
            const counterattackVisible=isShown(`[data-unit-position="${recapturer.id}"]`);
            tick(state,returnArrival);
            const lost=read();
            return {marching,captured,vacated,lost,initialInfo,capturedInfo,lostInfo:el('infoBody').textContent,
                counterattackVisible,recapturerHidden:!isShown(`[data-unit-position="${recapturer.id}"]`),
                nearbyPatrolVisible:isShown(`[data-unit-position="${patrol.id}"]`)};
        });
        const concealed={owner:1,full:false,sentry:false,scar:false};
        const controlled={owner:0,full:true,sentry:true,scar:true};
        assert.deepEqual(result.marching,concealed);
        assert.deepEqual(result.captured,controlled);
        assert.deepEqual(result.vacated,controlled);
        assert.deepEqual(result.lost,concealed);
        assert.ok(result.counterattackVisible&&result.recapturerHidden);
        assert.ok(result.nearbyPatrolVisible);
        assert.match(result.initialInfo,/Military activity unknown/);
        assert.match(result.capturedInfo,/Ordnance Works/);
        assert.match(result.lostInfo,/Military activity unknown/);
    });
});

test('Copper Gate fog hides an unspotted enemy and a Lynx directs artillery until it pulls back', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const {guns,scout,forward,home,opening}=await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity});
            const enemy={...fresh().units[6],id:'copper-guard',name:'Copper Guard',hp:400,maxHp:400};
            const tank={...unitStats.tank,id:'overwatch',name:'Overwatch Armor',type:'tank',side:0,hp:120,pos:4,
                base:'light',turret:'lightTurret',gun:'standard'};
            state.units=[enemy,tank];
            startSegment(state,tank,{a:4,b:5,f:.82,g:1});holdPosition(state,tank);
            const route=routeBetween(5,6);
            const gun=deploy(state,'gun',5,0);
            gun.order={mode:'drive',legs:[{a:5,b:6,f:.10,g:.10}]};
            beginDriveLeg(state,gun);stopSupport(gun);
            const sources=sightSources(state,0);
            tick(state,750);
            const opening={spots:sources.map(source=>inSight([source],groundPosition(state,enemy))),
                inRange:gap(gun,groundPosition(state,enemy))<=missionRadius(gun),shots:state.battlefield.nextId-1};
            const scout=deploy(state,'scout',5,0);
            window.copperFog={enemy,tank,scout,gun};
            render();
            return {guns:gun.id,scout:scout.id,forward:sampleRoute(route,5,.216),home:sampleRoute(route,5,0),opening};
        });
        assert.deepEqual(opening,{spots:[false,false],inRange:true,shots:0});
        for(let i=0;i<3;i++)await page.locator('#zoomIn').click();
        const center=await mapScreen(page,385,266);
        await page.mouse.move(760,220);
        await page.mouse.down();
        await page.mouse.move(760+800-center.x,220+480-center.y,{steps:4});
        await page.mouse.up();
        const view=await page.locator('#map').getAttribute('viewBox');
        const enemyMap=page.locator('[data-u=copper-guard], [data-tag-id=copper-guard], [data-unit-position=copper-guard]');
        assert.equal(await enemyMap.count(),0);
        assert.ok(await page.locator('[data-unit-position=overwatch]').isVisible());
        assert.ok(await page.locator('[data-unit-position="'+guns+'"]').isVisible());
        const selectScout=async()=>{
            await page.locator('[data-asset="'+scout+'"]').focus();
            await page.keyboard.press('Enter');
        };
        const moveScout=async point=>{
            await page.locator('#mission-drive').click();
            await clickMap(page,point.x,point.y);
            await page.locator('#commitMove').click();
        };
        const screenshot=async name=>{
            if(process.env.SALTMARCH_FOG_SCREENSHOTS){
                await page.mouse.move(10,950);
                await page.screenshot({path:resolve(process.env.SALTMARCH_FOG_SCREENSHOTS,name)});
            }
        };
        await selectScout();
        assert.match(await text(page,'unitAttribute'),/Sight 150/);
        await moveScout(forward);
        const spotted=await page.evaluate(()=>{
            const {scout,gun,enemy}=copperFog;
            tick(state,scout.edge.end);
            const ready=state.nextSupport+Math.ceil(Math.max(0,gun.cool-state.nextSupport)/balance.supportMs)*balance.supportMs;
            tick(state,ready);
            copperFog.shell=state.battlefield.shells.at(-1);
            tick(state,ready+160);
            render();
            const circle=[...el('currentSight').children].find(node=>Number(node.getAttribute('r'))===sightRange(scout));
            const dot=document.querySelector('[data-unit-position="'+scout.id+'"]').transform.baseVal.getItem(0).matrix;
            return {target:copperFog.shell?.launch.target,hp:enemy.hp,aligned:
                gap({x:dot.e,y:dot.f},{x:Number(circle.getAttribute('cx')),y:Number(circle.getAttribute('cy'))})<.001};
        });
        assert.deepEqual(spotted,{target:'copper-guard',hp:376,aligned:true});
        assert.equal(await enemyMap.count(),3);
        assert.ok(await page.locator('#effects [data-shell]').isVisible());
        await screenshot('01-enemy-spotted.png');

        await moveScout(home);
        await page.locator('[data-u=copper-guard]').focus();
        await page.keyboard.press('Enter');
        assert.match(await text(page,'selectionTitle'),/Copper Guard/);
        await page.locator('#cmdInfo').click();
        assert.ok(await page.locator('#infoWindow').isVisible());
        const lost=await page.evaluate(()=>{
            const {scout,gun,enemy,shell}=copperFog;
            const end=scout.edge.end;
            while(state.time<end&&visionFor(state,0).visible.has(enemy.id))tick(state,Math.min(end,state.time+40));
            render();
            const point=groundPosition(state,enemy),col=Math.floor(point.x/explorationTile),row=Math.floor(point.y/explorationTile);
            return {stillFlying:state.battlefield.shells.includes(shell),unspotted:!visionFor(state,0).visible.has(enemy.id),
                withinRange:gap(gun,point)<missionRadius(gun),explored:state.exploration.rows.get(row)?.has(col)};
        });
        assert.deepEqual(lost,{stillFlying:true,unspotted:true,withinRange:true,explored:true});
        assert.equal(await enemyMap.count(),0);
        assert.equal(await page.locator('#selectionPanel').isVisible(),false);
        assert.equal(await page.locator('#infoWindow').isVisible(),false);
        const result=await page.evaluate(()=>{
            const {scout,gun,enemy,shell}=copperFog,shotId=state.battlefield.nextId;
            tick(state,Math.max(scout.edge.end,gun.cool)+3500);
            render();
            return {impact:shell.result.target,damage:shell.result.damage,hp:enemy.hp,firedAgain:state.battlefield.nextId!==shotId};
        });
        assert.deepEqual(result,{impact:'copper-guard',damage:24,hp:352,firedAgain:false});
        assert.equal(await enemyMap.count(),0);
        assert.ok(await page.locator('#baseRoads').isVisible());
        assert.ok(await page.getByText('Copper Gate',{exact:true}).filter({visible:true}).count());
        assert.equal(await page.locator('#map').getAttribute('viewBox'),view);
        await selectScout();
        await screenshot('02-scout-pulled-back.png');
    },{width:1600,height:960});
});

test('artillery shares sight on both sides and a formation uses its longest active sight range', async () => {
    await campaign(async page=>{
        const result=await page.evaluate(()=>{
            const s=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const route=routeBetween(5,6);
            const park=(unit,f)=>{
                unit.order={mode:'drive',legs:[{a:5,b:6,f,g:f}]};
                beginDriveLeg(s,unit);stopSupport(unit);
            };
            const target={...fresh().units[2],id:'target'};
            s.units=[target];
            const battery=deploy(s,'wheelgun',6,1);
            park(battery,.92);
            tick(s,250);
            const alone=visionFor(s,1).visible.has(target.id);
            const scout=deploy(s,'scout',6,1);
            park(scout,.75);
            tick(s,500);
            const spotted=visionFor(s,1).visible.has(target.id),outOfRange=s.battlefield.nextId===1;
            park(battery,.80);
            tick(s,750);
            const shot=s.battlefield.shells[0];
            park(scout,1);
            tick(s,4500);
            const resumed=s.battlefield.nextId;
            const gun=deploy(s,'gun',6,1);
            park(gun,.80);stackArtillery(s);
            const rangedStack=sightRange(battery);
            const stack={...unitStats.tank,hp:120,type:'tank',roster:[{type:'tank'},{type:'infantry'},{type:'scout',hp:0}]};
            const stackRange=sightRange(stack);
            const beyondSight=!visionFor(s,1).visible.has(target.id);
            const engagement=startFight(s,{label:'Contact test',edge:roadKey(route),roadFraction:.50});
            joinFight(s,battery,engagement);joinFight(s,target,engagement);
            const mutual=visionFor(s,1).visible.has(target.id)&&visionFor(s,0).visible.has(battery.id);
            return {alone,spotted,outOfRange,landed:shot?.result.target,resumed,rangedStack,stackRange,beyondSight,mutual};
        });
        assert.deepEqual(result,{alone:false,spotted:true,outOfRange:true,landed:'target',resumed:2,
            rangedStack:54,stackRange:92,beyondSight:true,mutual:true});
    });
});

test('Shift selection moves infantry, tanks and a carrier separately and skips an engaged stack', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const {carrier,waypoint}=await page.evaluate(()=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity});
            const [foot,tank,,locked]=state.units,enemy=state.units[4];
            Object.assign(tank,unitStats.tank,{type:'tank',hp:120,infantry:0,tanks:1});
            enemy.pos=locked.pos;
            state.units=[foot,tank,locked,enemy];
            const carrier=deploy(state,'carrier',5,0);
            const fight=startFight(state,{province:locked.pos,label:names[locked.pos]});
            joinFight(state,locked,fight);joinFight(state,enemy,fight);
            fight.next=Infinity;
            render();
            return {carrier:carrier.id,waypoint:sampleRoute(routeBetween(4,5),4,.57)};
        });
        const view=await page.locator('#map').getAttribute('viewBox');
        const corner=await mapScreen(page,90,143),opposite=await mapScreen(page,328,368);
        await page.keyboard.down('Shift');
        await page.mouse.move(corner.x,corner.y);
        await page.mouse.down();
        await page.mouse.move(opposite.x,opposite.y,{steps:6});
        assert.ok(await page.locator('#selectionBox rect').isVisible());
        await page.mouse.up();
        await page.keyboard.up('Shift');
        assert.equal(await page.locator('#selectionBox rect').count(),0);
        assert.equal(await page.locator('#map').getAttribute('viewBox'),view);
        assert.equal(await text(page,'selectionTitle'),'4 stacks selected');
        const vehicle=page.locator(`[data-asset="${carrier}"] .counter-hit`);
        await vehicle.click({modifiers:['Shift']});
        assert.equal(await text(page,'selectionTitle'),'3 stacks selected');
        await vehicle.click({modifiers:['Shift']});
        assert.equal(await text(page,'selectionTitle'),'4 stacks selected');
        assert.equal(await page.locator('.counter.selected-counter').count(),4);
        assert.match(await text(page,'groupArmies'),/Locked in close combat/);

        await page.locator('#cmdmove').click();
        await clickMap(page,waypoint.x,waypoint.y);
        assert.match(await text(page,'moveDetails'),/3 of 4 ready/);
        const labels=await page.locator('#movePlanRows b').allTextContents();
        assert.equal(labels.filter(label=>/^\d+:\d\d$/.test(label)).length,3);
        assert.equal(new Set(labels).size,4);
        assert.ok(labels.includes('Locked in close combat'));
        const ids=['u0','u1',carrier];
        const aligned=async selector=>page.evaluate(({selector,ids})=>ids.every(id=>{
            const dot=document.querySelector(`[data-unit-position="${id}"]`).transform.baseVal.getItem(0).matrix;
            const path=document.querySelector(selector.replace('ID',id));
            return gap({x:dot.e,y:dot.f},path.getPointAtLength(0))<.001;
        }),{selector,ids});
        assert.ok(await aligned('[data-preview-unit="ID"]'));
        assert.equal(await page.locator('[data-preview-unit=u3]').count(),0);
        const destination=await page.locator('.preview-point').evaluate(point=>({
            x:Number(point.getAttribute('cx')),y:Number(point.getAttribute('cy'))
        }));
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionNotice'),/3 orders issued.*Locked in close combat/);
        assert.ok(await aligned('[data-remaining-route="ID"] [data-route-line]'));
        await page.evaluate(()=>{tick(state,state.time+900);render()});
        assert.ok(await aligned('[data-remaining-route="ID"] [data-route-line]'));

        const parked=await page.evaluate(({ids,destination})=>{
            const armies=()=>groundForces(state).filter(u=>ids.includes(u.id));
            tick(state,state.time+120000);render();
            return {separate:armies().length,atWaypoint:armies().every(u=>gap(groundPosition(state,u),destination)<.001),
                stayed:state.units.find(u=>u.id==='u3').pos===9&&!state.orders.u3};
        },{ids,destination});
        assert.deepEqual(parked,{separate:3,atWaypoint:true,stayed:true});
        await page.locator('#cmdmove').click();
        await page.locator('[data-city="4"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('#commitMove').click();
        const junction=await page.evaluate(ids=>{
            tick(state,state.time+120000);render();
            return groundForces(state).filter(u=>u.pos===4&&ids.includes(u.id)&&!u.roster).map(u=>u.id);
        },ids);
        assert.deepEqual(junction,ids);
        await page.locator('#cmdmove').click();
        await page.locator('[data-city="4"]').focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('#commitMove').isDisabled());
        assert.equal(await page.locator('#movePlanRows b').filter({hasText:'Already at the destination'}).count(),3);
    });
});

test('the Marten uses its fitted gun against each target and shares stats with the class designer', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const sample=await page.evaluate(()=>{
            const fixture=(type,fitting,atRange=false)=>{
                const s=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity});
                const enemy={...s.units[6],...unitStats[type],type,pos:5,hp:unitStats[type].maxHp,
                    infantry:Number(type==='infantry'),tanks:Number(type==='tank')};
                if(type==='tank')Object.assign(enemy,{base:'light',turret:'lightTurret',gun:'standard'});
                s.units=[enemy];
                const carrier=deploy(s,'carrier',5,0,fitting);
                if(atRange){startSegment(s,enemy,{a:5,b:6,f:.11,g:.11});holdPosition(s,enemy)}
                return {s,enemy,carrier};
            };
            const close=type=>{
                const {s,enemy,carrier}=fixture(type,{gun:'crewGun',attack:999});
                tick(s,12000);
                const result={damage:enemy.maxHp-enemy.hp,received:125-carrier.hp,engaged:!!carrier.fight};
                tick(s,180000);
                return {...result,carrierLost:!s.assets.includes(carrier),targetSurvived:s.units.includes(enemy)};
            };
            const ranged=(type,gun)=>{
                const {s,enemy,carrier}=fixture(type,{gun,attack:999},true),times=[];
                let nextId=1;
                for(let ms=250;ms<=6000;ms+=250){
                    tick(s,ms);
                    if(s.battlefield.nextId>nextId){times.push(s.battlefield.shots.at(-1).time);nextId=s.battlefield.nextId}
                }
                return {damage:enemy.maxHp-enemy.hp,times,engaged:!!carrier.fight};
            };
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            state.labs[0].known=['scout','carrier'];
            const spec=blueprint(state,0,'Marten MG','carrier','crewGun','none');
            state.labs[0].designs.push(spec);
            selectAsset(deploy(state,'carrier',5,0,spec).id);
            return {infantry:close('infantry'),tank:close('tank'),soft:ranged('infantry','crewGun'),
                armor:ranged('tank','crewGun'),unarmed:ranged('infantry','none'),cannon:ranged('tank','cannon')};
        });
        console.log('Marten damage',JSON.stringify(sample));
        assert.ok(sample.infantry.engaged&&sample.tank.engaged);
        assert.ok(sample.infantry.damage>0&&sample.infantry.damage<sample.infantry.received);
        assert.equal(sample.tank.damage,0);
        assert.ok(sample.infantry.carrierLost&&sample.infantry.targetSurvived);
        assert.deepEqual(sample.soft,{damage:4,times:[250,1750,3250,4750],engaged:false});
        assert.deepEqual(sample.armor,{damage:0,times:[],engaged:false});
        assert.deepEqual(sample.unarmed,{damage:0,times:[],engaged:false});
        assert.ok(sample.cannon.damage>0);
        const read=panel=>page.locator(panel+' [data-stat]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[
            node.dataset.stat,{value:node.querySelector('b').textContent,icon:node.querySelector('img').src}])));
        const inspected=await read('#unitStats');
        assert.deepEqual(Object.fromEntries(Object.entries(inspected).map(([stat,{value}])=>[stat,value])),{
            health:'125 / 125',speed:'8.00',protection:'0',antiInfantry:'5',antiArmor:'0',range:'28',penetration:'0'
        });
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('.class-card').filter({hasText:'Marten MG'}).click();
        const designed=await read('#estimate');
        assert.deepEqual(designed,{...inspected,health:{...inspected.health,value:'125'}});
    });
});

test('the provincial atlas connects every territory and uses its polygons for conquest and construction', async () => {
    await campaign(async page => {
        const result=await page.evaluate(()=>{
            const s=fresh(),graph=provinces.map(()=>[]);
            for(const {a,b} of routeList){graph[a].push(b);graph[b].push(a)}
            function reachable(start,owner){
                const visited=new Set([start]),queue=[start];
                for(const current of queue)for(const next of graph[current]){
                    if(visited.has(next)||owner!==undefined&&s.owners[next]!==owner)continue;
                    visited.add(next);queue.push(next);
                }
                return visited.size;
            }
            const result={
                polygons:el('terrainLayer').childElementCount,
                ids:new Set(provinces.map(p=>p.id)).size,
                centres:provinces.every(p=>provinceAt(p)===p.id),
                counts:[0,1,2].map(side=>s.owners.filter(owner=>owner===side).length),
                connected:[reachable(0),reachable(capitals[0],0),reachable(capitals[1],1)],
                routes:routeList.length,
                cities:Object.keys(cityNames).every(id=>provinceAt(citySites[id])===Number(id)),
                water:provinceAt({x:source[0],y:source[1]})
            };
            s.nextAI=Infinity;
            // Each side steps from a frontier province into a neutral neighbour.
            const frontier=(side,skip)=>{
                for(let p=0;p<provinces.length;p++)if(s.owners[p]===side)
                    for(const t of graph[p])if(s.owners[t]===2&&t!==skip&&!graph[t].includes(skip))return [p,t];
            };
            const [from,to]=frontier(0),[enemyFrom,enemyTo]=frontier(1,to);
            const unit=s.units.find(u=>!u.side),enemy=s.units.find(u=>u.side);
            unit.pos=from;enemy.pos=enemyFrom;
            const tax=incomeRates(s,0).money;
            result.dispatched=dispatch(s,unit,to)&&dispatch(s,enemy,enemyTo);
            tick(s,Math.max(s.orders[unit.id].end,s.orders[enemy.id].end));
            drawMap(s);
            result.conquest=s.owners[to]===0&&s.owners[enemyTo]===1&&unit.pos===to&&enemy.pos===enemyTo;
            result.colors=el('terrainLayer').children[to].classList.contains('friendly-province')&&
                el('terrainLayer').children[enemyTo].classList.contains('enemy-province');
            result.income=incomeRates(s,0).money>tax;
            result.construction=startWork(s,to,'industry',0);
            tick(s,s.sites[to].job.end);
            result.completed=s.sites[to].industry;
            result.routes=result.routes>=150&&routeList.every(r=>r.a!==r.b);
            return result;
        });
        assert.deepEqual(result,{polygons:100,ids:100,centres:true,counts:[10,10,80],connected:[100,10,10],
            routes:true,cities:true,water:-1,dispatched:true,conquest:true,colors:true,income:true,construction:true,completed:1});
        for(const size of [{width:1434,height:896},{width:390,height:844}]){
            await page.setViewportSize(size);
            await page.locator('#zoomReset').click();
            const inView=await page.evaluate(()=>worldLandmass.every(([x,y])=>{
                const pt=new DOMPoint(x,y).matrixTransform(el('map').getScreenCTM());
                return pt.x>=0&&pt.y>=0&&pt.x<=innerWidth&&pt.y<=innerHeight;
            }));
            assert.equal(inView,true);
        }
    });
});
