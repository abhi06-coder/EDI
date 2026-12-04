export type AreaUnit = 'ACRES' | 'GUNTHA' | 'HECTARES' | 'SQ_METERS' | 'SQ_FT';

export const WGS84_EARTH_RADIUS_M = 6378137;
export const SQ_METERS_PER_ACRE = 4046.8564224;
export const GUNTHA_PER_ACRE = 40;
export const SQ_FEET_PER_ACRE = 43560;
export const HECTARES_PER_ACRE = 0.40468564224;

const DEG_TO_RAD = Math.PI / 180;

/**
 * Calculates the geodesic area (in square meters) of a spherical polygon
 * defined by [latitude, longitude] coordinate pairs using WGS84 radius (6,378,137 m).
 */
export function calculateGeodesicAreaSqMeters(points: [number, number][]): number {
  if (!Array.isArray(points) || points.length < 3) return 0;

  let total = 0;
  const count = points.length;

  for (let i = 0; i < count; i += 1) {
    const [lat1, lng1] = points[i];
    const [lat2, lng2] = points[(i + 1) % count];

    const phi1 = lat1 * DEG_TO_RAD;
    const phi2 = lat2 * DEG_TO_RAD;
    const lambda1 = lng1 * DEG_TO_RAD;
    const lambda2 = lng2 * DEG_TO_RAD;

    total += (lambda2 - lambda1) * (2 + Math.sin(phi1) + Math.sin(phi2));
  }

  return Math.abs((total * WGS84_EARTH_RADIUS_M * WGS84_EARTH_RADIUS_M) / 2);
}

/**
 * Converts an area in square meters to the target unit.
 */
export function fromSqMeters(sqMeters: number, unit: AreaUnit | string): number {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return 0;
  const acres = sqMeters / SQ_METERS_PER_ACRE;

  switch (unit) {
    case 'ACRES':
      return acres;
    case 'GUNTHA':
      return acres * GUNTHA_PER_ACRE;
    case 'HECTARES':
      return acres * HECTARES_PER_ACRE;
    case 'SQ_FT':
      return acres * SQ_FEET_PER_ACRE;
    case 'SQ_METERS':
      return sqMeters;
    default:
      return acres;
  }
}

/**
 * Converts an area value from a source unit to square meters.
 */
export function toSqMeters(value: number, unit: AreaUnit | string): number {
  if (!Number.isFinite(value) || value <= 0) return 0;

  switch (unit) {
    case 'ACRES':
      return value * SQ_METERS_PER_ACRE;
    case 'GUNTHA':
      return (value / GUNTHA_PER_ACRE) * SQ_METERS_PER_ACRE;
    case 'HECTARES':
      return (value / HECTARES_PER_ACRE) * SQ_METERS_PER_ACRE;
    case 'SQ_FT':
      return (value / SQ_FEET_PER_ACRE) * SQ_METERS_PER_ACRE;
    case 'SQ_METERS':
      return value;
    default:
      return value * SQ_METERS_PER_ACRE;
  }
}

/**
 * Converts an area value directly from one unit to another.
 */
export function convertAreaUnit(
  value: number,
  fromUnit: AreaUnit | string,
  toUnit: AreaUnit | string
): number {
  if (fromUnit === toUnit) return value;
  return fromSqMeters(toSqMeters(value, fromUnit), toUnit);
}

/**
 * Formats an area number cleanly (up to 4 decimals for Acres/Guntha/Hectares, 2 decimals for Sq.m/Sq.ft).
 */
export function formatAreaNumber(value: number, unit: AreaUnit | string): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  const maxDecimals = unit === 'SQ_METERS' || unit === 'SQ_FT' ? 2 : 4;
  return Number(value.toFixed(maxDecimals)).toString();
}
