import { Response } from 'express';
import {
  area,
  bbox,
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
import { appendLedgerBlock } from '../services/blockchainService';

const SQ_METERS_PER_ACRE = 4046.8564224;
const SQ_METERS_PER_GUNTHA = 1011.7141056;

const VALID_CATEGORIES = new Set([
  'GOVT_BUILDING',
  'ROAD_HIGHWAY',
  'METRO_RAILWAY',
  'DAM_IRRIGATION',
  'SCHOOL_HOSPITAL',
  'INDUSTRIAL_CORRIDOR',
  'PUBLIC_UTILITY',
  'PUBLIC_INFRASTRUCTURE',
]);

const VALID_STATUSES = new Set([
  'PROPOSED',
  'OFFICER_VERIFIED',
  'DISCREPANCY_FLAGGED',
  'AWARD_PUBLISHED',
  'NOTIFIED',
  'COMPLETED',
]);

export interface GeoLatLng {
  lat: number;
  lng: number;
}

export type ImpactSeverity =
  | 'FULL_ACQUISITION'
  | 'MAJOR_IMPACT'
  | 'PARTIAL_WIDENING';

export interface AcquisitionParcelImpact {
  sequenceIndex: number;
  chainageMeters: number | null;
  propertyId: string;
  surveyNumber: string;
  propertyType: string;
  village: string | null;
  taluka: string | null;
  district: string;
  state: string;
  verificationStatus: string;
  encumbranceStatus: string;
  totalParcelAreaSqm: number;
  totalParcelAreaGuntha: number;
  affectedAreaSqm: number;
  affectedAreaGuntha: number;
  affectedAreaAcres: number;
  affectedPercentage: number;
  impactSeverity: ImpactSeverity;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  baseCompensationInr: number;
  totalCompensationInr: number;
  intersectionGeometry: Polygon | MultiPolygon;
  boundary: [number, number][];
  latitude: number | null;
  longitude: number | null;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isKycVerified: boolean;
  } | null;
}

export interface AcquisitionAnalysisResult {
  selectionMode: 'POLYGON' | 'CORRIDOR';
  geometryInput: GeoLatLng[];
  widthMeters: number | null;
  totalLengthMeters: number | null;
  totalAreaSqm: number;
  totalAreaGuntha: number;
  totalAreaAcres: number;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  acquisitionPolygon: Polygon | MultiPolygon;
  affectedParcels: AcquisitionParcelImpact[];
  summary: {
    affectedCount: number;
    totalAffectedSqm: number;
    totalAffectedGuntha: number;
    totalAffectedAcres: number;
    totalBaseCompensationInr: number;
    totalCompensationInr: number;
    fullAcquisitionCount: number;
    majorImpactCount: number;
    partialWideningCount: number;
  };
}

interface ActivePropertyRow {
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
  bboxCoords: [number, number, number, number];
  totalParcelAreaSqm: number;
  verificationStatus: string;
  encumbranceStatus: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isKycVerified: boolean;
  } | null;
}

function normalizeLatLngList(raw: unknown): GeoLatLng[] {
  if (!Array.isArray(raw)) return [];
  const points: GeoLatLng[] = [];

  for (const item of raw) {
    if (Array.isArray(item) && item.length === 2) {
      const lat = Number(item[0]);
      const lng = Number(item[1]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        points.push({ lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)) });
      }
      continue;
    }

    if (item && typeof item === 'object') {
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
        points.push({ lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)) });
      }
    }
  }

  return points;
}

async function fetchActiveProperties(zoneBbox?: [number, number, number, number]): Promise<ActivePropertyRow[]> {
  const marginDeg = 0.025;
  const properties = await prisma.property.findMany({
    where: {
      deletionStatus: { not: 'APPROVED' },
      ...(zoneBbox
        ? {
            latitude: { gte: zoneBbox[1] - marginDeg, lte: zoneBbox[3] + marginDeg },
            longitude: { gte: zoneBbox[0] - marginDeg, lte: zoneBbox[2] + marginDeg },
          }
        : {}),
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
      encumbranceStatus: true,
      boundary: true,
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isKycVerified: true,
        },
      },
      applications: {
        select: { status: true },
        orderBy: { submittedAt: 'desc' },
        take: 1,
      },
    },
  });

  const active: ActivePropertyRow[] = [];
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
      bboxCoords: bbox(poly) as [number, number, number, number],
      totalParcelAreaSqm,
      verificationStatus: prop.applications[0]?.status || 'REGISTERED',
      encumbranceStatus: prop.encumbranceStatus || 'CLEAR',
      owner: prop.owner,
    });
  }

  return active;
}

function buildAcquisitionZoneGeometry(
  selectionMode: 'POLYGON' | 'CORRIDOR',
  geometryInput: GeoLatLng[],
  widthMeters: number | null,
  precomputedPolygon?: Polygon | MultiPolygon
): {
  zonePoly: Feature<Polygon | MultiPolygon>;
  line: Feature<LineString> | null;
  totalLengthMeters: number | null;
  totalAreaSqm: number;
} {
  let line: Feature<LineString> | null = null;
  let totalLengthMeters: number | null = null;

  if (selectionMode === 'CORRIDOR') {
    line = lineString(geometryInput.map((pt) => [pt.lng, pt.lat]));
    totalLengthMeters = Number(length(line, { units: 'meters' }).toFixed(2));
  }

  if (
    precomputedPolygon &&
    (precomputedPolygon.type === 'Polygon' ||
      precomputedPolygon.type === 'MultiPolygon')
  ) {
    const zonePoly: Feature<Polygon | MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: precomputedPolygon,
    };
    return {
      zonePoly,
      line,
      totalLengthMeters,
      totalAreaSqm: Number(area(zonePoly).toFixed(2)),
    };
  }

  if (selectionMode === 'CORRIDOR') {
    const width = widthMeters ?? 18;
    const buffered = buffer(line!, width / 2, { units: 'meters' });
    if (
      !buffered ||
      (buffered.geometry.type !== 'Polygon' &&
        buffered.geometry.type !== 'MultiPolygon')
    ) {
      throw new Error('Failed to generate corridor acquisition buffer');
    }
    const zonePoly = buffered as Feature<Polygon | MultiPolygon>;
    return {
      zonePoly,
      line,
      totalLengthMeters,
      totalAreaSqm: Number(area(zonePoly).toFixed(2)),
    };
  }

  const polygonFeature = toClosedGeoJsonPolygon(
    geometryInput.map((pt) => [pt.lat, pt.lng])
  );
  if (!polygonFeature) {
    throw new Error(
      'Invalid polygon boundary. Please place at least 3 non-collinear corner points.'
    );
  }
  return {
    zonePoly: polygonFeature,
    line: null,
    totalLengthMeters: null,
    totalAreaSqm: Number(area(polygonFeature).toFixed(2)),
  };
}

function analyzeAcquisitionAgainstParcels(params: {
  selectionMode: 'POLYGON' | 'CORRIDOR';
  geometryInput: GeoLatLng[];
  widthMeters: number | null;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  activeProperties: ActivePropertyRow[];
  precomputedPolygon?: Polygon | MultiPolygon;
}): AcquisitionAnalysisResult {
  const {
    selectionMode,
    geometryInput,
    widthMeters,
    ratePerSqm,
    multiplierFactor,
    solatiumPercent,
    activeProperties,
    precomputedPolygon,
  } = params;

  const { zonePoly, line, totalLengthMeters, totalAreaSqm } =
    buildAcquisitionZoneGeometry(
      selectionMode,
      geometryInput,
      widthMeters,
      precomputedPolygon
    );

  const zoneBbox = bbox(zonePoly) as [number, number, number, number];
  const rawAffected: Omit<AcquisitionParcelImpact, 'sequenceIndex'>[] = [];

  for (const prop of activeProperties) {
    try {
      const [pMinX, pMinY, pMaxX, pMaxY] = prop.bboxCoords;
      if (
        pMaxX < zoneBbox[0] ||
        pMinX > zoneBbox[2] ||
        pMaxY < zoneBbox[1] ||
        pMinY > zoneBbox[3]
      ) {
        continue;
      }

      const intersection = intersect(
        featureCollection([zonePoly, prop.polygon])
      );

      if (
        !intersection ||
        (intersection.geometry.type !== 'Polygon' &&
          intersection.geometry.type !== 'MultiPolygon')
      ) {
        continue;
      }

      const rawAffectedSqm = area(intersection);
      if (!Number.isFinite(rawAffectedSqm) || rawAffectedSqm <= 0.1) continue;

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

      const baseCompensationInr = Number(
        (affectedAreaSqm * ratePerSqm).toFixed(2)
      );
      const totalCompensationInr = Number(
        (
          baseCompensationInr *
          multiplierFactor *
          (1 + solatiumPercent / 100)
        ).toFixed(2)
      );

      let chainageMeters: number | null = null;
      if (line) {
        try {
          const snapped = nearestPointOnLine(line, centroid(intersection), {
            units: 'meters',
          });
          const loc = snapped.properties?.location;
          if (typeof loc === 'number' && Number.isFinite(loc)) {
            chainageMeters = Number(loc.toFixed(2));
          }
        } catch {
          chainageMeters = 0;
        }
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
        encumbranceStatus: prop.encumbranceStatus,
        totalParcelAreaSqm,
        totalParcelAreaGuntha,
        affectedAreaSqm,
        affectedAreaGuntha,
        affectedAreaAcres,
        affectedPercentage,
        impactSeverity,
        ratePerSqm,
        multiplierFactor,
        solatiumPercent,
        baseCompensationInr,
        totalCompensationInr,
        intersectionGeometry: intersection.geometry,
        boundary: prop.boundary,
        latitude: prop.latitude !== null ? Number(prop.latitude) : null,
        longitude: prop.longitude !== null ? Number(prop.longitude) : null,
        owner: prop.owner,
      });
    } catch {
      // Skip invalid intermediate parcel geometry
    }
  }

  rawAffected.sort((a, b) => {
    if (a.chainageMeters !== null && b.chainageMeters !== null) {
      return a.chainageMeters - b.chainageMeters;
    }
    return b.affectedAreaSqm - a.affectedAreaSqm;
  });

  const affectedParcels: AcquisitionParcelImpact[] = rawAffected.map(
    (item, idx) => ({
      ...item,
      sequenceIndex: idx + 1,
    })
  );

  const totalAffectedSqm = Number(
    affectedParcels.reduce((sum, p) => sum + p.affectedAreaSqm, 0).toFixed(2)
  );
  const totalBaseCompensationInr = Number(
    affectedParcels
      .reduce((sum, p) => sum + p.baseCompensationInr, 0)
      .toFixed(2)
  );
  const totalCompensationInr = Number(
    affectedParcels
      .reduce((sum, p) => sum + p.totalCompensationInr, 0)
      .toFixed(2)
  );

  return {
    selectionMode,
    geometryInput,
    widthMeters: selectionMode === 'CORRIDOR' ? widthMeters : null,
    totalLengthMeters,
    totalAreaSqm,
    totalAreaGuntha: Number((totalAreaSqm / SQ_METERS_PER_GUNTHA).toFixed(3)),
    totalAreaAcres: Number((totalAreaSqm / SQ_METERS_PER_ACRE).toFixed(4)),
    ratePerSqm,
    multiplierFactor,
    solatiumPercent,
    acquisitionPolygon: zonePoly.geometry,
    affectedParcels,
    summary: {
      affectedCount: affectedParcels.length,
      totalAffectedSqm,
      totalAffectedGuntha: Number(
        (totalAffectedSqm / SQ_METERS_PER_GUNTHA).toFixed(3)
      ),
      totalAffectedAcres: Number(
        (totalAffectedSqm / SQ_METERS_PER_ACRE).toFixed(4)
      ),
      totalBaseCompensationInr,
      totalCompensationInr,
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

function parseCompensationParams(body: Record<string, unknown>) {
  const selectionMode: 'POLYGON' | 'CORRIDOR' =
    body.selectionMode === 'CORRIDOR' ? 'CORRIDOR' : 'POLYGON';
  const geometryInput = normalizeLatLngList(body.geometryInput);
  const widthMeters =
    selectionMode === 'CORRIDOR' ? Number(body.widthMeters ?? 18) : null;
  const ratePerSqm = Number(body.ratePerSqm ?? 2500);
  const multiplierFactor = Number(body.multiplierFactor ?? 1.0);
  const solatiumPercent = Number(body.solatiumPercent ?? 100.0);

  return {
    selectionMode,
    geometryInput,
    widthMeters,
    ratePerSqm,
    multiplierFactor,
    solatiumPercent,
  };
}

export const analyzeAcquisition = async (req: AuthRequest, res: Response) => {
  try {
    const parsedParams = parseCompensationParams(req.body || {});
    let selectionMode = parsedParams.selectionMode;
    let geometryInput = parsedParams.geometryInput;
    const widthMeters = parsedParams.widthMeters;
    const ratePerSqm = parsedParams.ratePerSqm;
    const multiplierFactor = parsedParams.multiplierFactor;
    const solatiumPercent = parsedParams.solatiumPercent;
    const targetPropertyId =
      typeof req.body?.targetPropertyId === 'string'
        ? req.body.targetPropertyId.trim()
        : '';

    if (targetPropertyId) {
      const targetProp = await prisma.property.findUnique({
        where: { id: targetPropertyId },
        select: { id: true, boundary: true },
      });
      if (!targetProp) {
        return sendError(res, 'Selected target plot not found.', 404);
      }
      const pts = normalizeBoundaryPoints(targetProp.boundary);
      if (pts.length < 3) {
        return sendError(
          res,
          'Selected plot has no valid GIS boundary polygon for full-plot acquisition.',
          400
        );
      }
      selectionMode = 'POLYGON';
      geometryInput = pts.map(([lat, lng]) => ({ lat, lng }));
    }

    if (selectionMode === 'POLYGON' && geometryInput.length < 3) {
      return sendError(
        res,
        'Polygon mode requires at least 3 corner coordinates.',
        400
      );
    }
    if (selectionMode === 'CORRIDOR') {
      if (geometryInput.length < 2) {
        return sendError(
          res,
          'Corridor mode requires at least 2 centerline waypoints.',
          400
        );
      }
      if (
        widthMeters === null ||
        !Number.isFinite(widthMeters) ||
        widthMeters < 2 ||
        widthMeters > 200
      ) {
        return sendError(
          res,
          'Corridor widthMeters must be between 2 and 200 meters.',
          400
        );
      }
    }

    if (!Number.isFinite(ratePerSqm) || ratePerSqm < 0) {
      return sendError(res, 'ratePerSqm must be a non-negative number.', 400);
    }
    if (
      !Number.isFinite(multiplierFactor) ||
      multiplierFactor < 1 ||
      multiplierFactor > 5
    ) {
      return sendError(
        res,
        'multiplierFactor must be between 1.0 and 5.0.',
        400
      );
    }
    if (
      !Number.isFinite(solatiumPercent) ||
      solatiumPercent < 0 ||
      solatiumPercent > 200
    ) {
      return sendError(
        res,
        'solatiumPercent must be between 0% and 200%.',
        400
      );
    }

    const zoneCoords = buildAcquisitionZoneGeometry(
      selectionMode,
      geometryInput,
      widthMeters
    );
    const zoneBbox = bbox(zoneCoords.zonePoly) as [number, number, number, number];
    const activeProperties = await fetchActiveProperties(zoneBbox);
    const analysis = analyzeAcquisitionAgainstParcels({
      selectionMode,
      geometryInput,
      widthMeters,
      ratePerSqm,
      multiplierFactor,
      solatiumPercent,
      activeProperties,
    });

    return sendSuccess(
      res,
      'Government land acquisition spatial & compensation analysis complete',
      analysis
    );
  } catch (err: any) {
    console.error('analyzeAcquisition error:', err);
    return sendError(
      res,
      err?.message || 'Failed to analyze government acquisition zone',
      400
    );
  }
};

export const createAcquisition = async (req: AuthRequest, res: Response) => {
  try {
    const { projectName, projectCode, projectCategory, status, notifyOwners } =
      req.body || {};

    const trimmedName =
      typeof projectName === 'string' ? projectName.trim() : '';
    if (trimmedName.length < 3) {
      return sendError(
        res,
        'Project name must be at least 3 characters.',
        400
      );
    }

    const parsedParams = parseCompensationParams(req.body || {});
    let selectionMode = parsedParams.selectionMode;
    let geometryInput = parsedParams.geometryInput;
    const widthMeters = parsedParams.widthMeters;
    const ratePerSqm = parsedParams.ratePerSqm;
    const multiplierFactor = parsedParams.multiplierFactor;
    const solatiumPercent = parsedParams.solatiumPercent;
    const targetPropertyId =
      typeof req.body?.targetPropertyId === 'string'
        ? req.body.targetPropertyId.trim()
        : '';

    if (targetPropertyId) {
      const targetProp = await prisma.property.findUnique({
        where: { id: targetPropertyId },
        select: { id: true, boundary: true },
      });
      if (!targetProp) {
        return sendError(res, 'Selected target plot not found.', 404);
      }
      const pts = normalizeBoundaryPoints(targetProp.boundary);
      if (pts.length < 3) {
        return sendError(
          res,
          'Selected plot has no valid GIS boundary polygon for full-plot acquisition.',
          400
        );
      }
      selectionMode = 'POLYGON';
      geometryInput = pts.map(([lat, lng]) => ({ lat, lng }));
    }

    if (selectionMode === 'POLYGON' && geometryInput.length < 3) {
      return sendError(
        res,
        'Polygon mode requires at least 3 corner coordinates.',
        400
      );
    }
    if (
      selectionMode === 'CORRIDOR' &&
      (geometryInput.length < 2 ||
        widthMeters === null ||
        !Number.isFinite(widthMeters) ||
        widthMeters < 2 ||
        widthMeters > 200)
    ) {
      return sendError(
        res,
        'Corridor mode requires 2+ waypoints and widthMeters between 2 and 200m.',
        400
      );
    }

    if (!Number.isFinite(ratePerSqm) || ratePerSqm < 0) {
      return sendError(res, 'ratePerSqm must be a non-negative number.', 400);
    }

    const normalizedCategory =
      typeof projectCategory === 'string' &&
      VALID_CATEGORIES.has(projectCategory)
        ? projectCategory
        : 'PUBLIC_INFRASTRUCTURE';

    const shouldNotify = notifyOwners === true;
    const normalizedStatus =
      typeof status === 'string' && VALID_STATUSES.has(status)
        ? status
        : 'PROPOSED';

    const zoneCoords = buildAcquisitionZoneGeometry(
      selectionMode,
      geometryInput,
      widthMeters
    );
    const zoneBbox = bbox(zoneCoords.zonePoly) as [number, number, number, number];
    const activeProperties = await fetchActiveProperties(zoneBbox);
    const analysis = analyzeAcquisitionAgainstParcels({
      selectionMode,
      geometryInput,
      widthMeters,
      ratePerSqm,
      multiplierFactor,
      solatiumPercent,
      activeProperties,
    });

    const created = await prisma.$transaction(async (tx) => {
      const acquisition = await tx.governmentAcquisition.create({
        data: {
          projectName: trimmedName,
          projectCode:
            typeof projectCode === 'string' && projectCode.trim().length > 0
              ? projectCode.trim()
              : null,
          projectCategory: normalizedCategory,
          selectionMode,
          widthMeters,
          geometryInput: geometryInput as unknown as object,
          acquisitionPolygon: analysis.acquisitionPolygon as unknown as object,
          totalAreaSqm: analysis.totalAreaSqm,
          ratePerSqm,
          multiplierFactor,
          solatiumPercent,
          status: normalizedStatus,
          createdById: req.user!.id,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, role: true } },
          verifiedBy: { select: { id: true, fullName: true, role: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CREATE_GOVT_ACQUISITION',
          entityType: 'GOVERNMENT_ACQUISITION',
          entityId: acquisition.id,
          details: {
            projectName: acquisition.projectName,
            projectCategory: acquisition.projectCategory,
            selectionMode: acquisition.selectionMode,
            totalAreaSqm: acquisition.totalAreaSqm,
            ratePerSqm: acquisition.ratePerSqm,
            affectedCount: analysis.summary.affectedCount,
            totalCompensationInr: analysis.summary.totalCompensationInr,
            status: normalizedStatus,
          },
        },
      });

      if (analysis.affectedParcels.length > 0) {
        const affectedIds = analysis.affectedParcels.map((p) => p.propertyId);
        await tx.property.updateMany({
          where: { id: { in: affectedIds } },
          data: {
            encumbranceStatus: 'GOVT_ACQUISITION_FREEZE',
            encumbranceDetails: {
              authorityOrBank: `Govt Acquisition: ${acquisition.projectName}`,
              referenceNo: acquisition.projectCode || acquisition.id.slice(0, 8).toUpperCase(),
              remarks: `Parcel lies inside ${acquisition.projectCategory.replace(/_/g, ' ')} zone.`,
              updatedAt: new Date().toISOString(),
            } as unknown as object,
          },
        });
      }

      const officers = await tx.user.findMany({
        where: { isActive: true, role: 'VERIFICATION_OFFICER' },
        select: { id: true },
      });
      if (officers.length > 0) {
        await tx.notification.createMany({
          data: officers.map((o) => ({
            userId: o.id,
            title: 'New Govt Acquisition Awaiting Verification',
            message: `Admin created "${acquisition.projectName}" (${analysis.summary.affectedCount} intersecting parcels). Please verify boundaries and parcel slices.`,
          })),
        });
      }

      if (shouldNotify && analysis.affectedParcels.length > 0) {
        const notifications = analysis.affectedParcels
          .filter((p) => Boolean(p.owner?.id))
          .map((p) => ({
            userId: p.owner!.id,
            title: 'Government Land Acquisition Notice',
            message: `Survey ${p.surveyNumber} (${p.district}) intersects "${acquisition.projectName}" (${acquisition.projectCategory.replace(/_/g, ' ')}). Affected: ${p.affectedAreaSqm.toLocaleString('en-IN')} sq.m (${p.affectedAreaGuntha} Guntha, ${p.affectedPercentage}%). Estimated RFCTLARR Compensation: ₹${p.totalCompensationInr.toLocaleString('en-IN')}.`,
          }));

        if (notifications.length > 0) {
          await tx.notification.createMany({ data: notifications });
        }
      }

      return acquisition;
    });

    return sendSuccess(
      res,
      'Government acquisition project created and queued for Officer verification',
      {
        acquisition: created,
        analysis,
      },
      201
    );
  } catch (err) {
    console.error('createAcquisition error:', err);
    return sendError(res, 'Failed to save government acquisition project', 500);
  }
};

export const verifyAcquisition = async (req: AuthRequest, res: Response) => {
  try {
    const { status, verificationRemarks } = req.body as {
      status?: string;
      verificationRemarks?: string;
    };

    if (status !== 'OFFICER_VERIFIED' && status !== 'DISCREPANCY_FLAGGED') {
      return sendError(
        res,
        'status must be OFFICER_VERIFIED or DISCREPANCY_FLAGGED',
        400
      );
    }

    const acq = await prisma.governmentAcquisition.findUnique({
      where: { id: req.params.id },
    });
    if (!acq) {
      return sendError(res, 'Government acquisition project not found', 404);
    }

    if (acq.status === 'AWARD_PUBLISHED') {
      return sendError(
        res,
        'Cannot modify verification after the final award has been published.',
        400
      );
    }

    const remarksText =
      typeof verificationRemarks === 'string' &&
      verificationRemarks.trim().length > 0
        ? verificationRemarks.trim()
        : null;

    if (status === 'DISCREPANCY_FLAGGED' && !remarksText) {
      return sendError(
        res,
        'Please provide verification remarks explaining the boundary discrepancy.',
        400
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.governmentAcquisition.update({
        where: { id: acq.id },
        data: {
          status,
          verifiedById: req.user!.id,
          verifiedAt: new Date(),
          verificationRemarks: remarksText,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, role: true } },
          verifiedBy: { select: { id: true, fullName: true, role: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'VERIFY_GOVT_ACQUISITION',
          entityType: 'GOVERNMENT_ACQUISITION',
          entityId: acq.id,
          details: {
            projectName: acq.projectName,
            status,
            verificationRemarks: remarksText,
          },
        },
      });

      const admins = await tx.user.findMany({
        where: { isActive: true, role: 'ADMIN' },
        select: { id: true },
      });
      const adminIds = Array.from(
        new Set([acq.createdById, ...admins.map((a) => a.id)])
      );

      if (adminIds.length > 0) {
        await tx.notification.createMany({
          data: adminIds.map((adminId) => ({
            userId: adminId,
            title:
              status === 'OFFICER_VERIFIED'
                ? 'Acquisition Verified by Officer'
                : 'Acquisition Discrepancy Flagged',
            message: `Officer ${req.user!.fullName} marked "${acq.projectName}" as ${status.replace(
              /_/g,
              ' '
            )}.${remarksText ? ` Remarks: ${remarksText}` : ''}`,
          })),
        });
      }

      return saved;
    });

    return sendSuccess(
      res,
      status === 'OFFICER_VERIFIED'
        ? 'Acquisition project marked as OFFICER_VERIFIED'
        : 'Boundary discrepancy flagged for Admin review',
      updated
    );
  } catch (err) {
    console.error('verifyAcquisition error:', err);
    return sendError(res, 'Failed to verify government acquisition', 500);
  }
};

export const publishAcquisition = async (req: AuthRequest, res: Response) => {
  try {
    const acq = await prisma.governmentAcquisition.findUnique({
      where: { id: req.params.id },
    });
    if (!acq) {
      return sendError(res, 'Government acquisition project not found', 404);
    }

    if (acq.status === 'AWARD_PUBLISHED') {
      return sendError(
        res,
        'Compensation award for this acquisition is already published.',
        400
      );
    }

    if (acq.status !== 'OFFICER_VERIFIED') {
      return sendError(
        res,
        'Acquisition must be OFFICER_VERIFIED by a Verification Officer before publishing the final award.',
        400
      );
    }

    const activeProperties = await fetchActiveProperties();
    const geometryInput = normalizeLatLngList(acq.geometryInput);
    const selectionMode: 'POLYGON' | 'CORRIDOR' =
      acq.selectionMode === 'CORRIDOR' ? 'CORRIDOR' : 'POLYGON';

    const analysis = analyzeAcquisitionAgainstParcels({
      selectionMode,
      geometryInput,
      widthMeters: acq.widthMeters,
      ratePerSqm: acq.ratePerSqm,
      multiplierFactor: acq.multiplierFactor,
      solatiumPercent: acq.solatiumPercent,
      activeProperties,
      precomputedPolygon:
        acq.acquisitionPolygon as unknown as Polygon | MultiPolygon,
    });

    const published = await prisma.$transaction(async (tx) => {
      const saved = await tx.governmentAcquisition.update({
        where: { id: acq.id },
        data: { status: 'AWARD_PUBLISHED' },
        include: {
          createdBy: { select: { id: true, fullName: true, role: true } },
          verifiedBy: { select: { id: true, fullName: true, role: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'PUBLISH_ACQUISITION_AWARD',
          entityType: 'GOVERNMENT_ACQUISITION',
          entityId: acq.id,
          details: {
            projectName: acq.projectName,
            affectedCount: analysis.summary.affectedCount,
            totalCompensationInr: analysis.summary.totalCompensationInr,
          },
        },
      });

      if (analysis.affectedParcels.length > 0) {
        const affectedIds = analysis.affectedParcels.map((p) => p.propertyId);
        await tx.property.updateMany({
          where: { id: { in: affectedIds } },
          data: {
            encumbranceStatus: 'GOVT_ACQUISITION_FREEZE',
            encumbranceDetails: {
              authorityOrBank: `Govt Acquisition Award: ${acq.projectName}`,
              referenceNo: acq.projectCode || acq.id.slice(0, 8).toUpperCase(),
              remarks: 'RFCTLARR 2013 Award Published — Construction & transfer frozen.',
              updatedAt: new Date().toISOString(),
            } as unknown as object,
          },
        });
      }

      const ownerNotifications = analysis.affectedParcels
        .filter((p) => Boolean(p.owner?.id))
        .map((p) => ({
          userId: p.owner!.id,
          title: 'Final Govt Acquisition Compensation Award Published',
          message: `Compensation Award published for "${acq.projectName}". Your Survey ${p.surveyNumber} (${p.district}) has ${p.affectedAreaSqm.toLocaleString('en-IN')} sq.m (${p.affectedAreaGuntha} Guntha, ${p.affectedPercentage}%) affected. Awarded RFCTLARR Compensation: ₹${p.totalCompensationInr.toLocaleString('en-IN')}.`,
        }));

      if (ownerNotifications.length > 0) {
        await tx.notification.createMany({ data: ownerNotifications });
      }

      await appendLedgerBlock(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType: 'ACQUISITION_AWARD_PUBLISHED',
          entityType: 'GOVERNMENT_ACQUISITION',
          entityId: acq.id,
          payload: {
            projectName: acq.projectName,
            projectCode: acq.projectCode,
            affectedCount: analysis.summary.affectedCount,
            totalCompensationInr: analysis.summary.totalCompensationInr,
          },
          summary: `RFCTLARR Award Published for "${acq.projectName}" (${analysis.summary.affectedCount} parcels frozen, ₹${Math.round(analysis.summary.totalCompensationInr).toLocaleString('en-IN')})`,
        },
        tx
      );

      return saved;
    });

    return sendSuccess(
      res,
      `Compensation award published and ${analysis.summary.affectedCount} affected parcel notification(s) sent`,
      {
        acquisition: published,
        analysis,
      }
    );
  } catch (err) {
    console.error('publishAcquisition error:', err);
    return sendError(res, 'Failed to publish acquisition award', 500);
  }
};

export const getAcquisitions = async (_req: AuthRequest, res: Response) => {
  try {
    const [acquisitions, activeProperties] = await Promise.all([
      prisma.governmentAcquisition.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: { select: { id: true, fullName: true, role: true } },
          verifiedBy: { select: { id: true, fullName: true, role: true } },
        },
      }),
      fetchActiveProperties(),
    ]);

    const enriched = acquisitions.map((acq) => {
      const geometryInput = normalizeLatLngList(acq.geometryInput);
      const selectionMode: 'POLYGON' | 'CORRIDOR' =
        acq.selectionMode === 'CORRIDOR' ? 'CORRIDOR' : 'POLYGON';

      let summary = {
        affectedCount: 0,
        totalAffectedSqm: 0,
        totalAffectedGuntha: 0,
        totalAffectedAcres: 0,
        totalBaseCompensationInr: 0,
        totalCompensationInr: 0,
        fullAcquisitionCount: 0,
        majorImpactCount: 0,
        partialWideningCount: 0,
      };

      try {
        const analysis = analyzeAcquisitionAgainstParcels({
          selectionMode,
          geometryInput,
          widthMeters: acq.widthMeters,
          ratePerSqm: acq.ratePerSqm,
          multiplierFactor: acq.multiplierFactor,
          solatiumPercent: acq.solatiumPercent,
          activeProperties,
          precomputedPolygon:
            acq.acquisitionPolygon as unknown as Polygon | MultiPolygon,
        });
        summary = analysis.summary;
      } catch {
        // Keep zero summary if malformed
      }

      return {
        ...acq,
        summary,
      };
    });

    return sendSuccess(
      res,
      'Government acquisition projects retrieved successfully',
      enriched
    );
  } catch (err) {
    console.error('getAcquisitions error:', err);
    return sendError(res, 'Failed to retrieve acquisition projects', 500);
  }
};

export const getAcquisitionById = async (req: AuthRequest, res: Response) => {
  try {
    const acq = await prisma.governmentAcquisition.findUnique({
      where: { id: req.params.id },
      include: {
        createdBy: { select: { id: true, fullName: true, role: true } },
        verifiedBy: { select: { id: true, fullName: true, role: true } },
      },
    });
    if (!acq) {
      return sendError(res, 'Government acquisition project not found', 404);
    }

    const activeProperties = await fetchActiveProperties();
    const geometryInput = normalizeLatLngList(acq.geometryInput);
    const selectionMode: 'POLYGON' | 'CORRIDOR' =
      acq.selectionMode === 'CORRIDOR' ? 'CORRIDOR' : 'POLYGON';

    const analysis = analyzeAcquisitionAgainstParcels({
      selectionMode,
      geometryInput,
      widthMeters: acq.widthMeters,
      ratePerSqm: acq.ratePerSqm,
      multiplierFactor: acq.multiplierFactor,
      solatiumPercent: acq.solatiumPercent,
      activeProperties,
      precomputedPolygon:
        acq.acquisitionPolygon as unknown as Polygon | MultiPolygon,
    });

    const scopedAnalysis =
      req.user!.role === 'USER'
        ? {
            ...analysis,
            affectedParcels: analysis.affectedParcels.filter(
              (p) => p.owner?.id === req.user!.id
            ),
          }
        : analysis;

    return sendSuccess(res, 'Acquisition project details retrieved', {
      acquisition: acq,
      analysis: scopedAnalysis,
    });
  } catch (err) {
    console.error('getAcquisitionById error:', err);
    return sendError(res, 'Failed to retrieve acquisition project', 500);
  }
};

export const deleteAcquisition = async (req: AuthRequest, res: Response) => {
  try {
    const acq = await prisma.governmentAcquisition.findUnique({
      where: { id: req.params.id },
    });
    if (!acq) {
      return sendError(res, 'Government acquisition project not found', 404);
    }

    await prisma.$transaction([
      prisma.acquisitionClaim.deleteMany({ where: { acquisitionId: acq.id } }),
      prisma.governmentAcquisition.delete({ where: { id: acq.id } }),
      prisma.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'DELETE_GOVT_ACQUISITION',
          entityType: 'GOVERNMENT_ACQUISITION',
          entityId: acq.id,
          details: {
            projectName: acq.projectName,
            projectCategory: acq.projectCategory,
          },
        },
      }),
    ]);

    return sendSuccess(res, 'Government acquisition project deleted');
  } catch (err) {
    console.error('deleteAcquisition error:', err);
    return sendError(res, 'Failed to delete acquisition project', 500);
  }
};

export const getAcquisitionClaims = async (req: AuthRequest, res: Response) => {
  try {
    const where: Record<string, unknown> = { acquisitionId: req.params.id };
    if (req.user!.role === 'USER') {
      where.ownerId = req.user!.id;
    }

    const claims = await prisma.acquisitionClaim.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        property: {
          select: {
            id: true,
            surveyNumber: true,
            ulpin: true,
            encumbranceStatus: true,
          },
        },
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
            isKycVerified: true,
          },
        },
      },
    });

    return sendSuccess(res, 'Acquisition claims retrieved', claims);
  } catch (err) {
    console.error('getAcquisitionClaims error:', err);
    return sendError(res, 'Failed to load acquisition claims', 500);
  }
};

export const submitAcquisitionClaim = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { propertyId, claimType, bankAccountMasked, ifscCode, remarks } =
      req.body as {
        propertyId?: string;
        claimType?: string;
        bankAccountMasked?: string;
        ifscCode?: string;
        remarks?: string;
      };

    if (!propertyId) {
      return sendError(res, 'propertyId is required', 400);
    }

    const allowedClaimTypes = new Set([
      'BANK_KYC_AND_PAYOUT',
      'COMPENSATION_ACCEPTANCE',
      'AREA_MEASUREMENT_OBJECTION',
      'STRUCTURE_WELL_BONUS',
      'RATE_REVISION_CLAIM',
      'OBJECTION_ENHANCEMENT',
    ]);
    const validClaimType =
      claimType && allowedClaimTypes.has(claimType)
        ? claimType
        : 'BANK_KYC_AND_PAYOUT';

    const isBankPayoutClaim =
      validClaimType === 'BANK_KYC_AND_PAYOUT' ||
      validClaimType === 'COMPENSATION_ACCEPTANCE';

    const [acquisition, property] = await Promise.all([
      prisma.governmentAcquisition.findUnique({
        where: { id: req.params.id },
      }),
      prisma.property.findUnique({ where: { id: propertyId } }),
    ]);

    if (!acquisition) {
      return sendError(res, 'Government acquisition project not found', 404);
    }
    if (!property) {
      return sendError(res, 'Affected parcel not found', 404);
    }
    if (property.ownerId !== req.user!.id) {
      return sendError(
        res,
        'You can only file a compensation claim for your own affected parcel.',
        403
      );
    }

    const claim = await prisma.$transaction(async (tx) => {
      const created = await tx.acquisitionClaim.create({
        data: {
          acquisitionId: acquisition.id,
          propertyId: property.id,
          ownerId: req.user!.id,
          claimType: validClaimType,
          bankAccountMasked:
            isBankPayoutClaim &&
            typeof bankAccountMasked === 'string' &&
            bankAccountMasked.trim()
              ? bankAccountMasked.trim()
              : null,
          ifscCode:
            isBankPayoutClaim &&
            typeof ifscCode === 'string' &&
            ifscCode.trim()
              ? ifscCode.trim().toUpperCase()
              : null,
          remarks:
            typeof remarks === 'string' && remarks.trim()
              ? remarks.trim()
              : null,
          payoutStatus: 'PENDING_REVIEW',
        },
        include: {
          property: {
            select: {
              id: true,
              surveyNumber: true,
              ulpin: true,
              encumbranceStatus: true,
            },
          },
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
              isKycVerified: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'SUBMIT_ACQUISITION_CLAIM',
          entityType: 'ACQUISITION_CLAIM',
          entityId: created.id,
          details: {
            acquisitionId: acquisition.id,
            projectName: acquisition.projectName,
            surveyNumber: property.surveyNumber,
            claimType: validClaimType,
          },
        },
      });

      const reviewers = await tx.user.findMany({
        where: {
          isActive: true,
          role: { in: ['VERIFICATION_OFFICER', 'ADMIN'] },
        },
        select: { id: true },
      });
      if (reviewers.length > 0) {
        await tx.notification.createMany({
          data: reviewers.map((r) => ({
            userId: r.id,
            title: 'New Acquisition Claim Filed',
            message: `${req.user!.fullName} submitted a ${validClaimType.replace(
              /_/g,
              ' '
            )} claim for Survey ${property.surveyNumber} (${acquisition.projectName}).`,
          })),
        });
      }

      return created;
    });

    return sendSuccess(res, 'Acquisition claim submitted successfully', claim, 201);
  } catch (err) {
    console.error('submitAcquisitionClaim error:', err);
    return sendError(res, 'Failed to submit acquisition claim', 500);
  }
};

export const resolveAcquisitionClaim = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const {
      payoutStatus,
      bonusStructureInr,
      utrNumber,
      officerResolution,
    } = req.body as {
      payoutStatus?: string;
      bonusStructureInr?: number | string;
      utrNumber?: string;
      officerResolution?: string;
    };

    const allowed = new Set([
      'APPROVED_FOR_PAYOUT',
      'DISBURSED_UTR',
      'APPROVED_FOR_DISBURSAL',
      'DISBURSED',
      'DISPUTED',
    ]);
    if (!payoutStatus || !allowed.has(payoutStatus)) {
      return sendError(
        res,
        'payoutStatus must be APPROVED_FOR_PAYOUT, DISBURSED_UTR, APPROVED_FOR_DISBURSAL, DISBURSED, or DISPUTED',
        400
      );
    }

    const existing = await prisma.acquisitionClaim.findUnique({
      where: { id: req.params.claimId },
      include: {
        acquisition: { select: { projectName: true } },
        property: { select: { surveyNumber: true } },
      },
    });
    if (!existing) {
      return sendError(res, 'Acquisition claim not found', 404);
    }

    const bonus = Math.max(0, Number(bonusStructureInr) || 0);
    const utr =
      typeof utrNumber === 'string' && utrNumber.trim()
        ? utrNumber.trim()
        : null;
    const resolutionText =
      typeof officerResolution === 'string' && officerResolution.trim()
        ? officerResolution.trim()
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.acquisitionClaim.update({
        where: { id: existing.id },
        data: {
          payoutStatus,
          bonusStructureInr: bonus,
          utrNumber: utr,
          officerResolution: resolutionText,
        },
        include: {
          property: {
            select: {
              id: true,
              surveyNumber: true,
              ulpin: true,
              encumbranceStatus: true,
            },
          },
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
              isKycVerified: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'RESOLVE_ACQUISITION_CLAIM',
          entityType: 'ACQUISITION_CLAIM',
          entityId: existing.id,
          details: {
            payoutStatus,
            bonusStructureInr: bonus,
            utrNumber: utr,
            officerResolution: resolutionText,
          },
        },
      });

      const isSettled =
        payoutStatus === 'APPROVED_FOR_PAYOUT' ||
        payoutStatus === 'DISBURSED_UTR' ||
        payoutStatus === 'APPROVED_FOR_DISBURSAL' ||
        payoutStatus === 'DISBURSED';

      if (isSettled) {
        await tx.notification.updateMany({
          where: {
            userId: existing.ownerId,
            isRead: false,
            message: { contains: existing.property.surveyNumber },
            title: { contains: 'Acquisition' },
          },
          data: { isRead: true },
        });
      }

      await tx.notification.create({
        data: {
          userId: existing.ownerId,
          title: `Acquisition Claim: ${payoutStatus.replace(/_/g, ' ')}`,
          message: `Your claim for Survey ${existing.property.surveyNumber} (${
            existing.acquisition.projectName
          }) was updated to ${payoutStatus.replace(/_/g, ' ')}.${
            utr ? ` UTR: ${utr}.` : ''
          }`,
        },
      });

      await appendLedgerBlock(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType: 'ACQUISITION_CLAIM_RESOLVED',
          entityType: 'ACQUISITION_CLAIM',
          entityId: existing.id,
          ulpin: saved.property?.ulpin || null,
          payload: {
            claimId: existing.id,
            surveyNumber: existing.property.surveyNumber,
            payoutStatus,
            bonusStructureInr: bonus,
            utrNumber: utr,
          },
          summary: `Acquisition claim on Survey ${existing.property.surveyNumber} marked ${payoutStatus}${utr ? ` (UTR ${utr})` : ''}`,
        },
        tx
      );

      return saved;
    });

    return sendSuccess(res, 'Acquisition claim resolved', updated);
  } catch (err) {
    console.error('resolveAcquisitionClaim error:', err);
    return sendError(res, 'Failed to resolve acquisition claim', 500);
  }
};
