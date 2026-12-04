import {
  area,
  booleanContains,
  booleanIntersects,
  booleanOverlap,
  booleanPointInPolygon,
  booleanWithin,
  featureCollection,
  intersect,
  point,
  pointToLineDistance,
  polygon,
  polygonToLine,
} from '@turf/turf';
import type { Feature, LineString, MultiPolygon, Polygon } from 'geojson';

const SQ_METERS_PER_ACRE = 4046.8564224;
const GUNTHA_PER_ACRE = 40;
const CORNER_PROXIMITY_METERS = 1;

export interface ExistingParcelBoundary {
  id: string;
  surveyNumber: string;
  village?: string | null;
  district: string;
  boundary: [number, number][];
}

export interface BoundaryOverlapConflict {
  propertyId: string;
  surveyNumber: string;
  village?: string | null;
  district: string;
  overlapAreaSqMeters: number;
  overlapAreaGuntha: number;
  overlapPolygon: [number, number][];
  overlapPolygons?: [number, number][][];
  conflictingCornerIndices?: number[];
}

export function normalizeBoundaryPoints(raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (pt): pt is [number, number] =>
        Array.isArray(pt) &&
        pt.length === 2 &&
        typeof pt[0] === 'number' &&
        typeof pt[1] === 'number' &&
        Number.isFinite(pt[0]) &&
        Number.isFinite(pt[1]) &&
        pt[0] >= -90 &&
        pt[0] <= 90 &&
        pt[1] >= -180 &&
        pt[1] <= 180
    )
    .map((pt) => [pt[0], pt[1]]);
}

export function toClosedGeoJsonPolygon(
  points: [number, number][]
): Feature<Polygon> | null {
  const valid = normalizeBoundaryPoints(points);
  if (valid.length < 3) return null;

  // Convert Leaflet [lat, lng] -> GeoJSON [lng, lat]
  const ring: [number, number][] = valid.map(([lat, lng]) => [lng, lat]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }

  try {
    const poly = polygon([ring]);
    if (area(poly) <= 0.1) return null;
    return poly;
  } catch {
    return null;
  }
}

function getPolygonBoundaryLine(poly: Feature<Polygon>): Feature<LineString> | null {
  try {
    const outline = polygonToLine(poly);
    if (outline.type === 'Feature' && outline.geometry.type === 'LineString') {
      return outline as Feature<LineString>;
    }
  } catch {
    // Ignore malformed ring
  }
  return null;
}

function isCornerInsideOrNearPolygon(
  lat: number,
  lng: number,
  targetPoly: Feature<Polygon>,
  targetLine: Feature<LineString> | null
): boolean {
  const pt = point([lng, lat]);
  try {
    if (booleanPointInPolygon(pt, targetPoly)) {
      return true;
    }
    if (targetLine) {
      const distMeters = pointToLineDistance(pt, targetLine, { units: 'meters' });
      if (Number.isFinite(distMeters) && distMeters <= CORNER_PROXIMITY_METERS) {
        return true;
      }
    }
  } catch {
    // Ignore invalid point geometry
  }
  return false;
}

function extractOverlapRings(
  feature: Feature<Polygon | MultiPolygon> | null
): { primary: [number, number][]; rings: [number, number][][] } {
  if (!feature || !feature.geometry) {
    return { primary: [], rings: [] };
  }

  const convertRing = (ring: number[][]): [number, number][] =>
    ring.map(([lng, lat]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))]);

  if (feature.geometry.type === 'Polygon') {
    const outer = convertRing(feature.geometry.coordinates[0] || []);
    return { primary: outer, rings: outer.length >= 3 ? [outer] : [] };
  }

  if (feature.geometry.type === 'MultiPolygon') {
    const rings = feature.geometry.coordinates
      .map((polyCoords) => convertRing(polyCoords[0] || []))
      .filter((r) => r.length >= 3);

    let largest = rings[0] || [];
    let largestArea = 0;
    for (const polyCoords of feature.geometry.coordinates) {
      try {
        const single = polygon(polyCoords);
        const a = area(single);
        if (a > largestArea) {
          largestArea = a;
          largest = convertRing(polyCoords[0] || []);
        }
      } catch {
        // Ignore invalid ring
      }
    }

    return { primary: largest, rings };
  }

  return { primary: [], rings: [] };
}

export function detectBoundaryOverlaps(
  incomingBoundary: [number, number][],
  existingParcels: ExistingParcelBoundary[]
): BoundaryOverlapConflict[] {
  const validIncoming = normalizeBoundaryPoints(incomingBoundary);
  if (validIncoming.length === 0 || existingParcels.length === 0) return [];

  const incomingPoly =
    validIncoming.length >= 3 ? toClosedGeoJsonPolygon(validIncoming) : null;
  const conflicts: BoundaryOverlapConflict[] = [];

  for (const existing of existingParcels) {
    const existingPoly = toClosedGeoJsonPolygon(existing.boundary);
    if (!existingPoly) continue;

    const existingLine = getPolygonBoundaryLine(existingPoly);

    // 1. Check every placed/dragged corner (works even with 1 or 2 points)
    const conflictingCornerIndices: number[] = [];
    validIncoming.forEach(([lat, lng], idx) => {
      if (isCornerInsideOrNearPolygon(lat, lng, existingPoly, existingLine)) {
        conflictingCornerIndices.push(idx);
      }
    });

    let hasPolygonConflict = false;
    let overlapSqMeters = 0;
    let primary: [number, number][] = [];
    let rings: [number, number][][] = [];

    // 2. When 3+ points form a valid polygon, check full topological intersection & existing vertices
    if (incomingPoly) {
      try {
        const existingVertexInsideIncoming = existing.boundary.some(([eLat, eLng]) =>
          booleanPointInPolygon(point([eLng, eLat]), incomingPoly)
        );

        const topoIntersects =
          booleanOverlap(incomingPoly, existingPoly) ||
          booleanIntersects(incomingPoly, existingPoly) ||
          booleanContains(incomingPoly, existingPoly) ||
          booleanContains(existingPoly, incomingPoly) ||
          booleanWithin(incomingPoly, existingPoly);

        const rawIntersection = intersect(
          featureCollection([incomingPoly, existingPoly])
        );
        const polyIntersection =
          rawIntersection &&
          (rawIntersection.geometry.type === 'Polygon' ||
            rawIntersection.geometry.type === 'MultiPolygon')
            ? (rawIntersection as Feature<Polygon | MultiPolygon>)
            : null;

        if (polyIntersection) {
          overlapSqMeters = area(polyIntersection);
          const extracted = extractOverlapRings(polyIntersection);
          primary = extracted.primary;
          rings = extracted.rings;
        }

        hasPolygonConflict =
          topoIntersects || existingVertexInsideIncoming || overlapSqMeters > 0.1;
      } catch {
        // Ignore self-intersecting intermediate polygons while drawing
      }
    }

    if (conflictingCornerIndices.length > 0 || hasPolygonConflict) {
      const gunthaRaw = (overlapSqMeters / SQ_METERS_PER_ACRE) * GUNTHA_PER_ACRE;
      conflicts.push({
        propertyId: existing.id,
        surveyNumber: existing.surveyNumber,
        village: existing.village,
        district: existing.district,
        overlapAreaSqMeters: Number(overlapSqMeters.toFixed(2)),
        overlapAreaGuntha:
          gunthaRaw >= 0.1
            ? Number(gunthaRaw.toFixed(2))
            : Number(gunthaRaw.toFixed(4)),
        overlapPolygon: primary.length >= 3 ? primary : [],
        overlapPolygons: rings.length > 0 ? rings : undefined,
        conflictingCornerIndices,
      });
    }
  }

  return conflicts;
}
