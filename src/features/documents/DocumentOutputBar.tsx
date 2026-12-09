import React, { useState } from 'react';
import { Download, Mail, Printer } from 'lucide-react';
import { Client, Invoice, Quote, Receipt } from '../../types/operations';
import { downloadDocumentPdf } from './pdfGenerator';
import { EmailCustomerModal } from './EmailCustomerModal';

interface DocumentOutputBarProps {
  documentRecord:
    | { type: 'QUOTE'; data: Quote }
    | { type: 'INVOICE'; data: Invoice }
    | { type: 'RECEIPT'; data: Receipt };
  client?: Client;
}

export function DocumentOutputBar({ documentRecord, client }: DocumentOutputBarProps) {
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const handleDownloadPdf = () => {
    downloadDocumentPdf(documentRecord, client);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 no-print">
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download PDF
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          Print
        </button>

        <button
          type="button"
          onClick={() => setEmailModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
          Email Customer
        </button>
      </div>

      {emailModalOpen && (
        <EmailCustomerModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          documentRecord={documentRecord}
          client={client}
        />
      )}
    </>
  );
}
