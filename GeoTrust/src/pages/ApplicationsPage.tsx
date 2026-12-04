import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { Application, Property, DocumentType, DocumentItem } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

<<<<<<< HEAD
const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'RESUBMITTED', label: 'Resubmitted' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'ADDITIONAL_INFO_REQUIRED', label: 'Info Required' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
=======
interface QueuedUpload {
  localId: string;
  file: File;
  documentType: DocumentType;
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
>>>>>>> 4b1c951 (boundary feat)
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

  useEffect(() => {
    fetchData();
  }, []);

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
      // Ignore if property has no pre-uploaded documents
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
      });
    }
    if (valid.length > 0) {
      setQueuedUploads((prev) => [...prev, ...valid]);
    }
  };

  const setSlotFile = (type: DocumentType, file: File | null) => {
    if (!file) return;
    // Replace existing queued file for that slot type or add new
    setQueuedUploads((prev) => {
      const withoutType = prev.filter((q) => q.documentType !== type);
      return [
        ...withoutType,
        { localId: `${Date.now()}-${Math.random()}`, file, documentType: type },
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
<<<<<<< HEAD
      const documentIds: string[] = [];

      if (file) {
        const uploadRes = await documentService.uploadDocument(file, docType, selectedPropertyId);
        if (uploadRes.success && uploadRes.data) {
          documentIds.push(uploadRes.data.id);
        }
      }
=======
      const uploadedIds = await Promise.all(
        queuedUploads.map(async (item) => {
          const uploadRes = await documentService.uploadDocument(
            item.file,
            item.documentType,
            selectedPropertyId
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
>>>>>>> 4b1c951 (boundary feat)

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
<<<<<<< HEAD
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
=======
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Verification Applications</h1>
          <p className="text-sm text-gray-500">
            Track and request official verification of land records
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow-sm transition"
        >
          + New Verification Request
        </button>
      </div>
>>>>>>> 4b1c951 (boundary feat)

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
                    className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                  >
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {app.applicationNumber}
                    </td>
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {app.property?.surveyNumber || 'N/A'}
                    </td>
                    <td className="py-4 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {app.property?.district || 'N/A'}
                    </td>
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {new Date(app.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="py-4 px-gutter-md">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="py-4 px-gutter-md text-right whitespace-nowrap">
                      {app.status === 'ADDITIONAL_INFO_REQUIRED' ? (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-warm-sand text-on-warm-sand dark:bg-warm-gold/20 dark:text-warm-gold border border-warm-gold/40 font-label text-label-sm hover:opacity-90 transition-opacity"
                        >
                          <span>Submit Info</span>
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            arrow_forward
                          </span>
                        </Link>
                      ) : (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald dark:hover:border-luminous-mint transition-colors"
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

      {/* Modal for New Verification Request */}
      {showModal && (
<<<<<<< HEAD
        <div className="fixed inset-0 bg-forest-slate/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline rounded-xl max-w-lg w-full p-gutter-lg md:p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
            <div className="flex justify-between items-center border-b border-light-outline dark:border-dark-outline pb-3">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Apply for Verification
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Attach a supporting document and submit for officer review
                </p>
              </div>
=======
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-gray-900 text-lg">Apply for Verification</h3>
>>>>>>> 4b1c951 (boundary feat)
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface dark:hover:bg-dark-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
                {modalError}
              </div>
            )}

<<<<<<< HEAD
            <form onSubmit={handleCreateApplication} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
=======
            <form onSubmit={handleCreateApplication} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
>>>>>>> 4b1c951 (boundary feat)
                  Select Registered Property *
                </label>
                <select
                  required
                  value={selectedPropertyId}
<<<<<<< HEAD
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
=======
                  onChange={(e) => handlePropertyChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
>>>>>>> 4b1c951 (boundary feat)
                >
                  <option value="">-- Choose Parcel --</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      Survey {p.surveyNumber} - {p.district} ({p.area} {p.areaUnit})
                    </option>
                  ))}
                </select>
              </div>

<<<<<<< HEAD
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Upload Supporting Document (PDF / JPG / PNG ≤ 10MB)
                </label>
                <div className="p-3 rounded-md border border-dashed border-mint-emerald/50 bg-soft-sage/40 dark:bg-dark-surface">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                    className="w-full font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant file:mr-4 file:py-1.5 file:px-4 file:rounded-full file:border-0 file:font-label file:text-label-sm file:bg-forest-slate file:text-on-forest-slate dark:file:bg-luminous-mint dark:file:text-on-luminous-mint hover:file:opacity-90 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                >
                  <option value="PROPERTY_RECORD">Property Record (7/12 / 8A)</option>
                  <option value="OWNERSHIP_DOCUMENT">Ownership Document / Sale Deed</option>
                  <option value="TAX_RECEIPT">Tax Receipt</option>
                  <option value="SURVEY_MAP">Survey Map</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
=======
              {/* 1. Necessary Documents Checklist */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-gray-800">
                    Necessary Documents Checklist (PDF / JPG / PNG ≤ 10 MB)
                  </label>
                  <span className="text-xs text-gray-500">
                    {queuedUploads.length + selectedExistingDocIds.length} attached
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {NECESSARY_DOC_SLOTS.map((slot) => {
                    const matched = queuedUploads.find((q) => q.documentType === slot.type);
                    return (
                      <div
                        key={slot.type}
                        className={`p-3 rounded-lg border text-xs space-y-2 ${
                          matched
                            ? 'bg-emerald-50/60 border-emerald-300'
                            : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-gray-800">
                              {slot.label}{' '}
                              {slot.required && <span className="text-red-500">*</span>}
                            </p>
                            <p className="text-[11px] text-gray-500">{slot.hint}</p>
                          </div>
                          {matched && (
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedUploads((prev) =>
                                  prev.filter((q) => q.localId !== matched.localId)
                                )
                              }
                              className="text-red-600 hover:text-red-800 font-bold"
                            >
                              &times;
                            </button>
                          )}
                        </div>

                        {matched ? (
                          <p className="text-[11px] font-medium text-emerald-800 truncate">
                            Attached: {matched.file.name} (
                            {(matched.file.size / 1024).toFixed(0)} KB)
                          </p>
                        ) : (
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer px-2.5 py-1 bg-white border border-gray-300 hover:bg-gray-100 rounded font-medium text-gray-700">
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
                            <label className="cursor-pointer px-2.5 py-1 bg-white border border-gray-300 hover:bg-gray-100 rounded font-medium text-gray-700">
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
                    ? 'border-trust bg-emerald-50/50'
                    : 'border-gray-300 bg-gray-50/60'
                }`}
              >
                <p className="text-xs font-medium text-gray-700">
                  Drag &amp; drop additional supporting files here, or{' '}
                  <label className="text-trust font-semibold cursor-pointer hover:underline">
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
                          className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-gray-200 text-xs"
                        >
                          <span className="truncate font-medium text-gray-700">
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
                              className="border border-gray-300 rounded px-1.5 py-0.5 text-[11px]"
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
                              className="text-red-600 font-bold"
                            >
                              &times;
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* 3. Reuse Previously Uploaded Documents for this Property */}
              {existingDocs.length > 0 && (
                <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-lg space-y-2">
                  <p className="text-xs font-semibold text-navy">
                    Attach Existing Documents Already Uploaded for This Property
                  </p>
                  <div className="space-y-1">
                    {existingDocs.map((doc) => (
                      <label
                        key={doc.id}
                        className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedExistingDocIds.includes(doc.id)}
                          onChange={() => toggleExistingDoc(doc.id)}
                          className="rounded border-gray-300 text-trust focus:ring-trust"
                        />
                        <span className="font-medium">{doc.fileName}</span>
                        <span className="text-gray-400">({doc.documentType})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
>>>>>>> 4b1c951 (boundary feat)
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
                  className="px-gutter-md py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-gutter-lg py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 disabled:opacity-50"
                >
<<<<<<< HEAD
                  <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
=======
                  {submitting ? 'Uploading & Submitting...' : 'Submit Application'}
>>>>>>> 4b1c951 (boundary feat)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
