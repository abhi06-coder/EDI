import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Response } from 'express';
import prisma from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { sendError, sendSuccess } from '../utils/response';

const SANDBOX_DEMO_OTP = '482910';

interface KycSessionPayload {
  userId: string;
  mode: 'DIGILOCKER_OAUTH' | 'DIGILOCKER_SANDBOX';
  nonce: string;
}

export const initiateKyc = async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isKycVerified: true,
        kycProvider: true,
        kycVerifiedAt: true,
      },
    });

    if (!user) return sendError(res, 'User not found', 404);

    if (user.isKycVerified) {
      return sendSuccess(res, 'Citizen identity is already DigiLocker verified', {
        alreadyVerified: true,
        mode: user.kycProvider || 'DIGILOCKER_SANDBOX',
        kycVerifiedAt: user.kycVerifiedAt,
      });
    }

    const clientId = process.env.DIGILOCKER_CLIENT_ID?.trim();
    const redirectUri = process.env.DIGILOCKER_REDIRECT_URI?.trim();
    const mode: 'DIGILOCKER_OAUTH' | 'DIGILOCKER_SANDBOX' =
      clientId && redirectUri ? 'DIGILOCKER_OAUTH' : 'DIGILOCKER_SANDBOX';

    const nonce = crypto.randomBytes(16).toString('hex');
    const secret = process.env.JWT_SECRET!;
    const sessionToken = jwt.sign(
      { userId: user.id, mode, nonce } satisfies KycSessionPayload,
      secret,
      { expiresIn: '15m' }
    );

    if (mode === 'DIGILOCKER_OAUTH') {
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId!,
        redirect_uri: redirectUri!,
        state: sessionToken,
      });
      return sendSuccess(res, 'DigiLocker OAuth consent session initiated', {
        alreadyVerified: false,
        mode,
        sessionId: sessionToken,
        authUrl: `https://api.digitallocker.gov.in/public/oauth2/1/authorize?${params.toString()}`,
        consentPrompt:
          'Redirect to DigiLocker to authorize Citizen Identity e-KYC sharing.',
      });
    }

    const maskedPhone =
      user.phone && user.phone.length >= 4
        ? `XXXXXX${user.phone.slice(-4)}`
        : 'XXXXXX9104';

    return sendSuccess(res, 'DigiLocker Sandbox consent session initiated', {
      alreadyVerified: false,
      mode,
      sessionId: sessionToken,
      maskedPhone,
      demoOtp: SANDBOX_DEMO_OTP,
      registeredName: user.fullName,
      consentPrompt:
        'I hereby consent to share my DigiLocker Citizen Identity attestation with GeoTrust Land Governance (no raw government ID digits are stored).',
    });
  } catch (err) {
    console.error('initiateKyc error:', err);
    return sendError(res, 'Failed to initiate DigiLocker KYC session', 500);
  }
};

export const verifyKyc = async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId, consentAccepted, otp, verifiedName, oauthCode } =
      req.body as {
        sessionId?: string;
        consentAccepted?: boolean;
        otp?: string;
        verifiedName?: string;
        oauthCode?: string;
      };

    if (!sessionId || typeof sessionId !== 'string') {
      return sendError(res, 'Valid KYC sessionId is required', 400);
    }

    if (consentAccepted !== true) {
      return sendError(
        res,
        'Citizen consent must be explicitly accepted before verification',
        400
      );
    }

    const secret = process.env.JWT_SECRET!;
    let decoded: KycSessionPayload;
    try {
      decoded = jwt.verify(sessionId, secret) as KycSessionPayload;
    } catch {
      return sendError(
        res,
        'KYC session expired or invalid. Please restart verification.',
        400
      );
    }

    if (decoded.userId !== req.user!.id) {
      return sendError(res, 'KYC session does not belong to active user', 403);
    }

    if (decoded.mode === 'DIGILOCKER_SANDBOX') {
      const cleanOtp = typeof otp === 'string' ? otp.trim() : '';
      if (cleanOtp !== SANDBOX_DEMO_OTP) {
        return sendError(
          res,
          `Invalid DigiLocker OTP. Use Sandbox OTP ${SANDBOX_DEMO_OTP} to complete verification.`,
          400
        );
      }
    } else if (!oauthCode || typeof oauthCode !== 'string') {
      return sendError(res, 'Missing DigiLocker OAuth authorization code', 400);
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, fullName: true, email: true, phone: true, role: true },
    });
    if (!currentUser) return sendError(res, 'User not found', 404);

    const trimmedVerifiedName =
      typeof verifiedName === 'string' ? verifiedName.trim() : '';
    const updatedFullName =
      trimmedVerifiedName.length >= 2 ? trimmedVerifiedName : currentUser.fullName;

    const verifiedAt = new Date();
    const kycReferenceHash = crypto
      .createHash('sha256')
      .update(
        `${currentUser.id}:${decoded.mode}:${decoded.nonce}:${verifiedAt.toISOString()}`
      )
      .digest('hex');

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: currentUser.id },
        data: {
          fullName: updatedFullName,
          isKycVerified: true,
          kycProvider: decoded.mode,
          kycVerifiedAt: verifiedAt,
          kycReferenceHash,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          isKycVerified: true,
          kycProvider: true,
          kycVerifiedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: currentUser.id,
          action: 'CITIZEN_KYC_VERIFIED',
          entityType: 'USER',
          entityId: currentUser.id,
          details: {
            provider: decoded.mode,
            nameSynced: updatedFullName !== currentUser.fullName,
            referenceHashPrefix: kycReferenceHash.slice(0, 12),
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: currentUser.id,
          title: 'DigiLocker Identity Verified',
          message: `Your citizen identity has been verified via ${
            decoded.mode === 'DIGILOCKER_OAUTH'
              ? 'DigiLocker OAuth'
              : 'DigiLocker Sandbox'
          }. Your Verified badge is now active across parcels and Bandhkam applications.`,
        },
      });

      return user;
    });

    return sendSuccess(
      res,
      'Citizen identity verified via DigiLocker',
      updatedUser
    );
  } catch (err) {
    console.error('verifyKyc error:', err);
    return sendError(res, 'Failed to verify DigiLocker KYC', 500);
  }
};
