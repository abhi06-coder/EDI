import { Response } from 'express';
import {
  area,
  buffer,
  centroid,
  featureCollection,
  intersect,
  length,
  lineString,
  nearestPointOnLine,
} from '@turf/turf';
import type { Feature, LineString, MultiPolygon, Polygon } from 'geojson';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendError, sendSuccess } from '../utils/response';
import {
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from '../utils/spatialOverlap';

const SQ_METERS_PER_ACRE = 4046.8564224;
const SQ_METERS_PER_GUNTHA = 1011.7141056;

const VALID_ROAD_TYPES = new Set([
  'VILLAGE_ROAD',
  'DP_ROAD',
  'DISTRICT_ROAD',
  'STATE_HIGHWAY',
  'NATIONAL_HIGHWAY',
]);

const VALID_ROAD_STATUSES = new Set([
  'PROPOSED',
  'UNDER_SURVEY',
  'NOTIFIED',
  'APPROVED',
]);

export interface RoadWaypoint {
  lat: number;
  lng: number;
}

export type ImpactSeverity =
  | 'FULL_ACQUISITION'
  | 'MAJOR_IMPACT'
  | 'PARTIAL_WIDENING';

export interface AffectedParcelImpact {
  chainageIndex: number;
  chainageMeters: number;
  propertyId: string;
  surveyNumber: string;
  propertyType: string;
  village: string | null;
  taluka: string | null;
  district: string;
  state: string;
  verificationStatus: string;
  totalParcelAreaSqm: number;
  totalParcelAreaGuntha: number;
  affectedAreaSqm: number;
  affectedAreaGuntha: number;
  affectedAreaAcres: number;
  affectedPercentage: number;
  impactSeverity: ImpactSeverity;
  intersectionGeometry: Polygon | MultiPolygon;
  boundary: [number, number][];
  latitude: number | null;
  longitude: number | null;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  } | null;
}

export interface CorridorAnalysisResult {
  centerline: RoadWaypoint[];
  widthMeters: number;
  totalLengthMeters: number;
  corridorAreaSqm: number;
  corridorAreaGuntha: number;
  corridorAreaAcres: number;
  corridorPolygon: Polygon | MultiPolygon;
  affectedParcels: AffectedParcelImpact[];
  summary: {
    affectedCount: number;
    totalAffectedSqm: number;
    totalAffectedGuntha: number;
    totalAffectedAcres: number;
    fullAcquisitionCount: number;
    majorImpactCount: number;
    partialWideningCount: number;
  };
}

interface ActivePropertyWithOwner {
  id: string;
  surveyNumber: string;
  propertyType: string;
  village: string | null;
  taluka: string | null;
  district: string;
  state: string;
  latitude: unknown;
  longitude: unknown;
  boundary: [number, number][];
  polygon: Feature<Polygon>;
  totalParcelAreaSqm: number;
  verificationStatus: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  } | null;
}

function normalizeCenterline(raw: unknown): RoadWaypoint[] {
  if (!Array.isArray(raw)) return [];
  const points: RoadWaypoint[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const lat = Number((item as { lat?: unknown }).lat);
    const lng = Number((item as { lng?: unknown }).lng);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      points.push({
        lat: Number(lat.toFixed(7)),
        lng: Number(lng.toFixed(7)),
      });
    }
  }
  return points;
}

async function fetchActivePropertiesWithBoundaries(): Promise<
  ActivePropertyWithOwner[]
> {
  const properties = await prisma.property.findMany({
    where: {
      deletionStatus: { not: 'APPROVED' },
    },
    select: {
      id: true,
      surveyNumber: true,
      propertyType: true,
      village: true,
      taluka: true,
      district: true,
      state: true,
      latitude: true,
      longitude: true,
      boundary: true,
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
      applications: {
        select: { status: true },
        orderBy: { submittedAt: 'desc' },
        take: 1,
      },
    },
  });

  const active: ActivePropertyWithOwner[] = [];
  for (const prop of properties) {
    const validBoundary = normalizeBoundaryPoints(prop.boundary);
    if (validBoundary.length < 3) continue;

    const poly = toClosedGeoJsonPolygon(validBoundary);
    if (!poly) continue;

    const totalParcelAreaSqm = area(poly);
    if (!Number.isFinite(totalParcelAreaSqm) || totalParcelAreaSqm <= 0.1) continue;

    active.push({
      id: prop.id,
      surveyNumber: prop.surveyNumber,
      propertyType: prop.propertyType,
      village: prop.village,
      taluka: prop.taluka,
      district: prop.district,
      state: prop.state,
      latitude: prop.latitude,
      longitude: prop.longitude,
      boundary: validBoundary,
      polygon: poly,
      totalParcelAreaSqm,
      verificationStatus: prop.applications[0]?.status || 'REGISTERED',
      owner: prop.owner,
    });
  }

  return active;
}

function computeCorridorGeometry(
  waypoints: RoadWaypoint[],
  widthMeters: number
): {
  line: Feature<LineString>;
  corridorPoly: Feature<Polygon | MultiPolygon>;
  totalLengthMeters: number;
  corridorAreaSqm: number;
} {
  const coords: [number, number][] = waypoints.map((pt) => [pt.lng, pt.lat]);
  const line = lineString(coords);
  const totalLengthMeters = Number(length(line, { units: 'meters' }).toFixed(2));

  const buffered = buffer(line, widthMeters / 2, { units: 'meters' });
  if (
    !buffered ||
    (buffered.geometry.type !== 'Polygon' &&
      buffered.geometry.type !== 'MultiPolygon')
  ) {
    throw new Error('Failed to generate Right-of-Way corridor buffer polygon');
  }

  const corridorPoly = buffered as Feature<Polygon | MultiPolygon>;
  const corridorAreaSqm = Number(area(corridorPoly).toFixed(2));

  return {
    line,
    corridorPoly,
    totalLengthMeters,
    corridorAreaSqm,
  };
}

function analyzeCorridorAgainstParcels(
  waypoints: RoadWaypoint[],
  widthMeters: number,
  activeProperties: ActivePropertyWithOwner[],
  precomputedCorridor?: Polygon | MultiPolygon
): CorridorAnalysisResult {
  const coords: [number, number][] = waypoints.map((pt) => [pt.lng, pt.lat]);
  const line = lineString(coords);
  const totalLengthMeters = Number(length(line, { units: 'meters' }).toFixed(2));

  let corridorPoly: Feature<Polygon | MultiPolygon>;
  let corridorAreaSqm: number;

  if (
    precomputedCorridor &&
    (precomputedCorridor.type === 'Polygon' ||
      precomputedCorridor.type === 'MultiPolygon')
  ) {
    corridorPoly = {
      type: 'Feature',
      properties: {},
      geometry: precomputedCorridor,
    };
    corridorAreaSqm = Number(area(corridorPoly).toFixed(2));
  } else {
    const computed = computeCorridorGeometry(waypoints, widthMeters);
    corridorPoly = computed.corridorPoly;
    corridorAreaSqm = computed.corridorAreaSqm;
  }

  const rawAffected: Omit<AffectedParcelImpact, 'chainageIndex'>[] = [];

  for (const prop of activeProperties) {
    try {
      const intersection = intersect(
        featureCollection([corridorPoly, prop.polygon])
      );

      if (
        !intersection ||
        (intersection.geometry.type !== 'Polygon' &&
          intersection.geometry.type !== 'MultiPolygon')
      ) {
        continue;
      }

      const rawAffectedSqm = area(intersection);
      if (!Number.isFinite(rawAffectedSqm) || rawAffectedSqm <= 0.1) {
        continue;
      }

      const affectedAreaSqm = Number(rawAffectedSqm.toFixed(2));
      const affectedAreaGuntha = Number(
        (rawAffectedSqm / SQ_METERS_PER_GUNTHA).toFixed(3)
      );
      const affectedAreaAcres = Number(
        (rawAffectedSqm / SQ_METERS_PER_ACRE).toFixed(4)
      );
      const totalParcelAreaSqm = Number(prop.totalParcelAreaSqm.toFixed(2));
      const totalParcelAreaGuntha = Number(
        (prop.totalParcelAreaSqm / SQ_METERS_PER_GUNTHA).toFixed(3)
      );

      const affectedPercentage = Math.min(
        100,
        Number(((rawAffectedSqm / prop.totalParcelAreaSqm) * 100).toFixed(2))
      );

      const impactSeverity: ImpactSeverity =
        affectedPercentage >= 85
          ? 'FULL_ACQUISITION'
          : affectedPercentage >= 25
          ? 'MAJOR_IMPACT'
          : 'PARTIAL_WIDENING';

      let chainageMeters = 0;
      try {
        const sliceCenter = centroid(intersection);
        const snapped = nearestPointOnLine(line, sliceCenter, {
          units: 'meters',
        });
        const loc = snapped.properties?.location;
        if (typeof loc === 'number' && Number.isFinite(loc)) {
          chainageMeters = Number(loc.toFixed(2));
        }
      } catch {
        chainageMeters = 0;
      }

      rawAffected.push({
        chainageMeters,
        propertyId: prop.id,
        surveyNumber: prop.surveyNumber,
        propertyType: prop.propertyType,
        village: prop.village,
        taluka: prop.taluka,
        district: prop.district,
        state: prop.state,
        verificationStatus: prop.verificationStatus,
        totalParcelAreaSqm,
        totalParcelAreaGuntha,
        affectedAreaSqm,
        affectedAreaGuntha,
        affectedAreaAcres,
        affectedPercentage,
        impactSeverity,
        intersectionGeometry: intersection.geometry,
        boundary: prop.boundary,
        latitude: prop.latitude !== null ? Number(prop.latitude) : null,
        longitude: prop.longitude !== null ? Number(prop.longitude) : null,
        owner: prop.owner,
      });
    } catch {
      // Skip invalid intermediate parcel geometry safely
    }
  }

  rawAffected.sort((a, b) => a.chainageMeters - b.chainageMeters);

  const affectedParcels: AffectedParcelImpact[] = rawAffected.map((item, idx) => ({
    ...item,
    chainageIndex: idx + 1,
  }));

  const totalAffectedSqm = Number(
    affectedParcels.reduce((sum, p) => sum + p.affectedAreaSqm, 0).toFixed(2)
  );
  const totalAffectedGuntha = Number(
    (totalAffectedSqm / SQ_METERS_PER_GUNTHA).toFixed(3)
  );
  const totalAffectedAcres = Number(
    (totalAffectedSqm / SQ_METERS_PER_ACRE).toFixed(4)
  );

  return {
    centerline: waypoints,
    widthMeters,
    totalLengthMeters,
    corridorAreaSqm,
    corridorAreaGuntha: Number(
      (corridorAreaSqm / SQ_METERS_PER_GUNTHA).toFixed(3)
    ),
    corridorAreaAcres: Number(
      (corridorAreaSqm / SQ_METERS_PER_ACRE).toFixed(4)
    ),
    corridorPolygon: corridorPoly.geometry,
    affectedParcels,
    summary: {
      affectedCount: affectedParcels.length,
      totalAffectedSqm,
      totalAffectedGuntha,
      totalAffectedAcres,
      fullAcquisitionCount: affectedParcels.filter(
        (p) => p.impactSeverity === 'FULL_ACQUISITION'
      ).length,
      majorImpactCount: affectedParcels.filter(
        (p) => p.impactSeverity === 'MAJOR_IMPACT'
      ).length,
      partialWideningCount: affectedParcels.filter(
        (p) => p.impactSeverity === 'PARTIAL_WIDENING'
      ).length,
    },
  };
}

export const analyzeRoadCorridor = async (req: AuthRequest, res: Response) => {
  try {
    const waypoints = normalizeCenterline(req.body?.centerline);
    const widthMeters = Number(req.body?.widthMeters);

    if (waypoints.length < 2) {
      return sendError(
        res,
        'Road centerline requires at least 2 valid [lat, lng] waypoints.',
        400
      );
    }

    if (!Number.isFinite(widthMeters) || widthMeters < 2 || widthMeters > 200) {
      return sendError(
        res,
        'Right-of-Way widthMeters must be between 2 and 200 meters.',
        400
      );
    }

    const activeProperties = await fetchActivePropertiesWithBoundaries();
    const analysis = analyzeCorridorAgainstParcels(
      waypoints,
      widthMeters,
      activeProperties
    );

    return sendSuccess(res, 'Road corridor spatial analysis complete', analysis);
  } catch (err) {
    console.error('analyzeRoadCorridor error:', err);
    return sendError(res, 'Failed to analyze road corridor alignment', 500);
  }
};

export const createRoadCorridor = async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      roadCode,
      roadType,
      widthMeters: rawWidth,
      centerline: rawCenterline,
      status,
      notifyOwners,
    } = req.body;

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (trimmedName.length < 3) {
      return sendError(
        res,
        'Road project name must be at least 3 characters.',
        400
      );
    }

    const waypoints = normalizeCenterline(rawCenterline);
    if (waypoints.length < 2) {
      return sendError(
        res,
        'Road centerline requires at least 2 valid waypoints.',
        400
      );
    }

    const widthMeters = Number(rawWidth);
    if (!Number.isFinite(widthMeters) || widthMeters < 2 || widthMeters > 200) {
      return sendError(
        res,
        'Right-of-Way widthMeters must be between 2 and 200 meters.',
        400
      );
    }

    const normalizedRoadType =
      typeof roadType === 'string' && VALID_ROAD_TYPES.has(roadType)
        ? roadType
        : 'VILLAGE_ROAD';

    const shouldNotify = notifyOwners === true;
    const normalizedStatus =
      typeof status === 'string' && VALID_ROAD_STATUSES.has(status)
        ? status
        : shouldNotify
        ? 'NOTIFIED'
        : 'PROPOSED';

    const activeProperties = await fetchActivePropertiesWithBoundaries();
    const analysis = analyzeCorridorAgainstParcels(
      waypoints,
      widthMeters,
      activeProperties
    );

    const created = await prisma.$transaction(async (tx) => {
      const road = await tx.roadCorridor.create({
        data: {
          name: trimmedName,
          roadCode:
            typeof roadCode === 'string' && roadCode.trim().length > 0
              ? roadCode.trim()
              : null,
          roadType: normalizedRoadType,
          widthMeters,
          centerline: waypoints as unknown as object,
          corridorPolygon: analysis.corridorPolygon as unknown as object,
          totalLengthMeters: analysis.totalLengthMeters,
          corridorAreaSqm: analysis.corridorAreaSqm,
          status: normalizedStatus,
          createdById: req.user!.id,
        },
        include: {
          createdBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CREATE_ROAD_CORRIDOR',
          entityType: 'ROAD_CORRIDOR',
          entityId: road.id,
          details: {
            name: road.name,
            roadCode: road.roadCode,
            roadType: road.roadType,
            widthMeters: road.widthMeters,
            totalLengthMeters: road.totalLengthMeters,
            corridorAreaSqm: road.corridorAreaSqm,
            affectedParcelCount: analysis.summary.affectedCount,
            notifiedOwners: shouldNotify,
          },
        },
      });

      if (shouldNotify && analysis.affectedParcels.length > 0) {
        const notificationsData = analysis.affectedParcels
          .filter((p) => Boolean(p.owner?.id))
          .map((p) => ({
            userId: p.owner!.id,
            title: 'Proposed Road RoW Acquisition Notice',
            message: `Survey ${p.surveyNumber} (${p.district}) intersects proposed "${road.name}" (${road.widthMeters}m RoW). Affected area: ${p.affectedAreaGuntha} Guntha (${p.affectedAreaSqm} sq.m, ${p.affectedPercentage}% impact).`,
          }));

        if (notificationsData.length > 0) {
          await tx.notification.createMany({
            data: notificationsData,
          });
        }
      }

      return road;
    });

    return sendSuccess(
      res,
      shouldNotify
        ? 'Road corridor saved and affected landowners notified'
        : 'Road corridor saved successfully',
      {
        corridor: created,
        analysis,
      },
      201
    );
  } catch (err) {
    console.error('createRoadCorridor error:', err);
    return sendError(res, 'Failed to save road corridor', 500);
  }
};

export const getRoadCorridors = async (_req: AuthRequest, res: Response) => {
  try {
    const [corridors, activeProperties] = await Promise.all([
      prisma.roadCorridor.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      }),
      fetchActivePropertiesWithBoundaries(),
    ]);

    const enriched = corridors.map((road) => {
      const waypoints = normalizeCenterline(road.centerline);
      let summary = {
        affectedCount: 0,
        totalAffectedSqm: 0,
        totalAffectedGuntha: 0,
        totalAffectedAcres: 0,
        fullAcquisitionCount: 0,
        majorImpactCount: 0,
        partialWideningCount: 0,
      };

      if (waypoints.length >= 2) {
        try {
          const analysis = analyzeCorridorAgainstParcels(
            waypoints,
            road.widthMeters,
            activeProperties,
            road.corridorPolygon as unknown as Polygon | MultiPolygon
          );
          summary = analysis.summary;
        } catch {
          // Keep default zero summary if corridor geometry is malformed
        }
      }

      return {
        ...road,
        summary,
      };
    });

    return sendSuccess(res, 'Road corridors retrieved successfully', enriched);
  } catch (err) {
    console.error('getRoadCorridors error:', err);
    return sendError(res, 'Failed to retrieve road corridors', 500);
  }
};

export const getRoadCorridorById = async (req: AuthRequest, res: Response) => {
  try {
    const road = await prisma.roadCorridor.findUnique({
      where: { id: req.params.id },
      include: {
        createdBy: {
          select: { id: true, fullName: true, role: true },
        },
      },
    });

    if (!road) {
      return sendError(res, 'Road corridor not found', 404);
    }

    const waypoints = normalizeCenterline(road.centerline);
    if (waypoints.length < 2) {
      return sendError(res, 'Saved road corridor has invalid centerline data', 400);
    }

    const activeProperties = await fetchActivePropertiesWithBoundaries();
    const analysis = analyzeCorridorAgainstParcels(
      waypoints,
      road.widthMeters,
      activeProperties,
      road.corridorPolygon as unknown as Polygon | MultiPolygon
    );

    return sendSuccess(res, 'Road corridor impact details retrieved', {
      corridor: road,
      analysis,
    });
  } catch (err) {
    console.error('getRoadCorridorById error:', err);
    return sendError(res, 'Failed to retrieve road corridor details', 500);
  }
};

export const deleteRoadCorridor = async (req: AuthRequest, res: Response) => {
  try {
    const road = await prisma.roadCorridor.findUnique({
      where: { id: req.params.id },
    });
    if (!road) {
      return sendError(res, 'Road corridor not found', 404);
    }

    await prisma.$transaction([
      prisma.roadCorridor.delete({ where: { id: road.id } }),
      prisma.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'DELETE_ROAD_CORRIDOR',
          entityType: 'ROAD_CORRIDOR',
          entityId: road.id,
          details: {
            name: road.name,
            roadCode: road.roadCode,
            widthMeters: road.widthMeters,
          },
        },
      }),
    ]);

    return sendSuccess(res, 'Road corridor deleted successfully');
  } catch (err) {
    console.error('deleteRoadCorridor error:', err);
    return sendError(res, 'Failed to delete road corridor', 500);
  }
};
