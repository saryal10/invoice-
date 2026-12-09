import React, { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { DocumentOutputBar } from '../documents/DocumentOutputBar';
import { DocumentSheet, EmailHistoryPanel } from '../documents/DocumentSheet';
import { AppRoute } from '../dashboard/DashboardView';

interface ReceiptDetailViewProps {
  receiptId: string;
  onNavigate: (route: AppRoute) => void;
}

export function ReceiptDetailView({ receiptId, onNavigate }: ReceiptDetailViewProps) {
  const { receipts, clients, emailLogs } = useOperations();

  const receipt = receipts.find((r) => r.id === receiptId);
  const client = useMemo(
    () => (receipt ? clients.find((c) => c.id === receipt.clientId) : undefined),
    [clients, receipt]
  );
  const docEmailLogs = useMemo(
    () => emailLogs.filter((e) => e.documentType === 'RECEIPT' && e.documentId === receiptId),
    [emailLogs, receiptId]
  );

  if (!receipt) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-slate-900">Receipt not found</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'receipts' })}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md"
        >
          Return to Receipts
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'receipts' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Receipts
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {receipt.receiptNumber}
            </h1>
            <p className="text-xs text-slate-500">
              {receipt.clientName} · Paid {receipt.paymentDate} ·{' '}
              {receipt.paymentMethod.replace(/_/g, ' ')}
            </p>
          </div>
        </div>

        <DocumentOutputBar documentRecord={{ type: 'RECEIPT', data: receipt }} client={client} />
      </div>

      <DocumentSheet
        documentTypeLabel="Receipt"
        documentNumber={receipt.receiptNumber}
        statusLabel="PAID"
        statusTone="success"
        primaryDateLabel="Payment Date"
        primaryDateValue={receipt.paymentDate}
        secondaryDateLabel="Method"
        secondaryDateValue={receipt.paymentMethod.replace(/_/g, ' ')}
        extraFields={[
          ...(receipt.invoiceNumber
            ? [{ label: 'Invoice Ref', value: receipt.invoiceNumber }]
            : []),
          ...(receipt.paymentReference
            ? [{ label: 'Payment Ref', value: receipt.paymentReference }]
            : []),
        ]}
        clientName={receipt.clientName}
        client={client}
        lineItems={receipt.lineItems}
        subtotalCents={receipt.subtotalCents}
        discountCents={receipt.discountCents}
        taxRateBps={receipt.taxRateBps}
        taxCents={receipt.taxCents}
        totalCents={receipt.totalCents}
        amountPaidCents={receipt.amountPaidCents}
        notes={receipt.notes}
      />

      <EmailHistoryPanel logs={docEmailLogs} />
    </div>
  );
}
