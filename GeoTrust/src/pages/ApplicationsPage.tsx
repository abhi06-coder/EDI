import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { Application, Property, DocumentType } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const ApplicationsPage: React.FC = () => {
  const [applications, setApplications] = useState<Application[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  // New application modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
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
      let documentIds: string[] = [];

      // If a document was attached, upload it first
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

  if (loading) return <LoadingSpinner message="Loading applications..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Verification Applications</h1>
          <p className="text-sm text-gray-500">Track and request official verification of land records</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow-sm transition"
        >
          + New Verification Request
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {applications.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <p className="text-base">No verification requests found.</p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-2 text-trust font-semibold text-sm hover:underline"
            >
              Submit your first request
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">App Reference</th>
                  <th className="px-6 py-3">Property Survey</th>
                  <th className="px-6 py-3">District</th>
                  <th className="px-6 py-3">Submission Date</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-semibold text-gray-900">
                      {app.applicationNumber}
                    </td>
                    <td className="px-6 py-4">{app.property?.surveyNumber || 'N/A'}</td>
                    <td className="px-6 py-4">{app.property?.district || 'N/A'}</td>
                    <td className="px-6 py-4 text-xs">
                      {new Date(app.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {app.status === 'ADDITIONAL_INFO_REQUIRED' ? (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="inline-block px-3 py-1 bg-orange-100 text-orange-800 hover:bg-orange-200 rounded-lg text-xs font-semibold transition"
                        >
                          Submit Info →
                        </Link>
                      ) : (
                        <Link
                          to={`/applications/${app.id}/track`}
                          className="text-xs font-semibold text-navy hover:underline"
                        >
                          Track History →
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal for new application */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-gray-900 text-lg">Apply for Verification</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateApplication} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Registered Property *
                </label>
                <select
                  required
                  value={selectedPropertyId}
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
                >
                  <option value="">-- Choose Parcel --</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      Survey {p.surveyNumber} - {p.district} ({p.area} {p.areaUnit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Upload Supporting Document (PDF / JPG / PNG ≤ 10MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
                >
                  <option value="PROPERTY_RECORD">Property Record (7/12 / 8A)</option>
                  <option value="OWNERSHIP_DOCUMENT">Ownership Document / Sale Deed</option>
                  <option value="TAX_RECEIPT">Tax Receipt</option>
                  <option value="SURVEY_MAP">Survey Map</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Remarks / Purpose
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Verification for partition / sale clearance"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
