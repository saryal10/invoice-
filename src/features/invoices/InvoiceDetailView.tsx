import React, { useMemo, useState } from 'react';
import { ArrowLeft, CreditCard } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { formatCents, todayIsoDate } from '../documents/money';
import { isInvoiceOverdue } from '../dashboard/metrics';
import { DocumentOutputBar } from '../documents/DocumentOutputBar';
import { DocumentSheet, EmailHistoryPanel } from '../documents/DocumentSheet';
import { AppRoute } from '../dashboard/DashboardView';
import { RecordPaymentModal } from './RecordPaymentModal';

interface InvoiceDetailViewProps {
  invoiceId: string;
  onNavigate: (route: AppRoute) => void;
}

export function InvoiceDetailView({ invoiceId, onNavigate }: InvoiceDetailViewProps) {
  const { invoices, clients, receipts, emailLogs } = useOperations();
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const invoice = invoices.find((i) => i.id === invoiceId);
  const client = useMemo(
    () => (invoice ? clients.find((c) => c.id === invoice.clientId) : undefined),
    [clients, invoice]
  );
  const linkedReceipts = useMemo(
    () => receipts.filter((r) => r.invoiceId === invoiceId),
    [receipts, invoiceId]
  );
  const docEmailLogs = useMemo(
    () => emailLogs.filter((e) => e.documentType === 'INVOICE' && e.documentId === invoiceId),
    [emailLogs, invoiceId]
  );

  if (!invoice) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-slate-900">Invoice not found</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'invoices' })}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md"
        >
          Return to Invoices
        </button>
      </div>
    );
  }

  const today = todayIsoDate();
  const overdue = isInvoiceOverdue(invoice, today);
  const sym = companyConfig.defaults.currencySymbol;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'invoices' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Invoices
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {invoice.invoiceNumber}
            </h1>
            <p className="text-xs text-slate-500">
              {invoice.clientName} · Due {invoice.dueDate}
              {overdue ? ' · OVERDUE' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status !== 'PAID' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'invoice-edit', id: invoice.id })}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Edit Invoice
              </button>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                Record Payment / Generate Receipt
              </button>
            </>
          )}
          <DocumentOutputBar documentRecord={{ type: 'INVOICE', data: invoice }} client={client} />
        </div>
      </div>

      <DocumentSheet
        documentTypeLabel="Invoice"
        documentNumber={invoice.invoiceNumber}
        statusLabel={
          invoice.status === 'PAID'
            ? 'PAID'
            : overdue
              ? `${invoice.status} (OVERDUE)`
              : invoice.status
        }
        statusTone={
          invoice.status === 'PAID' ? 'success' : overdue ? 'danger' : 'warning'
        }
        primaryDateLabel="Issue Date"
        primaryDateValue={invoice.issueDate}
        secondaryDateLabel="Due Date"
        secondaryDateValue={invoice.dueDate}
        extraFields={
          invoice.quoteNumber ? [{ label: 'Source Quote', value: invoice.quoteNumber }] : []
        }
        clientName={invoice.clientName}
        client={client}
        lineItems={invoice.lineItems}
        subtotalCents={invoice.subtotalCents}
        discountCents={invoice.discountCents}
        taxRateBps={invoice.taxRateBps}
        taxCents={invoice.taxCents}
        totalCents={invoice.totalCents}
        amountPaidCents={invoice.amountPaidCents}
        notes={invoice.notes}
      />

      {/* Linked Payment Receipts */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 no-print">
        <h3 className="text-sm font-semibold text-slate-900">Linked Payment Receipts</h3>
        {linkedReceipts.length === 0 ? (
          <p className="text-xs text-slate-500">No payments recorded against this invoice yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {linkedReceipts.map((r) => (
              <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'receipt-detail', id: r.id })}
                    className="font-mono font-medium text-blue-600 hover:underline"
                  >
                    {r.receiptNumber}
                  </button>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">{r.paymentMethod.replace(/_/g, ' ')}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-slate-500">{r.paymentDate}</span>
                </div>
                <span className="font-mono tabular-nums font-medium text-emerald-700">
                  {formatCents(r.amountPaidCents, sym)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <EmailHistoryPanel logs={docEmailLogs} />

      {paymentModalOpen && (
        <RecordPaymentModal
          open={paymentModalOpen}
          invoice={invoice}
          onClose={() => setPaymentModalOpen(false)}
          onSuccess={(rcpt) => onNavigate({ view: 'receipt-detail', id: rcpt.id })}
        />
      )}
    </div>
  );
}
