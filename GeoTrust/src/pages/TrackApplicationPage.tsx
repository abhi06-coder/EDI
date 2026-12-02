import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const TrackApplicationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    applicationNumber: string;
    currentStatus: string;
    history: { status: string; date: string; remarks?: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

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

  if (loading) return <LoadingSpinner message="Loading application lifecycle..." />;
  if (!data) return <div className="p-8 text-center text-red-500">Application not found</div>;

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

      <div className="bg-white p-6 sm:p-8 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-gray-900 text-sm mb-6 uppercase tracking-wider">
          Verification Timeline
        </h3>

        <div className="relative border-l-2 border-gray-200 ml-4 space-y-8 pb-4">
          {data.history && data.history.length > 0 ? (
            data.history.map((item, idx) => (
              <div key={idx} className="relative pl-6">
                {/* Status indicator dot */}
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
