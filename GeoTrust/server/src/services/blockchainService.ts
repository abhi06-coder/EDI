import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import prisma from '../config/database';

export const GENESIS_PREVIOUS_HASH = '0'.repeat(64);

export function computeSha256Hex(input: Buffer | Uint8Array | string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function canonicalJsonHash(payload: unknown): string {
  const serialize = (val: unknown): string => {
    if (val === null || val === undefined) return 'null';
    if (Array.isArray(val)) return `[${val.map(serialize).join(',')}]`;
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const keys = Object.keys(obj).sort();
      return `{${keys
        .map((k) => `${JSON.stringify(k)}:${serialize(obj[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(val);
  };
  return computeSha256Hex(serialize(payload));
}

export function computeBlockHash(params: {
  blockIndex: number;
  previousHash: string;
  timestampIso: string;
  actorRole: string;
  eventType: string;
  entityId: string;
  payloadHash: string;
}): string {
  const preimage = [
    params.blockIndex,
    params.previousHash,
    params.timestampIso,
    params.actorRole,
    params.eventType,
    params.entityId,
    params.payloadHash,
  ].join('|');
  return computeSha256Hex(preimage);
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface AppendBlockInput {
  actorId?: string | null;
  actorRole: string;
  eventType: string;
  entityType: string;
  entityId: string;
  ulpin?: string | null;
  payload: unknown;
  summary: string;
}

export async function appendLedgerBlock(
  input: AppendBlockInput,
  client: DbClient = prisma
) {
  const latest = await client.ledgerBlock.findFirst({
    orderBy: { blockIndex: 'desc' },
    select: { blockIndex: true, blockHash: true },
  });

  const blockIndex = latest ? latest.blockIndex + 1 : 1;
  const previousHash = latest ? latest.blockHash : GENESIS_PREVIOUS_HASH;
  const timestamp = new Date();
  const payloadHash = canonicalJsonHash(input.payload);
  const blockHash = computeBlockHash({
    blockIndex,
    previousHash,
    timestampIso: timestamp.toISOString(),
    actorRole: input.actorRole,
    eventType: input.eventType,
    entityId: input.entityId,
    payloadHash,
  });

  return client.ledgerBlock.create({
    data: {
      blockIndex,
      previousHash,
      timestamp,
      actorId: input.actorId || null,
      actorRole: input.actorRole,
      eventType: input.eventType,
      entityType: input.entityType,
      entityId: input.entityId,
      ulpin: input.ulpin || null,
      payloadHash,
      blockHash,
      summary: input.summary,
    },
  });
}

export type LedgerTamperType =
  | 'DATA_HASH_MISMATCH'
  | 'BROKEN_PREVIOUS_HASH_LINK'
  | 'SEQUENCE_GAP';

export interface TamperedBlockDetail {
  tamperType: LedgerTamperType;
  blockIndex: number;
  blockId: string;
  ulpin: string | null;
  surveyNumber: string | null;
  action: string;
  eventType: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  reason: string;
  expectedHash: string;
  storedHash: string;
}

export async function verifyLedgerChain() {
  const blocks = await prisma.ledgerBlock.findMany({
    orderBy: { blockIndex: 'asc' },
  });

  if (blocks.length === 0) {
    return {
      isValid: true,
      totalBlocks: 0,
      verifiedBlocks: 0,
      brokenBlockIndex: null as number | null,
      latestBlockHash: null as string | null,
      tamperedBlocks: [] as TamperedBlockDetail[],
      reason: 'Ledger has 0 blocks (ready for Genesis block).',
    };
  }

  let expectedPrevHash = GENESIS_PREVIOUS_HASH;
  const tamperedRaw: Array<TamperedBlockDetail & { rawSummary: string }> = [];
  const compromisedBlockIds = new Set<string>();

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    const expectedIndex = i + 1;
    const timestampIso = b.timestamp.toISOString();

    if (b.blockIndex !== expectedIndex) {
      compromisedBlockIds.add(b.id);
      tamperedRaw.push({
        tamperType: 'SEQUENCE_GAP',
        blockIndex: b.blockIndex,
        blockId: b.id,
        ulpin: b.ulpin || null,
        surveyNumber: null,
        action: b.eventType,
        eventType: b.eventType,
        entityType: b.entityType,
        entityId: b.entityId,
        timestamp: timestampIso,
        reason: `Sequence gap at block #${b.blockIndex} (expected sequence #${expectedIndex}).`,
        expectedHash: String(expectedIndex),
        storedHash: String(b.blockIndex),
        rawSummary: b.summary,
      });
    }

    const linkBroken = b.previousHash !== expectedPrevHash;
    if (linkBroken) {
      compromisedBlockIds.add(b.id);
      tamperedRaw.push({
        tamperType: 'BROKEN_PREVIOUS_HASH_LINK',
        blockIndex: b.blockIndex,
        blockId: b.id,
        ulpin: b.ulpin || null,
        surveyNumber: null,
        action: b.eventType,
        eventType: b.eventType,
        entityType: b.entityType,
        entityId: b.entityId,
        timestamp: timestampIso,
        reason: 'Broken chain link — previousHash does not match prior block',
        expectedHash: expectedPrevHash,
        storedHash: b.previousHash,
        rawSummary: b.summary,
      });
    }

    const recomputedWithStoredPrev = computeBlockHash({
      blockIndex: b.blockIndex,
      previousHash: b.previousHash,
      timestampIso,
      actorRole: b.actorRole,
      eventType: b.eventType,
      entityId: b.entityId,
      payloadHash: b.payloadHash,
    });

    if (!linkBroken) {
      if (recomputedWithStoredPrev !== b.blockHash) {
        compromisedBlockIds.add(b.id);
        tamperedRaw.push({
          tamperType: 'DATA_HASH_MISMATCH',
          blockIndex: b.blockIndex,
          blockId: b.id,
          ulpin: b.ulpin || null,
          surveyNumber: null,
          action: b.eventType,
          eventType: b.eventType,
          entityType: b.entityType,
          entityId: b.entityId,
          timestamp: timestampIso,
          reason:
            'Block payload modified — computed SHA-256 does not match stored hash',
          expectedHash: recomputedWithStoredPrev,
          storedHash: b.blockHash,
          rawSummary: b.summary,
        });
      }
    } else {
      // If previousHash itself was altered, also check whether the block's payload/blockHash would fail with the expected previousHash
      const recomputedWithExpectedPrev = computeBlockHash({
        blockIndex: b.blockIndex,
        previousHash: expectedPrevHash,
        timestampIso,
        actorRole: b.actorRole,
        eventType: b.eventType,
        entityId: b.entityId,
        payloadHash: b.payloadHash,
      });
      if (recomputedWithExpectedPrev !== b.blockHash) {
        compromisedBlockIds.add(b.id);
        tamperedRaw.push({
          tamperType: 'DATA_HASH_MISMATCH',
          blockIndex: b.blockIndex,
          blockId: b.id,
          ulpin: b.ulpin || null,
          surveyNumber: null,
          action: b.eventType,
          eventType: b.eventType,
          entityType: b.entityType,
          entityId: b.entityId,
          timestamp: timestampIso,
          reason:
            'Block payload modified — computed SHA-256 does not match stored hash',
          expectedHash: recomputedWithStoredPrev,
          storedHash: b.blockHash,
          rawSummary: b.summary,
        });
      }
    }

    expectedPrevHash = b.blockHash;
  }

  // Resolve surveyNumber & ulpin for all compromised blocks
  const tamperedBlocks: TamperedBlockDetail[] = [];
  if (tamperedRaw.length > 0) {
    const ulpinSet = Array.from(
      new Set(tamperedRaw.map((t) => t.ulpin).filter((u): u is string => Boolean(u)))
    );
    const entityIds = Array.from(new Set(tamperedRaw.map((t) => t.entityId)));

    const [
      propsById,
      propsByUlpin,
      appsById,
      docsById,
      permitsById,
      claimsById,
    ] = await Promise.all([
      prisma.property.findMany({
        where: { id: { in: entityIds } },
        select: { id: true, ulpin: true, surveyNumber: true },
      }),
      ulpinSet.length > 0
        ? prisma.property.findMany({
            where: { ulpin: { in: ulpinSet } },
            select: { id: true, ulpin: true, surveyNumber: true },
          })
        : Promise.resolve([]),
      prisma.application.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          property: { select: { ulpin: true, surveyNumber: true } },
        },
      }),
      prisma.document.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          property: { select: { ulpin: true, surveyNumber: true } },
        },
      }),
      prisma.buildingPermission.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          property: { select: { ulpin: true, surveyNumber: true } },
        },
      }),
      prisma.acquisitionClaim.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          property: { select: { ulpin: true, surveyNumber: true } },
        },
      }),
    ]);

    const propByIdMap = new Map(propsById.map((p) => [p.id, p]));
    const propByUlpinMap = new Map(
      propsByUlpin
        .filter((p) => Boolean(p.ulpin))
        .map((p) => [p.ulpin as string, p])
    );
    const appMap = new Map(appsById.map((a) => [a.id, a.property]));
    const docMap = new Map(docsById.map((d) => [d.id, d.property]));
    const permitMap = new Map(permitsById.map((bp) => [bp.id, bp.property]));
    const claimMap = new Map(claimsById.map((c) => [c.id, c.property]));

    for (const item of tamperedRaw) {
      let linked: { ulpin: string | null; surveyNumber: string } | null | undefined =
        null;

      if (item.entityType === 'PROPERTY') {
        linked = propByIdMap.get(item.entityId);
      } else if (item.entityType === 'APPLICATION') {
        linked = appMap.get(item.entityId) || propByIdMap.get(item.entityId);
      } else if (item.entityType === 'DOCUMENT') {
        linked = docMap.get(item.entityId);
      } else if (item.entityType === 'BUILDING_PERMISSION') {
        linked = permitMap.get(item.entityId);
      } else if (item.entityType === 'ACQUISITION_CLAIM') {
        linked = claimMap.get(item.entityId);
      }

      if (!linked && item.ulpin) {
        linked = propByUlpinMap.get(item.ulpin);
      }
      if (!linked) {
        linked = propByIdMap.get(item.entityId);
      }

      let surveyNumber = linked?.surveyNumber || null;
      if (!surveyNumber && item.rawSummary) {
        const match = item.rawSummary.match(/Survey\s+([A-Za-z0-9/.\-_]+)/i);
        if (match?.[1]) {
          surveyNumber = match[1].replace(/[),.;:]+$/, '');
        }
      }

      const { rawSummary: _ignored, ...cleanItem } = item;
      tamperedBlocks.push({
        ...cleanItem,
        ulpin: item.ulpin || linked?.ulpin || null,
        surveyNumber,
      });
    }
  }

  const verifiedCount = Math.max(0, blocks.length - compromisedBlockIds.size);
  const firstBroken = tamperedBlocks[0]?.blockIndex ?? null;

  return {
    isValid: tamperedBlocks.length === 0,
    totalBlocks: blocks.length,
    verifiedBlocks: verifiedCount,
    brokenBlockIndex: firstBroken,
    latestBlockHash: blocks[blocks.length - 1].blockHash,
    tamperedBlocks,
    reason:
      tamperedBlocks.length === 0
        ? `All ${blocks.length} permissioned blocks cryptographically verified from Genesis.`
        : `Tampering detected across ${compromisedBlockIds.size} block(s) (${tamperedBlocks.length} integrity violation(s)), starting at Block #${firstBroken}.`,
  };
}
