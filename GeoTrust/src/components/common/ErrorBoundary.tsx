import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorName: string;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorName: '',
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorName: error?.name || 'RuntimeError',
      errorMessage:
        error?.message || 'An unexpected rendering error occurred in GeoTrust.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('GeoTrust ErrorBoundary caught error:', error, info);
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleGoHome = () => {
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[65vh] flex items-center justify-center p-gutter-lg">
        <div
          role="alert"
          className="w-full max-w-xl rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-on-soft-coral/35 shadow-xl p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-soft-coral dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                error_outline
              </span>
            </div>
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-on-soft-coral dark:text-soft-coral font-semibold">
                {this.state.errorName}
              </span>
              <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Workspace Encountered a Display Error
              </h1>
            </div>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            GeoTrust prevented a blank screen crash. You can reload the current page or return safely to the home portal.
          </p>

          <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 font-mono text-xs text-on-soft-coral dark:text-soft-coral break-words">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-md font-semibold shadow-sm hover:opacity-95"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                refresh
              </span>
              <span>Reload Page</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-mint-emerald"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                home
              </span>
              <span>Back to Home</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
