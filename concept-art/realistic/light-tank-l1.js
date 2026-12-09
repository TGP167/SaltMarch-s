'use strict';
// The approved Leopard-1-layout light tank and its role conversions now live in the game as the Light Tracked Chassis
// family: ../../armour-models.js (lightChassisFaces), one source for the map, research previews, Unit Classes and these
// Blender renders. This wrapper keeps the concept scripts' old entry point. Variants map to installed components.
const L1_VARIANTS={
    tank:{turret:'lightTurret',gun:'standard',kit:'secondary',armor:'armor'},
    mineClear:{turret:'mineFlail',gun:'none',kit:'secondary',armor:'armor'},
    thermobaric:{turret:'thermobaric',gun:'none',armor:'armor'}
};
function leopardLightTank({secondary=true,variant='tank'}={}){
    const design={base:'light',...L1_VARIANTS[variant]};
    if(!secondary)design.kit='none';
    return lightChassisFaces(0,design);
}
