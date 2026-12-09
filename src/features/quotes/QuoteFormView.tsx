import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { z } from 'zod';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { LineItem, QuoteStatus } from '../../types/operations';
import {
  addDaysIsoDate,
  computeDocumentTotals,
  createEntityId,
  generateDocumentNumber,
  lineItemInputSchema,
  todayIsoDate,
} from '../documents/money';
import { LineItemBuilder } from '../documents/LineItemBuilder';
import { ClientFormModal } from '../clients/ClientFormModal';
import { AppRoute } from '../dashboard/DashboardView';

const quoteFormSchema = z.object({
  quoteNumber: z.string().trim().min(1, 'Quote number is required').max(60),
  clientId: z.string().min(1, 'Client selection is required'),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid issue date required'),
  expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid expiration date required'),
  status: z.enum(['UNACCEPTED', 'ACCEPTED']),
  notes: z.string().max(2000),
  lineItems: z.array(lineItemInputSchema).min(1, 'At least one line item is required'),
});

interface QuoteFormViewProps {
  quoteId?: string;
  onNavigate: (route: AppRoute) => void;
}

export function QuoteFormView({ quoteId, onNavigate }: QuoteFormViewProps) {
  const { clients, quotes, session, saveQuote } = useOperations();

  const existingQuote = useMemo(
    () => (quoteId ? quotes.find((q) => q.id === quoteId) || null : null),
    [quoteId, quotes]
  );

  const isLockedForCurrentUser =
    existingQuote?.status === 'ACCEPTED' && session?.effectiveRole !== 'ADMIN';

  const today = todayIsoDate();
  const [clientId, setClientId] = useState(existingQuote?.clientId || clients[0]?.id || '');
  const [quoteNumber, setQuoteNumber] = useState(
    existingQuote?.quoteNumber ||
      generateDocumentNumber(
        companyConfig.defaults.quotePrefix,
        quotes.map((q) => q.quoteNumber)
      )
  );
  const [issueDate, setIssueDate] = useState(existingQuote?.issueDate || today);
  const [expirationDate, setExpirationDate] = useState(
    existingQuote?.expirationDate ||
      addDaysIsoDate(today, companyConfig.defaults.quoteValidityDays)
  );
  const [status, setStatus] = useState<QuoteStatus>(existingQuote?.status || 'UNACCEPTED');
  const [discountCents, setDiscountCents] = useState(existingQuote?.discountCents ?? 0);
  const [taxRateBps, setTaxRateBps] = useState(
    existingQuote?.taxRateBps ?? companyConfig.defaults.taxRateBps
  );
  const [notes, setNotes] = useState(
    existingQuote?.notes ?? companyConfig.defaults.quoteNotes
  );
  const [lineItems, setLineItems] = useState<LineItem[]>(
    existingQuote?.lineItems.length
      ? existingQuote.lineItems
      : [
          {
            id: createEntityId('li'),
            sortOrder: 0,
            description: '',
            category: companyConfig.serviceCategories[0].label,
            quantity: 1,
            unitPriceCents: companyConfig.serviceCategories[0].defaultUnitRateCents,
            lineTotalCents: companyConfig.serviceCategories[0].defaultUnitRateCents,
          },
        ]
  );

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isLockedForCurrentUser) {
      setError('This quote is ACCEPTED and locked. Only an ADMIN can modify it.');
      return;
    }

    const parsed = quoteFormSchema.safeParse({
      quoteNumber,
      clientId,
      issueDate,
      expirationDate,
      status,
      notes,
      lineItems,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check quote fields.');
      return;
    }

    const selectedClient = clients.find((c) => c.id === clientId);
    if (!selectedClient) {
      setError('Selected client was not found.');
      return;
    }

    const totals = computeDocumentTotals(lineItems, discountCents, taxRateBps);

    setSaving(true);
    try {
      const saved = await saveQuote(
        {
          id: existingQuote?.id,
          quoteNumber: parsed.data.quoteNumber,
          clientId: selectedClient.id,
          clientName: selectedClient.companyName,
          issueDate: parsed.data.issueDate,
          expirationDate: parsed.data.expirationDate,
          status: parsed.data.status,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxRateBps: totals.taxRateBps,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          lineItems,
          notes: parsed.data.notes,
        },
        existingQuote
      );
      onNavigate({ view: 'quote-detail', id: saved.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save quote.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'quotes' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Quotes
          </button>
          <h1 className="text-xl font-semibold text-slate-900">
            {existingQuote ? `Edit Quote ${existingQuote.quoteNumber}` : 'New Quote'}
          </h1>
        </div>
      </div>

      {isLockedForCurrentUser && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          This quote has been marked ACCEPTED and is locked. Switch to an ADMIN account to modify
          or unlock it.
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="qt-client" className="text-xs font-medium text-slate-700">
                Client
              </label>
              {!isLockedForCurrentUser && (
                <button
                  type="button"
                  onClick={() => setClientModalOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  Quick Add Client
                </button>
              )}
            </div>
            <select
              id="qt-client"
              value={clientId}
              disabled={isLockedForCurrentUser}
              onChange={(e) => setClientId(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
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
            <label htmlFor="qt-number" className="block text-xs font-medium text-slate-700 mb-1">
              Quote Number
            </label>
            <input
              id="qt-number"
              type="text"
              required
              disabled={isLockedForCurrentUser}
              value={quoteNumber}
              onChange={(e) => setQuoteNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="qt-issue" className="block text-xs font-medium text-slate-700 mb-1">
              Issue Date
            </label>
            <input
              id="qt-issue"
              type="date"
              required
              disabled={isLockedForCurrentUser}
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="qt-exp" className="block text-xs font-medium text-slate-700 mb-1">
              Expiration Date
            </label>
            <input
              id="qt-exp"
              type="date"
              required
              disabled={isLockedForCurrentUser}
              value={expirationDate}
              onChange={(e) => setExpirationDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="qt-status" className="block text-xs font-medium text-slate-700 mb-1">
              Status
            </label>
            <select
              id="qt-status"
              value={status}
              disabled={isLockedForCurrentUser}
              onChange={(e) => setStatus(e.target.value as QuoteStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            >
              <option value="UNACCEPTED">UNACCEPTED</option>
              <option value="ACCEPTED">ACCEPTED (Locks Quote)</option>
            </select>
          </div>
        </div>

        <LineItemBuilder
          items={lineItems}
          onChange={setLineItems}
          discountCents={discountCents}
          onDiscountChange={setDiscountCents}
          taxRateBps={taxRateBps}
          onTaxRateBpsChange={setTaxRateBps}
          readOnly={isLockedForCurrentUser}
        />

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <label htmlFor="qt-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
            Notes & Scope Terms
          </label>
          <textarea
            id="qt-notes"
            rows={3}
            disabled={isLockedForCurrentUser}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'quotes' })}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          {!isLockedForCurrentUser && (
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving Quote...' : 'Save Quote'}
            </button>
          )}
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
