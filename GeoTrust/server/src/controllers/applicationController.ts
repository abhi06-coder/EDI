import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import { generateApplicationNumber } from '../utils/generateRef';
import { mintUlpinFromCentroid } from '../utils/ulpin';

export const submitApplication = async (req: AuthRequest, res: Response) => {
  const { propertyId, applicantRemarks, documentIds } = req.body;

  try {
    const property = await prisma.property.findUnique({ where: { id: propertyId } });
    if (!property) return sendError(res, 'Property not found', 404);
    if (property.ownerId !== req.user!.id) {
      return sendError(res, 'You can only submit applications for your own properties', 403);
    }

    const applicationNumber = generateApplicationNumber();

    const application = await prisma.application.create({
      data: {
        applicationNumber,
        propertyId,
        applicantId: req.user!.id,
        status: 'SUBMITTED',
        applicationType: 'PROPERTY_VERIFICATION',
        applicantRemarks: applicantRemarks || null,
        applicationDocuments:
          documentIds && documentIds.length > 0
            ? {
                create: documentIds.map((id: string) => ({
                  documentId: id,
                  attachedAt: new Date(),
                })),
              }
            : undefined,
        statusHistory: {
          create: {
            changedById: req.user!.id,
            newStatus: 'SUBMITTED',
            remarks: 'Application submitted by user',
          },
        },
      },
    });

    // Notify user
    await prisma.notification.create({
      data: {
        userId: req.user!.id,
        title: 'Application Submitted',
        message: `Your application ${applicationNumber} has been submitted and is awaiting assignment.`,
      },
    });

    return sendSuccess(
      res,
      'Verification application submitted successfully',
      {
        id: application.id,
        applicationNumber: application.applicationNumber,
        propertyId: application.propertyId,
        status: application.status,
        submittedAt: application.submittedAt,
      },
      201
    );
  } catch (err) {
    console.error('submitApplication error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const getApplications = async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const status = req.query.status as string | undefined;
  const skip = (page - 1) * limit;

  try {
    // Build where clause based on role
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'USER') where.applicantId = req.user!.id;
    else if (req.user!.role === 'VERIFICATION_OFFICER') where.assignedOfficerId = req.user!.id;
    // ADMIN sees all applications

    if (status) where.status = status;

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where,
        skip,
        take: limit,
        orderBy: { submittedAt: 'desc' },
        include: {
          property: { select: { surveyNumber: true, district: true } },
          applicant: { select: { fullName: true, email: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);

    return sendSuccess(res, 'Applications retrieved successfully', applications);
  } catch (err) {
    console.error('submitApplication error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const getApplicationById = async (req: AuthRequest, res: Response) => {
  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: {
        property: true,
        applicant: { select: { fullName: true, email: true, isKycVerified: true } },
        assignedOfficer: { select: { fullName: true } },
        verificationRecords: {
          include: { officer: { select: { fullName: true } } },
          orderBy: { reviewedAt: 'asc' },
        },
        applicationDocuments: {
          include: {
            document: {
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
            },
          },
        },
      },
    });

    if (!app) return sendError(res, 'Application not found', 404);

    const isUser = req.user!.role === 'USER' && app.applicantId !== req.user!.id;
    const isOfficer = req.user!.role === 'VERIFICATION_OFFICER' && app.assignedOfficerId !== req.user!.id;
    if (isUser || isOfficer) {
      return sendError(res, 'Access denied', 403);
    }

    const enrichedApp =
      app.property && !app.property.ulpin
        ? {
            ...app,
            property: {
              ...app.property,
              ulpin:
                mintUlpinFromCentroid(
                  app.property.latitude != null
                    ? Number(app.property.latitude)
                    : null,
                  app.property.longitude != null
                    ? Number(app.property.longitude)
                    : null,
                  app.property.state,
                  app.property.id
                ) || app.property.id,
            },
          }
        : app;

    return sendSuccess(res, 'Application details retrieved', enrichedApp);
  } catch (err) {
    console.error('submitApplication error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const trackApplicationStatus = async (req: AuthRequest, res: Response) => {
  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: {
        statusHistory: { orderBy: { changedAt: 'asc' } },
      },
    });

    if (!app) return sendError(res, 'Application not found', 404);

    if (req.user!.role === 'USER' && app.applicantId !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    return sendSuccess(res, 'Application status retrieved', {
      applicationId: app.id,
      applicationNumber: app.applicationNumber,
      propertyId: app.propertyId,
      currentStatus: app.status,
      history: app.statusHistory.map(
        (h: { newStatus: string; changedAt: Date; remarks: string | null }) => ({
          status: h.newStatus,
          date: h.changedAt,
          remarks: h.remarks,
        })
      ),
    });
  } catch (err) {
    console.error('submitApplication error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const resubmitApplication = async (req: AuthRequest, res: Response) => {
  const { remarks, documentIds } = req.body;

  try {
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
    });

    if (!app) return sendError(res, 'Application not found', 404);
    if (app.applicantId !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }
    if (app.status !== 'ADDITIONAL_INFO_REQUIRED') {
      return sendError(
        res,
        'Application can only be resubmitted when status is ADDITIONAL_INFO_REQUIRED',
        400
      );
    }
    if (!remarks?.trim() && (!documentIds || documentIds.length === 0)) {
      return sendError(
        res,
        'Please provide remarks or attach at least one document to resubmit',
        400
      );
    }

    const updated = await prisma.application.update({
      where: { id: app.id },
      data: {
        status: 'RESUBMITTED',
        applicantRemarks: remarks?.trim() || app.applicantRemarks,
        applicationDocuments:
          documentIds && documentIds.length > 0
            ? {
                create: documentIds.map((docId: string) => ({
                  documentId: docId,
                  attachedAt: new Date(),
                })),
              }
            : undefined,
      },
    });

    await prisma.applicationStatusHistory.create({
      data: {
        applicationId: app.id,
        changedById: req.user!.id,
        previousStatus: 'ADDITIONAL_INFO_REQUIRED',
        newStatus: 'RESUBMITTED',
        remarks: remarks?.trim() || 'Additional information submitted by applicant',
      },
    });

    if (app.assignedOfficerId) {
      await prisma.notification.create({
        data: {
          userId: app.assignedOfficerId,
          title: 'Application Resubmitted',
          message: `Applicant submitted additional info for ${app.applicationNumber}.`,
        },
      });
    }

    return sendSuccess(res, 'Application resubmitted successfully', {
      id: updated.id,
      applicationNumber: updated.applicationNumber,
      status: updated.status,
    });
  } catch (err) {
    console.error('submitApplication error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};
