// Toyota Prius (XW50, 2016-2018 pre-facelift) published dimensions, in metres, in the game's vehicle frame:
// origin on the ground under the middle of the wheelbase, +z forward, +y up, +x the car's left.
// Sources and grades are in docs/vehicles/REFS.md.
export const SPEC = {
  length: 4.54,
  width: 1.76,
  height: 1.47,
  wheelbase: 2.7,
  frontOverhang: 0.95,
  rearOverhang: 0.89,
  trackFront: 1.53,
  trackRear: 1.54,
  groundClearance: 0.13,
  /** 195/65R15: 381 mm rim + 2 x 126.75 mm section height. */
  tyreDiameter: 0.6345,
  tyreWidth: 0.195,
  rimDiameter: 0.381,
  rimWidth: 0.1651, // 6.5J
  rimOffset: 0.04, // ET40
  pcd: 0.1,
  lugs: 5,
  centreBore: 0.0541,
  discFront: { d: 0.255, t: 0.025 },
  discRear: { d: 0.259, t: 0.009 },
} as const;

export const Z_FRONT = SPEC.wheelbase / 2 + SPEC.frontOverhang; // 2.30
export const Z_REAR = -(SPEC.wheelbase / 2 + SPEC.rearOverhang); // -2.24
export const AXLE_F = SPEC.wheelbase / 2;
export const AXLE_R = -SPEC.wheelbase / 2;
export const HALF_W = SPEC.width / 2;
/** Loaded radius: the free radius less the contact-patch squash. */
export const TYRE_R = SPEC.tyreDiameter / 2;
export const WHEEL_Y = TYRE_R - 0.008;
export const ARCH_R = 0.372;
