import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { useAuth } from '../context/AuthContext';
import { DocumentType } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const TrackApplicationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [data, setData] = useState<{
    applicationNumber: string;
    propertyId: string;
    currentStatus: string;
    history: { status: string; date: string; remarks?: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Resubmission form state
  const [remarks, setRemarks] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<DocumentType>('OTHER');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (id) fetchTrackData(id);
  }, [id]);

  const fetchTrackData = async (appId: string) => {
    try {
      const res = await applicationService.trackApplication(appId);
      if (res.data) setData(res.data);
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

    if (!remarks.trim() && !file) {
      setSubmitError('Please provide clarification remarks or attach a supporting document.');
      return;
    }

    setSubmitting(true);
    try {
      const documentIds: string[] = [];
      if (file) {
        const uploadRes = await documentService.uploadDocument(file, docType, data.propertyId);
        if (uploadRes.success && uploadRes.data) {
          documentIds.push(uploadRes.data.id);
        }
      }

      const res = await applicationService.resubmitApplication(id, {
        remarks: remarks.trim() || undefined,
        documentIds,
      });

      if (res.success) {
        setRemarks('');
        setFile(null);
        setSubmitSuccess('Additional information submitted! Your application is now marked as RESUBMITTED.');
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

  if (loading) return <LoadingSpinner message="Loading application lifecycle..." />;
  if (!data) return <div className="p-8 text-center text-red-500">Application not found</div>;

  const needsInfo = data.currentStatus === 'ADDITIONAL_INFO_REQUIRED';
  const latestRemark =
    data.history.length > 0 ? data.history[data.history.length - 1].remarks : null;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Application Status History</h1>
          <p className="text-sm font-mono text-gray-500 mt-1">Ref: {data.applicationNumber}</p>
        </div>
        <div className="flex items-center space-x-3">
          <StatusBadge status={data.currentStatus} />
          <Link
            to="/applications"
            className="text-xs text-navy font-semibold hover:underline"
          >
            ← Back
          </Link>
        </div>
      </div>

      {submitSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl">
          {submitSuccess}
        </div>
      )}

      {/* Citizen Additional Info Submission Form */}
      {needsInfo && user?.role === 'USER' && (
        <div className="bg-orange-50/70 p-6 sm:p-8 rounded-xl border border-orange-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-bold text-orange-900">
              Additional Information Requested
            </h2>
            {latestRemark && (
              <p className="text-sm text-orange-800 mt-1 bg-white/80 p-3 rounded-lg border border-orange-200">
                <span className="font-semibold">Officer Remarks:</span> {latestRemark}
              </p>
            )}
          </div>

          {submitError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
              {submitError}
            </div>
          )}

          <form onSubmit={handleResubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Your Response / Clarification *
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Provide the requested clarification or details..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-trust"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Attach Additional Document (Optional)
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-white file:text-gray-700 hover:file:bg-gray-100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-trust"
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
                className="px-5 py-2.5 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
              >
                {submitting ? 'Resubmitting...' : 'Submit Additional Info & Resubmit'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white p-6 sm:p-8 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-gray-900 text-sm mb-6 uppercase tracking-wider">
          Verification Timeline
        </h3>

        <div className="relative border-l-2 border-gray-200 ml-4 space-y-8 pb-4">
          {data.history && data.history.length > 0 ? (
            data.history.map((item, idx) => (
              <div key={idx} className="relative pl-6">
                <div className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-trust border-4 border-white shadow-sm" />

                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <StatusBadge status={item.status} />
                    <span className="text-xs text-gray-400">
                      {new Date(item.date).toLocaleString()}
                    </span>
                  </div>
                  {item.remarks && (
                    <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100 mt-2">
                      {item.remarks}
                    </p>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="pl-6 text-sm text-gray-500">No transition history logged yet.</div>
          )}
        </div>
      </div>
    </div>
  );
};
