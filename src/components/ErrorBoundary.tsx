import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocurrió un error inesperado en la interfaz.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0B0F0E] p-6">
          <div className="max-w-lg w-full border border-[#E3EBE8] dark:border-[#1F2B28] rounded-xl p-6 bg-[#F8FBFA] dark:bg-[#121817]">
            <h2 className="font-display text-lg font-semibold text-[#101514] dark:text-[#F1F6F4]">
              Se produjo un error en la aplicación
            </h2>
            <p className="mt-2 text-sm text-[#52605D] dark:text-[#93A39F] break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 text-sm font-medium rounded-lg bg-[#B5F5D8] text-[#101514] hover:opacity-90 transition-opacity"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
