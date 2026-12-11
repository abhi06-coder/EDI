import React, { useMemo, useState } from 'react';
import { KycBadge } from './KycBadge';
import { generateQrMatrix } from '../../utils/qrCode';
import {
  calculateGeodesicAreaSqMeters,
  fromSqMeters,
} from '../../utils/geoArea';

interface VerificationCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationNumber: string;
  surveyNumber: string;
  ulpin?: string | null;
  propertyId?: string;
  propertyType: string;
  ownerName: string;
  ownerKycVerified?: boolean;
  area: number | string;
  areaUnit: string;
  village?: string | null;
  taluka?: string | null;
  district: string;
  state: string;
  boundary?: [number, number][] | null;
  latitude?: number | null;
  longitude?: number | null;
  approvedAt?: string;
  officerName?: string;
  officerRemarks?: string;
}

export const VerificationCertificateModal: React.FC<
  VerificationCertificateModalProps
> = ({
  isOpen,
  onClose,
  applicationNumber,
  surveyNumber,
  ulpin,
  propertyId,
  propertyType,
  ownerName,
  ownerKycVerified,
  area,
  areaUnit,
  village,
  taluka,
  district,
  state,
  boundary,
  latitude,
  longitude,
  approvedAt,
  officerName,
  officerRemarks,
}) => {
  const [copiedUlpin, setCopiedUlpin] = useState(false);

  const resolvedUlpin = useMemo(() => {
    const cleanUlpin = typeof ulpin === 'string' ? ulpin.trim() : '';
    if (cleanUlpin) return cleanUlpin;
    const cleanPropId = typeof propertyId === 'string' ? propertyId.trim() : '';
    if (cleanPropId) return cleanPropId;
    return applicationNumber;
  }, [ulpin, propertyId, applicationNumber]);
  const areaStats = useMemo(() => {
    const validPts = Array.isArray(boundary) ? boundary : [];
    let sqMeters = 0;
    if (validPts.length >= 3) {
      sqMeters = calculateGeodesicAreaSqMeters(validPts);
    } else {
      const numericArea = Number(area) || 0;
      if (areaUnit === 'ACRES') sqMeters = numericArea * 4046.8564224;
      else if (areaUnit === 'GUNTHA') sqMeters = numericArea * 1011.7141056;
      else if (areaUnit === 'HECTARES') sqMeters = numericArea * 10000;
      else if (areaUnit === 'SQ_FT') sqMeters = numericArea * 0.09290304;
      else sqMeters = numericArea;
    }

    return {
      sqMeters: sqMeters.toFixed(2),
      guntha: fromSqMeters(sqMeters, 'GUNTHA').toFixed(3),
      acres: fromSqMeters(sqMeters, 'ACRES').toFixed(4),
    };
  }, [boundary, area, areaUnit]);

  const qrPayload = useMemo(() => {
    const base =
      typeof window !== 'undefined' ? window.location.origin : 'https://geotrust';
    const params = new URLSearchParams({
      ref: applicationNumber,
      survey: surveyNumber,
      ulpin: resolvedUlpin,
    });
    return `${base}/verify?${params.toString()}`;
  }, [applicationNumber, surveyNumber, resolvedUlpin]);

  const handleCopyUlpin = () => {
    if (!resolvedUlpin || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    navigator.clipboard.writeText(resolvedUlpin).then(() => {
      setCopiedUlpin(true);
      setTimeout(() => setCopiedUlpin(false), 1800);
    }).catch(() => {});
  };

  const qrMatrix = useMemo(() => generateQrMatrix(qrPayload), [qrPayload]);

  if (!isOpen) return null;

  const coordSummary =
    Array.isArray(boundary) && boundary.length >= 3
      ? `${boundary.length} WGS84 corners (${boundary[0][0].toFixed(
          4
        )}°N, ${boundary[0][1].toFixed(4)}°E ...)`
      : latitude && longitude
      ? `${Number(latitude).toFixed(5)}°N, ${Number(longitude).toFixed(5)}°E`
      : 'Centroid Pending';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-modal-title"
      className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/75 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white text-[#0F292E] border-2 border-[#1B6B4F] shadow-2xl p-6 sm:p-8 flex flex-col gap-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Official Seal Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#1B6B4F]/25 pb-4">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#1B6B4F] font-bold">
              GeoTrust Digital Land Governance • Official Record
            </span>
            <h2
              id="cert-modal-title"
              className="font-headline text-2xl font-bold text-[#0F292E]"
            >
              Digital Land Clearance &amp; Verification Certificate
            </h2>
            <p className="font-mono text-xs text-gray-600">
              Certificate Ref: <strong>{applicationNumber}</strong> • Unique Plot
              ID (ULPIN): <strong className="text-[#1B6B4F]">{resolvedUlpin}</strong>{' '}
              • Status: <span className="text-[#1B6B4F] font-bold">APPROVED</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl border border-gray-300 bg-white flex flex-col items-center">
              <svg
                width={96}
                height={96}
                viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                aria-label="Scannable Verification QR Code"
              >
                <rect
                  width={qrMatrix.length + 4}
                  height={qrMatrix.length + 4}
                  fill="#FFFFFF"
                />
                {qrMatrix.map((row, r) =>
                  row.map((dark, c) =>
                    dark ? (
                      <rect
                        key={`${r}-${c}`}
                        x={c + 2}
                        y={r + 2}
                        width={1}
                        height={1}
                        fill="#0F292E"
                      />
                    ) : null
                  )
                )}
              </svg>
              <span className="font-mono text-[9px] text-gray-500 mt-1">
                SCAN TO VERIFY
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate"
              className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 print:hidden self-start"
            >
              &times;
            </button>
          </div>
        </header>

        {/* Parcel & Owner Details Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#FAF9F6] border border-[#1B6B4F]/20 p-4 text-xs">
          <div className="sm:col-span-2 rounded-lg bg-[#ECFDF5] border border-[#1B6B4F]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-mono uppercase text-[10px] text-[#065F46] font-bold tracking-wider block">
                Unique Plot ID (ULPIN)
              </span>
              <strong className="font-mono text-base sm:text-lg tracking-wider text-[#0F292E] break-all">
                {resolvedUlpin}
              </strong>
            </div>
            <button
              type="button"
              onClick={handleCopyUlpin}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#1B6B4F]/35 text-[11px] font-mono font-semibold text-[#1B6B4F] hover:bg-[#1B6B4F]/5 print:hidden"
            >
              <span className="material-symbols-outlined text-xs" aria-hidden="true">
                {copiedUlpin ? 'check' : 'content_copy'}
              </span>
              <span>{copiedUlpin ? 'Copied' : 'Copy ULPIN'}</span>
            </button>
          </div>

          <div>
            <span className="font-mono uppercase text-[10px] text-gray-500 block">
              Survey / Gat / Plot Number
            </span>
            <strong className="font-mono text-base text-[#0F292E]">
              {surveyNumber}
            </strong>
            <span className="block text-gray-600 mt-0.5">{propertyType}</span>
          </div>

          <div>
            <span className="font-mono uppercase text-[10px] text-gray-500 block">
              Verified Landowner
            </span>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <strong className="text-sm text-[#0F292E]">{ownerName}</strong>
              <KycBadge verified={ownerKycVerified} compact />
            </div>
          </div>

          <div>
            <span className="font-mono uppercase text-[10px] text-gray-500 block">
              Revenue Jurisdiction
            </span>
            <strong className="text-sm text-[#0F292E]">
              {[village, taluka, district, state].filter(Boolean).join(', ')}
            </strong>
          </div>

          <div>
            <span className="font-mono uppercase text-[10px] text-gray-500 block">
              WGS84 Geodesic Area
            </span>
            <strong className="font-mono text-sm text-[#1B6B4F]">
              {areaStats.guntha} Guntha • {areaStats.acres} Acres
            </strong>
            <span className="block font-mono text-[11px] text-gray-600">
              ({Number(areaStats.sqMeters).toLocaleString('en-IN')} sq.m)
            </span>
          </div>

          <div className="sm:col-span-2">
            <span className="font-mono uppercase text-[10px] text-gray-500 block">
              GIS Polygon Boundary Coordinates Summary
            </span>
            <strong className="font-mono text-xs text-[#0F292E]">
              {coordSummary}
            </strong>
            {Array.isArray(boundary) && boundary.length >= 3 && (
              <p className="font-mono text-[10px] text-gray-600 mt-1 break-all">
                {boundary
                  .slice(0, 6)
                  .map(([lat, lng], i) => `P${i + 1}[${lat.toFixed(5)}, ${lng.toFixed(5)}]`)
                  .join(' → ')}
                {boundary.length > 6 ? ` (+${boundary.length - 6} more)` : ''}
              </p>
            )}
          </div>
        </section>

        {/* Officer Attestation */}
        <section className="rounded-xl bg-[#ECFDF5] border border-[#10B981]/35 p-4 text-xs flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-bold text-[#065F46]">
              OFFICIAL VERIFICATION ATTESTATION
            </span>
            <span className="font-mono text-[11px] text-[#065F46]">
              Approved:{' '}
              {approvedAt ? new Date(approvedAt).toLocaleString() : 'Verified'}
            </span>
          </div>
          {officerName && (
            <p className="text-[#0F292E]">
              <strong>Verifying Officer:</strong> {officerName}
            </p>
          )}
          {officerRemarks && (
            <p className="text-[#0F292E]">
              <strong>Remarks:</strong> {officerRemarks}
            </p>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-200 print:hidden">
          <span className="font-mono text-[11px] text-gray-500">
            Verify ID: {qrPayload}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0F292E] text-white text-xs font-semibold hover:opacity-95"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                print
              </span>
              <span>Print / Save Certificate PDF</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
