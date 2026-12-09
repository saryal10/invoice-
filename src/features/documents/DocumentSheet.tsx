import React from 'react';
import { companyConfig } from '../../config/company.config';
import { Client, EmailLog, LineItem } from '../../types/operations';
import { formatCents } from './money';

interface DocumentSheetProps {
  documentTypeLabel: string;
  documentNumber: string;
  statusLabel: string;
  statusTone?: 'neutral' | 'success' | 'warning' | 'danger';
  primaryDateLabel: string;
  primaryDateValue: string;
  secondaryDateLabel?: string;
  secondaryDateValue?: string;
  extraFields?: Array<{ label: string; value: string }>;
  clientName: string;
  client?: Client;
  lineItems: LineItem[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents?: number;
  notes: string;
}

const TONE_TEXT: Record<NonNullable<DocumentSheetProps['statusTone']>, string> = {
  neutral: 'text-slate-700',
  success: 'text-emerald-700 font-semibold',
  warning: 'text-amber-700 font-semibold',
  danger: 'text-red-700 font-semibold',
};

export function DocumentSheet({
  documentTypeLabel,
  documentNumber,
  statusLabel,
  statusTone = 'neutral',
  primaryDateLabel,
  primaryDateValue,
  secondaryDateLabel,
  secondaryDateValue,
  extraFields = [],
  clientName,
  client,
  lineItems,
  subtotalCents,
  discountCents,
  taxRateBps,
  taxCents,
  totalCents,
  amountPaidCents,
  notes,
}: DocumentSheetProps) {
  const sym = companyConfig.defaults.currencySymbol;

  return (
    <article className="print-sheet bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 bg-slate-900 text-white rounded-md flex items-center justify-center font-semibold text-sm shrink-0">
            {companyConfig.branding.monogram}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 leading-tight">
              {companyConfig.companyName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{companyConfig.tagline}</p>
            <p className="text-xs text-slate-500 mt-1">
              {companyConfig.address.line1} · {companyConfig.address.city},{' '}
              {companyConfig.address.state} {companyConfig.address.postalCode}
            </p>
            <p className="text-xs text-slate-500">
              {companyConfig.email} · {companyConfig.phone} · {companyConfig.taxId}
            </p>
          </div>
        </div>

        <div className="sm:text-right">
          <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            {documentTypeLabel}
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {documentNumber}
          </div>
          <div className={`text-xs mt-1 ${TONE_TEXT[statusTone]}`}>Status: {statusLabel}</div>
        </div>
      </div>

      {/* Metadata Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
        <div>
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">
            Bill To
          </div>
          <div className="font-semibold text-slate-900">{client?.companyName || clientName}</div>
          {client?.name && <div className="text-slate-700">{client.name}</div>}
          {client?.email && <div className="text-slate-600 text-xs mt-0.5">{client.email}</div>}
          {client?.phone && <div className="text-slate-600 text-xs">{client.phone}</div>}
          {client?.billingAddress && (
            <div className="text-slate-500 text-xs mt-1">{client.billingAddress}</div>
          )}
        </div>

        <div className="sm:text-right space-y-1.5">
          <div className="flex sm:justify-end gap-4">
            <span className="text-slate-500">{primaryDateLabel}:</span>
            <span className="font-mono tabular-nums text-slate-900">{primaryDateValue}</span>
          </div>
          {secondaryDateLabel && secondaryDateValue && (
            <div className="flex sm:justify-end gap-4">
              <span className="text-slate-500">{secondaryDateLabel}:</span>
              <span className="font-mono tabular-nums text-slate-900">{secondaryDateValue}</span>
            </div>
          )}
          {extraFields.map((field) => (
            <div key={field.label} className="flex sm:justify-end gap-4">
              <span className="text-slate-500">{field.label}:</span>
              <span className="font-mono tabular-nums text-slate-900">{field.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-2.5 px-3">Description</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3 text-right">Qty</th>
              <th className="py-2.5 px-3 text-right">Unit Rate</th>
              <th className="py-2.5 px-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {lineItems.map((item) => (
              <tr key={item.id}>
                <td className="py-2.5 px-3 text-slate-900">{item.description}</td>
                <td className="py-2.5 px-3 text-slate-600 text-xs">{item.category}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                  {item.quantity}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                  {formatCents(item.unitPriceCents, sym)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                  {formatCents(item.lineTotalCents, sym)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex flex-col sm:flex-row sm:justify-between gap-6">
        <div className="sm:max-w-md text-xs text-slate-600 space-y-1">
          <div className="font-medium text-slate-700 uppercase tracking-wide">Notes & Terms</div>
          <p className="whitespace-pre-line leading-relaxed">{notes || '—'}</p>
        </div>

        <div className="w-full sm:w-72 space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatCents(subtotalCents, sym)}
            </span>
          </div>
          {discountCents > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-mono tabular-nums text-slate-900">
                -{formatCents(discountCents, sym)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Tax ({(taxRateBps / 100).toFixed(2)}%)</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatCents(taxCents, sym)}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold text-slate-900 text-base">
            <span>{documentTypeLabel === 'Receipt' ? 'Total Settled' : 'Total'}</span>
            <span className="font-mono tabular-nums">{formatCents(totalCents, sym)}</span>
          </div>
          {typeof amountPaidCents === 'number' && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>Amount Paid</span>
                <span className="font-mono tabular-nums text-emerald-700 font-medium">
                  {formatCents(amountPaidCents, sym)}
                </span>
              </div>
              {documentTypeLabel === 'Invoice' && (
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Balance Due</span>
                  <span className="font-mono tabular-nums">
                    {formatCents(Math.max(0, totalCents - amountPaidCents), sym)}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function EmailHistoryPanel({ logs }: { logs: EmailLog[] }) {
  if (logs.length === 0) return null;
  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 no-print">
      <h3 className="text-sm font-semibold text-slate-900">Customer Email History</h3>
      <div className="divide-y divide-slate-100 text-xs">
        {logs.map((log) => (
          <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-medium text-slate-900">{log.recipientEmail}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-600">{log.subject}</span>
            </div>
            <div className="text-slate-500 font-mono tabular-nums">
              {log.status} · {log.provider} · {log.sentAt.slice(0, 16).replace('T', ' ')}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
