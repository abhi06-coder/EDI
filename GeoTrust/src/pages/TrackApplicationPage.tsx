import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { useAuth } from '../context/AuthContext';
import { Application, DocumentItem, DocumentType } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';
import { VerificationCertificateModal } from '../components/common/VerificationCertificateModal';

export const TrackApplicationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [data, setData] = useState<{
    applicationNumber: string;
    propertyId: string;
    currentStatus: string;
    history: { status: string; date: string; remarks?: string }[];
  } | null>(null);
  const [details, setDetails] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);

  // Resubmission form state
  const [remarks, setRemarks] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [docType, setDocType] = useState<DocumentType>('OTHER');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (id) fetchTrackData(id);
  }, [id]);

  const fetchTrackData = async (appId: string) => {
    try {
      const [trackRes, detailRes] = await Promise.all([
        applicationService.trackApplication(appId),
        applicationService.getApplicationById(appId).catch(() => null),
      ]);
      if (trackRes.data) setData(trackRes.data);
      if (detailRes?.data) setDetails(detailRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !data) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!remarks.trim() && files.length === 0) {
      setSubmitError('Please provide clarification remarks or attach at least one supporting document.');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedIds = await Promise.all(
        files.map(async (f) => {
          const uploadRes = await documentService.uploadDocument(f, docType, data.propertyId);
          return uploadRes.data?.id;
        })
      );
      const documentIds = uploadedIds.filter((docId): docId is string => Boolean(docId));

      const res = await applicationService.resubmitApplication(id, {
        remarks: remarks.trim() || undefined,
        documentIds,
      });

      if (res.success) {
        setRemarks('');
        setFiles([]);
        setSubmitSuccess(
          'Additional information submitted! Your application is now marked as RESUBMITTED.'
        );
        await fetchTrackData(id);
      } else {
        setSubmitError(res.message || 'Resubmission failed');
      }
    } catch (err: any) {
      setSubmitError(err.response?.data?.message || 'Error submitting additional information');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDoc = (doc: DocumentItem) => {
    setViewingDoc(doc);
  };

  if (loading) return <LoadingSpinner message="Loading application lifecycle..." />;
  if (!data) {
    return (
      <div className="p-8 text-center text-on-soft-coral dark:text-soft-coral">
        Application not found
      </div>
    );
  }

  const needsInfo = data.currentStatus === 'ADDITIONAL_INFO_REQUIRED';
  const latestRemark =
    data.history.length > 0 ? data.history[data.history.length - 1].remarks : null;

  const getTimelineNodeStyle = (status: string, isLast: boolean) => {
    if (isLast && status === 'RESUBMITTED') {
      return {
        circle:
          'bg-soft-indigo dark:bg-soft-indigo/25 border-2 border-on-soft-indigo dark:border-soft-indigo text-on-soft-indigo dark:text-soft-indigo',
        icon: 'autorenew',
      };
    }
    if (status === 'APPROVED') {
      return {
        circle:
          'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm',
        icon: 'verified',
      };
    }
    if (status === 'REJECTED') {
      return {
        circle:
          'bg-soft-coral dark:bg-soft-coral/25 border border-on-soft-coral/40 text-on-soft-coral dark:text-soft-coral',
        icon: 'close',
      };
    }
    if (status === 'ADDITIONAL_INFO_REQUIRED') {
      return {
        circle:
          'bg-warm-sand dark:bg-warm-gold/20 border border-warm-gold text-on-warm-sand dark:text-warm-gold',
        icon: 'priority_high',
      };
    }
    if (status === 'UNDER_REVIEW') {
      return {
        circle:
          'bg-soft-sky dark:bg-soft-sky/20 border border-on-soft-sky/40 text-on-soft-sky dark:text-soft-sky',
        icon: 'fact_check',
      };
    }
    return {
      circle:
        'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm',
      icon: 'check',
    };
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Header Banner Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
        <div>
          <Link
            to="/applications"
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-deep-emerald dark:hover:text-luminous-mint transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Applications</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-mono text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {data.applicationNumber}
            </h1>
            {details?.property && (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Survey No. {details.property.surveyNumber} • {details.property.propertyType} •{' '}
                {details.property.district}, {details.property.state}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {data.currentStatus === 'APPROVED' && details?.property && (
              <button
                type="button"
                onClick={() => setShowCertificate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-sm font-semibold shadow-sm hover:opacity-95 transition"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  workspace_premium
                </span>
                <span>Download Verification Certificate</span>
              </button>
            )}
            <StatusBadge status={data.currentStatus} />
          </div>
        </div>
      </section>

      {submitSuccess && (
        <div className="p-gutter-md rounded-xl bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm">
          {submitSuccess}
        </div>
      )}

      {/* Citizen Additional Info Submission Form */}
      {needsInfo && user?.role === 'USER' && (
        <section className="rounded-xl bg-warm-sand/60 dark:bg-warm-gold/10 border border-warm-gold/40 p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-headline text-title-lg text-on-warm-sand dark:text-warm-gold">
              Additional Information Requested
            </h2>
            {latestRemark && (
              <p className="font-body text-body-sm text-on-warm-sand dark:text-warm-gold mt-2 bg-light-surface-container/80 dark:bg-dark-surface/80 p-3 rounded border border-warm-gold/30">
                <strong className="font-semibold">Officer Remarks:</strong> {latestRemark}
              </p>
            )}
          </div>

          {submitError && (
            <div className="p-3 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
              {submitError}
            </div>
          )}

          <form onSubmit={handleResubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-on-warm-sand dark:text-warm-gold">
                Your Response / Clarification *
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Provide the requested clarification or details..."
                className="w-full px-gutter-md py-2.5 rounded bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-on-warm-sand dark:text-warm-gold">
                  Attach Additional Documents (Multiple PDF / JPG / PNG)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 rounded-full bg-forest-slate text-on-forest-slate dark:bg-luminous-mint dark:text-on-luminous-mint font-label text-label-sm">
                    Browse Files
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) {
                          setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                        }
                      }}
                    />
                  </label>
                  <label className="cursor-pointer px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Capture Photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          setFiles((prev) => [...prev, e.target.files![0]]);
                        }
                      }}
                    />
                  </label>
                </div>
                {files.length > 0 && (
                  <div className="mt-1 space-y-1">
                    {files.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between text-xs bg-light-surface-container dark:bg-dark-surface px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
                      >
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-on-soft-coral dark:text-soft-coral font-bold ml-2"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-on-warm-sand dark:text-warm-gold">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                >
                  <option value="PROPERTY_RECORD">Property Record (7/12 / 8A)</option>
                  <option value="OWNERSHIP_DOCUMENT">Ownership Document / Sale Deed</option>
                  <option value="TAX_RECEIPT">Tax Receipt</option>
                  <option value="SURVEY_MAP">Survey Map</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-gutter-lg py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 disabled:opacity-50"
              >
                <span>{submitting ? 'Resubmitting...' : 'Submit Additional Info & Resubmit'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Two-Column Tracking Workspace (60% Timeline / 40% Documents & Quick Info) */}
      <div className="grid grid-cols-1 lg:grid-cols-[60fr_40fr] gap-gutter-lg items-start">
        {/* Left Card: Verification Audit Timeline */}
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Verification Audit Timeline
            </h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {data.history?.length || 0} Events
            </span>
          </header>

          {data.history && data.history.length > 0 ? (
            <div className="relative flex flex-col gap-gutter-lg pl-2">
              <div
                className="absolute left-5 top-4 bottom-4 w-0.5 bg-mint-emerald/40 dark:bg-luminous-mint/30"
                aria-hidden="true"
              />

              {data.history.map((item, idx) => {
                const isLast = idx === data.history.length - 1;
                const node = getTimelineNodeStyle(item.status, isLast);
                return (
                  <div key={idx} className="relative flex items-start gap-gutter-md">
                    <div
                      className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${node.circle}`}
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        {node.icon}
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={item.status} />
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {new Date(item.date).toLocaleString()}
                        </span>
                      </div>
                      {item.remarks && (
                        <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {item.remarks}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No transition history logged yet.
            </p>
          )}
        </section>

        {/* Right Column Stack */}
        <div className="flex flex-col gap-gutter-lg">
          {/* Attached Supporting Documents */}
          <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Attached Supporting Documents
            </h2>

            {details?.applicationDocuments && details.applicationDocuments.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                {details.applicationDocuments.map(({ document: doc }) => (
                  <div
                    key={doc.id}
                    className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded bg-soft-sage dark:bg-dark-surface-container text-deep-emerald dark:text-luminous-mint flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {doc.mimeType?.includes('pdf') ? 'picture_as_pdf' : 'image'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {doc.fileName}
                        </p>
                        <div className="mt-1">
                          <StatusBadge status={doc.reviewStatus} />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenDoc(doc)}
                      aria-label={`View ${doc.fileName}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition-colors shrink-0"
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        visibility
                      </span>
                      <span>View</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                No documents attached with this application.
              </p>
            )}
          </section>

          {/* Parcel Quick Info Card */}
          <section className="rounded-xl bg-forest-slate text-on-forest-slate p-gutter-lg flex flex-col gap-gutter-md shadow-[0_16px_40px_-12px_rgba(15,41,46,0.3)]">
            <h2 className="font-headline text-title-md text-luminous-mint uppercase tracking-wider">
              Parcel Quick Info
            </h2>

            <div className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-on-forest-slate/15">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-dark-on-surface-variant">Area</span>
                <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums">
                  {details?.property
                    ? `${details.property.area} ${details.property.areaUnit}`
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-dark-on-surface-variant">GPS</span>
                <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums">
                  {details?.property?.latitude && details?.property?.longitude
                    ? `${Number(details.property.latitude).toFixed(4)}, ${Number(
                        details.property.longitude
                      ).toFixed(4)}`
                    : 'Not Set'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  Assigned Officer
                </span>
                <span className="font-body text-body-sm text-on-forest-slate">
                  {details?.assignedOfficer?.fullName || 'Awaiting Assignment'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      <DocumentViewerModal
        documentId={viewingDoc?.id || null}
        fileName={viewingDoc?.fileName}
        mimeType={viewingDoc?.mimeType}
        onClose={() => setViewingDoc(null)}
      />

      {details?.property && (
        <VerificationCertificateModal
          isOpen={showCertificate}
          onClose={() => setShowCertificate(false)}
          applicationNumber={data.applicationNumber}
          surveyNumber={details.property.surveyNumber}
          ulpin={details.property.ulpin}
          propertyId={details.property.id}
          propertyType={details.property.propertyType}
          ownerName={details.applicant?.fullName || user?.fullName || 'Verified Owner'}
          ownerKycVerified={details.applicant?.isKycVerified ?? user?.isKycVerified}
          area={details.property.area}
          areaUnit={details.property.areaUnit}
          village={details.property.village}
          taluka={details.property.taluka}
          district={details.property.district}
          state={details.property.state}
          boundary={details.property.boundary}
          latitude={details.property.latitude}
          longitude={details.property.longitude}
          approvedAt={
            data.history.find((h) => h.status === 'APPROVED')?.date ||
            details.updatedAt
          }
          officerName={
            details.assignedOfficer?.fullName ||
            details.verificationRecords?.[details.verificationRecords.length - 1]
              ?.officer?.fullName
          }
          officerRemarks={
            details.verificationRecords?.[details.verificationRecords.length - 1]
              ?.remarks ||
            data.history.find((h) => h.status === 'APPROVED')?.remarks
          }
        />
      )}
    </div>
  );
};
