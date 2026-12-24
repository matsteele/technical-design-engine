// Number rules the drawing code inherits from its Python original. The golden files hold them.

/** A float sum with error correction (Neumaier), as Python 3.12 adds floats. */
export function sum(values) {
  let total = 0;
  let carry = 0;
  for (const value of values) {
    const next = total + value;
    carry += Math.abs(total) >= Math.abs(value) ? (total - next) + value : (value - next) + total;
    total = next;
  }
  return total + carry;
}

/** toFixed, except that an exact tie goes to the even digit and negative zero keeps its sign. */
export function fixed(value, digits) {
  if (Object.is(value, -0)) return `-${(0).toFixed(digits)}`;
  const halves = Math.abs(value) * 2 ** (digits + 1);
  const isTie = Number.isInteger(halves) && halves % 2 === 1;
  if (!isTie) return value.toFixed(digits);
  const scale = 10 ** digits;
  const below = Math.floor(Math.abs(value) * scale);
  const even = below % 2 === 0 ? below : below + 1;
  return (value < 0 ? '-' : '') + (even / scale).toFixed(digits);
}

export const f0 = (value) => fixed(value, 0);
export const f1 = (value) => fixed(value, 1);
