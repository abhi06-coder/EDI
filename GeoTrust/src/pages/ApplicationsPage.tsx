import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { Application, Property, DocumentType, DocumentItem } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'RESUBMITTED', label: 'Resubmitted' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'ADDITIONAL_INFO_REQUIRED', label: 'Info Required' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
];

interface QueuedUpload {
  localId: string;
  file: File;
  documentType: DocumentType;
  customLabel: string;
  note: string;
}

const NECESSARY_DOC_SLOTS: {
  type: DocumentType;
  label: string;
  hint: string;
  required?: boolean;
}[] = [
  {
    type: 'PROPERTY_RECORD',
    label: 'Property Record (7/12 / 8A / Khata)',
    hint: 'Latest land revenue extract',
    required: true,
  },
  {
    type: 'OWNERSHIP_DOCUMENT',
    label: 'Ownership Document / Sale Deed',
    hint: 'Registered deed or title proof',
    required: true,
  },
  {
    type: 'TAX_RECEIPT',
    label: 'Latest Tax Receipt',
    hint: 'Municipal or land tax receipt',
  },
  {
    type: 'SURVEY_MAP',
    label: 'Survey Map / Parcel Sketch',
    hint: 'Official boundary sketch if available',
  },
];

export const ApplicationsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialPropertyId = searchParams.get('propertyId') || '';

  const [applications, setApplications] = useState<Application[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>('ALL');

  // New application modal state
  const [showModal, setShowModal] = useState(Boolean(initialPropertyId));
  const [selectedPropertyId, setSelectedPropertyId] = useState(initialPropertyId);
  const [remarks, setRemarks] = useState('');
  const [queuedUploads, setQueuedUploads] = useState<QueuedUpload[]>([]);
  const [existingDocs, setExistingDocs] = useState<DocumentItem[]>([]);
  const [selectedExistingDocIds, setSelectedExistingDocIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (initialPropertyId) {
      handlePropertyChange(initialPropertyId);
    }
  }, [initialPropertyId]);

  const fetchData = async () => {
    try {
      const [appRes, propRes] = await Promise.all([
        applicationService.getApplications(),
        propertyService.getProperties(1, 100),
      ]);
      if (appRes.data) setApplications(appRes.data);
      if (propRes.data) setProperties(propRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePropertyChange = async (propertyId: string) => {
    setSelectedPropertyId(propertyId);
    setExistingDocs([]);
    setSelectedExistingDocIds([]);
    if (!propertyId) return;

    try {
      const res = await propertyService.getPropertyById(propertyId);
      if (res.data?.documents) {
        setExistingDocs(res.data.documents);
      }
    } catch {
      // Property may not have pre-uploaded documents
    }
  };

  const addFilesToQueue = (files: FileList | File[], type: DocumentType = 'OTHER') => {
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png'];
    const valid: QueuedUpload[] = [];
    for (const f of Array.from(files)) {
      const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
      if (!allowed.includes(ext)) {
        setModalError(`Skipped "${f.name}": only PDF, JPG, JPEG, PNG are allowed.`);
        continue;
      }
      if (f.size > 10 * 1024 * 1024) {
        setModalError(`Skipped "${f.name}": exceeds 10 MB limit.`);
        continue;
      }
      valid.push({
        localId: `${Date.now()}-${Math.random()}`,
        file: f,
        documentType: type,
        customLabel: '',
        note: '',
      });
    }
    if (valid.length > 0) {
      setQueuedUploads((prev) => [...prev, ...valid]);
    }
  };

  const setSlotFile = (type: DocumentType, file: File | null) => {
    if (!file) return;
    setQueuedUploads((prev) => {
      const withoutType = prev.filter((q) => q.documentType !== type);
      return [
        ...withoutType,
        {
          localId: `${Date.now()}-${Math.random()}`,
          file,
          documentType: type,
          customLabel: '',
          note: '',
        },
      ];
    });
  };

  const toggleExistingDoc = (docId: string) => {
    setSelectedExistingDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!selectedPropertyId) {
      setModalError('Please select a property parcel');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedIds = await Promise.all(
        queuedUploads.map(async (item) => {
          const uploadRes = await documentService.uploadDocument(
            item.file,
            item.documentType,
            selectedPropertyId,
            item.customLabel,
            item.note
          );
          return uploadRes.data?.id;
        })
      );

      const documentIds = Array.from(
        new Set([
          ...selectedExistingDocIds,
          ...uploadedIds.filter((id): id is string => Boolean(id)),
        ])
      );

      const res = await applicationService.submitApplication({
        propertyId: selectedPropertyId,
        applicantRemarks: remarks,
        documentIds,
      });

      if (res.success) {
        setShowModal(false);
        setSelectedPropertyId('');
        setRemarks('');
        setQueuedUploads([]);
        setExistingDocs([]);
        setSelectedExistingDocIds([]);
        fetchData();
      } else {
        setModalError(res.message || 'Submission failed');
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Error submitting application');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredApplications = useMemo(() => {
    if (activeFilter === 'ALL') return applications;
    return applications.filter((a) => a.status === activeFilter);
  }, [applications, activeFilter]);

  if (loading) return <LoadingSpinner message="Loading applications..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header & Filter Pills */}
      <header className="flex flex-col gap-gutter-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Verification Applications
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Track and request official verification of land records
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>New Verification Request</span>
          </button>
        </div>

        {/* Status Filter Pills */}
        <div
          role="tablist"
          aria-label="Filter applications by status"
          className="flex flex-wrap items-center gap-gutter-sm"
        >
          {STATUS_FILTERS.map((f) => {
            const count =
              f.key === 'ALL'
                ? applications.length
                : applications.filter((a) => a.status === f.key).length;
            const isActive = activeFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(f.key)}
                className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm transition-colors ${
                  isActive
                    ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                    : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald'
                }`}
              >
                {f.label} ({count})
              </button>
            );
          })}
        </div>
      </header>

      {/* Applications Directory Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
        {filteredApplications.length === 0 ? (
          <div className="p-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
              assignment
            </span>
            <p className="font-body text-body-md">
              {applications.length === 0
                ? 'No verification requests found.'
                : 'No applications match this status filter.'}
            </p>
            {applications.length === 0 && (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="mt-1 font-label text-label-lg text-deep-emerald dark:text-luminous-mint hover:underline"
              >
                Submit your first request
              </button>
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
                    App Reference
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Property Survey
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    District
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Submission Date
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Status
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
                {filteredApplications.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-light-surface/60 dark:hover:bg-dark-surface/60 transition-colors"
                  >
                    <td className="py-3.5 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {app.applicationNumber}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {app.property?.surveyNumber || 'N/A'}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {app.property?.district || 'N/A'}
                    </td>
                    <td className="py-3.5 px-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {new Date(app.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-gutter-md">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="py-3.5 px-gutter-md text-right">
                      {app.status === 'ADDITIONAL_INFO_REQUIRED' ? (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-warm-sand text-on-warm-sand dark:bg-warm-gold/20 dark:text-warm-gold font-label text-label-sm hover:opacity-90 transition"
                        >
                          <span>Submit Info</span>
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            arrow_forward
                          </span>
                        </Link>
                      ) : (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="inline-flex items-center gap-1 font-label text-label-sm text-deep-emerald dark:text-luminous-mint hover:underline"
                        >
                          <span>Track History</span>
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            arrow_forward
                          </span>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal for new application */}
      {showModal && (
        <div
          className="fixed inset-0 bg-forest-slate/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[1150] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-application-title"
        >
          <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl max-w-2xl w-full p-gutter-lg flex flex-col gap-gutter-md my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-light-outline dark:border-dark-outline pb-3">
              <h2
                id="new-application-title"
                className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Apply for Verification
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface dark:hover:bg-dark-surface transition"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateApplication} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Select Registered Property *
                </label>
                <select
                  required
                  value={selectedPropertyId}
                  onChange={(e) => handlePropertyChange(e.target.value)}
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                >
                  <option value="">-- Choose Parcel --</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      Survey {p.surveyNumber} - {p.district} ({p.area} {p.areaUnit})
                    </option>
                  ))}
                </select>
              </div>

              {/* 1. Necessary Documents Checklist */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Necessary Documents Checklist (PDF / JPG / PNG ≤ 10 MB)
                  </label>
                  <span className="font-mono text-mono-sm text-deep-emerald dark:text-luminous-mint">
                    {queuedUploads.length + selectedExistingDocIds.length} attached
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {NECESSARY_DOC_SLOTS.map((slot) => {
                    const matched = queuedUploads.find((q) => q.documentType === slot.type);
                    return (
                      <div
                        key={slot.type}
                        className={`p-3 rounded-lg border text-xs flex flex-col gap-2 ${
                          matched
                            ? 'bg-soft-sage/40 dark:bg-luminous-mint/10 border-mint-emerald/50'
                            : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                              {slot.label}{' '}
                              {slot.required && <span className="text-on-soft-coral">*</span>}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {slot.hint}
                            </p>
                          </div>
                          {matched && (
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedUploads((prev) =>
                                  prev.filter((q) => q.localId !== matched.localId)
                                )
                              }
                              className="text-on-soft-coral dark:text-soft-coral font-bold"
                            >
                              &times;
                            </button>
                          )}
                        </div>

                        {matched ? (
                          <div className="flex flex-col gap-1.5">
                            <p className="text-[11px] font-medium text-deep-emerald dark:text-luminous-mint truncate">
                              Attached: {matched.file.name} (
                              {(matched.file.size / 1024).toFixed(0)} KB)
                            </p>
                            <input
                              type="text"
                              value={matched.customLabel}
                              onChange={(e) =>
                                setQueuedUploads((prev) =>
                                  prev.map((q) =>
                                    q.localId === matched.localId
                                      ? { ...q, customLabel: e.target.value }
                                      : q
                                  )
                                )
                              }
                              placeholder="Document Label / Note (e.g. Mutated 7/12 Extract)"
                              className="w-full px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant text-[11px]"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer px-2.5 py-1 rounded-full bg-forest-slate text-on-forest-slate dark:bg-luminous-mint dark:text-on-luminous-mint font-label text-[11px]">
                              Choose File
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] || null;
                                  setSlotFile(slot.type, f);
                                }}
                              />
                            </label>
                            <label className="cursor-pointer px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] text-light-on-surface dark:text-dark-on-surface">
                              Camera
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] || null;
                                  setSlotFile(slot.type, f);
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Drag & Drop Additional / Multi-File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files.length > 0) {
                    addFilesToQueue(e.dataTransfer.files, 'OTHER');
                  }
                }}
                className={`p-4 border-2 border-dashed rounded-xl text-center transition ${
                  isDragging
                    ? 'border-mint-emerald bg-soft-sage/30 dark:bg-luminous-mint/10'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface'
                }`}
              >
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Drag &amp; drop additional supporting files here, or{' '}
                  <label className="text-deep-emerald dark:text-luminous-mint font-label cursor-pointer hover:underline">
                    browse multiple files
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) addFilesToQueue(e.target.files, 'OTHER');
                      }}
                    />
                  </label>
                </p>

                {queuedUploads.filter(
                  (q) => !NECESSARY_DOC_SLOTS.some((s) => s.type === q.documentType)
                ).length > 0 && (
                  <div className="mt-3 space-y-1.5 text-left">
                    {queuedUploads
                      .filter(
                        (q) => !NECESSARY_DOC_SLOTS.some((s) => s.type === q.documentType)
                      )
                      .map((item) => (
                        <div
                          key={item.localId}
                          className="flex flex-col gap-1.5 bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-2 rounded border border-light-outline dark:border-dark-outline text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-light-on-surface dark:text-dark-on-surface">
                              {item.file.name}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={item.documentType}
                                onChange={(e) =>
                                  setQueuedUploads((prev) =>
                                    prev.map((q) =>
                                      q.localId === item.localId
                                        ? { ...q, documentType: e.target.value as DocumentType }
                                        : q
                                    )
                                  )
                                }
                                className="border border-light-outline-variant dark:border-dark-outline-variant rounded px-1.5 py-0.5 text-[11px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface"
                              >
                                <option value="OTHER">Other</option>
                                <option value="PROPERTY_RECORD">Property Record</option>
                                <option value="OWNERSHIP_DOCUMENT">Ownership Doc</option>
                                <option value="TAX_RECEIPT">Tax Receipt</option>
                                <option value="SURVEY_MAP">Survey Map</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setQueuedUploads((prev) =>
                                    prev.filter((q) => q.localId !== item.localId)
                                  )
                                }
                                className="text-on-soft-coral dark:text-soft-coral font-bold"
                              >
                                &times;
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={item.customLabel}
                            onChange={(e) =>
                              setQueuedUploads((prev) =>
                                prev.map((q) =>
                                  q.localId === item.localId
                                    ? { ...q, customLabel: e.target.value }
                                    : q
                                )
                              )
                            }
                            placeholder="Document Label / Note (optional)"
                            className="w-full px-2 py-1 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-[11px]"
                          />
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* 3. Reuse Previously Uploaded Documents */}
              {existingDocs.length > 0 && (
                <div className="p-3 rounded-lg bg-soft-indigo/40 dark:bg-soft-indigo/10 border border-on-soft-indigo/25 flex flex-col gap-2">
                  <p className="font-label text-label-sm text-on-soft-indigo dark:text-soft-indigo">
                    Attach Existing Documents Already Uploaded for This Property
                  </p>
                  <div className="flex flex-col gap-1">
                    {existingDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 text-xs text-light-on-surface dark:text-dark-on-surface"
                      >
                        <label className="flex items-center gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedExistingDocIds.includes(doc.id)}
                            onChange={() => toggleExistingDoc(doc.id)}
                            className="rounded border-light-outline-variant text-mint-emerald focus:ring-mint-emerald"
                          />
                          <span className="font-medium truncate">
                            {doc.customLabel ? `${doc.customLabel} (${doc.fileName})` : doc.fileName}
                          </span>
                          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                            ({doc.documentType})
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setViewingDoc(doc)}
                          className="px-2.5 py-0.5 rounded-full border border-on-soft-indigo/30 font-label text-[11px] text-on-soft-indigo dark:text-soft-indigo hover:bg-soft-indigo/20 shrink-0"
                        >
                          View
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Remarks / Purpose
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Verification for partition / sale clearance"
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                />
              </div>

              <div className="flex justify-end gap-gutter-sm pt-3 border-t border-light-outline dark:border-dark-outline">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-gutter-md py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-gutter-lg py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm disabled:opacity-50 transition"
                >
                  {submitting ? 'Uploading & Submitting...' : 'Submit Application'}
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
        onClose={() => setViewingDoc(null)}
      />
    </div>
  );
};
