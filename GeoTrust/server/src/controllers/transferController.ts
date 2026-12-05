import { Response } from 'express';
import { area, featureCollection, intersect } from '@turf/turf';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendError, sendSuccess } from '../utils/response';
import {
  detectBoundaryOverlaps,
  normalizeBoundaryPoints,
  toClosedGeoJsonPolygon,
} from '../utils/spatialOverlap';

const VALID_REASONS = new Set([
  'SALE_DEED',
  'FAMILY_PARTITION',
  'INHERITANCE_VARAS',
  'GIFT_DEED',
  'COURT_DECREE',
]);

function generateTransferReference(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 90000) + 10000;
  return `TRF-${year}-${random}`;
}

function generatePartitionAppReference(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 90000) + 10000;
  return `GT-${year}-${random}`;
}

function computeCentroid(boundary: [number, number][]): {
  lat: number;
  lng: number;
} {
  const sum = boundary.reduce(
    (acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]],
    [0, 0]
  );
  return {
    lat: Number((sum[0] / boundary.length).toFixed(6)),
    lng: Number((sum[1] / boundary.length).toFixed(6)),
  };
}

export const initiateTransfer = async (req: AuthRequest, res: Response) => {
  try {
    const {
      propertyId,
      transferType,
      reason,
      buyerEmail,
      saleAmount,
      remarks,
      supportingDocIds,
      partitionPlan,
    } = req.body || {};

    if (!propertyId || typeof propertyId !== 'string') {
      return sendError(res, 'propertyId is required', 400);
    }

    if (transferType !== 'FULL_TRANSFER' && transferType !== 'SPATIAL_PARTITION') {
      return sendError(
        res,
        'transferType must be FULL_TRANSFER or SPATIAL_PARTITION',
        400
      );
    }

    if (typeof reason !== 'string' || !VALID_REASONS.has(reason)) {
      return sendError(res, 'Invalid transfer reason', 400);
    }

    const cleanBuyerEmail =
      typeof buyerEmail === 'string' ? buyerEmail.trim().toLowerCase() : '';
    if (!cleanBuyerEmail) {
      return sendError(res, 'Buyer email address is required', 400);
    }

    const docIds = Array.isArray(supportingDocIds)
      ? Array.from(
          new Set(
            supportingDocIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0
            )
          )
        )
      : [];

    if (docIds.length === 0) {
      return sendError(
        res,
        'Please attach at least one supporting document (Sale Deed / Partition Deed / 7/12 Extract).',
        400
      );
    }

    const [property, buyer] = await Promise.all([
      prisma.property.findUnique({
        where: { id: propertyId },
        include: {
          applications: {
            select: { status: true },
          },
        },
      }),
      prisma.user.findUnique({
        where: { email: cleanBuyerEmail },
        select: {
          id: true,
          fullName: true,
          email: true,
          isActive: true,
          isKycVerified: true,
        },
      }),
    ]);

    if (!property) {
      return sendError(res, 'Property parcel not found', 404);
    }

    if (property.ownerId !== req.user!.id) {
      return sendError(
        res,
        'You can only initiate transfers for properties you own.',
        403
      );
    }

    if (property.deletionStatus === 'APPROVED' || property.isPartitionedArchived) {
      return sendError(
        res,
        'This parcel is archived or deleted and cannot be transferred.',
        400
      );
    }

    const isApproved = property.applications.some(
      (a) => a.status === 'APPROVED'
    );
    if (!isApproved) {
      return sendError(
        res,
        'Only properties with an APPROVED verification application can be transferred or partitioned.',
        400
      );
    }

    if (!buyer || !buyer.isActive) {
      return sendError(
        res,
        'No active registered GeoTrust account found for that buyer email.',
        404
      );
    }

    if (buyer.id === req.user!.id) {
      return sendError(
        res,
        'Seller and Buyer cannot be the same user account.',
        400
      );
    }

    const existingActiveTransfer = await prisma.ownershipTransfer.findFirst({
      where: {
        propertyId: property.id,
        status: {
          in: [
            'PENDING_BUYER_ACCEPTANCE',
            'UNDER_OFFICER_REVIEW',
            'ADDITIONAL_INFO_REQUIRED',
          ],
        },
      },
      select: { referenceNumber: true },
    });

    if (existingActiveTransfer) {
      return sendError(
        res,
        `An active transfer (${existingActiveTransfer.referenceNumber}) is already in progress for this parcel.`,
        409
      );
    }

    let validatedPartitionPlan: Record<string, unknown> | null = null;

    if (transferType === 'SPATIAL_PARTITION') {
      const parentBoundary = normalizeBoundaryPoints(property.boundary);
      const parentPoly = toClosedGeoJsonPolygon(parentBoundary);
      if (!parentPoly) {
        return sendError(
          res,
          'Parent property must have a valid GIS boundary polygon for Spatial Partition.',
          400
        );
      }

      const buyerSurvey =
        typeof partitionPlan?.buyerParcel?.surveyNumber === 'string'
          ? partitionPlan.buyerParcel.surveyNumber.trim()
          : '';
      const sellerSurvey =
        typeof partitionPlan?.sellerRetainedParcel?.surveyNumber === 'string'
          ? partitionPlan.sellerRetainedParcel.surveyNumber.trim()
          : '';

      if (!buyerSurvey || !sellerSurvey || buyerSurvey === sellerSurvey) {
        return sendError(
          res,
          'Spatial partition requires distinct Survey / Sub-division numbers for Buyer and Seller retained parcels.',
          400
        );
      }

      const buyerBoundary = normalizeBoundaryPoints(
        partitionPlan?.buyerParcel?.boundary
      );
      const sellerBoundary = normalizeBoundaryPoints(
        partitionPlan?.sellerRetainedParcel?.boundary
      );

      const buyerPoly = toClosedGeoJsonPolygon(buyerBoundary);
      const sellerPoly = toClosedGeoJsonPolygon(sellerBoundary);

      if (!buyerPoly || !sellerPoly) {
        return sendError(
          res,
          'Both Buyer split parcel and Seller retained parcel must have valid polygons with at least 3 points.',
          400
        );
      }

      const buyerAreaSqm = Number(area(buyerPoly).toFixed(2));
      const sellerAreaSqm = Number(area(sellerPoly).toFixed(2));

      // Verify both sub-polygons lie within the parent parcel boundary (>= 93% inside)
      const buyerInsideParent = intersect(
        featureCollection([parentPoly, buyerPoly])
      );
      const sellerInsideParent = intersect(
        featureCollection([parentPoly, sellerPoly])
      );
      const buyerInsideSqm = buyerInsideParent ? area(buyerInsideParent) : 0;
      const sellerInsideSqm = sellerInsideParent ? area(sellerInsideParent) : 0;

      if (buyerInsideSqm < buyerAreaSqm * 0.93) {
        return sendError(
          res,
          'Buyer partition polygon extends outside the parent parcel boundary.',
          400
        );
      }
      if (sellerInsideSqm < sellerAreaSqm * 0.93) {
        return sendError(
          res,
          'Seller retained polygon extends outside the parent parcel boundary.',
          400
        );
      }

      // Check that the two split parcels do not overlap each other significantly (allow shared boundary)
      const siblingOverlap = intersect(
        featureCollection([buyerPoly, sellerPoly])
      );
      const siblingOverlapSqm = siblingOverlap ? area(siblingOverlap) : 0;
      if (siblingOverlapSqm > Math.max(5, Math.min(buyerAreaSqm, sellerAreaSqm) * 0.03)) {
        return sendError(
          res,
          `Split sub-parcels overlap each other by ${siblingOverlapSqm.toFixed(
            1
          )} sq.m. Please keep child boundaries non-overlapping.`,
          409
        );
      }

      // Check against external parcels
      const externalParcels = await prisma.property.findMany({
        where: {
          id: { not: property.id },
          deletionStatus: { not: 'APPROVED' },
          isPartitionedArchived: false,
        },
        select: {
          id: true,
          surveyNumber: true,
          village: true,
          district: true,
          boundary: true,
        },
      });

      const formattedExternal = externalParcels
        .map((p) => ({
          id: p.id,
          surveyNumber: p.surveyNumber,
          village: p.village,
          district: p.district,
          boundary: normalizeBoundaryPoints(p.boundary),
        }))
        .filter((p) => p.boundary.length >= 3);

      const buyerExternalConflicts = detectBoundaryOverlaps(
        buyerBoundary,
        formattedExternal
      ).filter((c) => c.overlapAreaSqMeters > 2);
      const sellerExternalConflicts = detectBoundaryOverlaps(
        sellerBoundary,
        formattedExternal
      ).filter((c) => c.overlapAreaSqMeters > 2);

      if (
        buyerExternalConflicts.length > 0 ||
        sellerExternalConflicts.length > 0
      ) {
        return sendError(
          res,
          'Partitioned sub-parcels encroach on an adjacent registered property boundary.',
          409
        );
      }

      validatedPartitionPlan = {
        buyerParcel: {
          surveyNumber: buyerSurvey,
          boundary: buyerBoundary,
          areaSqm: buyerAreaSqm,
        },
        sellerRetainedParcel: {
          surveyNumber: sellerSurvey,
          boundary: sellerBoundary,
          areaSqm: sellerAreaSqm,
        },
      };
    }

    const parsedSaleAmount =
      saleAmount !== undefined && saleAmount !== null && saleAmount !== ''
        ? Number(saleAmount)
        : null;

    const referenceNumber = generateTransferReference();

    const transfer = await prisma.$transaction(async (tx) => {
      const created = await tx.ownershipTransfer.create({
        data: {
          referenceNumber,
          propertyId: property.id,
          transferType,
          reason,
          sellerId: req.user!.id,
          buyerId: buyer.id,
          saleAmount:
            parsedSaleAmount !== null && Number.isFinite(parsedSaleAmount)
              ? parsedSaleAmount
              : null,
          remarks:
            typeof remarks === 'string' && remarks.trim().length > 0
              ? remarks.trim()
              : null,
          partitionPlan: validatedPartitionPlan as unknown as object,
          supportingDocIds: docIds as unknown as object,
          status: 'PENDING_BUYER_ACCEPTANCE',
        },
        include: {
          property: true,
          seller: {
            select: { id: true, fullName: true, email: true, isKycVerified: true },
          },
          buyer: {
            select: { id: true, fullName: true, email: true, isKycVerified: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'INITIATE_OWNERSHIP_TRANSFER',
          entityType: 'OWNERSHIP_TRANSFER',
          entityId: created.id,
          details: {
            referenceNumber,
            propertyId: property.id,
            surveyNumber: property.surveyNumber,
            transferType,
            reason,
            buyerId: buyer.id,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: buyer.id,
          title: 'Incoming Land Transfer Consent Request',
          message: `${req.user!.fullName} initiated a ${transferType.replace(
            /_/g,
            ' '
          )} (${referenceNumber}) for Survey ${property.surveyNumber} (${
            property.district
          }). Review and accept consent in Transfers.`,
        },
      });

      return created;
    });

    return sendSuccess(
      res,
      'Ownership transfer request created and sent to Buyer for consent',
      transfer,
      201
    );
  } catch (err) {
    console.error('initiateTransfer error:', err);
    return sendError(res, 'Failed to initiate ownership transfer', 500);
  }
};

export const buyerRespondTransfer = async (req: AuthRequest, res: Response) => {
  try {
    const { accept, remarks } = req.body as {
      accept?: boolean;
      remarks?: string;
    };

    if (typeof accept !== 'boolean') {
      return sendError(res, 'accept (boolean) is required', 400);
    }

    const transfer = await prisma.ownershipTransfer.findUnique({
      where: { id: req.params.id },
      include: {
        property: { select: { surveyNumber: true, district: true } },
        seller: { select: { id: true, fullName: true } },
      },
    });

    if (!transfer) return sendError(res, 'Transfer request not found', 404);
    if (transfer.buyerId !== req.user!.id) {
      return sendError(
        res,
        'Only the designated Buyer can respond to this transfer request.',
        403
      );
    }
    if (transfer.status !== 'PENDING_BUYER_ACCEPTANCE') {
      return sendError(
        res,
        'This transfer request is no longer awaiting buyer acceptance.',
        400
      );
    }

    const nextStatus = accept ? 'UNDER_OFFICER_REVIEW' : 'REJECTED';
    const note =
      typeof remarks === 'string' && remarks.trim().length > 0
        ? remarks.trim()
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const tr = await tx.ownershipTransfer.update({
        where: { id: transfer.id },
        data: {
          buyerAccepted: accept,
          buyerAcceptedAt: accept ? new Date() : null,
          status: nextStatus,
          officerRemarks: !accept && note ? `Buyer declined: ${note}` : undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: accept ? 'BUYER_ACCEPTED_TRANSFER' : 'BUYER_DECLINED_TRANSFER',
          entityType: 'OWNERSHIP_TRANSFER',
          entityId: transfer.id,
          details: {
            referenceNumber: transfer.referenceNumber,
            accept,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: transfer.sellerId,
          title: accept
            ? 'Buyer Accepted Transfer Consent'
            : 'Buyer Declined Transfer Request',
          message: accept
            ? `${req.user!.fullName} accepted ${transfer.referenceNumber} (Survey ${transfer.property.surveyNumber}). It is now queued for Verification Officer review.`
            : `${req.user!.fullName} declined transfer ${transfer.referenceNumber} (Survey ${transfer.property.surveyNumber}).`,
        },
      });

      if (accept) {
        const officers = await tx.user.findMany({
          where: {
            isActive: true,
            role: { in: ['VERIFICATION_OFFICER', 'ADMIN'] },
          },
          select: { id: true },
        });
        if (officers.length > 0) {
          await tx.notification.createMany({
            data: officers.map((o) => ({
              userId: o.id,
              title: 'Ownership Transfer Ready for Review',
              message: `Transfer ${transfer.referenceNumber} (Survey ${transfer.property.surveyNumber}) has Buyer consent and awaits officer verification.`,
            })),
          });
        }
      }

      return tr;
    });

    return sendSuccess(
      res,
      accept
        ? 'Buyer consent recorded. Transfer sent to Verification Officer.'
        : 'Transfer request declined.',
      updated
    );
  } catch (err) {
    console.error('buyerRespondTransfer error:', err);
    return sendError(res, 'Failed to process buyer response', 500);
  }
};

export const officerReviewTransfer = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { decision, officerRemarks, documentReviews } = req.body as {
      decision?: string;
      officerRemarks?: string;
      documentReviews?: {
        documentId: string;
        reviewStatus: 'ACCEPTED' | 'REJECTED';
        reviewRemarks?: string;
      }[];
    };

    const allowedDecisions = ['APPROVED', 'REJECTED', 'ADDITIONAL_INFO_REQUIRED'];
    if (!decision || !allowedDecisions.includes(decision)) {
      return sendError(
        res,
        `decision must be one of: ${allowedDecisions.join(', ')}`,
        400
      );
    }

    const transfer = await prisma.ownershipTransfer.findUnique({
      where: { id: req.params.id },
      include: {
        property: true,
        seller: { select: { id: true, fullName: true } },
        buyer: { select: { id: true, fullName: true } },
      },
    });

    if (!transfer) return sendError(res, 'Transfer request not found', 404);

    if (
      transfer.status === 'APPROVED' ||
      transfer.status === 'REJECTED'
    ) {
      return sendError(
        res,
        `Transfer is already finalized (${transfer.status}).`,
        400
      );
    }

    if (decision === 'APPROVED' && !transfer.buyerAccepted) {
      return sendError(
        res,
        'Cannot approve transfer before the Buyer has accepted consent.',
        400
      );
    }

    const remarksText =
      typeof officerRemarks === 'string' && officerRemarks.trim().length > 0
        ? officerRemarks.trim()
        : null;

    const result = await prisma.$transaction(async (tx) => {
      if (Array.isArray(documentReviews)) {
        for (const dr of documentReviews) {
          if (
            dr &&
            typeof dr.documentId === 'string' &&
            (dr.reviewStatus === 'ACCEPTED' || dr.reviewStatus === 'REJECTED')
          ) {
            await tx.document.update({
              where: { id: dr.documentId },
              data: {
                reviewStatus: dr.reviewStatus,
                reviewRemarks:
                  typeof dr.reviewRemarks === 'string' &&
                  dr.reviewRemarks.trim().length > 0
                    ? dr.reviewRemarks.trim()
                    : null,
              },
            });
          }
        }
      }

      const updatedTransfer = await tx.ownershipTransfer.update({
        where: { id: transfer.id },
        data: {
          status: decision,
          reviewedById: req.user!.id,
          officerRemarks: remarksText,
        },
      });

      if (decision === 'APPROVED') {
        if (transfer.transferType === 'FULL_TRANSFER') {
          await tx.property.update({
            where: { id: transfer.propertyId },
            data: { ownerId: transfer.buyerId },
          });

          await tx.auditLog.create({
            data: {
              userId: req.user!.id,
              action: 'OWNERSHIP_TRANSFERRED',
              entityType: 'OWNERSHIP_TRANSFER',
              entityId: transfer.id,
              details: {
                referenceNumber: transfer.referenceNumber,
                propertyId: transfer.propertyId,
                surveyNumber: transfer.property.surveyNumber,
                fromSellerId: transfer.sellerId,
                toBuyerId: transfer.buyerId,
              },
            },
          });
        } else if (transfer.transferType === 'SPATIAL_PARTITION') {
          const plan = transfer.partitionPlan as {
            buyerParcel?: {
              surveyNumber: string;
              boundary: [number, number][];
              areaSqm: number;
            };
            sellerRetainedParcel?: {
              surveyNumber: string;
              boundary: [number, number][];
              areaSqm: number;
            };
          } | null;

          if (!plan?.buyerParcel || !plan?.sellerRetainedParcel) {
            throw new Error('Missing spatial partition plan data');
          }

          const parent = transfer.property;
          const buyerCenter = computeCentroid(plan.buyerParcel.boundary);
          const sellerCenter = computeCentroid(
            plan.sellerRetainedParcel.boundary
          );

          const buyerChild = await tx.property.create({
            data: {
              ownerId: transfer.buyerId,
              createdById: transfer.buyerId,
              parentPropertyId: parent.id,
              surveyNumber: plan.buyerParcel.surveyNumber,
              propertyType: parent.propertyType,
              area: plan.buyerParcel.areaSqm,
              areaUnit: 'SQ_METERS',
              address: parent.address,
              village: parent.village,
              taluka: parent.taluka,
              district: parent.district,
              state: parent.state,
              pincode: parent.pincode,
              latitude: buyerCenter.lat,
              longitude: buyerCenter.lng,
              boundary: plan.buyerParcel.boundary as unknown as object,
            },
          });

          const sellerChild = await tx.property.create({
            data: {
              ownerId: transfer.sellerId,
              createdById: transfer.sellerId,
              parentPropertyId: parent.id,
              surveyNumber: plan.sellerRetainedParcel.surveyNumber,
              propertyType: parent.propertyType,
              area: plan.sellerRetainedParcel.areaSqm,
              areaUnit: 'SQ_METERS',
              address: parent.address,
              village: parent.village,
              taluka: parent.taluka,
              district: parent.district,
              state: parent.state,
              pincode: parent.pincode,
              latitude: sellerCenter.lat,
              longitude: sellerCenter.lng,
              boundary: plan.sellerRetainedParcel.boundary as unknown as object,
            },
          });

          // Create verified mutation application records for both child parcels
          await tx.application.create({
            data: {
              applicationNumber: generatePartitionAppReference(),
              propertyId: buyerChild.id,
              applicantId: transfer.buyerId,
              assignedOfficerId: req.user!.id,
              status: 'APPROVED',
              applicationType: 'PARTITION_MUTATION',
              applicantRemarks: `Created from approved partition ${transfer.referenceNumber}`,
            },
          });

          await tx.application.create({
            data: {
              applicationNumber: `${generatePartitionAppReference()}-R`,
              propertyId: sellerChild.id,
              applicantId: transfer.sellerId,
              assignedOfficerId: req.user!.id,
              status: 'APPROVED',
              applicationType: 'PARTITION_MUTATION',
              applicantRemarks: `Retained child parcel from partition ${transfer.referenceNumber}`,
            },
          });

          await tx.property.update({
            where: { id: parent.id },
            data: { isPartitionedArchived: true },
          });

          await tx.auditLog.create({
            data: {
              userId: req.user!.id,
              action: 'PARCEL_PARTITIONED',
              entityType: 'OWNERSHIP_TRANSFER',
              entityId: transfer.id,
              details: {
                referenceNumber: transfer.referenceNumber,
                parentPropertyId: parent.id,
                parentSurveyNumber: parent.surveyNumber,
                buyerChildId: buyerChild.id,
                buyerSurveyNumber: buyerChild.surveyNumber,
                sellerChildId: sellerChild.id,
                sellerSurveyNumber: sellerChild.surveyNumber,
              },
            },
          });
        }
      } else {
        await tx.auditLog.create({
          data: {
            userId: req.user!.id,
            action: `TRANSFER_${decision}`,
            entityType: 'OWNERSHIP_TRANSFER',
            entityId: transfer.id,
            details: {
              referenceNumber: transfer.referenceNumber,
              officerRemarks: remarksText,
            },
          },
        });
      }

      const notifTitle =
        decision === 'APPROVED'
          ? 'Ownership Transfer Approved'
          : decision === 'REJECTED'
          ? 'Ownership Transfer Rejected'
          : 'Transfer Requires Additional Info';
      const notifMsg =
        decision === 'APPROVED'
          ? `Transfer ${transfer.referenceNumber} for Survey ${transfer.property.surveyNumber} has been APPROVED. Land records and GIS parcels are now updated.`
          : `Transfer ${transfer.referenceNumber} (Survey ${transfer.property.surveyNumber}) updated to ${decision.replace(
              /_/g,
              ' '
            )}.${remarksText ? ` Remarks: ${remarksText}` : ''}`;

      await tx.notification.createMany({
        data: [
          { userId: transfer.sellerId, title: notifTitle, message: notifMsg },
          { userId: transfer.buyerId, title: notifTitle, message: notifMsg },
        ],
      });

      return updatedTransfer;
    });

    return sendSuccess(
      res,
      `Ownership transfer marked as ${decision}`,
      result
    );
  } catch (err: any) {
    console.error('officerReviewTransfer error:', err);
    return sendError(
      res,
      err?.message || 'Failed to review ownership transfer',
      500
    );
  }
};

export const getTransfers = async (req: AuthRequest, res: Response) => {
  try {
    const where =
      req.user!.role === 'VERIFICATION_OFFICER' || req.user!.role === 'ADMIN'
        ? {}
        : {
            OR: [{ sellerId: req.user!.id }, { buyerId: req.user!.id }],
          };

    const transfers = await prisma.ownershipTransfer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        property: {
          select: {
            id: true,
            surveyNumber: true,
            propertyType: true,
            area: true,
            areaUnit: true,
            village: true,
            taluka: true,
            district: true,
            state: true,
            boundary: true,
            latitude: true,
            longitude: true,
          },
        },
        seller: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            isKycVerified: true,
          },
        },
        buyer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            isKycVerified: true,
          },
        },
        reviewedBy: {
          select: { id: true, fullName: true },
        },
      },
    });

    // Resolve supporting document metadata in a single batched query
    const allDocIds = Array.from(
      new Set(
        transfers.flatMap((t) =>
          Array.isArray(t.supportingDocIds)
            ? t.supportingDocIds.filter((id): id is string => typeof id === 'string')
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
              reviewStatus: true,
              reviewRemarks: true,
              uploadedAt: true,
            },
          })
        : [];

    const docMap = new Map(docs.map((d) => [d.id, d]));

    const enriched = transfers.map((t) => {
      const ids = Array.isArray(t.supportingDocIds)
        ? t.supportingDocIds.filter((id): id is string => typeof id === 'string')
        : [];
      return {
        ...t,
        supportingDocuments: ids
          .map((id) => docMap.get(id))
          .filter((d): d is NonNullable<typeof d> => Boolean(d)),
      };
    });

    return sendSuccess(res, 'Ownership transfers retrieved', enriched);
  } catch (err) {
    console.error('getTransfers error:', err);
    return sendError(res, 'Failed to retrieve ownership transfers', 500);
  }
};
