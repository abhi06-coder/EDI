import React from 'react';

interface KycBadgeProps {
  verified?: boolean | null;
  compact?: boolean;
}

export const KycBadge: React.FC<KycBadgeProps> = ({
  verified,
  compact = false,
}) => {
  if (verified) {
    return (
      <span
        title="Citizen identity attested via DigiLocker e-KYC"
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/40 text-on-soft-sage dark:text-luminous-mint font-label text-[11px] font-semibold whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
          verified_user
        </span>
        <span>{compact ? 'KYC Verified' : 'DigiLocker Verified'}</span>
      </span>
    );
  }

  return (
    <span
      title="Citizen identity not yet verified via DigiLocker"
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warm-sand/70 dark:bg-warm-gold/15 border border-warm-gold/35 text-on-warm-sand dark:text-warm-gold font-label text-[11px] whitespace-nowrap"
    >
      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
        gpp_maybe
      </span>
      <span>{compact ? 'Unverified' : 'KYC Pending'}</span>
    </span>
  );
};
