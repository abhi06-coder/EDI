import React from 'react';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  message?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size = 'md', message }) => {
  const sizeClasses = {
    sm: 'w-5 h-5 border-2',
    md: 'w-9 h-9 border-[3px]',
    lg: 'w-12 h-12 border-4',
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 space-y-3">
      <div
        className={`${sizeClasses[size]} border-light-outline dark:border-dark-outline border-t-mint-emerald dark:border-t-luminous-mint rounded-full animate-spin`}
      />
      {message && (
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {message}
        </p>
      )}
    </div>
  );
};
