import { jsPDF } from 'jspdf';
import { companyConfig } from '../../config/company.config';
import { Client, DocumentType, Invoice, LineItem, Quote, Receipt } from '../../types/operations';
import { formatCents } from './money';

interface PdfRenderPayload {
  type: DocumentType;
  documentNumber: string;
  client?: Client;
  clientName: string;
  statusLabel: string;
  primaryDateLabel: string;
  primaryDateValue: string;
  secondaryDateLabel?: string;
  secondaryDateValue?: string;
  extraMeta?: Array<{ label: string; value: string }>;
  lineItems: LineItem[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents?: number;
  notes: string;
}

function buildPayloadFromQuote(quote: Quote, client?: Client): PdfRenderPayload {
  return {
    type: 'QUOTE',
    documentNumber: quote.quoteNumber,
    client,
    clientName: quote.clientName,
    statusLabel: quote.status,
    primaryDateLabel: 'Issue Date',
    primaryDateValue: quote.issueDate,
    secondaryDateLabel: 'Expiration Date',
    secondaryDateValue: quote.expirationDate,
    lineItems: quote.lineItems,
    subtotalCents: quote.subtotalCents,
    discountCents: quote.discountCents,
    taxRateBps: quote.taxRateBps,
    taxCents: quote.taxCents,
    totalCents: quote.totalCents,
    notes: quote.notes,
  };
}

function buildPayloadFromInvoice(invoice: Invoice, client?: Client): PdfRenderPayload {
  return {
    type: 'INVOICE',
    documentNumber: invoice.invoiceNumber,
    client,
    clientName: invoice.clientName,
    statusLabel: invoice.status,
    primaryDateLabel: 'Issue Date',
    primaryDateValue: invoice.issueDate,
    secondaryDateLabel: 'Due Date',
    secondaryDateValue: invoice.dueDate,
    extraMeta: invoice.quoteNumber
      ? [{ label: 'Source Quote', value: invoice.quoteNumber }]
      : undefined,
    lineItems: invoice.lineItems,
    subtotalCents: invoice.subtotalCents,
    discountCents: invoice.discountCents,
    taxRateBps: invoice.taxRateBps,
    taxCents: invoice.taxCents,
    totalCents: invoice.totalCents,
    amountPaidCents: invoice.amountPaidCents,
    notes: invoice.notes,
  };
}

function buildPayloadFromReceipt(receipt: Receipt, client?: Client): PdfRenderPayload {
  return {
    type: 'RECEIPT',
    documentNumber: receipt.receiptNumber,
    client,
    clientName: receipt.clientName,
    statusLabel: 'PAID',
    primaryDateLabel: 'Payment Date',
    primaryDateValue: receipt.paymentDate,
    secondaryDateLabel: 'Payment Method',
    secondaryDateValue: receipt.paymentMethod.replace(/_/g, ' '),
    extraMeta: [
      ...(receipt.invoiceNumber ? [{ label: 'Invoice Ref', value: receipt.invoiceNumber }] : []),
      ...(receipt.paymentReference ? [{ label: 'Reference', value: receipt.paymentReference }] : []),
    ],
    lineItems: receipt.lineItems,
    subtotalCents: receipt.subtotalCents,
    discountCents: receipt.discountCents,
    taxRateBps: receipt.taxRateBps,
    taxCents: receipt.taxCents,
    totalCents: receipt.totalCents,
    amountPaidCents: receipt.amountPaidCents,
    notes: receipt.notes,
  };
}

function renderPdfDoc(payload: PdfRenderPayload): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  let y = 48;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, 36, 36, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(companyConfig.branding.monogram, margin + 18, y + 23, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(16);
  doc.text(companyConfig.companyName, margin + 48, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(companyConfig.tagline, margin + 48, y + 28);

  // Document type & number on right
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(payload.type, pageWidth - margin, y + 14, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(payload.documentNumber, pageWidth - margin, y + 30, { align: 'right' });

  y += 54;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // Company & Client Metadata Grid
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('FROM', margin, y);
  doc.text('BILL TO', 250, y);
  doc.text('DETAILS', 430, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(companyConfig.legalName, margin, y);
  doc.text(payload.client?.companyName || payload.clientName, 250, y);
  doc.text(`Status: ${payload.statusLabel}`, 430, y);
  y += 13;

  doc.setTextColor(71, 85, 105);
  doc.text(companyConfig.address.line1, margin, y);
  if (payload.client?.name) doc.text(payload.client.name, 250, y);
  doc.text(`${payload.primaryDateLabel}: ${payload.primaryDateValue}`, 430, y);
  y += 13;

  doc.text(
    `${companyConfig.address.city}, ${companyConfig.address.state} ${companyConfig.address.postalCode}`,
    margin,
    y
  );
  if (payload.client?.email) doc.text(payload.client.email, 250, y);
  if (payload.secondaryDateLabel && payload.secondaryDateValue) {
    doc.text(`${payload.secondaryDateLabel}: ${payload.secondaryDateValue}`, 430, y);
  }
  y += 13;

  doc.text(`${companyConfig.email} · ${companyConfig.taxId}`, margin, y);
  if (payload.client?.billingAddress) {
    const addrLines = doc.splitTextToSize(payload.client.billingAddress, 165);
    doc.text(addrLines.slice(0, 2), 250, y);
  }
  if (payload.extraMeta?.length) {
    payload.extraMeta.forEach((m, idx) => {
      doc.text(`${m.label}: ${m.value}`, 430, y + idx * 13);
    });
  }

  y += 34;

  // Line items table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('DESCRIPTION', margin + 8, y + 15);
  doc.text('CATEGORY', 300, y + 15);
  doc.text('QTY', 420, y + 15, { align: 'right' });
  doc.text('RATE', 490, y + 15, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 8, y + 15, { align: 'right' });
  y += 30;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  for (const item of payload.lineItems) {
    if (y > 680) {
      doc.addPage();
      y = 48;
    }
    const descLines = doc.splitTextToSize(item.description, 230) as string[];
    doc.setTextColor(15, 23, 42);
    doc.text(descLines, margin + 8, y);
    doc.setTextColor(71, 85, 105);
    doc.text(item.category.slice(0, 24), 300, y);
    doc.text(String(item.quantity), 420, y, { align: 'right' });
    doc.text(formatCents(item.unitPriceCents, companyConfig.defaults.currencySymbol), 490, y, {
      align: 'right',
    });
    doc.setTextColor(15, 23, 42);
    doc.text(
      formatCents(item.lineTotalCents, companyConfig.defaults.currencySymbol),
      pageWidth - margin - 8,
      y,
      { align: 'right' }
    );

    const rowHeight = Math.max(20, descLines.length * 13 + 8);
    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y - 6, pageWidth - margin, y - 6);
  }

  y += 14;
  // Totals summary on right
  const summaryX = 390;
  const valX = pageWidth - margin - 8;
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', summaryX, y);
  doc.text(formatCents(payload.subtotalCents, companyConfig.defaults.currencySymbol), valX, y, {
    align: 'right',
  });
  y += 16;

  if (payload.discountCents > 0) {
    doc.text('Discount', summaryX, y);
    doc.text(
      `-${formatCents(payload.discountCents, companyConfig.defaults.currencySymbol)}`,
      valX,
      y,
      { align: 'right' }
    );
    y += 16;
  }

  doc.text(`Tax (${(payload.taxRateBps / 100).toFixed(2)}%)`, summaryX, y);
  doc.text(formatCents(payload.taxCents, companyConfig.defaults.currencySymbol), valX, y, {
    align: 'right',
  });
  y += 18;

  doc.setDrawColor(203, 213, 225);
  doc.line(summaryX, y - 8, pageWidth - margin, y - 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(payload.type === 'RECEIPT' ? 'Amount Paid' : 'Total', summaryX, y + 6);
  doc.text(
    formatCents(
      payload.type === 'RECEIPT' && payload.amountPaidCents !== undefined
        ? payload.amountPaidCents
        : payload.totalCents,
      companyConfig.defaults.currencySymbol
    ),
    valX,
    y + 6,
    { align: 'right' }
  );

  if (payload.type === 'INVOICE' && typeof payload.amountPaidCents === 'number') {
    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Amount Paid', summaryX, y + 4);
    doc.text(
      formatCents(payload.amountPaidCents, companyConfig.defaults.currencySymbol),
      valX,
      y + 4,
      { align: 'right' }
    );
    y += 16;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Balance Due', summaryX, y + 4);
    doc.text(
      formatCents(
        Math.max(0, payload.totalCents - payload.amountPaidCents),
        companyConfig.defaults.currencySymbol
      ),
      valX,
      y + 4,
      { align: 'right' }
    );
  }

  if (payload.notes) {
    y += 38;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES & TERMS', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const noteLines = doc.splitTextToSize(payload.notes, pageWidth - margin * 2) as string[];
    doc.text(noteLines, margin, y);
  }

  return doc;
}

export function downloadDocumentPdf(
  docRecord: { type: 'QUOTE'; data: Quote } | { type: 'INVOICE'; data: Invoice } | { type: 'RECEIPT'; data: Receipt },
  client?: Client
): void {
  const payload =
    docRecord.type === 'QUOTE'
      ? buildPayloadFromQuote(docRecord.data, client)
      : docRecord.type === 'INVOICE'
        ? buildPayloadFromInvoice(docRecord.data, client)
        : buildPayloadFromReceipt(docRecord.data, client);

  const pdf = renderPdfDoc(payload);
  pdf.save(`${payload.documentNumber}.pdf`);
}

export function generateDocumentPdfBase64(
  docRecord: { type: 'QUOTE'; data: Quote } | { type: 'INVOICE'; data: Invoice } | { type: 'RECEIPT'; data: Receipt },
  client?: Client
): { filename: string; base64: string } {
  const payload =
    docRecord.type === 'QUOTE'
      ? buildPayloadFromQuote(docRecord.data, client)
      : docRecord.type === 'INVOICE'
        ? buildPayloadFromInvoice(docRecord.data, client)
        : buildPayloadFromReceipt(docRecord.data, client);

  const pdf = renderPdfDoc(payload);
  const dataUri = pdf.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  return {
    filename: `${payload.documentNumber}.pdf`,
    base64,
  };
}
