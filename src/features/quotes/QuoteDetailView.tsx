import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Lock, ShieldAlert, Unlock } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { DocumentOutputBar } from '../documents/DocumentOutputBar';
import { DocumentSheet, EmailHistoryPanel } from '../documents/DocumentSheet';
import { AppRoute } from '../dashboard/DashboardView';

interface QuoteDetailViewProps {
  quoteId: string;
  onNavigate: (route: AppRoute) => void;
}

export function QuoteDetailView({ quoteId, onNavigate }: QuoteDetailViewProps) {
  const { quotes, clients, quoteAuditLogs, emailLogs, session, changeQuoteStatus } =
    useOperations();

  const quote = quotes.find((q) => q.id === quoteId);
  const client = useMemo(
    () => (quote ? clients.find((c) => c.id === quote.clientId) : undefined),
    [clients, quote]
  );
  const auditLogs = useMemo(
    () => quoteAuditLogs.filter((l) => l.quoteId === quoteId),
    [quoteAuditLogs, quoteId]
  );
  const docEmailLogs = useMemo(
    () => emailLogs.filter((e) => e.documentType === 'QUOTE' && e.documentId === quoteId),
    [emailLogs, quoteId]
  );

  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!quote) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-slate-900">Quote not found</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'quotes' })}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md"
        >
          Return to Quotes
        </button>
      </div>
    );
  }

  const isAdmin = session?.effectiveRole === 'ADMIN';
  const isLocked = quote.status === 'ACCEPTED';

  const handleAcceptQuote = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await changeQuoteStatus(quote, 'ACCEPTED');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to accept quote.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      await changeQuoteStatus(quote, 'UNACCEPTED', overrideReason);
      setOverrideReason('');
      setOverrideModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Admin override failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'quotes' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Quotes
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {quote.quoteNumber}
            </h1>
            <p className="text-xs text-slate-500">
              {quote.clientName} · Issued {quote.issueDate} · Expires {quote.expirationDate}
            </p>
          </div>
        </div>

        <DocumentOutputBar documentRecord={{ type: 'QUOTE', data: quote }} client={client} />
      </div>

      {/* Quote Acceptance & Lock Governance Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          {isLocked ? (
            <Lock className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <Unlock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {isLocked ? 'Quote Accepted & Locked' : 'Quote Pending Acceptance'}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {isLocked
                ? isAdmin
                  ? 'Status is locked for standard users. As ADMIN, you may override status with an audit log entry.'
                  : 'This quote is locked. Standard users cannot modify or revert an ACCEPTED quote.'
                : 'Any operator may mark this quote as ACCEPTED once client sign-off is received.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isLocked && (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'quote-edit', id: quote.id })}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                Edit Quote
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAcceptQuote()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {busy ? 'Locking...' : 'Mark Accepted (Lock)'}
              </button>
            </>
          )}

          {isLocked && (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'invoice-new', fromQuoteId: quote.id })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Convert to Invoice
              </button>

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setOverrideModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 whitespace-nowrap"
                >
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  Admin Status Override
                </button>
              ) : (
                <span className="px-3 py-2 text-xs font-medium text-slate-500 bg-slate-100 rounded-md whitespace-nowrap">
                  Locked (Admin Required)
                </span>
              )}
            </>
          )}
        </div>
      </section>

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 no-print">
          {actionError}
        </div>
      )}

      {/* Printable Document Sheet */}
      <DocumentSheet
        documentTypeLabel="Quote"
        documentNumber={quote.quoteNumber}
        statusLabel={isLocked ? 'ACCEPTED (LOCKED)' : 'UNACCEPTED'}
        statusTone={isLocked ? 'success' : 'neutral'}
        primaryDateLabel="Issue Date"
        primaryDateValue={quote.issueDate}
        secondaryDateLabel="Expiration Date"
        secondaryDateValue={quote.expirationDate}
        clientName={quote.clientName}
        client={client}
        lineItems={quote.lineItems}
        subtotalCents={quote.subtotalCents}
        discountCents={quote.discountCents}
        taxRateBps={quote.taxRateBps}
        taxCents={quote.taxCents}
        totalCents={quote.totalCents}
        notes={quote.notes}
      />

      {/* Immutable Quote Audit Log */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 no-print">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Quote Audit Log</h3>
          <span className="text-xs text-slate-500">
            Immutable record of Admin overrides on accepted quotes
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No administrative status overrides recorded.</p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Transition</th>
                  <th className="py-2 px-3">Changed By</th>
                  <th className="py-2 px-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-3 font-mono font-medium text-slate-900">
                      {log.previousStatus} → {log.newStatus}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{log.changedByEmail}</td>
                    <td className="py-2 px-3 text-slate-600">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EmailHistoryPanel logs={docEmailLogs} />

      {/* Admin Override Modal */}
      {overrideModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="override-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg p-5 space-y-4">
            <h2 id="override-modal-title" className="text-base font-semibold text-slate-900">
              Admin Override · Unlock {quote.quoteNumber}
            </h2>
            <p className="text-xs text-slate-600">
              Changing status from <span className="font-mono font-medium">ACCEPTED</span> to{' '}
              <span className="font-mono font-medium">UNACCEPTED</span> writes an immutable entry
              to the Quote Audit Log.
            </p>

            <form onSubmit={handleAdminUnlock} className="space-y-4">
              <div>
                <label
                  htmlFor="override-reason"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Reason (optional)
                </label>
                <textarea
                  id="override-reason"
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g., Client requested revised cloud region pricing"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverrideModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium text-white bg-amber-600 rounded-md hover:bg-amber-700 disabled:opacity-50"
                >
                  {busy ? 'Unlocking...' : 'Confirm Override & Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
