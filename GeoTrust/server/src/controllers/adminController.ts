import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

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
