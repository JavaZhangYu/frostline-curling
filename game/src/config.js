// Frostline Curling — shared constants. All distances are metres on a club sheet,
// y grows from the delivery hack (y = 0) toward the far house.

export const SHEET = {
  width: 4.75, // playing width between the side lines
  hackY: 2.0, // where a delivered stone starts
  hogY: 29.4, // far hog line: a stone must fully cross it to stay in play
  teeY: 36.0, // centre of the house
  backY: 37.83, // back line: fully past it and a stone is out
  topY: 39.2, // end of the sheet behind the house
  houseR: 1.83, // outer ring of the house
  buttonR: 0.15,
  stoneR: 0.145,
};

export const PHYSICS = {
  friction: 0.138, // base deceleration, m/s^2
  sweepFriction: 0.099, // deceleration while the stone is being swept
  curlRate: 0.009, // lateral acceleration per unit of spin at low speed (a spin-1 draw curls about 0.7 m)
  sweepCurlKeep: 0.55, // sweeping also straightens the stone
  restitution: 0.96, // stone-on-stone bounce kept
  stopSpeed: 0.03, // below this a stone is at rest
  maxThrowSpeed: 4.9, // a full-power takeout
  drawSpeed: 3.12, // roughly the speed that dies on the tee from the hack
};

export const MATCH = {
  ends: 6,
  stonesPerTeam: 8,
  teamNames: ['You', 'Skip Blizzard'],
  teamColors: ['red', 'yellow'],
};

export const STEP = 1 / 240; // physics sub-step, seconds
