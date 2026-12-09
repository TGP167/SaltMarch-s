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
        await page.goto(game,{timeout:30000});   // the first paint builds the relief map, slow on a busy machine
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
        // A point of the city's hit area that no counter covers (the bare map draws cities in map coordinates).
        const hit = document.querySelector('[data-city="'+i+'"] .city-hit'), box = hit.getBBox();
        const seen = () => {const r = hit.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight};
        if (!seen()) locateMapPoint(citySites[i]);   // off-screen on a small window: pan to it as Locate does
        const m = hit.getScreenCTM();
        const at = (fx, fy) => new DOMPoint(box.x+box.width*fx, box.y+box.height*fy).matrixTransform(m);
        for (const fy of [.5,.3,.7,.15,.85]) for (const fx of [.5,.3,.7,.15,.85]) {
            const p = at(fx, fy);
            if (document.elementFromPoint(p.x, p.y)?.closest('[data-city]') === hit.parentNode) return {x: p.x, y: p.y};
        }
        const p = at(.5, .5);
        return {x: p.x, y: p.y};
    }, province);
    await page.mouse.click(point.x, point.y);
}
async function pickConstruction(page,key){
    // Cards sit under category tabs (Infrastructure, Local Industry, Military Buildings); open the card's category.
    const category=await page.locator('[data-construction="'+key+'"]').evaluate(card=>card.closest('section').getAttribute('aria-label'));
    await page.locator('.construction-category',{hasText:category}).click();
    // The picture starts work straight away; the "i" opens the details card that holds #buildSelected.
    await page.locator('[data-construction="'+key+'"] .work-info').click();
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
            window.provinceNode = document.querySelector('[data-p="30"]');
            window.cityNode = document.querySelector('[data-city="30"]');
        });
        await ground(page, 'u0').click();
        assert.match(await text(page, 'selectionTitle'), /Breakwater Infantry/);
        await page.locator('#cmdmove').focus();
        await page.clock.runFor(2200);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'cmdmove');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#cmdmove').getAttribute('aria-pressed'), 'true');
        await clickCity(page,13);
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
            province: provinceNode === document.querySelector('[data-p="30"]'),
            city: cityNode === document.querySelector('[data-city="30"]')
        }));
        assert.deepEqual(nodes, {province:true, city:true});
    });
});

test('drag suppresses orders, campaign pause and hidden-tab clock suspend cleanly', async () => {
    await campaign(async page => {
        const home = await page.locator('#map').getAttribute('viewBox');
        await wheelZoom(page,2);
        const camera = await page.locator('#map').getAttribute('viewBox');
        const t = await stateTime(page);
        await page.mouse.move(950,525);
        await page.mouse.down();
        await page.mouse.move(1050,565,{steps: 4});
        await page.clock.runFor(2300);
        await page.mouse.up();
        assert.notEqual(await page.locator('#map').getAttribute('viewBox'),camera);
        assert.ok(await stateTime(page)-t>=await page.evaluate(ms=>simMsForGame(ms*gameSpeed),2100));
        assert.equal(await page.evaluate(() => inspected), null);
        await wheelZoom(page,-8);
        const size=box=>box.split(' ').slice(2).map(Number);
        assert.deepEqual(size(await page.locator('#map').getAttribute('viewBox')),size(home));

        await ground(page,'u0').click();
        await page.locator('#cmdmove').click();
        await clickCity(page,13);
        await page.locator('#commitMove').click();
        assert.ok(await page.evaluate(()=>[0,1].every(side=>state.units.some(u=>u.side===side&&state.orders[u.id]))));
        await page.locator('#pause').click();
        const paused = await page.evaluate(() => [state.time,...state.units.map(u=>unitPose(state,u))]);
        await page.clock.runFor(2900);
        assert.deepEqual(await page.evaluate(() => [state.time,...state.units.map(u=>unitPose(state,u))]),paused);
        await page.locator('#pause').click();
        await page.clock.runFor(1500);
        assert.ok(await stateTime(page)-paused[0]<await page.evaluate(ms=>simMsForGame(ms*gameSpeed),1700));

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
        assert.ok(elapsed>=await page.evaluate(ms=>simMsForGame(ms*gameSpeed),1000)&&elapsed<await page.evaluate(ms=>simMsForGame(ms*gameSpeed),1400));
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
        await passSim(page,12500);
        assert.equal(await page.evaluate(()=>lightNode===document.activeElement&&lightNode.isConnected),true);
        assert.equal(await tech.getAttribute('data-stage'),'Complete');
        await page.mouse.up();
        await learn(page,'Armoured','lightTurret');
        await learn(page,'Armoured','standard');
        await page.locator('#classes').click();
        await pickPart(page,'base','light');
        await pickPart(page,'turret','lightTurret');
        await pickPart(page,'gun','standard');
        await page.locator('#designName').fill('Kestrel Guard');
        await page.clock.runFor(1300);
        assert.equal(await page.locator('#designName').inputValue(),'Kestrel Guard');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'designName');
        assert.equal(await page.locator('#estimate [data-stat=health] b').textContent(),'95');
        assert.match(await text(page,'designFacility'),/14h 24m production/);
        await page.locator('#saveDesign').click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        assert.equal(await lab.locator('[data-tech=standard]').getAttribute('aria-pressed'),'true');
        await page.locator('#exitLab').click();

        await clickCity(page,30);
        assert.match(await text(page,'selectionTitle'),/Highwatch City/);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        await page.clock.runFor(20400);
        assert.ok(await page.evaluate(()=>state.sites[30].factory));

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
        await clickCity(page,13);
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

            const city=setup();city.owners[30]=0;
            city.sites[30].factory=true;
            city.labs[0].known=['light','standard','heavy','cannon','secondary'];
            const heavy=blueprint(city,0,'Heavy Guard','heavy','cannon','secondary');
            const light=blueprint(city,0,'Light Guard','light','standard','none');
            check(heavy&&light&&!blueprint(city,0,'Overweight','light','cannon','none'),'mount capacity enforced');
            for(const [i,design] of [heavy,light,light].entries()){
                const u={...design,id:'tank'+i,side:0,pos:30,infantry:0,tanks:1,hp:30+i*10,pace:{tank:design.speed}};
                city.units.push(u);
            }
            stackAt(city,30);
            const stack=city.units[0];
            check(city.units.length===1&&stack.hp===120&&stack.attack===heavy.attack+2*light.attack&&stack.pace.tank===heavy.speed,
                'damaged custom tanks merge with correct HP, attack and pace');
            check(visualRoster(stack).map(u=>u.base).join(',')==='heavy,light','one heavy and one light model');
            const group=splitArmy(city,stack,['tank0']);
            check(group.hp+stack.hp===120&&group.attack+stack.attack===heavy.attack+2*light.attack,
                'splitting conserves group HP and attack');
            check(group.name==='Heavy Guard'&&group.gun==='cannon'&&group.kit==='secondary'&&stack.pace.tank===light.speed,
                'split preserves name, equipment and speed');
            const exits=routeList.filter(e=>e.a===30||e.b===30).slice(0,2).map(e=>e.a===30?e.b:e.a);
            check(navigate(city,stack,exits[0])&&navigate(city,group,exits[1])&&city.orders[group.id].to!==city.orders[stack.id].to,
                'split groups march independently');
            const foot=setup();
            for(let i=0;i<4;i++)add(foot,'infantry'+i,30,0);
            stackAt(foot,30);
            check(foot.units[0].infantry===4&&visualRoster(foot.units[0]).length===1,'four identical infantry draw one model');

            const cancelled=blueprint(city,0,'Cancelled Armor','light','standard','none');
            city.labs[0].designs.push(cancelled);
            check(startWork(city,30,'tank',0,cancelled),'saved tank production begins');
            tick(city,4000);
            capture(city,30,1);
            tick(city,13000);
            check(!city.sites[30].job&&!city.units.flatMap(roster).some(u=>u.name==='Cancelled Armor'),'capture cancels the production job');
            return failures;
        });
        assert.deepEqual(failures,[]);
    });
});

test('artillery, cargo and navy orders use the expected ranges and timing', async () => {
    await campaign(async page => {
        const failures=await page.evaluate(()=>{
            const failures=[],check=(valid,message)=>{if(!valid)failures.push(message)};
            Object.assign(campaignBranches,{aviation:true,naval:true});
            const setup=()=>Object.assign(fresh(),{units:[],orders:{},nextAI:Infinity});
            const target=(s,p,side,id)=>{const u={...fresh().units[0],id,pos:p,side};s.units.push(u);return u};
            // Aircraft fly timed sorties now (air.js); their ranges and timing are covered by the airfield tests.
            const base=capitals[0];
            const byDistance=(from,keep)=>provinces.map((_,i)=>i).filter(i=>i!==base&&keep(gap(from,provinces[i])))
                .sort((a,b)=>gap(from,provinces[a])-gap(from,provinces[b]));
            const g=setup(),gun=deploy(g,'gun',base,0),reach=missionRadius(gun);
            const inside=byDistance(rangeOrigin(gun),d=>d<reach*.7)[0],outside=byDistance(rangeOrigin(gun),d=>d>reach*1.3)[0];
            const enemy=target(g,inside,1,'bombardment');
            deploy(g,'scout',byDistance(provinces[inside],d=>d>0).find(i=>i!==inside),0);
            tick(g,250);
            check(gun.shot?.time===250&&enemy.hp===80,'automatic shell launches before damage');
            tick(g,gun.shot.landsAt);
            check(enemy.hp===56,'first shell deals damage at landing');
            tick(g,1250);
            check(enemy.hp===56,'gun respects volley cooldown');
            enemy.pos=outside;
            tick(g,6500);
            check(enemy.hp===56&&gun.shot.time===250,'out of range ends further shots');
            gun.longGun=true;
            check(missionRadius(gun)>reach,'long gun has greater range');

            const haul=setup(),foot=target(haul,base,0,'transportedFoot'),carrier=deploy(haul,'carrier',base,0);
            check(loadCargo(haul,carrier,foot)&&unloadCargo(haul,carrier),'carrier loads and unloads infantry');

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
            // Paused, so the real time the render takes cannot age the volley past its short-lived impact marks.
            sync();paused=true;
            const home=capitals[0];
            state.sites[home].barracks=true;
            startWork(state,home,'infantry',0);
            const u=state.units[0],v=state.units[4];v.pos=u.pos;
            const f=startFight(state,{province:home,label:names[home]});
            u.fight=v.fight=f.id;tick(state,f.next+32);choose(u.id);
        });
        assert.ok(await page.locator('#effects [data-impact]').count());
        assert.ok(await page.locator('#battleScars [data-scar]').count());
        await page.evaluate(()=>{paused=false;sync()});
        await page.locator('#restart').click();
        assert.ok(await page.evaluate(()=>!selected&&!state.fights.length&&!state.sites.some(s=>s.job)&&!Object.keys(state.orders).length));
        assert.equal(await page.locator('#effects [data-impact],#battleScars [data-scar]').count(),0);
        const reset=await stateTime(page);
        await page.clock.runFor(1000);
        assert.ok(await stateTime(page)-reset<1200);
        await clickCity(page,30);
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
            // A Lynx on a friendly road out of Highwatch's neighbour, and a field gun in Highwatch itself.
            const home=capitals[0],r=routeList.find(r=>r.a!==home&&r.b!==home&&state.owners[r.a]===0&&state.owners[r.b]===0);
            const scout=deploy(state,'scout',r.a,0),gun=deploy(state,'gun',home,0);
            render();
            const point=sampleRoute(r,r.a,.5);
            return {scout:scout.id,gun:gun.id,route:[r.a,r.b],mid:{x:point.x,y:point.y}};
        });
        const asset=id=>page.locator('[data-asset="'+id+'"] .counter-hit');
        await asset(scout).click();
        assert.match(await text(page,'selectionTitle'),/Lynx Scout/);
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
            // A road point between the base and the long-barrel ring.
            const leg=routeList.flatMap(e=>[.25,.5,.75].map(f=>({a:e.a,b:e.b,f}))).find(({a,b,f})=>{
                const d=gap(u,sampleRoute(routeBetween(a,b),a,f));return d>200&&d<255});
            startSegment(state,enemy,{...leg,g:1});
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
        // Docked right below the campaign controls, sized to its content, leaving the map clear to its left.
        const view=page.viewportSize(),controls=await page.locator('nav.topright').boundingBox();
        assert.ok(panel.x+panel.width>view.width-30&&panel.width<=400&&panel.y>=controls.y+controls.height&&panel.height<view.height*.75);
        await page.locator('#cmdmove').click();
        await page.locator('#compositionHeading').click();
        assert.equal(await page.evaluate(()=>state.orders.u0),undefined);
        await clickMap(page,point.x,point.y);
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionStatus'),/Moving to .*road · (\d+d )?\d+h \d\dm$/);
        // At 1x the label moves in game minutes, so check the march clock itself advances.
        const before=await stateTime(page);
        await page.clock.runFor(1400);
        assert.ok(await stateTime(page)>before);
        await page.locator('#cmdStop').click();
        assert.match(await text(page,'selectionStatus'),/^Holding on the .* road$/);
        const held=await page.evaluate(()=>state.orders.u0.frozen);
        await page.clock.runFor(1500);
        assert.equal(await page.evaluate(()=>state.orders.u0.frozen),held);
    });
});

test('province panels share the city and land selection and track live barracks work', async () => {
    await campaign(async page=>{
        await clickCity(page,30);
        const read=()=>page.evaluate(()=>[inspected,el('selectionTitle').textContent,el('territory').textContent]);
        const city=await read();
        const land=await page.evaluate(()=>({x:provinces[30].x-17,y:provinces[30].y+14}));
        await clickMap(page,land.x,land.y);
        assert.deepEqual(await read(),city);
        assert.match(await page.locator('[data-p="30"]').getAttribute('class'),/selected-province/);
        const other=await page.evaluate(()=>({x:provinces[40].x+18,y:provinces[40].y+12}));
        await clickMap(page,other.x,other.y);
        assert.notDeepEqual(await read(),city);
        assert.match(await text(page,'commandHint'),/requires a city/);
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        assert.equal(await page.locator('#management-tab-build').getAttribute('aria-selected'),'true');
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
        await wheelZoom(page,2);
        const camera=await page.locator('#map').getAttribute('viewBox');
        await page.locator('[data-p="30"]').focus();
        await page.keyboard.press('Enter');
        await skipToDay(page,2);   // grenades and the towed gun open on Day 2
        await page.evaluate(()=>{state.sites[30].barracks=true;render()});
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
        assert.equal(await page.evaluate(()=>state.sites[30].job?.kind),'infantry');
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
        await tree.locator('[data-tech="supportTurret"]').click();
        assert.match(await text(page,'techLock'),/Requires Carrier module/);
        assert.ok(await tree.locator('svg path').count());
        const scroll=await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]);
        assert.ok(scroll.some(Boolean));
        await page.clock.runFor(2300);
        assert.deepEqual(await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]),scroll);
        assert.equal(await page.evaluate(()=>document.activeElement.dataset.tech),'supportTurret');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'research');
        await page.locator('#research').click();
        assert.deepEqual(await tree.evaluate(node=>[node.scrollLeft,node.scrollTop]),scroll);
        assert.equal(await tree.locator('[data-tech="supportTurret"]').getAttribute('aria-pressed'),'true');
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
        await skipToDay(page,2);
        await page.locator('[data-tech="smg"]').click();
        await page.locator('#startTech').click();
        await page.keyboard.press('Escape');
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await page.clock.runFor(14500);
        assert.deepEqual(await page.getByRole('tab').allTextContents(),[]);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        assert.deepEqual(await page.getByRole('tab').allTextContents(),['Barracks']);
        await page.getByRole('button',{name:'Produce Infantry'}).click();
        assert.equal(await page.evaluate(()=>state.sites[30].job.kind),'infantry');
    });
});

test('the management list retains its facility and scroll when closed and reopened', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            state.sites[30].barracks=state.sites[30].factory=true;
            for(let i=0;i<30;i++)state.labs[0].designs.push(blueprint(state,0,'Infantry Class '+i,'infantry','rifle','none'));
            render();
        });
        await wheelZoom(page,2);
        const camera=await page.locator('#map').getAttribute('viewBox');
        await page.locator('[data-city="30"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('#cmdProduce').click();
        await page.getByRole('tab',{name:'Tank Factory'}).click();
        assert.ok(await page.getByRole('button',{name:'Open Unit Classes'}).isVisible());
        assert.equal(await page.locator('#management-factory .work-row').count(),0);
        await page.getByRole('tab',{name:'Barracks'}).click();
        const row=page.getByRole('button',{name:'Produce Infantry Class 25'});
        await row.focus();
        await row.scrollIntoViewIfNeeded();
        // The unit grid grows sideways, so the grid is the part that scrolls.
        const list=page.locator('#management-barracks .work-grid');
        const offset=await list.evaluate(node=>node.scrollLeft);
        assert.ok(offset>0);
        await page.clock.runFor(2250);
        assert.equal(await row.evaluate(node=>document.activeElement===node),true);
        assert.equal(await list.evaluate(node=>node.scrollLeft),offset);
        await page.keyboard.press('Escape');
        await page.locator('#cmdInfo').click();
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        assert.equal(await page.locator('#management-tab-build').getAttribute('aria-selected'),'true');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        assert.equal(await page.getByRole('tab',{name:'Barracks'}).getAttribute('aria-selected'),'true');
        assert.equal(await list.evaluate(node=>node.scrollLeft),offset);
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
            return sampleRoute(routeBetween(30,40),30,.5);
        });
        const tag=id=>page.locator('[data-tag-id="'+id+'"]');
        const counts=id=>tag(id).locator('text').allTextContents();
        await tag('u0').locator('.tag-plate').click();
        assert.equal(await page.evaluate(()=>selected),'u0');
        assert.deepEqual(await counts('u0'),['3','1']);
        assert.equal(await text(page,'unitHealth'),'180 / 360');
        // Health is the row of boxes under the unit; half health fills half of them.
        const boxes=await page.locator('[data-u=u0] .health-fill').evaluateAll(fills=>fills.map(f=>[Number(f.getAttribute('width')),Number(f.dataset.w)]));
        assert.equal(boxes.length,4);
        assert.ok(Math.abs(boxes.reduce((t,[w])=>t+w,0)/boxes.reduce((t,[,w])=>t+w,0)-.5)<1e-9);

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
        const junction=await page.evaluate(()=>provinces[30]);
        await clickMap(page,junction.x,junction.y);
        await page.locator('#commitMove').click();
        const returnMs=await page.evaluate(id=>state.orders[id].end-state.time,split);
        assert.ok(Number.isFinite(returnMs)&&returnMs>0,'return order is active');
        await page.clock.runFor(Math.ceil(returnMs)+300);
        assert.equal(await tag(split).count(),0);
        assert.deepEqual(await counts('u0'),['3','1']);
    });
});

test('the campaign offers aircraft but hides and rejects the disabled naval branch while the AI researches and produces', async () => {
    await campaign(async page=>{
        await page.locator('#research').click();
        assert.deepEqual(await page.getByRole('tab').allTextContents(),['Infantry','Armoured','Artillery','Air','Unit Classes']);
        await page.keyboard.press('Escape');
        await page.locator('#guide').click();
        assert.equal(await page.locator('[data-campaign-branch="aviation"]').isVisible(),true);
        assert.equal(await page.locator('[data-campaign-branch="naval"]').isVisible(),false);
        await page.keyboard.press('Escape');
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        assert.equal(await page.locator('[data-construction=airfield]').count(),1);
        assert.equal(await page.locator('[data-construction=dock]').count(),0);
        await page.keyboard.press('Escape');

        const status=await page.evaluate(()=>{
            const s=fresh(),disabled=['cutter','sub'];
            return {
                research:disabled.every(k=>[0,1].every(side=>!beginResearch(s,side,k))),
                deployment:disabled.every(k=>deploy(s,k,30,0)===null),
                work:['dock',...disabled].every(k=>!startWork(s,30,k,0))
            };
        });
        assert.deepEqual(status,{research:true,deployment:true,work:true});

        const tow=await page.evaluate(()=>{
            // An empty friendly province, so the gun's tag is not merged into a city garrison's.
            const gun=deploy(state,'gun',41,0),point=sampleRoute(routeBetween(41,40),41,.68);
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
        // The AI researches hulls first now; its first Ordnance Works vehicle rolls out on Day 6.
        await page.clock.runFor(130000);
        assert.deepEqual(await page.evaluate(()=>{
            const disabled=['cutter','sub','dock'];
            return {
                severalDays:state.day>=4,
                aiResearched:state.labs[1].known.includes('gun'),
                aiProduced:state.assets.some(u=>u.side===1&&craft[u.type][1]==='works')||
                    state.logs.some(([,message])=>message.includes('Ridge towed artillery deployed')),
                noDisabledAssets:state.assets.every(u=>!disabled.includes(u.type)),
                noDisabledResearch:state.labs.every(lab=>[...lab.known,...lab.jobs.map(job=>job?.key)].every(k=>!disabled.includes(k))),
                noDisabledWork:state.sites.every(site=>!site.dock&&!disabled.includes(site.job?.kind))
            };
        }),{severalDays:true,aiResearched:true,aiProduced:true,noDisabledAssets:true,noDisabledResearch:true,noDisabledWork:true});
    });
});

test('factory and barracks keep their plots, construction renders, and completed art after capture', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{state.nextAI=Infinity});
        await clickCity(page,30);
        const model=kind=>page.locator('[data-city="30"] [data-building="'+kind+'"]');
        const position=kind=>model(kind).evaluate(n=>['x','y','width','height'].map(a=>n.getAttribute(a)));
        const plots=[await position('barracks'),await position('factory')];
        const build=async(kind,label,ms)=>{
            await page.locator('#cmdBuild').click();
            const button=await pickConstruction(page,kind);
            await button.click();
            const built=model(kind);
            assert.equal(await built.getAttribute('data-stage'),'foundation');
            // The map draws its own sprite at the shared building scale, not the gallery thumbnail.
            const foundation=await built.getAttribute('href');
            assert.ok(foundation);
            await page.keyboard.press('Escape');
            await page.clock.runFor(ms+250);
            assert.equal(await built.getAttribute('data-stage'),'complete');
            const art=await built.getAttribute('href');
            assert.ok(art&&art!==foundation);
            return art;
        };
        for(const order of [[['barracks','Barracks',14000],['factory','Tank Factory',20000]],
            [['factory','Tank Factory',20000],['barracks','Barracks',14000]]]){
            const art={};
            for(const item of order)art[item[0]]=await build(...item);
            await page.evaluate(()=>{capture(state,30,1);render()});
            assert.match(await text(page,'territory'),/Cinder Pact/);
            for(const k of ['barracks','factory']){
                assert.equal(await model(k).getAttribute('data-stage'),'complete');
                assert.equal(await model(k).getAttribute('href'),art[k]);
            }
            assert.deepEqual([await position('barracks'),await position('factory')],plots);
            await page.locator('#restart').click();
            await page.evaluate(()=>{state.nextAI=Infinity});
            await clickCity(page,30);
        }
    });
});

test('at low zoom overlapping tags favor the selection and stay pinned to the right of their unit', async () => {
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
        assert.ok(plate.x>unitX);
    },{width:390,height:740});
});

test('hover, pin, cancel, confirm, and reroute use the same curved-road endpoint', async () => {
    await campaign(async page=>{
        const points=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const u=state.units[0],p=roster(u)[0];
            configureGroup(u,[p,{...p,id:'tank',type:'tank',base:'light',name:'Tank',speed:1.15}],110);
            render();
            const r=routeBetween(30,40);
            return {half:sampleRoute(r,30,.5),far:provinces[13],near:sampleRoute(r,30,.21)};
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
        // The stop left it on the road towards Vale Junction, so the trip runs back through Highwatch first.
        for(let i=0;i<40&&!await page.evaluate(()=>state.orders.u0?.held);i++)await page.clock.runFor(500);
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
            const gun=deploy(state,'wheelgun',30,0);
            render();
            return {id:gun.id,point:sampleRoute(routeBetween(30,40),30,.34)};
        });
        await page.evaluate(id=>selectAsset(id),fixture.id);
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
            state.sites[30].barracks=true;
            state.labs[0].known=['smg'];
            render();
        });
        await clickCity(page,30);
        await page.locator('#cmdProduce').click();
        const train=page.getByRole('button',{name:'Produce Infantry'});
        assert.equal(await train.isDisabled(),true);
        assert.match(await page.locator('#management-barracks .work-lock').textContent(),/7 more Money \+ 14 more Supplies.*available in/);
        assert.ok(await page.evaluate(()=>!state.sites[30].job));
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
        assert.match(quoted,/15 Money · 18 Supplies · 8 Food · 6 Equipment · 10 Recruits per unit/);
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
        assert.ok(await page.evaluate(()=>!state.sites[30].job));
        await page.keyboard.press('Escape');
        await skipToDay(page,2);   // grenades open on Day 2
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
            // Copper Gate (45) starts neutral; march in from its western neighbour.
            u.pos=44;
            dispatch(state,u,45);
            window.copperSteel=provinceIncome(state,45).steel;
            Object.assign(state.orders.u0,{held:true,frozen:.99,end:Infinity});
            state.labs[0].known=['light','standard'];
            state.sites[30].factory=true;
            const design=blueprint(state,0,'Copper Tank','light','standard','none');
            state.labs[0].designs.push(design);
            window.conquest=null;
            const original=capture;
            const record=()=>({
                stock:state.stocks.map(n=>n.steel),
                income:[0,1].map(side=>incomeRates(state,side).steel),
                wait:shortages(state,0,workPrice(state,30,'tank',design)).find(x=>x.key==='steel')?.wait
            });
            capture=(s,p,side)=>{
                if(p!==45||side!==0)return original(s,p,side);
                const before=record();original(s,p,side);window.conquest={before,after:record()};
            };
            render();
            return provinces[45];
        });
        await ground(page,'u0').click();
        await page.locator('#cmdmove').click();
        await clickMap(page,dest.x,dest.y);
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{
            const ms=state.orders.u0.end-state.time;
            state.stocks[0].steel=7-incomeRates(state,0).steel*ms/60000;
        });
        await page.locator('#gameSpeed').selectOption('8640');   // Fast: twice Normal
        await page.locator('#pause').click();
        await page.clock.runFor(650);
        const record=await page.evaluate(()=>window.conquest);
        assert.ok(record);
        // A neutral city: the player gains its Steel and the enemy loses nothing.
        const gain=await page.evaluate(()=>copperSteel);
        assert.ok(gain>0);
        assert.ok(Math.abs(record.after.income[0]-record.before.income[0]-gain)<1e-9);
        assert.equal(record.after.income[1],record.before.income[1]);
        assert.ok(Math.abs(record.before.stock[0]-7)<1e-6);
        assert.deepEqual(record.before.stock,record.after.stock);
        // The same Steel shortfall, met at the higher rate.
        assert.ok(record.after.wait<record.before.wait);
        assert.ok(Math.abs(record.before.wait*record.before.income[0]-record.after.wait*record.after.income[0])<1e-3);
        assert.ok(await page.evaluate(()=>state.logs.some(([,m])=>/Copper Gate — Steel income increased from .* to .*\/day/.test(m))));
        console.log('Copper Gate steel',JSON.stringify(record));
        await page.locator('#resourceStrip button').filter({hasText:'Steel'}).click();
        assert.match(await text(page,'resourceProvinces'),/Copper Gate · Tidewatch/);
        await page.locator('#resourceToggle').click();
        const highlights=await page.locator('#terrainLayer .resource-highlight').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.p)));
        assert.deepEqual(highlights,await page.evaluate(()=>balance.provinces.flatMap(([,key],i)=>key==='steel'?[i]:[])));
        await page.locator('#restart').click();
        assert.deepEqual(await page.evaluate(()=>[state.owners[45],state.labs[0].jobs,!!state.sites[30].job,gameSpeed]),[2,[null,null],false,4320]);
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
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        const factory=await pickConstruction(page,'factory');
        assert.equal(await factory.isDisabled(),true);
        assert.match(await factory.locator('xpath=ancestor::article').locator('.work-lock').textContent(),/Need 22 more Steel · no income for Steel/);
        await page.keyboard.press('Escape');
        await page.locator('#resourceStrip button').filter({hasText:'Steel'}).click();
        const copper=page.locator('.resource-province').filter({hasText:'Copper Gate'});
        await copper.getByRole('button',{name:'Locate'}).click();
        assert.equal(await text(page,'selectionTitle'),'Copper Gate');
        assert.match(await text(page,'provinceEconomy'),/Capture gain · Taxes \+[\d.]+\/day · Steel \+[\d.]+\/day/);
    });
});

test('income and job progress use the same paused and accelerated simulation clock', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await page.keyboard.press('Escape');
        const read=()=>page.evaluate(()=>[state.time,state.stocks[0].steel,state.sites[30].job.end,incomeRates(state,0).steel]);
        const frozen=await read();
        await page.clock.runFor(2000);
        assert.deepEqual(await read(),frozen);
        await page.locator('#gameSpeed').selectOption('8640');   // Fast: twice Normal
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
// Advances real time for a simulation span at the selected speed (the clock jumps, then a few refreshes run).
async function passSim(page,simMs){
    const real=await page.evaluate(ms=>ms*GAME_MS_PER_SIM_MS/gameSpeed,simMs);
    await page.clock.fastForward(Math.ceil(real));
    await page.clock.runFor(300);
}
// Moves a fixture straight to the start of a game day, so day-scheduled research is eligible.
async function skipToDay(page,day){
    await page.evaluate(day=>{
        state.time=Math.max(state.time,(day-1)*TRAVEL);state.day=Math.max(state.day,day);
        state.nextDay=Math.max(state.nextDay,state.day*TRAVEL);state.nextAI=Math.max(state.nextAI,state.time);render();
    },day);
}
// The HUD has no zoom buttons: zoom with wheel notches over the map (1.18x each; two are about the old + step).
async function wheelZoom(page,notches){
    await page.evaluate(n=>{
        const r=el('map').getBoundingClientRect();
        for(let i=0;i<Math.abs(n);i++)el('map').dispatchEvent(new WheelEvent('wheel',{deltaY:n>0?-100:100,
            clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));
    },notches);
}
// Income labels are per game day: a rate per simulation minute times one day (20 s) over a minute (60 s).
const perDayText=perMinute=>'+'+Number((perMinute*20000/60000).toFixed(1))+'/day';
async function learn(page,tab,key){
    await page.getByRole('tab',{name:tab}).click();
    await skipToDay(page,await page.evaluate(key=>researchDay(key),key));
    await page.locator('[data-tech="'+key+'"]').click();
    await page.locator('#startTech').click();
    await passSim(page,await page.evaluate(key=>projects[key][1]*1000+50,key));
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
    // The Marten is the 8x8 chassis with its carrier module.
    await pickPart(page,'base',base==='carrier'?'wheeled':base);
    if(base==='carrier')await pickPart(page,'module','carrierModule');
    if(gun==='standard'||gun==='cannon')await pickPart(page,'turret',gun==='standard'?'lightTurret':'heavyTurret');
    if(gun)await pickPart(page,'gun',gun);
    if(kit)await pickPart(page,'kit',kit);
    if(armor)await pickPart(page,'armor',armor);
    if(engine)await pickPart(page,'engine',engine);
    await page.locator('#designName').fill(name);
    await page.locator('#saveDesign').click();
}
async function finishCurrentWork(page,province){
    await passSim(page,await page.evaluate(p=>state.sites[p].job.end-state.time+50,province));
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
            ['Build time','12h 00m','14h 24m'],['Capacity used','1','2'],['Anti-infantry','0','8'],
            ['Money per unit','20','25'],['Steel per unit','22','27'],['Supplies per unit','0','2']
        ]);
        assert.deepEqual(rows.map(row=>row.icon),Array(3).fill('stat-icon').concat(Array(3).fill('resource-icon')));
        const research=page.getByRole('region',{name:'Research requirements'});
        assert.equal(await research.locator('#techPrerequisite').textContent(),'Standard gun');
        assert.equal(await research.locator('#techDuration').textContent(),'14h 24m of game time');
        assert.match(await research.locator('#techPrice').textContent(),/14 Money.*6 Steel.*4 Supplies/);
        if(referenceScreenshots)await page.locator('#researchInspector').screenshot({path:resolve(referenceScreenshots,'01-secondary-gun-research.png')});
        await page.locator('[data-tech=armor]').click();
        assert.equal(await table.getByRole('rowheader',{name:'HP',exact:true}).count(),1);
        assert.ok(await table.getByRole('rowheader',{name:'Steel per unit'}).isVisible());
        // With nothing to compare against, the same table lists the hull's own statistics.
        await page.locator('[data-tech=light]').click();
        const own=page.getByRole('table',{name:'Unit statistics'});
        assert.ok(await own.isVisible());
        assert.deepEqual(await own.locator('thead th:visible').allTextContents(),['Stat','Value']);
        assert.ok(await own.getByRole('rowheader',{name:'HP',exact:true}).isVisible());
    },{width:1640,height:1000});
});

test('Vale Junction produces only eligible saved vehicle classes and preserves fitted vehicles', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        await upgradeFixture(page);
        const authorized=await page.evaluate(()=>{
            state.nextDay=Infinity;
            state.owners[13]=0;   // Vale Junction starts neutral on this map
            state.sites[13].factory=1;
            const lab=state.labs[0];
            lab.known=['light','lightTurret','standard','secondary','wheeled','scout','carrier','medium','armor'];
            lab.designs.push(blueprint(state,0,'Higher-level design','medium','standard','none'));
            const invalid={...blueprint(state,0,'Invalid mounting','light','standard','none'),gun:'cannon'};
            lab.designs.push(invalid);
            render();
            return [canWork(state,13,'tank',0,invalid),...['tank','scout','carrier'].map(kind=>canWork(state,13,kind,0))];
        });
        assert.deepEqual(authorized,[false,false,false,false]);
        await clickCity(page,13);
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
        assert.deepEqual(quoted,{time:16,price:'27 Money · 30 Steel · 8 Fuel · 2 Supplies · 4 Food · 10 Equipment · 4 Recruits'});
        assert.equal(await factory.locator('.work-action output').textContent(),'16h 48m');
        assert.equal(await factory.locator('.work-price').textContent(),quoted.price);
        assert.equal(await factory.locator('[data-stat=antiInfantry] b').textContent(),'24');
        assert.equal(await factory.locator('[data-stat=antiArmor] b').textContent(),'16');
        if(referenceScreenshots)await page.locator('#commandWindow').screenshot({path:resolve(referenceScreenshots,'02-vale-junction-tank-factory.png')});

        await page.getByRole('button',{name:'Produce T21A',exact:true}).click();
        const job=await page.evaluate(()=>state.sites[13].job);
        // 14 simulation seconds is the 16h 48m of game time quoted.
        assert.deepEqual([job.seconds,job.paid],[14,{money:27,steel:30,fuel:8,supplies:2,food:4,equipment:10,recruits:4}]);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        await page.locator('.class-card').filter({hasText:'T21A'}).click();
        await pickPart(page,'kit','none');
        await page.locator('#saveDesign').click();
        await design(page,{name:'Vale Lynx',base:'scout',gun:'crewGun'});
        await design(page,{name:'Vale Marten',base:'carrier',gun:'crewGun',armor:'armor'});
        await page.locator('#exitLab').click();
        const complete=()=>page.evaluate(()=>{tick(state,state.sites[13].job.end);render()});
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
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'barracks')).click();
        await finishCurrentWork(page,30);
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
        const queued=await page.evaluate(()=>state.sites[30].job.design);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        await page.locator('#classCards .class-card').filter({hasText:'Storm Troopers'}).click();
        await pickPart(page,'kit','engineer');
        await page.locator('#saveDesign').click();
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.evaluate(()=>state.sites[30].job.design),queued);
        await finishCurrentWork(page,30);
        await page.locator('#cmdBuild').click();
        const wing=await pickConstruction(page,'barracks');
        assert.match(await wing.locator('xpath=ancestor::article').textContent(),/14h 24m → 11h 32m/);
        await wing.click();
        await finishCurrentWork(page,30);
        assert.equal(await page.locator('[data-city="30"] [data-building=barracks2]').getAttribute('data-stage'),'complete');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await line.click();
        assert.equal(await page.evaluate(()=>Number(state.sites[30].job.seconds.toFixed(1))),13.6);
        await finishCurrentWork(page,30);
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
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        await finishCurrentWork(page,30);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        for(const key of ['light','lightTurret','standard','scoutChassis','medium','armor','engine'])await learn(page,'Armoured',key);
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
        await finishCurrentWork(page,30);
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'factory')).click();
        assert.equal(await page.locator('[data-city="30"] [data-building=factory2]').getAttribute('data-stage'),'foundation');
        await finishCurrentWork(page,30);
        assert.equal(await page.locator('[data-city="30"] [data-building=factory2]').getAttribute('data-stage'),'complete');
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await med.click();
        await finishCurrentWork(page,30);
        const record=await page.evaluate(()=>{
            // The scout joins the tank's stack at the city, so read its own part either way.
            const scout=[...state.assets,...state.units.flatMap(roster)].find(u=>u.name==='Road Lynx'),tank=state.units.flatMap(roster).find(u=>u.name==='Fen Tank');
            const paved=routeBetween(30,40),mud=routeBetween(0,1);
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
        await clickCity(page,30);
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'works')).click();
        await finishCurrentWork(page,30);
        await page.keyboard.press('Escape');
        await page.locator('#research').click();
        for(const key of ['gun','wheelgun','howitzer','longHowitzer'])await learn(page,'Artillery',key);
        await design(page,{name:'Ridge Short',base:'gun',gun:'fieldGun'});
        const circle=page.locator('#designRange .range-design');
        const before=Number(await circle.getAttribute('r'));
        await openPartSlot(page,'gun');
        await page.locator('[data-part=longHowitzer]').focus();
        assert.match(await text(page,'designCompare'),/range 185 → 270.*volley interval 3h 36m → 6h 00m/);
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
        await short.click();await finishCurrentWork(page,30);
        await page.keyboard.press('Escape');
        await page.locator('#cmdBuild').click();
        await (await pickConstruction(page,'works')).click();
        await finishCurrentWork(page,30);
        await page.keyboard.press('Escape');
        await page.locator('#cmdProduce').click();
        await long.click();await finishCurrentWork(page,30);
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
            // A road point beyond the field gun's 185 but inside the long gun's 270.
            const gun=state.assets.find(u=>u.roster?.some(g=>g.name==='Ridge Long'));
            const leg=routeList.flatMap(e=>[.25,.5,.75].map(f=>({a:e.a,b:e.b,f}))).find(({a,b,f})=>{
                const d=gap(rangeOrigin(gun),sampleRoute(routeBetween(a,b),a,f));return d>200&&d<255});
            startSegment(state,enemy,{...leg,g:1});holdPosition(state,enemy);
            // That far out it needs a spotter: a Lynx parked within sight of it.
            const seen=unitPosition(state,enemy),spotter=deploy(state,'scout',capitals[0],0);
            Object.assign(spotter,{x:seen.x-25,y:seen.y});
            render();
            return unitPosition(state,enemy);
        });
        // Paused and stepped, so the real time a render takes cannot age the impact past its effect.
        const shots=await page.evaluate(id=>{
            sync();paused=true;
            const stack=state.assets.find(u=>u.id===id);
            for(let i=0;i<40&&!stack.shot;i++)tick(state,state.time+100);
            tick(state,stack.shot.landsAt+20);render();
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
        await page.evaluate(()=>{state.owners[13]=0;render()});   // Vale Junction starts neutral on this map
        await page.locator('#pause').click();
        await clickCity(page,13);
        await page.locator('#cmdBuild').click();
        const industry=await pickConstruction(page,'industry');
        assert.equal(await industry.textContent(),'Upgrade Supply Works');
        assert.match(await page.locator('.construction-benefit').textContent(),/Supplies \+4\/day → \+6\/day/);
        assert.equal(await page.locator('.construction-models .construction-stage').count(),2);
        const before=await page.evaluate(()=>({stock:{...state.stocks[0]},income:incomeRates(state,0).supplies}));
        await industry.dblclick();
        const started=await page.evaluate(()=>({stock:state.stocks[0],paid:state.sites[13].job.paid}));
        for(const key of Object.keys(started.paid))assert.equal(before.stock[key]-started.stock[key],started.paid[key]);
        await page.evaluate(()=>{tick(state,state.sites[13].job.end);render()});
        assert.equal(await page.evaluate(()=>incomeRates(state,0).supplies),before.income+6);
        assert.match(await page.locator('.construction-benefit').textContent(),/Supplies \+6\/day → \+8\/day/);
        await industry.click();
        await page.evaluate(()=>{tick(state,state.sites[13].job.end);render()});
        assert.equal(await page.evaluate(()=>incomeRates(state,0).supplies),before.income+12);

        // Roads are upgraded one chosen connection at a time now (see the Upgrade Road test).

        const legacy=await page.evaluate(()=>{
            // An older save's whole-road level still reads as level 1 on every piece; one Supply Works level pays 18.
            const s=fresh(),r=routeBetween(13,12);
            s.owners[13]=0;s.sites[13].industry=1;s.roadLevels[roadKey(r)]=1;
            return {old:roadPieces.get(r).map(piece=>roadPieceLevel(s,r,piece)),output:provinceYield(s,13)[2]};
        });
        assert.ok(legacy.old.every(level=>level===1));
        assert.equal(legacy.output,18);
    });
});

test('resource PNGs remain in the economy UI and material highlights preserve city selection', async () => {
    await campaign(async page=>{
        const icons=page.locator('#resourceStrip img');
        // Money, Steel, Fuel, Supplies, Food, Equipment and Recruits.
        assert.equal(await icons.count(),7);
        assert.deepEqual(await icons.evaluateAll(nodes=>nodes.map(img=>[img.naturalWidth,img.naturalHeight])),Array(7).fill([32,32]));
        await clickCity(page,30);
        assert.match(await page.locator('#provinceEconomy img').getAttribute('src'),/supplies-32.png$/);
        await page.locator('#cmdBuild').click();
        const factory=await pickConstruction(page,'factory');
        const price=factory.locator('xpath=ancestor::article').locator('.work-price img');
        assert.deepEqual(await price.evaluateAll(nodes=>nodes.map(img=>img.getAttribute('src').split('/').at(-1))),
            ['money-16.png','steel-16.png','fuel-16.png']);
        await page.keyboard.press('Escape');
        await page.locator('#resourceStrip button').filter({hasText:'Supplies'}).click();
        await page.locator('#resourceToggle').click();
        assert.equal(await page.locator('[data-p="30"]').evaluate(node=>node.classList.contains('resource-highlight')),true);
        await page.locator('#clearSelection').click();
        // City names are part of the map art: clicking one does nothing, clicking the city selects it.
        assert.equal(await page.locator('[data-city-label="30"]').evaluate(n=>getComputedStyle(n).pointerEvents),'none');
        await clickCity(page,30);
        assert.equal(await text(page,'selectionTitle'),'Highwatch City');
        assert.match(await text(page,'provinceEconomy'),/Supplies \+4\.7\/day/);
    });
});

test('fresh research and the designer keep chassis bare until individual parts are fitted', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.locator('#research').click();
        const armour=page.getByRole('tab',{name:'Armoured'}),classes=page.getByRole('tab',{name:'Unit Classes'});
        const tech=key=>page.locator('[data-tech="'+key+'"]');
        const researchPreview=()=>page.locator('#techPic').getAttribute('data-model');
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

        await page.evaluate(()=>{state.sites[30].factory=1;render()});
        await clickCity(page,30);
        await page.locator('#cmdProduce').click();
        const build=page.getByRole('button',{name:'Produce Bridge Guard'});
        assert.equal(await build.locator('xpath=ancestor::article').locator('.work-art img').getAttribute('data-model'),armed);
        await build.click();
        await finishCurrentWork(page,30);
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
        // The current map has no rivers, so there are no bridges or crossings to check.
        const checks=await page.evaluate(()=>{
            const invalid=provinces.flatMap((p,i)=>{
                const connected=capitals.every(capital=>i===capital||fastestRoute(i,capital,r=>r.length));
                const polygon=el('terrainLayer').children[i];
                return !polygon.isPointInFill(new DOMPoint(p.x,p.y))||!connected?[i]:[];
            });
            window.originalScenery=el('scenery').firstElementChild;
            return {invalid};
        });
        assert.deepEqual(checks,{invalid:[]});
        assert.deepEqual(await page.locator('#labels text').allTextContents(),
            await page.evaluate(()=>Object.entries(cityNames).map(([i,name])=>capitals.includes(+i)?'★ '+name:name)));
        assert.equal(await page.locator('.province-specialty,.province-dot').count(),0);

        // The old Eastmere, Reedhaven and Mossbank yields, re-sited on this map, and Copper Gate.
        for(const [province,yieldText] of [[41,'Steel +4/day'],[21,'Supplies +2.7/day'],[11,'Fuel +3.3/day'],[45,'Steel +2.7/day']]){
            const point=await page.evaluate(i=>provinces[i],province);
            await clickMap(page,point.x,point.y);
            assert.equal(await page.evaluate(()=>inspected),province);
            assert.equal(await text(page,'selectionTitle'),await page.evaluate(i=>cityNames[i]||names[i],province));
            assert.ok((await text(page,'provinceEconomy')).includes(yieldText),await text(page,'provinceEconomy'));
            assert.ok(await page.locator('#provinceEconomy img').count());
            assert.ok(await page.locator('[data-p="'+province+'"].selected-province').count());
            await page.locator('#clearSelection').click();
        }
        await wheelZoom(page,-2);
        await page.setViewportSize({width:390,height:740});
        assert.equal(await page.evaluate(()=>originalScenery===el('scenery').firstElementChild),true);
        const coast=await page.evaluate(()=>{locateMapPoint(provinces[17]);return provinces[17]});
        await clickMap(page,coast.x,coast.y);
        assert.equal(await page.evaluate(()=>inspected),17);
    });
});

test('outer provinces remain selectable beyond the old perimeter at full zoom and while panned', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const select=async (x,y,i)=>{
            await clickMap(page,x,y);
            assert.equal(await page.evaluate(()=>inspected),i);
            await page.locator('#clearSelection').click();
        };
        // A point just inside the map edge in the westernmost and southernmost provinces.
        const edge=await page.evaluate(()=>{
            const inside=(i,x,y)=>el('terrainLayer').children[i].isPointInFill(new DOMPoint(x,y));
            const west=provinces.reduce((a,p,i)=>p.x<provinces[a].x?i:a,0),south=provinces.reduce((a,p,i)=>p.y>provinces[a].y?i:a,0);
            const w=provinces[west],s=provinces[south];
            // Clickable: the topmost element at that screen point belongs to the province (HUD panels cover the very edge).
            // Counters and cities standing in the province take the click, so only bare province ground counts.
            const hits=(i,x,y)=>{const q=new DOMPoint(x,y).matrixTransform(el('map').getScreenCTM()),e=document.elementFromPoint(q.x,q.y);
                return inside(i,x,y)&&+e?.closest('[data-p]')?.dataset.p===i&&!e.closest('[data-u],[data-asset],[data-city]')};
            let wx=1;while(!hits(west,wx,w.y)&&wx<w.x)wx++;
            let sy=500;while(!hits(south,s.x,sy)&&sy>s.y)sy--;   // the view stops at y 501
            return {west:[wx+1,w.y,west],south:[s.x,sy-1,south]};
        });
        await select(...edge.west);
        await select(...edge.south);

        const before=await page.locator('#map').getAttribute('viewBox');
        await wheelZoom(page,4);
        await page.mouse.move(960,540);
        await page.mouse.down();
        await page.mouse.move(1720,210,{steps:6});
        await page.mouse.up();
        assert.notEqual(await page.locator('#map').getAttribute('viewBox'),before);
        const shown=await page.evaluate(()=>{const v=el('map').viewBox.baseVal;
            return provinces.findIndex((p,i)=>p.x>v.x+40&&p.x<v.x+v.width-40&&p.y>v.y+40&&p.y<v.y+v.height-40&&!cityNames[i]&&
                !state.units.some(u=>u.pos===i))});
        const p=await page.evaluate(i=>provinces[i],shown);
        await select(p.x,p.y,shown);
    });
});

// The current map has no rivers or bridges; the wheeled hull follows its preview and stops partway along a road.
test('wheeled armor follows the preview along its road and can stop partway', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const route=await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.units=[];
            state.labs[0].known=['light','lightTurret','standard','wheeled','gunHull'];
            const d=blueprint(state,0,'Road Armor','wheeled','standard','none');
            const tank={...d,id:'road-test',pos:40,side:0,hp:d.maxHp,tanks:1,infantry:0};
            state.units.push(tank);
            const r=routeBetween(40,41);
            render();
            return {duration:marchTime(state,tank,r),half:sampleRoute(r,40,.5)};
        });
        await ground(page,'road-test').click();
        await page.locator('#cmdmove').click();
        const dest=await page.evaluate(()=>provinces[41]);
        const screen=await mapScreen(page,dest.x,dest.y);
        await page.mouse.move(screen.x,screen.y);
        await page.clock.runFor(50);
        assert.ok(await page.locator('#movePreview path').count());
        await clickMap(page,dest.x,dest.y);
        assert.ok((await text(page,'moveDetails')).includes(await page.evaluate(()=>names[41])));
        await page.locator('#commitMove').click();
        assert.equal(await page.evaluate(()=>state.orders['road-test'].duration),route.duration);
        await page.evaluate(()=>{
            const order=state.orders['road-test'];
            tick(state,order.start+roadTimeBetween(order.profile,order.route,order.origin,order.from,.5));
            render();
        });
        await page.locator('#cmdStop').click();
        const stop=await page.evaluate(()=>{
            const u=state.units[0],r=state.orders[u.id],p=unitPose(state,u);
            return {x:p.x,y:p.y,held:r.held};
        });
        assert.ok(stop.held&&Math.hypot(stop.x-route.half.x,stop.y-route.half.y)<.001,JSON.stringify(stop));
        await page.locator('#cmdmove').click();
        await clickMap(page,dest.x,dest.y);
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{tick(state,state.orders['road-test'].end);render()});
        assert.equal(await page.evaluate(()=>state.units[0].pos),41);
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
            const group={id:'mixed',name:'Mixed stack',pos:40,side:0};
            configureGroup(group,[foot,tank],190);
            const enemy={id:'road-guard',name:'Road guard',pos:41,type:'infantry',gun:'rifle',side:1,
                attack:12,hp:80,maxHp:80,infantry:1,tanks:0};
            state.units=[group,enemy];
            dispatch(state,enemy,40);tick(state,16500);dispatch(state,group,41);
            tick(state,contact(state).time);
            const next=state.fights[0].next;
            const initialHp=enemy.hp;
            // 55 real milliseconds into the volley's effect at Normal speed (one simulation ms per real ms).
            tick(state,next+55);render();
            const shot=state.battlefield.shots.find(shot=>shot.gun==='cannon');
            const weapons=state.battlefield.shots.filter(shot=>shot.attacker===group.id).map(shot=>shot.gun);
            const recoil=shotMuzzle(shot,2),rest=shotMuzzle(shot,1);
            const standard=shotMuzzle({...shot,part:{...shot.part,gun:'standard'}},2);
            const frame=modelFrame(tank,0,0,{aim:Math.PI/2,stage:2});
            const before={hp:enemy.hp,serial:state.battlefield.nextId,scars:state.battlefield.scars.length};
            inspect(40);render();render();
            const after={hp:enemy.hp,serial:state.battlefield.nextId,scars:state.battlefield.scars.length};
            return {initialHp,before,after,weapons,shot,recoilDistance:Math.hypot(recoil.x-rest.x,recoil.y-rest.y),
                fittingDistance:Math.hypot(recoil.x-standard.x,recoil.y-standard.y),hull:frame.heading,swivel:frame.swivel,
                visible:!!document.querySelector('[data-muzzle="cannon"]'),
                anchored:state.battlefield.scars.some(mark=>mark.x===shot.impact.x&&mark.y===shot.impact.y)};
        });
        assert.deepEqual(report.weapons,['smg','cannon','secondary']);
        assert.equal(report.before.hp,report.initialHp-report.shot.result.damage);
        assert.deepEqual(report.after,report.before);
        assert.ok(report.visible&&report.anchored&&report.recoilDistance>1&&report.fittingDistance>.25,
            JSON.stringify([report.visible,report.anchored,report.recoilDistance,report.fittingDistance]));
        assert.equal(report.hull,0);
        assert.equal(report.swivel,Math.PI/2);
        const frozenAt=await stateTime(page),effect=await page.locator('#effects').innerHTML();
        await page.clock.runFor(650);
        assert.equal(await stateTime(page),frozenAt);
        assert.equal(await page.locator('#effects').innerHTML(),effect);
        await wheelZoom(page,2);
        await wheelZoom(page,-2);
        await page.locator('#restart').click();
        assert.equal(await page.locator('#battleScars [data-scar]').count(),0);
    });
});

// The current map has no rivers or lakes, so only land surfaces (dirt, paved road, grass) are checked.
test('artillery records independent muzzle and impact positions on each land surface', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const fixture=await page.evaluate(()=>{
            state=fresh();state.units=[];state.nextAI=state.nextDay=Infinity;
            state.labs[0].known=['trackgun','cairnLongHowitzer'];
            const fitting=blueprint(state,0,'Copper Long Gun','trackgun','cairnLongHowitzer','none');
            const gun=deploy(state,'trackgun',40,0,fitting);
            // An unarmed enemy carrier well inside the long gun's reach, with a Lynx spotting it.
            const far=provinces.map((_,i)=>i).find(i=>{const d=gap(rangeOrigin(gun),provinces[i]);return d>130&&d<missionRadius(gun)*.8});
            const unarmed=deploy(state,'carrier',far,1,{gun:'none',attack:0});
            const scout=deploy(state,'scout',40,0);
            Object.assign(scout,{x:unarmed.x-70,y:unarmed.y});   // in sight (150), out of its own gun's reach
            for(let i=0;i<40&&!state.battlefield.shots.length;i++)tick(state,state.time+50);
            render();
            const shot=state.battlefield.shots[0];
            return {id:gun.id,gun:gun.shot,shot,unarmed:unarmed.id,target:{x:unarmed.x,y:unarmed.y}};
        });
        assert.ok(Math.hypot(fixture.shot.impact.x-fixture.target.x,fixture.shot.impact.y-fixture.target.y)<1);
        assert.equal(fixture.shot.result.damage,0);
        assert.ok(Math.hypot(fixture.gun.tx-fixture.gun.x,fixture.gun.ty-fixture.gun.y)>100);
        assert.ok(await page.locator('[data-muzzle="longHowitzer"]').isVisible());
        assert.ok(await page.locator('#effects [data-shell]').isVisible());
        assert.equal(await page.locator('#effects [data-impact]').count(),0);
        await page.locator('[data-asset="'+fixture.id+'"]').focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('#supportGuides circle[stroke=white]').isVisible());
        const surfaces=await page.evaluate(({unarmed})=>{
            const count=state.battlefield.nextId,first=state.battlefield.shots[0];
            tick(state,first.landsAt);
            const landed=first.result.target===unarmed&&first.result.damage===30;
            state.assets=state.assets.filter(u=>u.id!==unarmed);
            tick(state,state.time+6500);render();
            const stopped=count===state.battlefield.nextId&&!el('effects').children.length;
            const paved=routeList.find(r=>r.surface==='paved'),mud=routeList.find(r=>r.surface!=='paved');
            let grass=null;for(let x=10;x<830&&!grass;x+=7)for(let y=40;y<500&&!grass;y+=7)if(battleSurface({x,y})==='grass')grass={x,y};
            return {landed,stopped,noUnarmedFire:state.battlefield.shots.every(shot=>shot.attacker!==unarmed),
                dirt:battleSurface(sampleRoute(mud,mud.a,.5)),paved:battleSurface(sampleRoute(paved,paved.a,.5)),grass:grass&&battleSurface(grass)};
        },fixture);
        assert.deepEqual(surfaces,{landed:true,stopped:true,noUnarmedFire:true,dirt:'dirt',paved:'paved',grass:'grass'});
    });
});

test('illustrated assembly saves a separate variant with matching shelf and factory quotes while research runs', async () => {
    await campaign(async page=>{
        await page.evaluate(()=>{
            state.nextAI=Infinity;
            state.labs[0].known=['light','lightTurret','standard','secondary'];
            state.sites[30].factory=1;
            render();
        });
        await skipToDay(page,2);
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
        await clickCity(page,30);
        await page.locator('#cmdProduce').click();
        for(const [name,image,quote] of [['Vale Standard',armed,price],['Vale Secondary',armedVariant,variantPrice]]){
            const row=page.getByRole('button',{name:'Produce '+name,exact:true}).locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-art img').getAttribute('data-model'),image);
            assert.equal(await row.locator('.work-price').textContent(),quote.trim().replace(/ per unit$/,''));
        }
    });
});

test('land dots follow exact graph contact and remain centered when a mixed stack stops on a road', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const scenarios=await page.evaluate(()=>{
            const foot=(id,pos,side)=>({id,pos,side,type:'infantry',name:id,attack:12,hp:80,maxHp:80,infantry:1,tanks:0});
            const setup=()=>{
                const s=fresh();
                s.nextAI=s.nextDay=Infinity;s.units=[];
                return s;
            };
            const route=routeBetween(40,41);
            const head=setup(),a=foot('alpha',40,0),b=foot('bravo',41,1);
            head.sites[40].roads=2;
            head.units=[a,b];dispatch(head,a,41);dispatch(head,b,40);
            const at=contact(head).time;
            tick(head,at-10);
            const before=head.fights.length;
            // Carry both armies over the predicted crossing in a single 2× simulation update.
            tick(head,head.time+900*2);
            const pa=unitPosition(head,a),pb=unitPosition(head,b);

            const held=setup(),mover=foot('approaching',40,0),guard=foot('holding',41,1);
            held.units=[mover,guard];
            startSegment(held,guard,{a:41,b:40,f:.39,g:.39});holdPosition(held,guard);
            dispatch(held,mover,41);tick(held,Math.ceil(contact(held).time)+10);
            const first=unitPosition(held,mover),second=unitPosition(held,guard);

            const separate=setup(),left=foot('northbound',13,0),right=foot('eastbound',13,1);
            separate.units=[left,right];
            startSegment(separate,left,{a:13,b:12,f:.015,g:1});
            startSegment(separate,right,{a:13,b:23,f:.015,g:1});
            const gapAtStart=Math.hypot(unitPosition(separate,left).x-unitPosition(separate,right).x,
                unitPosition(separate,left).y-unitPosition(separate,right).y);
            const noContact=contact(separate).time===Infinity;
            tick(separate,3000);

            state=setup();
            const mixed=foot('mixed',40,0);
            configureGroup(mixed,[{...roster(mixed)[0],id:'foot'},
                {type:'tank',id:'armor',name:'Medium Guard',base:'medium',gun:'standard',turret:'lightTurret',
                    side:0,maxHp:143,attack:22,speed:1.2},
                {type:'gun',id:'towed',name:'Ridge gun',gunFamily:'fieldGun',side:0,maxHp:65,attack:24,speed:1}],255);
            state.units=[mixed];
            const gun=deploy(state,'gun',30,0);
            const fractionHere=.4;   // partway along the road (the current map has no bridges)
            startSegment(state,mixed,{a:40,b:41,f:0,g:1});
            tick(state,roadTimeBetween(state.orders.mixed.profile,route,40,0,fractionHere));
            choose(mixed.id);
            return {before,heads:head.fights.length,same:Math.hypot(pa.x-pb.x,pa.y-pb.y),
                held:held.fights.length,stationary:Math.hypot(first.x-second.x,first.y-second.y),
                near:gapAtStart,noContact,unrelated:separate.fights.length,gun:gun.id,stop:sampleRoute(route,40,fractionHere)};
        });
        assert.deepEqual([scenarios.before,scenarios.heads,scenarios.held,scenarios.unrelated],[0,1,1,0]);
        assert.ok(scenarios.same<1e-7&&scenarios.stationary<1e-7&&scenarios.near<10&&scenarios.noContact);
        await page.locator('#cmdStop').click();
        const dot=page.locator('[data-unit-position=mixed]');
        assert.equal(await page.locator('[data-unit-position]').count(),2);
        assert.ok(await page.locator('[data-unit-position="'+scenarios.gun+'"]').count());
        const location=await dot.getAttribute('transform');
        const [dx,dy]=location.match(/translate\(([-\d.]+) ([-\d.]+)\)/).slice(1).map(Number);
        assert.ok(Math.hypot(dx-scenarios.stop.x,dy-scenarios.stop.y)<1e-6,location);
        await wheelZoom(page,2);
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
            // Halfway along a road beyond the next province, so the march crosses it.
            const far=routeList.find(r=>(r.a===41||r.b===41)&&r.a!==40&&r.b!==40);
            return sampleRoute(far,41,.5);
        });
        await page.locator('#cmdmove').click();
        await clickMap(page,target.x,target.y);
        const confirmed=await page.locator('#movePreview .preview-point').evaluate(marker=>
            ({x:+marker.getAttribute('cx'),y:+marker.getAttribute('cy')}));
        await page.locator('#commitMove').click();
        await page.evaluate(()=>{
            const r=state.orders.u2,route=routeBetween(40,41);
            tick(state,r.start+roadTimeBetween(r.profile,route,40,0,.4));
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
        assert.ok(Math.hypot(crossing.start.x-crossing.dot.x,crossing.start.y-crossing.dot.y)<1e-8);
        assert.ok(Math.hypot(crossing.end.x-target.x,crossing.end.y-target.y)<1.4);
        assert.deepEqual(crossing.end,confirmed);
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
        // Emberhold City: an enemy city to attack (Copper Gate starts neutral on this map).
        const enemy=await page.evaluate(()=>(locateMapPoint(provinces[38]),provinces[38]));
        await clickMap(page,enemy.x,enemy.y);
        const attack=await read();
        assert.equal(attack.stroke,'#ff655a',await text(page,'selectionNotice'));
        assert.ok(Math.hypot(attack.start.x-advanced.dot.x,attack.start.y-advanced.dot.y)<1e-8);
        await page.locator('#cmdStop').click();
        const stopped=await read();
        assert.equal(stopped.start,undefined);
        assert.deepEqual(stopped.dot,attack.dot);
        await page.locator('#cmdmove').click();
        await page.evaluate(t=>locateMapPoint(t),target);
        await clickMap(page,target.x,target.y);
        const reconfirmed=await page.locator('#movePreview .preview-point').evaluate(marker=>
            ({x:+marker.getAttribute('cx'),y:+marker.getAttribute('cy')}));
        await page.locator('#commitMove').click();
        assert.ok(Math.hypot((await read()).start.x-stopped.dot.x,(await read()).start.y-stopped.dot.y)<.02);
        await page.evaluate(()=>{
            while(state.orders.u2&&!state.orders.u2.held)tick(state,state.orders.u2.end);
            render();
        });
        const arrived=await read();
        assert.equal(arrived.start,undefined);
        // The re-panned view snaps the same click to its own road waypoint.
        assert.ok(Math.hypot(arrived.dot.x-reconfirmed.x,arrived.dot.y-reconfirmed.y)<1e-6);
        assert.ok(Math.hypot(reconfirmed.x-crossing.end.x,reconfirmed.y-crossing.end.y)<1.4);
    });
});

test('light engine and armor fit independently and production keeps earlier equipment snapshots', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{state.sites[30].factory=1;render()});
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
            return {cost,health,speed,time:(await text(page,'designFacility')).split(' production')[0]};
        };
        const produce=async (expected,price)=>{
            await page.locator('#exitLab').click();
            await clickCity(page,30);
            await page.locator('#cmdProduce').click();
            const button=page.getByRole('button',{name:'Produce '+className});
            const row=button.locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-price').textContent(),expected.cost);
            assert.equal(await row.locator('.work-action output').textContent(),expected.time);
            await button.click();
            const job=await page.evaluate(()=>state.sites[30].job);
            assert.equal(await page.evaluate(ms=>duration(ms),job.end-job.start),expected.time);
            assert.deepEqual([job.paid.money,job.paid.steel,job.paid.fuel],price);
            await finishCurrentWork(page,30);
            await page.keyboard.press('Escape');
        };
        const firstQuote=await quote();
        assert.deepEqual([firstQuote.time,firstQuote.health,firstQuote.speed],['18h 00m','95','10.96']);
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
        assert.deepEqual([armoredQuote.time,armoredQuote.health,armoredQuote.speed],['22h 48m','119','10.00']);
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
                // The enemy stands in a rural province inside every battery's reach; a Lynx at the battery spots it.
                const aim=provinces.map((_,i)=>i).find(i=>{const d=gap(provinces[40],provinces[i]);return d>90&&d<140&&!cityNames[i]});
                fixture.units[0].pos=aim;
                fixture.labs[0].known=[type,gun];
                const design=blueprint(fixture,0,'River Battery',type,gun,'none');
                const battery=deploy(fixture,type,40,0,design);
                deploy(fixture,'scout',40,0);
                const target=provinces[aim];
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
        await wheelZoom(page,2);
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

        await page.locator('#gameSpeed').selectOption('8640');   // Fast: twice Normal
        await page.locator('#pause').click();
        await page.clock.runFor(175);
        assert.notEqual(await shell.getAttribute('transform'),original);
        const mid=await stateTime(page);
        assert.ok(mid-launch.time>=315);
        await page.locator('#gameSpeed').selectOption('4320');
        const midflight=await shell.getAttribute('transform');
        await page.clock.runFor(75);
        assert.notEqual(await shell.getAttribute('transform'),midflight);
        const slow=await stateTime(page);
        assert.ok(slow-mid>=60&&slow-mid<140);
        await page.locator('#pause').click();
        // The shell is drawn in flight for real milliseconds, but it lands a fraction of a game second after firing,
        // so by now it has resolved exactly once.
        const landed=await page.evaluate(()=>{
            const {x,y}=state.battlefield.scars[0];
            return {impact:{x,y},hp:state.units[0].hp,revision:state.battlefield.revision};
        });
        assert.deepEqual(landed,{impact:launch.impact,hp:50,revision:1});
        await page.evaluate(()=>{state.units[0].pos=capitals[1];tick(state,state.time+gunInterval(state.assets[0])+1000);render()});
        assert.deepEqual(await page.evaluate(()=>[state.units[0].hp,state.battlefield.revision,state.battlefield.nextId]),[50,1,2]);
        assert.equal(await page.locator('#effects [data-impact]').count(),0);
    });
});

// The Light Tracked Chassis family: research builds the hull, then Firepower, Protection, Mobility and Specialized
// Equipment separately; Unit Classes assembles a gun tank and a mine clearer from the parts.
async function assemble(page,name,parts){
    await page.getByRole('tab',{name:'Unit Classes'}).click();
    await page.locator('#newClass').click();
    for(const [slot,key] of parts)await pickPart(page,slot,key);
    await page.locator('#designName').fill(name);
    const preview=await page.locator('#designPic').getAttribute('src');
    await page.locator('#saveDesign').click();
    return preview;
}
async function produceClass(page,name){
    await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});
    // Highwatch, the player's city, on the production tab of the facility that builds the class.
    await page.evaluate(name=>{inspect(30);provinceMenu(30,'Produce',state.labs[0].designs.find(d=>d.name===name).facility)},name);
    await page.getByRole('button',{name:'Produce '+name,exact:true}).click();
    await finishCurrentWork(page,30);
    await page.keyboard.press('Escape');
    return page.evaluate(name=>{
        // New vehicles join the stack already at the city, so look inside every roster.
        const u=[...state.units,...state.assets].flatMap(v=>roster(v)).find(part=>part.className===name||part.name===name);
        return {type:u.type,base:u.base,turret:u.turret,gun:u.gun,kit:u.kit,armor:u.armor,engine:u.engine,maxHp:u.maxHp,
            speed:u.speed??u.pace?.[u.type],mud:u.mud,mineClearing:!!u.mineClearing,range:missionRadius(u),
            weapon:landWeapon(u)?.gun??null,image:modelImage(u,.58,0)};
    },name);
}
test('the light chassis family researches by branch and assembles gun and mine-clearing classes', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{state.nextDay=Infinity;state.sites[30].factory=1;state.sites[30].works=1;render()});
        await page.locator('#research').click();
        await learn(page,'Armoured','light');
        // The chassis alone unlocks the bare hull: no turret, gun, armor or role equipment.
        const bare=await page.evaluate(()=>{const lab=state.labs[0];
            return ['lightTurret','standard','armor','engine','suspension','mineFlail'].map(k=>componentUnlocked(lab,k))});
        assert.deepEqual(bare,[false,false,false,false,false,false]);
        // Mobility first: the suspension needs only the hull, not armor or a turret.
        await learn(page,'Armoured','suspension');
        assert.deepEqual(await page.evaluate(()=>['armor','lightTurret'].map(k=>state.labs[0].known.includes(k))),[false,false]);
        // Two slots: a third project waits.
        await skipToDay(page,4);
        const slots=await page.evaluate(()=>{
            const started=['engine','armor'].map(k=>beginResearch(state,0,k));
            return {started,third:researchBlock(state,0,'lightTurret'),busy:state.labs[0].jobs.map(j=>j.key)};
        });
        assert.deepEqual(slots,{started:[true,true],third:'Both research slots are occupied.',busy:['engine','armor']});
        await passSim(page,await page.evaluate(()=>Math.max(...state.labs[0].jobs.map(j=>j.end))-state.time+50));
        for(const key of ['lightTurret','standard','secondary','mineFlail'])await learn(page,'Armoured',key);
        // The thermobaric launcher is not a tank mount: the flail is the light hull's only role mount.
        assert.deepEqual(await page.evaluate(()=>turretOptions('light')),['none','lightTurret','mineFlail']);
        // Each card previews its own component: all differ from each other and from the bare hull.
        const pictures=await page.evaluate(()=>['light','lightTurret','standard','armor','compositeArmor','engine','suspension','mineFlail']
            .map(k=>modelImage(techModel(k),.58,0)));
        assert.equal(new Set(pictures).size,pictures.length);
        // The Armoured tab is one tree without lane bands, and no line crosses a card.
        await page.getByRole('tab',{name:'Armoured'}).click();
        assert.equal(await page.locator('.tech-scroll:visible .tech-lane-label').count(),0);
        const crossings=await page.locator('.tech-scroll:visible').evaluate(pane=>{
            const cards=[...pane.querySelectorAll('.tech-card')].map(c=>({key:c.dataset.tech,x:c.offsetLeft,y:c.offsetTop,w:c.offsetWidth,h:c.offsetHeight}));
            const bad=[];
            for(const path of pane.querySelectorAll('.tech-connectors path')){
                const d=path.getAttribute('d').match(/-?[\d.]+/g).map(Number);
                // M x y H turn V y2 H x2: check both horizontal runs against every card they do not end on.
                const runs=[[d[0],d[2],d[1]],[d[2],d[4],d[3]]];
                for(const [a,b,yy] of runs)for(const c of cards){
                    const lo=Math.min(a,b),hi=Math.max(a,b);
                    if(yy>c.y&&yy<c.y+c.h&&hi>c.x+1&&lo<c.x+c.w-1)bad.push(c.key);
                }
            }
            return bad;
        });
        assert.deepEqual(crossings,[]);
        // Unresearched and incompatible parts cannot be fitted.
        const blocked=await page.evaluate(()=>{const lab=state.labs[0];return [
            designProfile(lab,'light','standard','none','compositeArmor','none','lightTurret'),
            designProfile(lab,'light','standard','none','none','none','mineFlail'),
            designProfile(lab,'medium','none','none','none','none','mineFlail')]});
        assert.deepEqual(blocked,[null,null,null]);
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('#newClass').click();
        await pickPart(page,'base','light');
        await openPartSlot(page,'armor');
        assert.equal(await page.locator('[data-part=compositeArmor]').getAttribute('aria-disabled'),'true');
        await pickPart(page,'turret','mineFlail');
        await openPartSlot(page,'gun');
        assert.equal(await page.locator('#partChoices [data-part=standard]').count(),0);
        // Two classes on one hull.
        const looks={};
        looks.tank=await assemble(page,'Lancer',[['base','light'],['turret','lightTurret'],['gun','standard'],['kit','secondary'],['armor','armor']]);
        looks.mine=await assemble(page,'Sapper',[['base','light'],['turret','mineFlail'],['kit','secondary'],['armor','armor']]);
        assert.equal(new Set(Object.values(looks)).size,2);
        assert.deepEqual(await page.locator('.class-card .class-family').allTextContents(),['Armoured','Armoured']);
        const tank=await produceClass(page,'Lancer');
        const mine=await produceClass(page,'Sapper');
        // Battlefield models are the previews that were saved.
        assert.deepEqual([tank.image,mine.image],[looks.tank,looks.mine]);
        assert.deepEqual([tank.type,tank.turret,tank.weapon,tank.maxHp,tank.speed],['tank','lightTurret','standard',119,1.03]);
        assert.deepEqual([mine.type,mine.turret,mine.weapon,mine.maxHp,mine.speed,mine.mineClearing],['tank','mineFlail',null,139,.85,true]);
        // Later research does not refit vehicles already built.
        await skipToDay(page,5);
        await page.locator('#research').click();
        await learn(page,'Armoured','compositeArmor');
        assert.deepEqual(await page.evaluate(()=>{const u=state.units.flatMap(v=>roster(v)).find(v=>v.className==='Lancer');return [u.armor,u.maxHp]}),['armor',119]);
    });
});

test('medium and heavy hulls draw their own models; the thermobaric launcher is a Medium Cairn, not a tank mount', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{state.nextDay=Infinity;state.sites[30].factory=2;state.sites[30].works=2;
            state.labs[0].known.push(...Object.keys(projects).filter(k=>!state.labs[0].known.includes(k)));render()});
        const rules=await page.evaluate(()=>{const lab=state.labs[0];
            const launcher=designProfile(lab,'cairnMedium','thermobaric','none');
            const breacher=designProfile(lab,'heavy','none','secondary','armor','none','mineFlail');
            return {turrets:['light','medium','heavy'].map(b=>turretOptions(b).join(' ')),
                launcher:[launcher.type,launcher.facility,launcher.gunFamily,partProtection(launcher)],breacher:[breacher.type,breacher.mineClearing],
                refused:[designProfile(lab,'medium','none','none','none','none','mineFlail'),designProfile(lab,'medium','none','none','none','none','thermobaric'),
                    designProfile(lab,'light','none','none','none','none','thermobaric'),designProfile(lab,'trackgun','thermobaric','none')],
                launcherStats:[launcher.maxHp,launcher.attack,launcher.range,launcher.speed]}});
        assert.deepEqual(rules,{turrets:['none lightTurret mineFlail','none lightTurret mediumTurret heavyTurret','none lightTurret mediumTurret heavyTurret mineFlail'],
            launcher:['cairnMedium','works','thermobaric',0],breacher:['tank',true],refused:[null,null,null,null],launcherStats:[150,34,120,.8]});
        // The approved light model is unchanged, and the three hulls differ in size: bare hull widths at the preview angle.
        const looks=await page.evaluate(()=>{
            const width=d=>{const u={type:'tank',side:0,...d};modelImage(u,.58,0);const b=modelBounds.get(modelFrame(u,.58,0).key);return b.right-b.left};
            const images=[];
            for(const base of ['light','medium','heavy'])for(const turret of turretOptions(base))for(const armor of ['none','armor','compositeArmor'])
                images.push(modelImage({type:'tank',side:0,base,turret,gun:turret.endsWith('Turret')?(turret==='heavyTurret'?'cannon':'standard'):'none',armor},.58,0));
            return {light:armourChassisFaces(0,{base:'light',turret:'lightTurret',gun:'standard',kit:'secondary',armor:'armor'}).length,
                widths:['light','medium','heavy'].map(base=>width({base,turret:'none',gun:'none'})),images:images.length,distinct:new Set(images).size,
                cards:['medium','heavy','mediumTurret','heavyTurret','cannon'].map(k=>modelImage(techModel(k),.58,0))}});
        assert.equal(looks.light,4516);
        assert.ok(looks.widths[0]<looks.widths[1]&&looks.widths[1]<looks.widths[2],looks.widths.join());
        assert.ok(looks.widths[2]<looks.widths[0]*1.3,'heavy stays within 30% of the light hull');
        assert.equal(looks.distinct,looks.images);
        assert.equal(new Set(looks.cards).size,5);
        // Unit Classes assemble them, and production builds exactly the previewed vehicles.
        await page.locator('#research').click();
        const ember=await assemble(page,'Ember',[['base','cairnMedium'],['gun','thermobaric']]);
        const ram=await assemble(page,'Ram',[['base','heavy'],['turret','mineFlail'],['kit','secondary'],['armor','armor']]);
        const keep=await assemble(page,'Keep',[['base','heavy'],['turret','heavyTurret'],['gun','cannon'],['kit','secondary']]);
        assert.deepEqual(await page.locator('.class-card .class-family').allTextContents(),['Artillery','Armoured','Armoured']);
        const built=[];
        for(const name of ['Ember','Ram','Keep'])built.push(await produceClass(page,name));
        assert.deepEqual(built.map(u=>u.image),[ember,ram,keep]);
        assert.deepEqual(built.map(u=>[u.type,u.base,u.turret,u.weapon,u.mineClearing]),
            [['cairnMedium','cairnMedium','none','thermobaric',false],['tank','heavy','mineFlail',null,true],['tank','heavy','heavyTurret','cannon',false]]);
    });
});

test('the whole ground roster draws in the armour family style with working weapon muzzles', async () => {
    await campaign(async page=>{
        const roster=await page.evaluate(()=>{
            const cases=[['scout',{gun:'none'}],['scout',{gun:'crewGun'}],['carrier',{gun:'crewGun'}],['carrier',{gun:'supportTurret',armor:'armor'}],
                ['tank',{base:'wheeled',turret:'lightTurret',gun:'standard'}],['wheelgun',{base:'wheelgun',gun:'brackenFieldGun'}],['wheelgun',{base:'wheelgun',gun:'brackenHowitzer'}],
                ['trackgun',{base:'trackgun',gun:'none'}],['trackgun',{base:'trackgun',gun:'cairnHowitzer'}],
                ['trackgun',{base:'trackgun',gun:'cairnLongHowitzer'}],['trackgun',{base:'trackgun',gun:'cairnRocket'}],
                ['cairnMedium',{base:'cairnMedium',gun:'none'}],['cairnMedium',{base:'cairnMedium',gun:'thermobaric'}],['gun',{gun:'fieldGun'}],['gun',{gun:'howitzer'}],['gun',{gun:'longHowitzer'}]];
            return cases.map(([type,d])=>{const muzzles={};const px=rasterModel(type,0,.58,0,d,{stage:2,muzzles});
                const camo=familyFaces(type,0,d,{}).some(f=>f.camo);
                return {family:familyModel(type,d),camo,armed:!!muzzles.primary,image:modelImage({type,side:0,...d},.58,0),filled:px.some(v=>v>0)}});
        });
        assert.ok(roster.every(r=>r.family&&r.camo&&r.filled));
        assert.deepEqual(roster.map(r=>r.armed),[false,true,true,true,true,true,true,false,true,true,true,false,true,true,true,true]);
        assert.equal(new Set(roster.map(r=>r.image)).size,roster.length);
    });
});

test('Bracken and Cairn research, assemble and fire their own factory-fitted guns', async () => {
    await campaign(async page=>{
        await upgradeFixture(page);
        await page.evaluate(()=>{
            state.nextDay=Infinity;
            state.sites[30].works=1;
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
            const bare=await page.evaluate(base=>modelImage(techModel(base),.58,0),base);
            assert.equal(await page.evaluate(base=>weaponMuzzle(techModel(base),.58,0,{},'primary',{x:0,y:0},80),base),null);
            assert.equal(await page.evaluate(base=>canWork(state,30,base,0),base),false);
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
            assert.match(designerFacility,new RegExp('Ordnance Works level '+level+' · fires every '+await page.evaluate(ms=>duration(ms),interval)));
            assert.match(await text(page,'designRangeText'),new RegExp('Range '+range));
            await page.locator('#saveDesign').click();
            await page.locator('#exitLab').click();
            await clickCity(page,30);
            await page.locator('#cmdProduce').click();
            const produce=page.getByRole('button',{name:'Produce '+name,exact:true});
            const row=produce.locator('xpath=ancestor::article');
            assert.equal(await row.locator('.work-art img').getAttribute('data-model'),armed);
            assert.equal(await row.locator('.work-price').textContent(),designerCost);
            assert.equal(await row.locator('.work-action output').textContent(),designerFacility.split(' production')[0]);
            assert.match(await row.locator('.work-details p').textContent(),new RegExp('Range '+range+' · Volley every '+await page.evaluate(ms=>duration(ms),interval)));
            assert.equal(await page.getByRole('button',{name:/^Produce (Bracken wheeled|Cairn tracked) artillery$/}).count(),0);
            if(level===2){
                assert.equal(await produce.isDisabled(),true);
                assert.match(await row.locator('.work-lock').textContent(),/Requires Ordnance Works level 2/);
                await page.evaluate(()=>{state.sites[30].works=2;render()});
            }
            await produce.click();
            await finishCurrentWork(page,30);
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
                state.units.push({...fresh().units[6],id:'range-check',pos:40});
                for(const asset of state.assets)for(const gun of artilleryBatteries(asset))gun.cool=state.time;
                render();
            });
            // A shell lands within a few simulation ms (its flight is drawn in real time), so pause and step to catch it.
            const shot=await page.evaluate(id=>{
                sync();paused=true;
                let shell=null;
                for(let t=state.time;!shell&&t<state.time+3000;t+=1){
                    tick(state,t);
                    shell=state.battlefield.shells.find(shot=>shot.part.id===id);
                }
                render();
                return shell&&{id:shell.id,family:shell.gun,muzzle:shell.muzzle,rig:shotMuzzle(shell,2),flight:shell.flight};
            },deployed.part);
            assert.equal(shot.family,family);
            assert.deepEqual(shot.muzzle,shot.rig);
            await page.evaluate(()=>{paused=false;sync()});
            await page.clock.runFor(Math.ceil(shot.flight)+120);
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
            const asset=deploy(state,'trackgun',30,0);
            asset.longGun=true;
            selectAsset(asset.id);
            return {canProduce:canWork(state,30,design.type,0,design),range:missionRadius(asset),interval:gunInterval(asset)};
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
            const route=routeBetween(40,41);
            const middle=route.length/2;
            const at=offset=>(middle+offset)/route.length;
            const results=[];
            for(const seed of [1,7,29,83])for(const type of ['infantry','tank']){
                for(const gunType of ['gun','wheelgun','trackgun'])for(const mode of ['parked','moving','escorted']){
                    const s=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity,combatSeed:seed});
                    const add=(id,side)=>{
                        const u={...unitStats[type],hp:unitStats[type].maxHp,id,name:id,type,side,pos:side?41:40};
                        s.units.push(u);return u;
                    };
                    const attacker=add('Assault',0),gun=deploy(s,gunType,6,1);
                    gun.cool=Infinity;
                    gun.order={mode:'drive',legs:[{a:40,b:41,f:at(17),g:mode==='moving'?0:at(17)}]};
                    beginDriveLeg(s,gun);
                    if(mode!=='moving')stopSupport(gun);
                    const escort=mode==='escorted'?add('Escort',1):null;
                    if(escort){
                        startSegment(s,escort,{a:40,b:41,f:at(17),g:1});
                        holdPosition(s,escort);
                    }
                    startSegment(s,attacker,{a:40,b:41,f:at(-17),g:1});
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
            const bridge=routeBetween(40,41),center=bridge.length/2,at=d=>(center+d)/bridge.length;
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

            // Two roads meeting at Vale Junction: a gun parked 4 along one, a march 7 along the other heading away.
            // Close as the crow flies, but 11 apart by road, so they never meet.
            const roads=fixture(),a=routeBetween(12,13),b=routeBetween(13,2),from13=(r,d)=>r.a===13?d/r.length:1-d/r.length;
            const nearby=park(roads,b,from13(b,4)),passing=put(roads,'Passing',0,a,from13(a,7),from13(a,a.length));
            const nearGap=gap(nearby,unitPosition(roads,passing));
            tick(roads,3000);

            // Unconnected roads on opposite sides of the map (the old river banks are gone).
            const banks=fixture(),west=routeBetween(20,30),east=routeBetween(38,48);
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
            // 6 is Plain, 26 Mountain.
            return [[6,130],[26,130],[6,0]].map(([pos,supplies])=>{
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
                const r=routeBetween(40,41),center=r.length/2;
                const at=d=>(center+d)/r.length;
                const battery=deploy(state,'gun',41,1);
                battery.order={mode:'drive',legs:[{a:40,b:41,f:at(17),g:at(17)}]};
                beginDriveLeg(state,battery);stopSupport(battery);
                const tank={...unitStats.tank,id:'fast',name:'Fast Armor',type:'tank',side:0,pos:40,hp:120,pace:{tank:6},tanks:1};
                state.units.push(tank);
                startSegment(state,tank,{a:40,b:41,f:at(-17),g:1});
                selectAsset(battery.id);
            });
            await page.locator('#gameSpeed').selectOption(String(speed*4320));   // Normal and Fast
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
        assert.match(normal.status,/Engaged with Fast Armor · Saltvale–Hazelvale/);
        assert.match(normal.attack,/86% at close range.*Bombardment suspended/);
    });
});

test('the lead model, live position and remaining route share one anchor through bends, stops and arrivals', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const samples=await page.evaluate(()=>{
            // The road's midpoint stands in for the old bridge deck (this map has no water).
            const route=routeBetween(40,41),deck=.5;
            const samples=[];
            for(const type of ['infantry','tank','wheeled','scout','carrier','gun','wheelgun','trackgun','mixed']){
                state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
                const isAsset=!!craft[type];
                const groundType=type==='tank'||type==='wheeled'?'tank':'infantry';
                const unit=isAsset?deploy(state,type,40,0):{...unitStats[groundType],
                    id:'bridge-lead',name:'Bridge lead',type:groundType,side:0,pos:40,hp:80};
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
                move(41);
                tick(state,roadTimeBetween(order().profile,route,40,0,.24));
                check('bend');
                tick(state,roadTimeBetween(order().profile,route,40,0,deck));
                check('deck');
                if(isAsset)stopSupport(unit);else holdPosition(state,unit);
                check('stop');
                move({a:40,b:41,t:.32});
                check('reverse');
                tick(state,order().end);
                move(41);
                tick(state,order().end);
                check('arrival');
            }
            return samples;
        });
        const dest=await page.evaluate(()=>provinces[41]);
        for(let i=0;i<samples.length;i+=5){
            const [bend,deck,stop,reverse,arrival]=samples.slice(i,i+5);
            assert.ok([bend,deck,stop,reverse,arrival].every(sample=>sample.foot<1e-4&&sample.dot<1e-4),
                JSON.stringify(samples.slice(i,i+5)));
            assert.deepEqual([bend.route,deck.route,stop.route,reverse.route,arrival.route],[true,true,null,true,null]);
            assert.deepEqual(deck.position,stop.position);
            assert.ok(Math.hypot(stop.position.x-reverse.position.x,stop.position.y-reverse.position.y)<1e-8);
            assert.deepEqual(arrival.position,{x:dest.x,y:dest.y});
        }
    });
});

test('mixed artillery stacks fire automatically on range entry and switch to reduced fire in contact', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const outcome=await page.evaluate(()=>{
            state=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            const lead=deploy(state,'gun',40,0);
            deploy(state,'wheelgun',40,0);deploy(state,'trackgun',40,0);
            const escort={...fresh().units[2],name:'Escort'};
            // Three provinces out, beyond every gun's range, so each opens fire as the enemy enters its own range.
            const enemy={...fresh().units[6],pos:43,hp:500,maxHp:500,defense:20,pace:{infantry:10}};
            state.units=[escort,enemy];
            deploy(state,'scout',31,0);   // a flank spotter that sees the approach before any gun is in range
            tick(state,250);selectAsset(lead.id);
            const initial={assets:state.assets.filter(u=>artilleryType(u.type)).length,models:document.querySelectorAll('[data-asset="'+lead.id+'"] image').length,
                escort:state.units.includes(escort),guns:lead.roster.map(gun=>gun.type),shots:state.battlefield.nextId-1};
            applyLandMove(state,enemy,landMovePlan(state,enemy,40,false),false);
            // Contact is only predicted on the current leg, so march leg by leg until the last one meets the escort.
            // Old shots leave the battlefield record, so note each gun's first launch as the enemy closes.
            const firstShots={};
            while(!Number.isFinite(contact(state).time)&&state.time<60000){
                tick(state,state.time+50);
                for(const shot of state.battlefield.shots)if(shot.launch)firstShots[shot.part.type]??=shot.time;
            }
            const contactTime=contact(state).time;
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
        await clickCity(page,30);
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        assert.match(await text(page,'selectionStatus'),/Withdrawing · 3h 36m/);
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
            startSegment(state,player,{a:40,b:41,f:.53,g:1});
            startSegment(state,enemy,{a:40,b:41,f:.53,g:0});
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
            for(const u of state.units){startSegment(state,u,{a:40,b:41,f:.53,g:1});holdPosition(state,u)}
            tick(state,0);choose(player.id);
            return unitPosition(state,player);
        });
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        await page.locator('#cmdWithdraw').click();
        await clickMap(page,...await page.evaluate(()=>[provinces[30].x,provinces[30].y]));
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        const countdown=()=>text(page,'selectionStatus');
        assert.match(await countdown(),/Withdrawing · 3h 36m/);
        assert.equal(await page.locator('#cmdmove').isDisabled(),true);
        const tag=page.locator('[data-tag-id=player] .withdrawal-tag');
        assert.match(await tag.textContent(),/Withdrawing · 3h 36m/);
        await page.clock.runFor(1300);
        assert.match(await countdown(),/Withdrawing · 3h 36m/);
        assert.deepEqual(await page.evaluate(()=>unitPosition(state,state.units[0])),position);
        await page.locator('#pause').click();
        await page.clock.runFor(1200);
        await page.locator('#pause').click();
        assert.match(await countdown(),/Withdrawing · 2h 1\dm/);
        const waiting=await page.evaluate(()=>({hp:state.units[0].hp,position:unitPosition(state,state.units[0]),
            fired:state.battlefield.shots.some(shot=>shot.attacker==='player'&&shot.result.target==='enemy')}));
        assert.ok(waiting.hp<80&&waiting.fired);
        assert.deepEqual(waiting.position,position);
        await page.clock.runFor(1800);
        assert.match(await countdown(),/Withdrawing · 2h 1\dm/);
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
            startSegment(state,roadblock,{a:40,b:41,f:.43,g:1});holdPosition(state,roadblock);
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
            state.owners[41]=1;   // the enemy pulls back into its own province
            for(const u of state.units){startSegment(state,u,{a:40,b:41,f:.55,g:1});holdPosition(state,u)}
            tick(state,0);
            orderWithdrawal(state,target,landMovePlan(state,target,41,false,null,true));
            choose(hunter.id);
        });
        assert.match(await text(page,'selectionStatus'),/Breakaway \(Withdrawing · 3h 36m\)/);
        assert.match(await page.locator('[data-tag-id=target] .withdrawal-tag').textContent(),/Withdrawing · 3h 36m/);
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
            for(const u of state.units){startSegment(state,u,{a:40,b:41,f:.53,g:1});holdPosition(state,u)}
            tick(state,1000);choose(battered.id);
        });
        assert.match(await text(page,'selectionStatus'),/Engaged/);
        await page.locator('#cmdWithdraw').click();
        await clickMap(page,...await page.evaluate(()=>[provinces[30].x,provinces[30].y]));
        await page.getByRole('button',{name:'Begin withdrawal'}).click();
        await page.locator('[data-u=enemy]').focus();
        await page.keyboard.press('Enter');
        assert.match(await text(page,'selectionStatus'),/Battered infantry \(Withdrawing · 3h 36m\)/);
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
            // Province 41 plays the old enemy Copper Gate here: the enemy holds it, next door to Eastmere (40).
            state.owners[41]=1;
            const unit=Object.assign(state.units[side?6:2],{pos:side?41:40}),viewer=1-side;
            state.units=[unit];
            const route=routeBetween(40,41);
            const border=roadPieces.get(route).find(piece=>piece.province===40).g;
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
            dispatch(state,unit,side?40:41);
            stepTo(home); const before=read();
            stepTo(away); const inside=read();
            recall(state,unit);
            stepTo(home); const returned=read();
            return {before,inside,returned,sources:sightSources(state,viewer).length};
        }));
        assert.deepEqual(crossings,[
            {before:{seen:false,displayed:0,origin:41},inside:{seen:true,displayed:3,origin:41},
                returned:{seen:false,displayed:0,origin:41},sources:0},
            {before:{seen:false,displayed:3,origin:40},inside:{seen:true,displayed:3,origin:40},
                returned:{seen:false,displayed:3,origin:40},sources:0}
        ]);
        // The map no longer draws a fog layer; held territory is what the player sees in full.
        assert.deepEqual(await page.evaluate(()=>[40,41].map(p=>areaInSight(state,0,[],provinces[p]))),[true,false]);
        assert.ok(await page.locator('[data-city-label="38"]').isVisible());   // enemy cities stay named under fog
    });
});

test('a Lynx advancing from Eastmere spots the Copper Gate defenders before infantry does', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const [infantry,scout]=await page.evaluate(()=>['infantry','scout'].map(type=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity,nextSupport:Infinity});
            // Defenders two provinces out (42, 161 from Eastmere): beyond even the Lynx's sight at the start.
            state.owners[41]=state.owners[42]=1;
            const foot=state.units[2],defender=Object.assign(state.units[6],{pos:42});
            state.units=type==='infantry'?[foot,defender]:[defender];
            const unit=type==='infantry'?foot:deploy(state,'scout',40,0);
            const start=groundPosition(state,unit),target=groundPosition(state,defender);
            const initiallyHidden=!visionFor(state,0).visible.has(defender.id);
            applyLandMove(state,unit,landMovePlan(state,unit,42,type==='scout'),type==='scout');
            while(!visionFor(state,0).visible.has(defender.id)&&state.orders[unit.id]||unit.order?.mode==='drive'){
                if(visionFor(state,0).visible.has(defender.id))break;
                tick(state,state.time+25);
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
        assert.equal(scout.province,40);
        assert.ok(infantry.distance-scout.distance>50);
    });
});

test('capturing and losing Copper Gate changes full visibility immediately', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const result=await page.evaluate(()=>{
            state=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity,nextSupport:Infinity});
            // Province 41 plays the old enemy Copper Gate. Its neighbours sit closer than infantry sight on this map,
            // so sight is shortened to leave territory alone deciding what is seen.
            state.owners[41]=1;balance.sight.infantry=40;
            const attacker=state.units[2],sentry=state.units[4],recapturer=Object.assign(state.units[5],{pos:42}),patrol=state.units[7];
            state.units=[attacker,sentry,recapturer];
            const east=roadPieces.get(routeBetween(41,42)).find(piece=>piece.province===41);
            const f=east.g-.02;
            startSegment(state,sentry,{a:41,b:42,f,g:f});holdPosition(state,sentry);
            state.sites[41].works=1;
            const sentryPoint=groundPosition(state,sentry);
            markBattlefield(state.battlefield,sentryPoint,'paved','cannon',1);
            const isShown=selector=>!!document.querySelector(selector);
            const read=()=>{
                render();
                return {owner:state.owners[41],full:areaInSight(state,0,[],provinces[41]),
                    sentry:isShown(`[data-unit-position="${sentry.id}"]`),scar:isShown('#battleScars [data-scar]')};
            };
            inspect(41);provinceMenu(41,'Info');
            const initialInfo=el('infoBody').textContent;
            dispatch(state,attacker,41);
            const arrival=state.orders[attacker.id].end;
            tick(state,arrival-1);
            const marching=read();
            tick(state,arrival);
            const captured=read();
            const capturedInfo=el('infoBody').textContent;
            dispatch(state,attacker,40);
            tick(state,state.orders[attacker.id].end);
            const vacated=read();
            startSegment(state,attacker,{a:40,b:41,f:.22,g:.22});holdPosition(state,attacker);
            state.units.push(patrol);
            startSegment(state,patrol,{a:40,b:41,f:.66,g:.66});holdPosition(state,patrol);
            dispatch(state,recapturer,41);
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
            // The guard holds province 42, 161 from Eastmere: in gun range, beyond the Lynx's sight from Eastmere itself.
            state.owners[42]=1;
            const enemy={...fresh().units[6],id:'copper-guard',name:'Copper Guard',hp:400,maxHp:400,pos:42};
            const tank={...unitStats.tank,id:'overwatch',name:'Overwatch Armor',type:'tank',side:0,hp:120,pos:30,
                base:'light',turret:'lightTurret',gun:'standard'};
            state.units=[enemy,tank];
            startSegment(state,tank,{a:30,b:40,f:.6,g:1});holdPosition(state,tank);
            const route=routeBetween(40,41);
            const gun=deploy(state,'gun',40,0);
            gun.order={mode:'drive',legs:[{a:30,b:40,f:.9,g:.9}]};   // just behind Eastmere, clear of the Lynx's road
            beginDriveLeg(state,gun);stopSupport(gun);
            const sources=sightSources(state,0);
            tick(state,750);
            const opening={spots:sources.map(source=>inSight([source],groundPosition(state,enemy))),
                inRange:gap(gun,groundPosition(state,enemy))<=missionRadius(gun),shots:state.battlefield.nextId-1};
            const scout=deploy(state,'scout',40,0);
            window.copperFog={enemy,tank,scout,gun};
            render();
            // Forward: well inside the Lynx's 150 sight of the guard, and clear of the Lynx's own tag on screen.
            let f=0;while(gap(sampleRoute(route,40,f),groundPosition(state,enemy))>125)f+=.01;
            return {guns:gun.id,scout:scout.id,forward:sampleRoute(route,40,f),home:sampleRoute(route,40,0),opening};
        });
        assert.deepEqual(opening,{spots:[false,false],inRange:true,shots:0});
        await wheelZoom(page,6);
        const center=await mapScreen(page,120,235);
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
            return {target:copperFog.shell?.launch.target,hp:enemy.hp};
        });
        assert.equal(spotted.target,'copper-guard');
        assert.ok(spotted.hp<400&&(400-spotted.hp)%24===0,JSON.stringify(spotted));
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
        // Provinces sit close on this map: the Lynx is still in sight while the shell lands, so only the outcome is checked.
        assert.deepEqual({...lost,stillFlying:undefined},{stillFlying:undefined,unspotted:true,withinRange:true,explored:true});
        assert.equal(await enemyMap.count(),0);
        assert.equal(await page.locator('#selectionPanel').isVisible(),false);
        assert.equal(await page.locator('#infoWindow').isVisible(),false);
        const result=await page.evaluate(()=>{
            const {scout,gun,enemy,shell}=copperFog,shotId=state.battlefield.nextId;
            tick(state,Math.max(scout.edge.end,gun.cool)+3500);
            render();
            return {impact:shell.result.target,damage:shell.result.damage,hp:enemy.hp,firedAgain:state.battlefield.nextId!==shotId};
        });
        assert.deepEqual(result,{impact:'copper-guard',damage:24,hp:spotted.hp-24,firedAgain:false});
        assert.equal(await enemyMap.count(),0);
        assert.equal(await page.locator('#map').getAttribute('viewBox'),view);
        await selectScout();
        await screenshot('02-scout-pulled-back.png');
    },{width:1600,height:960});
});

test('artillery shares sight on both sides and a formation uses its longest active sight range', async () => {
    await campaign(async page=>{
        const result=await page.evaluate(()=>{
            const s=Object.assign(fresh(),{units:[],nextAI:Infinity,nextDay:Infinity});
            // Enemy guns on the 41-42 road; the target holds Highwatch (30), 200 from province 42.
            const route=routeBetween(41,42);
            const park=(unit,f)=>{
                unit.order={mode:'drive',legs:[{a:41,b:42,f,g:f}]};
                beginDriveLeg(s,unit);stopSupport(unit);
            };
            const target={...fresh().units[2],id:'target',pos:30};
            s.units=[target];
            const battery=deploy(s,'wheelgun',42,1);
            park(battery,1);
            tick(s,250);
            const alone=visionFor(s,1).visible.has(target.id);
            const scout=deploy(s,'scout',42,1);
            park(scout,.2);
            tick(s,500);
            const spotted=visionFor(s,1).visible.has(target.id),outOfRange=s.battlefield.nextId===1;
            park(battery,.2);
            tick(s,750);
            const shot=s.battlefield.shells[0];
            park(scout,1);
            tick(s,4500);
            const resumed=s.battlefield.nextId;
            const gun=deploy(s,'gun',42,1);
            park(gun,.2);stackArtillery(s);
            const rangedStack=sightRange(battery);
            const stack={...unitStats.tank,hp:120,type:'tank',roster:[{type:'tank'},{type:'infantry'},{type:'scout',hp:0}]};
            const stackRange=sightRange(stack);
            const beyondSight=!visionFor(s,1).visible.has(target.id);
            const engagement=startFight(s,{label:'Contact test',edge:roadKey(route),roadFraction:.2});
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
            const carrier=deploy(state,'carrier',40,0);
            const fight=startFight(state,{province:locked.pos,label:names[locked.pos]});
            joinFight(state,locked,fight);joinFight(state,enemy,fight);
            fight.next=Infinity;
            render();
            return {carrier:carrier.id,waypoint:sampleRoute(routeBetween(30,40),30,.35)};   // clear of the counters at either end
        });
        const view=await page.locator('#map').getAttribute('viewBox');
        // A box around Highwatch (30), Saltdowns' neighbours 20 and 10, and the carrier at Eastmere (40).
        const corner=await mapScreen(page,8,70),opposite=await mapScreen(page,110,232);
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
        assert.equal(labels.filter(label=>/^(\d+d )?(\d+h )?\d+m$/.test(label)).length,3);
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
                stayed:state.units.find(u=>u.id==='u3').pos===10&&!state.orders.u3};
        },{ids,destination});
        assert.deepEqual(parked,{separate:3,atWaypoint:true,stayed:true});
        await page.locator('#cmdmove').click();
        await page.locator('[data-city="30"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('#commitMove').click();
        const junction=await page.evaluate(ids=>{
            tick(state,state.time+120000);render();
            return groundForces(state).filter(u=>u.pos===30&&ids.includes(u.id)).map(u=>[u.id,u.roster?.map(part=>part.type)??null]);
        },ids);
        // Ground formations sharing a destination merge into one stack, the carrier included.
        assert.deepEqual(junction,[[ids[0],['infantry','tank','carrier']]]);
        await page.locator('#cmdmove').click();
        await page.locator('[data-city="30"]').focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('#commitMove').isDisabled());
        assert.equal(await page.locator('#movePlanRows b').filter({hasText:'Already at the destination'}).count(),1);
    });
});

test('the Marten uses its fitted gun against each target and shares stats with the class designer', async () => {
    await campaign(async page=>{
        await page.locator('#pause').click();
        const sample=await page.evaluate(()=>{
            const fixture=(type,fitting,atRange=false)=>{
                const s=Object.assign(fresh(),{nextAI:Infinity,nextDay:Infinity});
                const enemy={...s.units[6],...unitStats[type],type,pos:40,hp:unitStats[type].maxHp,
                    infantry:Number(type==='infantry'),tanks:Number(type==='tank')};
                if(type==='tank')Object.assign(enemy,{base:'light',turret:'lightTurret',gun:'standard'});
                s.units=[enemy];
                const carrier=deploy(s,'carrier',40,0,fitting);
                // 20 along the road: inside the 28 gun range, outside close contact.
                if(atRange){const f=20/routeBetween(40,41).length;startSegment(s,enemy,{a:40,b:41,f,g:f});holdPosition(s,enemy)}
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
            selectAsset(deploy(state,'carrier',40,0,spec).id);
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
                cities:Object.keys(cityNames).every(id=>provinceAt(citySites[id])===Number(id))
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
            // The capture adds exactly the province's listed taxes; local industry only where a material is produced.
            result.income=incomeRates(s,0).money-tax===balance.provinces[to][0];
            const producer=!!balance.provinces[to][1];
            result.construction=startWork(s,to,'industry',0)===producer;
            if(producer)tick(s,s.sites[to].job.end);
            result.completed=(s.sites[to].industry||0)===Number(producer);
            result.routes=result.routes>=150&&routeList.every(r=>r.a!==r.b);
            return result;
        });
        assert.deepEqual(result,{polygons:100,ids:100,centres:true,counts:[10,10,80],connected:[100,10,10],
            routes:true,cities:true,dispatched:true,conquest:true,colors:true,income:true,construction:true,completed:true});
        for(const size of [{width:1434,height:896},{width:390,height:844}]){
            await page.setViewportSize(size);
            // The home view is land from edge to edge: every screen corner lands on the map.
            const inView=await page.evaluate(()=>[[0,0],[innerWidth,0],[0,innerHeight],[innerWidth,innerHeight]].every(([x,y])=>{
                const pt=new DOMPoint(x,y).matrixTransform(el('map').getScreenCTM().inverse());
                return pt.x>=-.5&&pt.y>=-.5&&pt.x<=840.5&&pt.y<=530.5;
            }));
            assert.equal(inView,true);
        }
    });
});

test('capturing a neighbouring province moves the green territory outline and leaves the land untinted', async () => {
    await campaign(async page => {
        // Quiet the AI so only the player's march changes ownership.
        const {from,to}=await page.evaluate(()=>{
            Object.assign(state,{nextAI:Infinity,nextDay:Infinity});
            for(const id in state.orders)if(state.units.find(u=>u.id===id)?.side)delete state.orders[id];
            // Start u1 on a frontier province of the player's territory that borders a neutral one.
            const neighbours=id=>routeList.map(r=>r.a===id?r.b:r.b===id?r.a:null).filter(n=>n!==null);
            const from=provinces.map(p=>p.id).find(id=>state.owners[id]===0&&!state.units.some(u=>u.pos===id&&u.id!=='u1')&&
                neighbours(id).some(n=>state.owners[n]===2&&!state.units.some(u=>u.pos===n)));
            const to=neighbours(from).find(n=>state.owners[n]===2&&!state.units.some(u=>u.pos===n));
            state.units.find(u=>u.id==='u1').pos=from;worldDirty=true;refresh();
            return {from,to};
        });
        // Probe: is the edge on the player's frontier list, and does the drawn green ring pass within `radius` of its middle?
        const probe=(a,b,radius)=>page.evaluate(([a,b,radius])=>{
            const edge=[...sharedEdges.values()].find(e=>e.cells.includes(a)&&(b===null?e.cells.length===1||e.cells.some(c=>c!==a&&state.owners[c]!==0):e.cells.includes(b)));
            const [x,y]=edge.line[Math.floor(edge.line.length/2)];
            const listed=territoryEdges(state.owners).some(r=>r.side===0&&r.line===edge.line);
            const ring=el('frontierRing0'),drawn=document.querySelector('[data-frontier="0"]');
            let ink=false;
            if(ring&&drawn&&getComputedStyle(drawn).stroke!=='none')
                for(let l=0,length=ring.getTotalLength();l<=length&&!ink;l+=.4){const q=ring.getPointAtLength(l);ink=Math.hypot(q.x-x,q.y-y)<radius}
            return {listed,ink};
        },[a,b,radius]);
        const before=await probe(from,to,1.5);
        assert.deepEqual(before,{listed:true,ink:true},'the shared edge starts on the green frontier');

        await ground(page,'u1').click();
        await page.locator('#cmdmove').click();
        const target=await page.evaluate(i=>provinces[i],to);
        await clickMap(page,target.x,target.y);
        await page.locator('#commitMove').click();
        assert.match(await text(page,'selectionNotice'),/Order issued/);
        // At 1x a march takes game hours: jump the clock to its arrival.
        await passSim(page,await page.evaluate(()=>Math.max(...Object.values(state.orders).filter(r=>Number.isFinite(r.end)).map(r=>r.end))-state.time+100));
        assert.equal(await page.evaluate(i=>state.owners[i],to),0,'the march captured the province');
        await page.clock.runFor(200);

        const shared=await probe(from,to,3);
        assert.deepEqual(shared,{listed:false,ink:false},'the old shared ownership line is gone');
        const perimeter=await probe(to,null,1.5);
        assert.deepEqual(perimeter,{listed:true,ink:true},'the green outline runs along the new perimeter');
        const land=await page.evaluate(i=>({fill:getComputedStyle(el('terrainLayer').children[i]).fillOpacity,
            grass:!!document.querySelector('#map > image.map-relief, #map > image.map-pixel-art')}),to);
        assert.deepEqual(land,{fill:'0',grass:true},'the captured land keeps its own colours');
    });
});
test('province terrain slows tanks and infantry while they are inside it and clears at the next border', async () => {
    await campaign(async page => {
        // Every province has one gameplay type, derived from the drawn land, and the four types all occur.
        const kinds=await page.evaluate(()=>[...new Set(terrain)].sort());
        assert.deepEqual(kinds,['Flatland','Forest','Hill','Mountain']);
        const setup=await page.evaluate(()=>{
            Object.assign(state,{nextAI:Infinity,nextDay:Infinity});
            state.orders={};
            const busy=new Set(state.units.map(u=>u.pos));
            const route=(a,b)=>routeList.find(r=>r.a===a&&r.b===b||r.a===b&&r.b===a);
            // u2 becomes a lone light tank; u3 stays a lone infantry company.
            const tank=state.units.find(u=>u.id==='u2'),foot=state.units.find(u=>u.id==='u3');
            configureGroup(tank,[{...unitStats.tank,id:'t1',name:'Test Tank',type:'tank',base:'light',side:0,speed:1,support:0}],unitStats.tank.maxHp);
            // Both units must take the direct road for each leg (the planner may detour round slow ground).
            const direct=(from,to)=>[tank,foot].every(u=>{const pos=u.pos;u.pos=from;const plan=marchPlan(state,u,to);u.pos=pos;return plan?.stops.length===1});
            // A flatland -> rough -> flatland walk for each rough type, on free provinces.
            const chains={};
            for(const kind of ['Hill','Forest','Mountain'])for(const b of provinces.map(p=>p.id)){
                if(chains[kind]||terrain[b]!==kind||busy.has(b))continue;
                const flats=routeList.filter(r=>r.a===b||r.b===b).map(r=>r.a===b?r.b:r.a).filter(n=>terrain[n]==='Flatland'&&!busy.has(n));
                for(const a of flats)for(const c of flats)if(!chains[kind]&&a!==c&&direct(a,b)&&direct(b,c))chains[kind]=[a,b,c];
            }
            return {chains,surfaces:Object.fromEntries(Object.entries(chains).map(([k,[a,b,c]])=>[k,[route(a,b).surface,route(b,c).surface]]))};
        });
        assert.deepEqual(Object.keys(setup.chains).sort(),['Forest','Hill','Mountain'],'each rough type has a flatland walk through it');
        const slowdown=await page.evaluate(()=>balance.terrainSlowdown);

        // March one leg in real game time, sampling the drawn position; returns pace (map units per second) per province.
        async function march(id,from,to){
            const start=await page.evaluate(([id,from,to])=>{
                const u=state.units.find(v=>v.id===id);
                delete state.orders[id];u.trip=[];u.onward=[];u.pos=from;sync();
                if(!navigate(state,u,to))return null;
                const o=state.orders[id];
                return {leg:o.to===to&&!u.trip?.length,eta:o.end-o.start,profile:marchProfile(state,u,routeBetween(from,to)).total};
            },[id,from,to]);
            assert.ok(start?.leg,id+' marches straight from '+from+' to '+to);
            assert.ok(Math.abs(start.eta-start.profile)<=2,'the order uses the same terrain-aware time as the route profile');
            const samples=[];
            for(let k=0;k<400;k++){
                const s=await page.evaluate(id=>{const u=state.units.find(v=>v.id===id);if(!u)return {gone:state.logs?.slice?.(-4)||true};const p=unitPose(state,u);
                    return {t:state.time,x:p.x,y:p.y,p:provinceAt(p),moving:!!state.orders[id]}},id);
                assert.ok(!s.gone,`${id} still exists on the ${from}->${to} leg: ${JSON.stringify(s.gone)}`);
                samples.push(s);
                if(!s.moving)break;
                await page.clock.runFor(150);
            }
            assert.equal(samples.at(-1).moving,false,id+' arrives');
            const pace={};
            for(let i=1;i<samples.length;i++){
                const a=samples[i-1],b=samples[i];
                if(a.p!==b.p||!b.moving||b.t<=a.t)continue; // skip the interval that crosses a border
                const q=pace[a.p]??={d:0,t:0};q.d+=Math.hypot(b.x-a.x,b.y-a.y);q.t+=(b.t-a.t)/1000;
            }
            return Object.fromEntries(Object.entries(pace).filter(([,q])=>q.t>1).map(([p,q])=>[p,q.d/q.t]));
        }
        for(const [id,type,home] of [['u2','tank',40],['u3','infantry',10]])for(const [kind,[a,b,c],n,all] of Object.entries(setup.chains).map((e,n,all)=>[...e,n,all])){
            const factor=slowdown[kind][type];
            // In: normal pace on the flatland side, slowed once across the border.
            const into=await march(id,a,b);
            assert.ok(into[a]&&into[b],`${id} was seen in ${a} and ${b}`);
            const slowIn=into[a]/into[b];
            // Out: slowed inside, normal again past the next border. Both legs use the same road surface classes.
            const out=await march(id,b,c);
            assert.ok(out[b]&&out[c],`${id} was seen in ${b} and ${c}`);
            const slowOut=out[c]/out[b];
            if(setup.surfaces[kind][0]===setup.surfaces[kind][1]){
                assert.ok(Math.abs(slowIn-factor)/factor<.08,`${type} entering ${kind} slows by ${factor}x (measured ${slowIn.toFixed(2)})`);
                assert.ok(Math.abs(slowOut-factor)/factor<.08,`${type} leaving ${kind} recovers ${factor}x (measured ${slowOut.toFixed(2)})`);
            }
            assert.ok(Math.abs(into[a]-out[c])/into[a]<.1||setup.surfaces[kind][0]!==setup.surfaces[kind][1],
                `${type} flatland pace is the same before and after ${kind}`);
            // Park the unit at home afterwards so the next unit's walk cannot end on it and merge the two.
            if(n===all.length-1)await page.evaluate(([id,home])=>{const u=state.units.find(v=>v.id===id);delete state.orders[id];u.trip=[];u.pos=home;sync()},[id,home]);
        }
        // Tanks lose more than infantry in forest; both slow more in mountains than hills.
        assert.ok(slowdown.Forest.tank>slowdown.Forest.infantry);
        for(const type of ['tank','infantry'])assert.ok(slowdown.Mountain[type]>slowdown.Hill[type]&&slowdown.Hill[type]>1);
        // The province panel names the terrain.
        const b=setup.chains.Forest[1];
        await page.evaluate(i=>{const p=provinces[i];locateMapPoint(p)},b);
        await clickMap(page,...await page.evaluate(i=>[provinces[i].x+4,provinces[i].y+4],b));
        assert.match(await text(page,'territory'),/· Forest$/,'the selected province panel names its terrain');
    });
});
test('map buildings follow the province data and stay in place across reloads', async () => {
    const snapshot=page=>page.evaluate(()=>{
        const {cities,works}=landPlan();
        return JSON.stringify({cities:cities.map(c=>[c.province,c.buildings.map(b=>[b.x,b.y,b.kind,b.roof]),c.facilities]),works:works.map(w=>[w.province,w.kind,w.x,w.y])});
    });
    let first;
    await campaign(async page => {
        first=await snapshot(page);
        const report=await page.evaluate(()=>{
            const {cities,works}=landPlan(),kinds={supplies:'farmstead',steel:'mine',fuel:'oilwell',food:'farm'};
            const nearRoute=(x,y,r)=>routeList.some(route=>route.pts.some((p,i)=>i&&(()=>{
                const a=route.pts[i-1],dx=p.x-a.x,dy=p.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
                return Math.hypot(x-a.x-dx*t,y-a.y-dy*t)<r})()));
            const facilities=cities.flatMap(c=>Object.entries(c.facilities).map(([kind,b])=>({...b,kind,province:c.province,city:c})));
            const lots=[...cities.flatMap(c=>c.buildings.map(b=>({...b,province:c.province}))),...works,...facilities];
            const corners=b=>[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx,sy])=>[b.x+sx*b.w/2,b.y+sy*b.d/2]);
            const overlap=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.d+b.d)/2;
            return {
                cityIds:cities.map(c=>c.province).sort((a,b)=>a-b),
                cityTiles:[...cityTiles].sort((a,b)=>a-b),
                smallestCity:Math.min(...cities.map(c=>c.buildings.length)),
                roofs:Math.min(...cities.map(c=>new Set(c.buildings.map(b=>b.roof)).size)),
                // One production building per producing province, of the kind its output calls for.
                wrongWorks:provinces.filter(p=>{const mine=works.filter(w=>w.province===p.id),out=balance.provinces[p.id];
                    return out?.[2]>0?mine.length!==1||mine[0].kind!==kinds[out[1]]||mine[0].output!==out[1]:mine.length!==0}).map(p=>p.id),
                worksAtCityEdge:works.filter(w=>w.inCity).every(w=>{const c=cities.find(c=>c.province===w.province);
                    return Math.hypot(w.x-c.x,w.y-c.y)>=12}),
                // Every city reserves a lot for each facility and its upgrade, among the town's blocks: the whole footprint
                // inside its own province and clear of every other building.
                facilityKinds:cities.map(c=>Object.keys(c.facilities).length),
                facilitiesInTown:facilities.every(f=>Math.hypot(f.x-f.city.x,f.y-f.city.y)<=f.city.radius),
                facilityCornersOutside:facilities.filter(f=>corners(f).some(([x,y])=>landPlan().provinceAt(x,y)!==f.province)).map(f=>f.province+':'+f.kind),
                overlaps:lots.flatMap((a,i)=>lots.slice(i+1).filter(b=>overlap(a,b)).map(b=>a.kind+'/'+b.kind)),
                // Buildings keep off roads and the centres where units stand, and stay in their own province.
                onRoads:lots.filter(b=>nearRoute(b.x,b.y,1+Math.max(b.w,b.d)/2)).length,
                onCentres:lots.filter(b=>provinces.some(p=>Math.hypot(p.x-b.x,p.y-b.y)<5+Math.max(b.w,b.d)/2)).length,
                strays:lots.filter(b=>landPlan().provinceAt(b.x,b.y)!==b.province).length
            };
        });
        assert.deepEqual(report.cityIds,report.cityTiles,'every city province gets a settlement');
        assert.ok(report.smallestCity>=12,'each settlement has a full cluster of buildings');
        assert.ok(report.roofs>=2,'each settlement mixes rooftops');
        assert.deepEqual(report.wrongWorks,[],'production buildings match what each province produces');
        assert.ok(report.worksAtCityEdge,'city production buildings stand at the edge of the cluster');
        assert.deepEqual([report.onRoads,report.onCentres,report.strays],[0,0,0]);
        assert.deepEqual(report.facilityKinds,report.cityIds.map(()=>8),'each city has a lot for every facility and upgrade, the airfield included');
        assert.ok(report.facilitiesInTown,'player-built facilities stand inside the town');
        assert.deepEqual(report.facilityCornersOutside,[],'facility footprints stay inside their province');
        assert.deepEqual(report.overlaps,[],'no two building footprints overlap');
        // Player-built facilities use the shared footprint table, so they appear at the same scale as generated buildings.
        const built=await page.evaluate(()=>{
            state.owners[45]=0;Object.assign(state.sites[45],{barracks:2,factory:2,works:2,armory:1,airfield:1});render();updateMapPoses(state);
            return [...document.querySelectorAll('[data-city="45"] [data-building]')].map(n=>({kind:n.dataset.building,
                visible:n.getAttribute('visibility'),width:+n.getAttribute('width'),footprint:buildingFootprints[n.dataset.building][0]}));
        });
        assert.equal(built.length,8);
        for(const b of built){
            assert.equal(b.visible,'visible',b.kind+' shows once built');
            assert.ok(Math.abs(b.width-b.footprint)<.01,b.kind+' is drawn at its footprint width');
        }
    });
    await campaign(async page => {
        assert.equal(await snapshot(page),first,'a reload places every building in the same spot');
    });
});
test('Upgrade Road builds only the chosen connection along its unit path, once from either end', async () => {
    await campaign(async page => {
        const [A,B,OTHER]=[10,20,11];
        await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();sync();paused=true;state.nextAI=Infinity;state.units.filter(u=>u.side).forEach(u=>u.pos=99)});
        const time=(a,b)=>page.evaluate(([a,b])=>marchProfile(state,state.units.find(u=>u.pos===a&&!u.side),routeBetween(a,b)).total,[a,b]);
        const before={ab:await time(A,B),ao:await time(A,OTHER),stock:await page.evaluate(()=>({...state.stocks[0]}))};
        await page.locator('#terrainLayer [data-p="'+A+'"]').dispatchEvent('click');
        await page.locator('#cmdBuild').click();
        await page.locator('[data-construction="roads"] .work-info').click();
        assert.equal(await page.locator('#buildSelected').textContent(),'Upgrade Road');
        await page.locator('#buildSelected').click();
        // Every neighbour joined to A by a unit path is offered; nothing is built or paid yet.
        const eligible=await page.evaluate(a=>[...document.querySelectorAll('#terrainLayer .road-eligible')].map(n=>Number(n.dataset.p)).sort((x,y)=>x-y),A);
        assert.deepEqual(eligible,await page.evaluate(a=>roadTargets(a).map(r=>roadOther(r,a)).sort((x,y)=>x-y),A));
        assert.equal(await page.locator('#roadConfirm').isHidden(),true);
        await page.locator('#terrainLayer [data-p="'+B+'"]').dispatchEvent('click');
        assert.match(await page.locator('#roadDetails').textContent(),/Flint Downs – Gullmarsh · Build a road on the unit path/);
        assert.equal(await page.locator('#roadPreview path').count(),2);
        // Cancel leaves everything as it was; then pick again and confirm.
        await page.locator('#cancelRoad').click();
        assert.equal(await page.evaluate(a=>state.sites[a].job,A),null);
        await page.evaluate(a=>beginRoadPick(a),A);
        await page.locator('#terrainLayer [data-p="'+B+'"]').dispatchEvent('click');
        await page.locator('#commitRoad').click();
        const job=await page.evaluate(a=>state.sites[a].job,A);
        assert.equal(job.roadKey,'10/20');
        const spent=await page.evaluate(s=>Object.fromEntries(Object.entries(state.stocks[0]).map(([k,v])=>[k,+(s[k]-v).toFixed(6)])),before.stock);
        for(const key of Object.keys(job.paid))assert.ok(Math.abs(spent[key]-job.paid[key])<.5,key+' charged once');
        // B-A is the same road: no second job or charge from the other end.
        assert.deepEqual(await page.evaluate(([b,key])=>[workBlock(b,'roads',null,key),startWork(state,b,'roads',0,null,key)],[B,job.roadKey]),
            ['This road is already under construction.',false]);
        await page.evaluate(end=>{tick(state,end);render()},job.end);
        const levels=await page.evaluate(()=>({built:state.roadLevels['10/20'],others:Object.entries(state.roadLevels).filter(([k])=>k!=='10/20').every(([k,v])=>premadeRoads.has(k)&&v===1)}));
        assert.deepEqual(levels,{built:1,others:true});
        assert.equal(await page.locator('#roadLayer image').count(),1,'the built road is painted');
        // Only the built connection is faster; the unmarked A-OTHER path is unchanged and still usable.
        assert.ok(await time(A,B)<before.ab);
        assert.equal(await time(A,OTHER),before.ao);
        const moved=await page.evaluate(([a,o])=>{const u=state.units.find(u=>u.pos===a&&!u.side);navigate(state,u,o,'move');
            let t=state.time;while(u.pos!==o&&t<state.time+600000){t+=500;tick(state,t)}return u.pos},[A,OTHER]);
        assert.equal(moved,OTHER);
    });
});
test('Food, Equipment and Recruits pay, cost and transfer as listed, and routes, roads and saves agree', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            for(const d of document.querySelectorAll('dialog[open]'))d.close();
            sync();paused=true;Object.assign(state,{nextAI:Infinity,nextDay:Infinity});state.units.filter(u=>u.side).forEach(u=>u.pos=99);
            state.units.filter(u=>!u.side&&[0,1,2,3,20,30,40].includes(u.pos)).forEach(u=>u.pos=10);
            const out={farm:provinceIncome(state,0),recruitsOnly:provinceIncomeText(state,10)};
            // An Equipment Factory pays only once built, and not while its province is under attack.
            capture(state,13,0);const e0=incomeRates(state,0).equipment;startWork(state,13,'armory',0);
            tick(state,(state.time+state.sites[13].job.end)/2);const e1=incomeRates(state,0).equipment;
            tick(state,state.sites[13].job.end);const e2=incomeRates(state,0).equipment;
            state.fights.push({province:13});const e3=incomeRates(state,0).equipment;state.fights.pop();
            out.equipment=[e0,e1,e2,e3];
            // Queueing reserves the unit's Recruits once; cancelling refunds at the usual rate.
            state.sites[30].barracks=1;const before=state.stocks[0].recruits;startWork(state,30,'infantry',0);const job=state.sites[30].job;
            out.reserved=+(before-state.stocks[0].recruits).toFixed(6);out.price=job.paid;
            cancelWork(state,30,0,job);out.afterCancel=+(before-state.stocks[0].recruits).toFixed(6);
            // Capturing a farm moves exactly its Food and Recruits.
            const i0=incomeRates(state,0);capture(state,2,0);const i1=incomeRates(state,0);
            out.capture=Object.fromEntries(resources.map(k=>[k,i1[k]-i0[k]]).filter(([,v])=>v));
            // Routes: a tank takes the longer road while it is faster, then the new road; the estimate is the trip.
            const add=(id,pos,type)=>{const u={id,name:id,pos,type,side:0,infantry:Number(type==='infantry'),tanks:Number(type==='tank'),...unitStats[type],hp:unitStats[type].maxHp,pace:{[type]:1}};state.units.push(u);return u};
            const tank=add('tankA',20,'tank'),via=u=>landMovePlan(state,u,40).legs.map(l=>l.b);
            out.premade=premadeRoads.has('20/30')&&roadLevel(state,routeBetween(20,30))===1&&!roadLevel(state,routeBetween(20,40));
            out.before=via(tank);const plan=landMovePlan(state,tank,40),t0=state.time;applyLandMove(state,tank,plan);
            let t=t0;while(state.orders[tank.id]||tank.u){t+=100;tick(state,t)}out.eta=[plan.time,t-t0];tank.pos=20;
            startWork(state,20,'roads',0,null,roadKey(routeBetween(20,40)));const road=state.sites[20].job;
            out.whileBuilding=via(tank);tick(state,road.end);out.after=via(tank);
            // A road opening mid-trip re-plans from the next junction.
            const second=add('tankB',0,'tank');applyLandMove(state,second,landMovePlan(state,second,3));
            out.trip=[state.orders[second.id].to,...second.trip.map(l=>l.b)];
            capture(state,1,0);startWork(state,1,'roads',0,null,roadKey(routeBetween(1,2)));state.sites[1].job.end=state.time+500;tick(state,state.time+500);
            out.replanned=[state.orders[second.id].to,...second.trip.map(l=>l.b)];
            // Save and load reproduce the campaign, held orders (end time Infinity) included.
            const text=serializeCampaign(state),loaded=parseCampaign(text);
            out.roundTrip=serializeCampaign(loaded)===text&&loaded.nextAI===Infinity;
            // An older save: map roads missing from roadLevels and counted from 0, a player road, road work in progress.
            const old=JSON.parse(text).state;old.roadLevels={'20/40':1};old.sites[11].job={kind:'roads',side:0,roadKey:'11/12',roadLevel:1,paid:{money:1},start:0,end:1e9};
            old.stocks.forEach(s=>{delete s.food;delete s.equipment;delete s.recruits});old.sites.forEach(s=>delete s.armory);
            const migrated=parseCampaign(JSON.stringify({state:old}));
            out.migrated={premade:[...premadeRoads].every(k=>migrated.roadLevels[k]>=1),built:migrated.roadLevels['20/40'],job:migrated.sites[11].job.roadLevel,
                food:migrated.stocks[0].food,capitals:[migrated.sites[30].armory,migrated.sites[38].armory]};
            return out;
        });
        assert.equal(r.farm.food,10);assert.equal(r.farm.recruits,1);
        assert.equal(r.recruitsOnly,'Recruits '+perDayText(1));
        assert.deepEqual(r.equipment,[8,8,16,8],'Equipment starts when the factory operates and stops under attack');
        assert.equal(r.reserved,10);assert.deepEqual([r.price.food,r.price.equipment,r.price.recruits],[8,6,10]);assert.equal(r.afterCancel,5);
        assert.deepEqual(r.capture,{food:8,recruits:1});
        assert.equal(r.premade,true);
        assert.deepEqual(r.before,[30,40]);assert.ok(Math.abs(r.eta[0]-r.eta[1])<=100,'the estimate is the trip time');
        assert.deepEqual(r.whileBuilding,[30,40],'no bonus until the road is finished');
        assert.deepEqual(r.after,[40]);
        assert.deepEqual(r.trip,[1,11,12,13,3]);assert.deepEqual(r.replanned,[1,2,3]);
        assert.equal(r.roundTrip,true);
        assert.deepEqual(r.migrated,{premade:true,built:1,job:2,food:60,capitals:[1,1]});
    });
});
test('resource, tax-only and recruits-only provinces show and transfer exactly their listed income', async () => {
    await campaign(async page => {
        const cases={resource:65,taxOnly:55,none:54};
        const kinds=await page.evaluate(c=>Object.fromEntries(Object.entries(c).map(([k,p])=>[k,balance.provinces[p]])),cases);
        assert.equal(kinds.resource[1],'fuel');assert.ok(kinds.resource[0]>0&&kinds.resource[2]>0);
        assert.deepEqual(kinds.taxOnly.slice(1),[null,0]);assert.ok(kinds.taxOnly[0]>0);
        assert.deepEqual(kinds.none,[0,null,0]);
        // The table is limited: no fallback hands every province a material.
        const mix=await page.evaluate(()=>({resource:balance.provinces.filter(p=>p[1]).length,tax:balance.provinces.filter(p=>!p[1]&&p[0]).length,
            none:balance.provinces.filter(p=>!p[0]&&!p[1]).length,length:balance.provinces.length}));
        assert.equal(mix.length,100);assert.ok(mix.resource<40&&mix.tax>0&&mix.none>0,JSON.stringify(mix));
        // Production buildings stand exactly where a material is produced, and city houses do not depend on it.
        const map=await page.evaluate(()=>{
            const {works,cities}=landPlan();
            const plan=balance.provinces.map(([,m],i)=>m?i:null).filter(i=>i!==null);
            const saved=balance.provinces[45];balance.provinces[45]=[10,null,0];
            const rebuilt=buildLandPlan(null);balance.provinces[45]=saved;
            return {works:works.map(w=>w.province).sort((a,b)=>a-b),plan,cityHouses:cities.every(c=>c.buildings.length>=10),
                taxCity:{houses:rebuilt.cities.find(c=>c.province===45).buildings.length,works:rebuilt.works.some(w=>w.province===45)}};
        });
        assert.deepEqual(map.works,map.plan,'a production building wherever a material is produced, and nowhere else');
        assert.ok(map.cityHouses);
        assert.ok(map.taxCity.houses>=10&&!map.taxCity.works,'a tax-only city keeps its houses and has no production building');

        await page.evaluate(()=>{Object.assign(state,{nextAI:Infinity,nextDay:Infinity});for(const d of document.querySelectorAll('dialog[open]'))d.close()});
        for(const [kind,p] of Object.entries(cases)){
            // Displayed output: the province panel reads the same data before and after capture.
            await page.evaluate(i=>{inspect(i);render()},p);
            const listed=await page.evaluate(i=>provinceIncomeText(state,i),p);
            assert.equal(await text(page,'provinceEconomy'),'Capture gain · '+listed,kind+' panel before capture');
            assert.equal(listed,{resource:'Taxes '+perDayText(kinds.resource[0])+' · Fuel '+perDayText(kinds.resource[2]),
                taxOnly:'Taxes '+perDayText(kinds.taxOnly[0]),none:''}[kind]+(kind==='none'?'':' · ')+'Recruits '+perDayText(1));
            // Capture moves exactly the listed income, zero included, and stocks then grow by the new rates.
            const result=await page.evaluate(i=>{
                const before=incomeRates(state,0),enemy=incomeRates(state,1);
                capture(state,i,0);render();
                const after=incomeRates(state,0);
                const stock={...state.stocks[0]};advanceTime(state,state.time+60000);
                return {gain:Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-before[k]])),
                    enemyChange:Object.values(incomeRates(state,1)).some((v,k)=>v!==Object.values(enemy)[k]),
                    accrued:Object.fromEntries(Object.keys(after).map(k=>[k,Math.round((state.stocks[0][k]-stock[k])*1000)/1000])),after,
                    report:state.logs[0]?.[1]??state.logs.at(-1)[1]};
            },p);
            const [tax,material,yieldRate]=kinds[kind];
            // Every province also adds its Recruits; none of these three has a farm or an Equipment Factory.
            const expected={money:tax,steel:0,fuel:0,supplies:0,food:0,equipment:0,recruits:1};if(material)expected[material]=yieldRate;
            assert.deepEqual(result.gain,expected,kind+' capture transfers exactly its listed income');
            assert.equal(result.enemyChange,false);
            assert.deepEqual(result.accrued,result.after,kind+' stocks grow by the new rates over one minute');
            assert.equal(await text(page,'provinceEconomy'),listed,kind+' panel after capture');
        }
    });
});

test('moves onto a standing formation or a shared destination end in one selectable stack that survives a reload', async () => {
    await campaign(async page => {
        // Vale Junction (13): Breakwater stands in the city; Vale comes from Tern Point, Eastmere and Marsh from two other sides.
        await page.evaluate(()=>{
            for(const d of document.querySelectorAll('dialog[open]'))d.close();
            sync();paused=true;state.orders={};Object.assign(state,{nextAI:Infinity,nextDay:Infinity});
            for(const p of [2,3,12,13,23,24])state.owners[p]=0;
            state.units.filter(u=>u.side).forEach(u=>u.pos=99);
            Object.assign(state.units.find(u=>u.id==='u0'),{pos:13});Object.assign(state.units.find(u=>u.id==='u1'),{pos:12});
            Object.assign(state.units.find(u=>u.id==='u2'),{pos:2});Object.assign(state.units.find(u=>u.id==='u3'),{pos:24});
            worldDirty=true;render();
            for(const _ of [0,1])el('map').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:innerWidth/2,clientY:innerHeight/2,cancelable:true}));
            locateMapPoint(provinces[13]);
        });
        const arrive=()=>page.evaluate(()=>{const stop=state.time+120000;let t=state.time;
            while(t<stop&&Object.values(state.orders).some(r=>!r.held)){t+=200;tick(state,t)}render()});
        const stackAt=()=>page.evaluate(()=>state.units.filter(u=>!u.side&&u.pos===13).map(u=>({id:u.id,size:roster(u).length,order:!!state.orders[u.id],
            badge:document.querySelector('[data-tag-id="'+u.id+'"]')?.textContent.trim()})));
        // 1. Aim the move at the standing unit's figure: the order targets the province, not the road under the art.
        await page.evaluate(()=>{choose('u1');el('cmdmove').click()});
        const figure=await page.locator('[data-u=u0]').first().boundingBox();
        await page.mouse.click(figure.x+figure.width/2,figure.y+figure.height/2);
        assert.equal(await page.evaluate(()=>pinnedDestination),13);
        await page.locator('#commitMove').click();
        await arrive();
        assert.deepEqual(await stackAt(),[{id:'u0',size:2,order:false,badge:'2'}]);
        // 2. A group order from two directions joins the same stack on arrival.
        await page.evaluate(()=>{setArmySelection(state.units.filter(u=>['u2','u3'].includes(u.id)));render();el('cmdmove').click()});
        const site=await page.evaluate(()=>citySites[13]);
        await clickMap(page,site.x,site.y);
        assert.equal(await page.evaluate(()=>pinnedDestination),13);
        await page.locator('#commitMove').click();
        await arrive();
        assert.deepEqual(await stackAt(),[{id:'u0',size:4,order:false,badge:'4'}]);
        const members=await page.evaluate(()=>roster(state.units.find(u=>u.id==='u0')).map(p=>p.name).sort());
        assert.deepEqual(members,['Breakwater Infantry','Eastmere Infantry','Marsh Infantry','Vale Infantry']);
        // 3. A formation passing through keeps its order and does not merge.
        const passing=await page.evaluate(()=>{
            const u={...structuredClone(state.units.find(u=>u.id==='u0')),id:'pass',pos:12,roster:undefined,members:undefined,name:'Pass Infantry',hp:80,maxHp:80,type:'infantry'};
            delete u.roster;delete u.members;state.units.push(u);
            navigate(state,u,24);const via=[state.orders.pass.to,...(u.trip||[]).map(l=>l.b)];
            let t=state.time;while(u.pos!==13)tick(state,t+=100);
            const atJunction={order:!!state.orders.pass,stack:roster(state.units.find(v=>v.id==='u0')).length};
            while(u.pos!==24||state.orders.pass)tick(state,t+=200);
            return {via,atJunction,end:u.pos};
        });
        assert.deepEqual(passing,{via:[13,24],atJunction:{order:true,stack:4},end:24});
        // 4. The stack is selected and moved as one, and comes back intact after save and reload.
        await page.evaluate(()=>{render();choose('u0')});
        assert.equal(await page.locator('#selectionTitle').textContent(),'Breakwater Infantry');
        assert.deepEqual(await page.locator('.unit-card').allTextContents(),['Infantry×4']);
        await page.evaluate(()=>{sync();saveCampaign()});
        await page.reload();
        await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});
        await page.evaluate(()=>resetSession(savedCampaign()));
        assert.deepEqual(await stackAt(),[{id:'u0',size:4,order:false,badge:'4'}]);
        const moved=await page.evaluate(()=>{choose('u0');const ok=navigate(state,state.units.find(u=>u.id==='u0'),12);
            return {ok,movers:state.units.filter(u=>state.orders[u.id]).map(u=>[u.id,roster(u).length])}});
        assert.deepEqual(moved,{ok:true,movers:[['u0',4]]});
    });
});

test('turret tiers research Light, Medium then Heavy, each needing its hull, and older saves keep their turrets', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            state.stocks[0]=stockRecord([9999,9999,9999,9999,9999,9999,9999]);
            state.time=7*TRAVEL;   // Day 8: every turret tier is open
            const lab=state.labs[0],block=k=>researchBlock(state,0,k),o={};
            o.start=[block('mediumTurret'),block('heavyTurret')];
            lab.known.push('light','lightTurret','standard');o.noHull=block('mediumTurret');
            lab.known.push('medium');o.medium=block('mediumTurret');
            lab.known.push('mediumTurret');o.heavyNoHull=block('heavyTurret');
            lab.known.push('heavy');o.heavy=block('heavyTurret');
            o.fits=['light','wheeled','medium','heavy'].map(b=>turretOptions(b).includes('mediumTurret'));
            const tank=blueprint(state,0,'Mid','medium','standard','none','none','none','mediumTurret');
            o.design=tank&&[tank.turret,tank.gun,tank.maxHp];
            const old={known:['light','medium','heavy','heavyTurret','cannon'],jobs:[null,null],designs:[]};
            o.old=['lightTurret','mediumTurret','heavyTurret'].map(k=>componentUnlocked(old,k));
            o.lines={mediumTurret:prerequisites('mediumTurret'),heavyTurret:prerequisites('heavyTurret'),supportTurret:prerequisites('supportTurret')};
            return o;
        });
        assert.deepEqual(r.start,['Requires Light turret and Medium Tank Chassis.','Requires Medium turret and Heavy Tank Chassis.']);
        assert.equal(r.noHull,'Requires Medium Tank Chassis.');
        assert.equal(r.medium,'');
        assert.equal(r.heavyNoHull,'Requires Heavy Tank Chassis.');
        assert.equal(r.heavy,'');
        assert.deepEqual(r.fits,[false,false,true,true]);
        assert.deepEqual(r.design,['mediumTurret','standard',157]);
        assert.deepEqual(r.old,[true,true,true]);
        assert.deepEqual(r.lines,{mediumTurret:['lightTurret','medium'],heavyTurret:['mediumTurret','heavy'],supportTurret:['carrierModule']});
        await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();el('research').click()});
        await page.locator('#researchTabs button',{hasText:'Armoured'}).click();
        assert.equal(await page.locator('.tech-requirement-link').count(),2);
        await page.locator('[data-tech=heavyTurret]').click();
        assert.equal(await page.locator('#techPrerequisite').textContent(),'Medium turret and Heavy Tank Chassis');
    });
});

test('the Lynx and Marten hulls research in either order and unlock their bare vehicles; older saves keep theirs', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            const o={},block=k=>researchBlock(state,0,k);
            const lab=state.labs[0];
            o.fresh=[block('scoutChassis'),block('wheeled'),block('supportTurret')];
            state.time=2*TRAVEL;   // Day 3, when the Marten's turret opens
            o.afterLight=[block('scoutChassis'),block('wheeled'),block('supportTurret')];
            // Eight-wheel branch first: the Marten opens without any Lynx research.
            // The chassis alone opens the two hull modules; the carrier module then unlocks the bare Marten.
            o.modules=[block('carrierModule'),block('gunHull')];
            lab.known.push('wheeled');addHullClasses(state);
            o.chassisOnly=lab.designs.length;
            lab.known.push('carrierModule');addHullClasses(state);
            o.carrierFirst=[block('scoutChassis'),block('supportTurret'),lab.designs.map(d=>[d.name,d.base,d.gun])];
            o.classes=[!!blueprint(state,0,'Marten A','carrier','none','none'),!!blueprint(state,0,'Lynx A','scout','none','none')];
            lab.known.push('scoutChassis');addHullClasses(state);
            o.both=[!!blueprint(state,0,'Lynx A','scout','crewGun','none'),lab.designs.map(d=>d.name)];
            o.parents={scoutChassis:prerequisites('scoutChassis'),wheeled:prerequisites('wheeled'),supportTurret:prerequisites('supportTurret')};
            // Heavy tank weapons stay on tanks; the Lynx takes only a roof gun.
            o.guns=[fittingOptions('scout')[0],fittingOptions('carrier')[0],turretOptions('scout'),turretOptions('carrier')];
            o.noCannon=[blueprint(state,0,'X','carrier','standard','none'),blueprint(state,0,'Y','scout','supportTurret','none')];
            // An older save researched the vehicle itself after its chassis.
            const old={known:['light','scout','carrier'],jobs:[null,null],designs:[]};
            o.old=['scoutChassis','wheeled','carrierModule','supportTurret'].map(k=>componentUnlocked(old,k));
            o.models=[techModel('scoutChassis'),techModel('wheeled'),techModel('supportTurret')].map(m=>[m.type,m.gun]);
            return o;
        });
        // Day 1: both starter hulls are open without any other research; the turret waits for Day 3 and its hull.
        assert.deepEqual(r.fresh,['','','Available Day 3. Requires Carrier module.']);
        assert.deepEqual(r.afterLight,['','','Requires Carrier module.']);
        assert.deepEqual(r.modules,['Requires 8x8 Wheeled Chassis.','Requires 8x8 Wheeled Chassis.']);
        assert.equal(r.chassisOnly,0);
        assert.deepEqual(r.carrierFirst,['','',[['Marten Carrier','carrier','none']]]);
        assert.deepEqual(r.classes,[true,false]);
        assert.deepEqual(r.both,[true,['Marten Carrier','Lynx Scout']]);
        assert.deepEqual(r.parents,{scoutChassis:[],wheeled:[],supportTurret:['carrierModule']});
        assert.deepEqual(r.guns,[['none','crewGun'],['none','crewGun','supportTurret'],['none'],['none']]);
        assert.deepEqual(r.noCannon,[null,null]);
        assert.deepEqual(r.old,[true,true,true,false]);
        // The 8x8 card shows the lower chassis (gun hull, empty ring), not the Marten.
        assert.deepEqual(r.models,[['scout','none'],['tank','none'],['carrier','supportTurret']]);
        // The tree draws each hull on its own branch, with the turret under the Marten.
        await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();el('research').click()});
        await page.locator('#researchTabs button',{hasText:'Armoured'}).click();
        const cards=await page.evaluate(()=>Object.fromEntries(['scoutChassis','wheeled','carrierModule','gunHull','supportTurret','scout','carrier'].map(k=>{
            const c=document.querySelector('[data-tech='+k+']');return [k,c&&[parseFloat(c.style.left),parseFloat(c.style.top)]]})));
        assert.equal(cards.scout,null);assert.equal(cards.carrier,null);
        // The chassis leads to its two modules; the support turret follows the carrier module on its row.
        assert.ok(cards.carrierModule[0]>cards.wheeled[0]&&cards.gunHull[0]>cards.wheeled[0]);
        assert.equal(cards.supportTurret[1],cards.carrierModule[1]);assert.ok(cards.supportTurret[0]>cards.carrierModule[0]);
        assert.notEqual(cards.scoutChassis[1],cards.wheeled[1]);
        assert.equal(cards.scoutChassis[0],cards.wheeled[0]);
    });
});

test('the Lynx and Marten are produced bare and fitted; costs, stats and fittings match the preview and survive a reload', async () => {
    await campaign(async page => {
        await upgradeFixture(page);
        const p=await page.evaluate(()=>{
            const p=capitals[0];state.sites[p].factory=1;state.nextDay=Infinity;
            Object.assign(state.stocks[0],{money:5000,steel:5000,fuel:5000,supplies:5000,food:5000,equipment:5000,recruits:5000});
            state.labs[0].known.push('light','armor','engine');render();return p;
        });
        await skipToDay(page,2);
        await page.locator('#research').click();
        for(const key of ['scoutChassis','wheeled','carrierModule','supportTurret'])await learn(page,'Armoured',key);
        assert.deepEqual(await page.evaluate(()=>state.labs[0].designs.map(d=>[d.name,d.gun])),[['Lynx Scout','none'],['Marten Carrier','none']]);
        // The Lynx has two mount points: a roof gun and one more fitting.
        await design(page,{name:'Lynx MG',base:'scout',gun:'crewGun',engine:'engine'});
        assert.match(await text(page,'designCapacity'),/2 of 2/);
        await openPartSlot(page,'armor');
        assert.equal(await page.locator('[data-part=armor] .part-status').textContent(),'Over capacity');
        const quote=async()=>({cost:(await text(page,'designCost')).replace(/ per unit$/,''),time:(await text(page,'designFacility')).split(' production')[0],
            pic:await page.locator('#designPic').getAttribute('src')});
        const lynxQuote=await quote();
        await page.locator('#newClass').click();
        await pickPart(page,'base','wheeled');
        await openPartSlot(page,'module');
        assert.deepEqual(await page.locator('#partChoices [data-part]').evaluateAll(n=>n.map(b=>b.dataset.part)),['carrierModule','gunHull']);
        await page.locator('[data-part=carrierModule]').click();
        await openPartSlot(page,'gun');
        assert.deepEqual(await page.locator('#partChoices [data-part]').evaluateAll(n=>n.map(b=>b.dataset.part)),['none','crewGun','supportTurret']);
        await page.locator('[data-part=supportTurret]').focus();
        assert.match(await text(page,'designCompare'),/HP 125 → 133/);
        await design(page,{name:'Marten IFV',base:'carrier',gun:'supportTurret',armor:'armor'});
        assert.match(await text(page,'designCapacity'),/2 of 3/);
        const martenQuote=await quote();
        await page.locator('#exitLab').click();
        await page.evaluate(p=>inspect(p),p);
        await page.locator('#cmdProduce').click();
        const factory=page.locator('#management-factory');
        assert.deepEqual(await factory.locator('.work-row h3').allTextContents(),['Lynx Scout','Marten Carrier','Lynx MG','Marten IFV']);
        for(const [name,q] of [['Lynx MG',lynxQuote],['Marten IFV',martenQuote]]){
            const row=factory.locator('.work-row').filter({has:page.locator('h3',{hasText:new RegExp('^'+name+'$')})});
            assert.equal(await row.locator('.work-price').textContent(),q.cost);
        }
        for(const name of ['Lynx Scout','Marten Carrier','Lynx MG','Marten IFV']){
            await page.getByRole('button',{name:'Produce '+name,exact:true}).click();
            await page.evaluate(p=>{tick(state,state.sites[p].job.end);render()},p);
        }
        const built=()=>page.evaluate(()=>state.assets.map(u=>{
            const d=state.labs[0].designs.find(x=>x.name===u.name);
            const sprite=document.querySelector('[data-asset="'+u.id+'"] image').getAttribute('href');
            return [u.name,u.type,u.gun,u.armor,u.engine,u.maxHp,u.attack,u.speed,
                ['gun','armor','engine','maxHp','attack','speed','capacity','load'].every(k=>u[k]===d[k]),
                sprite===modelImage({...d,side:0},assetHeading(u),0,undefined,mapRaster(u,figureLayout([u])[0].figureSize)),vehicleWeapon(u)?.attack??0,
                JSON.stringify(workQuote(state,capitals[0],u.type,d))];
        }));
        const before=await built();
        assert.deepEqual(before.map(r=>r.slice(0,11)),[
            ['Lynx Scout','scout','none','none','none',85,0,1,true,true,0],
            ['Marten Carrier','carrier','none','none','none',125,0,1,true,true,0],
            ['Lynx MG','scout','crewGun','none','engine',85,5,1.22,true,true,5],
            ['Marten IFV','carrier','supportTurret','armor','none',157,8,.83,true,true,8]]);
        // The fitted sprites differ from the bare ones, so the roof gun and turret show on the map.
        const sprites=await page.evaluate(()=>state.assets.map(u=>document.querySelector('[data-asset="'+u.id+'"] image').getAttribute('href')));
        assert.equal(new Set(sprites).size,4);
        // Times and prices in the queue match the class preview.
        const shown=seconds=>page.evaluate(seconds=>duration(seconds*1000),seconds);
        assert.equal(await shown(JSON.parse(before[2][11]).seconds),lynxQuote.time);
        assert.equal(await shown(JSON.parse(before[3][11]).seconds),martenQuote.time);
        await page.evaluate(()=>{resetSession(parseCampaign(serializeCampaign(state)));render()});
        assert.deepEqual(await built(),before);
        assert.equal(await page.evaluate(()=>state.labs[0].designs.length),4);
    });
});

test('the game day schedule: every project has a day, no prerequisite opens later than its dependent, Day 1 offers only the starter hulls', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            const keys=Object.keys(projects);
            // Strictly earlier, so the tree's lines run left to right across the Day columns.
            const late=keys.flatMap(k=>prerequisites(k).filter(p=>projects[p]&&researchDay(p)>=researchDay(k)).map(p=>p+' >= '+k));
            // Day 1 across every tab, for the player and the AI.
            const day1=[0,1].map(side=>keys.filter(k=>campaignAllows(k)&&!researchBlock(state,side,k,false)).sort());
            return {unscheduled:keys.filter(k=>!(k in researchDays)),late,day1,
                blocked:[researchBlock(state,0,'smg',false),researchBlock(state,0,'gun',false),researchBlock(state,0,'standard',false)],
                started:beginResearch(state,0,'smg'),clock:el('day').textContent};
        });
        assert.deepEqual(r.unscheduled,[]);
        assert.deepEqual(r.late,[]);
        assert.deepEqual(r.day1,[['light','scoutChassis','wheeled'],['light','scoutChassis','wheeled']]);
        assert.deepEqual(r.blocked,['Available Day 2.','Available Day 2.','Available Day 3. Requires Light turret.']);
        assert.equal(r.started,false);
        assert.match(r.clock,/^Day 1 · \d\d:\d\d$/);   // a game day passes in 20 real s, so page load already shows
    });
});

test('at midnight the open research tree unlocks a Day 2 fitting, which fits only after its research finishes', async () => {
    await campaign(async page => {
        // Hold the fake clock so real time does not run on past 23:59 before the check.
        await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
        await page.evaluate(()=>{
            sync();state.nextAI=Infinity;state.labs[0].known.push('light');
            Object.assign(state.stocks[0],{money:900,steel:600,fuel:500,supplies:600});
            state.time=simMsForGame(86340000);render();   // Day 1 · 23:59
        });
        assert.equal(await text(page,'day'),'Day 1 · 23:59');
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Armoured'}).click();
        const pane=page.locator('#research-armoured');
        const today=async()=>[await pane.locator('.tech-today-day').textContent(),await pane.locator('.tech-day.today').textContent()];
        assert.deepEqual(await today(),['Day 1','Day 1']);
        const card=page.locator('[data-tech=lightTurret]');
        await card.click();
        assert.equal(await card.locator('.tech-state').textContent(),'Available Day 2');
        assert.equal(await card.getAttribute('data-stage'),'Scheduled');
        assert.equal(await text(page,'techLock'),'Available Day 2.');
        assert.equal(await text(page,'techDay'),'Day 2');
        await page.locator('[data-tech=standard]').click();
        assert.equal(await text(page,'techLock'),'Available Day 3. Requires Light turret.');
        await card.click();
        // At Fast a game minute passes in about 7 real ms; the tree stays open through midnight.
        await page.locator('#gameSpeed').selectOption('8640',{force:true});
        await page.clock.runFor(40);
        assert.match(await text(page,'day'),/^Day 2 · 00:0\d$/);
        assert.deepEqual(await today(),['Day 2','Day 2']);
        assert.equal(await card.locator('.tech-state').textContent(),'Available');
        assert.equal(await page.locator('#techLock').isHidden(),true);
        const fits=()=>page.evaluate(()=>!!blueprint(state,0,'T1','light','none','none','none','none','lightTurret'));
        assert.equal(await fits(),false);
        await page.locator('#startTech').click();
        assert.equal(await card.locator('.tech-state').textContent(),'Researching');
        await passSim(page,await page.evaluate(()=>projects.lightTurret[1]*1000/2));
        assert.equal(await fits(),false);
        assert.match(await page.evaluate(()=>partBlock('turret','lightTurret',{...newClassDraft('light'),turret:'lightTurret'})),/Research Light turret/);
        await passSim(page,await page.evaluate(()=>projects.lightTurret[1]*1000/2+50));
        assert.equal(await card.locator('.tech-state').textContent(),'Complete');
        assert.equal(await fits(),true);
    });
});

test('2.5 real seconds at Fast are 6 game hours and match 5 real seconds at Normal', async () => {
    const run=async(speed,realMs)=>{
        let result;
        await campaign(async page=>{
            // Stop the fake clock flowing on its own, then start both orders at a settled baseline.
            await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
            await page.evaluate(()=>{
                sync();window.base=state.time;
                state.nextAI=Infinity;
                const foot=state.units.find(u=>!u.side&&u.type==='infantry');
                const r=routeList.find(r=>r.a===foot.pos||r.b===foot.pos);
                dispatch(state,foot,r.a===foot.pos?r.b:r.a);
                const p=capitals[0];state.sites[p].barracks=1;
                Object.assign(state.stocks[0],{money:900,steel:600,fuel:500,supplies:600,food:500,equipment:500,recruits:500});
                startWork(state,p,'infantry',0);
                window.marcher=foot.id;render();
            });
            if(speed!==4320)await page.locator('#gameSpeed').selectOption(String(speed),{force:true});
            // Large jumps in chunks, so the refresh loop runs throughout as it does in play.
            for(let left=realMs;left>0;left-=60000)await page.clock.fastForward(Math.min(60000,left));
            result=await page.evaluate(()=>{
                sync();refresh();
                const u=state.units.find(v=>v.id===window.marcher),pose=unitPose(state,u),job=state.sites[capitals[0]].job;
                return {clock:el('day').textContent,game:gameMs(state.time-window.base),base:window.base,x:pose.x,y:pose.y,job:workProgress(job)};
            });
        });
        return result;
    };
    const sixHours=6*3600000,fast=await run(8640,2500),slow=await run(4320,5000);
    // The exact elapsed game time is checked below; the clock text also carries the time the page took to load.
    assert.match(fast.clock,/^Day 1 · \d\d:\d\d$/);
    assert.match(slow.clock,/^Day 1 · \d\d:\d\d$/);
    assert.ok(Math.abs(fast.game-sixHours)<=1&&Math.abs(slow.game-sixHours)<=1,JSON.stringify([fast.game,slow.game]));
    // Both orders started at each run's baseline, so the same game time gives the same march position and job progress.
    for(const key of ['x','y','job'])assert.ok(Math.abs(fast[key]-slow[key])<1e-6,key+' '+fast[key]+' vs '+slow[key]);
    assert.ok(fast.job>0);
});

test('a march and a production order keep their progress through speed changes, pause, save and reload', async () => {
    await campaign(async page => {
        const start=await page.evaluate(()=>{
            state.nextAI=Infinity;
            const foot=state.units.find(u=>!u.side&&u.type==='infantry');
            const r=routeList.find(r=>r.a===foot.pos||r.b===foot.pos);
            dispatch(state,foot,r.a===foot.pos?r.b:r.a);
            const p=capitals[0];state.sites[p].barracks=1;
            Object.assign(state.stocks[0],{money:900,steel:600,fuel:500,supplies:600,food:500,equipment:500,recruits:500});
            startWork(state,p,'infantry',0);
            window.marcher=foot.id;render();
            const job=state.sites[p].job,order=state.orders[foot.id];
            return {p,jobEnd:job.end,jobStart:job.start,paid:job.paid,hours:gameMs(job.end-job.start)/3600000};
        });
        await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
        await page.evaluate(start=>{sync();const job=state.sites[start].job;job.end+=state.time-job.start;job.start=state.time},start.p);
        // Infantry training is 14.4 game hours: halfway at Normal (4320 game ms per real ms) is 6 real seconds.
        assert.equal(start.hours,14.4);
        const progress=()=>page.evaluate(p=>{sync();refresh();return {time:state.time,job:state.sites[p].job&&workProgress(state.sites[p].job),
            order:state.orders[window.marcher]?.end,clock:el('day').textContent}},start.p);
        const quarter=start.hours*3600000/4;
        await page.clock.fastForward(Math.round(2*quarter/4320));
        const half=await progress();
        assert.ok(Math.abs(half.job-.5)<.001,String(half.job));
        // At Fast the next quarter takes half as long again.
        await page.locator('#gameSpeed').selectOption('8640',{force:true});
        await page.clock.fastForward(Math.round(quarter/8640));
        const threeQuarters=await progress();
        assert.ok(Math.abs(threeQuarters.job-.75)<.001,String(threeQuarters.job));
        assert.ok(threeQuarters.order>threeQuarters.time);
        // Pause freezes the clock while the interface keeps working.
        await page.locator('#pause').click();
        await page.clock.fastForward(3600000);await page.clock.runFor(150);
        const paused=await progress();
        assert.equal(paused.time,threeQuarters.time);
        assert.match(paused.clock,/Paused$/);
        await page.locator('#research').click();
        assert.ok(await page.locator('#lab').isVisible());
        await page.locator('#exitLab').click();
        // Save, disturb, load: the clock, speed, pause state, order and job all return.
        await page.evaluate(()=>{sync();saveCampaign()});
        await page.evaluate(()=>{state.time=0;gameSpeed=4320;el('gameSpeed').value='4320';paused=false});
        await page.evaluate(()=>resetSession(savedCampaign()));
        const loaded=await page.evaluate(p=>({time:state.time,speed:gameSpeed,select:el('gameSpeed').value,paused,
            job:workProgress(state.sites[p].job),paid:state.sites[p].job.paid,order:state.orders[window.marcher]?.end}),start.p);
        assert.deepEqual(loaded,{time:threeQuarters.time,speed:8640,select:'8640',paused:true,job:threeQuarters.job,paid:start.paid,order:threeQuarters.order});
        await page.locator('#pause').click();
        await page.clock.fastForward(Math.round(quarter/8640)+1000);await page.clock.runFor(150);
        const done=await page.evaluate(p=>({job:state.sites[p].job,trained:state.units.filter(u=>!u.side).length}),start.p);
        assert.equal(done.job,null);
        assert.equal(done.trained,5);
    });
});


test('every game speed advances the clock, a march, construction, production and research by speed × real time', async () => {
    await campaign(async page => {
        await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
        const ids=await page.evaluate(()=>{
            sync();state.nextAI=Infinity;
            Object.assign(state.stocks[0],{money:5000,steel:5000,fuel:5000,supplies:5000,food:5000,equipment:5000,recruits:5000});
            const foot=state.units.find(u=>!u.side&&u.type==='infantry');
            const r=routeList.find(r=>r.a===foot.pos||r.b===foot.pos);
            dispatch(state,foot,r.a===foot.pos?r.b:r.a);
            const make=capitals[0];state.sites[make].barracks=1;startWork(state,make,'infantry',0);
            // Construction runs in a second friendly city at the same time.
            const build=Object.keys(cityNames).map(Number).find(p=>p!==make&&state.owners[p]!==1&&!state.sites[p].barracks);
            state.owners[build]=0;startWork(state,build,'barracks',0);
            beginResearch(state,0,'light');
            render();
            return {foot:foot.id,make,build};
        });
        const snap=()=>page.evaluate(({foot,make,build})=>{
            const order=state.orders[foot],research=state.labs[0].jobs[0];
            return {time:state.time,game:gameMs(state.time),march:fraction(state,order),order:{...order},
                build:workProgress(state.sites[build].job),make:workProgress(state.sites[make].job),
                research:(state.time-research.start)/(research.end-research.start),
                speed:gameSpeed,select:el('gameSpeed').value,shown:el('gameSpeed').selectedOptions[0].textContent,clock:el('day').textContent};
        },ids);
        const jobs=await page.evaluate(({make,build})=>({build:state.sites[build].job.seconds*1000,make:state.sites[make].job.seconds*1000,
            research:projects.light[1]*1000}),ids);
        const first=await snap(),scale=await page.evaluate(()=>GAME_MS_PER_SIM_MS);
        // Each speed is game ms per real ms. Two real seconds: 1h 12m of game time at Slow, 4h 48m at Fast.
        const real=2000,labels={2160:'Slow',4320:'Normal',8640:'Fast'};
        let game=0;
        for(const speed of [2160,4320,8640]){
            await page.locator('#gameSpeed').selectOption(String(speed));
            const a=await snap();
            const expectedMarch=await page.evaluate(([time,order,ms])=>fraction({time:time+simMsForGame(ms)},order),[a.time,a.order,real*speed]);
            await page.clock.fastForward(real);
            await page.evaluate(()=>{sync();refresh()});
            const b=await snap();
            assert.ok(Math.abs(b.game-a.game-real*speed)<=2,speed+' advanced '+(b.game-a.game)+' game ms');
            assert.deepEqual([b.speed,b.select],[speed,String(speed)]);
            assert.match(b.shown,new RegExp('^'+labels[speed]+' · day in '+86400/speed+' s$'));
            const step=real*speed/scale;
            assert.ok(Math.abs(b.march-expectedMarch)<1e-9&&b.march>a.march,'march at '+speed+'x');
            for(const key of ['build','make','research'])
                assert.ok(Math.abs(b[key]-a[key]-step/jobs[key])<1e-6,key+' at '+speed+'x: '+(b[key]-a[key])+' vs '+step/jobs[key]);
            game+=real*speed;
        }
        // Every switch kept the progress already earned: the totals are the sum of the three stretches.
        const last=await snap();
        assert.ok(Math.abs(last.game-first.game-game)<=10);
        assert.equal(game,(2160+4320+8640)*real);
        assert.match(last.clock,/^Day 1 · \d\d:\d\d$/);
        for(const key of ['build','make','research'])assert.ok(Math.abs(last[key]-first[key]-game/scale/jobs[key])<1e-6,key);

        // A choice made while paused is kept and takes effect on resume.
        await page.locator('#pause').click();
        await page.locator('#gameSpeed').selectOption('2160');
        const held=await snap();
        await page.clock.fastForward(real);await page.evaluate(()=>{sync();refresh()});
        const still=await snap();
        assert.equal(still.time,held.time);
        assert.deepEqual([still.select,still.speed],['2160',2160]);
        assert.match(still.clock,/Paused$/);
        await page.locator('#pause').click();
        await page.clock.fastForward(real);await page.evaluate(()=>{sync();refresh()});
        const resumed=await snap();
        assert.ok(Math.abs(resumed.game-still.game-real*2160)<=2);
    });
});

test('the speed selector never shows a stale choice after the browser restores the page', async () => {
    await campaign(async page => {
        await page.locator('#gameSpeed').selectOption('8640');
        await page.goto('about:blank');
        await page.goBack();
        await page.clock.runFor(300);
        assert.deepEqual(await page.evaluate(()=>[gameSpeed,el('gameSpeed').value]),[4320,'4320']);
        // Even if a stale value is forced in without an input event, the next refresh shows the speed in effect.
        await page.evaluate(()=>{el('gameSpeed').value='2160'});
        await page.clock.runFor(300);
        assert.equal(await page.locator('#gameSpeed').inputValue(),'4320');
    });
});

test('the map HUD keeps only Restart at the bottom, zooms with the wheel and leaves saves alone', async () => {
    await campaign(async page => {
        for(const id of ['log','queue','saveGame','loadGame','zoomIn','zoomOut','zoomReset'])
            assert.equal(await page.locator('#'+id).count(),0,id);
        assert.equal(await page.locator('nav.camera, footer details').count(),0);
        assert.deepEqual(await page.locator('footer button').allTextContents(),['↻ Restart']);
        assert.equal(await page.getByText(/Dispatches|Movements/).count(),0);
        // Real wheel events over the map still zoom in and back out.
        const width=async()=>Number((await page.locator('#map').getAttribute('viewBox')).split(' ')[2]);
        const home=await width();
        await page.mouse.move(700,500);
        await page.mouse.wheel(0,-100);await page.mouse.wheel(0,-100);
        assert.ok(await width()<home*.8);
        for(let i=0;i<6;i++)await page.mouse.wheel(0,100);
        assert.ok(Math.abs(await width()-home)<1e-6);
        // A save already in browser storage is neither changed nor removed, and still loads with its orders.
        const saved=await page.evaluate(()=>{
            const foot=state.units.find(u=>!u.side&&u.type==='infantry');
            const r=routeList.find(r=>r.a===foot.pos||r.b===foot.pos);
            dispatch(state,foot,r.a===foot.pos?r.b:r.a);sync();saveCampaign();
            return {text:localStorage.getItem(SAVE_KEY),id:foot.id};
        });
        await page.reload();
        await page.clock.runFor(300);
        await page.locator('#restart').click();
        const after=await page.evaluate(id=>{
            const text=localStorage.getItem(SAVE_KEY),loaded=savedCampaign();
            return {text,order:!!loaded.orders[id]};
        },saved.id);
        assert.equal(after.text,saved.text);
        assert.equal(after.order,true);
    });
});

test('the research tree places every card under its unlock-day column and keeps the day header aligned while scrolling', async () => {
    await campaign(async page => {
        await page.locator('#research').click();
        const last=await page.evaluate(()=>Math.max(...Object.keys(projects).filter(campaignAllows).map(researchDay)));
        assert.equal(last,8);
        for(const tab of ['Infantry','Armoured','Artillery']){
            await page.getByRole('tab',{name:tab}).click();
            const pane=page.locator('.tech-scroll:visible');
            assert.deepEqual(await pane.locator('.tech-day').allTextContents(),Array.from({length:last},(_,i)=>'Day '+(i+1)));
            const check=()=>pane.evaluate(pane=>{
                const bad=[],labels=new Map([...pane.querySelectorAll('.tech-day')].map(n=>[Number(n.dataset.day),n.getBoundingClientRect()]));
                for(const card of pane.querySelectorAll('.tech-card')){
                    const key=card.dataset.tech,day=researchDay(key),r=card.getBoundingClientRect(),label=labels.get(day);
                    const mid=(r.left+r.right)/2,status=card.querySelector('.tech-state').textContent;
                    const block=projects[key]?researchBlock(state,0,key,false):'';
                    // The column, the card text and the eligibility check read the same day.
                    if(mid<label.left||mid>label.right)bad.push(key+' is not under Day '+day);
                    if(day>1&&status!=='Available Day '+day)bad.push(key+' says '+status);
                    if(day>1&&!block.startsWith('Available Day '+day+'.'))bad.push(key+' blocks with '+block);
                }
                return bad;
            });
            assert.deepEqual(await check(),[]);
            // Scrolled right and down, the labels still sit over their columns and the header stays at the top.
            await pane.evaluate(n=>{n.scrollLeft=n.scrollWidth;n.scrollTop=n.scrollHeight});
            assert.deepEqual(await check(),[]);
            assert.ok(await pane.evaluate(n=>Math.abs(n.querySelector('.tech-days').getBoundingClientRect().top-n.getBoundingClientRect().top)<1));
            assert.equal(await pane.locator('.tech-today-day').textContent(),'Day 1');
        }
        // Starter hulls open on Day 1; the strongest hull and its gun come last.
        assert.deepEqual(await page.evaluate(()=>['light','scoutChassis','wheeled','heavy','heavyTurret','cannon'].map(researchDay)),[1,1,1,6,7,8]);
    });
});

// Numbers equal to a relative 1e-6 (the two runs reach the same game time in different step sizes), all else exact.
function stateDifferences(a,b,path='',out=[]){
    if(typeof a==='number'&&typeof b==='number'){
        if(Math.abs(a-b)>1e-6*Math.max(1,Math.abs(a),Math.abs(b)))out.push(path+': '+a+' vs '+b);
    }else if(a&&b&&typeof a==='object'&&typeof b==='object'){
        for(const key of new Set([...Object.keys(a),...Object.keys(b)]))stateDifferences(a[key],b[key],path+'.'+key,out);
    }else if(a!==b)out.push(path+': '+JSON.stringify(a)+' vs '+JSON.stringify(b));
    return out;
}
test('switching Normal to Fast on the HUD mid-march speeds up every timed system: half a real second at Fast equals one at Normal', async () => {
    // Both runs start from the same state, march through the Move order, and differ only in the selector.
    const run=async switched=>{
        let result;
        await campaign(async page=>{
            await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
            const point=await page.evaluate(()=>{
                // Both runs start from a fresh state at exactly 00:00, whatever the page load took (and earned).
                sync();state=fresh();state.nextAI=Infinity;
                Object.assign(state.stocks[0],{money:5000,steel:5000,fuel:5000,supplies:5000,food:5000,equipment:5000,recruits:5000});
                const make=capitals[0];state.sites[make].barracks=1;startWork(state,make,'infantry',0);
                const build=Object.keys(cityNames).map(Number).find(p=>p!==make&&state.owners[p]!==1&&!state.sites[p].barracks);
                state.owners[build]=0;startWork(state,build,'barracks',0);
                beginResearch(state,0,'light');
                const u=state.units.find(v=>v.id==='u0'),route=routeList.find(r=>r.a===u.pos||r.b===u.pos);
                window.speedCase={make,build,start:u.pos};
                render();
                return sampleRoute(route,u.pos,.9);
            });
            await ground(page,'u0').click();
            await page.locator('#cmdmove').click();
            await clickMap(page,point.x,point.y);
            await page.locator('#commitMove').click();
            const forward=async realMs=>{
                for(let left=realMs;left>0;left-=60000)await page.clock.fastForward(Math.min(60000,left));
                await page.evaluate(()=>{sync();refresh()});
            };
            // About one game hour at Normal (4320 game ms per real ms): the stack is partway along the road.
            await forward(833);
            await page.evaluate(()=>{
                const c=window.speedCase,time=state.time,later=ms=>time+simMsForGame(ms);
                // Combat: a stack in close combat fires its next volley 2 game minutes from now.
                const guard=state.units.find(u=>!u.side&&u.id!=='u0'&&!state.orders[u.id]),foe=state.units.find(u=>u.side);
                foe.pos=guard.pos;const fight=startFight(state,{province:guard.pos,label:names[guard.pos]});
                joinFight(state,guard,fight);joinFight(state,foe,fight);fight.next=later(120000);
                // Capture: a second stack reaches a neutral province 3 game minutes from now.
                const taker=state.units.find(u=>!u.side&&u!==guard&&u.id!=='u0'&&!state.orders[u.id]);
                const target=routeList.map(r=>r.a===taker.pos?r.b:r.b===taker.pos?r.a:null)
                    .find(p=>p!=null&&!state.units.some(v=>v.pos===p)&&!state.sites[p]?.job);
                state.owners[target]=2;dispatch(state,taker,target);
                const o=state.orders[taker.id],shift=o.end-later(180000);o.start-=shift;o.end-=shift;
                // AI: the opponent acts one game minute from now.
                state.nextAI=later(60000);
                Object.assign(c,{guard:guard.id,foe:foe.id,taker:taker.id,target});
            });
            if(switched){
                // The real top-right selector, with no new order issued.
                await page.locator('#gameSpeed').selectOption('8640');
                assert.equal(await page.locator('#gameSpeed').inputValue(),'8640');
            }
            const before=await page.evaluate(()=>{
                const c=window.speedCase;
                // Orders started after the switch run at the selected speed too.
                beginResearch(state,0,'scoutChassis');
                const road=state.owners.map((o,p)=>p).filter(p=>state.owners[p]===0&&!state.sites[p]?.job).flatMap(p=>routeList
                    .filter(r=>r.a===p||r.b===p).map(r=>[p,roadKey(r)])).find(([p,key])=>startWork(state,p,'roads',0,null,key));
                Object.assign(c,{road:road[0],roadKey:road[1],roadLevel:state.sites[road[0]].job.roadLevel});
                render();
                return {time:state.time,fraction:fraction(state,state.orders.u0),...groundPosition(state,state.units.find(u=>u.id==='u0')),
                    eta:el('selectionStatus').textContent,
                    stocks:{...state.stocks[0]},foeHp:state.units.find(u=>u.id===c.foe).hp,owner:state.owners[c.target],aiAt:state.nextAI};
            });
            // 72 game minutes either way.
            await forward(switched?500:1000);
            const after=await page.evaluate(()=>{
                const c=window.speedCase,u=state.units.find(v=>v.id==='u0'),o=state.orders.u0;
                const left=job=>gameMs(job.end-state.time),lab=state.labs[0].jobs;
                const marker=document.querySelector('[data-unit-position="u0"]')?.getAttribute('transform');
                const saved=JSON.parse(serializeCampaign(state));
                return {time:state.time,game:gameMs(state.time),fraction:fraction(state,o),...groundPosition(state,u),marker,
                    eta:el('selectionStatus').textContent,arrival:gameMs(o.end-state.time),clock:el('day').textContent,
                    build:left(state.sites[c.build].job),make:left(state.sites[c.make].job),road:left(state.sites[c.road].job),
                    research:lab.map(job=>job&&[job.key,left(job)]),stocks:{...state.stocks[0]},
                    foeHp:state.units.find(v=>v.id===c.foe).hp,owner:state.owners[c.target],aiAt:state.nextAI,state:saved.state};
            });
            result={before,after};
            if(!switched)return;

            // Back to Normal mid-order on the HUD; every order then finishes once, on time, at Normal.
            await page.locator('#gameSpeed').selectOption('4320');
            const ends=await page.evaluate(()=>{
                const c=window.speedCase;
                state.nextAI=Infinity;state.nextDay=Infinity;
                state.fights=[];for(const id of [c.guard,c.foe])delete state.units.find(u=>u.id===id).fight;
                state.units.find(u=>u.id===c.foe).pos=capitals[1];
                const lab=state.labs[0].jobs,job=k=>lab.find(j=>j?.key===k).end;
                return [['march',state.orders.u0.end],['build',state.sites[c.build].job.end],['make',state.sites[c.make].job.end],
                    ['road',state.sites[c.road].job.end],['light',job('light')],['scoutChassis',job('scoutChassis')]]
                    .map(([name,end])=>[name,gameMs(end-state.time)]).sort((a,b)=>a[1]-b[1]);
            });
            const done=()=>page.evaluate(()=>{
                const c=window.speedCase,known=state.labs[0].known,o=state.orders.u0;
                // The march ends held on the road, or in the province when the pinned point is the road's end.
                const u=state.units.find(v=>v.id==='u0');
                return {march:o?.held||!o&&u.pos!==c.start?1:0,build:Number(state.sites[c.build].barracks),make:state.units.filter(u=>!u.side).reduce((n,u)=>n+roster(u).length,0),
                    road:(state.roadLevels[c.roadKey]||0)-c.roadLevel+1,light:known.filter(k=>k==='light').length,
                    scoutChassis:known.filter(k=>k==='scoutChassis').length,status:el('selectionStatus').textContent};
            });
            const first=await done();
            // Real ms at Normal for a span of game ms. One real ms is 72 game seconds, so the margins are ten game minutes,
            // and the target is tracked in real ms so rounding never accumulates.
            const real=game=>Math.round(game/4320),margin=600000;
            let elapsed=0;
            for(const [name,left] of ends){
                // Ten game minutes early it has not finished; ten late it has, exactly once. (Orders that
                // end together, such as a 14h 24m unit and a 14h 24m project started at once, share the check.)
                if(real(left-margin)>elapsed){
                    await forward(real(left-margin)-elapsed);elapsed=real(left-margin);
                    const early=await done();
                    assert.equal(early[name],name==='make'?first.make:0,name+' finished early');
                    if(name==='march')assert.match(early.status,/ · \d+m$/);
                }
                if(real(left+margin)>elapsed){await forward(real(left+margin)-elapsed);elapsed=real(left+margin)}
                const late=await done();
                assert.equal(late[name],name==='make'?first.make+1:1,name+' did not finish once');
                if(name==='march')assert.match(late.status,/^(Holding on the |Ready at )/);
            }
            await forward(20000);   // a game day
            const settled=await done();
            assert.deepEqual([settled.march,settled.build,settled.make,settled.road,settled.light,settled.scoutChassis],[1,1,first.make+1,1,1,1]);
        });
        return result;
    };
    const fast=await run(true),slow=await run(false);
    console.log('MEASURED',JSON.stringify({
        march:{fastDistance:Math.hypot(fast.after.x-fast.before.x,fast.after.y-fast.before.y),slowDistance:Math.hypot(slow.after.x-slow.before.x,slow.after.y-slow.before.y),
            fastFraction:fast.after.fraction-fast.before.fraction,slowFraction:slow.after.fraction-slow.before.fraction,eta:[fast.before.eta,fast.after.eta,slow.after.eta],
            arrivalIn:[fast.after.arrival,slow.after.arrival]},
        remaining:Object.fromEntries(['build','make','road','research'].map(k=>[k,[fast.after[k],slow.after[k]]])),
        gameElapsed:[fast.after.game-Math.round(fast.before.time*4320),slow.after.game-Math.round(slow.before.time*4320)],clock:[fast.after.clock,slow.after.clock],
        foeHp:[fast.before.foeHp,fast.after.foeHp,slow.after.foeHp],owner:[fast.before.owner,fast.after.owner,slow.after.owner],
        money:[fast.before.stocks.money,fast.after.stocks.money,slow.after.stocks.money]}));
    assert.ok(Math.abs((fast.after.time-fast.before.time)-(slow.after.time-slow.before.time))<1e-6);
    assert.ok(fast.after.fraction>fast.before.fraction);
    assert.equal(fast.after.marker,slow.after.marker);
    assert.equal(fast.after.eta,slow.after.eta);
    // The panel ETA counts down the same 72 game minutes in half a real second at Fast as in one at Normal.
    const minutes=text=>{const [,d=0,h=0,m]=text.match(/· (?:(\d+)d )?(?:(\d+)h )?(\d+)m$/);return (+d*24+ +h)*60+ +m};
    assert.equal(minutes(fast.before.eta)-minutes(fast.after.eta),72,fast.before.eta+' → '+fast.after.eta);
    assert.equal(minutes(slow.before.eta)-minutes(slow.after.eta),72);
    assert.notEqual(fast.after.foeHp,fast.before.foeHp,'the volley fired');
    assert.notEqual(fast.after.owner,fast.before.owner,'the province was captured');
    assert.notEqual(fast.after.aiAt,fast.before.aiAt,'the AI acted');
    assert.deepEqual(stateDifferences(fast.after.state,slow.after.state),[]);
});

test('the Cairn is a bare hull until fitted: researched guns or the rocket launcher, produced, fired and kept across a reload', async () => {
    await campaign(async page => {
        const p=await page.evaluate(()=>{
            const p=capitals[0];state.sites[p].works=2;state.nextAI=Infinity;state.nextDay=Infinity;
            Object.assign(state.stocks[0],{money:9000,steel:9000,fuel:9000,supplies:9000,food:9000,equipment:9000,recruits:9000});
            render();return p;
        });
        // The rocket node hangs off the hull alone, beside the guns, under its own Day column.
        const tree=await page.evaluate(()=>({parents:prerequisites('cairnRocket'),days:['trackgun','cairnRocket','cairnMedium','cairnHowitzer','thermobaric','cairnLongHowitzer'].map(researchDay),
            children:childTech('trackgun')}));
        assert.deepEqual(tree.parents,['trackgun']);
        assert.deepEqual(tree.days,[5,6,6,7,7,8]);
        assert.deepEqual([...tree.children].sort(),['cairnHowitzer','cairnLongHowitzer','cairnMedium','cairnRocket']);
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Artillery'}).click();
        const column=await page.locator('.tech-scroll:visible').evaluate(pane=>{
            const card=pane.querySelector('[data-tech=cairnRocket]').getBoundingClientRect(),mid=(card.left+card.right)/2;
            return [...pane.querySelectorAll('.tech-day')].find(n=>{const r=n.getBoundingClientRect();return mid>=r.left&&mid<=r.right}).textContent;
        });
        assert.equal(column,'Day 6');
        // The chassis alone unlocks only the bare platform: no fittings until each weapon is researched.
        await learn(page,'Artillery','trackgun');
        const fittings=()=>page.evaluate(()=>fittingOptions('trackgun')[0].filter(k=>k==='none'||componentUnlocked(state.labs[0],k)));
        assert.deepEqual(await fittings(),['none']);
        const bare=await page.evaluate(()=>{const d=designProfile(state.labs[0],'trackgun','none','none');return [d.attack,d.gunFamily,!!blueprint(state,0,'Bare','trackgun','none','none')]});
        assert.deepEqual(bare,[0,'none',false]);
        await learn(page,'Artillery','cairnRocket');
        assert.deepEqual(await fittings(),['none','cairnRocket']);
        await learn(page,'Artillery','cairnHowitzer');
        assert.deepEqual(await fittings(),['none','cairnHowitzer','cairnRocket']);
        // Fit each weapon in Unit Classes: the preview art, stats and cost follow the chosen weapon.
        await page.getByRole('tab',{name:'Unit Classes'}).click();
        await page.locator('#newClass').click();
        await pickPart(page,'base','trackgun');
        const barePic=await page.locator('#designPic').getAttribute('src');
        const preview=async gun=>{
            await pickPart(page,'gun',gun);
            return {pic:await page.locator('#designPic').getAttribute('src'),facility:await text(page,'designFacility'),
                cost:(await text(page,'designCost')).replace(/ per unit$/,''),range:await text(page,'designRangeText')};
        };
        const rocketView=await preview('cairnRocket'),gunView=await preview('cairnHowitzer');
        assert.equal(new Set([barePic,rocketView.pic,gunView.pic]).size,3);
        assert.notEqual(rocketView.cost,gunView.cost);
        assert.match(rocketView.facility,/fires every 10h 48m/);
        assert.match(gunView.facility,/fires every 4h 30m/);
        assert.notEqual(rocketView.range,gunView.range);
        await design(page,{name:'Cairn Rockets',base:'trackgun',gun:'cairnRocket'});
        await design(page,{name:'Cairn Gun',base:'trackgun',gun:'cairnHowitzer'});
        await page.locator('#exitLab').click();
        // Queue both from the Ordnance Works at the quoted price.
        await page.evaluate(p=>inspect(p),p);
        await page.locator('#cmdProduce').click();
        const works=page.locator('#management-works');
        for(const [name,view] of [['Cairn Rockets',rocketView],['Cairn Gun',gunView]]){
            const row=works.locator('.work-row').filter({has:page.locator('h3',{hasText:new RegExp('^'+name+'$')})});
            assert.equal(await row.locator('.work-price').textContent(),view.cost);
            await page.getByRole('button',{name:'Produce '+name,exact:true}).click();
            await page.evaluate(p=>{tick(state,state.sites[p].job.end);render()},p);
        }
        // Artillery built in one city stacks into one formation, so read each Cairn's own gun from the stack.
        const units=()=>page.evaluate(()=>state.assets.flatMap(u=>artilleryBatteries(u)).filter(g=>g.type==='trackgun')
            .map(g=>[g.name,g.gun,g.gunFamily,g.attack,g.fireInterval]));
        const built=await units();
        assert.deepEqual(built.map(r=>r.slice(0,3)),[['Cairn Rockets','cairnRocket','rocket'],['Cairn Gun','cairnHowitzer','howitzer']]);
        // Each fires its own weapon: the rocket Cairn a six-rocket salvo, the gun Cairn one shell.
        const fire=()=>page.evaluate(()=>{
            const enemy=state.units.find(u=>u.side);
            const out=[];
            for(const u of state.assets.filter(v=>artilleryBatteries(v).some(g=>g.type==='trackgun'))){
                Object.assign(u,{x:enemy.x??groundPosition(state,enemy).x,y:(enemy.y??groundPosition(state,enemy).y)+40});
                const guns=artilleryBatteries(u).filter(g=>g.type==='trackgun');
                // One Cairn at a time: the others in the stack are held reloading.
                for(const gun of guns){
                    for(const other of guns)other.cool=other===gun?0:Infinity;
                    const before=state.battlefield.shells.length;
                    fireArtillery(state,u,[enemy]);
                    const shells=state.battlefield.shells.slice(before);
                    out.push([gun.name,shells.length,[...new Set(shells.map(s=>s.gun))],shells.reduce((n,s)=>n+s.launch.attack,0),gameMs(gun.cool-state.time)]);
                }
            }
            render();return out;
        });
        const shots=await fire();
        assert.deepEqual(shots.map(r=>r.slice(0,3)),[['Cairn Rockets',6,['rocket']],['Cairn Gun',1,['howitzer']]]);
        assert.ok(shots[0][3]>shots[1][3],'a salvo carries more damage than one shell');
        assert.ok(shots[0][4]>shots[1][4]*2,'and reloads far longer');
        await page.clock.runFor(200);
        assert.ok(await page.locator('[data-rocket]').count()>0,'rockets are drawn in flight');
        // Saved and reloaded, each keeps its weapon; an older save's Cairn keeps its gun.
        await page.evaluate(()=>{resetSession(parseCampaign(serializeCampaign(state)));render()});
        assert.deepEqual(await units(),built);
        const legacy=await page.evaluate(()=>{
            const text=serializeCampaign(state),old=JSON.parse(text);
            const u=old.state.assets.flatMap(v=>v.roster??[v]).find(v=>v.name==='Cairn Gun');delete u.gun;
            return fittedArtilleryFamily(parseCampaign(JSON.stringify(old)).assets.flatMap(v=>artilleryBatteries(v)).find(v=>v.name==='Cairn Gun'));
        });
        assert.equal(legacy,'howitzer');
    });
});

// Air fixture: a second friendly city with an airfield, rich stocks, the AI quiet, and every aircraft researched.
async function airFixture(page){
    return page.evaluate(()=>{
        state.nextAI=Infinity;state.nextDay=Infinity;
        Object.assign(state.stocks[0],{money:9999,steel:9999,fuel:9999,supplies:9999,food:9999,equipment:9999,recruits:9999});
        Object.assign(state.stocks[1],{fuel:9999});
        const home=capitals[0],far=Object.keys(cityNames).map(Number).filter(p=>!capitals.includes(p))
            .sort((a,b)=>gap(provinces[home],provinces[a])-gap(provinces[home],provinces[b]))[1];
        state.owners[far]=0;
        for(const p of [home,far,capitals[1]])state.sites[p].airfield=1;
        state.labs[0].known.push(...Object.keys(balance.aircraft),'light','medium','heavy','lightTurret','standard','armor');
        state.labs[1].known.push(...Object.keys(balance.aircraft));
        render();
        return {home,far,enemy:capitals[1]};
    });
}
async function flyFor(page,simMs){
    await page.evaluate(ms=>{tick(state,state.time+ms);render()},simMs);
}

test('the Air tab offers four families: propeller, improvement, jet, and the transport with its two upgrades', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>({
            roots:researchCategories.Air,
            jets:Object.keys(balance.aircraft).filter(k=>balance.aircraft[k].jet).map(k=>[k,prerequisites(k),researchDay(k)]),
            props:Object.keys(balance.aircraft).filter(k=>!balance.aircraft[k].jet).map(k=>[k,prerequisites(k),researchDay(k)]),
            upgrades:Object.keys(airUpgrades).map(k=>[k,prerequisites(k),researchDay(k)]),
            fuel:Object.keys(balance.aircraft).map(k=>[k,balance.work[k][3],balance.aircraft[k].speed])}));
        assert.deepEqual(r.roots,['fighter','bomber','heavyBomber','transport']);
        assert.deepEqual(r.props,[['fighter',[],2],['bomber',[],3],['heavyBomber',[],4],['transport',[],2]]);
        assert.deepEqual(r.upgrades,[['fighterUpgrade',['fighter'],3],['bomberUpgrade',['bomber'],4],['heavyBomberUpgrade',['heavyBomber'],5],
            ['transportCargo',['transport'],3],['transportRange',['transportCargo'],4]]);
        assert.deepEqual(r.jets,[['jetFighter',['fighterUpgrade'],5],['jetBomber',['bomberUpgrade'],6],['jetHeavyBomber',['heavyBomberUpgrade'],7]]);
        // Every jet is faster than its propeller aircraft and costs more Fuel to build and to fly.
        for(const [prop,jet] of [['fighter','jetFighter'],['bomber','jetBomber'],['heavyBomber','jetHeavyBomber']]){
            const [a,b]=[prop,jet].map(k=>r.fuel.find(f=>f[0]===k));
            assert.ok(b[1]>a[1]*2&&b[2]>a[2],jet);
        }
        await skipToDay(page,5);
        await page.locator('#research').click();
        await page.getByRole('tab',{name:'Air'}).click();
        assert.equal(await page.locator('.tech-scroll:visible .tech-card').count(),12);
        await page.locator('[data-tech=transportCargo]').click();
        assert.equal(await text(page,'techDay'),'Day 3');
        assert.equal(await text(page,'techPrerequisite'),'Pelican universal transport');
        assert.match(await text(page,'techDetail'),/cargo capacity \+4/);
        await page.locator('[data-tech=jetFighter]').click();
        assert.equal(await text(page,'techPrerequisite'),'Improved interceptor');
        // The transport line needs no combat research, and its upgrades apply to aircraft already built.
        const plane=await page.evaluate(()=>{state.sites[capitals[0]].airfield=1;return deploy(state,'transport',capitals[0],0).id});
        await learn(page,'Air','transport');
        await learn(page,'Air','transportCargo');
        await learn(page,'Air','transportRange');
        assert.deepEqual(await page.evaluate(()=>state.labs[0].known.filter(k=>balance.aircraft[k]||airUpgrades[k])),['transport','transportCargo','transportRange']);
        assert.deepEqual(await page.evaluate(id=>{const a=airSpec(state.assets.find(u=>u.id===id));return [a.capacity,a.range,a.speed]},plane),[12,468,35]);
    });
});

test('aircraft are built at an airfield, intercept, bomb a stack and a factory, and airlift infantry and a fitted tank', async () => {
    await campaign(async page => {
        const {home,far,enemy}=await airFixture(page);
        // Production: the Airfield lists each researched aircraft with role, range and price.
        await page.evaluate(p=>inspect(p),home);
        await page.locator('#cmdProduce').click();
        const field=page.locator('#management-airfield');
        const names=await field.locator('.work-row h3').allTextContents();
        assert.equal(names.length,7);
        const row=field.locator('.work-row').filter({has:page.locator('h3',{hasText:/^Shrike tactical bomber$/})});
        assert.match(await row.textContent(),/Tactical bomber \(propeller\).*Range 400.*Fuel 3 per sortie/);
        await page.getByRole('button',{name:'Produce Shrike tactical bomber',exact:true}).click();
        await page.evaluate(p=>{tick(state,state.sites[p].job.end);render()},home);
        const bomberId=await page.evaluate(()=>state.assets.find(u=>u.type==='bomber').id);
        await page.keyboard.press('Escape');
        await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()});

        // Tactical strike through the panel: pick the enemy stack, see range, ETA and fuel, then launch.
        // An enemy stack within the propeller bomber's reach.
        const target=await page.evaluate(home=>{
            const near=Object.keys(cityNames).map(Number).sort((a,b)=>gap(provinces[home],provinces[a])-gap(provinces[home],provinces[b]))[1];
            const v=state.units.find(u=>u.side);v.pos=near;delete state.orders[v.id];render();
            return {id:v.id,hp:v.hp,...unitPosition(state,v)};
        },home);
        await page.evaluate(id=>selectAsset(id),bomberId);
        assert.match(await text(page,'selectionStatus'),/^Parked at /);
        await page.locator('#mission-strike').click();
        await page.evaluate(([id,t])=>{pickAirTarget(state.assets.find(u=>u.id===id),'strike',{point:{x:t.x,y:t.y}});render()},[bomberId,target]);
        const plan=await page.locator('.air-plan').textContent();
        assert.match(plan,/Strike near .*Distance \d+ of 400 · ETA .* · Fuel 3/);
        assert.equal(await page.locator('[data-air-plan]').count(),1);
        const fuel=await page.evaluate(()=>state.stocks[0].fuel);
        await page.locator('#airLaunch').click();
        // Three Fuel for the sortie (income keeps trickling in meanwhile).
        const after=await page.evaluate(()=>state.stocks[0].fuel);assert.ok(after>=fuel-3-.001&&after<fuel-3+.1,fuel+' -> '+after);
        const eta=await page.evaluate(id=>state.assets.find(u=>u.id===id).flight.end-state.time,bomberId);
        await flyFor(page,eta+1);
        const struck=await page.evaluate(([id,t])=>({hp:state.units.find(u=>u.id===t)?.hp,home:state.assets.find(u=>u.id===id).flight?.mission,
            effects:document.querySelectorAll('[data-air-effect=bomb]').length}),[bomberId,target.id]);
        assert.equal(struck.hp,target.hp-34);
        assert.equal(struck.home,'return');

        // Interception: an enemy bomber crosses a friendly patrol and is hit.
        const fight=await page.evaluate(([home,enemy])=>{
            const fighter=deploy(state,'fighter',home,0),raider=deploy(state,'jetHeavyBomber',enemy,1);
            const a=airfieldPoint(home),b=citySites[home],c=airfieldPoint(enemy),k=150/gap(c,b);
            const patrolPoint={x:b.x+(c.x-b.x)*k,y:b.y+(c.y-b.y)*k};
            const out=[launchMission(state,fighter,'patrol',{point:patrolPoint})];
            tick(state,fighter.flight.end+1);
            out.push(fighter.flight.mission,launchMission(state,raider,'bomb',{p:home}));
            const hp=raider.hp;
            tick(state,state.time+raider.flight.end-state.time+1);
            out.push(hp,raider.hp,state.assets.includes(raider));render();
            return out;
        },[home,enemy]);
        assert.deepEqual(fight.slice(0,3),['','station','']);
        assert.ok(fight[4]<fight[3]||fight[5]===false,'the raider was hit: '+JSON.stringify(fight));

        // Strategic raid on a city with a factory at work: the job and then the building are destroyed.
        const raid=await page.evaluate(([home,enemy])=>{
            const site=state.sites[enemy];site.factory=1;site.job={kind:'tank',side:1,paid:{money:1},seconds:10,start:state.time,end:state.time+1e7};
            const bomber=deploy(state,'jetHeavyBomber',home,0);
            const reason=launchMission(state,bomber,'bomb',{p:enemy});
            tick(state,bomber.flight.end+1);render();
            return {reason,job:site.job,factory:site.factory,log:state.logs[0][1],stage:document.querySelector('[data-building=factory]')?.dataset.stage};
        },[home,enemy]);
        assert.equal(raid.reason,'');
        assert.equal(raid.job,null);
        assert.equal(raid.factory,0);
        assert.match(raid.log,/^Condor jet strategic bomber raided Emberhold City: work on tank destroyed, tank factory destroyed\.$/);
    });
});

test('the universal transport loads any ground unit that fits, carries it through speed changes and a reload, and unloads it intact', async () => {
    await campaign(async page => {
        const {home,far}=await airFixture(page);
        const ids=await page.evaluate(home=>{
            const a=deploy(state,'transport',home,0),b=deploy(state,'transport',home,0);
            const foot=state.units.find(u=>!u.side&&u.type==='infantry');foot.pos=home;delete state.orders[foot.id];
            const tank=(design,id)=>{const u={...blueprint(state,0,design[0],...design.slice(1)),id,pos:home,side:0,hp:0,infantry:0,tanks:1};u.hp=u.maxHp;state.units.push(u);return u};
            const medium=tank(['Vale Medium','medium','standard','none','armor','none','lightTurret'],'t-medium');
            const heavyTank=tank(['Ridge Heavy','heavy','standard','none','armor','none','lightTurret'],'t-heavy');
            const lynx=deploy(state,'scout',home,0);
            render();
            return {a:a.id,b:b.id,foot:foot.id,medium:medium.id,heavyTank:heavyTank.id,lynx:lynx.id,
                weights:[stackWeight(foot),stackWeight(medium),stackWeight(heavyTank),stackWeight(lynx)],capacity:airSpec(a).capacity};
        },home);
        // Infantry 1; medium tank 3 + armor 1 = 4; heavy tank 4 + armor 1 = 5; Lynx 2. Capacity 8.
        assert.deepEqual(ids.weights,[1,4,5,2]);
        assert.equal(ids.capacity,8);
        // Every ground type fits an empty transport on its own.
        assert.deepEqual(await page.evaluate(ids=>{const a=state.assets.find(u=>u.id===ids.a);
            return [ids.foot,ids.medium,ids.heavyTank].map(id=>cargoBlock(state,a,state.units.find(u=>u.id===id))).concat(cargoBlock(state,a,state.assets.find(u=>u.id===ids.lynx)))},ids),['','','','']);
        // The panel: load the medium tank, then the infantry by button; the heavy tank no longer fits.
        await page.evaluate(ids=>embark(state,state.assets.find(u=>u.id===ids.a),state.units.find(u=>u.id===ids.medium)),ids);
        await page.evaluate(id=>selectAsset(id),ids.a);
        const footName=await page.evaluate(id=>state.units.find(u=>u.id===id).name,ids.foot);
        await page.locator('.air-row').filter({hasText:footName}).locator('button').click();
        assert.match(await text(page,'airCapacity'),/^5 of 8 used · 3 free/);
        const heavyRow=page.locator('.air-row').filter({hasText:'Ridge Heavy'});
        assert.match(await heavyRow.textContent(),/needs 5.*Needs 5 capacity, 3 of 8 free/);
        assert.equal(await heavyRow.locator('button').isDisabled(),true);
        assert.equal(await page.locator('[data-cargo]').count(),2);
        const before=await page.evaluate(id=>JSON.stringify(state.assets.flatMap(u=>u.airCargo||[]).find(u=>u.id===id)),ids.foot);
        // No duplication: loaded troops cannot board a second aircraft, and are off the map with no ground orders.
        assert.equal(await page.evaluate(ids=>cargoBlock(state,state.assets.find(u=>u.id===ids.b),state.assets.find(u=>u.id===ids.a).airCargo[1]),ids),'Already loaded.');
        assert.equal(await page.evaluate(id=>state.units.some(u=>u.id===id)||navigate(state,{id},0,'move'),ids.foot),false);
        // The second transport takes the Lynx, a land vehicle.
        assert.equal(await page.evaluate(ids=>embark(state,state.assets.find(u=>u.id===ids.b),state.assets.find(u=>u.id===ids.lynx)),ids),true);
        assert.equal(await page.evaluate(id=>state.assets.some(u=>u.id===id),ids.lynx),false);
        await page.locator('#mission-airlift').click();
        await page.evaluate(([id,far])=>{pickAirTarget(state.assets.find(u=>u.id===id),'airlift',{p:far});render()},[ids.a,far]);
        assert.match(await page.locator('.air-plan').textContent(),/Fly to .*ETA/);
        await page.locator('#airLaunch').click();
        const launched=await page.evaluate(([a,b,far])=>{
            const second=state.assets.find(u=>u.id===b);
            return [launchMission(state,second,'airlift',{p:far}),...[a,b].map(id=>state.assets.find(u=>u.id===id).flight.end)];
        },[ids.a,ids.b,far]);
        assert.equal(launched[0],'');
        // Speed change and pause mid-flight: the arrival time stays the same game time.
        await page.locator('#gameSpeed').selectOption('8640');
        await page.clock.runFor(2000);
        const mid=await page.evaluate(id=>{const u=state.assets.find(v=>v.id===id);return {end:u.flight.end,x:u.x,time:state.time}},ids.a);
        assert.equal(mid.end,launched[1]);
        await page.locator('#pause').click();
        const frozen=await page.evaluate(()=>state.time);
        await page.clock.runFor(2000);
        assert.equal(await page.evaluate(()=>state.time),frozen);
        // Save with cargo airborne, reload, and fly on.
        await page.evaluate(()=>resetSession(parseCampaign(serializeCampaign(state))));
        const reloaded=await page.evaluate(ids=>state.assets.filter(u=>u.airCargo?.length).map(u=>[u.id,u.flight.mission,u.airCargo.map(v=>v.id)]),ids);
        assert.deepEqual(reloaded,[[ids.a,'airlift',[ids.medium,ids.foot]],[ids.b,'airlift',[ids.lynx]]]);
        await page.locator('#pause').click();
        await flyFor(page,Math.max(launched[1],launched[2])-mid.time+1);
        const landed=await page.evaluate(([ids,far])=>{
            const foot=state.units.find(u=>u.id===ids.foot),tank=state.units.find(u=>u.id===ids.medium),lynx=state.assets.find(u=>u.id===ids.lynx);
            return {foot:foot&&[foot.pos,JSON.stringify({...foot,pos:undefined})],tank:tank&&[tank.pos,tank.armor,tank.turret,tank.gun,tank.hp===tank.maxHp,tank.base],
                lynx:lynx&&[lynx.pos,lynx.hp,lynx.x===provinces[far].x],
                planes:[ids.a,ids.b].map(id=>{const u=state.assets.find(v=>v.id===id);return [u.pos,u.flight,u.airCargo.length]})};
        },[ids,far]);
        assert.equal(landed.foot[0],far);
        assert.equal(landed.foot[1],JSON.stringify({...JSON.parse(before),pos:undefined}));
        assert.deepEqual(landed.tank,[far,'armor','lightTurret','standard',true,'medium']);
        assert.deepEqual(landed.lynx,[far,85,true]);
        assert.deepEqual(landed.planes,[[far,null,0],[far,null,0]]);
        // Improved cargo capacity raises every transport the side owns to 12.
        assert.equal(await page.evaluate(id=>{state.labs[0].known.push('transportCargo');return airSpec(state.assets.find(u=>u.id===id)).capacity},ids.a),12);
    });
});

test('save version 5 moves thermobaric tank classes and vehicles onto the Medium Cairn and drops the Cairn field gun', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            const s=JSON.parse(serializeCampaign(state));s.version=4;
            const lab=s.state.labs[0],home=capitals[0];
            lab.known.push('light','medium','thermobaric','trackgun','cairnFieldGun');
            lab.designs.push({name:'Ember',type:'trackgun',base:'medium',turret:'thermobaric',gun:'none',kit:'none',armor:'armor',engine:'none',maxHp:150,gunFamily:'thermobaric'},
                {name:'Old gun',type:'trackgun',base:'trackgun',gun:'cairnFieldGun',kit:'none',armor:'none',engine:'none',gunFamily:'fieldGun'});
            s.state.assets.push({id:'ember1',name:'Ember',type:'trackgun',base:'light',turret:'thermobaric',gun:'none',gunFamily:'thermobaric',side:0,pos:home,x:0,y:0,hp:44,heading:0,cool:0});
            const loaded=parseCampaign(JSON.stringify(s)),u=loaded.assets.find(v=>v.id==='ember1');
            return {known:['thermobaric','cairnMedium','cairnFieldGun'].map(k=>loaded.labs[0].known.includes(k)),
                designs:loaded.labs[0].designs.filter(d=>['Ember','Old gun'].includes(d.name)).map(d=>[d.name,d.type,d.base,d.gun,d.turret]),
                unit:[u.type,u.base,u.gun,u.hp,u.name],drawn:modelImage(u,.58,0).length>100};
        });
        assert.deepEqual(r.known,[true,true,false]);
        assert.deepEqual(r.designs,[['Ember','cairnMedium','cairnMedium','thermobaric','none']]);
        assert.deepEqual(r.unit,['cairnMedium','cairnMedium','thermobaric',44,'Ember']);
        assert.ok(r.drawn);
    });
});

test('save version 4 merges the old light, jet and heavy transports into the universal transport', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            const s=JSON.parse(serializeCampaign(state));s.version=3;
            const home=capitals[0];s.state.sites[home].airfield=1;
            s.state.labs[0].known.push('fighter','jetFighter','jetTransport','airlifter');
            s.state.assets.push({id:'old1',type:'jetAirlifter',name:'Stork jet heavy transport',side:0,pos:home,x:0,y:0,hp:65,heading:0,cool:0,
                airCargo:[{...s.state.units.find(u=>!u.side),id:'cargo1'}]},
                {id:'old2',type:'transport',name:'Gull',side:0,pos:home,x:0,y:0,hp:30,heading:0,cool:0});
            const loaded=parseCampaign(JSON.stringify(s));
            return {known:loaded.labs[0].known.filter(k=>balance.aircraft[k]||airUpgrades[k]),
                planes:loaded.assets.filter(u=>u.id.startsWith('old')).map(u=>[u.type,u.name,u.hp,(u.airCargo||[]).map(v=>v.id)]),
                types:Object.keys(balance.aircraft)};
        });
        assert.deepEqual(r.types,['fighter','jetFighter','bomber','jetBomber','heavyBomber','jetHeavyBomber','transport']);
        assert.deepEqual(r.known,['fighter','jetFighter','transport','transportCargo','transportRange','fighterUpgrade']);
        assert.deepEqual(r.planes,[['transport','Pelican universal transport',55,['cargo1']],['transport','Gull',55,[]]]);
    });
});

test('aircraft stack and split, patrol loops through up to 4 points, interceptors scramble, artillery bombards an area', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            for(const d of document.querySelectorAll('dialog[open]'))d.close();
            sync();paused=true;state.orders={};Object.assign(state,{nextAI:Infinity,nextDay:Infinity});
            const home=capitals[0],enemy=capitals[1],at=(dx,dy)=>({x:provinces[home].x+dx,y:provinces[home].y+dy}),out={};
            state.sites[home].airfield=1;state.stocks[0].fuel=999;state.assets=state.assets.filter(v=>!isAircraft(v));
            // Three bombers stack: health, firepower and fuel add up; damage past one airframe loses it; the stack survives a save.
            const [a,b,c]=[0,1,2].map(()=>deploy(state,'bomber',home,0)),each=craft.bomber[2];
            out.stack=[stackPlanes(state,a,b),stackPlanes(state,a,c),airframes(a),a.hp,airSpec(a).attack/airSpec('bomber').attack,airSpec(a).sortie/airSpec('bomber').sortie];
            out.saved=airframes(parseCampaign(serializeCampaign(state)).assets.find(v=>v.id===a.id));
            applySupportDamage(state,new Map([[a,each+1]]));
            out.trimmed=[airframes(a),a.hp];
            out.split=[splitPlanes(state,a),state.assets.filter(v=>v.type==='bomber').map(v=>v.hp)];
            // A three-point patrol loops until recalled, one sortie of Fuel per loop.
            const f=deploy(state,'fighter',home,0);
            out.patrol=launchMission(state,f,'patrol',{points:[at(60,0),at(60,60),at(0,60),at(30,30),at(10,10)]});
            const legs=[];for(let i=0;i<7;i++){tick(state,f.flight.end+1);legs.push(f.flight.leg)}
            out.legs=legs;out.loops=f.flight.loops;
            state.stocks[0].fuel=0;tick(state,f.flight.end+1);out.dry=f.flight.mission;
            // An interceptor set to auto-intercept takes off at a spotted raider in range and brings it down.
            const g=deploy(state,'fighter',home,0);g.autoIntercept=true;
            const raider=deploy(state,'bomber',enemy,1);startFlight(state,raider,'strike',at(20,0));
            let t=state.time;for(let i=0;i<300&&!g.flight;i++){t+=200;tick(state,t)}
            out.scramble=[g.flight?.mission,g.flight?.target===raider.id];
            for(let i=0;i<300&&state.assets.includes(raider);i++){t+=200;tick(state,t)}
            out.downed=!state.assets.includes(raider);
            // Artillery: Bombard area shells a point nobody sees; holding fire stops automatic fire; out of range is refused.
            const gun=deploy(state,'gun',home,0),aim={x:gun.x+60,y:gun.y+10};
            out.bombard=issueMission(state,gun,'bombard',null,aim);
            const before=state.battlefield.shells.length;supportTick(state);
            const shell=state.battlefield.shells.at(-1);
            out.shell=[state.battlefield.shells.length-before,Math.round(shell.impact.x-aim.x),Math.round(shell.impact.y-aim.y)];
            delete gun.bombard;gun.holdFire=true;for(const part of artilleryBatteries(gun))part.cool=0;
            const enemyNear=state.units.find(u=>u.side);enemyNear.pos=home;
            const held=state.battlefield.shells.length;supportTick(state);
            out.held=state.battlefield.shells.length-held;
            delete gun.holdFire;supportTick(state);out.atWill=state.battlefield.shells.length-held;
            out.far=issueMission(state,gun,'bombard',null,{x:gun.x+2000,y:gun.y});
            out.each=each;
            return out;
        });
        const each=r.each;
        assert.deepEqual(r.stack,[true,true,3,3*each,3,3]);
        assert.equal(r.saved,3);
        assert.deepEqual(r.trimmed,[2,2*each-1]);
        assert.deepEqual(r.split,[true,[each,each-1]]);
        assert.equal(r.patrol,'');
        assert.deepEqual(r.legs,[1,2,3,0,1,2,3],'four points, the fifth is dropped, flown in a loop');
        assert.equal(r.loops,2);
        assert.equal(r.dry,'return','without Fuel for another loop the patrol flies home');
        assert.deepEqual(r.scramble,['intercept',true]);
        assert.equal(r.downed,true);
        assert.equal(r.bombard,true);
        assert.deepEqual(r.shell,[1,0,0]);
        assert.equal(r.held,0);
        assert.ok(r.atWill>0,'with fire at will on, the same enemy is shelled');
        assert.equal(r.far,false);
    });
});

test('Lynx and carriers stack with infantry, split back out as vehicles, and every ground unit takes land; held stacks split', async () => {
    await campaign(async page => {
        const r=await page.evaluate(()=>{
            for(const d of document.querySelectorAll('dialog[open]'))d.close();
            sync();paused=true;state.orders={};Object.assign(state,{nextAI:Infinity,nextDay:Infinity});
            const c=capitals[0],out={};
            const inf=state.units.find(u=>!u.side);inf.pos=c;
            const scout=deploy(state,'scout',c,0),carrier=deploy(state,'carrier',c,0),gun=deploy(state,'gun',c,0);
            stackAt(state,c);
            const stack=state.units.find(u=>u.id===inf.id);
            out.members=roster(stack).map(p=>p.type).sort();
            out.gunApart=state.assets.includes(gun);
            out.vehiclesGone=[scout,carrier].every(v=>!state.assets.includes(v));
            // A vehicle split off alone is a vehicle again.
            const lynx=splitArmy(state,stack,[roster(stack).find(p=>p.type==='scout').id]);
            out.split=[state.assets.includes(lynx),lynx.type];
            // Driving alone into a neutral province takes it, for the Lynx and for artillery.
            const neutral=state.owners.find(o=>o!==0&&o!==1),neighbours=routeList.filter(r=>r.a===c||r.b===c).map(r=>r.a===c?r.b:r.a);
            for(const p of neighbours)state.owners[p]=neutral;
            const [p1,p2]=neighbours;
            const drive=(v,p)=>{const ok=issueMission(state,v,'drive',p,provinces[p]);let t=state.time;for(let i=0;i<600&&v.order;i++){t+=200;tick(state,t)}return [ok,state.owners[p]]};
            out.lynxTakes=drive(lynx,p1);out.gunTakes=drive(gun,p2);
            // A stack stopped on a road (a held order) splits in place.
            const walker=state.units.find(u=>u.id===inf.id);
            navigate(state,walker,p1,'move');tick(state,state.time+(state.orders[walker.id].end-state.time)/2);holdPosition(state,walker);
            const part=roster(walker).find(p=>p.type==='infantry');
            const held=splitArmy(state,walker,[part.id]);
            out.held=[!!held,!!state.orders[held?.id]?.held,state.orders[held?.id]?.frozen===state.orders[walker.id]?.frozen];
            return {...out,neighbours:neighbours.length};
        });
        assert.deepEqual(r.members,['carrier','infantry','scout']);
        assert.equal(r.gunApart,true,'artillery does not stack with formations');
        assert.equal(r.vehiclesGone,true);
        assert.deepEqual(r.split,[true,'scout']);
        assert.ok(r.neighbours>=2);
        assert.deepEqual(r.lynxTakes,[true,0]);
        assert.deepEqual(r.gunTakes,[true,0]);
        assert.deepEqual(r.held,[true,true,true]);
    });
});
