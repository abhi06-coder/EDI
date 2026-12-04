import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { Application, VerificationDecision } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';
<<<<<<< HEAD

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
=======
>>>>>>> 4b1c951 (boundary feat)

export const ReviewApplicationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [app, setApp] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<VerificationDecision>('RECOMMEND_APPROVAL');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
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
        navigate('/officer/dashboard');
      } else {
        setError(res.message || 'Review submission failed');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error recording review');
    } finally {
      setSubmitting(false);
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
            to="/officer/dashboard"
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

<<<<<<< HEAD
      {/* Split Audit Workspace (56% Evidence / 44% Decision) */}
      <div className="grid grid-cols-1 lg:grid-cols-[56fr_44fr] gap-gutter-lg items-start">
        {/* Left Column Stack */}
        <div className="flex flex-col gap-gutter-lg">
          {/* Parcel & GIS Location */}
          <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Parcel &amp; GIS Location
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {app.property?.district}, {app.property?.state}
              </span>
=======
      {/* Parcel & Applicant Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-3">
          <h3 className="font-bold text-gray-900 text-sm border-b pb-2">Property Parcel Details</h3>
          <p className="text-sm"><span className="text-gray-500">Survey Number:</span> <span className="font-semibold">{app.property?.surveyNumber}</span></p>
          <p className="text-sm"><span className="text-gray-500">Type:</span> {app.property?.propertyType}</p>
          <p className="text-sm"><span className="text-gray-500">Area:</span> {app.property?.area} {app.property?.areaUnit}</p>
          <p className="text-sm"><span className="text-gray-500">District / State:</span> {app.property?.district}, {app.property?.state}</p>
          <p className="text-sm"><span className="text-gray-500">Address:</span> {app.property?.address}</p>
          {app.property?.latitude && (
            <p className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded">
              GPS: {app.property.latitude}, {app.property.longitude}
            </p>
          )}
          {app.property && (app.property.latitude || (app.property.boundary && app.property.boundary.length >= 3)) && (
            <div className="pt-2">
              <PropertyMap properties={[app.property]} height="200px" zoom={15} />
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-3">
          <h3 className="font-bold text-gray-900 text-sm border-b pb-2">Applicant Information</h3>
          <p className="text-sm"><span className="text-gray-500">Full Name:</span> <span className="font-semibold">{app.applicant?.fullName}</span></p>
          <p className="text-sm"><span className="text-gray-500">Email:</span> {app.applicant?.email}</p>
          <p className="text-sm"><span className="text-gray-500">Submitted At:</span> {new Date(app.submittedAt).toLocaleString()}</p>
          {app.applicantRemarks && (
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs text-gray-700">
              <span className="font-semibold">Applicant Remarks:</span> {app.applicantRemarks}
>>>>>>> 4b1c951 (boundary feat)
            </div>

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
              <PropertyMap properties={[app.property]} height="220px" zoom={13} />
            )}

            <div className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-col gap-1">
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <strong className="font-label text-light-on-surface dark:text-dark-on-surface">
                  Address:
                </strong>{' '}
                {app.property?.address}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <strong className="font-label text-light-on-surface dark:text-dark-on-surface">
                  Applicant:
                </strong>{' '}
                {app.applicant?.fullName} ({app.applicant?.email}) • Submitted{' '}
                {new Date(app.submittedAt).toLocaleString()}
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

                    <button
                      type="button"
                      disabled={openingDocId === doc.id}
                      onClick={async () => {
                        setOpeningDocId(doc.id);
                        try {
                          await documentService.openDocument(doc.id);
                        } catch (err: any) {
                          console.error('Failed to open document:', err);
                          alert(
                            err?.message ||
                              err?.response?.data?.message ||
                              'Unable to open document file'
                          );
                        } finally {
                          setOpeningDocId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition-colors disabled:opacity-60 shrink-0"
                    >
                      {openingDocId === doc.id ? (
                        <>
                          <span className="w-3 h-3 border-2 border-mint-emerald border-t-transparent rounded-full animate-spin" />
                          <span>Opening...</span>
                        </>
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            visibility
                          </span>
                          <span>View File</span>
                        </>
                      )}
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
    </div>
  );
};
