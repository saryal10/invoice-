import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { Invoice } from '../../types/operations';
import { formatCents, todayIsoDate } from '../documents/money';
import { isInvoiceOverdue } from '../dashboard/metrics';
import { AppRoute } from '../dashboard/DashboardView';
import { RecordPaymentModal } from './RecordPaymentModal';

interface InvoicesViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function InvoicesView({ onNavigate }: InvoicesViewProps) {
  const { invoices, clients } = useOperations();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);

  const today = todayIsoDate();
  const sym = companyConfig.defaults.currencySymbol;

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter === 'PAID' && inv.status !== 'PAID') return false;
      if (statusFilter === 'UNPAID' && inv.status === 'PAID') return false;
      if (clientFilter !== 'ALL' && inv.clientId !== clientFilter) return false;
      return true;
    });
  }, [invoices, statusFilter, clientFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track unpaid, overdue, upcoming, and settled consulting invoices with 1-click receipt
            generation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'invoice-new' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Invoice
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Payment Filter</span>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
            {(['ALL', 'UNPAID', 'PAID'] as const).map((st) => (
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
                {st === 'ALL' ? 'All Invoices' : st === 'UNPAID' ? 'Unpaid / Partial' : 'Paid'}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-48">
          <label htmlFor="invf-client" className="block text-xs font-medium text-slate-600 mb-1.5">
            Client
          </label>
          <select
            id="invf-client"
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
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No invoices found</p>
          <p className="text-xs text-slate-500 mt-1">
            Create an invoice directly or convert an accepted quote.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((inv) => {
                  const overdue = isInvoiceOverdue(inv, today);
                  const balanceDue = Math.max(0, inv.totalCents - inv.amountPaidCents);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-blue-600 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'invoice-detail', id: inv.id })}
                          className="hover:underline whitespace-nowrap"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{inv.clientName}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {inv.dueDate}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {inv.status === 'PAID' ? (
                          <span className="text-slate-500">Settled</span>
                        ) : overdue ? (
                          <span className="text-red-700">OVERDUE</span>
                        ) : (
                          <span className="text-amber-700">UPCOMING</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {inv.status === 'PAID' ? (
                          <span className="text-emerald-700">PAID</span>
                        ) : inv.status === 'PARTIAL' ? (
                          <span className="text-amber-700">PARTIAL</span>
                        ) : (
                          <span className="text-red-700">UNPAID</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCents(balanceDue, sym)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCents(inv.totalCents, sym)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: 'invoice-detail', id: inv.id })}
                            className="text-slate-700 hover:text-slate-900 whitespace-nowrap"
                          >
                            View
                          </button>
                          {inv.status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => setPaymentModalInvoice(inv)}
                              className="text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                            >
                              Record Payment / Generate Receipt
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

      {paymentModalInvoice && (
        <RecordPaymentModal
          open={Boolean(paymentModalInvoice)}
          invoice={paymentModalInvoice}
          onClose={() => setPaymentModalInvoice(null)}
          onSuccess={(receipt) => onNavigate({ view: 'receipt-detail', id: receipt.id })}
        />
      )}
    </div>
  );
}
