import { Response } from 'express';
import { validationResult } from 'express-validator';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

export const addProperty = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 'Validation failed', 400, errors.array());
  }

  try {
    const { surveyNumber, propertyType, area, areaUnit, address, village, taluka, district, state, pincode, latitude, longitude } = req.body;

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
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        createdById: req.user!.id,
        ownerId: req.user!.id,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'CREATE',
        entityType: 'PROPERTY',
        entityId: property.id,
      },
    });

    return sendSuccess(res, 'Property added successfully', property, 201);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const getProperties = async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const skip = (page - 1) * limit;

  try {
    // ADMIN sees all; USER only sees own properties
    const where = req.user!.role === 'ADMIN' ? {} : { ownerId: req.user!.id };

    const [properties, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.property.count({ where }),
    ]);

    return sendSuccess(res, 'Properties retrieved successfully', properties);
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

    return sendSuccess(res, 'Property details retrieved', property);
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
    const property = await prisma.property.findUnique({ where: { id: req.params.id } });
    if (!property) return sendError(res, 'Property not found', 404);

    if (req.user!.role !== 'ADMIN' && property.ownerId !== req.user!.id) {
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
