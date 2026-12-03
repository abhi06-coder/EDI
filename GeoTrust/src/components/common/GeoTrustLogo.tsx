import React from 'react';

interface GeoTrustLogoProps {
  variant?: 'light' | 'dark-surface';
  className?: string;
}

export const GeoTrustLogo: React.FC<GeoTrustLogoProps> = ({
  variant = 'light',
  className = 'w-8 h-8',
}) => {
  if (variant === 'dark-surface') {
    return (
      <svg className={`${className} shrink-0`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
          className="fill-luminous-mint/20 stroke-luminous-mint"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M18 9.5C14.41 9.5 11.5 12.41 11.5 16C11.5 20.8 18 27 18 27C18 27 24.5 20.8 24.5 16C24.5 12.41 21.59 9.5 18 9.5Z"
          className="fill-luminous-mint"
        />
        <circle cx="18" cy="15.75" r="2.5" className="fill-forest-slate" />
      </svg>
    );
  }

  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path
        d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
        className="fill-mint-emerald/15 stroke-mint-emerald dark:stroke-luminous-mint"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M18 9.5C14.41 9.5 11.5 12.41 11.5 16C11.5 20.8 18 27 18 27C18 27 24.5 20.8 24.5 16C24.5 12.41 21.59 9.5 18 9.5Z"
        className="fill-mint-emerald dark:fill-luminous-mint"
      />
      <circle
        cx="18"
        cy="15.75"
        r="2.5"
        className="fill-light-surface-container dark:fill-dark-surface-container"
      />
    </svg>
  );
};
