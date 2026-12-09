import { companyConfig } from '../../config/company.config';
import { Invoice, PaymentMethod, Quote, Receipt } from '../../types/operations';

export interface QuarterSummary {
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  label: string;
  quotesCount: number;
  quotesAcceptedCount: number;
  quotesAcceptedCents: number;
  invoicesCount: number;
  invoicedSubtotalCents: number;
  invoicedDiscountCents: number;
  invoicedTaxCents: number;
  invoicedTotalCents: number;
  receiptsCount: number;
  cashCollectedCents: number;
}

export interface MonthSummary {
  monthIndex: number; // 0..11
  monthKey: string; // YYYY-MM
  monthLabel: string; // Jan..Dec
  quotesCount: number;
  quotesAcceptedCents: number;
  invoicesCount: number;
  invoicedSubtotalCents: number;
  invoicedDiscountCents: number;
  invoicedTaxCents: number;
  invoicedTotalCents: number;
  receiptsCount: number;
  cashCollectedCents: number;
}

export interface PaymentMethodSummary {
  method: PaymentMethod;
  label: string;
  count: number;
  totalCents: number;
}

export interface CategoryRevenueSummary {
  category: string;
  lineItemCount: number;
  billedPreTaxCents: number;
  sharePct: number;
}

export interface ClientAnnualSummary {
  clientId: string;
  clientName: string;
  quotesCount: number;
  quotesAcceptedCents: number;
  invoicesCount: number;
  invoicedPreTaxCents: number;
  invoicedTaxCents: number;
  invoicedTotalCents: number;
  cashCollectedCents: number;
  outstandingBalanceCents: number;
}

export interface YearlyBookkeepingReport {
  year: string;
  generatedDate: string;
  quotes: {
    totalCount: number;
    totalValueCents: number;
    acceptedCount: number;
    acceptedValueCents: number;
    unacceptedCount: number;
    unacceptedValueCents: number;
    acceptanceRatePct: number;
  };
  accrual: {
    invoiceCount: number;
    paidCount: number;
    partialCount: number;
    unpaidCount: number;
    subtotalCents: number;
    discountCents: number;
    netTaxableSalesCents: number;
    taxBilledCents: number;
    totalBilledCents: number;
    collectedAgainstYearInvoicesCents: number;
    outstandingYearEndReceivablesCents: number;
  };
  cashBasis: {
    receiptCount: number;
    grossCollectedCents: number;
    taxIncludedOnReceiptsCents: number;
    netReceiptsExcludingReportedTaxCents: number;
    byPaymentMethod: PaymentMethodSummary[];
  };
  quarters: QuarterSummary[];
  months: MonthSummary[];
  categories: CategoryRevenueSummary[];
  clients: ClientAnnualSummary[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: 'Bank Transfer / ACH',
  CHECK: 'Check',
  CASH: 'Cash',
  ONLINE_GATEWAY: 'Online Gateway',
  OTHER: 'Other',
};

export function getAvailableReportYears(
  quotes: Quote[],
  invoices: Invoice[],
  receipts: Receipt[],
  currentYear: string
): string[] {
  const years = new Set<string>([currentYear]);
  for (const q of quotes) {
    if (q.issueDate.length >= 4) years.add(q.issueDate.slice(0, 4));
  }
  for (const inv of invoices) {
    if (inv.issueDate.length >= 4) years.add(inv.issueDate.slice(0, 4));
  }
  for (const r of receipts) {
    if (r.paymentDate.length >= 4) years.add(r.paymentDate.slice(0, 4));
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

function getMonthIndex(isoDate: string): number {
  const m = Number.parseInt(isoDate.slice(5, 7), 10);
  if (!Number.isFinite(m) || m < 1 || m > 12) return 0;
  return m - 1;
}

export function computeYearlyBookkeepingReport(
  quotes: Quote[],
  invoices: Invoice[],
  receipts: Receipt[],
  year: string,
  generatedDate: string
): YearlyBookkeepingReport {
  const yearQuotes = quotes.filter((q) => q.issueDate.startsWith(`${year}-`));
  const yearInvoices = invoices.filter((inv) => inv.issueDate.startsWith(`${year}-`));
  const yearReceipts = receipts.filter((r) => r.paymentDate.startsWith(`${year}-`));

  // 1. Quotes summary
  const acceptedQuotes = yearQuotes.filter((q) => q.status === 'ACCEPTED');
  const unacceptedQuotes = yearQuotes.filter((q) => q.status === 'UNACCEPTED');
  const quotesTotalValueCents = yearQuotes.reduce((s, q) => s + q.totalCents, 0);
  const quotesAcceptedValueCents = acceptedQuotes.reduce((s, q) => s + q.totalCents, 0);
  const quotesUnacceptedValueCents = unacceptedQuotes.reduce((s, q) => s + q.totalCents, 0);
  const acceptanceRatePct =
    yearQuotes.length > 0
      ? Math.round((acceptedQuotes.length / yearQuotes.length) * 1000) / 10
      : 0;

  // 2. Accrual (Invoices issued in `year`)
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  let subtotalCents = 0;
  let discountCents = 0;
  let taxBilledCents = 0;
  let totalBilledCents = 0;
  let collectedAgainstYearInvoicesCents = 0;
  let outstandingYearEndReceivablesCents = 0;

  for (const inv of yearInvoices) {
    if (inv.status === 'PAID') paidCount += 1;
    else if (inv.status === 'PARTIAL') partialCount += 1;
    else unpaidCount += 1;

    subtotalCents += inv.subtotalCents;
    discountCents += inv.discountCents;
    taxBilledCents += inv.taxCents;
    totalBilledCents += inv.totalCents;
    collectedAgainstYearInvoicesCents += inv.amountPaidCents;
    outstandingYearEndReceivablesCents += Math.max(0, inv.totalCents - inv.amountPaidCents);
  }
  const netTaxableSalesCents = Math.max(0, subtotalCents - discountCents);

  // 3. Cash Basis (Receipts collected in `year`)
  const methodMap = new Map<PaymentMethod, PaymentMethodSummary>();
  (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).forEach((method) => {
    methodMap.set(method, {
      method,
      label: PAYMENT_METHOD_LABELS[method],
      count: 0,
      totalCents: 0,
    });
  });

  let grossCollectedCents = 0;
  let taxIncludedOnReceiptsCents = 0;
  for (const r of yearReceipts) {
    grossCollectedCents += r.amountPaidCents;
    taxIncludedOnReceiptsCents += r.taxCents;
    const entry = methodMap.get(r.paymentMethod);
    if (entry) {
      entry.count += 1;
      entry.totalCents += r.amountPaidCents;
    }
  }

  const byPaymentMethod = Array.from(methodMap.values()).filter((m) => m.count > 0);

  // 4. Monthly & Quarterly breakdowns
  const months: MonthSummary[] = MONTH_NAMES.map((label, idx) => ({
    monthIndex: idx,
    monthKey: `${year}-${String(idx + 1).padStart(2, '0')}`,
    monthLabel: label,
    quotesCount: 0,
    quotesAcceptedCents: 0,
    invoicesCount: 0,
    invoicedSubtotalCents: 0,
    invoicedDiscountCents: 0,
    invoicedTaxCents: 0,
    invoicedTotalCents: 0,
    receiptsCount: 0,
    cashCollectedCents: 0,
  }));

  for (const q of yearQuotes) {
    const m = months[getMonthIndex(q.issueDate)];
    m.quotesCount += 1;
    if (q.status === 'ACCEPTED') m.quotesAcceptedCents += q.totalCents;
  }

  for (const inv of yearInvoices) {
    const m = months[getMonthIndex(inv.issueDate)];
    m.invoicesCount += 1;
    m.invoicedSubtotalCents += inv.subtotalCents;
    m.invoicedDiscountCents += inv.discountCents;
    m.invoicedTaxCents += inv.taxCents;
    m.invoicedTotalCents += inv.totalCents;
  }

  for (const r of yearReceipts) {
    const m = months[getMonthIndex(r.paymentDate)];
    m.receiptsCount += 1;
    m.cashCollectedCents += r.amountPaidCents;
  }

  const quarterDefs: Array<{ quarter: QuarterSummary['quarter']; label: string; indices: number[] }> = [
    { quarter: 'Q1', label: 'Q1 (Jan–Mar)', indices: [0, 1, 2] },
    { quarter: 'Q2', label: 'Q2 (Apr–Jun)', indices: [3, 4, 5] },
    { quarter: 'Q3', label: 'Q3 (Jul–Sep)', indices: [6, 7, 8] },
    { quarter: 'Q4', label: 'Q4 (Oct–Dec)', indices: [9, 10, 11] },
  ];

  const quarters: QuarterSummary[] = quarterDefs.map((qDef) => {
    const slice = qDef.indices.map((i) => months[i]);
    const qQuotes = yearQuotes.filter((q) => qDef.indices.includes(getMonthIndex(q.issueDate)));
    return {
      quarter: qDef.quarter,
      label: qDef.label,
      quotesCount: slice.reduce((s, m) => s + m.quotesCount, 0),
      quotesAcceptedCount: qQuotes.filter((q) => q.status === 'ACCEPTED').length,
      quotesAcceptedCents: slice.reduce((s, m) => s + m.quotesAcceptedCents, 0),
      invoicesCount: slice.reduce((s, m) => s + m.invoicesCount, 0),
      invoicedSubtotalCents: slice.reduce((s, m) => s + m.invoicedSubtotalCents, 0),
      invoicedDiscountCents: slice.reduce((s, m) => s + m.invoicedDiscountCents, 0),
      invoicedTaxCents: slice.reduce((s, m) => s + m.invoicedTaxCents, 0),
      invoicedTotalCents: slice.reduce((s, m) => s + m.invoicedTotalCents, 0),
      receiptsCount: slice.reduce((s, m) => s + m.receiptsCount, 0),
      cashCollectedCents: slice.reduce((s, m) => s + m.cashCollectedCents, 0),
    };
  });

  // 5. Service Category Revenue Breakdown (from invoices issued in `year`)
  const catMap = new Map<string, { lineItemCount: number; billedPreTaxCents: number }>();
  for (const cat of companyConfig.serviceCategories) {
    catMap.set(cat.label, { lineItemCount: 0, billedPreTaxCents: 0 });
  }
  for (const inv of yearInvoices) {
    for (const li of inv.lineItems) {
      const key = li.category || 'Uncategorized';
      const existing = catMap.get(key) || { lineItemCount: 0, billedPreTaxCents: 0 };
      existing.lineItemCount += 1;
      existing.billedPreTaxCents += li.lineTotalCents;
      catMap.set(key, existing);
    }
  }
  const totalLinePreTax = Array.from(catMap.values()).reduce((s, c) => s + c.billedPreTaxCents, 0);
  const categories: CategoryRevenueSummary[] = Array.from(catMap.entries())
    .filter(([, v]) => v.lineItemCount > 0)
    .map(([category, v]) => ({
      category,
      lineItemCount: v.lineItemCount,
      billedPreTaxCents: v.billedPreTaxCents,
      sharePct:
        totalLinePreTax > 0 ? Math.round((v.billedPreTaxCents / totalLinePreTax) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.billedPreTaxCents - a.billedPreTaxCents);

  // 6. Client Annual Ledger Summary
  const clientMap = new Map<string, ClientAnnualSummary>();
  const ensureClient = (clientId: string, clientName: string): ClientAnnualSummary => {
    const existing = clientMap.get(clientId);
    if (existing) return existing;
    const created: ClientAnnualSummary = {
      clientId,
      clientName,
      quotesCount: 0,
      quotesAcceptedCents: 0,
      invoicesCount: 0,
      invoicedPreTaxCents: 0,
      invoicedTaxCents: 0,
      invoicedTotalCents: 0,
      cashCollectedCents: 0,
      outstandingBalanceCents: 0,
    };
    clientMap.set(clientId, created);
    return created;
  };

  for (const q of yearQuotes) {
    const c = ensureClient(q.clientId, q.clientName);
    c.quotesCount += 1;
    if (q.status === 'ACCEPTED') c.quotesAcceptedCents += q.totalCents;
  }
  for (const inv of yearInvoices) {
    const c = ensureClient(inv.clientId, inv.clientName);
    c.invoicesCount += 1;
    c.invoicedPreTaxCents += Math.max(0, inv.subtotalCents - inv.discountCents);
    c.invoicedTaxCents += inv.taxCents;
    c.invoicedTotalCents += inv.totalCents;
    c.outstandingBalanceCents += Math.max(0, inv.totalCents - inv.amountPaidCents);
  }
  for (const r of yearReceipts) {
    const c = ensureClient(r.clientId, r.clientName);
    c.cashCollectedCents += r.amountPaidCents;
  }

  const clients = Array.from(clientMap.values()).sort(
    (a, b) => b.cashCollectedCents - a.cashCollectedCents || b.invoicedTotalCents - a.invoicedTotalCents
  );

  return {
    year,
    generatedDate,
    quotes: {
      totalCount: yearQuotes.length,
      totalValueCents: quotesTotalValueCents,
      acceptedCount: acceptedQuotes.length,
      acceptedValueCents: quotesAcceptedValueCents,
      unacceptedCount: unacceptedQuotes.length,
      unacceptedValueCents: quotesUnacceptedValueCents,
      acceptanceRatePct,
    },
    accrual: {
      invoiceCount: yearInvoices.length,
      paidCount,
      partialCount,
      unpaidCount,
      subtotalCents,
      discountCents,
      netTaxableSalesCents,
      taxBilledCents,
      totalBilledCents,
      collectedAgainstYearInvoicesCents,
      outstandingYearEndReceivablesCents,
    },
    cashBasis: {
      receiptCount: yearReceipts.length,
      grossCollectedCents,
      taxIncludedOnReceiptsCents,
      netReceiptsExcludingReportedTaxCents: Math.max(
        0,
        grossCollectedCents - taxIncludedOnReceiptsCents
      ),
      byPaymentMethod,
    },
    quarters,
    months,
    categories,
    clients,
  };
}
