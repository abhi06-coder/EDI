import { Request, Response, Router } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { verifyLedgerChain } from '../services/blockchainService';
import { sendError, sendSuccess } from '../utils/response';

const router = Router();

// Strictly restricted to VERIFICATION_OFFICER and ADMIN roles (403 Forbidden for Citizens)
router.use(authenticate, authorize('VERIFICATION_OFFICER', 'ADMIN'));

router.get('/', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(String(req.query.limit || '25'), 10) || 25)
    );
    const skip = (page - 1) * limit;

    const where =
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
        : {};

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

router.get('/verify', async (_req: Request, res: Response) => {
  try {
    const verification = await verifyLedgerChain();
    return sendSuccess(res, verification.reason, verification);
  } catch (err) {
    console.error('verifyLedgerChain error:', err);
    return sendError(res, 'Failed to verify blockchain ledger', 500);
  }
});

export default router;
