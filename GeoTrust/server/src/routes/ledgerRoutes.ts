import { Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../config/database';
import { verifyLedgerChain } from '../services/blockchainService';
import { sendError, sendSuccess } from '../utils/response';

const router = Router();

interface OptionalLedgerUser {
  id: string;
  role: string;
}

async function resolveOptionalLedgerUser(
  req: Request
): Promise<OptionalLedgerUser | null> {
  try {
    const authHeader = req.headers.authorization;
    const secret = process.env.JWT_SECRET;
    if (!authHeader || !authHeader.startsWith('Bearer ') || !secret) {
      return null;
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, secret) as { userId?: string };
    if (!decoded?.userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, role: true },
    });
    return user || null;
  } catch {
    return null;
  }
}

async function getCitizenOwnedScope(userId: string): Promise<{
  entityIds: Set<string>;
  ulpins: Set<string>;
}> {
  const [properties, applications, documents, permits, claims] = await Promise.all([
    prisma.property.findMany({
      where: { OR: [{ ownerId: userId }, { createdById: userId }] },
      select: { id: true, ulpin: true },
    }),
    prisma.application.findMany({
      where: { applicantId: userId },
      select: { id: true },
    }),
    prisma.document.findMany({
      where: { uploadedById: userId },
      select: { id: true },
    }),
    prisma.buildingPermission.findMany({
      where: { applicantId: userId },
      select: { id: true },
    }),
    prisma.acquisitionClaim.findMany({
      where: { ownerId: userId },
      select: { id: true },
    }),
  ]);

  const entityIds = new Set<string>();
  const ulpins = new Set<string>();

  for (const p of properties) {
    entityIds.add(p.id);
    if (p.ulpin) ulpins.add(p.ulpin);
  }
  for (const a of applications) entityIds.add(a.id);
  for (const d of documents) entityIds.add(d.id);
  for (const bp of permits) entityIds.add(bp.id);
  for (const c of claims) entityIds.add(c.id);

  return { entityIds, ulpins };
}

// Role-aware Blockchain Ledger Explorer:
// Citizens see history rows scoped to their own parcels/applications;
// Officers & Admins see the full global ledger history.
router.get('/', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(String(req.query.limit || '25'), 10) || 25)
    );
    const skip = (page - 1) * limit;

    const currentUser = await resolveOptionalLedgerUser(req);

    const searchClause =
      q.length > 0
        ? {
            OR: [
              { ulpin: { contains: q, mode: 'insensitive' as const } },
              { entityId: { contains: q, mode: 'insensitive' as const } },
              { eventType: { contains: q, mode: 'insensitive' as const } },
              { blockHash: { contains: q, mode: 'insensitive' as const } },
              { summary: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : null;

    let citizenScopeClause: Record<string, unknown> | null = null;
    if (currentUser?.role === 'USER') {
      const { entityIds, ulpins } = await getCitizenOwnedScope(currentUser.id);
      citizenScopeClause = {
        OR: [
          { actorId: currentUser.id },
          ...(entityIds.size > 0
            ? [{ entityId: { in: Array.from(entityIds) } }]
            : []),
          ...(ulpins.size > 0
            ? [{ ulpin: { in: Array.from(ulpins) } }]
            : []),
        ],
      };
    }

    const andConditions = [
      ...(searchClause ? [searchClause] : []),
      ...(citizenScopeClause ? [citizenScopeClause] : []),
    ];
    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [blocks, total] = await Promise.all([
      prisma.ledgerBlock.findMany({
        where,
        orderBy: { blockIndex: 'desc' },
        skip,
        take: limit,
      }),
      prisma.ledgerBlock.count({ where }),
    ]);

    return sendSuccess(res, 'Blockchain ledger blocks retrieved', {
      blocks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('getLedgerBlocks error:', err);
    return sendError(res, 'Failed to retrieve ledger blocks', 500);
  }
});

// Full-Chain Integrity Verification ALWAYS audits the unfiltered global LedgerBlock sequence.
// For Citizen callers, third-party identifiers in tamperedBlocks are redacted while preserving Block #, Event Type, and Failure Reason.
router.get('/verify', async (req: Request, res: Response) => {
  try {
    const currentUser = await resolveOptionalLedgerUser(req);
    const verification = await verifyLedgerChain();

    if (
      currentUser?.role === 'USER' &&
      !verification.isValid &&
      Array.isArray(verification.tamperedBlocks) &&
      verification.tamperedBlocks.length > 0
    ) {
      const { entityIds, ulpins } = await getCitizenOwnedScope(currentUser.id);
      const redactedTampered = verification.tamperedBlocks.map((tb) => {
        const isOwn =
          entityIds.has(tb.entityId) ||
          Boolean(tb.ulpin && ulpins.has(tb.ulpin));
        if (isOwn) return tb;
        return {
          ...tb,
          ulpin: null,
          surveyNumber: null,
          entityId: 'REDACTED',
        };
      });
      return sendSuccess(res, verification.reason, {
        ...verification,
        tamperedBlocks: redactedTampered,
      });
    }

    return sendSuccess(res, verification.reason, verification);
  } catch (err) {
    console.error('verifyLedgerChain error:', err);
    return sendError(res, 'Failed to verify blockchain ledger', 500);
  }
});

export default router;
