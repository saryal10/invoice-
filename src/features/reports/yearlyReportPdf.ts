import { jsPDF } from 'jspdf';
import { companyConfig } from '../../config/company.config';
import { formatCents } from '../documents/money';
import { YearlyBookkeepingReport } from './yearlyStats';

export function downloadYearlyReportPdf(
  report: YearlyBookkeepingReport,
  preparedByEmail: string
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  const sym = companyConfig.defaults.currencySymbol;
  let y = 44;

  const ensureSpace = (needed: number) => {
    if (y + needed > 736) {
      doc.addPage();
      y = 44;
    }
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, 32, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(companyConfig.branding.monogram, margin + 16, y + 20, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(15);
  doc.text(companyConfig.legalName, margin + 42, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${companyConfig.address.line1}, ${companyConfig.address.city}, ${companyConfig.address.state} ${companyConfig.address.postalCode} · ${companyConfig.taxId}`,
    margin + 42,
    y + 27
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`FISCAL YEAR ${report.year}`, pageWidth - margin, y + 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Bookkeeping & Tax Summary · Generated ${report.generatedDate}`,
    pageWidth - margin,
    y + 27,
    { align: 'right' }
  );

  y += 44;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Prepared by Admin: ${preparedByEmail}`, margin, y);
  y += 18;

  // Section 1: Cash vs Accrual Executive Tax Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. ANNUAL TAX & FINANCIAL SUMMARY', margin, y);
  y += 14;

  const summaryRows: Array<[string, string, string, string]> = [
    [
      'Cash Basis Gross Collected (Receipts)',
      formatCents(report.cashBasis.grossCollectedCents, sym),
      'Accrual Gross Subtotal Billed',
      formatCents(report.accrual.subtotalCents, sym),
    ],
    [
      'Tax Itemized on Receipts',
      formatCents(report.cashBasis.taxIncludedOnReceiptsCents, sym),
      'Discounts Granted',
      `-${formatCents(report.accrual.discountCents, sym)}`,
    ],
    [
      'Net Cash Excl. Itemized Receipt Tax',
      formatCents(report.cashBasis.netReceiptsExcludingReportedTaxCents, sym),
      'Net Taxable Sales (Pre-Tax Billed)',
      formatCents(report.accrual.netTaxableSalesCents, sym),
    ],
    [
      'Receipts Issued Count',
      String(report.cashBasis.receiptCount),
      'Sales Tax Billed (Invoices)',
      formatCents(report.accrual.taxBilledCents, sym),
    ],
    [
      'Quotes Accepted / Total',
      `${report.quotes.acceptedCount} / ${report.quotes.totalCount} (${report.quotes.acceptanceRatePct.toFixed(1)}%)`,
      'Total Invoiced (Incl. Tax)',
      formatCents(report.accrual.totalBilledCents, sym),
    ],
    [
      'Accepted Quote Pipeline Value',
      formatCents(report.quotes.acceptedValueCents, sym),
      'Year-End Unpaid Receivables',
      formatCents(report.accrual.outstandingYearEndReceivablesCents, sym),
    ],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const [lLabel, lVal, rLabel, rVal] of summaryRows) {
    doc.setTextColor(71, 85, 105);
    doc.text(lLabel, margin, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(lVal, 275, y, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(rLabel, 305, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(rVal, pageWidth - margin, y, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    y += 15;
  }

  y += 10;
  ensureSpace(95);

  // Section 2: Quarterly Breakdown
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('2. QUARTERLY BREAKDOWN (ESTIMATED TAX & SALES TAX PERIODS)', margin, y);
  y += 12;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 20, 'F');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('QUARTER', margin + 6, y + 13);
  doc.text('PRE-TAX BILLED', 240, y + 13, { align: 'right' });
  doc.text('TAX BILLED', 325, y + 13, { align: 'right' });
  doc.text('TOTAL BILLED', 420, y + 13, { align: 'right' });
  doc.text('CASH COLLECTED', pageWidth - margin - 6, y + 13, { align: 'right' });
  y += 26;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const q of report.quarters) {
    doc.setTextColor(15, 23, 42);
    doc.text(q.label, margin + 6, y);
    doc.setFont('courier', 'normal');
    doc.text(
      formatCents(Math.max(0, q.invoicedSubtotalCents - q.invoicedDiscountCents), sym),
      240,
      y,
      { align: 'right' }
    );
    doc.text(formatCents(q.invoicedTaxCents, sym), 325, y, { align: 'right' });
    doc.text(formatCents(q.invoicedTotalCents, sym), 420, y, { align: 'right' });
    doc.text(formatCents(q.cashCollectedCents, sym), pageWidth - margin - 6, y, {
      align: 'right',
    });
    doc.setFont('helvetica', 'normal');
    y += 16;
  }

  y += 12;
  ensureSpace(220);

  // Section 3: Monthly Bookkeeping Ledger
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('3. MONTHLY BOOKKEEPING LEDGER', margin, y);
  y += 12;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 20, 'F');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('MONTH', margin + 6, y + 13);
  doc.text('INV #', 165, y + 13, { align: 'right' });
  doc.text('PRE-TAX BILLED', 270, y + 13, { align: 'right' });
  doc.text('TAX BILLED', 355, y + 13, { align: 'right' });
  doc.text('RCPT #', 425, y + 13, { align: 'right' });
  doc.text('CASH COLLECTED', pageWidth - margin - 6, y + 13, { align: 'right' });
  y += 25;

  doc.setFontSize(8.5);
  for (const m of report.months) {
    ensureSpace(18);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(m.monthLabel, margin + 6, y);
    doc.setFont('courier', 'normal');
    doc.text(String(m.invoicesCount), 165, y, { align: 'right' });
    doc.text(
      formatCents(Math.max(0, m.invoicedSubtotalCents - m.invoicedDiscountCents), sym),
      270,
      y,
      { align: 'right' }
    );
    doc.text(formatCents(m.invoicedTaxCents, sym), 355, y, { align: 'right' });
    doc.text(String(m.receiptsCount), 425, y, { align: 'right' });
    doc.text(formatCents(m.cashCollectedCents, sym), pageWidth - margin - 6, y, {
      align: 'right',
    });
    y += 15;
  }

  if (report.clients.length > 0) {
    y += 14;
    ensureSpace(65);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('4. CLIENT ANNUAL SUMMARY', margin, y);
    y += 12;

    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, pageWidth - margin * 2, 20, 'F');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('CLIENT', margin + 6, y + 13);
    doc.text('PRE-TAX', 280, y + 13, { align: 'right' });
    doc.text('TAX', 355, y + 13, { align: 'right' });
    doc.text('CASH PAID', 455, y + 13, { align: 'right' });
    doc.text('OUTSTANDING', pageWidth - margin - 6, y + 13, { align: 'right' });
    y += 25;

    doc.setFontSize(8.5);
    for (const c of report.clients) {
      ensureSpace(18);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(c.clientName.slice(0, 32), margin + 6, y);
      doc.setFont('courier', 'normal');
      doc.text(formatCents(c.invoicedPreTaxCents, sym), 280, y, { align: 'right' });
      doc.text(formatCents(c.invoicedTaxCents, sym), 355, y, { align: 'right' });
      doc.text(formatCents(c.cashCollectedCents, sym), 455, y, { align: 'right' });
      doc.text(formatCents(c.outstandingBalanceCents, sym), pageWidth - margin - 6, y, {
        align: 'right',
      });
      y += 15;
    }
  }

  const slug = companyConfig.companyName.replace(/[^a-zA-Z0-9]+/g, '-');
  doc.save(`${slug}-Tax-Report-${report.year}.pdf`);
}

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportYearlyLedgerCsv(report: YearlyBookkeepingReport): void {
  const sym = companyConfig.defaults.currencySymbol;
  const rows: string[] = [];

  rows.push(['Section', 'Period / Entity', 'Count', 'Pre-Tax / Subtotal', 'Discounts', 'Sales Tax', 'Total / Gross', 'Cash Collected / Paid', 'Outstanding'].map(sanitizeCsvCell).join(','));

  for (const q of report.quarters) {
    rows.push(
      [
        'Quarterly Summary',
        q.label,
        q.invoicesCount,
        formatCents(Math.max(0, q.invoicedSubtotalCents - q.invoicedDiscountCents), sym),
        formatCents(q.invoicedDiscountCents, sym),
        formatCents(q.invoicedTaxCents, sym),
        formatCents(q.invoicedTotalCents, sym),
        formatCents(q.cashCollectedCents, sym),
        '—',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }

  for (const m of report.months) {
    rows.push(
      [
        'Monthly Ledger',
        `${m.monthLabel} ${report.year}`,
        m.invoicesCount,
        formatCents(Math.max(0, m.invoicedSubtotalCents - m.invoicedDiscountCents), sym),
        formatCents(m.invoicedDiscountCents, sym),
        formatCents(m.invoicedTaxCents, sym),
        formatCents(m.invoicedTotalCents, sym),
        formatCents(m.cashCollectedCents, sym),
        '—',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }

  for (const c of report.clients) {
    rows.push(
      [
        'Client Annual Summary',
        c.clientName,
        c.invoicesCount,
        formatCents(c.invoicedPreTaxCents, sym),
        '$0.00',
        formatCents(c.invoicedTaxCents, sym),
        formatCents(c.invoicedTotalCents, sym),
        formatCents(c.cashCollectedCents, sym),
        formatCents(c.outstandingBalanceCents, sym),
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = companyConfig.companyName.replace(/[^a-zA-Z0-9]+/g, '-');
  link.href = url;
  link.download = `${slug}-Ledger-${report.year}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
