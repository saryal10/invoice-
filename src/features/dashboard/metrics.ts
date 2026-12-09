import { Invoice, Quote, QuoteAuditLog, Receipt } from '../../types/operations';

export interface DashboardMetrics {
  quotes: {
    totalCount: number;
    totalValueCents: number;
    acceptedCount: number;
    acceptedValueCents: number;
    unacceptedCount: number;
    unacceptedValueCents: number;
    acceptanceRatePct: number;
  };
  invoices: {
    totalCount: number;
    unpaidTotalCents: number;
    overdueCount: number;
    overdueCents: number;
    upcomingCount: number;
    upcomingCents: number;
    paidCount: number;
    paidTotalCents: number;
  };
  receipts: {
    totalCount: number;
    mtdRevenueCents: number;
    ytdRevenueCents: number;
    allTimeRevenueCents: number;
  };
}

export interface ActivityEntry {
  id: string;
  kind: 'QUOTE' | 'INVOICE' | 'RECEIPT' | 'AUDIT';
  referenceNumber: string;
  clientOrActor: string;
  summary: string;
  amountCents?: number;
  date: string;
  statusLabel: string;
  targetId: string;
}

export function isInvoiceOverdue(invoice: Invoice, referenceIsoDate: string): boolean {
  if (invoice.status === 'PAID') return false;
  return invoice.dueDate < referenceIsoDate;
}

export function computeDashboardMetrics(
  quotes: Quote[],
  invoices: Invoice[],
  receipts: Receipt[],
  referenceIsoDate: string
): DashboardMetrics {
  const acceptedQuotes = quotes.filter((q) => q.status === 'ACCEPTED');
  const unacceptedQuotes = quotes.filter((q) => q.status === 'UNACCEPTED');

  const totalQuoteValue = quotes.reduce((s, q) => s + q.totalCents, 0);
  const acceptedValue = acceptedQuotes.reduce((s, q) => s + q.totalCents, 0);
  const unacceptedValue = unacceptedQuotes.reduce((s, q) => s + q.totalCents, 0);
  const acceptanceRatePct =
    quotes.length > 0 ? Math.round((acceptedQuotes.length / quotes.length) * 1000) / 10 : 0;

  let overdueCount = 0;
  let overdueCents = 0;
  let upcomingCount = 0;
  let upcomingCents = 0;
  let paidCount = 0;
  let paidTotalCents = 0;

  for (const inv of invoices) {
    if (inv.status === 'PAID') {
      paidCount += 1;
      paidTotalCents += inv.totalCents;
    } else {
      const remaining = Math.max(0, inv.totalCents - inv.amountPaidCents);
      if (isInvoiceOverdue(inv, referenceIsoDate)) {
        overdueCount += 1;
        overdueCents += remaining;
      } else {
        upcomingCount += 1;
        upcomingCents += remaining;
      }
      if (inv.amountPaidCents > 0) {
        paidTotalCents += inv.amountPaidCents;
      }
    }
  }

  const currentYear = referenceIsoDate.slice(0, 4);
  const currentMonth = referenceIsoDate.slice(0, 7);

  let mtdRevenueCents = 0;
  let ytdRevenueCents = 0;
  let allTimeRevenueCents = 0;

  for (const rcpt of receipts) {
    allTimeRevenueCents += rcpt.amountPaidCents;
    if (rcpt.paymentDate.startsWith(currentYear)) {
      ytdRevenueCents += rcpt.amountPaidCents;
    }
    if (rcpt.paymentDate.startsWith(currentMonth)) {
      mtdRevenueCents += rcpt.amountPaidCents;
    }
  }

  return {
    quotes: {
      totalCount: quotes.length,
      totalValueCents: totalQuoteValue,
      acceptedCount: acceptedQuotes.length,
      acceptedValueCents: acceptedValue,
      unacceptedCount: unacceptedQuotes.length,
      unacceptedValueCents: unacceptedValue,
      acceptanceRatePct,
    },
    invoices: {
      totalCount: invoices.length,
      unpaidTotalCents: overdueCents + upcomingCents,
      overdueCount,
      overdueCents,
      upcomingCount,
      upcomingCents,
      paidCount,
      paidTotalCents,
    },
    receipts: {
      totalCount: receipts.length,
      mtdRevenueCents,
      ytdRevenueCents,
      allTimeRevenueCents,
    },
  };
}

export function buildRecentActivity(
  quotes: Quote[],
  invoices: Invoice[],
  receipts: Receipt[],
  auditLogs: QuoteAuditLog[],
  limit = 10
): ActivityEntry[] {
  const entries: ActivityEntry[] = [];

  for (const q of quotes) {
    entries.push({
      id: `act_q_${q.id}`,
      kind: 'QUOTE',
      referenceNumber: q.quoteNumber,
      clientOrActor: q.clientName,
      summary: `${q.lineItemCount} line item${q.lineItemCount === 1 ? '' : 's'} · Exp ${q.expirationDate}`,
      amountCents: q.totalCents,
      date: q.issueDate,
      statusLabel: q.status,
      targetId: q.id,
    });
  }

  for (const inv of invoices) {
    entries.push({
      id: `act_inv_${inv.id}`,
      kind: 'INVOICE',
      referenceNumber: inv.invoiceNumber,
      clientOrActor: inv.clientName,
      summary: `Due ${inv.dueDate}${inv.quoteNumber ? ` · From ${inv.quoteNumber}` : ''}`,
      amountCents: inv.totalCents,
      date: inv.issueDate,
      statusLabel: inv.status,
      targetId: inv.id,
    });
  }

  for (const r of receipts) {
    entries.push({
      id: `act_rcpt_${r.id}`,
      kind: 'RECEIPT',
      referenceNumber: r.receiptNumber,
      clientOrActor: r.clientName,
      summary: `${r.paymentMethod.replace('_', ' ')}${r.invoiceNumber ? ` · ${r.invoiceNumber}` : ''}`,
      amountCents: r.amountPaidCents,
      date: r.paymentDate,
      statusLabel: 'PAID',
      targetId: r.id,
    });
  }

  for (const log of auditLogs) {
    entries.push({
      id: `act_aud_${log.id}`,
      kind: 'AUDIT',
      referenceNumber: log.quoteNumber,
      clientOrActor: log.changedByEmail,
      summary: `${log.previousStatus} → ${log.newStatus}: ${log.reason}`,
      date: log.timestamp.slice(0, 10),
      statusLabel: 'ADMIN OVERRIDE',
      targetId: log.quoteId,
    });
  }

  return entries
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}
