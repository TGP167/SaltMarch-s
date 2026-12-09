'use strict';

// Order rows are [seconds, money, steel, fuel, supplies, food, equipment, recruits]; missing trailing entries are 0.
// Stock rows omit seconds.
// Province entries are [taxes per game minute, material, material per game minute].
const balance={
    daySeconds:20, aiActionsPerDay:10, volleyMs:1000, supportMs:250, roadBonus:.15, maxRoadLevel:2, industryBonus:.5, maxIndustryUpgrades:2, barracksTimeMultiplier:.8,
    refundRate:.5,
    closeCombat:{
        distance:10, artilleryAttack:.14, withdrawMs:3000, organization:100, recoveryPerSecond:7,
        organizationDamage:1.35, strengthDamage:.28, variance:.08,
        supplyReserve:20, lowSupplyFactor:.65
    },
    sight:{infantry:92,tank:62,scout:150,carrier:78,truck:70,hauler:66,gun:48,wheelgun:54,trackgun:52,cairnMedium:50,
        fighter:76,jetFighter:84,bomber:64,jetBomber:70,heavyBomber:58,jetHeavyBomber:62,
        transport:54,cutter:115,sub:74},
    startingStocks:[[180,105,78,130,60,45,40],[170,125,62,116,60,45,40]],
    // Food, Equipment and Recruits, kept together for tuning (all rates per game minute).
    // recruitment: what each unit type costs in [food, equipment, recruits] on top of its order row; the Recruits are
    // reserved when the unit is queued and refunded like the rest of the price if the order is cancelled.
    // recruits: every province adds people to its owner's pool, cities more. armory: Equipment per operating
    // Equipment Factory (built, owned and not under attack). The two capitals start with one.
    recruitment:{
        infantry:[8,6,10],tank:[4,10,4],scout:[2,5,3],carrier:[3,6,4],truck:[2,4,3],hauler:[2,4,2],
        gun:[4,8,6],wheelgun:[3,9,4],trackgun:[4,12,5],cairnMedium:[5,14,6],
        fighter:[2,8,2],jetFighter:[2,12,2],bomber:[3,10,3],jetBomber:[3,14,3],heavyBomber:[4,12,5],jetHeavyBomber:[4,16,5],
        transport:[3,8,3],cutter:[3,8,5],sub:[3,10,4]
    },
    recruits:{province:1,city:3},
    armory:8,
    // Province income: [taxes per minute, material or null, material per minute], built into a 100-entry list below.
    // The original 24 entries were written for an older 24-province map. The 7 city entries move to their city
    // provinces via the map's own old-to-new city mapping. The other 17 keep their exact values but were re-sited on
    // this map: three in each side's starting region and the rest spread over neutral ground, on terrain that suits
    // the material. Every other province is tax-only (on a highway) or yields nothing.
    resourceProvinces:{
        13:[14,'supplies',12],  // Vale Junction (old Larch Vale)
        30:[16,'supplies',14],  // Highwatch City
        45:[10,'steel',8],      // Copper Gate
        38:[17,'steel',17],     // Emberhold City
        59:[12,'supplies',10],  // Fenport (old Blackfen)
        72:[12,'fuel',13],      // Drift Harbour (old Drift Quay)
        77:[12,'steel',14],     // Sable Station (old Sable Relay)
        41:[9,'steel',12],      // player region (old Eastmere)
        11:[8,'fuel',10],       // player region (old Mossbank)
        21:[7,'supplies',8],    // player region (old Reedhaven)
        29:[8,'steel',5],       // enemy region (old Glasswick)
        48:[8,'fuel',9],        // enemy region (old Rimehaven)
        37:[8,'supplies',9],    // enemy region (old Morrow Fen)
        61:[8,'steel',14],      // Ironback range (old Ashen Tor)
        34:[9,'steel',12],      // northern hills (old Flint Downs)
        84:[9,'steel',8],       // southern hills (old Alder Reach)
        7:[8,'fuel',8],         // (old Brinehook)
        65:[7,'fuel',6],        // (old Frostcap)
        92:[7,'fuel',9],        // (old Tern Point)
        86:[8,'fuel',10],       // (old Southreach)
        25:[7,'fuel',7],        // (old Grey Shoals)
        53:[7,'supplies',8],    // (old Signal Fell)
        75:[6,'supplies',7],    // (old Gullmarsh)
        97:[6,'supplies',6]     // (old Cairn Coast)
    },
    // Farming provinces: open flatland that yields Food (47 also keeps its highway taxes).
    foodProvinces:{0:[0,'food',10],18:[0,'food',10],2:[0,'food',8],8:[0,'food',8],47:[7,'food',9],82:[0,'food',9],89:[0,'food',8],95:[0,'food',9]},
    // Highway provinces without a material still pay taxes.
    taxProvinces:{12:5,20:7,24:5,35:7,36:5,46:6,47:7,49:6,55:6,64:6,67:6,68:7,73:6,74:7},
    research:{
        smg:[10,14,0,0,10],grenades:[8,12,0,0,9],light:[12,20,10,0,4],
        scoutChassis:[12,14,5,5,0],lightTurret:[8,12,5,0,3],mediumTurret:[11,15,7,0,3],standard:[6,12,7,0,4],heavyTurret:[14,17,9,0,4],wheeled:[16,18,7,6,0],carrierModule:[8,10,4,3,0],truckChassis:[10,12,5,4,0],troopModule:[8,10,4,3,0],haulerModule:[8,10,5,3,0],trailer:[12,14,8,4,0],gunHull:[8,12,5,3,0],supportTurret:[12,14,7,0,4],heavy:[45,25,16,4,0],
        cannon:[20,22,14,0,5],secondary:[12,14,6,0,4],gun:[12,16,9,0,5],
        wheelgun:[16,18,7,5,0],trackgun:[22,22,12,5,0],cairnMedium:[26,26,16,6,0],scout:[14,15,5,5,0],
        supportWeapon:[14,16,2,0,12],lightPack:[8,10,0,0,8],protection:[12,14,3,0,10],
        engineer:[12,14,0,0,10],medium:[24,22,13,4,0],armor:[16,18,12,0,0],
        engine:[14,16,5,8,0],howitzer:[14,18,10,0,4],longHowitzer:[20,24,15,0,4],
        brackenFieldGun:[8,12,5,0,3],brackenHowitzer:[14,18,10,0,4],
        cairnHowitzer:[14,18,10,0,4],cairnLongHowitzer:[20,24,15,0,4],cairnRocket:[18,22,14,4,2],
        // Light Tracked Chassis family: specialised mounts, the second protection tier and the mobility option.
        mineFlail:[16,18,10,0,6],thermobaric:[20,24,14,6,3],compositeArmor:[20,22,16,0,0],suspension:[12,14,6,4,0],
        carrier:[18,18,6,6,5],
        // Air research: [seconds, money, steel, fuel, supplies]. Each combat family runs propeller aircraft, then its
        // improvement, then its jet; the universal transport runs transport, cargo capacity, then range.
        fighter:[12,16,8,6,0],fighterUpgrade:[16,20,10,8,0],jetFighter:[24,26,14,18,0],
        bomber:[14,18,10,6,0],bomberUpgrade:[18,22,12,8,0],jetBomber:[26,28,16,20,0],
        heavyBomber:[18,24,14,8,0],heavyBomberUpgrade:[22,28,16,10,0],jetHeavyBomber:[30,34,20,24,0],
        transport:[10,14,6,5,2],transportCargo:[14,20,10,6,2],transportRange:[18,24,12,12,2],
        cutter:[20,20,9,6,0],sub:[32,28,13,9,0]
    },
    work:{
        industry:[16,22,9,0,8],industry2:[24,34,15,0,12],barracks2:[18,25,6,0,16],factory2:[22,34,25,5,0],works2:[20,28,19,0,10],
        roads:[10,14,0,3,8],barracks:[14,24,0,0,16],factory:[20,32,22,5,0],
        infantry:[12,12,0,0,16],tank:[12,22,25,8,0],works:[18,24,12,0,8],armory:[18,26,10,0,8],
        airfield:[18,30,14,8,0],dock:[18,28,16,5,0],gun:[20,20,14,0,8],
        wheelgun:[20,24,18,7,0],trackgun:[20,28,28,8,0],cairnMedium:[22,32,32,10,0],scout:[20,15,8,6,0],
        carrier:[20,20,12,8,6],truck:[16,14,8,6,4],hauler:[16,15,9,6,3],
        // Aircraft production: jets cost more money and much more fuel than the propeller version of the same role.
        fighter:[16,24,12,8,0],jetFighter:[20,32,18,22,0],bomber:[18,30,16,10,0],jetBomber:[22,40,22,26,0],
        heavyBomber:[22,38,22,12,0],jetHeavyBomber:[26,52,30,32,0],transport:[20,32,20,10,4],
        cutter:[20,23,19,8,0],sub:[28,34,26,12,0]
    },
    chassis:{wheeled:[12,19,17,7,0],medium:[22,27,33,10,0],heavy:[32,32,42,13,0]},
    equipment:{
        smg:[-4,3,0,0,2],supportWeapon:[3,6,2,0,5],grenades:[2,3,0,0,5],
        lightPack:[0,2,0,0,2],protection:[2,4,2,0,4],engineer:[2,4,0,0,5],
        emptyMount:[-2,-3,-4,0,0],noMainGun:[-2,-2,-3,0,0],mediumTurret:[2,3,3,0,0],heavyTurret:[3,5,5,0,0],crewGun:[1,3,2,0,1],supportTurret:[3,6,6,0,2],
        secondary:[2,5,5,0,2],cannon:[6,9,12,0,0],armor:[4,5,9,0,0],engine:[3,6,4,5,0],
        howitzer:[3,5,6,0,2],longHowitzer:[7,9,11,2,2],rocket:[5,8,10,3,2],
        trailer:[3,4,6,2,0],
        mineFlail:[4,6,8,1,3],thermobaric:[6,9,11,4,3],compositeArmor:[6,8,14,0,0],suspension:[2,4,3,2,0]
    },
    secondRoad:[2,7,2,2,4],
    formations:{
        infantry:{hp:80,attack:12,pace:1,mud:1},light:{hp:95,attack:16,pace:1.15,mud:1,capacity:3},
        wheeled:{hp:80,attack:13,pace:1.55,mud:.8,capacity:2},
        medium:{hp:143,attack:19,pace:.96,mud:1.2,capacity:3,level:2},
        heavy:{hp:190,attack:22,pace:.7,mud:1.35,capacity:4,level:2},
        scout:{hp:85,pace:1,mud:1,capacity:2},
        carrier:{hp:125,pace:1,mud:1,capacity:3},
        truck:{hp:90,pace:1,mud:1,capacity:0},
        hauler:{hp:95,pace:1,mud:1,capacity:1},
        gun:{hp:65,attack:24,pace:1,mud:1,capacity:3},
        wheelgun:{hp:90,attack:22,pace:1,mud:1,capacity:2},
        trackgun:{hp:125,attack:30,pace:1,mud:1,capacity:3},
        // The Medium Cairn: heavier and slower than the Cairn; its launcher adds attack (modifiers.thermobaric).
        cairnMedium:{hp:150,attack:24,pace:.9,mud:1.1,capacity:3}
    },
    modifiers:{
        smg:{hp:-15,attack:1,pace:.3},supportWeapon:{attack:2,defense:4,pace:-.2},
        lightPack:{hp:-4,pace:.15},protection:{hp:16,defense:2,pace:-.1},
        engineer:{mud:.35},trailer:{load:1,mud:-.1},grenades:{support:5},secondary:{support:8,load:1},
        lightTurret:{load:1},crewGun:{load:1},supportTurret:{hp:8,pace:-.05,load:1},mediumTurret:{hp:14,pace:-.04,load:1},heavyTurret:{load:2},cannon:{attack:14,load:1},
        armor:{hp:24,pace:-.12,load:1},engine:{pace:.22,load:1},
        // Trade-offs: composite armor is the most HP for two mount points and a slower, mud-bound hull; the suspension
        // gives up a little road speed for much better mud travel; the flail casemate is tough but slow and unarmed;
        // the launcher is heavy and slows the hull.
        compositeArmor:{hp:40,pace:-.2,mud:-.1,load:2},suspension:{pace:-.04,mud:.3,load:1},
        mineFlail:{hp:20,pace:-.18,load:1},thermobaric:{attack:10,pace:-.1,load:2}
    },
    marchSpeeds:{infantry:{paved:5,mud:4},tank:{paved:8,mud:3}},
    // Time multipliers for crossing a province of each terrain (1 = normal pace). Vehicles of every kind use the tank row.
    terrainSlowdown:{
        Flatland:{infantry:1,tank:1},
        Hill:{infantry:1.2,tank:1.2},
        Forest:{infantry:1.25,tank:1.7},
        Mountain:{infantry:1.6,tank:1.9}
    },
    artilleryRanges:{gun:185,wheelgun:160,trackgun:170,cairnMedium:170},
    landMobility:{scout:[11,.29],carrier:[8,.45],truck:[10,.3],hauler:[10,.28],gun:[4,.55],wheelgun:[9,.55],trackgun:[6,.95],cairnMedium:[5.5,1]},
    vehicleWeapons:{
        crewGun:{attack:5,penetration:0,range:28,interval:1500},
        supportTurret:{attack:8,penetration:1,range:32,interval:1400},
        standard:{attack:16,penetration:6,range:28,interval:1750},
        cannon:{attack:22,penetration:10,range:28,interval:2000}
    },
    // Aircraft by role. speed: map units per simulation second (one second is 72 game minutes); range: the one-way
    // mission radius from the home airfield; sortie: Fuel paid at each launch; capacity: cargo weight
    // (cargoWeights) the universal transport carries. attack: damage per pass (interceptors) or per bombing run (tactical bombers);
    // strikes: buildings or jobs hit per strategic raid.
    aircraft:{
        fighter:{name:'Kestrel interceptor',role:'interceptor',hp:60,attack:14,speed:36,range:340,sortie:2},
        jetFighter:{name:'Kite jet interceptor',role:'interceptor',jet:true,hp:72,attack:20,speed:62,range:420,sortie:6},
        bomber:{name:'Shrike tactical bomber',role:'tactical',hp:80,attack:34,speed:30,range:400,sortie:3},
        jetBomber:{name:'Merlin jet bomber',role:'tactical',jet:true,hp:92,attack:44,speed:54,range:480,sortie:8},
        heavyBomber:{name:'Albatross strategic bomber',role:'strategic',hp:120,attack:0,speed:26,range:640,sortie:5,strikes:1},
        jetHeavyBomber:{name:'Condor jet strategic bomber',role:'strategic',jet:true,hp:140,attack:0,speed:46,range:820,sortie:12,strikes:2},
        // One universal transport replaces the light and heavy transports (save version 4 converts them).
        transport:{name:'Pelican universal transport',role:'transport',hp:110,attack:0,speed:28,range:360,sortie:4,capacity:8}
    },
    // Air cargo weight per unit: infantry 1; a tank by its hull class, plus one for appliqué armor (two for composite);
    // vehicles and artillery by their own type.
    cargoWeights:{infantry:1,light:2,wheeled:2,medium:3,heavy:4,armor:1,scout:2,carrier:3,truck:3,hauler:3,gun:2,wheelgun:3,trackgun:4,cairnMedium:4},
    // Interceptors fire once per pass at enemy aircraft within reach; patrols hold their station this long (sim ms).
    airCombat:{reach:55,scramble:45,intervalMs:500,patrolMs:5000,strikeRadius:40},
    artillery:{
        fieldGun:{range:0,interval:3000,pace:0,load:1},
        howitzer:{range:35,interval:3750,pace:-.08,load:2},
        longHowitzer:{range:85,interval:5000,pace:-.22,load:3,level:2},
        // Six rockets land together, each with 30% of the vehicle's attack (180% per salvo), then a long reload.
        rocket:{range:45,interval:9000,pace:-.06,load:2,salvo:6,salvoShare:.3},
        // Thermobaric launcher on the Medium Cairn: a short-range, eight-rocket salvo that lands harder than the Cairn
        // pods (240% of attack), then the longest reload. Its weight is counted on the mount (modifiers.thermobaric).
        thermobaric:{range:-50,interval:12000,pace:0,load:0,salvo:8,salvoShare:.3}
    }
};
balance.provinces=Array.from({length:100},(_,i)=>balance.resourceProvinces[i]??balance.foodProvinces[i]??[balance.taxProvinces[i]??0,null,0]);
