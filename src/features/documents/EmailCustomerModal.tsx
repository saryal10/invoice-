import React, { useState } from 'react';
import { Mail, X } from 'lucide-react';
import { Client, DocumentType, Invoice, Quote, Receipt } from '../../types/operations';
import { companyConfig } from '../../config/company.config';
import { generateDocumentPdfBase64 } from './pdfGenerator';
import { useOperations } from '../../context/OperationsContext';
import { formatCents } from './money';

interface EmailCustomerModalProps {
  open: boolean;
  onClose: () => void;
  documentRecord:
    | { type: 'QUOTE'; data: Quote }
    | { type: 'INVOICE'; data: Invoice }
    | { type: 'RECEIPT'; data: Receipt };
  client?: Client;
}

export function EmailCustomerModal({
  open,
  onClose,
  documentRecord,
  client,
}: EmailCustomerModalProps) {
  const { logEmailDispatch } = useOperations();

  const docNumber =
    documentRecord.type === 'QUOTE'
      ? documentRecord.data.quoteNumber
      : documentRecord.type === 'INVOICE'
        ? documentRecord.data.invoiceNumber
        : documentRecord.data.receiptNumber;

  const docTotal =
    documentRecord.type === 'RECEIPT'
      ? documentRecord.data.amountPaidCents
      : documentRecord.data.totalCents;

  const docLabel =
    documentRecord.type === 'QUOTE'
      ? 'Quote'
      : documentRecord.type === 'INVOICE'
        ? 'Invoice'
        : 'Payment Receipt';

  const [to, setTo] = useState(client?.email || '');
  const [subject, setSubject] = useState(
    `${companyConfig.companyName} — ${docLabel} ${docNumber}`
  );
  const [message, setMessage] = useState(
    `Hello ${client?.name || documentRecord.data.clientName},\n\nPlease find attached ${docLabel} ${docNumber} for ${formatCents(docTotal, companyConfig.defaults.currencySymbol)}.\n\nThank you,\n${companyConfig.companyName}`
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const pdf = generateDocumentPdfBase64(documentRecord, client);
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          subject,
          message,
          documentType: documentRecord.type as DocumentType,
          documentId: documentRecord.data.id,
          documentNumber: docNumber,
          pdfBase64: pdf.base64,
          filename: pdf.filename,
        }),
      });

      const body = (await res.json()) as {
        error?: string;
        status?: 'SENT' | 'LOGGED';
        provider?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Email dispatch failed');
      }

      await logEmailDispatch({
        documentType: documentRecord.type,
        documentId: documentRecord.data.id,
        documentNumber: docNumber,
        recipientEmail: to,
        subject,
        message,
        provider: body.provider || 'LoggedConsoleEmailAdapter',
        status: body.status || 'LOGGED',
      });

      setSuccessInfo(`Email dispatched via ${body.provider || 'EmailService'} (${body.status}).`);
      setTimeout(() => {
        setSuccessInfo(null);
        onClose();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <h2 id="email-modal-title" className="text-base font-semibold text-slate-900">
              Email Customer · {docNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}
          {successInfo && (
            <div className="p-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md">
              {successInfo}
            </div>
          )}

          <div>
            <label htmlFor="email-to" className="block text-xs font-medium text-slate-700 mb-1">
              Recipient Email
            </label>
            <input
              id="email-to"
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="client@company.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="email-subject"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Subject
            </label>
            <input
              id="email-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="email-message"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Message
            </label>
            <textarea
              id="email-message"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="text-xs text-slate-500">
            Attachment: <span className="font-mono text-slate-700">{docNumber}.pdf</span>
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
              disabled={sending}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {sending ? 'Sending...' : 'Send Email with PDF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
