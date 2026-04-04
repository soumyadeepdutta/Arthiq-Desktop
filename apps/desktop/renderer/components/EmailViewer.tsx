import React, { useEffect, useState } from "react";

interface RawEmailData {
  subject: string;
  from: string;
  to: string;
  date: string;
  body_text: string;
  body_html?: string;
}

interface EmailViewerProps {
  emailId: number;
  onClose: () => void;
}

export function EmailViewer({ emailId, onClose }: EmailViewerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<RawEmailData | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadEmail() {
      setLoading(true);
      setError(null);
      try {
        if (typeof window.arthiq?.email?.getRaw !== "function") {
          setError("Email viewer not available");
          setLoading(false);
          return;
        }
        const data = await window.arthiq.email.getRaw(emailId);
        if (cancelled) return;
        if (data == null) {
          setError("Email not found");
        } else {
          setEmail(data);
        }
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadEmail();
    return () => {
      cancelled = true;
    };
  }, [emailId]);

  function formatDate(iso: string): string {
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  return (
    <div
      className="email-viewer-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70"
      onClick={onClose}
    >
      <div
        className="email-viewer-panel w-full max-w-2xl max-h-[90vh] rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="email-viewer-header flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d rounded-t-lg">
          <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text">Email Details</h3>
          <button
            type="button"
            onClick={onClose}
            className="email-viewer-close-btn rounded-lg p-1 text-gray-500 dark:text-arthiq-text-muted hover:bg-gray-100 dark:hover:bg-arthiq-hover transition-motion"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="email-viewer-body flex-1 overflow-y-auto px-6 py-4 bg-white dark:bg-arthiq-surface-d">
          {loading ? (
            <div className="space-y-4">
              <div className="h-6 w-3/4 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
              <div className="h-4 w-1/2 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
              <div className="h-4 w-1/3 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
              <div className="space-y-2 mt-4">
                <div className="h-4 w-full rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
                <div className="h-4 w-full rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
                <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
              </div>
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 dark:border-arthiq-error bg-red-50 dark:bg-arthiq-error-muted px-4 py-3 text-body text-red-800 dark:text-arthiq-error">
              {error}
            </div>
          ) : email ? (
            <div className="space-y-4">
              <div>
                <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">Subject</div>
                <div className="text-body text-gray-800 dark:text-arthiq-text">{email.subject || "—"}</div>
              </div>
              <div>
                <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">From</div>
                <div className="text-body text-gray-800 dark:text-arthiq-text">{email.from || "—"}</div>
              </div>
              {email.to && (
                <div>
                  <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">To</div>
                  <div className="text-body text-gray-800 dark:text-arthiq-text">{email.to}</div>
                </div>
              )}
              <div>
                <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">Date</div>
                <div className="text-body text-gray-800 dark:text-arthiq-text">{formatDate(email.date)}</div>
              </div>
              <div>
                <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">Body</div>
                <div className="email-body-box text-body text-gray-700 dark:text-arthiq-text whitespace-pre-wrap break-words rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface p-4 max-h-96 overflow-y-auto">
                  {email.body_text || "—"}
                </div>
              </div>
              {email.body_html && (
                <div>
                  <div className="text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted mb-1">HTML Body</div>
                  <div
                    className="email-html-box text-body text-gray-700 dark:text-arthiq-text rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface p-4 max-h-96 overflow-y-auto"
                    dangerouslySetInnerHTML={{ __html: email.body_html }}
                  />
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="email-viewer-footer px-6 py-4 border-t border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d">
          <button
            type="button"
            onClick={onClose}
            className="email-viewer-close-btn-primary w-full rounded-lg border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover transition-motion"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
