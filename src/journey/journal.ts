/** What the traveller has collected, kept in localStorage between visits. */
import { STOPS } from "./shots";
import { PLACES } from "./story";

const KEY = "great-faraway-railway:journal:v1";

export interface Journal {
  /** Beat where the traveller left off, for "Continue the journey". */
  beat: number;
  /** Furthest beat reached; passing a coach stamps its world. */
  maxBeat: number;
  worlds: number[];
  /** Flattened spot ids: worldIndex * 10 + spotIndex. */
  spots: number[];
}

export const emptyJournal = (): Journal => ({ beat: 0, maxBeat: 0, worlds: [], spots: [] });

export function loadJournal(): Journal {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyJournal();
    const d = JSON.parse(raw) as Partial<Journal>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    const ids = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x >= 0) : [];
    const spots = ids(d.spots).filter(
      (id) => Math.floor(id / 10) < PLACES.length && id % 10 < PLACES[Math.floor(id / 10)].spots.length,
    );
    return {
      beat: Math.max(0, num(d.beat)),
      maxBeat: Math.max(0, num(d.maxBeat)),
      worlds: [...new Set(ids(d.worlds).filter((i) => i < PLACES.length))],
      spots: [...new Set(spots)],
    };
  } catch {
    return emptyJournal();
  }
}

export function saveJournal(j: Journal) {
  try {
    localStorage.setItem(KEY, JSON.stringify(j));
  } catch {
    // Private browsing or a full quota: the ride still works without saving.
  }
}

export const spotId = (world: number, spot: number) => world * 10 + spot;
export const hasSpot = (j: Journal, world: number, spot: number) => j.spots.includes(spotId(world, spot));
export const hasWorld = (j: Journal, world: number) => j.worlds.includes(world);

/** Worlds whose coach the film has already passed. */
export const worldsReached = (beat: number) =>
  STOPS.map((s, i) => (beat > s.from + 0.2 ? i : -1)).filter((i) => i >= 0);

export const totalSpots = PLACES.reduce((n, p) => n + p.spots.length, 0);
