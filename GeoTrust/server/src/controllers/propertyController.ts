import { Response } from 'express';
import { validationResult } from 'express-validator';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import {
  detectBoundaryOverlaps,
  ExistingParcelBoundary,
  normalizeBoundaryPoints,
} from '../utils/spatialOverlap';
import { mintUlpinFromCentroid } from '../utils/ulpin';
import { appendLedgerBlock } from '../services/blockchainService';

interface BoundingBoxQuery {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  limit: number;
}

function parseBoundingBoxQuery(
  query: Record<string, unknown>
): BoundingBoxQuery | null {
  const minLat = Number(query.minLat);
  const maxLat = Number(query.maxLat);
  const minLng = Number(query.minLng);
  const maxLng = Number(query.maxLng);
  if (
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat) ||
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    minLat > maxLat ||
    minLng > maxLng
  ) {
    return null;
  }
  const rawLimit = parseInt(String(query.limit ?? '250'), 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(500, Math.max(1, rawLimit))
    : 250;
  return { minLat, maxLat, minLng, maxLng, limit };
}

async function loadActiveParcelBoundaries(
  excludePropertyId?: string,
  ownerIdOnly?: string,
  bbox?: BoundingBoxQuery | null
): Promise<(ExistingParcelBoundary & { status: string; latitude?: number | null; longitude?: number | null })[]> {
  const properties = await prisma.property.findMany({
    where: {
      deletionStatus: { not: 'APPROVED' },
      ...(excludePropertyId ? { id: { not: excludePropertyId } } : {}),
      ...(ownerIdOnly ? { ownerId: ownerIdOnly } : {}),
      ...(bbox
        ? {
            latitude: { gte: bbox.minLat, lte: bbox.maxLat },
            longitude: { gte: bbox.minLng, lte: bbox.maxLng },
          }
        : {}),
    },
    ...(bbox ? { take: bbox.limit } : {}),
    select: {
      id: true,
      surveyNumber: true,
      village: true,
      district: true,
      latitude: true,
      longitude: true,
      boundary: true,
      applications: {
        select: { status: true },
        orderBy: { submittedAt: 'desc' },
      },
    },
  });

  const active: (ExistingParcelBoundary & {
    status: string;
    latitude?: number | null;
    longitude?: number | null;
  })[] = [];

  for (const prop of properties) {
    // Skip parcels whose only/all verification applications were rejected
    if (
      prop.applications.length > 0 &&
      prop.applications.every((app: { status: string }) => app.status === 'REJECTED')
    ) {
      continue;
    }

    const validPts = normalizeBoundaryPoints(prop.boundary);
    if (validPts.length < 3) continue;

    active.push({
      id: prop.id,
      surveyNumber: prop.surveyNumber,
      village: prop.village,
      district: prop.district,
      latitude: prop.latitude != null ? Number(prop.latitude) : null,
      longitude: prop.longitude != null ? Number(prop.longitude) : null,
      status: prop.applications[0]?.status || 'REGISTERED',
      boundary: validPts,
    });
  }

  return active;
}

export const getNearbyBoundaries = async (req: AuthRequest, res: Response) => {
  try {
    const excludeId =
      typeof req.query.excludeId === 'string' ? req.query.excludeId : undefined;
    const bbox = parseBoundingBoxQuery(req.query as Record<string, unknown>);
    // Strict Citizen plot isolation: Citizens only receive boundaries of parcels they own;
    // spatial encroachment checks still run server-side via POST /check-overlap across all plots.
    const ownerScope = req.user!.role === 'USER' ? req.user!.id : undefined;
    const parcels = await loadActiveParcelBoundaries(excludeId, ownerScope, bbox);
    return sendSuccess(res, 'Nearby parcel boundaries retrieved', parcels);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

const FALLBACK_DISTRICT_COORDS: Record<string, [number, number]> = {
  pune: [18.5204, 73.8567],
  nashik: [20.011, 73.775],
  mumbai: [19.076, 72.8777],
  nagpur: [21.1458, 79.0882],
  thane: [19.2183, 72.9781],
  kolhapur: [16.705, 74.2433],
};

export const getPropertyRegionCounts = async (req: AuthRequest, res: Response) => {
  try {
    const ownerScope =
      req.user!.role === 'USER' ? { ownerId: req.user!.id } : {};
    const grouped = await prisma.property.groupBy({
      by: ['district'],
      where: {
        deletionStatus: { not: 'APPROVED' },
        ...ownerScope,
      },
      _count: { _all: true },
      _avg: { latitude: true, longitude: true },
    });

    const regions = grouped
      .map((row) => {
        const key = (row.district || '').trim().toLowerCase();
        const fallback = FALLBACK_DISTRICT_COORDS[key] || [19.076, 73.8];
        const lat =
          row._avg.latitude !== null
            ? Number(row._avg.latitude)
            : fallback[0];
        const lng =
          row._avg.longitude !== null
            ? Number(row._avg.longitude)
            : fallback[1];
        return {
          district: row.district,
          count: row._count._all,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        };
      })
      .filter((r) => r.count > 0);

    return sendSuccess(res, 'Region parcel counts retrieved', regions);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const checkBoundaryOverlap = async (req: AuthRequest, res: Response) => {
  try {
    const { boundary, excludePropertyId } = req.body;
    if (!Array.isArray(boundary)) {
      return sendError(res, 'boundary must be an array of [lat, lng] coordinates', 400);
    }

    const incomingPoints = normalizeBoundaryPoints(boundary);
    if (incomingPoints.length === 0) {
      return sendSuccess(res, 'No valid corner points supplied', {
        hasOverlap: false,
        conflicts: [],
      });
    }

    const activeParcels = await loadActiveParcelBoundaries(
      typeof excludePropertyId === 'string' ? excludePropertyId : undefined
    );
    const conflicts = detectBoundaryOverlaps(incomingPoints, activeParcels);

    return sendSuccess(
      res,
      conflicts.length > 0
        ? 'Spatial boundary overlap detected'
        : 'No spatial boundary overlap detected',
      {
        hasOverlap: conflicts.length > 0,
        conflicts,
      }
    );
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const addProperty = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 'Validation failed', 400, errors.array());
  }

  try {
    const {
      surveyNumber,
      propertyType,
      area,
      areaUnit,
      address,
      village,
      taluka,
      district,
      state,
      pincode,
      latitude,
      longitude,
      boundary,
      khataNumber,
      occupancyClass,
      landUseType,
      chaturseem,
    } = req.body;

    const normalizedBoundary = normalizeBoundaryPoints(boundary);
    const validBoundary = normalizedBoundary.length >= 3 ? normalizedBoundary : null;

    const pointsToCheck: [number, number][] =
      normalizedBoundary.length > 0
        ? normalizedBoundary
        : typeof latitude === 'number' &&
          typeof longitude === 'number' &&
          Number.isFinite(latitude) &&
          Number.isFinite(longitude)
        ? [[latitude, longitude]]
        : [];

    if (pointsToCheck.length > 0) {
      const activeParcels = await loadActiveParcelBoundaries();
      const conflicts = detectBoundaryOverlaps(pointsToCheck, activeParcels);
      if (conflicts.length > 0) {
        const conflictSummary = conflicts
          .map((c) =>
            c.overlapAreaSqMeters > 0
              ? `Survey ${c.surveyNumber} (${c.overlapAreaGuntha} Guntha / ${c.overlapAreaSqMeters} sq.m)`
              : `Survey ${c.surveyNumber} (Corner point inside or within 1m of parcel boundary)`
          )
          .join(', ');
        return sendError(
          res,
          `Boundary overlaps with existing parcel(s): ${conflictSummary}`,
          409,
          { hasOverlap: true, conflicts }
        );
      }
    }

    // Auto-calculate centroid pin if boundary polygon is provided without explicit lat/lon
    let finalLat = latitude ?? null;
    let finalLon = longitude ?? null;
    if (validBoundary && (finalLat === null || finalLon === null)) {
      const sum = validBoundary.reduce(
        (acc: [number, number], pt: [number, number]) => [acc[0] + pt[0], acc[1] + pt[1]],
        [0, 0]
      );
      finalLat = Number((sum[0] / validBoundary.length).toFixed(6));
      finalLon = Number((sum[1] / validBoundary.length).toFixed(6));
    }

    let ulpinCandidate = mintUlpinFromCentroid(
      typeof finalLat === 'number' ? finalLat : null,
      typeof finalLon === 'number' ? finalLon : null,
      state,
      `${surveyNumber}:${district}:${Date.now()}`
    );
    const existingUlpin = await prisma.property.findUnique({
      where: { ulpin: ulpinCandidate },
      select: { id: true },
    });
    if (existingUlpin) {
      ulpinCandidate = `${ulpinCandidate.slice(0, 10)}${String(
        Math.floor(1000 + Math.random() * 9000)
      )}`;
    }

    const sanitizedChaturseem =
      chaturseem && typeof chaturseem === 'object'
        ? {
            north: String(chaturseem.north || '').trim(),
            south: String(chaturseem.south || '').trim(),
            east: String(chaturseem.east || '').trim(),
            west: String(chaturseem.west || '').trim(),
          }
        : undefined;

    const property = await prisma.property.create({
      data: {
        surveyNumber,
        propertyType,
        area,
        areaUnit,
        address,
        village,
        taluka,
        district,
        state,
        pincode,
        latitude: finalLat,
        longitude: finalLon,
        boundary: validBoundary ?? undefined,
        ulpin: ulpinCandidate,
        khataNumber:
          typeof khataNumber === 'string' && khataNumber.trim()
            ? khataNumber.trim()
            : null,
        occupancyClass:
          occupancyClass === 'CLASS_II_RESTRICTED'
            ? 'CLASS_II_RESTRICTED'
            : 'CLASS_I',
        landUseType:
          typeof landUseType === 'string' && landUseType.trim()
            ? landUseType.trim()
            : 'NA_RESIDENTIAL',
        chaturseem: sanitizedChaturseem,
        createdById: req.user!.id,
        ownerId: req.user!.id,
      },
    });

    // Audit log & Blockchain Ledger block
    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'CREATE',
        entityType: 'PROPERTY',
        entityId: property.id,
      },
    });

    await appendLedgerBlock({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      eventType: 'PROPERTY_REGISTERED',
      entityType: 'PROPERTY',
      entityId: property.id,
      ulpin: property.ulpin,
      payload: {
        propertyId: property.id,
        surveyNumber: property.surveyNumber,
        district: property.district,
        state: property.state,
        area: Number(property.area),
        areaUnit: property.areaUnit,
        ulpin: property.ulpin,
      },
      summary: `Parcel Survey ${property.surveyNumber} (${property.district}) registered • ULPIN ${property.ulpin}`,
    });

    return sendSuccess(res, 'Property added successfully', property, 201);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const getProperties = async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const bbox = parseBoundingBoxQuery(req.query as Record<string, unknown>);
  const limit = bbox
    ? bbox.limit
    : Math.min(500, Math.max(1, parseInt(req.query.limit as string) || 10));
  const skip = bbox ? 0 : (page - 1) * limit;

  try {
    // ADMIN sees all; USER only sees own properties
    const where = {
      ...(req.user!.role === 'ADMIN' ? {} : { ownerId: req.user!.id }),
      ...(bbox
        ? {
            deletionStatus: { not: 'APPROVED' },
            latitude: { gte: bbox.minLat, lte: bbox.maxLat },
            longitude: { gte: bbox.minLng, lte: bbox.maxLng },
          }
        : {}),
    };

    const [properties, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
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
              id: true,
              applicationNumber: true,
              status: true,
            },
            orderBy: { submittedAt: 'desc' },
            take: 1,
          },
          acquisitionClaims: {
            select: {
              id: true,
              acquisitionId: true,
              claimType: true,
              payoutStatus: true,
              utrNumber: true,
              bonusStructureInr: true,
              officerResolution: true,
              updatedAt: true,
              acquisition: {
                select: {
                  id: true,
                  projectName: true,
                  status: true,
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
          },
        },
      }),
      prisma.property.count({ where }),
    ]);

    const normalizedProperties = properties.map((prop) =>
      prop.ulpin
        ? prop
        : {
            ...prop,
            ulpin:
              mintUlpinFromCentroid(
                prop.latitude != null ? Number(prop.latitude) : null,
                prop.longitude != null ? Number(prop.longitude) : null,
                prop.state,
                prop.id
              ) || prop.id,
          }
    );

    return sendSuccess(res, 'Properties retrieved successfully', normalizedProperties);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const getPropertyById = async (req: AuthRequest, res: Response) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: {
        documents: {
          select: {
            id: true,
            fileName: true,
            documentType: true,
            mimeType: true,
            fileSha256: true,
            customLabel: true,
            note: true,
            reviewStatus: true,
            uploadedAt: true,
          },
        },
      },
    });

    if (!property) return sendError(res, 'Property not found', 404);

    // Ownership check
    if (req.user!.role !== 'ADMIN' && property.ownerId !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    const normalizedProperty = property.ulpin
      ? property
      : {
          ...property,
          ulpin:
            mintUlpinFromCentroid(
              property.latitude != null ? Number(property.latitude) : null,
              property.longitude != null ? Number(property.longitude) : null,
              property.state,
              property.id
            ) || property.id,
        };

    return sendSuccess(res, 'Property details retrieved', normalizedProperty);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const updateProperty = async (req: AuthRequest, res: Response) => {
  try {
    const property = await prisma.property.findUnique({ where: { id: req.params.id } });
    if (!property) return sendError(res, 'Property not found', 404);

    if (req.user!.role !== 'ADMIN' && property.ownerId !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    const updated = await prisma.property.update({
      where: { id: req.params.id },
      data: req.body,
    });

    return sendSuccess(res, 'Property updated successfully', updated);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const deleteProperty = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.role === 'USER') {
      return sendError(
        res,
        'Citizens cannot delete properties directly. Please submit a deletion request for officer approval.',
        403
      );
    }

    const property = await prisma.property.findUnique({ where: { id: req.params.id } });
    if (!property) return sendError(res, 'Property not found', 404);

    if (req.user!.role !== 'ADMIN' && req.user!.role !== 'VERIFICATION_OFFICER') {
      return sendError(res, 'Access denied', 403);
    }

    // Protect properties with active applications (DDD §7.5)
    const appCount = await prisma.application.count({ where: { propertyId: req.params.id } });
    if (appCount > 0) {
      return sendError(
        res,
        'Cannot delete property with associated verification applications',
        400
      );
    }

    await prisma.property.delete({ where: { id: req.params.id } });
    return sendSuccess(res, 'Property deleted successfully');
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const requestPropertyDeletion = async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';

    if (trimmedReason.length < 10) {
      return sendError(
        res,
        'Please provide a deletion reason of at least 10 characters.',
        400
      );
    }

    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
    });
    if (!property) return sendError(res, 'Property not found', 404);

    if (
      property.ownerId !== req.user!.id &&
      property.createdById !== req.user!.id
    ) {
      return sendError(res, 'You can only request deletion for your own properties', 403);
    }

    if (property.deletionStatus === 'PENDING') {
      return sendError(
        res,
        'A deletion request for this parcel is already pending officer review.',
        400
      );
    }

    const updated = await prisma.property.update({
      where: { id: property.id },
      data: {
        deletionRequested: true,
        deletionStatus: 'PENDING',
        deletionReason: trimmedReason,
        deletionOfficerRemarks: null,
        deletionRequestedAt: new Date(),
        deletionReviewedAt: null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'PROPERTY_DELETION_REQUESTED',
        entityType: 'PROPERTY',
        entityId: property.id,
        details: {
          surveyNumber: property.surveyNumber,
          district: property.district,
          reason: trimmedReason,
        },
      },
    });

    const reviewers = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: ['VERIFICATION_OFFICER', 'ADMIN'] },
      },
      select: { id: true },
    });

    if (reviewers.length > 0) {
      await prisma.notification.createMany({
        data: reviewers.map((u: { id: string }) => ({
          userId: u.id,
          title: 'Parcel Deletion Request',
          message: `${req.user!.fullName} requested deletion of Survey ${property.surveyNumber} (${property.district}). Reason: ${trimmedReason}`,
        })),
      });
    }

    return sendSuccess(
      res,
      'Property deletion request submitted for officer review',
      updated
    );
  } catch (err) {
    console.error('requestPropertyDeletion error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const getDeletionRequests = async (_req: AuthRequest, res: Response) => {
  try {
    const requests = await prisma.property.findMany({
      where: { deletionStatus: 'PENDING' },
      orderBy: { deletionRequestedAt: 'asc' },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    return sendSuccess(
      res,
      'Pending property deletion requests retrieved',
      requests
    );
  } catch (err) {
    console.error('getDeletionRequests error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const resolvePropertyDeletion = async (req: AuthRequest, res: Response) => {
  try {
    const { action, officerRemarks } = req.body;
    if (action !== 'APPROVE' && action !== 'REJECT') {
      return sendError(res, 'Action must be APPROVE or REJECT', 400);
    }

    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
    });
    if (!property) return sendError(res, 'Property not found', 404);

    if (property.deletionStatus !== 'PENDING') {
      return sendError(
        res,
        'This property does not have a pending deletion request.',
        400
      );
    }

    const citizenId = property.ownerId || property.createdById;
    const remarksText =
      typeof officerRemarks === 'string' && officerRemarks.trim().length > 0
        ? officerRemarks.trim()
        : null;

    if (action === 'APPROVE') {
      await prisma.$transaction(async (tx) => {
        const apps = await tx.application.findMany({
          where: { propertyId: property.id },
          select: { id: true },
        });
        const appIds = apps.map((a: { id: string }) => a.id);

        if (appIds.length > 0) {
          await tx.verificationRecord.deleteMany({
            where: { applicationId: { in: appIds } },
          });
          await tx.applicationStatusHistory.deleteMany({
            where: { applicationId: { in: appIds } },
          });
          await tx.applicationDocument.deleteMany({
            where: { applicationId: { in: appIds } },
          });
          await tx.application.deleteMany({
            where: { id: { in: appIds } },
          });
        }

        await tx.document.updateMany({
          where: { propertyId: property.id },
          data: { propertyId: null },
        });

        await tx.property.delete({
          where: { id: property.id },
        });

        await tx.auditLog.create({
          data: {
            userId: req.user!.id,
            action: 'PROPERTY_DELETION_APPROVED',
            entityType: 'PROPERTY',
            entityId: property.id,
            details: {
              surveyNumber: property.surveyNumber,
              district: property.district,
              deletionReason: property.deletionReason,
              officerRemarks: remarksText,
              deletedApplicationsCount: appIds.length,
            },
          },
        });

        if (citizenId) {
          await tx.notification.create({
            data: {
              userId: citizenId,
              title: 'Property Deletion Approved',
              message: `Your deletion request for Survey ${property.surveyNumber} (${property.district}) was approved. The parcel and its GIS boundary have been removed.${
                remarksText ? ` Officer remarks: ${remarksText}` : ''
              }`,
            },
          });
        }
      });

      return sendSuccess(
        res,
        'Property deletion approved and parcel permanently removed',
        { resolved: 'APPROVED', propertyId: property.id }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const prop = await tx.property.update({
        where: { id: property.id },
        data: {
          deletionRequested: false,
          deletionStatus: 'REJECTED',
          deletionOfficerRemarks: remarksText,
          deletionReviewedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'PROPERTY_DELETION_REJECTED',
          entityType: 'PROPERTY',
          entityId: property.id,
          details: {
            surveyNumber: property.surveyNumber,
            district: property.district,
            deletionReason: property.deletionReason,
            officerRemarks: remarksText,
          },
        },
      });

      if (citizenId) {
        await tx.notification.create({
          data: {
            userId: citizenId,
            title: 'Property Deletion Rejected',
            message: `Your deletion request for Survey ${property.surveyNumber} (${property.district}) was rejected by an officer.${
              remarksText ? ` Remarks: ${remarksText}` : ''
            }`,
          },
        });
      }

      return prop;
    });

    return sendSuccess(res, 'Property deletion request rejected', updated);
  } catch (err) {
    console.error('resolvePropertyDeletion error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const updatePropertyEncumbrance = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { encumbranceStatus, authorityOrBank, referenceNo, amountInr, remarks } =
      req.body as {
        encumbranceStatus?: string;
        authorityOrBank?: string;
        referenceNo?: string;
        amountInr?: number | string | null;
        remarks?: string;
      };

    const allowedStatuses = new Set([
      'CLEAR',
      'BANK_MORTGAGE',
      'COURT_STAY',
      'GOVT_ACQUISITION_FREEZE',
    ]);
    if (!encumbranceStatus || !allowedStatuses.has(encumbranceStatus)) {
      return sendError(
        res,
        'Invalid encumbranceStatus. Allowed: CLEAR, BANK_MORTGAGE, COURT_STAY, GOVT_ACQUISITION_FREEZE',
        400
      );
    }

    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
    });
    if (!property) return sendError(res, 'Property not found', 404);

    const encDetails =
      encumbranceStatus === 'CLEAR'
        ? null
        : {
            authorityOrBank: (authorityOrBank || 'Revenue / Financial Authority').trim(),
            referenceNo: (referenceNo || 'REF-PENDING').trim(),
            amountInr:
              amountInr !== undefined && amountInr !== null && amountInr !== ''
                ? Number(amountInr)
                : undefined,
            remarks: (remarks || 'Encumbrance lock recorded by Officer/Admin').trim(),
            updatedAt: new Date().toISOString(),
          };

    const updated = await prisma.$transaction(async (tx) => {
      const prop = await tx.property.update({
        where: { id: property.id },
        data: {
          encumbranceStatus,
          encumbranceDetails: encDetails as unknown as object,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'UPDATE_PROPERTY_ENCUMBRANCE',
          entityType: 'PROPERTY',
          entityId: property.id,
          details: {
            surveyNumber: property.surveyNumber,
            encumbranceStatus,
            encumbranceDetails: encDetails,
          },
        },
      });

      const notifyUserId = property.ownerId || property.createdById;
      if (notifyUserId) {
        await tx.notification.create({
          data: {
            userId: notifyUserId,
            title:
              encumbranceStatus === 'CLEAR'
                ? 'Parcel Encumbrance Cleared'
                : 'Parcel Encumbrance Lock Applied',
            message:
              encumbranceStatus === 'CLEAR'
                ? `Encumbrance on Survey ${property.surveyNumber} has been cleared (CLEAR).`
                : `Survey ${property.surveyNumber} has been marked ${encumbranceStatus.replace(
                    /_/g,
                    ' '
                  )} (${encDetails?.authorityOrBank || 'Authority'}).`,
          },
        });
      }

      await appendLedgerBlock(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          eventType: 'ENCUMBRANCE_UPDATED',
          entityType: 'PROPERTY',
          entityId: property.id,
          ulpin: prop.ulpin,
          payload: {
            propertyId: property.id,
            surveyNumber: property.surveyNumber,
            encumbranceStatus,
            encumbranceDetails: encDetails,
          },
          summary: `Encumbrance status set to ${encumbranceStatus} on Survey ${property.surveyNumber}`,
        },
        tx
      );

      return prop;
    });

    return sendSuccess(
      res,
      `Parcel encumbrance status updated to ${encumbranceStatus}`,
      updated
    );
  } catch (err) {
    console.error('updatePropertyEncumbrance error:', err);
    return sendError(res, 'Failed to update property encumbrance', 500);
  }
};
