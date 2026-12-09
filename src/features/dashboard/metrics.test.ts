import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDashboardMetrics } from './metrics';
import { Invoice, Quote, Receipt } from '../../types/operations';

test('dashboard metrics accurately aggregate quotes, overdue/upcoming invoices, and MTD/YTD receipts', () => {
  const quotes: Quote[] = [
    {
      id: 'q1',
      quoteNumber: 'QT-2026-0001',
      clientId: 'c1',
      clientName: 'Alpha',
      issueDate: '2026-12-01',
      expirationDate: '2026-12-30',
      status: 'ACCEPTED',
      subtotalCents: 100000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 100000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      acceptedAt: '2026-12-01T10:00:00Z',
      acceptedByUserId: 'u1',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'q2',
      quoteNumber: 'QT-2026-0002',
      clientId: 'c1',
      clientName: 'Beta',
      issueDate: '2026-12-01',
      expirationDate: '2026-12-30',
      status: 'UNACCEPTED',
      subtotalCents: 50000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 50000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      acceptedAt: '',
      acceptedByUserId: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'i1',
      invoiceNumber: 'INV-2026-0001',
      clientId: 'c1',
      clientName: 'Alpha',
      quoteId: 'q1',
      quoteNumber: 'QT-2026-0001',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15', // Overdue as of 2026-12-02
      status: 'UNPAID',
      subtotalCents: 80000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 80000,
      amountPaidCents: 0,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'i2',
      invoiceNumber: 'INV-2026-0002',
      clientId: 'c1',
      clientName: 'Beta',
      quoteId: '',
      quoteNumber: '',
      issueDate: '2026-12-01',
      dueDate: '2026-12-20', // Upcoming as of 2026-12-02
      status: 'PARTIAL',
      subtotalCents: 60000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 60000,
      amountPaidCents: 20000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'i3',
      invoiceNumber: 'INV-2026-0003',
      clientId: 'c1',
      clientName: 'Gamma',
      quoteId: '',
      quoteNumber: '',
      issueDate: '2026-11-01',
      dueDate: '2026-11-10',
      status: 'PAID',
      subtotalCents: 40000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 40000,
      amountPaidCents: 40000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const receipts: Receipt[] = [
    {
      id: 'r1',
      receiptNumber: 'RCPT-2026-0001',
      clientId: 'c1',
      clientName: 'Gamma',
      invoiceId: 'i3',
      invoiceNumber: 'INV-2026-0003',
      paymentDate: '2026-11-12',
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'WIRE-01',
      amountPaidCents: 40000,
      subtotalCents: 40000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 40000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'r2',
      receiptNumber: 'RCPT-2026-0002',
      clientId: 'c1',
      clientName: 'Beta',
      invoiceId: 'i2',
      invoiceNumber: 'INV-2026-0002',
      paymentDate: '2026-12-02',
      paymentMethod: 'CHECK',
      paymentReference: 'CHK-104',
      amountPaidCents: 20000,
      subtotalCents: 20000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 20000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const metrics = computeDashboardMetrics(quotes, invoices, receipts, '2026-12-02');

  assert.equal(metrics.quotes.totalCount, 2);
  assert.equal(metrics.quotes.totalValueCents, 150000);
  assert.equal(metrics.quotes.acceptedCount, 1);
  assert.equal(metrics.quotes.unacceptedCount, 1);
  assert.equal(metrics.quotes.acceptanceRatePct, 50);

  assert.equal(metrics.invoices.overdueCount, 1);
  assert.equal(metrics.invoices.overdueCents, 80000);
  assert.equal(metrics.invoices.upcomingCount, 1);
  assert.equal(metrics.invoices.upcomingCents, 40000); // 60000 - 20000
  assert.equal(metrics.invoices.unpaidTotalCents, 120000);
  assert.equal(metrics.invoices.paidTotalCents, 60000); // 40000 + 20000 partial

  assert.equal(metrics.receipts.mtdRevenueCents, 20000);
  assert.equal(metrics.receipts.ytdRevenueCents, 60000);
});
