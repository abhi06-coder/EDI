import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { DocumentItem, DocumentType, Property } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { KycBadge } from '../components/common/KycBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';
import { VerificationCertificateModal } from '../components/common/VerificationCertificateModal';
import { PropertyMap } from '../components/map/PropertyMap';

export const PropertiesPage: React.FC = () => {
  const { user } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [certificateProp, setCertificateProp] = useState<Property | null>(null);
  const [docsModalProp, setDocsModalProp] = useState<Property | null>(null);
  const [propDocs, setPropDocs] = useState<DocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [deletionModalProp, setDeletionModalProp] = useState<Property | null>(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [deletionSubmitting, setDeletionSubmitting] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [uploadDocType, setUploadDocType] =
    useState<DocumentType>('PROPERTY_RECORD');
  const [uploadDocLabel, setUploadDocLabel] = useState('');
  const [uploadDocNote, setUploadDocNote] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const handleCloseDocModal = useCallback(() => {
    setViewingDoc(null);
  }, []);

  const isClaimSettled = (prop: Property) =>
    Boolean(
      prop.acquisitionClaims?.some((c) =>
        [
          'APPROVED_FOR_PAYOUT',
          'DISBURSED_UTR',
          'APPROVED_FOR_DISBURSAL',
          'DISBURSED',
        ].includes(c.payoutStatus)
      )
    );

  const activeAcqWarningProps = useMemo(
    () =>
      properties.filter(
        (p) =>
          p.encumbranceStatus === 'GOVT_ACQUISITION_FREEZE' && !isClaimSettled(p)
      ),
    [properties]
  );

  const settledAcqProps = useMemo(
    () => properties.filter((p) => isClaimSettled(p)),
    [properties]
  );

  const handleUploadPropertyDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docsModalProp || !uploadFile) return;
    setUploadingDoc(true);
    try {
      const res = await documentService.uploadDocument(
        uploadFile,
        uploadDocType,
        docsModalProp.id,
        uploadDocLabel,
        uploadDocNote
      );
      if (res.success && res.data) {
        setPropDocs((prev) => [res.data!, ...prev]);
        setUploadFile(null);
        setUploadDocLabel('');
        setUploadDocNote('');
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      const res = await propertyService.getProperties(1, 50);
      if (res.data) {
        setProperties(res.data);
        if (res.data.length > 0) {
          setSelectedProperty(res.data[0]);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openDocsModal = async (prop: Property) => {
    setDocsModalProp(prop);
    setPropDocs([]);
    setLoadingDocs(true);
    try {
      const res = await propertyService.getPropertyById(prop.id);
      if (res.success && res.data?.documents) {
        setPropDocs(res.data.documents);
      }
    } catch {
      setPropDocs([]);
    } finally {
      setLoadingDocs(false);
    }
  };

  const openDeletionModal = (prop: Property) => {
    setDeletionModalProp(prop);
    setDeletionReason('');
    setDeletionError(null);
  };

  const closeDeletionModal = () => {
    if (deletionSubmitting) return;
    setDeletionModalProp(null);
    setDeletionReason('');
    setDeletionError(null);
  };

  const handleSubmitDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletionModalProp) return;

    const trimmed = deletionReason.trim();
    if (trimmed.length < 10) {
      setDeletionError('Please provide a clear deletion reason of at least 10 characters.');
      return;
    }

    setDeletionSubmitting(true);
    setDeletionError(null);
    try {
      const res = await propertyService.requestDeletion(deletionModalProp.id, trimmed);
      if (res.success && res.data) {
        setProperties((prev) =>
          prev.map((p) => (p.id === deletionModalProp.id ? { ...p, ...res.data } : p))
        );
        setFeedbackMessage(
          `Deletion request submitted for Survey ${deletionModalProp.surveyNumber}. A verification officer will review it shortly.`
        );
        setDeletionModalProp(null);
        setDeletionReason('');
      } else {
        setDeletionError(res.message || 'Failed to submit deletion request.');
      }
    } catch (err: any) {
      setDeletionError(
        err.response?.data?.message || 'Failed to submit deletion request.'
      );
    } finally {
      setDeletionSubmitting(false);
    }
  };

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return properties;
    return properties.filter((p) =>
      [p.surveyNumber, p.propertyType, p.district, p.state, p.village, p.address]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [properties, searchQuery]);

  const getTypeBadgeClass = (type: string) => {
    const normalized = type.toUpperCase();
    if (normalized === 'AGRICULTURAL') {
      return 'bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold';
    }
    if (normalized === 'COMMERCIAL' || normalized === 'INDUSTRIAL') {
      return 'bg-soft-sky text-on-soft-sky dark:bg-soft-sky/15 dark:text-soft-sky';
    }
    return 'bg-soft-sage text-on-soft-sage dark:bg-luminous-mint/15 dark:text-luminous-mint';
  };

  if (loading) return <LoadingSpinner message="Loading properties..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Header Row */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Property Records
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Manage and view your registered land parcels
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm shrink-0">
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Survey No. or Location..."
              aria-label="Search Survey No. or Location"
              className="w-full sm:w-64 pl-10 pr-gutter-md py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
            />
          </div>

          <Link
            to="/properties/add"
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add New Property</span>
          </Link>
        </div>
      </header>

      {feedbackMessage && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/75 dark:bg-luminous-mint/15 border border-mint-emerald/40 px-gutter-md py-3 flex items-center justify-between gap-3 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              check_circle
            </span>
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            aria-label="Dismiss message"
            className="font-bold text-lg leading-none px-1"
          >
            &times;
          </button>
        </div>
      )}

      {/* Acquisition Warning / Settled Payout Banners */}
      {activeAcqWarningProps.length > 0 && (
        <div
          role="alert"
          className="rounded-xl bg-warm-sand/80 dark:bg-warm-gold/10 border-2 border-[#EF4444]/55 px-gutter-md py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[#DC2626] dark:text-[#FCA5A5] text-title-lg" aria-hidden="true">
              warning
            </span>
            <div className="text-xs">
              <strong className="font-headline text-sm text-[#991B1B] dark:text-[#FECACA] block">
                Land Affected by Government Acquisition
              </strong>
              <span className="text-light-on-surface dark:text-dark-on-surface">
                Survey {activeAcqWarningProps.map((p) => p.surveyNumber).join(', ')} — submit bank details or file an objection under Govt Acquisitions.
              </span>
            </div>
          </div>
          <Link
            to="/acquisitions"
            className="px-4 py-1.5 rounded-full bg-[#EF4444] text-white font-label text-xs font-semibold shrink-0"
          >
            Review Acquisition &amp; Claim
          </Link>
        </div>
      )}

      {settledAcqProps.length > 0 && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/75 dark:bg-luminous-mint/10 border border-mint-emerald/40 px-gutter-md py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-soft-sage dark:text-luminous-mint"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              check_circle
            </span>
            <span>
              <strong>Payout Settled:</strong> Disbursal approved for Survey{' '}
              {settledAcqProps.map((p) => p.surveyNumber).join(', ')}. Active acquisition warning cleared.
            </span>
          </div>
          <Link to="/acquisitions" className="font-label underline">
            View UTR &amp; Ledger
          </Link>
        </div>
      )}

      {/* Top Hero Map Card */}
      {properties.length > 0 && (
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-title-md text-mint-emerald dark:text-luminous-mint"
                aria-hidden="true"
              >
                public
              </span>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Geographic Distribution
              </h2>
            </div>
            {selectedProperty && selectedProperty.latitude && selectedProperty.longitude ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-soft-sage dark:bg-dark-surface border border-mint-emerald/30 font-mono text-mono-sm text-on-soft-sage dark:text-luminous-mint tabular-nums">
                <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint" aria-hidden="true" />
                <span>
                  Survey {selectedProperty.surveyNumber} •{' '}
                  {Number(selectedProperty.latitude).toFixed(4)}° N,{' '}
                  {Number(selectedProperty.longitude).toFixed(4)}° E
                </span>
              </span>
            ) : (
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Satellite • WGS84
              </span>
            )}
          </div>

          <PropertyMap
            properties={filteredProperties}
            height="340px"
            onMarkerClick={(p) => setSelectedProperty(p)}
          />
        </section>
      )}

      {/* Parcels Directory Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Parcels Directory ({filteredProperties.length})
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Satellite &amp; OSM WGS84
          </span>
        </header>

        {filteredProperties.length === 0 ? (
          <div className="p-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
              home_work
            </span>
            <p className="font-body text-body-md">
              {properties.length === 0
                ? 'No properties registered yet.'
                : 'No properties match your search query.'}
            </p>
            {properties.length === 0 && (
              <Link
                to="/properties/add"
                className="mt-1 font-label text-label-lg text-deep-emerald dark:text-luminous-mint hover:underline"
              >
                Click here to register your first parcel
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline dark:border-dark-outline">
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Survey No.
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Type
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Area
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Location
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    GPS
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant text-right"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                {filteredProperties.map((prop) => {
                  const isDeletionPending = prop.deletionStatus === 'PENDING';
                  const isDeletionRejected = prop.deletionStatus === 'REJECTED';

                  return (
                    <tr
                      key={prop.id}
                      className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                    >
                      <td className="py-4 px-gutter-md">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                              {prop.surveyNumber}
                            </span>
                            {prop.owner?.isKycVerified && (
                              <KycBadge verified compact />
                            )}
                          </div>
                          {prop.ulpin && (
                            <span className="inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-md bg-soft-sage/70 dark:bg-luminous-mint/10 border border-mint-emerald/25 dark:border-luminous-mint/25 font-mono text-[11px] text-deep-emerald dark:text-luminous-mint tabular-nums">
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                fingerprint
                              </span>
                              ULPIN: {prop.ulpin}
                            </span>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={prop.encumbranceStatus || 'CLEAR'} />
                            {prop.occupancyClass && (
                              <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {prop.occupancyClass === 'CLASS_II_RESTRICTED' ? 'Class II' : 'Class I'}
                              </span>
                            )}
                          </div>
                          {isDeletionPending && (
                            <span
                              title={prop.deletionReason || 'Awaiting verification officer review'}
                              className="inline-flex w-fit items-center gap-1 px-2.5 py-0.5 rounded-full bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold font-label text-[11px] font-medium whitespace-nowrap"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                              Deletion Pending Officer Review
                            </span>
                          )}
                          {isDeletionRejected && (
                            <span
                              title={
                                prop.deletionOfficerRemarks
                                  ? `Officer Remarks: ${prop.deletionOfficerRemarks}`
                                  : 'Deletion request rejected by officer'
                              }
                              className="inline-flex w-fit items-center gap-1 px-2.5 py-0.5 rounded-full bg-soft-coral/70 dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral font-label text-[11px]"
                            >
                              Deletion Rejected
                              {prop.deletionOfficerRemarks
                                ? `: ${prop.deletionOfficerRemarks}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-gutter-md whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm ${getTypeBadgeClass(
                            prop.propertyType
                          )}`}
                        >
                          {prop.propertyType}
                        </span>
                      </td>
                      <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                        {prop.area} {prop.areaUnit}
                      </td>
                      <td className="py-4 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                        {prop.village ? `${prop.village}, ` : ''}
                        {prop.district}, {prop.state}
                      </td>
                      <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                        {prop.latitude && prop.longitude
                          ? `${Number(prop.latitude).toFixed(4)}, ${Number(prop.longitude).toFixed(4)}`
                          : 'Not Set'}
                      </td>
                      <td className="py-4 px-gutter-md">
                        <div className="flex items-center justify-end gap-2">
                          {prop.applications?.some((a) => a.status === 'APPROVED') ? (
                            <button
                              type="button"
                              onClick={() => setCertificateProp(prop)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/40 text-on-soft-sage dark:text-luminous-mint font-label text-label-sm hover:opacity-90 whitespace-nowrap"
                            >
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                workspace_premium
                              </span>
                              <span>Certificate</span>
                            </button>
                          ) : (
                            <Link
                              to={`/applications?propertyId=${prop.id}`}
                              className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-sm transition-transform duration-state-change hover:-translate-y-0.5"
                            >
                              Verify
                            </Link>
                          )}

                          <button
                            type="button"
                            onClick={() => openDocsModal(prop)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition-colors whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              folder_open
                            </span>
                            <span>Docs</span>
                          </button>

                          <button
                            type="button"
                            disabled={isDeletionPending}
                            onClick={() => openDeletionModal(prop)}
                            title={
                              isDeletionPending
                                ? 'Deletion request already pending officer review'
                                : 'Submit parcel deletion request for officer approval'
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-on-soft-coral/35 bg-soft-coral/35 dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral font-label text-label-sm hover:bg-soft-coral/65 dark:hover:bg-soft-coral/25 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              delete_outline
                            </span>
                            <span>
                              {isDeletionPending ? 'Pending Review' : 'Request Deletion'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Citizen Deletion Request Modal */}
      {deletionModalProp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deletion-modal-title"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/65 backdrop-blur-sm"
          onClick={closeDeletionModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h3
                  id="deletion-modal-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Request Parcel Deletion
                </h3>
                <p className="font-mono text-mono-sm text-deep-emerald dark:text-luminous-mint">
                  Survey No. {deletionModalProp.surveyNumber} •{' '}
                  {deletionModalProp.village ? `${deletionModalProp.village}, ` : ''}
                  {deletionModalProp.district}, {deletionModalProp.state}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDeletionModal}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface dark:hover:bg-dark-surface"
              >
                &times;
              </button>
            </header>

            <div className="rounded-lg bg-warm-sand/60 dark:bg-warm-gold/10 border border-[#F59E0B]/40 p-3 font-body text-body-sm text-on-warm-sand dark:text-warm-gold">
              To maintain land registry integrity, parcel removal requires Verification Officer approval. Once approved, the parcel record and its GIS boundary will be permanently deleted.
            </div>

            {deletionError && (
              <div className="rounded-lg bg-soft-coral dark:bg-soft-coral/20 border border-on-soft-coral/35 p-3 font-body text-body-sm text-on-soft-coral dark:text-soft-coral">
                {deletionError}
              </div>
            )}

            <form onSubmit={handleSubmitDeletionRequest} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="deletion-reason-input"
                    className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Reason for Deletion *
                  </label>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {deletionReason.trim().length}/10 min characters
                  </span>
                </div>
                <textarea
                  id="deletion-reason-input"
                  rows={4}
                  required
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  placeholder="e.g. Duplicate entry / Incorrect survey sub-division / Wrong boundary coordinates submitted"
                  className="w-full px-gutter-md py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline dark:border-dark-outline">
                <button
                  type="button"
                  disabled={deletionSubmitting}
                  onClick={closeDeletionModal}
                  className="px-gutter-md py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletionSubmitting || deletionReason.trim().length < 10}
                  className="px-gutter-lg py-2 rounded-full bg-[#EF4444] text-white font-label text-label-sm shadow-sm hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {deletionSubmitting ? 'Submitting Request...' : 'Submit Deletion Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {docsModalProp && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/65 backdrop-blur-sm"
          onClick={() => setDocsModalProp(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Parcel Documents
                </h3>
                <p className="font-mono text-xs text-deep-emerald dark:text-luminous-mint">
                  Survey No. {docsModalProp.surveyNumber} • {docsModalProp.district}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocsModalProp(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface"
              >
                &times;
              </button>
            </header>

            {loadingDocs ? (
              <p className="py-6 text-center text-xs text-light-on-surface-variant">
                Loading parcel documents...
              </p>
            ) : propDocs.length === 0 ? (
              <p className="py-6 text-center text-xs text-light-on-surface-variant">
                No documents uploaded for this parcel yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                {propDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs truncate">
                        {doc.customLabel ? `${doc.customLabel} (${doc.fileName})` : doc.fileName}
                      </p>
                      <span className="text-[11px] text-light-on-surface-variant block">
                        {doc.documentType} • {doc.reviewStatus}
                        {doc.note ? ` • ${doc.note}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingDoc(doc)}
                      className="px-3 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shrink-0"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleUploadPropertyDoc}
              className="pt-3 border-t border-light-outline dark:border-dark-outline flex flex-col gap-2 text-xs"
            >
              <span className="font-label font-semibold text-deep-emerald dark:text-luminous-mint">
                Upload Additional Document
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={uploadDocType}
                  onChange={(e) => setUploadDocType(e.target.value as DocumentType)}
                  className="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
                >
                  <option value="PROPERTY_RECORD">7/12 Extract</option>
                  <option value="OWNERSHIP_DOCUMENT">Sale Deed</option>
                  <option value="TAX_RECEIPT">Tax Receipt</option>
                  <option value="SURVEY_MAP">Survey Map</option>
                  <option value="NA_ORDER">NA Order</option>
                  <option value="OTHER">Other</option>
                </select>
                <input
                  type="text"
                  value={uploadDocLabel}
                  onChange={(e) => setUploadDocLabel(e.target.value)}
                  placeholder="Document Label (e.g. Mutated 7/12)"
                  className="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
                />
              </div>
              <input
                type="text"
                value={uploadDocNote}
                onChange={(e) => setUploadDocNote(e.target.value)}
                placeholder="Optional note..."
                className="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
              />
              <div className="flex items-center justify-between gap-2">
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="text-[11px] flex-1"
                />
                <button
                  type="submit"
                  disabled={!uploadFile || uploadingDoc}
                  className="px-4 py-1.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label font-semibold disabled:opacity-45"
                >
                  {uploadingDoc ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentViewerModal
        documentId={viewingDoc?.id || null}
        fileName={viewingDoc?.fileName}
        mimeType={viewingDoc?.mimeType}
        customLabel={viewingDoc?.customLabel}
        note={viewingDoc?.note}
        onClose={handleCloseDocModal}
      />

      {certificateProp && (
        <VerificationCertificateModal
          isOpen={Boolean(certificateProp)}
          onClose={() => setCertificateProp(null)}
          applicationNumber={
            certificateProp.applications?.find((a) => a.status === 'APPROVED')
              ?.applicationNumber || `GT-CERT-${certificateProp.surveyNumber}`
          }
          surveyNumber={certificateProp.surveyNumber}
          ulpin={certificateProp.ulpin}
          propertyId={certificateProp.id}
          propertyType={certificateProp.propertyType}
          ownerName={
            certificateProp.owner?.fullName ||
            user?.fullName ||
            'Verified Landowner'
          }
          ownerKycVerified={
            certificateProp.owner?.isKycVerified ?? user?.isKycVerified
          }
          area={certificateProp.area}
          areaUnit={certificateProp.areaUnit}
          village={certificateProp.village}
          taluka={certificateProp.taluka}
          district={certificateProp.district}
          state={certificateProp.state}
          boundary={certificateProp.boundary}
          latitude={certificateProp.latitude}
          longitude={certificateProp.longitude}
          approvedAt={certificateProp.updatedAt}
        />
      )}
    </div>
  );
};
