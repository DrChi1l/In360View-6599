/** The entire rectangular artwork fits inside the circle, with a 12% radial margin. */
export function circularLogoSize(width: number, height: number, diameter: number) {
  const scale = diameter * 0.88 / Math.hypot(width, height);
  return { width: width * scale, height: height * scale };
}
export const COVER_LOGO_DIAMETER = 190; // 5 × the former 38pt height limit
export const FOOTER_LOGO_DIAMETER = 36;
