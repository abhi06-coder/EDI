import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

export const uploadDocument = async (req: AuthRequest, res: Response) => {
  if (!req.file) {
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
        storagePath: req.file.path,
        mimeType: req.file.mimetype,
        fileSize: BigInt(req.file.size),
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
  } catch {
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
  } catch {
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
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};
