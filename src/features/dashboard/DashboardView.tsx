import React, { useMemo } from 'react';
import { ArrowUpRight, Database } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { formatCents, todayIsoDate } from '../documents/money';
import { buildRecentActivity, computeDashboardMetrics } from './metrics';

export type AppRoute =
  | { view: 'dashboard' }
  | { view: 'quotes' }
  | { view: 'quote-new' }
  | { view: 'quote-edit'; id: string }
  | { view: 'quote-detail'; id: string }
  | { view: 'invoices' }
  | { view: 'invoice-new'; fromQuoteId?: string }
  | { view: 'invoice-edit'; id: string }
  | { view: 'invoice-detail'; id: string }
  | { view: 'receipts' }
  | { view: 'receipt-new'; fromInvoiceId?: string }
  | { view: 'receipt-detail'; id: string }
  | { view: 'clients' }
  | { view: 'annual-report' };

interface DashboardViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const {
    session,
    clients,
    quotes,
    invoices,
    receipts,
    quoteAuditLogs,
    dataLoading,
    seedFirestoreSampleData,
  } = useOperations();

  const today = todayIsoDate();
  const sym = companyConfig.defaults.currencySymbol;

  const metrics = useMemo(
    () => computeDashboardMetrics(quotes, invoices, receipts, today),
    [quotes, invoices, receipts, today]
  );

  const recentActivity = useMemo(
    () => buildRecentActivity(quotes, invoices, receipts, quoteAuditLogs, 10),
    [quotes, invoices, receipts, quoteAuditLogs]
  );

  const isEmptyWorkspace =
    !dataLoading && clients.length === 0 && quotes.length === 0 && invoices.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Executive Operations</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {companyConfig.companyName} · Financial pipeline and receivables summary as of{' '}
            <span className="font-mono tabular-nums">{today}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {session?.effectiveRole === 'ADMIN' && (
            <button
              type="button"
              onClick={() => onNavigate({ view: 'annual-report' })}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              Yearly Tax Report
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'quote-new' })}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            New Quote
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'invoice-new' })}
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap"
          >
            New Invoice
          </button>
        </div>
      </div>

      {isEmptyWorkspace && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Workspace has no records yet</h2>
            <p className="text-xs text-slate-500 mt-1">
              Populate sample IT consulting clients, quotes, invoices, and receipts into{' '}
              {session?.authMode === 'firebase' ? 'Firestore' : 'your workspace'} or create a new
              quote directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void seedFirestoreSampleData()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            Load Starter Consulting Data
          </button>
        </div>
      )}

      {/* 3 Primary Executive Metric Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Quotes KPI Card */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Quotes Pipeline
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'quotes' })}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {formatCents(metrics.quotes.totalValueCents, sym)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {metrics.quotes.totalCount} total quotes
              </div>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {metrics.quotes.acceptanceRatePct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500">Acceptance Rate</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Accepted ({metrics.quotes.acceptedCount})</div>
              <div className="font-mono tabular-nums font-medium text-emerald-700 mt-0.5">
                {formatCents(metrics.quotes.acceptedValueCents, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Unaccepted ({metrics.quotes.unacceptedCount})</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCents(metrics.quotes.unacceptedValueCents, sym)}
              </div>
            </div>
          </div>
        </section>

        {/* Invoices KPI Card */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Invoices & Receivables
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'invoices' })}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {formatCents(metrics.invoices.unpaidTotalCents, sym)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Total Unpaid Balance</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                {formatCents(metrics.invoices.paidTotalCents, sym)}
              </div>
              <div className="text-xs text-slate-500">Total Paid ({metrics.invoices.paidCount})</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Overdue ({metrics.invoices.overdueCount})</div>
              <div className="font-mono tabular-nums font-medium text-red-700 mt-0.5">
                {formatCents(metrics.invoices.overdueCents, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Upcoming ({metrics.invoices.upcomingCount})</div>
              <div className="font-mono tabular-nums font-medium text-amber-700 mt-0.5">
                {formatCents(metrics.invoices.upcomingCents, sym)}
              </div>
            </div>
          </div>
        </section>

        {/* Receipts KPI Card */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Revenue Collected
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'receipts' })}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {formatCents(metrics.receipts.ytdRevenueCents, sym)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Year-to-Date Collected</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {metrics.receipts.totalCount}
              </div>
              <div className="text-xs text-slate-500">Receipts Issued</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Month-to-Date (MTD)</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCents(metrics.receipts.mtdRevenueCents, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">All-Time Total</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCents(metrics.receipts.allTimeRevenueCents, sym)}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Activity Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Operations Activity</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Showing latest {recentActivity.length} events
          </span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No quotes, invoices, or receipts recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Type</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Reference</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Client / Actor</th>
                  <th className="py-2.5 px-4">Summary</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentActivity.map((act) => (
                  <tr
                    key={act.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                      {act.kind}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-blue-600 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (act.kind === 'QUOTE' || act.kind === 'AUDIT') {
                            onNavigate({ view: 'quote-detail', id: act.targetId });
                          } else if (act.kind === 'INVOICE') {
                            onNavigate({ view: 'invoice-detail', id: act.targetId });
                          } else {
                            onNavigate({ view: 'receipt-detail', id: act.targetId });
                          }
                        }}
                        className="hover:underline whitespace-nowrap"
                      >
                        {act.referenceNumber}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 whitespace-nowrap">
                      {act.clientOrActor}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{act.summary}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {act.date}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                      {act.statusLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                      {typeof act.amountCents === 'number'
                        ? formatCents(act.amountCents, sym)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
