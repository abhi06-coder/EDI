import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

export const getNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return sendSuccess(res, 'Notifications retrieved successfully', notifications);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const markAsRead = async (req: AuthRequest, res: Response) => {
  try {
    const notif = await prisma.notification.findUnique({
      where: { id: req.params.id },
    });

    if (!notif) return sendError(res, 'Notification not found', 404);

    // Ensure user owns the notification
    if (notif.userId !== req.user!.id) {
      return sendError(res, 'Access denied', 403);
    }

    await prisma.notification.update({
      where: { id: req.params.id },
      data: { isRead: true },
    });

    return sendSuccess(res, 'Notification marked as read');
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const markAllAsRead = async (req: AuthRequest, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });

    return sendSuccess(res, 'All notifications marked as read');
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};
