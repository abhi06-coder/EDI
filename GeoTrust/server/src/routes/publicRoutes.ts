import { Request, Response, Router } from 'express';
import prisma from '../config/database';
import { sendError, sendSuccess } from '../utils/response';

const router = Router();

router.get('/parcels/search', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const where =
      q.length > 0
        ? {
            deletionStatus: { not: 'APPROVED' },
            OR: [
              { ulpin: { contains: q, mode: 'insensitive' as const } },
              { surveyNumber: { contains: q, mode: 'insensitive' as const } },
              { village: { contains: q, mode: 'insensitive' as const } },
              { district: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : { deletionStatus: { not: 'APPROVED' } };

    const parcels = await prisma.property.findMany({
      where,
      take: 25,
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
          (encDetails.authorityOrBank || encDetails.referenceNo || encDetails.remarks)
            ? {
                authorityOrBank: encDetails.authorityOrBank || null,
                referenceNo: encDetails.referenceNo || null,
                remarks: encDetails.remarks || null,
              }
            : null,
        area: p.area,
        areaUnit: p.areaUnit,
        village: p.village,
        taluka: p.taluka,
        district: p.district,
        state: p.state,
        latitude: p.latitude,
        longitude: p.longitude,
        boundary: p.boundary,
        verificationStatus: p.applications[0]?.status || 'UNVERIFIED',
        verificationReference: p.applications[0]?.applicationNumber || null,
        sanctionedBuildingPermits: p.buildingPermissions,
      };
    });

    return sendSuccess(res, 'Public parcel verification results retrieved', sanitized);
  } catch (err) {
    console.error('Public parcel search error:', err);
    return sendError(res, 'Failed to search public parcel registry', 500);
  }
});

export default router;
