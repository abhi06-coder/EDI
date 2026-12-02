import React from 'react';
import { ApplicationStatus, DocumentReviewStatus } from '../../types';

interface StatusBadgeProps {
  status: ApplicationStatus | DocumentReviewStatus | string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const getBadgeStyle = () => {
    switch (status) {
      case 'APPROVED':
      case 'ACCEPTED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'UNDER_REVIEW':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'SUBMITTED':
      case 'PENDING':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'ADDITIONAL_INFO_REQUIRED':
        return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'RESUBMITTED':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const formatLabel = (val: string) => {
    return val.replace(/_/g, ' ');
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getBadgeStyle()} ${className}`}
    >
      {formatLabel(status)}
    </span>
  );
};
