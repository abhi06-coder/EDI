import React, { useEffect, useState } from 'react';
import { documentService } from '../../services/documentService';
import { DocumentIntegrityResult } from '../../types';

interface DocumentViewerModalProps {
  documentId: string | null;
  fileName?: string;
  mimeType?: string;
  customLabel?: string | null;
  note?: string | null;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  documentId,
  fileName = 'Document',
  mimeType,
  customLabel,
  note,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>(mimeType || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [verifyingIntegrity, setVerifyingIntegrity] = useState(false);
  const [integrityResult, setIntegrityResult] =
    useState<DocumentIntegrityResult | null>(null);

  useEffect(() => {
    if (!documentId) return undefined;

    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setBlobUrl(null);
    setZoom(1);
    setIntegrityResult(null);

    documentService
      .fetchDocumentBlob(documentId)
      .then(({ blob, contentType }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setResolvedMime(contentType || mimeType || 'application/pdf');
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || 'Unable to load document file.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [documentId, mimeType, onClose]);

  if (!documentId) return null;

  const isImage = resolvedMime.startsWith('image/');

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName || 'geotrust-document';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleVerifyIntegrity = async () => {
    if (!documentId) return;
    setVerifyingIntegrity(true);
    try {
      const res = await documentService.verifyIntegrity(documentId);
      if (res.success && res.data) {
        setIntegrityResult(res.data);
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Failed to verify document SHA-256 integrity.'
      );
    } finally {
      setVerifyingIntegrity(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-viewer-title"
      className="fixed inset-0 z-[1170] flex items-center justify-center p-3 sm:p-6 bg-forest-slate/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-3 bg-light-surface/80 dark:bg-dark-surface/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="material-symbols-outlined text-title-lg text-mint-emerald dark:text-luminous-mint shrink-0"
              aria-hidden="true"
            >
              {isImage ? 'image' : 'picture_as_pdf'}
            </span>
            <div className="min-w-0">
              <h3
                id="doc-viewer-title"
                className="font-mono text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
              >
                {customLabel ? `${customLabel} (${fileName})` : fileName}
              </h3>
              <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {resolvedMime || 'Loading file metadata...'}
                {note ? ` • Note: ${note}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isImage && blobUrl && (
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  aria-label="Zoom out"
                  className="px-2 py-0.5 text-xs font-mono hover:text-mint-emerald"
                >
                  −
                </button>
                <span className="font-mono text-[11px] px-1 tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  aria-label="Zoom in"
                  className="px-2 py-0.5 text-xs font-mono hover:text-mint-emerald"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-1.5 py-0.5 text-[11px] font-label text-light-on-surface-variant hover:text-mint-emerald"
                >
                  Reset
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={verifyingIntegrity}
              onClick={handleVerifyIntegrity}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-slate dark:bg-luminous-mint/15 border border-mint-emerald/40 text-on-forest-slate dark:text-luminous-mint font-label text-xs font-semibold hover:opacity-95 disabled:opacity-45"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                verified_user
              </span>
              <span>
                {verifyingIntegrity
                  ? 'Checking SHA-256...'
                  : 'Verify File Integrity (SHA-256)'}
              </span>
            </button>

            <button
              type="button"
              disabled={!blobUrl}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-45"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                download
              </span>
              <span>Download File</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close document viewer"
              className="w-8 h-8 rounded-full border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface dark:hover:bg-dark-surface"
            >
              &times;
            </button>
          </div>
        </header>

        {integrityResult && (
          <div
            role="status"
            className={`px-4 sm:px-6 py-2.5 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
              integrityResult.integrityStatus === 'MATCH'
                ? 'bg-soft-sage/75 dark:bg-luminous-mint/10 border-mint-emerald/35 text-on-soft-sage dark:text-luminous-mint'
                : integrityResult.integrityStatus === 'TAMPERED'
                ? 'bg-soft-coral/80 dark:bg-soft-coral/15 border-[#EF4444]/40 text-on-soft-coral dark:text-soft-coral'
                : 'bg-warm-sand/70 dark:bg-warm-gold/10 border-warm-gold/35 text-on-warm-sand dark:text-warm-gold'
            }`}
          >
            <div className="flex items-center gap-2 font-label font-semibold">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                {integrityResult.integrityStatus === 'MATCH'
                  ? 'check_circle'
                  : integrityResult.integrityStatus === 'TAMPERED'
                  ? 'gpp_bad'
                  : 'info'}
              </span>
              <span>
                {integrityResult.integrityStatus === 'MATCH'
                  ? 'VERIFIED INTACT — Live SHA-256 matches anchored digest'
                  : integrityResult.integrityStatus === 'TAMPERED'
                  ? 'TAMPERED — Live file bytes do not match stored SHA-256 digest!'
                  : 'LEGACY FILE — Stored SHA-256 not recorded at upload time'}
              </span>
            </div>
            <div className="font-mono text-[11px] opacity-90 break-all">
              {integrityResult.liveSha256
                ? `Live: 0x${integrityResult.liveSha256.slice(0, 16)}...`
                : 'No bytes'}
              {integrityResult.storedSha256
                ? ` • Stored: 0x${integrityResult.storedSha256.slice(0, 16)}...`
                : ''}
            </div>
          </div>
        )}

        {/* Viewer Body */}
        <div className="flex-1 bg-light-surface dark:bg-dark-surface overflow-auto flex items-center justify-center p-2 sm:p-4">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="w-8 h-8 border-4 border-mint-emerald border-t-transparent rounded-full animate-spin" />
              <p className="font-body text-sm">Loading secure document...</p>
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="max-w-md rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 p-5 text-center flex flex-col items-center gap-2 text-on-soft-coral dark:text-soft-coral"
            >
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                error_outline
              </span>
              <p className="font-headline text-title-md">Unable to Preview Document</p>
              <p className="font-body text-xs">{error}</p>
            </div>
          )}

          {!loading && !error && blobUrl && isImage && (
            <div className="w-full h-full overflow-auto flex items-center justify-center">
              <img
                src={blobUrl}
                alt={fileName}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="max-w-full max-h-full object-contain rounded shadow-lg transition-transform duration-150"
              />
            </div>
          )}

          {!loading && !error && blobUrl && !isImage && (
            <iframe
              src={blobUrl}
              title={fileName}
              className="w-full h-full rounded-lg border border-light-outline dark:border-dark-outline bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
};
