// Map units: ora serrata = 1.0. Axes: x to screen-right, y UP (superior). The global map is drawn
// as the examiner facing the patient (fundus-photo orientation): OD nasal = screen right.

export type Eye = "OD" | "OS";
export interface Pt {
  x: number;
  y: number;
}

export const R_MACULA = 0.12;
export const R_POSTERIOR_POLE = 0.35;
export const R_EQUATOR = 0.6;
export const R_PERIPHERY = 0.9;
export const R_ORA = 1.0;
export const R_PARS_PLANA = 1.2;
export const VIEWPORT_RADIUS = 0.45;
/**
 * With a 90D lens and eccentric gaze the lens edge reaches the equator to just anterior to it;
 * the ora serrata is not seen without scleral depression.
 */
export const R_GAZE_REACH = 0.7;
export const GAZE_DISTANCE = R_GAZE_REACH - VIEWPORT_RADIUS;
export const DISC_OFFSET = 0.2;
export const DISC_RADIUS = 0.06;

export type Gaze = "atas-kanan" | "atas" | "atas-kiri" | "kanan" | "primer" | "kiri" | "bawah-kanan" | "bawah" | "bawah-kiri";

/**
 * Direction the patient looks, from the patient's own point of view. Looking up shows superior retina;
 * looking to the patient's right shows the retina on the patient's right, which is screen-left on a
 * map drawn facing the patient.
 */
const GAZE_VECTOR: Record<Gaze, Pt> = {
  "atas-kanan": { x: -1, y: 1 },
  atas: { x: 0, y: 1 },
  "atas-kiri": { x: 1, y: 1 },
  kanan: { x: -1, y: 0 },
  primer: { x: 0, y: 0 },
  kiri: { x: 1, y: 0 },
  "bawah-kanan": { x: -1, y: -1 },
  bawah: { x: 0, y: -1 },
  "bawah-kiri": { x: 1, y: -1 },
};

export function gazeOffset(gaze: Gaze): Pt {
  const v = GAZE_VECTOR[gaze];
  const len = Math.hypot(v.x, v.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: (v.x / len) * GAZE_DISTANCE, y: (v.y / len) * GAZE_DISTANCE };
}

/** PRD optical inversion: the 90D/78D image is real and inverted on both axes. */
export function localToGlobal(local: Pt, gaze: Gaze): Pt {
  const g = gazeOffset(gaze);
  return { x: g.x - local.x, y: g.y - local.y };
}

export function globalToLocal(global: Pt, gaze: Gaze): Pt {
  const g = gazeOffset(gaze);
  return { x: g.x - global.x, y: g.y - global.y };
}

export function discCenter(eye: Eye): Pt {
  return { x: eye === "OD" ? DISC_OFFSET : -DISC_OFFSET, y: 0 };
}

/** Anatomical name of the side a horizontal screen direction points to, for this eye. */
export function horizontalSide(screenDx: number, eye: Eye): "nasal" | "temporal" {
  const nasalIsRight = eye === "OD";
  return screenDx > 0 === nasalIsRight ? "nasal" : "temporal";
}

export function gazeSubLabel(gaze: Gaze, eye: Eye): string {
  const v = GAZE_VECTOR[gaze];
  if (v.x === 0 && v.y === 0) return "Kutub posterior";
  const side = v.x !== 0 ? horizontalSide(v.x, eye) : "";
  if (v.y !== 0 && side) return `${v.y > 0 ? "Supero" : "Infero"}${side}`;
  if (v.y !== 0) return v.y > 0 ? "Superior" : "Inferior";
  return side === "nasal" ? "Nasal" : "Temporal";
}

// Canonical circular order used for adjacency and for "dari A hingga B" phrasing.
export const SECTORS = [
  "superior",
  "superonasal",
  "nasal",
  "inferonasal",
  "inferior",
  "inferotemporal",
  "temporal",
  "superotemporal",
] as const;
export type Sector = (typeof SECTORS)[number];

export const ZONES = [
  "area makula",
  "kutub posterior",
  "mid-perifer",
  "perifer",
  "perifer dekat ora serrata",
  "pars plana",
] as const;
export type Zone = (typeof ZONES)[number];

export function zoneOf(p: Pt): Zone {
  const r = Math.hypot(p.x, p.y);
  if (r < R_MACULA) return "area makula";
  if (r < R_POSTERIOR_POLE) return "kutub posterior";
  if (r < R_EQUATOR) return "mid-perifer";
  if (r < R_PERIPHERY) return "perifer";
  if (r <= R_ORA) return "perifer dekat ora serrata";
  return "pars plana";
}

export function sectorOf(p: Pt, eye: Eye): Sector {
  // Work in "nasal-positive" space so both eyes share one table.
  const nx = eye === "OD" ? p.x : -p.x;
  const deg = ((Math.atan2(p.y, nx) * 180) / Math.PI + 360) % 360;
  const idx = Math.round(deg / 45) % 8; // 0 = nasal, 2 = superior, 4 = temporal, 6 = inferior
  const byAngle: Sector[] = ["nasal", "superonasal", "superior", "superotemporal", "temporal", "inferotemporal", "inferior", "inferonasal"];
  return byAngle[idx];
}

export function classifyPoint(p: Pt, eye: Eye): { sector: Sector | null; zone: Zone } {
  const zone = zoneOf(p);
  return { sector: zone === "area makula" ? null : sectorOf(p, eye), zone };
}

export type ScreenDirection = "pusat" | "atas" | "kanan-atas" | "kanan" | "kanan-bawah" | "bawah" | "kiri-bawah" | "kiri" | "kiri-atas";

export interface OnhPointer {
  /** Optic-disc position in lens coordinates (screen-right = +x, screen-up = +y). */
  local: Pt;
  distance: number;
  inside: boolean;
  direction: ScreenDirection;
}

const DIRECTIONS_FROM_EAST: ScreenDirection[] = ["kanan", "kanan-atas", "atas", "kiri-atas", "kiri", "kiri-bawah", "bawah", "kanan-bawah"];

/** Where the optic disc appears relative to the lens centre for this eye and gaze, as the examiner sees it. */
export function onhPointer(eye: Eye, gaze: Gaze): OnhPointer {
  const local = globalToLocal(discCenter(eye), gaze);
  const distance = Math.hypot(local.x, local.y);
  const deg = ((Math.atan2(local.y, local.x) * 180) / Math.PI + 360) % 360;
  const direction = distance < 0.02 ? "pusat" : DIRECTIONS_FROM_EAST[Math.round(deg / 45) % 8];
  return { local, distance, inside: distance <= VIEWPORT_RADIUS, direction };
}

export interface VesselPath {
  kind: "vein" | "artery";
  pts: Pt[];
}

/**
 * Superior half-branches in OD map coordinates (nasal = +x), each starting inside the disc.
 * Normal anatomy: the central retinal vessels split into superior and inferior trunks, each dividing into a
 * temporal and a nasal branch, so there are four main branches and none crosses the horizontal raphe.
 * The temporal arcade climbs from the disc, arches over the macula (about 3.5 mm above the fovea) and then
 * diverges toward the temporal periphery; the nasal branch runs obliquely up and nasally, flattening out.
 */
const VESSEL_BRANCHES: Pt[][] = [
  [{ x: 0.2, y: 0.03 }, { x: 0.19, y: 0.08 }, { x: 0.15, y: 0.13 }, { x: 0.07, y: 0.165 }, { x: -0.05, y: 0.18 }, { x: -0.2, y: 0.2 }, { x: -0.4, y: 0.25 }, { x: -0.6, y: 0.33 }, { x: -0.8, y: 0.43 }],
  [{ x: 0.2, y: 0.04 }, { x: 0.24, y: 0.12 }, { x: 0.31, y: 0.22 }, { x: 0.42, y: 0.32 }, { x: 0.56, y: 0.4 }, { x: 0.72, y: 0.45 }],
];

/** Shifts a polyline sideways (towards the left of its direction) so the artery runs beside the vein. */
function offsetPath(pts: Pt[], d: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - ((b.y - a.y) / len) * d, y: p.y + ((b.x - a.x) / len) * d };
  });
}

/**
 * Schematic vessels leaving the optic disc, as an orientation aid: the four main branches (superotemporal,
 * inferotemporal, superonasal, inferonasal), each a vein with a thinner artery beside it. Drawn for OD and
 * mirrored for OS.
 */
export function vesselPaths(eye: Eye): VesselPath[] {
  const sign = eye === "OD" ? 1 : -1;
  const fix = (pts: Pt[]) => pts.map((p) => ({ x: p.x * sign, y: p.y }));
  const flipY = (pts: Pt[]) => pts.map((p) => ({ x: p.x, y: -p.y }));
  const branches = [...VESSEL_BRANCHES, ...VESSEL_BRANCHES.map(flipY)];
  return branches.flatMap((b) => [
    { kind: "vein" as const, pts: fix(b) },
    { kind: "artery" as const, pts: fix(offsetPath(b, 0.014)) },
  ]);
}
