import { Response } from 'express';
import { area, booleanIntersects, centroid } from '@turf/turf';
import type { Feature, Polygon } from 'geojson';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import { mintUlpinFromCentroid } from '../utils/ulpin';
import {
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from '../utils/spatialOverlap';
import {
  appendLedgerBlock,
  computeSha256Hex,
} from '../services/blockchainService';

const REGION_COORDS: Record<string, [number, number]> = {
  pune: [18.5204, 73.8567],
  nashik: [19.9975, 73.7898],
  mumbai: [19.076, 72.8777],
  thane: [19.2183, 72.9781],
  nagpur: [21.1458, 79.0882],
  kolhapur: [16.705, 74.2433],
  satara: [17.6805, 74.0183],
  solapur: [17.6599, 75.9064],
  aurangabad: [19.8762, 75.3433],
  'chhatrapati sambhajinagar': [19.8762, 75.3433],
  mulshi: [18.5108, 73.6818],
  pirangut: [18.5108, 73.6818],
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const getUsers = async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        isKycVerified: true,
        kycProvider: true,
        assignedRegion: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, 'Users retrieved successfully', users);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const updateUserRole = async (req: AuthRequest, res: Response) => {
  const { role } = req.body;
  const validRoles = ['USER', 'VERIFICATION_OFFICER', 'ADMIN'];

  if (!validRoles.includes(role)) {
    return sendError(res, `Invalid role. Valid roles: ${validRoles.join(', ')}`, 400);
  }

  try {
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { role },
      select: { id: true, fullName: true, email: true, role: true },
    });

    // Audit log the role change
    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'UPDATE_ROLE',
        entityType: 'USER',
        entityId: user.id,
        details: { newRole: role },
      },
    });

    return sendSuccess(res, 'User role updated successfully', user);
  } catch {
    return sendError(res, 'User not found or update failed', 404);
  }
};

export const getReports = async (_req: AuthRequest, res: Response) => {
  try {
    const [totalUsers, totalProperties, totalApplications, statusCounts] =
      await Promise.all([
        prisma.user.count(),
        prisma.property.count(),
        prisma.application.count(),
        prisma.application.groupBy({
          by: ['status'],
          _count: { status: true },
        }),
      ]);

    const statusSummary: Record<string, number> = {};
    statusCounts.forEach((s: { status: string; _count: { status: number } }) => {
      statusSummary[s.status] = s._count.status;
    });

    return sendSuccess(res, 'Reports retrieved successfully', {
      totalUsers,
      totalProperties,
      totalApplications,
      statusSummary,
    });
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const getAuditLogs = async (_req: AuthRequest, res: Response) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { fullName: true, email: true } },
      },
    });
    return sendSuccess(res, 'Audit logs retrieved successfully', logs);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const updateUserRegion = async (req: AuthRequest, res: Response) => {
  try {
    const { assignedRegion } = req.body as { assignedRegion?: string | null };
    const regionVal =
      typeof assignedRegion === 'string' && assignedRegion.trim().length > 0
        ? assignedRegion.trim()
        : null;

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { assignedRegion: regionVal },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        assignedRegion: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'UPDATE_OFFICER_REGION',
        entityType: 'USER',
        entityId: user.id,
        details: { assignedRegion: regionVal },
      },
    });

    return sendSuccess(res, 'Officer region updated successfully', user);
  } catch {
    return sendError(res, 'User not found or region update failed', 404);
  }
};

export const getRecommendedOfficers = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: {
        property: {
          select: {
            id: true,
            surveyNumber: true,
            district: true,
            taluka: true,
            village: true,
            state: true,
            address: true,
            latitude: true,
            longitude: true,
          },
        },
      },
    });
    if (!app) return sendError(res, 'Application not found', 404);

    const officers = await prisma.user.findMany({
      where: { role: 'VERIFICATION_OFFICER', isActive: true },
      select: {
        id: true,
        fullName: true,
        email: true,
        assignedRegion: true,
        assignedApplications: {
          where: {
            status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'RESUBMITTED'] },
          },
          select: { id: true },
        },
      },
    });

    const parcelText = [
      app.property?.district,
      app.property?.taluka,
      app.property?.village,
      app.property?.address,
      app.property?.state,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const parcelLat = app.property?.latitude
      ? Number(app.property.latitude)
      : null;
    const parcelLng = app.property?.longitude
      ? Number(app.property.longitude)
      : null;

    const ranked = officers
      .map((off) => {
        let score = 50;
        const reasons: string[] = [];
        const region = (off.assignedRegion || '').trim();
        const regionLower = region.toLowerCase();
        const pendingCount = off.assignedApplications.length;

        let distanceKm: number | null = null;
        if (regionLower && parcelText.includes(regionLower)) {
          score += 36;
          reasons.push(`Assigned to ${region} Region`);
        } else if (regionLower) {
          const regionCoords = REGION_COORDS[regionLower];
          if (
            regionCoords &&
            parcelLat !== null &&
            parcelLng !== null &&
            Number.isFinite(parcelLat) &&
            Number.isFinite(parcelLng)
          ) {
            distanceKm = Math.round(
              haversineKm(parcelLat, parcelLng, regionCoords[0], regionCoords[1])
            );
            if (distanceKm <= 60) {
              score += 26;
              reasons.push(`${region} (${distanceKm} km from parcel)`);
            } else if (distanceKm <= 160) {
              score += 14;
              reasons.push(`${region} (~${distanceKm} km proximity)`);
            } else {
              reasons.push(`Cross-region (${region}, ~${distanceKm} km)`);
            }
          } else {
            reasons.push(`Primary Region: ${region}`);
          }
        } else {
          reasons.push('Unassigned region (All-Maharashtra pool)');
        }

        if (pendingCount === 0) {
          score += 14;
          reasons.push('Zero pending queue');
        } else if (pendingCount <= 2) {
          score += 9;
          reasons.push(`Low queue (${pendingCount} pending)`);
        } else if (pendingCount <= 5) {
          score += 3;
          reasons.push(`Moderate queue (${pendingCount} pending)`);
        } else {
          score -= 6;
          reasons.push(`High queue (${pendingCount} pending)`);
        }

        const aiMatchScore = Math.max(15, Math.min(99, score));
        return {
          officerId: off.id,
          fullName: off.fullName,
          email: off.email,
          assignedRegion: off.assignedRegion,
          pendingCount,
          distanceKm,
          aiMatchScore,
          aiRecommendationReason: `Recommended (${aiMatchScore}% Match) — ${reasons.join(' • ')}`,
        };
      })
      .sort((a, b) => b.aiMatchScore - a.aiMatchScore);

    return sendSuccess(res, 'Regional officer recommendations computed', {
      applicationId: app.id,
      parcelLocation: [
        app.property?.village,
        app.property?.taluka,
        app.property?.district,
      ]
        .filter(Boolean)
        .join(', '),
      topRecommendation: ranked[0] || null,
      candidates: ranked,
    });
  } catch (err) {
    console.error('getRecommendedOfficers error:', err);
    return sendError(res, 'Failed to compute officer recommendations', 500);
  }
};

export const adminOverrideApplication = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { decision, remarks } = req.body as {
      decision?: string;
      remarks?: string;
    };

    const allowed = new Set([
      'APPROVED',
      'REJECTED',
      'ADDITIONAL_INFO_REQUIRED',
      'UNDER_REVIEW',
    ]);
    if (!decision || !allowed.has(decision)) {
      return sendError(
        res,
        'decision must be APPROVED, REJECTED, ADDITIONAL_INFO_REQUIRED, or UNDER_REVIEW',
        400
      );
    }

    const remarksText =
      typeof remarks === 'string' && remarks.trim().length > 0
        ? remarks.trim()
        : `Administrative verification verdict (${decision}) issued by ${req.user!.fullName}`;

    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { property: true },
    });
    if (!app) return sendError(res, 'Application not found', 404);

    const recordDecision =
      decision === 'APPROVED'
        ? 'APPROVED'
        : decision === 'REJECTED'
        ? 'REJECTED'
        : decision === 'ADDITIONAL_INFO_REQUIRED'
        ? 'REQUEST_INFORMATION'
        : 'IN_PROGRESS';

    const mintedUlpin =
      decision === 'APPROVED' && !app.property.ulpin
        ? mintUlpinFromCentroid(
            app.property.latitude ? Number(app.property.latitude) : null,
            app.property.longitude ? Number(app.property.longitude) : null,
            app.property.state,
            app.property.id
          )
        : app.property.ulpin;

    await prisma.$transaction(async (tx) => {
      await tx.verificationRecord.create({
        data: {
          applicationId: app.id,
          officerId: req.user!.id,
          remarks: remarksText,
          decision: recordDecision as never,
        },
      });

      await tx.application.update({
        where: { id: app.id },
        data: { status: decision as never },
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: app.id,
          changedById: req.user!.id,
          previousStatus: app.status,
          newStatus: decision,
          remarks: remarksText,
        },
      });

      if (decision === 'APPROVED' && !app.property.ulpin && mintedUlpin) {
        await tx.property.update({
          where: { id: app.propertyId },
          data: { ulpin: mintedUlpin },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'ADMIN_VERIFICATION_OVERRIDE',
          entityType: 'APPLICATION',
          entityId: app.id,
          details: {
            applicationNumber: app.applicationNumber,
            previousStatus: app.status,
            newStatus: decision,
            remarks: remarksText,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: app.applicantId,
          title: `Admin Verification Decision: ${decision.replace(/_/g, ' ')}`,
          message: `Application ${app.applicationNumber} (Survey ${app.property.surveyNumber}) was updated to ${decision.replace(
            /_/g,
            ' '
          )} by Administrator.`,
        },
      });

      if (decision === 'APPROVED' || decision === 'REJECTED') {
        await appendLedgerBlock(
          {
            actorId: req.user!.id,
            actorRole: req.user!.role,
            eventType:
              decision === 'APPROVED'
                ? 'ADMIN_VERIFICATION_APPROVED'
                : 'ADMIN_VERIFICATION_REJECTED',
            entityType: 'APPLICATION',
            entityId: app.id,
            ulpin: mintedUlpin || null,
            payload: {
              applicationNumber: app.applicationNumber,
              propertyId: app.propertyId,
              surveyNumber: app.property.surveyNumber,
              decision,
              remarks: remarksText,
              ulpin: mintedUlpin || null,
            },
            summary: `Admin override ${decision} for ${app.applicationNumber} (Survey ${app.property.surveyNumber})`,
          },
          tx
        );
      }
    });

    return sendSuccess(res, `Application marked as ${decision}`, {
      applicationId: app.id,
      newStatus: decision,
      ulpin: mintedUlpin,
    });
  } catch (err) {
    console.error('adminOverrideApplication error:', err);
    return sendError(res, 'Failed to submit admin verification override', 500);
  }
};

export const getUserActivity = async (req: AuthRequest, res: Response) => {
  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        isKycVerified: true,
        kycProvider: true,
        kycVerifiedAt: true,
        assignedRegion: true,
        createdAt: true,
      },
    });
    if (!targetUser) return sendError(res, 'User not found', 404);

    const [
      assignedApplications,
      assignedPermits,
      ownedProperties,
      submittedPermits,
      auditLogs,
    ] = await Promise.all([
      prisma.application.findMany({
        where: { assignedOfficerId: targetUser.id },
        orderBy: { submittedAt: 'desc' },
        take: 30,
        include: {
          property: {
            select: {
              id: true,
              surveyNumber: true,
              district: true,
              ulpin: true,
            },
          },
          applicant: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.buildingPermission.findMany({
        where: {
          OR: [{ reviewedById: targetUser.id }, { approvedById: targetUser.id }],
        },
        orderBy: { updatedAt: 'desc' },
        take: 30,
        select: {
          id: true,
          permitNumber: true,
          projectTitle: true,
          status: true,
          updatedAt: true,
          property: { select: { surveyNumber: true, ulpin: true } },
        },
      }),
      prisma.property.findMany({
        where: { ownerId: targetUser.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          surveyNumber: true,
          ulpin: true,
          district: true,
          village: true,
          propertyType: true,
          encumbranceStatus: true,
          applications: {
            select: { id: true, applicationNumber: true, status: true },
            orderBy: { submittedAt: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.buildingPermission.findMany({
        where: { applicantId: targetUser.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          permitNumber: true,
          projectTitle: true,
          status: true,
          createdAt: true,
          property: { select: { surveyNumber: true, ulpin: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: {
          OR: [{ userId: targetUser.id }, { entityId: targetUser.id }],
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return sendSuccess(res, 'User & officer activity log retrieved', {
      user: targetUser,
      assignedApplications,
      assignedPermits,
      ownedProperties,
      submittedPermits,
      auditLogs,
    });
  } catch (err) {
    console.error('getUserActivity error:', err);
    return sendError(res, 'Failed to retrieve user activity', 500);
  }
};

export const getSanctions = async (_req: AuthRequest, res: Response) => {
  try {
    const [bandhkamPermits, govtAwards, properties] = await Promise.all([
      prisma.buildingPermission.findMany({
        where: {
          status: {
            in: [
              'COMMENCEMENT_APPROVED',
              'PLINTH_VERIFIED',
              'OCCUPANCY_GRANTED',
            ],
          },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          property: {
            select: { id: true, surveyNumber: true, ulpin: true, district: true },
          },
          applicant: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.governmentAcquisition.findMany({
        where: {
          status: { in: ['AWARD_PUBLISHED', 'PUBLISHED'] },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      prisma.property.findMany({
        where: {
          deletionStatus: { not: 'APPROVED' },
          applications: { some: { status: 'APPROVED' } },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          owner: { select: { id: true, fullName: true, email: true } },
          documents: {
            select: { id: true, documentType: true, reviewStatus: true },
          },
          applications: {
            where: { status: 'APPROVED' },
            select: { id: true, applicationNumber: true, updatedAt: true },
            orderBy: { updatedAt: 'desc' },
            take: 1,
          },
        },
      }),
    ]);

    const naProperties = properties.filter((p) => {
      const lu = (p.landUseType || '').toUpperCase();
      const hasNaLandUse =
        lu === 'NA_RESIDENTIAL' ||
        lu === 'NA_COMMERCIAL' ||
        lu === 'NA_INDUSTRIAL' ||
        lu === 'INDUSTRIAL';
      const hasApprovedNaOrder = p.documents.some(
        (d) => d.documentType === 'NA_ORDER' && d.reviewStatus === 'ACCEPTED'
      );
      return hasNaLandUse || hasApprovedNaOrder;
    });

    const bandhkamSanctions = bandhkamPermits.map((bp) => ({
      id: bp.id,
      category: 'BANDHKAM' as const,
      reference: bp.permitNumber,
      ulpin: bp.property?.ulpin || null,
      title: bp.projectTitle,
      subtitle: `Survey ${bp.property?.surveyNumber || 'N/A'} (${bp.property?.district || ''}) • FSI ${bp.proposedFsi}/${bp.permissibleFsi}`,
      applicantOrAuthority: bp.applicant?.fullName || 'Applicant',
      status: bp.status,
      sanctionedAt: (bp.ocIssuedAt || bp.ccIssuedAt || bp.updatedAt).toISOString(),
      propertyId: bp.propertyId,
      applicationId: null as string | null,
      permitNumber: bp.permitNumber,
    }));

    const govtSanctions = govtAwards.map((acq) => ({
      id: acq.id,
      category: 'GOVT' as const,
      reference: acq.projectCode || acq.id.slice(0, 8).toUpperCase(),
      ulpin: null as string | null,
      title: acq.projectName,
      subtitle: `${acq.projectCategory.replace(/_/g, ' ')} • ${Math.round(
        acq.totalAreaSqm
      ).toLocaleString('en-IN')} sq.m @ ₹${acq.ratePerSqm.toLocaleString('en-IN')}/sq.m`,
      applicantOrAuthority: acq.createdBy?.fullName || 'Admin Authority',
      status: acq.status,
      sanctionedAt: acq.updatedAt.toISOString(),
      propertyId: null as string | null,
      applicationId: null as string | null,
      permitNumber: null as string | null,
    }));

    const naSanctions = naProperties.map((prop) => ({
      id: prop.id,
      category: 'NA' as const,
      reference: prop.applications[0]?.applicationNumber || `NA-${prop.surveyNumber}`,
      ulpin: prop.ulpin || null,
      title: `Survey ${prop.surveyNumber} (${prop.landUseType.replace(/_/g, ' ')})`,
      subtitle: `${[prop.village, prop.district, prop.state]
        .filter(Boolean)
        .join(', ')} • ${prop.occupancyClass}`,
      applicantOrAuthority: prop.owner?.fullName || 'Verified Landowner',
      status: 'NA_SANCTIONED',
      sanctionedAt: (
        prop.applications[0]?.updatedAt || prop.updatedAt
      ).toISOString(),
      propertyId: prop.id,
      applicationId: prop.applications[0]?.id || null,
      permitNumber: null as string | null,
    }));

    const combined = [
      ...bandhkamSanctions,
      ...govtSanctions,
      ...naSanctions,
    ].sort(
      (a, b) =>
        new Date(b.sanctionedAt).getTime() - new Date(a.sanctionedAt).getTime()
    );

    return sendSuccess(res, 'Sanctioned registry retrieved', {
      counts: {
        ALL: combined.length,
        BANDHKAM: bandhkamSanctions.length,
        GOVT: govtSanctions.length,
        NA: naSanctions.length,
      },
      sanctions: combined,
    });
  } catch (err) {
    console.error('getSanctions error:', err);
    return sendError(res, 'Failed to load sanctioned registry', 500);
  }
};

function buildBulkSeedPdfBuffer(
  surveyNumber: string,
  ownerName: string,
  district: string,
  village: string,
  areaAcres: number
): Buffer {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = [
    'GeoTrust Land Governance - Digital 7/12 Extract (Bulk Registry Import)',
    `District: ${district} | Village: ${village}`,
    `Survey / Gat No.: ${surveyNumber} | Area: ${areaAcres.toFixed(4)} Acres`,
    `Occupant: ${ownerName}`,
  ];
  const streamOps = [
    'BT',
    '/F1 11 Tf',
    '50 740 Td',
    ...lines.map((line, idx) =>
      idx === 0 ? `(${esc(line)}) Tj` : `0 -20 Td (${esc(line)}) Tj`
    ),
    'ET',
  ].join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, 'utf8')} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export const bulkImportParcels = async (req: AuthRequest, res: Response) => {
  try {
    const rawItems = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.items)
      ? req.body.items
      : null;

    if (!rawItems || rawItems.length === 0) {
      return sendError(
        res,
        'Provide a non-empty array of plot items in "items".',
        400
      );
    }

    if (rawItems.length > 200) {
      return sendError(res, 'Maximum 200 plots allowed per bulk import batch.', 400);
    }

    const [existingProps, citizenUsers] = await Promise.all([
      prisma.property.findMany({
        where: { deletionStatus: { not: 'APPROVED' } },
        select: { id: true, surveyNumber: true, boundary: true },
      }),
      prisma.user.findMany({
        where: { isActive: true, role: 'USER' },
        select: { id: true, fullName: true, email: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const fallbackOwner = citizenUsers[0];
    if (!fallbackOwner) {
      return sendError(
        res,
        'No active citizen account exists to assign imported parcels.',
        400
      );
    }

    const userByEmail = new Map<
      string,
      { id: string; fullName: string; email: string }
    >();
    for (const u of citizenUsers) {
      userByEmail.set(u.email.toLowerCase(), u);
    }

    const existingSurveySet = new Set(
      existingProps.map((p) => p.surveyNumber.trim().toLowerCase())
    );
    const activePolys: Array<{ surveyNumber: string; poly: Feature<Polygon> }> = [];
    for (const p of existingProps) {
      const pts = normalizeBoundaryPoints(p.boundary);
      const poly = toClosedGeoJsonPolygon(pts);
      if (poly) activePolys.push({ surveyNumber: p.surveyNumber, poly });
    }

    let createdCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];
    const allowedEncumbrances = new Set([
      'CLEAR',
      'BANK_MORTGAGE',
      'COURT_STAY',
      'GOVT_ACQUISITION_FREEZE',
    ]);

    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const rowNum = idx + 1;
      const item = rawItems[idx] as Record<string, unknown>;
      const surveyNumber =
        typeof item?.surveyNumber === 'string' ? item.surveyNumber.trim() : '';
      const district =
        typeof item?.district === 'string' && item.district.trim()
          ? item.district.trim()
          : 'Pune';
      const taluka =
        typeof item?.taluka === 'string' && item.taluka.trim()
          ? item.taluka.trim()
          : district;
      const village =
        typeof item?.village === 'string' && item.village.trim()
          ? item.village.trim()
          : district;

      if (!surveyNumber) {
        skippedCount += 1;
        errors.push(`Row ${rowNum}: Missing surveyNumber.`);
        continue;
      }

      if (existingSurveySet.has(surveyNumber.toLowerCase())) {
        skippedCount += 1;
        errors.push(
          `Row ${rowNum} (Survey ${surveyNumber}): Survey number already exists in registry.`
        );
        continue;
      }

      const coords = normalizeBoundaryPoints(item?.coordinates);
      const poly = toClosedGeoJsonPolygon(coords);
      if (!poly || coords.length < 3) {
        skippedCount += 1;
        errors.push(
          `Row ${rowNum} (Survey ${surveyNumber}): Invalid polygon coordinates (requires >= 3 valid [lat, lng] corners).`
        );
        continue;
      }

      let overlapSurvey: string | null = null;
      for (const existing of activePolys) {
        try {
          if (booleanIntersects(poly, existing.poly)) {
            overlapSurvey = existing.surveyNumber;
            break;
          }
        } catch {
          // Ignore malformed comparison ring
        }
      }

      if (overlapSurvey) {
        skippedCount += 1;
        errors.push(
          `Row ${rowNum} (Survey ${surveyNumber}): Overlaps existing parcel Survey ${overlapSurvey}.`
        );
        continue;
      }

      const areaSqm = area(poly);
      const areaAcres = Number((areaSqm / 4046.8564224).toFixed(4));
      const cent = centroid(poly);
      const [centLng, centLat] = cent.geometry.coordinates;

      const rawOwnerEmail =
        typeof item?.ownerEmail === 'string'
          ? item.ownerEmail.trim().toLowerCase()
          : '';
      const owner = (rawOwnerEmail && userByEmail.get(rawOwnerEmail)) || fallbackOwner;

      const rawVerif =
        typeof item?.verificationStatus === 'string'
          ? item.verificationStatus.trim().toUpperCase()
          : 'SUBMITTED';
      const verificationStatus: 'APPROVED' | 'SUBMITTED' =
        rawVerif === 'APPROVED' ? 'APPROVED' : 'SUBMITTED';

      const rawEnc =
        typeof item?.encumbranceStatus === 'string'
          ? item.encumbranceStatus.trim().toUpperCase()
          : 'CLEAR';
      const encumbranceStatus = allowedEncumbrances.has(rawEnc)
        ? rawEnc
        : 'CLEAR';

      const landUseType =
        typeof item?.landUseType === 'string' && item.landUseType.trim()
          ? item.landUseType.trim().toUpperCase()
          : 'NA_RESIDENTIAL';
      const propertyType = landUseType.includes('COMMERCIAL')
        ? 'COMMERCIAL'
        : landUseType.includes('INDUSTRIAL')
        ? 'INDUSTRIAL'
        : landUseType.includes('AGRICULTURAL')
        ? 'AGRICULTURAL'
        : 'RESIDENTIAL';
      const occupancyClass =
        typeof item?.occupancyClass === 'string' && item.occupancyClass.trim()
          ? item.occupancyClass.trim().toUpperCase()
          : 'CLASS_I';
      const khataNumber =
        typeof item?.khataNumber === 'string' && item.khataNumber.trim()
          ? item.khataNumber.trim()
          : `KH-${Math.floor(1000 + Math.random() * 8999)}`;

      const rawCh =
        item?.chaturseem && typeof item.chaturseem === 'object'
          ? (item.chaturseem as Record<string, unknown>)
          : {};
      const chaturseem = {
        north:
          typeof rawCh.north === 'string' && rawCh.north.trim()
            ? rawCh.north.trim()
            : 'Approach Road',
        south:
          typeof rawCh.south === 'string' && rawCh.south.trim()
            ? rawCh.south.trim()
            : 'Adjoining Survey Plot',
        east:
          typeof rawCh.east === 'string' && rawCh.east.trim()
            ? rawCh.east.trim()
            : 'Open Corridor',
        west:
          typeof rawCh.west === 'string' && rawCh.west.trim()
            ? rawCh.west.trim()
            : 'Municipal Lane',
      };

      const ulpin =
        verificationStatus === 'APPROVED'
          ? mintUlpinFromCentroid(centLat, centLng, 'Maharashtra', surveyNumber)
          : null;

      const createdProperty = await prisma.property.create({
        data: {
          ownerId: owner.id,
          createdById: req.user!.id,
          surveyNumber,
          propertyType,
          area: areaAcres,
          areaUnit: 'ACRES',
          address: `Survey ${surveyNumber}, ${village}, ${taluka}, ${district}`,
          village,
          taluka,
          district,
          state: 'Maharashtra',
          latitude: Number(centLat.toFixed(6)),
          longitude: Number(centLng.toFixed(6)),
          boundary: coords,
          ulpin,
          khataNumber,
          occupancyClass,
          landUseType,
          encumbranceStatus,
          encumbranceDetails:
            encumbranceStatus === 'CLEAR'
              ? undefined
              : {
                  authorityOrBank:
                    encumbranceStatus === 'BANK_MORTGAGE'
                      ? 'Scheduled Bank Charge'
                      : 'District Revenue / Court Order',
                  referenceNo: `IMP-${Date.now().toString().slice(-6)}`,
                  remarks: `Imported with ${encumbranceStatus} status via Admin Bulk Importer.`,
                  updatedAt: new Date().toISOString(),
                },
          chaturseem,
        },
      });

      const pdfBuffer = buildBulkSeedPdfBuffer(
        surveyNumber,
        owner.fullName,
        district,
        village,
        areaAcres
      );
      const doc = await prisma.document.create({
        data: {
          propertyId: createdProperty.id,
          uploadedById: req.user!.id,
          documentType: 'PROPERTY_RECORD',
          fileName: `Satbara_${surveyNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          storagePath: 'postgres',
          mimeType: 'application/pdf',
          fileSize: BigInt(pdfBuffer.length),
          fileData: pdfBuffer,
          fileSha256: computeSha256Hex(pdfBuffer),
          customLabel: `7/12 Extract - ${village} (${district})`,
          note: 'Generated & hashed during Admin Bulk Plot Import.',
          reviewStatus: verificationStatus === 'APPROVED' ? 'ACCEPTED' : 'PENDING',
        },
      });

      const appNumber = `GT-BULK-${Date.now().toString().slice(-5)}-${rowNum}`;
      await prisma.application.create({
        data: {
          applicationNumber: appNumber,
          propertyId: createdProperty.id,
          applicantId: owner.id,
          assignedOfficerId:
            verificationStatus === 'APPROVED' ? req.user!.id : null,
          status: verificationStatus,
          applicationType: 'PROPERTY_VERIFICATION',
          applicantRemarks: `Imported via Admin Bulk Parcel Registry Importer (${areaSqm.toFixed(
            1
          )} sq.m).`,
          applicationDocuments: {
            create: [{ documentId: doc.id }],
          },
          ...(verificationStatus === 'APPROVED'
            ? {
                verificationRecords: {
                  create: {
                    officerId: req.user!.id,
                    decision: 'APPROVED',
                    remarks: 'Pre-verified spatial parcel imported by Admin.',
                  },
                },
              }
            : {}),
          statusHistory: {
            create: [
              {
                changedById: req.user!.id,
                newStatus: verificationStatus,
                remarks:
                  verificationStatus === 'APPROVED'
                    ? `Bulk imported as APPROVED with ULPIN ${ulpin}.`
                    : 'Bulk imported as SUBMITTED pending verification.',
              },
            ],
          },
        },
      });

      if (verificationStatus === 'APPROVED' && ulpin) {
        await appendLedgerBlock({
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType: 'PROPERTY_VERIFICATION_APPROVED',
          entityType: 'PROPERTY',
          entityId: createdProperty.id,
          ulpin,
          payload: {
            surveyNumber,
            village,
            district,
            areaSqm: Number(areaSqm.toFixed(2)),
            ulpin,
          },
          summary: `Bulk-imported verified parcel Survey ${surveyNumber} (${village}, ${district}) • ULPIN ${ulpin}`,
        });
      }

      existingSurveySet.add(surveyNumber.toLowerCase());
      activePolys.push({ surveyNumber, poly });
      createdCount += 1;
    }

    return sendSuccess(res, 'Bulk parcel import processed', {
      createdCount,
      skippedCount,
      errors,
    });
  } catch (err) {
    console.error('bulkImportParcels error:', err);
    return sendError(res, 'Failed to process bulk plot import', 500);
  }
};
