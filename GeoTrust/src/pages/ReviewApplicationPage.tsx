import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { propertyService } from '../services/propertyService';
import { Application, DocumentItem, VerificationDecision } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { KycBadge } from '../components/common/KycBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';
import { PropertyMap } from '../components/map/PropertyMap';

const DECISION_OPTIONS: {
  value: VerificationDecision;
  label: string;
  icon: string;
  baseClass: string;
  iconClass: string;
  textClass: string;
}[] = [
  {
    value: 'APPROVED',
    label: 'Approve Application',
    icon: 'check_circle',
    baseClass:
      'bg-soft-sage dark:bg-luminous-mint/15 border-mint-emerald/50 dark:border-luminous-mint/50 hover:border-mint-emerald',
    iconClass: 'text-deep-emerald dark:text-luminous-mint',
    textClass: 'text-on-soft-sage dark:text-luminous-mint',
  },
  {
    value: 'RECOMMEND_APPROVAL',
    label: 'Recommend Approval',
    icon: 'thumb_up',
    baseClass:
      'bg-soft-sage/60 dark:bg-luminous-mint/10 border-mint-emerald/30 dark:border-luminous-mint/30 hover:border-mint-emerald',
    iconClass: 'text-deep-emerald dark:text-luminous-mint',
    textClass: 'text-on-soft-sage dark:text-luminous-mint',
  },
  {
    value: 'REQUEST_INFORMATION',
    label: 'Request Additional Info',
    icon: 'help_outline',
    baseClass:
      'bg-warm-sand/60 dark:bg-warm-gold/10 border-warm-gold/40 hover:border-warm-gold',
    iconClass: 'text-on-warm-sand dark:text-warm-gold',
    textClass: 'text-on-warm-sand dark:text-warm-gold',
  },
  {
    value: 'IN_PROGRESS',
    label: 'Keep In Progress',
    icon: 'hourglass_top',
    baseClass:
      'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-forest-slate dark:hover:border-dark-on-surface',
    iconClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    textClass: 'text-light-on-surface dark:text-dark-on-surface',
  },
  {
    value: 'RECOMMEND_REJECTION',
    label: 'Recommend Rejection',
    icon: 'report',
    baseClass:
      'bg-soft-coral/40 dark:bg-soft-coral/10 border-on-soft-coral/25 hover:border-on-soft-coral',
    iconClass: 'text-on-soft-coral dark:text-soft-coral',
    textClass: 'text-on-soft-coral dark:text-soft-coral',
  },
  {
    value: 'REJECTED',
    label: 'Reject Application',
    icon: 'cancel',
    baseClass:
      'bg-soft-coral/65 dark:bg-soft-coral/15 border-on-soft-coral/40 hover:border-on-soft-coral',
    iconClass: 'text-on-soft-coral dark:text-soft-coral',
    textClass: 'text-on-soft-coral dark:text-soft-coral',
  },
];

export const ReviewApplicationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { confirm } = useToast();

  const [app, setApp] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<VerificationDecision>('RECOMMEND_APPROVAL');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);
  const [resolvingDeletion, setResolvingDeletion] = useState(false);
  const [showEncumbranceModal, setShowEncumbranceModal] = useState(false);
  const [encStatus, setEncStatus] = useState<'CLEAR' | 'BANK_MORTGAGE' | 'COURT_STAY'>('CLEAR');
  const [encAuthority, setEncAuthority] = useState('');
  const [encRefNo, setEncRefNo] = useState('');
  const [encAmount, setEncAmount] = useState('');
  const [encRemarks, setEncRemarks] = useState('');
  const [savingEncumbrance, setSavingEncumbrance] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) fetchApplication(id);
  }, [id]);

  const fetchApplication = async (appId: string) => {
    try {
      const res = await applicationService.getApplicationById(appId);
      if (res.data) setApp(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load application details');
    } finally {
      setLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await applicationService.submitReview(id, { decision, remarks });
      if (res.success) {
        navigate('/officer');
      } else {
        setError(res.message || 'Review submission failed');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error recording review');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEncumbranceModal = () => {
    const current = app?.property?.encumbranceStatus;
    setEncStatus(
      current === 'BANK_MORTGAGE' || current === 'COURT_STAY' ? current : 'CLEAR'
    );
    setEncAuthority(app?.property?.encumbranceDetails?.authorityOrBank || '');
    setEncRefNo(app?.property?.encumbranceDetails?.referenceNo || '');
    setEncAmount(
      app?.property?.encumbranceDetails?.amountInr
        ? String(app.property.encumbranceDetails.amountInr)
        : ''
    );
    setEncRemarks(app?.property?.encumbranceDetails?.remarks || '');
    setShowEncumbranceModal(true);
  };

  const handleSaveEncumbrance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app?.property) return;
    setSavingEncumbrance(true);
    setError(null);
    try {
      const res = await propertyService.updateEncumbrance(app.property.id, {
        encumbranceStatus: encStatus,
        authorityOrBank: encAuthority.trim() || undefined,
        referenceNo: encRefNo.trim() || undefined,
        amountInr: encAmount ? Number(encAmount) : undefined,
        remarks: encRemarks.trim() || undefined,
      });
      if (res.success && res.data) {
        setApp((prev) =>
          prev && prev.property
            ? {
                ...prev,
                property: {
                  ...prev.property,
                  encumbranceStatus: res.data!.encumbranceStatus,
                  encumbranceDetails: res.data!.encumbranceDetails,
                },
              }
            : prev
        );
        setShowEncumbranceModal(false);
      } else {
        setError(res.message || 'Failed to update encumbrance lock.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error updating encumbrance lock.');
    } finally {
      setSavingEncumbrance(false);
    }
  };

  const handleResolveDeletionFromReview = async (action: 'APPROVE' | 'REJECT') => {
    if (!app?.property) return;
    if (action === 'APPROVE') {
      const ok = await confirm({
        title: 'Approve Parcel Deletion',
        message: `Approve deletion of Survey ${app.property.surveyNumber}? This permanently deletes the parcel and its verification applications.`,
        confirmLabel: 'Approve & Delete Parcel',
        danger: true,
      });
      if (!ok) return;
    }

    setResolvingDeletion(true);
    setError(null);
    try {
      const res = await propertyService.resolveDeletionRequest(
        app.property.id,
        action,
        remarks.trim() || undefined
      );
      if (res.success) {
        if (action === 'APPROVE') {
          navigate('/officer');
        } else {
          await fetchApplication(app.id);
        }
      } else {
        setError(res.message || 'Failed to resolve deletion request.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error resolving deletion request.');
    } finally {
      setResolvingDeletion(false);
    }
  };

  const handleReviewDocument = async (
    docId: string,
    reviewStatus: 'ACCEPTED' | 'REJECTED'
  ) => {
    setReviewingDocId(docId);
    setError(null);
    try {
      const res = await documentService.reviewDocument(docId, reviewStatus);
      if (res.success && res.data) {
        setApp((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            applicationDocuments: prev.applicationDocuments?.map((item) =>
              item.document.id === docId
                ? { ...item, document: { ...item.document, ...res.data } }
                : item
            ),
          };
        });
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to update document review status.'
      );
    } finally {
      setReviewingDocId(null);
    }
  };

  if (loading) return <LoadingSpinner message="Loading verification record..." />;
  if (!app) {
    return (
      <div className="p-8 text-center text-on-soft-coral dark:text-soft-coral">
        {error || 'Application not found'}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Sticky Case Bar */}
      <header className="rounded-xl bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.08)] dark:shadow-none px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md lg:sticky lg:top-6 z-30">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Link
            to="/officer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-deep-emerald dark:hover:text-luminous-mint transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Queue</span>
          </Link>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-mono text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {app.applicationNumber}
            </h1>
            <span className="text-light-outline-variant dark:text-dark-outline-variant" aria-hidden="true">
              •
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Applicant{' '}
              <strong className="text-light-on-surface dark:text-dark-on-surface font-medium">
                {app.applicant?.fullName}
              </strong>
            </span>
            <span className="text-light-outline-variant dark:text-dark-outline-variant" aria-hidden="true">
              •
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Survey {app.property?.surveyNumber || 'N/A'}
            </span>
          </div>
        </div>

        <StatusBadge status={app.status} />
      </header>

      {error && (
        <div className="p-gutter-md rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
          {error}
        </div>
      )}

      {app.property?.deletionStatus === 'PENDING' && (
        <div
          role="alert"
          className="rounded-xl bg-warm-sand/85 dark:bg-warm-gold/15 border-2 border-[#F59E0B] p-gutter-md flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-on-warm-sand dark:text-warm-gold font-headline text-title-md">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                delete_sweep
              </span>
              <span>Citizen Requested Parcel Deletion</span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              <strong>Reason:</strong> {app.property.deletionReason || 'No reason provided.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={resolvingDeletion}
              onClick={() => handleResolveDeletionFromReview('REJECT')}
              className="px-4 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald disabled:opacity-50"
            >
              Reject Deletion
            </button>
            <button
              type="button"
              disabled={resolvingDeletion}
              onClick={() => handleResolveDeletionFromReview('APPROVE')}
              className="px-4 py-2 rounded-full bg-[#EF4444] text-white font-label text-label-sm shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {resolvingDeletion ? 'Deleting...' : 'Approve & Delete Parcel'}
            </button>
          </div>
        </div>
      )}

      {/* Split Audit Workspace (56% Evidence / 44% Decision) */}
      <div className="grid grid-cols-1 lg:grid-cols-[56fr_44fr] gap-gutter-lg items-start">
        {/* Left Column Stack */}
        <div className="flex flex-col gap-gutter-lg">
          {/* Parcel & GIS Location */}
          <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Parcel &amp; GIS Location
                </h2>
                <StatusBadge status={app.property?.encumbranceStatus || 'CLEAR'} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {app.property?.district}, {app.property?.state}
                </span>
                {app.property && (
                  <button
                    type="button"
                    onClick={handleOpenEncumbranceModal}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      gavel
                    </span>
                    <span>Encumbrance Lock</span>
                  </button>
                )}
              </div>
            </div>

            {app.property?.ulpin && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-soft-sage/50 dark:bg-luminous-mint/10 border border-mint-emerald/25 dark:border-luminous-mint/25 px-3 py-2">
                <span className="font-label text-label-sm text-deep-emerald dark:text-luminous-mint">
                  14-Digit Bhu-Aadhaar (ULPIN)
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {app.property.ulpin}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Survey
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {app.property?.surveyNumber || 'N/A'}
                </p>
              </div>
              <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Type
                </p>
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                  {app.property?.propertyType || 'N/A'}
                </p>
              </div>
              <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Area
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {app.property?.area} {app.property?.areaUnit}
                </p>
              </div>
              <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  GPS
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {app.property?.latitude && app.property?.longitude
                    ? `${Number(app.property.latitude).toFixed(4)}, ${Number(
                        app.property.longitude
                      ).toFixed(4)}`
                    : 'Not Set'}
                </p>
              </div>
            </div>

            {app.property && (
              <PropertyMap properties={[app.property]} height="240px" zoom={16} />
            )}

            <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-col gap-1">
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <strong className="font-label text-light-on-surface dark:text-dark-on-surface">
                  Address:
                </strong>{' '}
                {app.property?.address}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-1.5">
                <strong className="font-label text-light-on-surface dark:text-dark-on-surface">
                  Applicant:
                </strong>{' '}
                <span>
                  {app.applicant?.fullName} ({app.applicant?.email})
                </span>
                <KycBadge verified={app.applicant?.isKycVerified} compact />
                <span>• Submitted {new Date(app.submittedAt).toLocaleString()}</span>
              </p>
              {app.applicantRemarks && (
                <p className="font-body text-body-sm text-deep-emerald dark:text-luminous-mint mt-1">
                  <strong>Applicant Remarks:</strong> {app.applicantRemarks}
                </p>
              )}
            </div>
          </section>

          {/* Submitted Documents */}
          <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Submitted Documents ({app.applicationDocuments?.length || 0})
            </h2>

            {app.applicationDocuments && app.applicationDocuments.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                {app.applicationDocuments.map(({ document: doc }) => (
                  <div
                    key={doc.id}
                    className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-wrap items-center justify-between gap-gutter-sm"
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
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <StatusBadge status={doc.reviewStatus} />
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {doc.documentType} • {new Date(doc.uploadedAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingDoc(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition-colors shrink-0"
                      >
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          visibility
                        </span>
                        <span>View File</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          reviewingDocId === doc.id ||
                          doc.reviewStatus === 'ACCEPTED'
                        }
                        onClick={() => handleReviewDocument(doc.id, 'ACCEPTED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/40 font-label text-xs text-on-soft-sage dark:text-luminous-mint hover:opacity-90 disabled:opacity-45"
                      >
                        <span className="material-symbols-outlined text-sm" aria-hidden="true">
                          check
                        </span>
                        <span>Accept</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          reviewingDocId === doc.id ||
                          doc.reviewStatus === 'REJECTED'
                        }
                        onClick={() => handleReviewDocument(doc.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-soft-coral/50 dark:bg-soft-coral/15 border border-on-soft-coral/35 font-label text-xs text-on-soft-coral dark:text-soft-coral hover:opacity-90 disabled:opacity-45"
                      >
                        <span className="material-symbols-outlined text-sm" aria-hidden="true">
                          close
                        </span>
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                No documents attached with this application.
              </p>
            )}
          </section>
        </div>

        {/* Right Card: Verification Decision & Remarks */}
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Verification Decision &amp; Remarks
          </h2>

          <form onSubmit={handleReviewSubmit} className="flex flex-col gap-gutter-lg">
            {/* Selectable Decision Cards */}
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm"
              role="radiogroup"
              aria-label="Verification decision"
            >
              {DECISION_OPTIONS.map((opt) => {
                const isSelected = decision === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setDecision(opt.value)}
                    className={`text-left px-3.5 py-gutter-md rounded-md border flex flex-col gap-1.5 transition-all duration-state-change ${
                      opt.baseClass
                    } ${
                      isSelected
                        ? 'ring-2 ring-forest-slate dark:ring-luminous-mint border-transparent shadow-sm'
                        : ''
                    }`}
                  >
                    <span className={`material-symbols-outlined text-title-lg ${opt.iconClass}`} aria-hidden="true">
                      {opt.icon}
                    </span>
                    <span className={`font-label text-label-sm ${opt.textClass}`}>
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="officer-remarks"
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Official Officer Remarks *
              </label>
              <textarea
                id="officer-remarks"
                required
                rows={4}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Record findings, survey alignment checks, boundaries consistency, or required corrections..."
                className="w-full px-gutter-md py-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
              />
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 px-gutter-lg py-3.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50"
              >
                <span>{submitting ? 'Submitting...' : 'Submit Verification Verdict'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>

              <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Records immutable entry in Verification Records &amp; Status History.
              </p>
            </div>
          </form>
        </section>
      </div>

      <DocumentViewerModal
        documentId={viewingDoc?.id || null}
        fileName={viewingDoc?.fileName}
        mimeType={viewingDoc?.mimeType}
        customLabel={viewingDoc?.customLabel}
        note={viewingDoc?.note}
        onClose={() => setViewingDoc(null)}
      />

      {showEncumbranceModal && app.property && (
        <div
          className="fixed inset-0 z-[1150] flex items-center justify-center bg-black/50 backdrop-blur-sm p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="encumbrance-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-xl p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h3
                id="encumbrance-modal-title"
                className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Manage Encumbrance Lock — {app.property.surveyNumber}
              </h3>
              <button
                type="button"
                onClick={() => setShowEncumbranceModal(false)}
                className="p-1.5 rounded-full hover:bg-light-surface dark:hover:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEncumbrance} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Encumbrance / Legal Lock Status *
                </label>
                <select
                  value={encStatus}
                  onChange={(e) =>
                    setEncStatus(e.target.value as 'CLEAR' | 'BANK_MORTGAGE' | 'COURT_STAY')
                  }
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                >
                  <option value="CLEAR">CLEAR — Unencumbered Title</option>
                  <option value="BANK_MORTGAGE">BANK MORTGAGE — Active Charge / Boja</option>
                  <option value="COURT_STAY">COURT STAY — Judicial Injunction Lock</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Bank / Court Authority
                  </label>
                  <input
                    type="text"
                    value={encAuthority}
                    onChange={(e) => setEncAuthority(e.target.value)}
                    placeholder="e.g. SBI Pune / Civil Court"
                    className="w-full px-gutter-md py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Order / Loan Reference No.
                  </label>
                  <input
                    type="text"
                    value={encRefNo}
                    onChange={(e) => setEncRefNo(e.target.value)}
                    placeholder="e.g. BOJA-2026-881"
                    className="w-full px-gutter-md py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Charge Amount (INR, optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={encAmount}
                  onChange={(e) => setEncAmount(e.target.value)}
                  placeholder="e.g. 2500000"
                  className="w-full px-gutter-md py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Officer Remarks
                </label>
                <textarea
                  rows={2}
                  value={encRemarks}
                  onChange={(e) => setEncRemarks(e.target.value)}
                  placeholder="Details recorded on Mutate/Other Rights (Itar Hakka) column..."
                  className="w-full px-gutter-md py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEncumbranceModal(false)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEncumbrance}
                  className="px-5 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm disabled:opacity-50"
                >
                  {savingEncumbrance ? 'Updating...' : 'Save Encumbrance Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
