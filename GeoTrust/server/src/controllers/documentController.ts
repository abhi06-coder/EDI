import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

export const uploadDocument = async (req: AuthRequest, res: Response) => {
  if (!req.file || !req.file.buffer) {
    return sendError(res, 'No file uploaded or file type/size is invalid', 400);
  }

  const { propertyId, documentType } = req.body;

  try {
    const document = await prisma.document.create({
      data: {
        propertyId: propertyId || null,
        uploadedById: req.user!.id,
        documentType: documentType || 'OTHER',
        fileName: req.file.originalname,
        storagePath: 'postgres',
        mimeType: req.file.mimetype,
        fileSize: BigInt(req.file.size),
        fileData: req.file.buffer,
        reviewStatus: 'PENDING',
      },
    });

    return sendSuccess(
      res,
      'Document uploaded successfully',
      {
        id: document.id,
        fileName: document.fileName,
        documentType: document.documentType,
        reviewStatus: document.reviewStatus,
        uploadedAt: document.uploadedAt,
      },
      201
    );
  } catch (err) {
    console.error('uploadDocument error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const getDocumentById = async (req: AuthRequest, res: Response) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) return sendError(res, 'Document not found', 404);

    // USER can only access their own documents
    if (req.user!.role === 'USER' && doc.uploadedById !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    // Never expose storagePath to clients
    return sendSuccess(res, 'Document details retrieved', {
      id: doc.id,
      fileName: doc.fileName,
      documentType: doc.documentType,
      reviewStatus: doc.reviewStatus,
      mimeType: doc.mimeType,
      uploadedAt: doc.uploadedAt,
    });
  } catch (err) {
    console.error('getDocumentById error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const viewDocumentFile = async (req: AuthRequest, res: Response) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: {
        applicationDocuments: {
          include: {
            application: { select: { assignedOfficerId: true } },
          },
        },
      },
    });

    if (!doc) return sendError(res, 'Document not found', 404);

    const isOwner = doc.uploadedById === req.user!.id;
    const isAssignedOfficer =
      req.user!.role === 'VERIFICATION_OFFICER' &&
      doc.applicationDocuments.some(
        (ad: { application: { assignedOfficerId: string | null } }) =>
          ad.application.assignedOfficerId === req.user!.id
      );
    const isAdmin = req.user!.role === 'ADMIN';

    if (!isOwner && !isAssignedOfficer && !isAdmin) {
      return sendError(res, 'Access denied', 403);
    }

    const encodedFileName = encodeURIComponent(doc.fileName);
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`
    );
    res.setHeader('Cache-Control', 'private, max-age=300');

    if (doc.fileData) {
      return res.send(Buffer.from(doc.fileData));
    }

    if (!doc.storagePath || doc.storagePath === 'postgres') {
      return sendError(res, 'Document file not found', 404);
    }

    const filePath = path.resolve(doc.storagePath);
    if (!fs.existsSync(filePath)) {
      return sendError(res, 'Document file not found', 404);
    }

    return res.sendFile(filePath);
  } catch (err) {
    console.error('viewDocumentFile error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const deleteDocument = async (req: AuthRequest, res: Response) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) return sendError(res, 'Document not found', 404);

    if (req.user!.role === 'USER' && doc.uploadedById !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    await prisma.document.delete({ where: { id: req.params.id } });
    return sendSuccess(res, 'Document deleted successfully');
  } catch (err) {
    console.error('deleteDocument error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};
