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
import type { BoundaryOverlapConflict, NearbyBoundary } from '../types';
import { GUNTHA_PER_ACRE, SQ_METERS_PER_ACRE } from './geoArea';

const CORNER_PROXIMITY_METERS = 1;

export function toClosedGeoJsonPolygon(
  points: [number, number][]
): Feature<Polygon> | null {
  const valid = points.filter(
    (pt) =>
      Array.isArray(pt) &&
      pt.length === 2 &&
      Number.isFinite(pt[0]) &&
      Number.isFinite(pt[1]) &&
      pt[0] >= -90 &&
      pt[0] <= 90 &&
      pt[1] >= -180 &&
      pt[1] <= 180
  );
  if (valid.length < 3) return null;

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

function computeSimpleBbox(points: [number, number][]): [number, number, number, number] {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lat, lng] of points) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return [minLat, minLng, maxLat, maxLng];
}

export function detectClientBoundaryOverlaps(
  incomingBoundary: [number, number][],
  nearbyParcels: NearbyBoundary[]
): BoundaryOverlapConflict[] {
  if (incomingBoundary.length === 0 || nearbyParcels.length === 0) return [];

  const [inMinLat, inMinLng, inMaxLat, inMaxLng] = computeSimpleBbox(incomingBoundary);
  // 0.0001 deg ~ 11 meters safety margin for 1m edge-proximity checks
  const bboxPad = 0.0001;

  const incomingPoly =
    incomingBoundary.length >= 3 ? toClosedGeoJsonPolygon(incomingBoundary) : null;
  const conflicts: BoundaryOverlapConflict[] = [];

  for (const parcel of nearbyParcels) {
    if (parcel.boundary.length < 3) continue;
    const [exMinLat, exMinLng, exMaxLat, exMaxLng] = computeSimpleBbox(parcel.boundary);
    if (
      inMaxLat + bboxPad < exMinLat ||
      inMinLat - bboxPad > exMaxLat ||
      inMaxLng + bboxPad < exMinLng ||
      inMinLng - bboxPad > exMaxLng
    ) {
      continue;
    }

    const existingPoly = toClosedGeoJsonPolygon(parcel.boundary);
    if (!existingPoly) continue;

    const existingLine = getPolygonBoundaryLine(existingPoly);

    // 1. Check every placed/dragged corner (runs even with 1 or 2 points)
    const conflictingCornerIndices: number[] = [];
    incomingBoundary.forEach(([lat, lng], idx) => {
      if (isCornerInsideOrNearPolygon(lat, lng, existingPoly, existingLine)) {
        conflictingCornerIndices.push(idx);
      }
    });

    let hasPolygonConflict = false;
    let overlapSqMeters = 0;
    let primary: [number, number][] = [];
    let rings: [number, number][][] = [];

    // 2. When >= 3 corners form a polygon, run full overlap/intersect/vertex-inside checks
    if (incomingPoly) {
      try {
        const existingVertexInsideIncoming = parcel.boundary.some(([eLat, eLng]) =>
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
        // Skip invalid intermediate geometry while user is actively drawing/dragging
      }
    }

    if (conflictingCornerIndices.length > 0 || hasPolygonConflict) {
      const gunthaRaw = (overlapSqMeters / SQ_METERS_PER_ACRE) * GUNTHA_PER_ACRE;
      conflicts.push({
        propertyId: parcel.id,
        surveyNumber: parcel.surveyNumber,
        village: parcel.village,
        district: parcel.district,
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

export function collectConflictingCornerIndices(
  conflicts: BoundaryOverlapConflict[]
): Set<number> {
  const indices = new Set<number>();
  for (const conflict of conflicts) {
    if (Array.isArray(conflict.conflictingCornerIndices)) {
      for (const idx of conflict.conflictingCornerIndices) {
        indices.add(idx);
      }
    }
  }
  return indices;
}
