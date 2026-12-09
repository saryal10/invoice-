import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { PaymentMethod } from '../../types/operations';
import { formatCents } from '../documents/money';
import { AppRoute } from '../dashboard/DashboardView';

interface ReceiptsViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function ReceiptsView({ onNavigate }: ReceiptsViewProps) {
  const { receipts, clients } = useOperations();
  const [methodFilter, setMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [clientFilter, setClientFilter] = useState('ALL');

  const sym = companyConfig.defaults.currencySymbol;

  const filtered = useMemo(() => {
    return receipts.filter((r) => {
      if (methodFilter !== 'ALL' && r.paymentMethod !== methodFilter) return false;
      if (clientFilter !== 'ALL' && r.clientId !== clientFilter) return false;
      return true;
    });
  }, [receipts, methodFilter, clientFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Receipts</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Detailed payment confirmations linked to invoices or issued directly for standalone
            engagements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'receipt-new' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Generate Standalone Receipt
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-48">
          <label htmlFor="rcptf-method" className="block text-xs font-medium text-slate-600 mb-1.5">
            Payment Method
          </label>
          <select
            id="rcptf-method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'ALL' | PaymentMethod)}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">All Methods</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="CHECK">Check</option>
            <option value="CASH">Cash</option>
            <option value="ONLINE_GATEWAY">Online Gateway</option>
            <option value="OTHER">Other</option>
          </select>
        </div>

        <div className="min-w-48">
          <label htmlFor="rcptf-client" className="block text-xs font-medium text-slate-600 mb-1.5">
            Client
          </label>
          <select
            id="rcptf-client"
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
          <p className="text-sm font-medium text-slate-900">No receipts recorded yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Record a payment from an invoice or issue a standalone receipt.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Linked Invoice</th>
                  <th className="py-3 px-4">Payment Date</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Amount Paid</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-blue-600 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'receipt-detail', id: r.id })}
                        className="hover:underline whitespace-nowrap"
                      >
                        {r.receiptNumber}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.clientName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {r.invoiceNumber || 'Standalone'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {r.paymentDate}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {r.paymentMethod.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {r.paymentReference || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                      {formatCents(r.amountPaidCents, sym)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'receipt-detail', id: r.id })}
                        className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
