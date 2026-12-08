import { Response } from 'express';
import { area } from '@turf/turf';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendError, sendSuccess } from '../utils/response';
import {
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from '../utils/spatialOverlap';
import {
  evaluateBuildingDcrRules,
  runAiBandhkamScrutiny,
} from '../services/bandhkamAiService';
import { appendLedgerBlock } from '../services/blockchainService';

function generatePermitNumber(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 90000) + 10000;
  return `BP-${year}-${random}`;
}

function computePlotAreaSqm(property: {
  area: unknown;
  areaUnit: string;
  boundary: unknown;
}): number {
  const pts = normalizeBoundaryPoints(property.boundary);
  if (pts.length >= 3) {
    const poly = toClosedGeoJsonPolygon(pts);
    if (poly) {
      const geodesic = area(poly);
      if (Number.isFinite(geodesic) && geodesic > 1) {
        return Number(geodesic.toFixed(2));
      }
    }
  }
  const val = Number(property.area) || 0;
  switch (property.areaUnit) {
    case 'ACRES':
      return Number((val * 4046.8564224).toFixed(2));
    case 'GUNTHA':
      return Number((val * 1011.7141056).toFixed(2));
    case 'HECTARES':
      return Number((val * 10000).toFixed(2));
    case 'SQ_FT':
      return Number((val * 0.09290304).toFixed(2));
    default:
      return Number(val.toFixed(2));
  }
}

function parseBandhkamPayload(body: Record<string, unknown>) {
  const setbacksRaw = (body.setbacks || {}) as Record<string, unknown>;
  const greenRaw = (body.greenCompliance || {}) as Record<string, unknown>;

  return {
    propertyId: typeof body.propertyId === 'string' ? body.propertyId : '',
    projectTitle:
      typeof body.projectTitle === 'string' ? body.projectTitle.trim() : '',
    constructionType:
      typeof body.constructionType === 'string'
        ? body.constructionType
        : 'NEW_RESIDENTIAL',
    proposedBuiltUpAreaSqm: Number(body.proposedBuiltUpAreaSqm || 0),
    groundCoverageSqm: Number(body.groundCoverageSqm || 0),
    numberOfFloors: Math.max(1, parseInt(String(body.numberOfFloors || 1), 10)),
    buildingHeightMeters: Number(body.buildingHeightMeters || 3.5),
    abuttingRoadWidthMeters: Number(body.abuttingRoadWidthMeters || 9),
    setbacks: {
      frontMeters: Number(setbacksRaw.frontMeters ?? 3),
      rearMeters: Number(setbacksRaw.rearMeters ?? 1.5),
      leftMeters: Number(setbacksRaw.leftMeters ?? 1.5),
      rightMeters: Number(setbacksRaw.rightMeters ?? 1.5),
    },
    greenCompliance: {
      rainwaterHarvesting: Boolean(greenRaw.rainwaterHarvesting),
      solarRooftop: Boolean(greenRaw.solarRooftop),
      sewageTreatment: Boolean(greenRaw.sewageTreatment),
    },
    architectName:
      typeof body.architectName === 'string' ? body.architectName.trim() : '',
    architectLicenseNo:
      typeof body.architectLicenseNo === 'string'
        ? body.architectLicenseNo.trim()
        : '',
    supportingDocIds: Array.isArray(body.supportingDocIds)
      ? Array.from(
          new Set(
            body.supportingDocIds.filter(
              (id): id is string =>
                typeof id === 'string' && id.trim().length > 0
            )
          )
        )
      : [],
  };
}

export const preCheckBuildingPermission = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const parsed = parseBandhkamPayload(req.body || {});
    if (!parsed.propertyId) {
      return sendError(res, 'propertyId is required for DCR pre-check', 400);
    }

    const property = await prisma.property.findUnique({
      where: { id: parsed.propertyId },
      include: {
        applications: { select: { status: true } },
      },
    });
    if (!property) return sendError(res, 'Property not found', 404);

    if (
      req.user!.role === 'USER' &&
      property.ownerId !== req.user!.id
    ) {
      return sendError(res, 'Access denied for this property', 403);
    }

    const plotAreaSqm = computePlotAreaSqm(property);
    const dcr = evaluateBuildingDcrRules({
      plotAreaSqm,
      proposedBuiltUpAreaSqm: parsed.proposedBuiltUpAreaSqm,
      groundCoverageSqm: parsed.groundCoverageSqm,
      numberOfFloors: parsed.numberOfFloors,
      buildingHeightMeters: parsed.buildingHeightMeters,
      abuttingRoadWidthMeters: parsed.abuttingRoadWidthMeters,
      setbacks: parsed.setbacks,
      greenCompliance: parsed.greenCompliance,
      constructionType: parsed.constructionType,
      landUseType: property.landUseType,
      occupancyClass: property.occupancyClass,
      encumbranceStatus: property.encumbranceStatus,
    });

    const docs =
      parsed.supportingDocIds.length > 0
        ? await prisma.document.findMany({
            where: { id: { in: parsed.supportingDocIds } },
            select: {
              id: true,
              fileName: true,
              documentType: true,
              mimeType: true,
              fileData: true,
            },
          })
        : [];

    const aiScrutiny = await runAiBandhkamScrutiny({
      surveyNumber: property.surveyNumber,
      projectTitle: parsed.projectTitle || `Construction on ${property.surveyNumber}`,
      constructionType: parsed.constructionType,
      plotAreaSqm,
      proposedBuiltUpAreaSqm: parsed.proposedBuiltUpAreaSqm,
      architectName: parsed.architectName || 'Registered Architect',
      architectLicenseNo: parsed.architectLicenseNo || 'PENDING',
      landUseType: property.landUseType,
      occupancyClass: property.occupancyClass,
      dcr,
      docs,
    });

    const isPropertyApproved = property.applications.some(
      (a) => a.status === 'APPROVED'
    );

    const legalBlockers: string[] = [];
    if (!isPropertyApproved) {
      legalBlockers.push(
        'Parcel must complete GeoTrust Land Verification (APPROVED) before Bandhkam sanction.'
      );
    }
    if (property.encumbranceStatus !== 'CLEAR') {
      legalBlockers.push(
        `Active encumbrance lock (${property.encumbranceStatus.replace(
          /_/g,
          ' '
        )}) prevents construction permission.`
      );
    }

    return sendSuccess(res, 'AI FSI & UDCPR DCR pre-check complete', {
      plotAreaSqm,
      isPropertyApproved,
      legalBlockers,
      dcrComplianceReport: dcr,
      aiScrutinyReport: aiScrutiny,
    });
  } catch (err) {
    console.error('preCheckBuildingPermission error:', err);
    return sendError(res, 'Failed to run DCR pre-check', 500);
  }
};

export const submitBuildingPermission = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const parsed = parseBandhkamPayload(req.body || {});
    if (!parsed.propertyId || !parsed.projectTitle) {
      return sendError(
        res,
        'propertyId and projectTitle are required.',
        400
      );
    }
    if (!parsed.architectName || !parsed.architectLicenseNo) {
      return sendError(
        res,
        'Architect Name and COA / Municipal License Number are required.',
        400
      );
    }
    if (parsed.proposedBuiltUpAreaSqm <= 0 || parsed.groundCoverageSqm <= 0) {
      return sendError(
        res,
        'Proposed built-up area and ground coverage must be positive numbers.',
        400
      );
    }

    const property = await prisma.property.findUnique({
      where: { id: parsed.propertyId },
      include: {
        applications: { select: { status: true } },
      },
    });
    if (!property) return sendError(res, 'Property parcel not found', 404);
    if (property.ownerId !== req.user!.id) {
      return sendError(
        res,
        'You can only apply for building permissions on your own parcels.',
        403
      );
    }
    if (property.deletionStatus === 'APPROVED') {
      return sendError(res, 'Deleted parcel cannot be developed.', 400);
    }

    // Legal Pre-Flight Gate 1: Verified Land Record
    const isApproved = property.applications.some((a) => a.status === 'APPROVED');
    if (!isApproved) {
      return sendError(
        res,
        'Legal Gate Blocked: Parcel verification must be APPROVED before applying for Bandhkam Parwanagi.',
        400
      );
    }

    // Legal Pre-Flight Gate 2: Clear Encumbrance / No Govt Acquisition Freeze
    if (property.encumbranceStatus !== 'CLEAR') {
      return sendError(
        res,
        `Legal Gate Blocked: Parcel has an active ${property.encumbranceStatus.replace(
          /_/g,
          ' '
        )} lock.`,
        409
      );
    }

    const docs =
      parsed.supportingDocIds.length > 0
        ? await prisma.document.findMany({
            where: { id: { in: parsed.supportingDocIds } },
            select: {
              id: true,
              fileName: true,
              documentType: true,
              mimeType: true,
              fileData: true,
            },
          })
        : [];

    // Legal Pre-Flight Gate 3: NA Order / Collector NOC for Agricultural or Class II Restricted land
    const requiresNaOrder =
      property.landUseType.startsWith('AGRICULTURAL_') ||
      property.occupancyClass === 'CLASS_II_RESTRICTED';

    if (
      requiresNaOrder &&
      !docs.some((d) => d.documentType === 'NA_ORDER')
    ) {
      return sendError(
        res,
        'Legal Gate Blocked: Agricultural or Class II Restricted land requires an uploaded Collector NA Order / NOC document (NA_ORDER).',
        400
      );
    }

    const plotAreaSqm = computePlotAreaSqm(property);
    const dcr = evaluateBuildingDcrRules({
      plotAreaSqm,
      proposedBuiltUpAreaSqm: parsed.proposedBuiltUpAreaSqm,
      groundCoverageSqm: parsed.groundCoverageSqm,
      numberOfFloors: parsed.numberOfFloors,
      buildingHeightMeters: parsed.buildingHeightMeters,
      abuttingRoadWidthMeters: parsed.abuttingRoadWidthMeters,
      setbacks: parsed.setbacks,
      greenCompliance: parsed.greenCompliance,
      constructionType: parsed.constructionType,
      landUseType: property.landUseType,
      occupancyClass: property.occupancyClass,
      encumbranceStatus: property.encumbranceStatus,
    });

    const aiScrutiny = await runAiBandhkamScrutiny({
      surveyNumber: property.surveyNumber,
      projectTitle: parsed.projectTitle,
      constructionType: parsed.constructionType,
      plotAreaSqm,
      proposedBuiltUpAreaSqm: parsed.proposedBuiltUpAreaSqm,
      architectName: parsed.architectName,
      architectLicenseNo: parsed.architectLicenseNo,
      landUseType: property.landUseType,
      occupancyClass: property.occupancyClass,
      dcr,
      docs,
    });

    const permitNumber = generatePermitNumber();

    const created = await prisma.$transaction(async (tx) => {
      const permit = await tx.buildingPermission.create({
        data: {
          permitNumber,
          propertyId: property.id,
          applicantId: req.user!.id,
          projectTitle: parsed.projectTitle,
          constructionType: parsed.constructionType,
          plotAreaSqm,
          proposedBuiltUpAreaSqm: parsed.proposedBuiltUpAreaSqm,
          groundCoverageSqm: parsed.groundCoverageSqm,
          proposedFsi: dcr.proposedFsi,
          permissibleFsi: dcr.permissibleFsi,
          numberOfFloors: parsed.numberOfFloors,
          buildingHeightMeters: parsed.buildingHeightMeters,
          abuttingRoadWidthMeters: parsed.abuttingRoadWidthMeters,
          setbacks: parsed.setbacks as unknown as object,
          architectName: parsed.architectName,
          architectLicenseNo: parsed.architectLicenseNo,
          greenCompliance: parsed.greenCompliance as unknown as object,
          developmentFeeInr: dcr.developmentFeeInr,
          dcrComplianceReport: dcr as unknown as object,
          aiScrutinyReport: aiScrutiny as unknown as object,
          supportingDocIds: parsed.supportingDocIds as unknown as object,
          status: 'SUBMITTED',
        },
        include: BUILDING_PERMIT_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'SUBMIT_BANDHKAM_APPLICATION',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          details: {
            permitNumber,
            surveyNumber: property.surveyNumber,
            proposedFsi: dcr.proposedFsi,
            permissibleFsi: dcr.permissibleFsi,
            aiTrustScore: aiScrutiny.trustScore,
          },
        },
      });

      const officers = await tx.user.findMany({
        where: { isActive: true, role: 'VERIFICATION_OFFICER' },
        select: { id: true },
      });
      if (officers.length > 0) {
        await tx.notification.createMany({
          data: officers.map((o) => ({
            userId: o.id,
            title: 'New Bandhkam Parwanagi Application',
            message: `Building permit ${permitNumber} (${parsed.projectTitle}) submitted for Survey ${property.surveyNumber}. AI Trust Score: ${aiScrutiny.trustScore}/100.`,
          })),
        });
      }

      return permit;
    });

    return sendSuccess(
      res,
      'Building Permission (Bandhkam Parwanagi) application submitted',
      created,
      201
    );
  } catch (err) {
    console.error('submitBuildingPermission error:', err);
    return sendError(
      res,
      'Failed to submit building permission application',
      500
    );
  }
};

const BUILDING_PERMIT_INCLUDE = {
  property: {
    select: {
      id: true,
      surveyNumber: true,
      ulpin: true,
      village: true,
      taluka: true,
      district: true,
      state: true,
      area: true,
      areaUnit: true,
      landUseType: true,
      occupancyClass: true,
      encumbranceStatus: true,
      boundary: true,
    },
  },
  applicant: {
    select: {
      id: true,
      fullName: true,
      email: true,
      isKycVerified: true,
    },
  },
  reviewedBy: { select: { id: true, fullName: true } },
  approvedBy: { select: { id: true, fullName: true } },
} as const;

export const getBuildingPermissions = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const where =
      req.user!.role === 'USER' ? { applicantId: req.user!.id } : {};

    const permits = await prisma.buildingPermission.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: BUILDING_PERMIT_INCLUDE,
    });

    const allDocIds = Array.from(
      new Set(
        permits.flatMap((p) =>
          Array.isArray(p.supportingDocIds)
            ? p.supportingDocIds.filter(
                (id): id is string => typeof id === 'string'
              )
            : []
        )
      )
    );

    const docs =
      allDocIds.length > 0
        ? await prisma.document.findMany({
            where: { id: { in: allDocIds } },
            select: {
              id: true,
              fileName: true,
              documentType: true,
              mimeType: true,
              fileSha256: true,
              customLabel: true,
              note: true,
              reviewStatus: true,
              reviewRemarks: true,
              uploadedAt: true,
            },
          })
        : [];
    const docMap = new Map(docs.map((d) => [d.id, d]));

    const enriched = permits.map((p) => {
      const ids = Array.isArray(p.supportingDocIds)
        ? p.supportingDocIds.filter((id): id is string => typeof id === 'string')
        : [];
      const hydratedDocs = ids
        .map((id) => docMap.get(id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      return {
        ...p,
        property: p.property
          ? {
              ...p.property,
              areaSqm: computePlotAreaSqm(p.property),
            }
          : p.property,
        supportingDocuments: hydratedDocs,
      };
    });

    return sendSuccess(res, 'Building permissions retrieved', enriched);
  } catch (err) {
    console.error('getBuildingPermissions error:', err);
    return sendError(res, 'Failed to retrieve building permissions', 500);
  }
};

export const getBuildingPermissionById = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const permit = await prisma.buildingPermission.findUnique({
      where: { id: req.params.id },
      include: {
        ...BUILDING_PERMIT_INCLUDE,
        applicant: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            isKycVerified: true,
          },
        },
      },
    });

    if (!permit) {
      return sendError(res, 'Building permission not found', 404);
    }
    if (
      req.user!.role === 'USER' &&
      permit.applicantId !== req.user!.id
    ) {
      return sendError(res, 'Access denied', 403);
    }

    const docIds = Array.isArray(permit.supportingDocIds)
      ? permit.supportingDocIds.filter(
          (id): id is string => typeof id === 'string'
        )
      : [];
    const supportingDocuments =
      docIds.length > 0
        ? await prisma.document.findMany({
            where: { id: { in: docIds } },
            select: {
              id: true,
              fileName: true,
              documentType: true,
              mimeType: true,
              fileSha256: true,
              customLabel: true,
              note: true,
              reviewStatus: true,
              reviewRemarks: true,
              uploadedAt: true,
            },
          })
        : [];

    return sendSuccess(res, 'Building permission dossier retrieved', {
      ...permit,
      property: permit.property
        ? {
            ...permit.property,
            areaSqm: computePlotAreaSqm(permit.property),
          }
        : permit.property,
      supportingDocuments,
    });
  } catch (err) {
    console.error('getBuildingPermissionById error:', err);
    return sendError(res, 'Failed to retrieve building permission', 500);
  }
};

export const officerScrutinyBuildingPermission = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { decision, officerRemarks } = req.body as {
      decision?: string;
      officerRemarks?: string;
    };

    const allowed = [
      'UNDER_TECHNICAL_SCRUTINY',
      'OFFICER_RECOMMENDED',
      'CLARIFICATION_REQUIRED',
      'REJECTED',
    ];
    if (!decision || !allowed.includes(decision)) {
      return sendError(
        res,
        `Invalid officer decision. Allowed: ${allowed.join(', ')}`,
        400
      );
    }

    const permit = await prisma.buildingPermission.findUnique({
      where: { id: req.params.id },
      include: { property: { select: { surveyNumber: true } } },
    });
    if (!permit) return sendError(res, 'Building permission not found', 404);

    const remarksText =
      typeof officerRemarks === 'string' && officerRemarks.trim().length > 0
        ? officerRemarks.trim()
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.buildingPermission.update({
        where: { id: permit.id },
        data: {
          status: decision,
          reviewedById: req.user!.id,
          officerRemarks: remarksText,
        },
        include: BUILDING_PERMIT_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'BANDHKAM_OFFICER_SCRUTINY',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          details: {
            permitNumber: permit.permitNumber,
            decision,
            officerRemarks: remarksText,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: permit.applicantId,
          title: `Bandhkam Scrutiny: ${decision.replace(/_/g, ' ')}`,
          message: `Your building permit ${permit.permitNumber} (Survey ${
            permit.property.surveyNumber
          }) was updated to ${decision.replace(/_/g, ' ')}.${
            remarksText ? ` Officer Remarks: ${remarksText}` : ''
          }`,
        },
      });

      if (decision === 'OFFICER_RECOMMENDED') {
        const admins = await tx.user.findMany({
          where: { isActive: true, role: 'ADMIN' },
          select: { id: true },
        });
        if (admins.length > 0) {
          await tx.notification.createMany({
            data: admins.map((a) => ({
              userId: a.id,
              title: 'Bandhkam Sanction Ready for Commencement Certificate',
              message: `Officer ${req.user!.fullName} recommended approval for ${permit.permitNumber} (${permit.projectTitle}).`,
            })),
          });
        }
      }

      return saved;
    });

    return sendSuccess(
      res,
      `Building permission updated to ${decision}`,
      updated
    );
  } catch (err) {
    console.error('officerScrutinyBuildingPermission error:', err);
    return sendError(res, 'Failed to submit officer scrutiny', 500);
  }
};

export const authorityDecisionBuildingPermission = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { decision, authorityRemarks } = req.body as {
      decision?: string;
      authorityRemarks?: string;
    };

    if (decision !== 'COMMENCEMENT_APPROVED' && decision !== 'REJECTED') {
      return sendError(
        res,
        'Authority decision must be COMMENCEMENT_APPROVED or REJECTED',
        400
      );
    }

    const permit = await prisma.buildingPermission.findUnique({
      where: { id: req.params.id },
      include: { property: { select: { surveyNumber: true } } },
    });
    if (!permit) return sendError(res, 'Building permission not found', 404);

    if (
      decision === 'COMMENCEMENT_APPROVED' &&
      permit.status !== 'OFFICER_RECOMMENDED'
    ) {
      return sendError(
        res,
        'Commencement Certificate requires OFFICER_RECOMMENDED status first.',
        400
      );
    }

    const remarksText =
      typeof authorityRemarks === 'string' && authorityRemarks.trim().length > 0
        ? authorityRemarks.trim()
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.buildingPermission.update({
        where: { id: permit.id },
        data: {
          status: decision,
          approvedById: req.user!.id,
          authorityRemarks: remarksText,
          ccIssuedAt:
            decision === 'COMMENCEMENT_APPROVED' ? new Date() : undefined,
        },
        include: BUILDING_PERMIT_INCLUDE,
      });

      await appendLedgerBlock(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType:
            decision === 'COMMENCEMENT_APPROVED'
              ? 'BANDHKAM_CC_ISSUED'
              : 'BANDHKAM_REJECTED',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          ulpin: saved.property?.ulpin || null,
          payload: {
            permitNumber: permit.permitNumber,
            projectTitle: permit.projectTitle,
            surveyNumber: permit.property.surveyNumber,
            decision,
            proposedFsi: permit.proposedFsi,
            authorityRemarks: remarksText,
          },
          summary: `${
            decision === 'COMMENCEMENT_APPROVED'
              ? 'Commencement Certificate (CC) issued'
              : 'Building Permit rejected'
          } for ${permit.permitNumber} (Survey ${permit.property.surveyNumber})`,
        },
        tx
      );

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action:
            decision === 'COMMENCEMENT_APPROVED'
              ? 'ISSUE_COMMENCEMENT_CERTIFICATE'
              : 'REJECT_BANDHKAM_PERMIT',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          details: {
            permitNumber: permit.permitNumber,
            decision,
            authorityRemarks: remarksText,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: permit.applicantId,
          title:
            decision === 'COMMENCEMENT_APPROVED'
              ? 'Commencement Certificate (CC) Issued'
              : 'Building Permission Rejected',
          message:
            decision === 'COMMENCEMENT_APPROVED'
              ? `Commencement Certificate issued for ${permit.permitNumber} (${permit.projectTitle}, Survey ${permit.property.surveyNumber}). You may begin plinth construction.`
              : `Building permission ${permit.permitNumber} was rejected.${
                  remarksText ? ` Authority Remarks: ${remarksText}` : ''
                }`,
        },
      });

      return saved;
    });

    return sendSuccess(res, `Building permission ${decision}`, updated);
  } catch (err) {
    console.error('authorityDecisionBuildingPermission error:', err);
    return sendError(res, 'Failed to process authority sanction decision', 500);
  }
};

export const updateBuildingStage = async (req: AuthRequest, res: Response) => {
  try {
    const { action, remarks } = req.body as {
      action?: string;
      remarks?: string;
    };

    const permit = await prisma.buildingPermission.findUnique({
      where: { id: req.params.id },
      include: { property: { select: { surveyNumber: true } } },
    });
    if (!permit) return sendError(res, 'Building permission not found', 404);

    const remarksText =
      typeof remarks === 'string' && remarks.trim().length > 0
        ? remarks.trim()
        : null;

    // Citizen requests Plinth or Final OC inspection
    if (req.user!.role === 'USER') {
      if (permit.applicantId !== req.user!.id) {
        return sendError(res, 'Access denied', 403);
      }
      if (
        action !== 'REQUEST_PLINTH_INSPECTION' &&
        action !== 'REQUEST_OC_INSPECTION'
      ) {
        return sendError(
          res,
          'Citizen can request REQUEST_PLINTH_INSPECTION or REQUEST_OC_INSPECTION',
          400
        );
      }

      const officers = await prisma.user.findMany({
        where: {
          isActive: true,
          role: { in: ['VERIFICATION_OFFICER', 'ADMIN'] },
        },
        select: { id: true },
      });

      if (officers.length > 0) {
        await prisma.notification.createMany({
          data: officers.map((o) => ({
            userId: o.id,
            title:
              action === 'REQUEST_PLINTH_INSPECTION'
                ? 'Plinth Inspection Requested'
                : 'Occupancy Certificate (OC) Inspection Requested',
            message: `Applicant requested ${
              action === 'REQUEST_PLINTH_INSPECTION' ? 'Plinth Level' : 'Completion / OC'
            } inspection for ${permit.permitNumber} (Survey ${
              permit.property.surveyNumber
            }).${remarksText ? ` Note: ${remarksText}` : ''}`,
          })),
        });
      }

      return sendSuccess(
        res,
        'Stage inspection request sent to Verification Officers & Authority',
        permit
      );
    }

    // Officer or Admin certifies Plinth Check or Occupancy Certificate
    if (action !== 'PLINTH_VERIFIED' && action !== 'OCCUPANCY_GRANTED') {
      return sendError(
        res,
        'Officer/Admin stage action must be PLINTH_VERIFIED or OCCUPANCY_GRANTED',
        400
      );
    }

    if (
      action === 'PLINTH_VERIFIED' &&
      permit.status !== 'COMMENCEMENT_APPROVED'
    ) {
      return sendError(
        res,
        'Plinth verification requires COMMENCEMENT_APPROVED status.',
        400
      );
    }

    if (
      action === 'OCCUPANCY_GRANTED' &&
      permit.status !== 'PLINTH_VERIFIED' &&
      permit.status !== 'COMMENCEMENT_APPROVED'
    ) {
      return sendError(
        res,
        'Occupancy Certificate requires Commencement Approval or Plinth Verification first.',
        400
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.buildingPermission.update({
        where: { id: permit.id },
        data: {
          status: action,
          ocIssuedAt: action === 'OCCUPANCY_GRANTED' ? new Date() : undefined,
          officerRemarks:
            action === 'PLINTH_VERIFIED' && remarksText
              ? remarksText
              : undefined,
          authorityRemarks:
            action === 'OCCUPANCY_GRANTED' && remarksText
              ? remarksText
              : undefined,
        },
        include: BUILDING_PERMIT_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action:
            action === 'PLINTH_VERIFIED'
              ? 'CERTIFY_PLINTH_CHECK'
              : 'ISSUE_OCCUPANCY_CERTIFICATE',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          details: {
            permitNumber: permit.permitNumber,
            remarks: remarksText,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: permit.applicantId,
          title:
            action === 'PLINTH_VERIFIED'
              ? 'Plinth Inspection Certified'
              : 'Occupancy Certificate (OC) Granted',
          message:
            action === 'PLINTH_VERIFIED'
              ? `Plinth level verified for ${permit.permitNumber}. Superstructure construction is cleared.`
              : `Final Occupancy Certificate (OC) granted for ${permit.permitNumber} (${permit.projectTitle})!`,
        },
      });

      await appendLedgerBlock(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType:
            action === 'PLINTH_VERIFIED'
              ? 'BANDHKAM_PLINTH_VERIFIED'
              : 'BANDHKAM_OC_GRANTED',
          entityType: 'BUILDING_PERMISSION',
          entityId: permit.id,
          ulpin: saved.property?.ulpin || null,
          payload: {
            permitNumber: permit.permitNumber,
            action,
            surveyNumber: permit.property.surveyNumber,
            remarks: remarksText,
          },
          summary: `${
            action === 'PLINTH_VERIFIED'
              ? 'Plinth Inspection Certified'
              : 'Occupancy Certificate (OC) Granted'
          } for ${permit.permitNumber} (Survey ${permit.property.surveyNumber})`,
        },
        tx
      );

      return saved;
    });

    return sendSuccess(res, `Building stage updated to ${action}`, updated);
  } catch (err) {
    console.error('updateBuildingStage error:', err);
    return sendError(res, 'Failed to update building stage', 500);
  }
};
