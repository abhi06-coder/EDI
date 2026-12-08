import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import { mintUlpinFromCentroid } from '../utils/ulpin';
import { appendLedgerBlock } from '../services/blockchainService';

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
          aiRecommendationReason: `AI Recommended (${aiMatchScore}% Match) — ${reasons.join(' • ')}`,
        };
      })
      .sort((a, b) => b.aiMatchScore - a.aiMatchScore);

    return sendSuccess(res, 'AI regional officer recommendations computed', {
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
