// How far two colours look apart: CIEDE2000 (Sharma, Wu and Dalal, 2005).
import { lab } from './phase-colours.js';

const turn = Math.PI / 180;
const angle = (b, a) => ((Math.atan2(b, a) / turn) + 360) % 360;
const faded = (c) => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7));

/** The difference of two [L*, a*, b*]. */
export function labDistance([L1, a1, b1], [L2, a2, b2]) {
  const G = 0.5 * (1 - faded((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2));
  const [x1, x2] = [(1 + G) * a1, (1 + G) * a2];
  const [c1, c2] = [Math.hypot(x1, b1), Math.hypot(x2, b2)];
  const [h1, h2] = [c1 ? angle(b1, x1) : 0, c2 ? angle(b2, x2) : 0];
  const grey = c1 * c2 === 0;
  let apart = grey ? 0 : h2 - h1;
  if (apart > 180) apart -= 360;
  else if (apart < -180) apart += 360;
  const [dL, dC, dH] = [L2 - L1, c2 - c1, 2 * Math.sqrt(c1 * c2) * Math.sin((apart / 2) * turn)];
  const [L, C] = [(L1 + L2) / 2, (c1 + c2) / 2];
  let h = h1 + h2;
  if (!grey) h = Math.abs(h1 - h2) <= 180 ? h / 2 : (h + (h < 360 ? 360 : -360)) / 2;
  const T = 1 - 0.17 * Math.cos((h - 30) * turn) + 0.24 * Math.cos(2 * h * turn)
    + 0.32 * Math.cos((3 * h + 6) * turn) - 0.2 * Math.cos((4 * h - 63) * turn);
  const RT = -Math.sin(2 * 30 * Math.exp(-(((h - 275) / 25) ** 2)) * turn) * 2 * faded(C);
  const SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2);
  const [l, c, m] = [dL / SL, dC / (1 + 0.045 * C), dH / (1 + 0.015 * C * T)];
  return Math.sqrt(l * l + c * c + m * m + RT * c * m);
}

export const de00 = (one, other) => labDistance(lab(one), lab(other));
