import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { z } from 'zod';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { InvoiceStatus, LineItem } from '../../types/operations';
import {
  addDaysIsoDate,
  centsToDollarsInput,
  computeDocumentTotals,
  createEntityId,
  deriveInvoiceStatus,
  dollarsToCents,
  generateDocumentNumber,
  lineItemInputSchema,
  todayIsoDate,
} from '../documents/money';
import { LineItemBuilder } from '../documents/LineItemBuilder';
import { ClientFormModal } from '../clients/ClientFormModal';
import { AppRoute } from '../dashboard/DashboardView';

const invoiceFormSchema = z.object({
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required').max(60),
  clientId: z.string().min(1, 'Client selection is required'),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid issue date required'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid due date required'),
  status: z.enum(['UNPAID', 'PARTIAL', 'PAID']),
  notes: z.string().max(2000),
  lineItems: z.array(lineItemInputSchema).min(1, 'At least one line item is required'),
});

interface InvoiceFormViewProps {
  invoiceId?: string;
  fromQuoteId?: string;
  onNavigate: (route: AppRoute) => void;
}

export function InvoiceFormView({
  invoiceId,
  fromQuoteId,
  onNavigate,
}: InvoiceFormViewProps) {
  const { clients, quotes, invoices, saveInvoice } = useOperations();

  const existingInvoice = useMemo(
    () => (invoiceId ? invoices.find((i) => i.id === invoiceId) || null : null),
    [invoiceId, invoices]
  );

  const acceptedQuotes = useMemo(
    () => quotes.filter((q) => q.status === 'ACCEPTED'),
    [quotes]
  );

  const initialLinkedQuote = useMemo(() => {
    const qid = existingInvoice?.quoteId || fromQuoteId;
    return qid ? quotes.find((q) => q.id === qid) || null : null;
  }, [existingInvoice?.quoteId, fromQuoteId, quotes]);

  const today = todayIsoDate();
  const [quoteId, setQuoteId] = useState(
    existingInvoice?.quoteId || initialLinkedQuote?.id || ''
  );
  const [clientId, setClientId] = useState(
    existingInvoice?.clientId || initialLinkedQuote?.clientId || clients[0]?.id || ''
  );
  const [invoiceNumber, setInvoiceNumber] = useState(
    existingInvoice?.invoiceNumber ||
      generateDocumentNumber(
        companyConfig.defaults.invoicePrefix,
        invoices.map((i) => i.invoiceNumber)
      )
  );
  const [issueDate, setIssueDate] = useState(existingInvoice?.issueDate || today);
  const [dueDate, setDueDate] = useState(
    existingInvoice?.dueDate ||
      addDaysIsoDate(today, companyConfig.defaults.invoicePaymentTermDays)
  );
  const [status, setStatus] = useState<InvoiceStatus>(existingInvoice?.status || 'UNPAID');
  const [amountPaidCents, setAmountPaidCents] = useState(
    existingInvoice?.amountPaidCents ?? 0
  );
  const [discountCents, setDiscountCents] = useState(
    existingInvoice?.discountCents ?? initialLinkedQuote?.discountCents ?? 0
  );
  const [taxRateBps, setTaxRateBps] = useState(
    existingInvoice?.taxRateBps ??
      initialLinkedQuote?.taxRateBps ??
      companyConfig.defaults.taxRateBps
  );
  const [notes, setNotes] = useState(
    existingInvoice?.notes ??
      (initialLinkedQuote
        ? `Billed per Accepted Quote ${initialLinkedQuote.quoteNumber}. ${companyConfig.defaults.invoiceNotes}`
        : companyConfig.defaults.invoiceNotes)
  );
  const [lineItems, setLineItems] = useState<LineItem[]>(() => {
    if (existingInvoice?.lineItems.length) return existingInvoice.lineItems;
    if (initialLinkedQuote?.lineItems.length) {
      return initialLinkedQuote.lineItems.map((li) => ({ ...li, id: createEntityId('li') }));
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

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLinkQuote = (selectedQuoteId: string) => {
    setQuoteId(selectedQuoteId);
    const q = acceptedQuotes.find((item) => item.id === selectedQuoteId);
    if (!q) return;
    setClientId(q.clientId);
    setDiscountCents(q.discountCents);
    setTaxRateBps(q.taxRateBps);
    setLineItems(
      q.lineItems.map((li, idx) => ({
        ...li,
        id: createEntityId('li') + '_' + idx,
      }))
    );
    setNotes(`Billed per Accepted Quote ${q.quoteNumber}. ${companyConfig.defaults.invoiceNotes}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = invoiceFormSchema.safeParse({
      invoiceNumber,
      clientId,
      issueDate,
      dueDate,
      status,
      notes,
      lineItems,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check invoice fields.');
      return;
    }

    const selectedClient = clients.find((c) => c.id === clientId);
    if (!selectedClient) {
      setError('Selected client was not found.');
      return;
    }

    const totals = computeDocumentTotals(lineItems, discountCents, taxRateBps);
    const linkedQuote = quotes.find((q) => q.id === quoteId);
    const normalizedPaid =
      status === 'PAID'
        ? totals.totalCents
        : status === 'UNPAID'
          ? 0
          : Math.min(amountPaidCents, totals.totalCents);
    const finalStatus =
      status === 'PAID' || status === 'UNPAID'
        ? status
        : deriveInvoiceStatus(totals.totalCents, normalizedPaid);

    setSaving(true);
    try {
      const saved = await saveInvoice(
        {
          id: existingInvoice?.id,
          invoiceNumber: parsed.data.invoiceNumber,
          clientId: selectedClient.id,
          clientName: selectedClient.companyName,
          quoteId: linkedQuote?.id || '',
          quoteNumber: linkedQuote?.quoteNumber || '',
          issueDate: parsed.data.issueDate,
          dueDate: parsed.data.dueDate,
          status: finalStatus,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxRateBps: totals.taxRateBps,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          amountPaidCents: normalizedPaid,
          lineItems,
          notes: parsed.data.notes,
        },
        existingInvoice
      );
      onNavigate({ view: 'invoice-detail', id: saved.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save invoice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'invoices' })}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Invoices
        </button>
        <h1 className="text-xl font-semibold text-slate-900">
          {existingInvoice ? `Edit Invoice ${existingInvoice.invoiceNumber}` : 'New Invoice'}
        </h1>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-3">
            <label htmlFor="inv-quote" className="block text-xs font-medium text-slate-700 mb-1">
              Link Accepted Quote (Optional — auto-populates line items)
            </label>
            <select
              id="inv-quote"
              value={quoteId}
              onChange={(e) => handleLinkQuote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Standalone Invoice (No Quote Link)</option>
              {acceptedQuotes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quoteNumber} · {q.clientName}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="inv-client" className="text-xs font-medium text-slate-700">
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
              id="inv-client"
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
            <label htmlFor="inv-number" className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Number
            </label>
            <input
              id="inv-number"
              type="text"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="inv-issue" className="block text-xs font-medium text-slate-700 mb-1">
              Issue Date
            </label>
            <input
              id="inv-issue"
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="inv-due" className="block text-xs font-medium text-slate-700 mb-1">
              Due Date
            </label>
            <input
              id="inv-due"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="inv-status" className="block text-xs font-medium text-slate-700 mb-1">
              Payment Status
            </label>
            <select
              id="inv-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="UNPAID">UNPAID</option>
              <option value="PARTIAL">PARTIAL</option>
              <option value="PAID">PAID</option>
            </select>
          </div>

          {status === 'PARTIAL' && (
            <div>
              <label
                htmlFor="inv-paid-amount"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Amount Paid So Far ($)
              </label>
              <input
                id="inv-paid-amount"
                type="number"
                min="0"
                step="0.01"
                value={centsToDollarsInput(amountPaidCents)}
                onChange={(e) => setAmountPaidCents(dollarsToCents(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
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
          <label htmlFor="inv-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
            Invoice Notes & Remittance Instructions
          </label>
          <textarea
            id="inv-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'invoices' })}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving Invoice...' : 'Save Invoice'}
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
