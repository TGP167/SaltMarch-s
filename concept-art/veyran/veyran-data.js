'use strict';
// Directorate equivalent for each roster row (rows in ../kestrel/roster-data.js): same role and fitting.
const VEYRAN_FOR=Object.fromEntries(ROSTER.map(r=>{
    const [kind,p]=r.kestrel,map={trooper:'trooper',tank:'tank',gunCar:'gunCar',scout:'scout',carrier:'carrier',fieldPiece:'fieldPiece',artillery:'artillery',craft:'craft'};
    return [r.name,[map[kind],p]];
}));
