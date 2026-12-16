// bcd_7segment.v, in cathode order a..g. Minimized equations also
// define the physical output for the six unspecified BCD input codes.
export function cathodes(input: number) {
  const [w, x, y, z] = [8, 4, 2, 1].map((bit) => Boolean(input & bit));
  const a = (!w && !x && !y && z) || (x && !y && !z);
  const b = (x && !y && z) || (x && y && !z);
  const c = !x && y && !z;
  const d = a || (x && y && z);
  const e = z || (x && !y);
  const f = (!x && y) || (y && z) || (!w && !x && z);
  const g = (!w && !x && !y) || (x && y && z);
  return [a, b, c, d, e, f, g].map(Number).join('');
}
export const digitsEnabled = '1110';
