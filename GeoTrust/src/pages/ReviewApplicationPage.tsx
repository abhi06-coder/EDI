import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { Application, VerificationDecision } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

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
      <div className="p-8 text-center text-red-500">
        {error || 'Application not found'}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Application Inspection & Verification</h1>
          <p className="text-sm font-mono text-gray-500">Ref: {app.applicationNumber}</p>
        </div>
        <StatusBadge status={app.status} />
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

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
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-3">
          <h3 className="font-bold text-gray-900 text-sm border-b pb-2">Applicant Information</h3>
          <p className="text-sm"><span className="text-gray-500">Full Name:</span> <span className="font-semibold">{app.applicant?.fullName}</span></p>
          <p className="text-sm"><span className="text-gray-500">Email:</span> {app.applicant?.email}</p>
          <p className="text-sm"><span className="text-gray-500">Submitted At:</span> {new Date(app.submittedAt).toLocaleString()}</p>
          {app.applicantRemarks && (
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs text-gray-700">
              <span className="font-semibold">Applicant Remarks:</span> {app.applicantRemarks}
            </div>
          )}
        </div>
      </div>

      {/* Attached Documents */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-gray-900 text-sm mb-4">Attached Documents ({app.applicationDocuments?.length || 0})</h3>
        {app.applicationDocuments && app.applicationDocuments.length > 0 ? (
          <div className="divide-y divide-gray-100">
            {app.applicationDocuments.map(({ document: doc }) => (
              <div key={doc.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-900">{doc.fileName}</p>
                  <p className="text-xs text-gray-500">{doc.documentType} • {new Date(doc.uploadedAt).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center space-x-3">
                  <StatusBadge status={doc.reviewStatus} />
                  <button
                    type="button"
                    disabled={openingDocId === doc.id}
                    onClick={async () => {
                      setOpeningDocId(doc.id);
                      try {
                        await documentService.openDocument(doc.id);
                      } catch (err: any) {
<<<<<<< HEAD
                        alert(err.message || err.response?.data?.message || 'Unable to open document file');
=======
                        console.error('Failed to open document:', err);
                        alert(err?.message || err?.response?.data?.message || 'Unable to open document file');
>>>>>>> 174051424ae0e6e8f1496d399db4117a05b92fdc
                      } finally {
                        setOpeningDocId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-100 hover:bg-gray-200 text-navy text-xs font-semibold rounded-lg transition disabled:opacity-60"
                  >
                    {openingDocId === doc.id ? (
                      <>
                        <span className="w-3 h-3 border-2 border-navy border-t-transparent rounded-full animate-spin" />
                        Opening...
                      </>
                    ) : (
                      'View File'
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 italic">No documents attached with this application.</p>
        )}
      </div>

      {/* Review Form */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-gray-900 text-base mb-4">Officer Verification Decision</h3>
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Decision *
            </label>
            <select
              required
              value={decision}
              onChange={(e) => setDecision(e.target.value as VerificationDecision)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
            >
              <option value="RECOMMEND_APPROVAL">Recommend Approval</option>
              <option value="APPROVED">Approve Application</option>
              <option value="REQUEST_INFORMATION">Request Additional Information</option>
              <option value="RECOMMEND_REJECTION">Recommend Rejection</option>
              <option value="REJECTED">Reject Application</option>
              <option value="IN_PROGRESS">In Progress (Pending Field Inspection)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Official Officer Remarks *
            </label>
            <textarea
              required
              rows={4}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Record findings, survey alignment checks, boundaries consistency, or required corrections..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={() => navigate('/officer/dashboard')}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-navy hover:bg-navy-light text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Verification Verdict'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
