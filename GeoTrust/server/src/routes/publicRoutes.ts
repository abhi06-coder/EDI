import { Request, Response, Router } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { sendError, sendSuccess } from '../utils/response';

const router = Router();

function convertToSqMeters(areaValue: number, unit: string): number {
  const normalized = (unit || '').toUpperCase();
  if (normalized === 'ACRES' || normalized === 'ACRE') return areaValue * 4046.8564224;
  if (normalized === 'HECTARES' || normalized === 'HECTARE') return areaValue * 10000;
  if (normalized === 'GUNTHA') return areaValue * 1011.7141056;
  if (normalized === 'SQ_FEET' || normalized === 'SQFT') return areaValue * 0.09290304;
  return areaValue;
}

router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const [
      properties,
      verifiedParcels,
      bandhkamPermits,
      sanctionedPermits,
      activeAcquisitions,
      ledgerBlocks,
    ] = await Promise.all([
      prisma.property.findMany({
        where: { deletionStatus: { not: 'APPROVED' } },
        select: { area: true, areaUnit: true },
      }),
      prisma.property.count({
        where: {
          deletionStatus: { not: 'APPROVED' },
          OR: [
            { ulpin: { not: null } },
            { applications: { some: { status: 'APPROVED' } } },
          ],
        },
      }),
      prisma.buildingPermission.count(),
      prisma.buildingPermission.count({
        where: {
          status: {
            in: [
              'COMMENCEMENT_APPROVED',
              'PLINTH_VERIFIED',
              'OCCUPANCY_GRANTED',
            ],
          },
        },
      }),
      prisma.governmentAcquisition.count(),
      prisma.ledgerBlock.count(),
    ]);

    const totalAreaSqm = properties.reduce(
      (sum, p) => sum + convertToSqMeters(Number(p.area) || 0, p.areaUnit),
      0
    );

    return sendSuccess(res, 'Platform governance statistics retrieved', {
      totalParcels: properties.length,
      verifiedParcels,
      totalAreaSqm: Number(totalAreaSqm.toFixed(2)),
      bandhkamPermits,
      sanctionedPermits,
      activeAcquisitions,
      ledgerBlocks,
    });
  } catch (err) {
    console.error('Public governance stats error:', err);
    return sendError(res, 'Failed to fetch platform governance statistics', 500);
  }
});

router.get(
  '/parcels/region-counts',
  authenticate,
  authorize('ADMIN'),
  async (_req: Request, res: Response) => {
    try {
      const grouped = await prisma.property.groupBy({
        by: ['district'],
        where: { deletionStatus: { not: 'APPROVED' } },
        _count: { _all: true },
        _avg: { latitude: true, longitude: true },
      });

      const regions = grouped
        .map((row) => ({
          district: row.district,
          count: row._count._all,
          lat: row._avg.latitude !== null ? Number(Number(row._avg.latitude).toFixed(6)) : 19.076,
          lng: row._avg.longitude !== null ? Number(Number(row._avg.longitude).toFixed(6)) : 73.8,
        }))
        .filter((r) => r.count > 0);

      return sendSuccess(res, 'Registry region counts retrieved', regions);
    } catch (err) {
      console.error('Registry region counts error:', err);
      return sendError(res, 'Failed to retrieve region counts', 500);
    }
  }
);

router.get(
  '/parcels/search',
  authenticate,
  authorize('ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const minLat = Number(req.query.minLat);
      const maxLat = Number(req.query.maxLat);
      const minLng = Number(req.query.minLng);
      const maxLng = Number(req.query.maxLng);
      const hasBounds =
        Number.isFinite(minLat) &&
        Number.isFinite(maxLat) &&
        Number.isFinite(minLng) &&
        Number.isFinite(maxLng) &&
        minLat <= maxLat &&
        minLng <= maxLng;
      const rawLimit = parseInt(String(req.query.limit ?? '500'), 10);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(500, Math.max(1, rawLimit))
        : 500;

      const where = {
        deletionStatus: { not: 'APPROVED' },
        ...(hasBounds
          ? {
              latitude: { gte: minLat, lte: maxLat },
              longitude: { gte: minLng, lte: maxLng },
            }
          : {}),
        ...(q.length > 0
          ? {
              OR: [
                { ulpin: { contains: q, mode: 'insensitive' as const } },
                { surveyNumber: { contains: q, mode: 'insensitive' as const } },
                { village: { contains: q, mode: 'insensitive' as const } },
                { taluka: { contains: q, mode: 'insensitive' as const } },
                { district: { contains: q, mode: 'insensitive' as const } },
                {
                  owner: {
                    fullName: { contains: q, mode: 'insensitive' as const },
                  },
                },
              ],
            }
          : {}),
      };

      const parcels = await prisma.property.findMany({
        where,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ulpin: true,
          surveyNumber: true,
          khataNumber: true,
          propertyType: true,
          occupancyClass: true,
          landUseType: true,
          chaturseem: true,
          encumbranceStatus: true,
          encumbranceDetails: true,
          area: true,
          areaUnit: true,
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
              isKycVerified: true,
            },
          },
          applications: {
            select: {
              applicationNumber: true,
              status: true,
              submittedAt: true,
            },
            orderBy: { submittedAt: 'desc' },
            take: 1,
          },
          buildingPermissions: {
            where: {
              status: {
                in: [
                  'COMMENCEMENT_APPROVED',
                  'PLINTH_VERIFIED',
                  'OCCUPANCY_GRANTED',
                ],
              },
            },
            select: {
              id: true,
              permitNumber: true,
              projectTitle: true,
              constructionType: true,
              proposedFsi: true,
              permissibleFsi: true,
              numberOfFloors: true,
              status: true,
              ccIssuedAt: true,
              ocIssuedAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      const sanitized = parcels.map((p) => {
        const encDetails = (p.encumbranceDetails || null) as {
          authorityOrBank?: string;
          referenceNo?: string;
          remarks?: string;
        } | null;

        const areaSqm = Number(
          convertToSqMeters(Number(p.area) || 0, p.areaUnit).toFixed(2)
        );
        const pts = Array.isArray(p.boundary)
          ? (p.boundary as unknown[]).filter(
              (pt): pt is [number, number] =>
                Array.isArray(pt) &&
                pt.length === 2 &&
                typeof pt[0] === 'number' &&
                typeof pt[1] === 'number'
            )
          : [];
        const centroidLat =
          p.latitude != null
            ? Number(p.latitude)
            : pts.length > 0
            ? pts.reduce((acc, pt) => acc + pt[0], 0) / pts.length
            : null;
        const centroidLng =
          p.longitude != null
            ? Number(p.longitude)
            : pts.length > 0
            ? pts.reduce((acc, pt) => acc + pt[1], 0) / pts.length
            : null;

        return {
          id: p.id,
          ulpin: p.ulpin,
          surveyNumber: p.surveyNumber,
          khataNumber: p.khataNumber,
          propertyType: p.propertyType,
          occupancyClass: p.occupancyClass,
          landUseType: p.landUseType,
          chaturseem: p.chaturseem,
          encumbranceStatus: p.encumbranceStatus || 'CLEAR',
          encumbranceSummary:
            encDetails &&
            (encDetails.authorityOrBank ||
              encDetails.referenceNo ||
              encDetails.remarks)
              ? {
                  authorityOrBank: encDetails.authorityOrBank || null,
                  referenceNo: encDetails.referenceNo || null,
                  remarks: encDetails.remarks || null,
                }
              : null,
          area: p.area,
          areaUnit: p.areaUnit,
          areaSqm,
          village: p.village,
          taluka: p.taluka,
          district: p.district,
          state: p.state,
          latitude: p.latitude,
          longitude: p.longitude,
          centroid:
            centroidLat !== null && centroidLng !== null
              ? { lat: Number(centroidLat.toFixed(6)), lng: Number(centroidLng.toFixed(6)) }
              : null,
          boundary: p.boundary,
          owner: p.owner || null,
          verificationStatus: p.applications[0]?.status || 'UNVERIFIED',
          verificationReference: p.applications[0]?.applicationNumber || null,
          sanctionedBuildingPermits: p.buildingPermissions,
        };
      });

      return sendSuccess(res, 'Title & ULPIN registry results retrieved', sanitized);
    } catch (err) {
      console.error('Title registry parcel search error:', err);
      return sendError(res, 'Failed to search title & ULPIN registry', 500);
    }
  }
);

export default router;
