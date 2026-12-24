import world from "./world.json";

// Country outlines: Natural Earth (public domain), Equal Earth projection.
export const WORLD = world as unknown as { w: number; h: number; scale: number; translate: [number, number]; shapes: Record<string, [string, string]> };

/** Where a point lands on the drawing. */
export function project(lat: number, lng: number): [number, number] {
  const M = Math.sqrt(3) / 2;
  const l = Math.asin(M * Math.sin((lat * Math.PI) / 180));
  const l2 = l * l;
  const l6 = l2 ** 3;
  const x = ((lng * Math.PI) / 180) * (Math.cos(l) / (M * (1.340264 + 3 * -0.081106 * l2 + l6 * (7 * 0.000893 + 9 * 0.003796 * l2))));
  const y = l * (1.340264 + -0.081106 * l2 + l6 * (0.000893 + 0.003796 * l2));
  return [WORLD.translate[0] + WORLD.scale * x, WORLD.translate[1] - WORLD.scale * y];
}
