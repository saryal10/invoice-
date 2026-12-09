import React, { useMemo, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { QuoteStatus } from '../../types/operations';
import { formatCents } from '../documents/money';
import { AppRoute } from '../dashboard/DashboardView';

interface QuotesViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function QuotesView({ onNavigate }: QuotesViewProps) {
  const { quotes, clients, session } = useOperations();
  const [statusFilter, setStatusFilter] = useState<'ALL' | QuoteStatus>('ALL');
  const [clientFilter, setClientFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const sym = companyConfig.defaults.currencySymbol;
  const isAdmin = session?.effectiveRole === 'ADMIN';

  const filtered = useMemo(() => {
    return quotes.filter((q) => {
      if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
      if (clientFilter !== 'ALL' && q.clientId !== clientFilter) return false;
      if (dateFrom && q.issueDate < dateFrom) return false;
      if (dateTo && q.issueDate > dateTo) return false;
      return true;
    });
  }, [quotes, statusFilter, clientFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Quotes</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Proposals for infrastructure setup and software engineering. Accepted quotes lock
            against standard edits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'quote-new' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Quote
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Status</span>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
            {(['ALL', 'ACCEPTED', 'UNACCEPTED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All' : st === 'ACCEPTED' ? 'Accepted' : 'Unaccepted'}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-48">
          <label htmlFor="qf-client" className="block text-xs font-medium text-slate-600 mb-1.5">
            Client
          </label>
          <select
            id="qf-client"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="qf-from" className="block text-xs font-medium text-slate-600 mb-1.5">
            Issue From
          </label>
          <input
            id="qf-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="qf-to" className="block text-xs font-medium text-slate-600 mb-1.5">
            Issue To
          </label>
          <input
            id="qf-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {(statusFilter !== 'ALL' || clientFilter !== 'ALL' || dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ALL');
              setClientFilter('ALL');
              setDateFrom('');
              setDateTo('');
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No quotes match the active filters</p>
          <p className="text-xs text-slate-500 mt-1">
            Create a new consulting quote or adjust your filter criteria.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'quote-new' })}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
          >
            Create First Quote
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Quote #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((q) => {
                  const locked = q.status === 'ACCEPTED';
                  const canEdit = !locked || isAdmin;
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-blue-600 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'quote-detail', id: q.id })}
                          className="hover:underline whitespace-nowrap"
                        >
                          {q.quoteNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium">{q.clientName}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {q.issueDate}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {q.expirationDate}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {locked ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 whitespace-nowrap">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            ACCEPTED · LOCKED
                          </span>
                        ) : (
                          <span className="font-medium text-slate-600 whitespace-nowrap">UNACCEPTED</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCents(q.totalCents, sym)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: 'quote-detail', id: q.id })}
                            className="text-slate-700 hover:text-slate-900 whitespace-nowrap"
                          >
                            View
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onNavigate({ view: 'quote-edit', id: q.id })}
                              className="text-blue-600 hover:text-blue-800 whitespace-nowrap"
                            >
                              Edit
                            </button>
                          )}
                          {locked && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({ view: 'invoice-new', fromQuoteId: q.id })
                              }
                              className="text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                            >
                              Create Invoice
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
