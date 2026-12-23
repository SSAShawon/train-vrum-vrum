/**
 * The film. Every row is a camera position along the journey; the stage glides
 * through them on smooth curves as the visitor scrolls.
 *
 *  t      screens of scroll from the start
 *  x      place on the line the camera cares about
 *  a      which part of the train that is, measured back from the front buffers
 *  az     degrees around the train: 0 square-on, 90 from ahead, -90 from behind
 *  el     degrees above the horizon
 *  d      distance
 *  y, fx  raise the subject, or slide it along the train
 *  u,v    where the subject sits in frame, -1..1
 *  pd,pv  portrait screens: distance multiplier and vertical placement
 */
export interface Shot {
  t: number;
  x: number;
  a: number;
  az: number;
  el: number;
  d: number;
  y: number;
  fx?: number;
  fov?: number;
  u?: number;
  v?: number;
  pd?: number;
  pv?: number;
}

const C = (i: number) => 21.35 + i * 9.75;

export const SHOTS: Shot[] = [
  // Overture: the lake before dawn
  { t: 0, x: 34.7, a: 5.3, az: 43, el: 6.4, d: 30, y: 2.0, fx: 0.6, fov: 34, u: -0.08, v: -0.36, pd: 1.3, pv: -0.42 },
  { t: 0.6, x: 37, a: 5.3, az: 34, el: 3.4, d: 17, y: 2.2, fx: 0.6, fov: 34, v: -0.1, pd: 1.3, pv: -0.1 },
  { t: 1.15, x: 60, a: 6.6, az: 8, el: 2.4, d: 10.4, y: 1.9, fov: 36, v: -0.06, pd: 1.3 },
  { t: 1.7, x: 98, a: 14, az: -14, el: 6, d: 17, y: 2.2, fov: 36, pd: 1.2 },
  { t: 2.1, x: 124, a: 18, az: -8, el: 6, d: 19, y: 2.2, fov: 36, pd: 1.2 },

  // The Alpine Express
  { t: 2.75, x: 178, a: C(0), az: 10, el: 5, d: 42, y: 1.0, fov: 36, v: -0.1, pd: 1.15, pv: -0.12 },
  { t: 3.35, x: 238, a: C(0), az: 26, el: 9, d: 31, y: 2.4, fov: 36, v: -0.22, pd: 1.2 },
  { t: 3.85, x: 278, a: C(0), az: 16, el: 6, d: 15, y: 2.4, fov: 35, v: -0.3, pd: 1.4, pv: -0.32 },
  { t: 4.1, x: 282, a: C(0), az: 9, el: 5, d: 12.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 5.0, x: 282, a: C(0), az: -8, el: 4.4, d: 11.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 5.45, x: 306, a: C(0), az: -20, el: 8, d: 18, y: 2.4, fov: 36, v: -0.12, pd: 1.25 },
  { t: 5.85, x: 344, a: C(0) + 3, az: 26, el: 4, d: 7, y: 2.5, fov: 48, pd: 1 },
  { t: 6.2, x: 372, a: C(0) + 6, az: 40, el: 3, d: 6.8, y: 2.5, fov: 52, pd: 1 },
  { t: 6.55, x: 402, a: C(1), az: 16, el: 3, d: 6.4, y: 2.4, fov: 44, pd: 1 },

  // The Enchanted Forest
  { t: 7.1, x: 452, a: C(1), az: 4, el: 9, d: 27, y: 4.6, fov: 44, v: -0.24, pd: 1.15 },
  { t: 7.7, x: 484, a: C(1), az: -16, el: 7, d: 17, y: 2.6, fov: 37, v: -0.28, pd: 1.3, pv: -0.32 },
  { t: 8.0, x: 494, a: C(1), az: -10, el: 5, d: 12.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 8.9, x: 494, a: C(1), az: 9, el: 4.2, d: 11.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 9.35, x: 520, a: C(1), az: 20, el: 5, d: 15, y: 2.6, fov: 38, v: -0.1, pd: 1.2 },
  { t: 9.8, x: 566, a: C(1) + 3, az: 4, el: 3, d: 7.6, y: 2.6, fov: 44, pd: 1 },
  { t: 10.15, x: 598, a: C(1) + 6, az: 10, el: 5, d: 10, y: 2.4, fov: 42, pd: 1.1 },

  // The Coastal Line
  { t: 10.75, x: 664, a: C(2), az: 10, el: 10, d: 47, y: 0, fov: 38, v: -0.12, pd: 1.15 },
  { t: 11.35, x: 702, a: C(2), az: 16, el: 15, d: 26, y: 2.4, fov: 37, v: -0.3, pd: 1.25 },
  { t: 11.7, x: 717, a: C(2), az: 12, el: 11, d: 13.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 11.85, x: 718, a: C(2), az: 10, el: 10.5, d: 12.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 12.75, x: 718, a: C(2), az: -8, el: 9.5, d: 12.2, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 13.25, x: 750, a: C(2), az: -26, el: 10, d: 26, y: 2.4, fov: 37, v: -0.14, pd: 1.2 },
  { t: 13.8, x: 848, a: C(2) + 6, az: 12, el: 5, d: 8.4, y: 2.5, fov: 44, pd: 1 },

  // The Desert Route
  { t: 14.4, x: 918, a: C(3), az: -6, el: 11, d: 46, y: 2, fov: 40, v: -0.3, pd: 1.15 },
  { t: 15.0, x: 940, a: C(3), az: 12, el: 7, d: 23, y: 2.4, fov: 36, v: -0.28, pd: 1.25 },
  { t: 15.4, x: 955, a: C(3), az: -10, el: 4.6, d: 12.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 16.3, x: 955, a: C(3), az: 8, el: 4.2, d: 11.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 16.8, x: 990, a: C(3), az: 26, el: 9, d: 28, y: 2.4, fov: 37, v: -0.16, pd: 1.2 },
  { t: 17.4, x: 1088, a: C(3) + 6, az: -6, el: 5, d: 14, y: 2.4, fov: 38, pd: 1.15 },

  // The Midnight City
  { t: 18.0, x: 1146, a: C(4), az: 20, el: 5, d: 44, y: 2, fov: 40, v: -0.24, pd: 1.15 },
  { t: 18.6, x: 1186, a: C(4), az: -14, el: 8, d: 24, y: 2.4, fov: 38, v: -0.28, pd: 1.25 },
  { t: 19.0, x: 1201, a: C(4), az: 10, el: 4.6, d: 12.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 19.9, x: 1201, a: C(4), az: -8, el: 4.2, d: 11.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 20.4, x: 1236, a: C(4), az: -28, el: 8, d: 24, y: 2.6, fov: 38, v: -0.16, pd: 1.2 },
  { t: 21.0, x: 1346, a: C(4) - 10, az: 10, el: 6, d: 18, y: 2.4, fov: 38, pd: 1.15 },

  // The Skyflower Valley: up into the islands, past the moonpetal and the cloudfall
  { t: 21.55, x: 1385, a: C(5), az: 14, el: 8, d: 42, y: 2, fov: 38, v: -0.22, pd: 1.15 },
  { t: 22.1, x: 1418, a: C(5), az: -12, el: 11, d: 24, y: 2.4, fov: 37, v: -0.28, pd: 1.25 },
  { t: 22.45, x: 1448, a: C(5), az: 10, el: 6, d: 12.6, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 23.35, x: 1448, a: C(5), az: -8, el: 5.5, d: 11.8, y: 2.3, fov: 35, v: -0.32, pd: 1.42, pv: -0.34 },
  { t: 23.85, x: 1490, a: C(5), az: 24, el: 9, d: 26, y: 2.4, fov: 37, v: -0.14, pd: 1.2 },
  { t: 24.45, x: 1540, a: C(5) + 6, az: 8, el: 6, d: 14, y: 2.4, fov: 40, pd: 1.1 },
  { t: 24.9, x: 1580, a: C(5) - 6, az: -18, el: 8, d: 30, y: 2.6, fov: 38, v: -0.1, pd: 1.15 },

  // The terminus above the clouds: over the roof, down through the glass, along
  // the platform, and out under the great arch. The last frame rhymes with the first.
  { t: 25.3, x: 1660, a: 30, az: -30, el: 8, d: 52, y: 4, fov: 38, v: -0.1, pd: 1.1 },
  { t: 26.0, x: 1718, a: 26, az: -46, el: 17, d: 84, y: 8, fov: 38, v: -0.12, pd: 1.1 },
  { t: 26.7, x: 1752, a: 20, az: 16, el: 5, d: 7.6, y: 2.6, fov: 52, v: -0.04, pd: 1 },
  { t: 27.1, x: 1783, a: 12, az: 46, el: 4, d: 8, y: 2.6, fov: 52, pd: 1 },
  { t: 27.35, x: 1802, a: 8.5, az: 58, el: 4, d: 13, y: 2.6, fov: 44, pd: 1 },
  { t: 27.9, x: 1820, a: 5.3, az: 44, el: 4.6, d: 32, y: 2.6, fx: 0.6, fov: 35, u: -0.1, v: -0.32, pd: 1.25, pv: -0.36 },
  { t: 28.3, x: 1820.01, a: 5.3, az: 42, el: 4.4, d: 31, y: 2.6, fx: 0.6, fov: 35, u: -0.1, v: -0.32, pd: 1.25, pv: -0.36 },
];

/** While the film is inside one of these, that coach is awake and its door open. */
export const STOPS = [
  { from: 3.7, open: 4.2, to: 5.2, at: 4.5 },
  { from: 7.6, open: 8.1, to: 9.1, at: 8.4 },
  { from: 11.45, open: 11.95, to: 12.95, at: 12.25 },
  { from: 15.0, open: 15.5, to: 16.5, at: 15.8 },
  { from: 18.6, open: 19.1, to: 20.1, at: 19.4 },
  { from: 22.1, open: 22.6, to: 23.6, at: 22.9 },
];

export const LENGTH = SHOTS[SHOTS.length - 1].t;
