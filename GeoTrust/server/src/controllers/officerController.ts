import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import { mintUlpinFromCentroid } from '../utils/ulpin';
import { appendLedgerBlock } from '../services/blockchainService';

export const getOfficerApplications = async (req: AuthRequest, res: Response) => {
  try {
    const applications = await prisma.application.findMany({
      where: { assignedOfficerId: req.user!.id },
      include: {
        property: { select: { surveyNumber: true, district: true, propertyType: true } },
        applicant: { select: { fullName: true, email: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });

    return sendSuccess(res, 'Applications retrieved successfully', applications);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const assignApplication = async (req: AuthRequest, res: Response) => {
  const { officerId } = req.body;

  try {
    const officer = await prisma.user.findUnique({ where: { id: officerId } });
    if (!officer || officer.role !== 'VERIFICATION_OFFICER') {
      return sendError(res, 'Invalid verification officer ID', 400);
    }

    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { property: true },
    });
    if (!app) return sendError(res, 'Application not found', 404);

    const previousStatus = app.status;

    const updated = await prisma.application.update({
      where: { id: req.params.id },
      data: { assignedOfficerId: officerId, status: 'UNDER_REVIEW' },
    });

    await Promise.all([
      prisma.applicationStatusHistory.create({
        data: {
          applicationId: updated.id,
          changedById: req.user!.id,
          previousStatus,
          newStatus: 'UNDER_REVIEW',
          remarks: `Assigned to officer: ${officer.fullName}`,
        },
      }),
      prisma.notification.create({
        data: {
          userId: updated.applicantId,
          title: 'Application Under Review',
          message: `Your application ${updated.applicationNumber} has been assigned for review.`,
        },
      }),
    ]);

    return sendSuccess(res, 'Application assigned successfully', {
      applicationId: updated.id,
      assignedOfficerId: officerId,
    });
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const submitReview = async (req: AuthRequest, res: Response) => {
  const { remarks, decision } = req.body;

  const allowedDecisions = [
    'IN_PROGRESS',
    'REQUEST_INFORMATION',
    'RECOMMEND_APPROVAL',
    'RECOMMEND_REJECTION',
    'APPROVED',
    'REJECTED',
  ];

  if (!allowedDecisions.includes(decision)) {
    return sendError(res, `Invalid decision. Allowed: ${allowedDecisions.join(', ')}`, 400);
  }

  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { property: true },
    });
    if (!app) return sendError(res, 'Application not found', 404);

    if (app.assignedOfficerId !== req.user!.id) {
      return sendError(res, 'Access denied: this application is not assigned to you', 403);
    }

    // Determine new status based on decision
    const statusMap: Record<string, string> = {
      REQUEST_INFORMATION: 'ADDITIONAL_INFO_REQUIRED',
      APPROVED: 'APPROVED',
      REJECTED: 'REJECTED',
    };

    const newStatus = statusMap[decision];

    if (newStatus && newStatus !== app.status) {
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
            remarks,
            decision,
          },
        });
        await tx.application.update({
          where: { id: app.id },
          data: { status: newStatus as never },
        });
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: app.id,
            changedById: req.user!.id,
            previousStatus: app.status,
            newStatus,
            remarks,
          },
        });
        await tx.notification.create({
          data: {
            userId: app.applicantId,
            title: `Application ${newStatus.replace(/_/g, ' ')}`,
            message: `Your application ${app.applicationNumber} has been updated to: ${newStatus.replace(/_/g, ' ')}.`,
          },
        });

        if (decision === 'APPROVED' && !app.property.ulpin && mintedUlpin) {
          await tx.property.update({
            where: { id: app.propertyId },
            data: { ulpin: mintedUlpin },
          });
        }

        if (decision === 'APPROVED' || decision === 'REJECTED') {
          await appendLedgerBlock(
            {
              actorId: req.user!.id,
              actorRole: req.user!.role,
              eventType:
                decision === 'APPROVED'
                  ? 'PROPERTY_VERIFICATION_APPROVED'
                  : 'PROPERTY_VERIFICATION_REJECTED',
              entityType: 'APPLICATION',
              entityId: app.id,
              ulpin: mintedUlpin || null,
              payload: {
                applicationNumber: app.applicationNumber,
                propertyId: app.propertyId,
                surveyNumber: app.property.surveyNumber,
                decision,
                remarks,
                ulpin: mintedUlpin || null,
              },
              summary: `Verification ${decision} for ${app.applicationNumber} (Survey ${app.property.surveyNumber})`,
            },
            tx
          );
        }
      });
    } else {
      await prisma.verificationRecord.create({
        data: {
          applicationId: app.id,
          officerId: req.user!.id,
          remarks,
          decision,
        },
      });
    }

    return sendSuccess(res, 'Review submitted successfully', {
      applicationId: app.id,
      decision,
      newStatus: newStatus || app.status,
    });
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const updateApplicationStatus = async (req: AuthRequest, res: Response) => {
  const { status, remarks } = req.body;

  const validStatuses = [
    'SUBMITTED',
    'UNDER_REVIEW',
    'ADDITIONAL_INFO_REQUIRED',
    'RESUBMITTED',
    'APPROVED',
    'REJECTED',
  ];

  if (!validStatuses.includes(status)) {
    return sendError(res, `Invalid status. Valid values: ${validStatuses.join(', ')}`, 400);
  }

  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { property: true },
    });
    if (!app) return sendError(res, 'Application not found', 404);

    await prisma.application.update({
      where: { id: app.id },
      data: { status },
    });

    await prisma.applicationStatusHistory.create({
      data: {
        applicationId: app.id,
        changedById: req.user!.id,
        previousStatus: app.status,
        newStatus: status,
        remarks,
      },
    });

    return sendSuccess(res, 'Application status updated successfully', {
      applicationId: app.id,
      status,
    });
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};
