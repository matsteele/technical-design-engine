// The turning view's camera: what stays put, what stays upright, and where it ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DROP, SPREAD, TURN, TURNED, camera } from '../src/kit.js';

const FLOOR = [[-100, -70], [900, -70], [900, 400], [-100, 400]];
const [CX, CY] = [400, 165];
const near = (a, b, within = 1e-9) => assert.ok(Math.abs(a - b) <= within, `${a} is not ${b}`);
const eye = camera(FLOOR);

test('the middle of the floor keeps its place and its size at every strength', () => {
  for (const s of [0, 0.3, 1]) {
    eye.at(CX, CY, 0, s).forEach((value) => near(value, 0));
    near(eye.scale(CX, CY, s), 1);
  }
});

test('an upright stays upright, and its length does not change with height', () => {
  for (const s of [0, 0.5, 1]) {
    for (const [x, y] of [[-100, -70], [900, 400]]) {
      const [low, mid, high] = [0, 50, 100].map((z) => eye.at(x, y, z, s));
      near(low[0], mid[0]);
      near(low[0], high[0]);
      near(low[1] - mid[1], mid[1] - high[1]);
      near(low[1] - mid[1], 50 * eye.scale(x, y, s));
    }
  }
});

test('the general form holds the note\'s formula', () => {
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  for (const [x, y, z] of [[0, 0, 0], [900, -70, 44], [-100, 400, 120]]) {
    const u = (x - CX) * cos + (y - CY) * sin;
    const v = (y - CY) * cos - (x - CX) * sin;
    for (const s of [0, 1]) {
      const w = 1 + (s * v) / eye.distance;
      const [X, Y] = eye.at(x, y, z, s);
      near(X, u / w);
      near(Y, -(z + DROP * v) / w);
    }
  }
});

test('at strength 0 it is the parallel projection the layout solves in, stretched and sheared', () => {
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  const middle = TURNED.project(CX, CY, 0);
  for (const [x, y, z] of [[0, 0, 0], [700, 90, 44], [-100, 400, 24]]) {
    const [X, Y] = TURNED.project(x, y, z).map((value, i) => value - middle[i]);
    const [a, b] = eye.at(x, y, z, 0);
    near(a, cos * X, 1e-9);
    near(b, Y + DROP * sin * X, 1e-9);
  }
});

test('the far end of a long floor is drawn no smaller than the bound, and the eye comes no nearer than 900', () => {
  const long = [[0, 0], [6000, 0], [6000, 300], [0, 300]];
  const far = camera(long);
  for (const [x, y] of long) assert.ok(far.scale(x, y, 1) >= 1 / (1 + SPREAD) - 1e-9);
  assert.equal(camera([[0, 0], [50, 0], [50, 50], [0, 50]]).distance, 900);
});

test('a screen point of the floor is taken back to the floor', () => {
  for (const s of [0, 1]) {
    for (const [x, y] of [[20, 90], [850, 380]]) {
      const [a, b] = eye.under(eye.at(x, y, 0, s), s);
      near(a, x, 1e-6);
      near(b, y, 1e-6);
    }
  }
});
