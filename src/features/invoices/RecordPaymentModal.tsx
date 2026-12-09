import React, { useState } from 'react';
import { CreditCard, X } from 'lucide-react';
import { Invoice, PaymentMethod, Receipt } from '../../types/operations';
import { companyConfig } from '../../config/company.config';
import { centsToDollarsInput, dollarsToCents, formatCents, todayIsoDate } from '../documents/money';
import { useOperations } from '../../context/OperationsContext';

interface RecordPaymentModalProps {
  open: boolean;
  invoice: Invoice;
  onClose: () => void;
  onSuccess?: (receipt: Receipt) => void;
}

export function RecordPaymentModal({
  open,
  invoice,
  onClose,
  onSuccess,
}: RecordPaymentModalProps) {
  const { recordInvoicePayment } = useOperations();
  const remainingCents = Math.max(0, invoice.totalCents - invoice.amountPaidCents);
  const sym = companyConfig.defaults.currencySymbol;

  const [amountInput, setAmountInput] = useState(centsToDollarsInput(remainingCents));
  const [paymentDate, setPaymentDate] = useState(todayIsoDate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState(companyConfig.defaults.receiptNotes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amountPaidCents = dollarsToCents(amountInput);
    if (amountPaidCents <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }

    setSaving(true);
    try {
      const result = await recordInvoicePayment({
        invoice,
        amountPaidCents,
        paymentDate,
        paymentMethod,
        paymentReference,
        notes,
      });
      onSuccess?.(result.receipt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <h2 id="record-payment-title" className="text-base font-semibold text-slate-900">
              Record Payment · {invoice.invoiceNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs flex items-center justify-between">
            <span className="text-slate-600">{invoice.clientName}</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              Balance Due: {formatCents(remainingCents, sym)}
            </span>
          </div>

          {error && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-amount" className="block text-xs font-medium text-slate-700 mb-1">
                Amount Paid ($)
              </label>
              <input
                id="pay-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="pay-date" className="block text-xs font-medium text-slate-700 mb-1">
                Payment Date
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-method" className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                id="pay-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="BANK_TRANSFER">Bank Transfer / ACH</option>
                <option value="CHECK">Check</option>
                <option value="CASH">Cash</option>
                <option value="ONLINE_GATEWAY">Online Gateway</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="pay-ref" className="block text-xs font-medium text-slate-700 mb-1">
                Reference / Trace #
              </label>
              <input
                id="pay-ref"
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pay-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Receipt Notes
            </label>
            <textarea
              id="pay-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Recording...' : 'Record Payment & Generate Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
