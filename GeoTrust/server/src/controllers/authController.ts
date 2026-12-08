import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import prisma from '../config/database';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';

export const register = async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 'Validation failed', 400, errors.array());
  }

  const { fullName, email, password, phone, role, assignedRegion } = req.body;

  try {
    if (role === 'ADMIN') {
      return sendError(
        res,
        'Administrator accounts cannot be self-registered.',
        403
      );
    }

    const assignedRole =
      role === 'VERIFICATION_OFFICER' ? 'VERIFICATION_OFFICER' : 'USER';

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return sendError(res, 'Email already registered', 409);
    }

    // Hash password with cost factor 12
    const passwordHash = await bcrypt.hash(password, 12);
    const regionVal =
      assignedRole === 'VERIFICATION_OFFICER' &&
      typeof assignedRegion === 'string' &&
      assignedRegion.trim().length > 0
        ? assignedRegion.trim()
        : null;

    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        passwordHash,
        phone,
        role: assignedRole,
        assignedRegion: regionVal,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        assignedRegion: true,
      },
    });

    return sendSuccess(res, 'Registration successful', user, 201);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const login = async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 'Validation failed', 400, errors.array());
  }

  const { email, password } = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { email } });

    // Avoid exposing whether email exists
    if (!user || !user.isActive) {
      return sendError(res, 'Invalid email or password', 401);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return sendError(res, 'Invalid email or password', 401);
    }

    const secret = process.env.JWT_SECRET!;
    const token = jwt.sign({ userId: user.id }, secret, { expiresIn: '7d' });

    return sendSuccess(res, 'Login successful', {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isKycVerified: user.isKycVerified,
        kycProvider: user.kycProvider,
        kycVerifiedAt: user.kycVerifiedAt,
        assignedRegion: user.assignedRegion,
      },
      accessToken: token,
    });
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const logout = async (_req: Request, res: Response) => {
  // Client should clear the token. With stateless JWTs, invalidation happens client-side.
  return sendSuccess(res, 'Logout successful');
};

export const getMe = async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        isKycVerified: true,
        kycProvider: true,
        kycVerifiedAt: true,
        assignedRegion: true,
        createdAt: true,
      },
    });
    return sendSuccess(res, 'User details retrieved', user);
  } catch {
    return sendError(res, 'Internal server error', 500);
  }
};

export const updateMyProfile = async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, phone, assignedRegion } = req.body as {
      fullName?: string;
      phone?: string | null;
      assignedRegion?: string | null;
    };

    const data: Record<string, unknown> = {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) {
      data.fullName = fullName.trim();
    }
    if (phone !== undefined) {
      data.phone =
        typeof phone === 'string' && phone.trim().length > 0
          ? phone.trim()
          : null;
    }
    if (
      assignedRegion !== undefined &&
      (req.user!.role === 'VERIFICATION_OFFICER' || req.user!.role === 'ADMIN')
    ) {
      data.assignedRegion =
        typeof assignedRegion === 'string' && assignedRegion.trim().length > 0
          ? assignedRegion.trim()
          : null;
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        isKycVerified: true,
        kycProvider: true,
        kycVerifiedAt: true,
        assignedRegion: true,
        createdAt: true,
      },
    });

    return sendSuccess(res, 'Profile updated successfully', updated);
  } catch (err) {
    console.error('updateMyProfile error:', err);
    return sendError(res, 'Failed to update profile', 500);
  }
};
