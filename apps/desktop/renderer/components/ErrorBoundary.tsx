import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

/**
 * Catches render/lifecycle errors in the tree so the app does not crash.
 * Renders a fallback with a Reload button; does not rethrow.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error("[ErrorBoundary]", error, errorInfo.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 bg-gray-100 dark:bg-arthiq-surface-d text-gray-800 dark:text-arthiq-text"
          role="alert"
        >
          <p className="text-body font-medium">Something went wrong.</p>
          <button
            type="button"
            onClick={() => location.reload()}
            className="rounded-lg px-4 py-2 text-body font-medium bg-gray-200 dark:bg-arthiq-border hover:bg-gray-300 dark:hover:bg-arthiq-hover transition-motion"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
