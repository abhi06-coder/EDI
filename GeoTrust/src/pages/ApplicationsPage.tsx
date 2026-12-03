import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { Application, Property, DocumentType } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'RESUBMITTED', label: 'Resubmitted' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'ADDITIONAL_INFO_REQUIRED', label: 'Info Required' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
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
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<DocumentType>('PROPERTY_RECORD');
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

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!selectedPropertyId) {
      setModalError('Please select a property parcel');
      return;
    }

    setSubmitting(true);
    try {
      const documentIds: string[] = [];

      if (file) {
        const uploadRes = await documentService.uploadDocument(file, docType, selectedPropertyId);
        if (uploadRes.success && uploadRes.data) {
          documentIds.push(uploadRes.data.id);
        }
      }

      const res = await applicationService.submitApplication({
        propertyId: selectedPropertyId,
        applicantRemarks: remarks,
        documentIds,
      });

      if (res.success) {
        setShowModal(false);
        setRemarks('');
        setFile(null);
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

            <form onSubmit={handleCreateApplication} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Select Registered Property *
                </label>
                <select
                  required
                  value={selectedPropertyId}
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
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
                  <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
