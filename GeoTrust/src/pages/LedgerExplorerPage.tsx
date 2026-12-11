import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ledgerService } from '../services/ledgerService';
import { useAuth } from '../context/AuthContext';
import {
  LedgerBlock,
  LedgerChainVerification,
  TamperedBlockDetail,
} from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const LedgerExplorerPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQ);
  const [blocks, setBlocks] = useState<LedgerBlock[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBlocks, setTotalBlocks] = useState(0);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] =
    useState<LedgerChainVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBlocks = useCallback(async (searchText: string, pageNum: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await ledgerService.getBlocks({
        q: searchText.trim() || undefined,
        page: pageNum,
        limit: 20,
      });
      if (res.success && res.data) {
        setBlocks(Array.isArray(res.data.blocks) ? res.data.blocks : []);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalBlocks(res.data.pagination?.total || 0);
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Failed to load permissioned blockchain ledger.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBlocks(initialQ, 1);
  }, [initialQ, loadBlocks]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchParams(query.trim() ? { q: query.trim() } : {});
    loadBlocks(query, 1);
  };

  const handleVerifyChain = async () => {
    setVerifying(true);
    setError(null);
    try {
      const res = await ledgerService.verifyChain();
      if (res.success && res.data) {
        setVerification(res.data);
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Failed to run full cryptographic chain verification.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const tamperedByBlockId = useMemo(() => {
    const map = new Map<string, TamperedBlockDetail[]>();
    if (verification?.tamperedBlocks) {
      for (const item of verification.tamperedBlocks) {
        const list = map.get(item.blockId) || [];
        list.push(item);
        map.set(item.blockId, list);
      }
    }
    return map;
  }, [verification]);

  const tamperedByBlockIndex = useMemo(() => {
    const map = new Map<number, TamperedBlockDetail[]>();
    if (verification?.tamperedBlocks) {
      for (const item of verification.tamperedBlocks) {
        const list = map.get(item.blockIndex) || [];
        list.push(item);
        map.set(item.blockIndex, list);
      }
    }
    return map;
  }, [verification]);

  return (
    <div className="max-w-7xl mx-auto w-full flex flex-col gap-gutter-lg">
      {/* Header Banner */}
      <section className="rounded-2xl bg-forest-slate text-on-forest-slate p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-mint-emerald/20 border border-luminous-mint/40 font-label text-xs text-luminous-mint">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              link
            </span>
            <span>Permissioned SHA-256 Hash-Chain Ledger</span>
          </div>
          {user?.role === 'ADMIN' && (
            <Link
              to="/verify-land"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 font-label text-xs text-white"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                travel_explore
              </span>
              <span>Title &amp; ULPIN Registry</span>
            </Link>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
          <div>
            <h1 className="font-display text-headline-lg text-white">
              Blockchain Land Governance Ledger
            </h1>
            <p className="font-body text-body-md text-white/80 max-w-2xl mt-1">
              Tamper-evident sequential blocks anchoring Property Registrations, Document SHA-256 hashes, Verification Approvals, Encumbrance Locks, CC/OC Sanctions, and RFCTLARR Awards.
            </p>
          </div>

          <button
            type="button"
            disabled={verifying}
            onClick={handleVerifyChain}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-label-lg font-semibold shadow-md hover:opacity-95 disabled:opacity-50 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              verified_user
            </span>
            <span>
              {verifying
                ? 'Re-hashing Full Chain...'
                : 'Verify Full Chain Integrity'}
            </span>
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by 14-digit ULPIN, Block Hash (0x...), Event Type, or Entity ID..."
            className="flex-1 px-5 py-2.5 rounded-full bg-white text-[#0F292E] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-luminous-mint"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-full bg-luminous-mint text-[#041F24] font-label text-xs font-semibold hover:opacity-95"
          >
            Filter Blocks
          </button>
        </form>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 p-4 text-on-soft-coral dark:text-soft-coral text-sm"
        >
          {error}
        </div>
      )}

      {verification && (
        <div className="flex flex-col gap-3">
          <div
            role="status"
            className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
              verification.isValid
                ? 'bg-soft-sage/75 dark:bg-luminous-mint/10 border-mint-emerald/45 text-on-soft-sage dark:text-luminous-mint'
                : 'bg-soft-coral/75 dark:bg-soft-coral/15 border-[#EF4444]/50 text-on-soft-coral dark:text-soft-coral'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {verification.isValid ? 'check_circle' : 'gpp_bad'}
              </span>
              <div>
                <p className="font-headline text-title-md">
                  {verification.isValid
                    ? `CRYPTOMATCH: ${
                        verification.totalBlocksVerified ??
                        verification.verifiedBlocks
                      }/${verification.totalBlocks} Global Blocks Valid`
                    : `TAMPERING DETECTED at Block #${verification.brokenBlockIndex}`}
                </p>
                <p className="font-body text-xs opacity-90">{verification.reason}</p>
              </div>
            </div>
            {verification.latestBlockHash && (
              <span className="font-mono text-[11px] break-all">
                Chain Tip: 0x{verification.latestBlockHash.slice(0, 20)}...
              </span>
            )}
          </div>

          {!verification.isValid &&
            Array.isArray(verification.tamperedBlocks) &&
            verification.tamperedBlocks.length > 0 && (
              <section
                aria-label="Tampering Detected At"
                className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border-2 border-[#EF4444]/55 p-4 sm:p-5 flex flex-col gap-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EF4444]/25">
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-[#DC2626] dark:text-[#FCA5A5]"
                      aria-hidden="true"
                    >
                      warning
                    </span>
                    <h3 className="font-headline text-title-md text-[#991B1B] dark:text-[#FCA5A5]">
                      Tampering Detected At ({verification.tamperedBlocks.length}{' '}
                      violation{verification.tamperedBlocks.length > 1 ? 's' : ''})
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#EF4444]/15 text-[#B91C1C] dark:text-[#FCA5A5] font-semibold">
                    Audit Chain Compromised
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {verification.tamperedBlocks.map((tamper, idx) => (
                    <div
                      key={`${tamper.blockId}-${tamper.tamperType}-${idx}`}
                      className="rounded-lg bg-soft-coral/35 dark:bg-[#7F1D1D]/20 border border-[#EF4444]/40 p-3.5 flex flex-col gap-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white font-mono text-[11px] font-bold">
                            Block #{tamper.blockIndex}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EF4444]/15 text-[#991B1B] dark:text-[#FCA5A5] border border-[#EF4444]/35 font-mono text-[11px] font-semibold">
                            {tamper.tamperType}
                          </span>
                          <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {tamper.eventType || tamper.action}
                          </span>
                          <span className="font-mono text-[11px] text-light-on-surface-variant">
                            ID: {tamper.blockId.slice(0, 8)}...
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                          {new Date(tamper.timestamp).toLocaleString()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]">
                        <span>
                          <strong className="text-light-on-surface-variant">
                            Survey No.:
                          </strong>{' '}
                          <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {tamper.entityId === 'REDACTED'
                              ? 'Protected (Other Citizen)'
                              : tamper.surveyNumber || 'Not linked to survey'}
                          </span>
                        </span>
                        <span>
                          <strong className="text-light-on-surface-variant">
                            ULPIN:
                          </strong>{' '}
                          <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {tamper.entityId === 'REDACTED'
                              ? 'Redacted'
                              : tamper.ulpin || 'N/A'}
                          </span>
                        </span>
                        <span>
                          <strong className="text-light-on-surface-variant">
                            Entity:
                          </strong>{' '}
                          {tamper.entityType} (
                          {tamper.entityId === 'REDACTED'
                            ? 'REDACTED'
                            : `${tamper.entityId.slice(0, 8)}...`}
                          )
                        </span>
                      </div>

                      <p className="font-body text-xs text-[#991B1B] dark:text-[#FCA5A5] font-medium">
                        {tamper.reason}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px] bg-light-surface dark:bg-dark-surface border border-[#EF4444]/30 rounded-md p-2.5">
                        <div className="min-w-0">
                          <span className="text-light-on-surface-variant block">
                            Expected Hash / Sequence
                          </span>
                          <span className="text-[#065F46] dark:text-luminous-mint break-all">
                            {tamper.tamperType === 'SEQUENCE_GAP'
                              ? tamper.expectedHash
                              : `0x${tamper.expectedHash}`}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-light-on-surface-variant block">
                            Stored Tampered Hash / Value
                          </span>
                          <span className="text-[#DC2626] dark:text-[#FCA5A5] break-all">
                            {tamper.tamperType === 'SEQUENCE_GAP'
                              ? tamper.storedHash
                              : `0x${tamper.storedHash}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
        </div>
      )}

      {loading ? (
        <LoadingSpinner message="Loading cryptographic ledger blocks..." />
      ) : blocks.length === 0 ? (
        <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-12 text-center text-light-on-surface-variant">
          No ledger blocks matched your query.
        </div>
      ) : (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                {user?.role === 'USER'
                  ? `Your Parcel Audit Blocks (${totalBlocks} total)`
                  : `Immutable Blocks (${totalBlocks} total)`}
              </h2>
              {user?.role === 'USER' && (
                <p className="font-body text-xs text-light-on-surface-variant">
                  History displays events linked to your properties &amp; applications. Chain verification always audits the complete global ledger.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  const next = page - 1;
                  setPage(next);
                  loadBlocks(query, next);
                }}
                className="px-3 py-1 rounded-full border border-light-outline-variant disabled:opacity-40"
              >
                Prev
              </button>
              <span>
                Page {page}/{totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  loadBlocks(query, next);
                }}
                className="px-3 py-1 rounded-full border border-light-outline-variant disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {blocks.map((block) => {
              const blockViolations =
                tamperedByBlockId.get(block.id) ||
                tamperedByBlockIndex.get(block.blockIndex) ||
                [];
              const isCompromised = blockViolations.length > 0;

              return (
                <article
                  key={block.id}
                  className={`rounded-xl p-4 sm:p-5 flex flex-col gap-3 border transition-colors ${
                    isCompromised
                      ? 'bg-soft-coral/35 dark:bg-[#7F1D1D]/20 border-2 border-[#EF4444] shadow-md'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline'
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${
                      isCompromised
                        ? 'border-[#EF4444]/35'
                        : 'border-light-outline dark:border-dark-outline'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-3 py-0.5 rounded-full font-mono text-xs font-bold ${
                          isCompromised
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-forest-slate text-luminous-mint'
                        }`}
                      >
                        Block #{block.blockIndex}
                      </span>
                      {isCompromised && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white font-mono text-[11px] font-bold">
                          <span
                            className="material-symbols-outlined text-xs"
                            aria-hidden="true"
                          >
                            gpp_bad
                          </span>
                          <span>
                            TAMPERED •{' '}
                            {blockViolations.map((v) => v.tamperType).join(' & ')}
                          </span>
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-on-soft-sage dark:text-luminous-mint font-mono text-[11px] font-semibold">
                        {block.eventType}
                      </span>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        {block.entityType} • {block.actorRole}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                      {new Date(block.timestamp).toLocaleString()}
                    </span>
                  </div>

                  {isCompromised && (
                    <div className="rounded-lg bg-[#FEE2E2] dark:bg-[#450A0A]/60 border border-[#EF4444]/40 px-3 py-2 text-xs text-[#991B1B] dark:text-[#FCA5A5] font-medium">
                      {blockViolations.map((v) => v.reason).join(' | ')}
                    </div>
                  )}

                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    {block.summary}
                  </p>

                  <div
                    className={`grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px] rounded-lg bg-light-surface dark:bg-dark-surface border p-3 ${
                      isCompromised
                        ? 'border-[#EF4444]/40'
                        : 'border-light-outline'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-light-on-surface-variant block">
                        Block Hash (SHA-256)
                      </span>
                      <span
                        className={`break-all ${
                          isCompromised
                            ? 'text-[#DC2626] dark:text-[#FCA5A5] font-semibold'
                            : 'text-deep-emerald dark:text-luminous-mint'
                        }`}
                      >
                        0x{block.blockHash}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-light-on-surface-variant block">
                        Previous Block Hash
                      </span>
                      <span className="text-light-on-surface-variant break-all">
                        0x{block.previousHash}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-light-on-surface-variant block">
                        Payload Digest &amp; ULPIN
                      </span>
                      <span className="block break-all">
                        0x{block.payloadHash.slice(0, 24)}...
                      </span>
                      {block.ulpin &&
                        (user?.role === 'ADMIN' ? (
                          <Link
                            to={`/verify-land?q=${encodeURIComponent(block.ulpin)}`}
                            className="inline-block mt-1 text-mint-emerald dark:text-luminous-mint hover:underline"
                          >
                            ULPIN: {block.ulpin} &rarr;
                          </Link>
                        ) : (
                          <span className="inline-block mt-1 text-mint-emerald dark:text-luminous-mint">
                            ULPIN: {block.ulpin}
                          </span>
                        ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
