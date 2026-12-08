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

  const { email, password, expectedRole } = req.body as {
    email: string;
    password: string;
    expectedRole?: 'USER' | 'VERIFICATION_OFFICER' | 'ADMIN';
  };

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

    if (
      expectedRole &&
      ['USER', 'VERIFICATION_OFFICER', 'ADMIN'].includes(expectedRole) &&
      user.role !== expectedRole
    ) {
      const roleLabels: Record<string, string> = {
        USER: 'Citizen',
        VERIFICATION_OFFICER: 'Verification Officer',
        ADMIN: 'Admin',
      };
      const actualLabel = roleLabels[user.role] || user.role;
      return sendError(
        res,
        `Portal mismatch: This account is registered as ${actualLabel}. Please switch the role selector above to ${actualLabel} to sign in.`,
        403
      );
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
        designation: user.designation,
        employeeBadgeId: user.employeeBadgeId,
        officeAddress: user.officeAddress,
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
        designation: true,
        employeeBadgeId: true,
        officeAddress: true,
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
    const {
      fullName,
      phone,
      assignedRegion,
      designation,
      employeeBadgeId,
      officeAddress,
    } = req.body as {
      fullName?: string;
      phone?: string | null;
      assignedRegion?: string | null;
      designation?: string | null;
      employeeBadgeId?: string | null;
      officeAddress?: string | null;
    };

    const data: Record<string, unknown> = {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) {
      data.fullName = fullName.trim();
    }
    if (phone !== undefined) {
      const trimmedPhone = typeof phone === 'string' ? phone.trim() : '';
      if (trimmedPhone && !/^\+?[0-9\s\-()]{7,15}$/.test(trimmedPhone)) {
        return sendError(res, 'Invalid phone number format', 400);
      }
      data.phone = trimmedPhone || null;
    }
    if (req.user!.role === 'VERIFICATION_OFFICER' || req.user!.role === 'ADMIN') {
      if (assignedRegion !== undefined) {
        data.assignedRegion =
          typeof assignedRegion === 'string' && assignedRegion.trim().length > 0
            ? assignedRegion.trim()
            : null;
      }
      if (designation !== undefined) {
        data.designation =
          typeof designation === 'string' && designation.trim().length > 0
            ? designation.trim()
            : null;
      }
      if (employeeBadgeId !== undefined) {
        data.employeeBadgeId =
          typeof employeeBadgeId === 'string' && employeeBadgeId.trim().length > 0
            ? employeeBadgeId.trim()
            : null;
      }
      if (officeAddress !== undefined) {
        data.officeAddress =
          typeof officeAddress === 'string' && officeAddress.trim().length > 0
            ? officeAddress.trim()
            : null;
      }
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
        designation: true,
        employeeBadgeId: true,
        officeAddress: true,
        createdAt: true,
      },
    });

    return sendSuccess(res, 'Profile updated successfully', updated);
  } catch (err) {
    console.error('updateMyProfile error:', err);
    return sendError(res, 'Failed to update profile', 500);
  }
};
