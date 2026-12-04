'use strict';

// Order rows are [seconds, money, steel, fuel, supplies]. Stock rows omit seconds.
// Province entries are [taxes per game minute, material, material per game minute].
const balance={
    daySeconds:20, aiActionsPerDay:10, volleyMs:1000, supportMs:250, roadBonus:.15, maxRoadLevel:2, industryBonus:.5, maxIndustryUpgrades:2, barracksTimeMultiplier:.8,
    refundRate:.5,
    closeCombat:{
        distance:10, artilleryAttack:.14, withdrawMs:3000, organization:100, recoveryPerSecond:7,
        organizationDamage:1.35, strengthDamage:.28, variance:.08,
        supplyReserve:20, lowSupplyFactor:.65
    },
    sight:{infantry:92,tank:62,scout:150,carrier:78,gun:48,wheelgun:54,trackgun:52,
        jet:164,lift:112,cutter:115,sub:74},
    startingStocks:[[180,105,78,130],[170,125,62,116]],
    provinces:[
        [8,'fuel',8],        // Brinehook
        [14,'supplies',12],  // Larch Vale / Vale Junction
        [8,'steel',14],      // Ashen Tor
        [7,'fuel',6],        // Frostcap
        [16,'supplies',14],  // Highwatch
        [9,'steel',12],      // Eastmere
        [10,'steel',8],      // Copper Gate
        [17,'steel',17],     // Emberhold
        [7,'supplies',8],    // Reedhaven
        [8,'fuel',10],       // Mossbank
        [9,'steel',12],      // Flint Downs
        [12,'supplies',10],  // Blackfen / Fenport
        [7,'fuel',9],        // Tern Point
        [8,'steel',5],       // Glasswick
        [7,'supplies',8],    // Signal Fell
        [8,'fuel',9],        // Rimehaven
        [12,'fuel',13],      // Drift Quay
        [8,'supplies',9],    // Morrow Fen
        [12,'steel',14],     // Sable Relay
        [8,'fuel',10],       // Southreach
        [6,'supplies',7],    // Gullmarsh
        [9,'steel',8],       // Alder Reach
        [7,'fuel',7],        // Grey Shoals
        [6,'supplies',6]     // Cairn Coast
    ],
    research:{
        smg:[10,14,0,0,10],grenades:[8,12,0,0,9],light:[12,20,10,0,4],
        lightTurret:[8,12,5,0,3],standard:[6,12,7,0,4],heavyTurret:[14,17,9,0,4],wheeled:[16,18,7,6,0],heavy:[45,25,16,4,0],
        cannon:[20,22,14,0,5],secondary:[12,14,6,0,4],gun:[12,16,9,0,5],
        wheelgun:[16,18,7,5,0],trackgun:[22,22,12,5,0],scout:[14,15,5,5,0],
        supportWeapon:[14,16,2,0,12],lightPack:[8,10,0,0,8],protection:[12,14,3,0,10],
        engineer:[12,14,0,0,10],medium:[24,22,13,4,0],armor:[16,18,12,0,0],
        engine:[14,16,5,8,0],howitzer:[14,18,10,0,4],longHowitzer:[20,24,15,0,4],
        brackenFieldGun:[8,12,5,0,3],brackenHowitzer:[14,18,10,0,4],
        cairnFieldGun:[8,12,5,0,3],cairnHowitzer:[14,18,10,0,4],cairnLongHowitzer:[20,24,15,0,4],
        carrier:[18,18,6,6,5],jet:[25,24,10,10,0],lift:[18,22,8,9,0],
        cutter:[20,20,9,6,0],sub:[32,28,13,9,0]
    },
    work:{
        industry:[16,22,9,0,8],industry2:[24,34,15,0,12],barracks2:[18,25,6,0,16],factory2:[22,34,25,5,0],works2:[20,28,19,0,10],
        roads:[10,14,0,3,8],barracks:[14,24,0,0,16],factory:[20,32,22,5,0],
        infantry:[12,12,0,0,16],tank:[12,22,25,8,0],works:[18,24,12,0,8],
        airfield:[18,30,14,8,0],dock:[18,28,16,5,0],gun:[20,20,14,0,8],
        wheelgun:[20,24,18,7,0],trackgun:[20,28,28,8,0],scout:[20,15,8,6,0],
        carrier:[20,20,12,8,6],jet:[20,27,18,14,0],lift:[20,24,13,12,0],
        cutter:[20,23,19,8,0],sub:[28,34,26,12,0]
    },
    chassis:{wheeled:[12,19,17,7,0],medium:[22,27,33,10,0],heavy:[32,32,42,13,0]},
    equipment:{
        smg:[-4,3,0,0,2],supportWeapon:[3,6,2,0,5],grenades:[2,3,0,0,5],
        lightPack:[0,2,0,0,2],protection:[2,4,2,0,4],engineer:[2,4,0,0,5],
        emptyMount:[-2,-3,-4,0,0],noMainGun:[-2,-2,-3,0,0],heavyTurret:[3,5,5,0,0],
        secondary:[2,5,5,0,2],cannon:[6,9,12,0,0],armor:[4,5,9,0,0],engine:[3,6,4,5,0],
        howitzer:[3,5,6,0,2],longHowitzer:[7,9,11,2,2]
    },
    secondRoad:[2,7,2,2,4],
    formations:{
        infantry:{hp:80,attack:12,pace:1,mud:1},light:{hp:95,attack:16,pace:1.15,mud:1,capacity:3},
        wheeled:{hp:80,attack:13,pace:1.55,mud:.8,capacity:2},
        medium:{hp:143,attack:19,pace:.96,mud:1.2,capacity:3,level:2},
        heavy:{hp:190,attack:22,pace:.7,mud:1.35,capacity:4,level:2},
        scout:{hp:85,pace:1,mud:1,capacity:2},
        carrier:{hp:125,pace:1,mud:1,capacity:3},
        gun:{hp:65,attack:24,pace:1,mud:1,capacity:3},
        wheelgun:{hp:90,attack:22,pace:1,mud:1,capacity:2},
        trackgun:{hp:125,attack:30,pace:1,mud:1,capacity:3}
    },
    modifiers:{
        smg:{hp:-15,attack:1,pace:.3},supportWeapon:{attack:2,defense:4,pace:-.2},
        lightPack:{hp:-4,pace:.15},protection:{hp:16,defense:2,pace:-.1},
        engineer:{mud:.35},grenades:{support:5},secondary:{support:8,load:1},
        lightTurret:{load:1},heavyTurret:{load:2},cannon:{attack:14,load:1},
        armor:{hp:24,pace:-.12,load:1},engine:{pace:.22,load:1}
    },
    marchSpeeds:{infantry:{paved:5,mud:4},tank:{paved:8,mud:3}},
    artilleryRanges:{gun:185,wheelgun:160,trackgun:170},
    landMobility:{scout:[11,.29],carrier:[8,.45],gun:[4,.55],wheelgun:[9,.55],trackgun:[6,.95]},
    vehicleWeapons:{
        crewGun:{attack:5,penetration:0,range:28,interval:1500},
        standard:{attack:16,penetration:6,range:28,interval:1750},
        cannon:{attack:22,penetration:10,range:28,interval:2000}
    },
    artillery:{
        fieldGun:{range:0,interval:3000,pace:0,load:1},
        howitzer:{range:35,interval:3750,pace:-.08,load:2},
        longHowitzer:{range:85,interval:5000,pace:-.22,load:3,level:2}
    }
};
while(balance.provinces.length<100){
    const i=balance.provinces.length;
    balance.provinces.push([5+i%5,['supplies','steel','fuel'][i%3],5+i%6]);
}
