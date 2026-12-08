// Handling specs per vehicle class for the per-wheel car model (vehicleDynamics.ts, carPhysics.ts).
// All SI: metres, seconds, kilograms, radians, newtons. Speeds in m/s unless a name says km/h.
//
// The vocabulary follows what arcade-sim games expose for tuning: drive layout and bias, a traction
// curve (peak grip, sliding grip, the slip where it peaks), brake force and bias, handbrake force,
// suspension frequency / damping / travel, anti-roll, an engine (peak torque, redline) and a gearbox.

export type VehicleClass = 'hatch' | 'sedan' | 'taxi' | 'suv' | 'premium' | 'sports' | 'van' | 'lorry' | 'bus' | 'busDouble' | 'police' | 'motorbike';
export type DriveLayout = 'FWD' | 'RWD' | 'AWD';

export interface VehicleSpec {
  cls: VehicleClass;
  /** Kerb mass with a driver (kg). */
  mass: number;
  /** Collision box half extents (m). */
  halfWid: number;
  halfLen: number;
  /** Distance from the centre of mass to the front / rear axle (m): sets the static weight split. */
  cgToFront: number;
  cgToRear: number;
  cgHeight: number;
  /** Half the track width (m). The model's own wheels override it when they are tagged. */
  halfTrack: number;
  wheelR: number;

  // ---- powertrain
  drive: DriveLayout;
  /** AWD only: share of drive torque sent to the front axle. */
  driveBiasFront: number;
  /** Peak engine torque (N m), redline and idle (rpm). */
  torque: number;
  redline: number;
  idle: number;
  /** Forward gear count, and the road speed (km/h) at the redline in first and in top gear. */
  gears: number;
  firstGearKmh: number;
  topGearKmh: number;
  /** Seconds the drive is interrupted by a gear change. */
  shiftTime: number;
  /** Nominal top speed (m/s) for the camera and HUD scales; the real one comes out of power against drag. */
  topSpeed: number;
  reverseSpeed: number;
  /** Aerodynamic drag: force = dragArea * v^2 (N per (m/s)^2), i.e. 0.5 * rho * Cd * A. */
  dragArea: number;
  /** Limited-slip effect across a driven axle, 0 (open) .. 1 (locked). */
  lsd: number;

  // ---- brakes
  /** Deceleration (g) the brakes could give if the tyres held, share on the front axle, handbrake (g, rears). */
  brakeG: number;
  brakeBias: number;
  handbrakeG: number;
  /** Extra yaw acceleration (rad/s²) while steering with the handbrake on. */
  handbrakeTurn: number;

  // ---- tyres
  /** Peak friction coefficient, front grip relative to rear (above 1 = pointier), slip angle (rad) and slip ratio at the peak. */
  grip: number;
  gripBiasFront: number;
  peakSlip: number;
  peakRatio: number;
  /** Fraction of peak grip left when fully sliding (lower = looser). */
  slideGrip: number;
  /** How much grip a tyre loses per unit of extra load (load sensitivity). */
  loadSens: number;

  // ---- suspension
  /** Ride frequency (Hz) front / rear, damping ratio, bump travel (m), anti-roll (extra roll stiffness as a fraction of the springs') front / rear. */
  rideHzF: number;
  rideHzR: number;
  dampRatio: number;
  travel: number;
  antiRollF: number;
  antiRollR: number;

  // ---- steering and assists
  /** Lock (rad) at a standstill, how fast the wheels turn (rad/s). */
  steerLock: number;
  steerRate: number;
  /** 0..1: how strongly the wheels turn themselves toward a slide (counter-steer help). */
  counterSteer: number;
  /** 0..1: traction control (0 = free wheelspin) and yaw stability help (0 = none). */
  tc: number;
  stability: number;
}

const base: VehicleSpec = {
  cls: 'sedan',
  mass: 1380,
  halfWid: 0.92,
  halfLen: 2.3,
  cgToFront: 1.12,
  cgToRear: 1.58,
  cgHeight: 0.55,
  halfTrack: 0.78,
  wheelR: 0.33,
  drive: 'FWD',
  driveBiasFront: 0.4,
  torque: 240,
  redline: 6500,
  idle: 800,
  gears: 6,
  firstGearKmh: 54,
  topGearKmh: 235,
  shiftTime: 0.2,
  topSpeed: 52,
  reverseSpeed: 9,
  dragArea: 0.62,
  lsd: 0.25,
  brakeG: 1.25,
  brakeBias: 0.66,
  handbrakeG: 1.6,
  handbrakeTurn: 2.2,
  grip: 1.06,
  gripBiasFront: 0.97,
  peakSlip: 0.15,
  peakRatio: 0.11,
  slideGrip: 0.8,
  loadSens: 0.1,
  rideHzF: 1.45,
  rideHzR: 1.6,
  dampRatio: 0.42,
  travel: 0.11,
  antiRollF: 0.55,
  antiRollR: 0.3,
  steerLock: 0.62,
  steerRate: 5.5,
  counterSteer: 0.85,
  tc: 0.55,
  stability: 0.7,
};

export const VEHICLE_SPECS: Record<VehicleClass, VehicleSpec> = {
  // Corolla Altis / Civic sized saloon, front-drive.
  sedan: base,
  // Jazz / Swift sized: light, nippy, a little less grip and power.
  hatch: { ...base, cls: 'hatch', mass: 1120, halfLen: 2.05, cgToFront: 1.0, cgToRear: 1.5, torque: 168, firstGearKmh: 50, topGearKmh: 215, topSpeed: 48, dragArea: 0.58, grip: 1.02, rideHzF: 1.5, rideHzR: 1.7, steerRate: 6 },
  // Comfort / Ioniq style cab: soft, safe, front-drive, tuned for a full day's shift not lap times.
  taxi: { ...base, cls: 'taxi', mass: 1520, torque: 222, topGearKmh: 220, topSpeed: 50, grip: 1.0, rideHzF: 1.3, rideHzR: 1.45, dampRatio: 0.38, antiRollF: 0.45, antiRollR: 0.25, tc: 0.65, stability: 0.8, dragArea: 0.66 },
  // Harrier / Tucson sized: taller, heavier, all-wheel drive.
  suv: { ...base, cls: 'suv', mass: 1850, halfWid: 0.96, cgHeight: 0.68, drive: 'AWD', driveBiasFront: 0.55, torque: 300, topGearKmh: 225, topSpeed: 50, dragArea: 0.8, grip: 1.0, rideHzF: 1.3, rideHzR: 1.45, travel: 0.14, tc: 0.6 },
  // 3-series / C-class sized executive saloon: rear-drive, strong, tidy until provoked, then happy to slide.
  premium: {
    ...base, cls: 'premium', mass: 1620, cgToFront: 1.32, cgToRear: 1.38, cgHeight: 0.52, drive: 'RWD', torque: 400, redline: 6800, gears: 8,
    firstGearKmh: 58, topGearKmh: 300, shiftTime: 0.15, topSpeed: 62, dragArea: 0.56, lsd: 0.5, brakeG: 1.35, brakeBias: 0.62, grip: 1.12, gripBiasFront: 1.0,
    slideGrip: 0.82, rideHzF: 1.6, rideHzR: 1.75, dampRatio: 0.46, antiRollF: 0.7, antiRollR: 0.4, steerRate: 6, counterSteer: 0.9, tc: 0.25, stability: 0.62, handbrakeTurn: 2.3,
  },
  // The parked sports car: rear-drive, sharp, loose when provoked.
  sports: {
    ...base, cls: 'sports', mass: 1420, cgToFront: 1.38, cgToRear: 1.32, cgHeight: 0.45, drive: 'RWD', torque: 520, redline: 7600, gears: 7,
    firstGearKmh: 68, topGearKmh: 300, shiftTime: 0.1, topSpeed: 72, dragArea: 0.5, lsd: 0.6, brakeG: 1.5, brakeBias: 0.6, grip: 1.28, gripBiasFront: 1.0,
    peakSlip: 0.13, slideGrip: 0.82, rideHzF: 1.9, rideHzR: 2.1, dampRatio: 0.5, travel: 0.08, antiRollF: 0.8, antiRollR: 0.5, steerRate: 6.5, counterSteer: 0.9, tc: 0.15, stability: 0.6, handbrakeTurn: 2.4,
  },
  // SPF fast-response car: all-wheel drive, stiff, strong brakes.
  police: {
    ...base, cls: 'police', mass: 1650, drive: 'AWD', driveBiasFront: 0.4, torque: 365, firstGearKmh: 60, topGearKmh: 250, topSpeed: 58, lsd: 0.4,
    brakeG: 1.4, grip: 1.15, rideHzF: 1.6, rideHzR: 1.75, dampRatio: 0.46, antiRollF: 0.7, antiRollR: 0.4, tc: 0.4, stability: 0.75, dragArea: 0.62,
  },
  // HiAce / MPV: rear-drive van, tall, soft, rolls a lot.
  van: {
    ...base, cls: 'van', mass: 2050, halfWid: 1.0, halfLen: 2.45, cgToFront: 1.25, cgToRear: 1.45, cgHeight: 0.8, drive: 'RWD', torque: 280, redline: 4800,
    gears: 5, firstGearKmh: 40, topGearKmh: 175, shiftTime: 0.28, topSpeed: 42, dragArea: 0.9, brakeG: 1.05, grip: 0.94, slideGrip: 0.84, rideHzF: 1.25, rideHzR: 1.4,
    dampRatio: 0.36, travel: 0.14, antiRollF: 0.4, antiRollR: 0.2, steerRate: 4.5, tc: 0.7, stability: 0.85, handbrakeTurn: 1.6,
  },
  // Isuzu N-series light lorry, loaded: rear-drive diesel, slow steering, long stops.
  lorry: {
    ...base, cls: 'lorry', mass: 5400, halfWid: 1.05, halfLen: 2.9, cgToFront: 1.55, cgToRear: 1.75, cgHeight: 1.0, halfTrack: 0.85, wheelR: 0.42, drive: 'RWD',
    torque: 430, redline: 3400, idle: 650, gears: 6, firstGearKmh: 22, topGearKmh: 125, shiftTime: 0.4, topSpeed: 32, reverseSpeed: 6, dragArea: 2.0, lsd: 0.3,
    brakeG: 0.85, brakeBias: 0.6, handbrakeG: 1.1, grip: 0.84, gripBiasFront: 0.95, peakSlip: 0.17, slideGrip: 0.86, rideHzF: 1.35, rideHzR: 1.55, dampRatio: 0.35,
    travel: 0.14, antiRollF: 0.5, antiRollR: 0.3, steerLock: 0.66, steerRate: 3.2, counterSteer: 0.7, tc: 0.8, stability: 0.9, handbrakeTurn: 1.0,
  },
  // 12 m single-deck city bus (rear engine, rear-drive), a few passengers aboard.
  bus: {
    ...base, cls: 'bus', mass: 13500, halfWid: 1.25, halfLen: 6.0, cgToFront: 3.3, cgToRear: 2.6, cgHeight: 1.25, halfTrack: 1.02, wheelR: 0.5, drive: 'RWD',
    torque: 1500, redline: 2300, idle: 600, gears: 6, firstGearKmh: 15, topGearKmh: 98, shiftTime: 0.5, topSpeed: 25, reverseSpeed: 5, dragArea: 4.5, lsd: 0.3,
    brakeG: 0.75, brakeBias: 0.55, handbrakeG: 1.0, grip: 0.78, gripBiasFront: 0.95, peakSlip: 0.18, slideGrip: 0.88, rideHzF: 1.15, rideHzR: 1.3, dampRatio: 0.34,
    travel: 0.16, antiRollF: 0.6, antiRollR: 0.4, steerLock: 0.78, steerRate: 2.4, counterSteer: 0.6, tc: 0.9, stability: 1, handbrakeTurn: 0.4,
  },
  // 12 m double-decker: the same running gear carrying five more tonnes much higher up.
  busDouble: {
    ...base, cls: 'busDouble', mass: 18500, halfWid: 1.25, halfLen: 6.2, cgToFront: 3.4, cgToRear: 2.6, cgHeight: 1.7, halfTrack: 1.02, wheelR: 0.5, drive: 'RWD',
    torque: 1700, redline: 2300, idle: 600, gears: 6, firstGearKmh: 14, topGearKmh: 92, shiftTime: 0.55, topSpeed: 23, reverseSpeed: 5, dragArea: 5.2, lsd: 0.3,
    brakeG: 0.7, brakeBias: 0.55, handbrakeG: 1.0, grip: 0.76, gripBiasFront: 0.95, peakSlip: 0.18, slideGrip: 0.88, rideHzF: 1.05, rideHzR: 1.2, dampRatio: 0.32,
    travel: 0.16, antiRollF: 0.8, antiRollR: 0.55, steerLock: 0.78, steerRate: 2.2, counterSteer: 0.6, tc: 0.9, stability: 1, handbrakeTurn: 0.3,
  },
  // 150 cc class scooter / small motorcycle with a rider.
  motorbike: {
    ...base, cls: 'motorbike', mass: 230, halfWid: 0.4, halfLen: 1.05, cgToFront: 0.72, cgToRear: 0.68, cgHeight: 0.12, halfTrack: 0.4, wheelR: 0.3, drive: 'RWD',
    torque: 52, redline: 9500, idle: 1300, gears: 5, firstGearKmh: 48, topGearKmh: 165, shiftTime: 0.12, topSpeed: 40, reverseSpeed: 2, dragArea: 0.32, lsd: 1,
    brakeG: 1.05, brakeBias: 0.62, handbrakeG: 1.2, grip: 1.08, gripBiasFront: 1, slideGrip: 0.82, rideHzF: 2.0, rideHzR: 2.2, dampRatio: 0.5, travel: 0.09,
    antiRollF: 1, antiRollR: 1, steerLock: 0.5, steerRate: 5, tc: 0.5, stability: 0.9, handbrakeTurn: 1.5,
  },
};

/** Pick a handling class from what the engine knows about the vehicle. */
export function classifyVehicle(o: { id: string; isSports?: boolean; isTaxi?: boolean; bus?: { halfLen: number; halfWid: number } | null; busDouble?: boolean; fleetStyle?: string }): VehicleSpec {
  if (o.bus) {
    const s = o.busDouble ? VEHICLE_SPECS.busDouble : VEHICLE_SPECS.bus;
    return { ...s, halfLen: o.bus.halfLen, halfWid: o.bus.halfWid };
  }
  if (/^police/.test(o.id)) return VEHICLE_SPECS.police;
  if (o.isSports) return VEHICLE_SPECS.sports;
  if (o.fleetStyle === 'premium' || /-gt$/.test(o.id)) return VEHICLE_SPECS.premium;
  if (o.fleetStyle === 'motorcycle') return VEHICLE_SPECS.motorbike;
  if (o.fleetStyle === 'lorry') return VEHICLE_SPECS.lorry;
  if (o.fleetStyle === 'van' || o.fleetStyle === 'mpv') return VEHICLE_SPECS.van;
  if (o.isTaxi) return VEHICLE_SPECS.taxi;
  if (o.fleetStyle === 'suv') return VEHICLE_SPECS.suv;
  if (o.fleetStyle === 'hatch' || o.fleetStyle === 'prius') return VEHICLE_SPECS.hatch;
  return VEHICLE_SPECS.sedan;
}
