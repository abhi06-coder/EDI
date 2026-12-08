import React from 'react';
import { ApplicationStatus, DocumentReviewStatus } from '../../types';

interface StatusBadgeProps {
  status: ApplicationStatus | DocumentReviewStatus | string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = React.memo(({ status, className = '' }) => {
  const getBadgeStyle = () => {
    switch (status) {
      case 'APPROVED':
      case 'ACCEPTED':
      case 'OFFICER_VERIFIED':
      case 'COMMENCEMENT_APPROVED':
      case 'PLINTH_VERIFIED':
      case 'OCCUPANCY_GRANTED':
      case 'CLEAR':
      case 'DISBURSED':
      case 'DISBURSED_UTR':
      case 'NA_SANCTIONED':
        return {
          pill: 'bg-soft-sage text-on-soft-sage border-mint-emerald/25 dark:bg-luminous-mint/15 dark:text-luminous-mint dark:border-luminous-mint/30',
          dot: 'bg-deep-emerald dark:bg-luminous-mint',
        };
      case 'UNDER_REVIEW':
      case 'UNDER_TECHNICAL_SCRUTINY':
        return {
          pill: 'bg-soft-sky text-on-soft-sky border-on-soft-sky/20 dark:bg-soft-sky/15 dark:text-soft-sky dark:border-soft-sky/25',
          dot: 'bg-on-soft-sky dark:bg-soft-sky',
        };
      case 'SUBMITTED':
      case 'PENDING':
      case 'PENDING_REVIEW':
        return {
          pill: 'bg-warm-sand text-on-warm-sand border-warm-gold/40 dark:bg-warm-gold/15 dark:text-warm-gold dark:border-warm-gold/30',
          dot: 'bg-on-warm-sand dark:bg-warm-gold',
        };
      case 'ADDITIONAL_INFO_REQUIRED':
      case 'CLARIFICATION_REQUIRED':
      case 'BANK_MORTGAGE':
        return {
          pill: 'bg-warm-sand text-on-warm-sand border-warm-gold/60 dark:bg-warm-gold/20 dark:text-warm-gold dark:border-warm-gold/40',
          dot: 'bg-on-warm-sand dark:bg-warm-gold animate-pulse',
        };
      case 'RESUBMITTED':
      case 'AWARD_PUBLISHED':
      case 'OFFICER_RECOMMENDED':
      case 'APPROVED_FOR_DISBURSAL':
      case 'APPROVED_FOR_PAYOUT':
        return {
          pill: 'bg-soft-indigo text-on-soft-indigo border-on-soft-indigo/20 dark:bg-soft-indigo/15 dark:text-soft-indigo dark:border-soft-indigo/25',
          dot: 'bg-on-soft-indigo dark:bg-soft-indigo',
        };
      case 'REJECTED':
      case 'DISCREPANCY_FLAGGED':
      case 'COURT_STAY':
      case 'GOVT_ACQUISITION_FREEZE':
      case 'DISPUTED':
        return {
          pill: 'bg-soft-coral text-on-soft-coral border-on-soft-coral/25 dark:bg-soft-coral/15 dark:text-soft-coral dark:border-soft-coral/30',
          dot: 'bg-on-soft-coral dark:bg-soft-coral',
        };
      default:
        return {
          pill: 'bg-light-surface text-light-on-surface-variant border-light-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:border-dark-outline',
          dot: 'bg-light-on-surface-variant dark:bg-dark-on-surface-variant',
        };
    }
  };

  const styles = getBadgeStyle();

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm border whitespace-nowrap ${styles.pill} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} aria-hidden="true" />
      <span>{(status || 'UNKNOWN').replace(/_/g, ' ')}</span>
    </span>
  );
});
