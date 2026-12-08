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
      reason: 'Ledger has 0 blocks (ready for Genesis block).',
    };
  }

  let expectedPrevHash = GENESIS_PREVIOUS_HASH;

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    const expectedIndex = i + 1;

    if (b.blockIndex !== expectedIndex) {
      return {
        isValid: false,
        totalBlocks: blocks.length,
        verifiedBlocks: i,
        brokenBlockIndex: b.blockIndex,
        latestBlockHash: blocks[blocks.length - 1].blockHash,
        reason: `Sequence gap at blockIndex=${b.blockIndex} (expected #${expectedIndex}).`,
      };
    }

    if (b.previousHash !== expectedPrevHash) {
      return {
        isValid: false,
        totalBlocks: blocks.length,
        verifiedBlocks: i,
        brokenBlockIndex: b.blockIndex,
        latestBlockHash: blocks[blocks.length - 1].blockHash,
        reason: `Previous hash mismatch at block #${b.blockIndex}.`,
      };
    }

    const recomputed = computeBlockHash({
      blockIndex: b.blockIndex,
      previousHash: b.previousHash,
      timestampIso: b.timestamp.toISOString(),
      actorRole: b.actorRole,
      eventType: b.eventType,
      entityId: b.entityId,
      payloadHash: b.payloadHash,
    });

    if (recomputed !== b.blockHash) {
      return {
        isValid: false,
        totalBlocks: blocks.length,
        verifiedBlocks: i,
        brokenBlockIndex: b.blockIndex,
        latestBlockHash: blocks[blocks.length - 1].blockHash,
        reason: `Tampered block payload or hash detected at block #${b.blockIndex}.`,
      };
    }

    expectedPrevHash = b.blockHash;
  }

  return {
    isValid: true,
    totalBlocks: blocks.length,
    verifiedBlocks: blocks.length,
    brokenBlockIndex: null as number | null,
    latestBlockHash: blocks[blocks.length - 1].blockHash,
    reason: `All ${blocks.length} permissioned blocks cryptographically verified from Genesis.`,
  };
}
