// Handling specs per vehicle class for the arcade car model (carPhysics.ts).
// All SI: metres, seconds, kilograms, radians. Speeds in m/s.

export type VehicleClass = 'sedan' | 'taxi' | 'sports' | 'van' | 'lorry' | 'bus' | 'police' | 'motorbike';

export interface VehicleSpec {
  cls: VehicleClass;
  mass: number;
  /** Collision box half extents (m). */
  halfWid: number;
  halfLen: number;
  /** Distance from the centre of mass to the front / rear axle (m). */
  cgToFront: number;
  cgToRear: number;
  cgHeight: number;
  /** Top speed forward / in reverse (m/s). */
  topSpeed: number;
  reverseSpeed: number;
  /** Peak engine acceleration from rest (m/s²) and braking (m/s²). */
  accel: number;
  brake: number;
  /** Tyre friction coefficient (lateral grip, in g) and the slip angle (rad) where it peaks. */
  grip: number;
  peakSlip: number;
  /** Fraction of grip left once a tyre is fully sliding (lower = looser, more drift). */
  slideGrip: number;
  /** Rear lateral grip multiplier with the handbrake on. */
  handbrakeGrip: number;
  /** Steering lock (rad) at a standstill, how fast the wheel turns (rad/s), and the speed (m/s) at which lock halves. */
  steerLock: number;
  steerRate: number;
  steerHalfSpeed: number;
  /** Body motion: roll / pitch (rad per m/s² of acceleration) and spring frequency (Hz). */
  rollGain: number;
  pitchGain: number;
  bodyHz: number;
  /** Gear count (forward). */
  gears: number;
  /** Wheel radius (m) for the spin visual. */
  wheelR: number;
}

const base: VehicleSpec = {
  cls: 'sedan',
  mass: 1450,
  halfWid: 0.92,
  halfLen: 2.3,
  cgToFront: 1.25,
  cgToRear: 1.45,
  cgHeight: 0.55,
  topSpeed: 40, // 144 km/h
  reverseSpeed: 9,
  accel: 8.2,
  brake: 14,
  grip: 1.35,
  peakSlip: 0.16,
  slideGrip: 0.72,
  handbrakeGrip: 0.34,
  steerLock: 0.62,
  steerRate: 3.6,
  steerHalfSpeed: 19,
  rollGain: 0.0105,
  pitchGain: 0.0085,
  bodyHz: 1.6,
  gears: 5,
  wheelR: 0.33,
};

export const VEHICLE_SPECS: Record<VehicleClass, VehicleSpec> = {
  sedan: base,
  taxi: { ...base, cls: 'taxi', topSpeed: 38, accel: 7.6, grip: 1.3 },
  sports: { ...base, cls: 'sports', mass: 1350, topSpeed: 50, accel: 11.5, brake: 16, grip: 1.55, slideGrip: 0.7, rollGain: 0.007, pitchGain: 0.006, bodyHz: 2.0, gears: 6, steerHalfSpeed: 24, cgHeight: 0.45 },
  police: { ...base, cls: 'police', mass: 1600, topSpeed: 45, accel: 9.6, brake: 15, grip: 1.45, gears: 5, steerHalfSpeed: 21 },
  van: { ...base, cls: 'van', mass: 2100, halfWid: 1.0, halfLen: 2.45, topSpeed: 33, accel: 6.0, brake: 11, grip: 1.15, slideGrip: 0.78, handbrakeGrip: 0.42, rollGain: 0.016, pitchGain: 0.011, bodyHz: 1.3, cgHeight: 0.8, steerHalfSpeed: 16 },
  lorry: { ...base, cls: 'lorry', mass: 3600, halfWid: 1.05, halfLen: 2.9, cgToFront: 1.4, cgToRear: 1.9, topSpeed: 28, accel: 4.6, brake: 9.5, grip: 1.0, slideGrip: 0.8, handbrakeGrip: 0.5, rollGain: 0.02, pitchGain: 0.013, bodyHz: 1.15, cgHeight: 1.0, steerLock: 0.58, steerRate: 2.8, steerHalfSpeed: 14, wheelR: 0.42 },
  bus: { ...base, cls: 'bus', mass: 12000, halfWid: 1.25, halfLen: 6.0, cgToFront: 3.0, cgToRear: 2.6, topSpeed: 21, reverseSpeed: 5, accel: 3.0, brake: 7.5, grip: 0.85, slideGrip: 0.85, handbrakeGrip: 0.7, steerLock: 0.6, steerRate: 2.0, steerHalfSpeed: 12, rollGain: 0.022, pitchGain: 0.012, bodyHz: 0.95, cgHeight: 1.3, gears: 4, wheelR: 0.5 },
  motorbike: { ...base, cls: 'motorbike', mass: 260, halfWid: 0.4, halfLen: 1.05, cgToFront: 0.7, cgToRear: 0.7, topSpeed: 46, accel: 11, brake: 13, grip: 1.2, steerLock: 0.5, steerHalfSpeed: 18, rollGain: 0.05, pitchGain: 0.01, gears: 6, wheelR: 0.3 },
};

/** Pick a handling class from what the engine knows about the vehicle. */
export function classifyVehicle(o: { id: string; isSports?: boolean; isTaxi?: boolean; bus?: { halfLen: number; halfWid: number } | null; fleetStyle?: string }): VehicleSpec {
  if (o.bus) {
    const s = VEHICLE_SPECS.bus;
    return { ...s, halfLen: o.bus.halfLen, halfWid: o.bus.halfWid, cgToFront: o.bus.halfLen * 0.5, cgToRear: o.bus.halfLen * 0.45 };
  }
  if (/^police/.test(o.id)) return VEHICLE_SPECS.police;
  if (o.isSports) return VEHICLE_SPECS.sports;
  if (o.fleetStyle === 'motorcycle') return VEHICLE_SPECS.motorbike;
  if (o.fleetStyle === 'lorry') return VEHICLE_SPECS.lorry;
  if (o.fleetStyle === 'van' || o.fleetStyle === 'mpv') return VEHICLE_SPECS.van;
  if (o.isTaxi) return VEHICLE_SPECS.taxi;
  return VEHICLE_SPECS.sedan;
}
