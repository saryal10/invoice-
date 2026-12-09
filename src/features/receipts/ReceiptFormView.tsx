import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { z } from 'zod';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { LineItem, PaymentMethod } from '../../types/operations';
import {
  centsToDollarsInput,
  computeDocumentTotals,
  createEntityId,
  dollarsToCents,
  generateDocumentNumber,
  lineItemInputSchema,
  todayIsoDate,
} from '../documents/money';
import { LineItemBuilder } from '../documents/LineItemBuilder';
import { ClientFormModal } from '../clients/ClientFormModal';
import { AppRoute } from '../dashboard/DashboardView';

const receiptFormSchema = z.object({
  receiptNumber: z.string().trim().min(1, 'Receipt number is required').max(60),
  clientId: z.string().min(1, 'Client selection is required'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid payment date required'),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'CHECK', 'OTHER', 'ONLINE_GATEWAY']),
  paymentReference: z.string().max(120),
  amountPaidCents: z.number().int().positive('Amount paid must be greater than zero'),
  notes: z.string().max(2000),
  lineItems: z.array(lineItemInputSchema).min(1, 'At least one line item is required'),
});

interface ReceiptFormViewProps {
  fromInvoiceId?: string;
  onNavigate: (route: AppRoute) => void;
}

export function ReceiptFormView({ fromInvoiceId, onNavigate }: ReceiptFormViewProps) {
  const { clients, invoices, receipts, saveReceipt, recordInvoicePayment } = useOperations();

  const initialInvoice = useMemo(
    () => (fromInvoiceId ? invoices.find((i) => i.id === fromInvoiceId) || null : null),
    [fromInvoiceId, invoices]
  );

  const today = todayIsoDate();
  const [invoiceId, setInvoiceId] = useState(initialInvoice?.id || '');
  const [clientId, setClientId] = useState(
    initialInvoice?.clientId || clients[0]?.id || ''
  );
  const [receiptNumber, setReceiptNumber] = useState(
    generateDocumentNumber(
      companyConfig.defaults.receiptPrefix,
      receipts.map((r) => r.receiptNumber)
    )
  );
  const [paymentDate, setPaymentDate] = useState(today);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [discountCents, setDiscountCents] = useState(initialInvoice?.discountCents ?? 0);
  const [taxRateBps, setTaxRateBps] = useState(
    initialInvoice?.taxRateBps ?? companyConfig.defaults.taxRateBps
  );
  const [notes, setNotes] = useState(companyConfig.defaults.receiptNotes);

  const [lineItems, setLineItems] = useState<LineItem[]>(() => {
    if (initialInvoice?.lineItems.length) {
      return initialInvoice.lineItems.map((li) => ({ ...li, id: createEntityId('li') }));
    }
    return [
      {
        id: createEntityId('li'),
        sortOrder: 0,
        description: '',
        category: companyConfig.serviceCategories[0].label,
        quantity: 1,
        unitPriceCents: companyConfig.serviceCategories[0].defaultUnitRateCents,
        lineTotalCents: companyConfig.serviceCategories[0].defaultUnitRateCents,
      },
    ];
  });

  const computedTotals = useMemo(
    () => computeDocumentTotals(lineItems, discountCents, taxRateBps),
    [lineItems, discountCents, taxRateBps]
  );

  const [customAmountInput, setCustomAmountInput] = useState<string>(
    initialInvoice
      ? centsToDollarsInput(Math.max(0, initialInvoice.totalCents - initialInvoice.amountPaidCents))
      : ''
  );

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLinkInvoice = (selectedInvId: string) => {
    setInvoiceId(selectedInvId);
    const inv = invoices.find((i) => i.id === selectedInvId);
    if (!inv) {
      setCustomAmountInput('');
      return;
    }
    setClientId(inv.clientId);
    setDiscountCents(inv.discountCents);
    setTaxRateBps(inv.taxRateBps);
    setLineItems(inv.lineItems.map((li, idx) => ({ ...li, id: createEntityId('li') + '_' + idx })));
    const remaining = Math.max(0, inv.totalCents - inv.amountPaidCents);
    setCustomAmountInput(centsToDollarsInput(remaining));
  };

  const effectiveAmountPaidCents =
    customAmountInput.trim() !== ''
      ? dollarsToCents(customAmountInput)
      : computedTotals.totalCents;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = receiptFormSchema.safeParse({
      receiptNumber,
      clientId,
      paymentDate,
      paymentMethod,
      paymentReference,
      amountPaidCents: effectiveAmountPaidCents,
      notes,
      lineItems,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check receipt fields.');
      return;
    }

    const selectedClient = clients.find((c) => c.id === clientId);
    if (!selectedClient) {
      setError('Selected client was not found.');
      return;
    }

    const linkedInvoice = invoices.find((i) => i.id === invoiceId);

    setSaving(true);
    try {
      if (linkedInvoice && linkedInvoice.status !== 'PAID') {
        const result = await recordInvoicePayment({
          invoice: linkedInvoice,
          amountPaidCents: parsed.data.amountPaidCents,
          paymentDate: parsed.data.paymentDate,
          paymentMethod: parsed.data.paymentMethod,
          paymentReference: parsed.data.paymentReference,
          notes: parsed.data.notes,
        });
        onNavigate({ view: 'receipt-detail', id: result.receipt.id });
      } else {
        const saved = await saveReceipt({
          receiptNumber: parsed.data.receiptNumber,
          clientId: selectedClient.id,
          clientName: selectedClient.companyName,
          invoiceId: linkedInvoice?.id || '',
          invoiceNumber: linkedInvoice?.invoiceNumber || '',
          paymentDate: parsed.data.paymentDate,
          paymentMethod: parsed.data.paymentMethod,
          paymentReference: parsed.data.paymentReference,
          amountPaidCents: parsed.data.amountPaidCents,
          subtotalCents: computedTotals.subtotalCents,
          discountCents: computedTotals.discountCents,
          taxRateBps: computedTotals.taxRateBps,
          taxCents: computedTotals.taxCents,
          totalCents: computedTotals.totalCents,
          lineItems,
          notes: parsed.data.notes,
        });
        onNavigate({ view: 'receipt-detail', id: saved.id });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save receipt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'receipts' })}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Receipts
        </button>
        <h1 className="text-xl font-semibold text-slate-900">Generate Receipt</h1>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-3">
            <label htmlFor="rcpt-invoice" className="block text-xs font-medium text-slate-700 mb-1">
              Link to Invoice (Optional — leave blank for standalone receipt)
            </label>
            <select
              id="rcpt-invoice"
              value={invoiceId}
              onChange={(e) => handleLinkInvoice(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Standalone Receipt (No Invoice Link)</option>
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} · {inv.clientName} ({inv.status})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="rcpt-client" className="text-xs font-medium text-slate-700">
                Client
              </label>
              <button
                type="button"
                onClick={() => setClientModalOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                Quick Add Client
              </button>
            </div>
            <select
              id="rcpt-client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rcpt-number" className="block text-xs font-medium text-slate-700 mb-1">
              Receipt Number
            </label>
            <input
              id="rcpt-number"
              type="text"
              required
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="rcpt-date" className="block text-xs font-medium text-slate-700 mb-1">
              Payment Date
            </label>
            <input
              id="rcpt-date"
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="rcpt-method" className="block text-xs font-medium text-slate-700 mb-1">
              Payment Method
            </label>
            <select
              id="rcpt-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CHECK">Check</option>
              <option value="CASH">Cash</option>
              <option value="ONLINE_GATEWAY">Online Gateway</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="rcpt-ref" className="block text-xs font-medium text-slate-700 mb-1">
              Payment Reference
            </label>
            <input
              id="rcpt-ref"
              type="text"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="e.g., ACH-88219 or CHK-105"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="rcpt-amount" className="block text-xs font-medium text-slate-700 mb-1">
              Amount Paid ($) — defaults to line items total
            </label>
            <input
              id="rcpt-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={customAmountInput}
              placeholder={centsToDollarsInput(computedTotals.totalCents)}
              onChange={(e) => setCustomAmountInput(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <LineItemBuilder
          items={lineItems}
          onChange={setLineItems}
          discountCents={discountCents}
          onDiscountChange={setDiscountCents}
          taxRateBps={taxRateBps}
          onTaxRateBpsChange={setTaxRateBps}
        />

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <label htmlFor="rcpt-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
            Receipt Notes
          </label>
          <textarea
            id="rcpt-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'receipts' })}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving Receipt...' : 'Save Receipt'}
          </button>
        </div>
      </form>

      {clientModalOpen && (
        <ClientFormModal
          open={clientModalOpen}
          onClose={() => setClientModalOpen(false)}
          onSaved={(created) => setClientId(created.id)}
        />
      )}
    </div>
  );
}
