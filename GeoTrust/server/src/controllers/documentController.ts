import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';
import {
  appendLedgerBlock,
  computeSha256Hex,
} from '../services/blockchainService';

export const uploadDocument = async (req: AuthRequest, res: Response) => {
  if (!req.file || !req.file.buffer) {
    return sendError(res, 'No file uploaded or file type/size is invalid', 400);
  }

  const { propertyId, documentType, customLabel, note } = req.body;

  try {
    const fileSha256 = computeSha256Hex(req.file.buffer);
    const trimmedLabel =
      typeof customLabel === 'string' && customLabel.trim()
        ? customLabel.trim().slice(0, 160)
        : null;
    const trimmedNote =
      typeof note === 'string' && note.trim() ? note.trim() : null;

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
        fileSha256,
        customLabel: trimmedLabel,
        note: trimmedNote,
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
        fileSha256: document.fileSha256,
        customLabel: document.customLabel,
        note: document.note,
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
      fileSha256: doc.fileSha256,
      customLabel: doc.customLabel,
      note: doc.note,
      reviewStatus: doc.reviewStatus,
      reviewRemarks: doc.reviewRemarks,
      mimeType: doc.mimeType,
      uploadedAt: doc.uploadedAt,
    });
  } catch (err) {
    console.error('getDocumentById error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

function buildFallbackPdfBuffer(meta: {
  fileName: string;
  documentType: string;
  surveyNumber?: string | null;
  reviewStatus: string;
  uploadedAt: Date;
}): Buffer {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = [
    'GeoTrust Digital Land Governance - Official Document Record',
    `File Name: ${meta.fileName}`,
    `Document Type: ${meta.documentType}`,
    `Survey / Plot No.: ${meta.surveyNumber || 'Unlinked'}`,
    `Review Status: ${meta.reviewStatus}`,
    `Recorded At: ${meta.uploadedAt.toISOString()}`,
    'Generated fallback PDF preview for verified metadata record.',
  ];

  const streamOps = [
    'BT',
    '/F1 12 Tf',
    '50 740 Td',
    ...lines.map((line, idx) =>
      idx === 0 ? `(${esc(line)}) Tj` : `0 -24 Td (${esc(line)}) Tj`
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

export const viewDocumentFile = async (req: AuthRequest, res: Response) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: {
        property: { select: { ownerId: true, surveyNumber: true } },
      },
    });

    if (!doc) return sendError(res, 'Document not found', 404);

    const isPrivileged =
      req.user!.role === 'VERIFICATION_OFFICER' || req.user!.role === 'ADMIN';
    const isUploader = doc.uploadedById === req.user!.id;
    const isPropertyOwner = doc.property?.ownerId === req.user!.id;

    if (!isPrivileged && !isUploader && !isPropertyOwner) {
      return sendError(res, 'Access denied', 403);
    }

    const encodedFileName = encodeURIComponent(doc.fileName);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`
    );
    res.setHeader('Cache-Control', 'private, max-age=300');

    if (doc.fileData && doc.fileData.length > 0) {
      res.setHeader('Content-Type', doc.mimeType || 'application/pdf');
      return res.send(Buffer.from(doc.fileData));
    }

    if (doc.storagePath && doc.storagePath !== 'postgres') {
      const filePath = path.resolve(doc.storagePath);
      if (fs.existsSync(filePath)) {
        res.setHeader('Content-Type', doc.mimeType || 'application/pdf');
        return res.sendFile(filePath);
      }
    }

    // Dynamic valid minimal PDF fallback if fileData is missing/empty
    const fallbackPdf = buildFallbackPdfBuffer({
      fileName: doc.fileName,
      documentType: doc.documentType,
      surveyNumber: doc.property?.surveyNumber,
      reviewStatus: doc.reviewStatus,
      uploadedAt: doc.uploadedAt,
    });
    res.setHeader('Content-Type', 'application/pdf');
    return res.send(fallbackPdf);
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

export const reviewDocument = async (req: AuthRequest, res: Response) => {
  try {
    const { reviewStatus, reviewRemarks } = req.body;
    const validStatuses = ['ACCEPTED', 'REJECTED', 'UNDER_REVIEW'];

    if (!validStatuses.includes(reviewStatus)) {
      return sendError(
        res,
        `Invalid reviewStatus. Allowed: ${validStatuses.join(', ')}`,
        400
      );
    }

    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        fileName: true,
        uploadedById: true,
        fileSha256: true,
        property: { select: { id: true, ulpin: true, surveyNumber: true } },
      },
    });
    if (!doc) return sendError(res, 'Document not found', 404);

    const remarksText =
      typeof reviewRemarks === 'string' && reviewRemarks.trim().length > 0
        ? reviewRemarks.trim()
        : null;

    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: {
        reviewStatus,
        reviewRemarks: remarksText,
      },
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
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'REVIEW_DOCUMENT',
        entityType: 'DOCUMENT',
        entityId: doc.id,
        details: {
          fileName: doc.fileName,
          reviewStatus,
          reviewRemarks: remarksText,
        },
      },
    });

    if (reviewStatus === 'ACCEPTED') {
      await appendLedgerBlock({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        eventType: 'DOCUMENT_ACCEPTED',
        entityType: 'DOCUMENT',
        entityId: doc.id,
        ulpin: doc.property?.ulpin || null,
        payload: {
          documentId: doc.id,
          fileName: doc.fileName,
          fileSha256: doc.fileSha256 || null,
          surveyNumber: doc.property?.surveyNumber || null,
          reviewedBy: req.user!.id,
        },
        summary: `Document "${doc.fileName}" accepted (${doc.fileSha256 ? `SHA256 ${doc.fileSha256.slice(0, 12)}...` : 'metadata verified'})`,
      });
    }

    return sendSuccess(res, `Document marked as ${reviewStatus}`, updated);
  } catch (err) {
    console.error('reviewDocument error:', err);
    return sendError(res, 'Internal server error', 500);
  }
};

export const verifyDocumentIntegrity = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        fileName: true,
        uploadedById: true,
        fileData: true,
        fileSha256: true,
        reviewStatus: true,
        uploadedAt: true,
      },
    });
    if (!doc) return sendError(res, 'Document not found', 404);

    if (req.user!.role === 'USER' && doc.uploadedById !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    const hasBytes = Boolean(doc.fileData && doc.fileData.length > 0);
    const liveSha256 = hasBytes
      ? computeSha256Hex(Buffer.from(doc.fileData!))
      : null;

    let integrityStatus: 'MATCH' | 'TAMPERED' | 'UNHASHED_LEGACY' =
      'UNHASHED_LEGACY';

    if (doc.fileSha256 && liveSha256) {
      integrityStatus = doc.fileSha256 === liveSha256 ? 'MATCH' : 'TAMPERED';
    } else if (!doc.fileSha256 && liveSha256) {
      integrityStatus = 'UNHASHED_LEGACY';
    }

    return sendSuccess(res, 'Document SHA-256 integrity verified', {
      documentId: doc.id,
      fileName: doc.fileName,
      storedSha256: doc.fileSha256 || null,
      liveSha256,
      integrityStatus,
      verifiedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('verifyDocumentIntegrity error:', err);
    return sendError(res, 'Failed to verify document integrity', 500);
  }
};
