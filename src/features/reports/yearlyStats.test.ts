import test from 'node:test';
import assert from 'node:assert/strict';
import { computeYearlyBookkeepingReport, getAvailableReportYears } from './yearlyStats';
import { Invoice, Quote, Receipt } from '../../types/operations';

test('getAvailableReportYears returns sorted unique years including current year', () => {
  const quotes = [{ issueDate: '2024-05-01' }] as Quote[];
  const invoices = [{ issueDate: '2025-03-15' }] as Invoice[];
  const receipts = [{ paymentDate: '2025-11-20' }] as Receipt[];

  assert.deepEqual(
    getAvailableReportYears(quotes, invoices, receipts, '2026'),
    ['2026', '2025', '2024']
  );
});

test('computeYearlyBookkeepingReport accurately isolates target year and calculates cash, accrual, quarterly, category, and client stats', () => {
  const quotes: Quote[] = [
    {
      id: 'q26_1',
      quoteNumber: 'QT-2026-0001',
      clientId: 'c1',
      clientName: 'Alpha Corp',
      issueDate: '2026-02-10', // Q1
      expirationDate: '2026-03-10',
      status: 'ACCEPTED',
      subtotalCents: 100000,
      discountCents: 10000,
      taxRateBps: 850,
      taxCents: 7650,
      totalCents: 97650,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      acceptedAt: '2026-02-11T00:00:00Z',
      acceptedByUserId: 'u1',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'q25_old',
      quoteNumber: 'QT-2025-0099',
      clientId: 'c1',
      clientName: 'Alpha Corp',
      issueDate: '2025-12-20', // Excluded from 2026
      expirationDate: '2026-01-20',
      status: 'ACCEPTED',
      subtotalCents: 500000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 500000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      acceptedAt: '2025-12-21T00:00:00Z',
      acceptedByUserId: 'u1',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'i26_1',
      invoiceNumber: 'INV-2026-0001',
      clientId: 'c1',
      clientName: 'Alpha Corp',
      quoteId: 'q26_1',
      quoteNumber: 'QT-2026-0001',
      issueDate: '2026-02-15', // Q1
      dueDate: '2026-03-01',
      status: 'PAID',
      subtotalCents: 100000,
      discountCents: 10000,
      taxRateBps: 850,
      taxCents: 7650,
      totalCents: 97650,
      amountPaidCents: 97650,
      lineItemCount: 2,
      lineItems: [
        {
          id: 'li1',
          sortOrder: 0,
          description: 'K8s cluster',
          category: 'Infrastructure Setup',
          quantity: 1,
          unitPriceCents: 60000,
          lineTotalCents: 60000,
        },
        {
          id: 'li2',
          sortOrder: 1,
          description: 'API service',
          category: 'Software Solution',
          quantity: 1,
          unitPriceCents: 40000,
          lineTotalCents: 40000,
        },
      ],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'i26_2',
      invoiceNumber: 'INV-2026-0002',
      clientId: 'c2',
      clientName: 'Beta LLC',
      quoteId: '',
      quoteNumber: '',
      issueDate: '2026-10-05', // Q4
      dueDate: '2026-10-19',
      status: 'PARTIAL',
      subtotalCents: 50000,
      discountCents: 0,
      taxRateBps: 1000,
      taxCents: 5000,
      totalCents: 55000,
      amountPaidCents: 20000,
      lineItemCount: 1,
      lineItems: [
        {
          id: 'li3',
          sortOrder: 0,
          description: 'Audit',
          category: 'Security & Compliance Audit',
          quantity: 1,
          unitPriceCents: 50000,
          lineTotalCents: 50000,
        },
      ],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const receipts: Receipt[] = [
    {
      id: 'r26_1',
      receiptNumber: 'RCPT-2026-0001',
      clientId: 'c1',
      clientName: 'Alpha Corp',
      invoiceId: 'i26_1',
      invoiceNumber: 'INV-2026-0001',
      paymentDate: '2026-02-20', // Q1
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'ACH-1',
      amountPaidCents: 97650,
      subtotalCents: 100000,
      discountCents: 10000,
      taxRateBps: 850,
      taxCents: 7650,
      totalCents: 97650,
      lineItemCount: 2,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'r26_2',
      receiptNumber: 'RCPT-2026-0002',
      clientId: 'c2',
      clientName: 'Beta LLC',
      invoiceId: 'i26_2',
      invoiceNumber: 'INV-2026-0002',
      paymentDate: '2026-10-10', // Q4
      paymentMethod: 'CHECK',
      paymentReference: 'CHK-22',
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
    {
      id: 'r25_old',
      receiptNumber: 'RCPT-2025-0010',
      clientId: 'c1',
      clientName: 'Alpha Corp',
      invoiceId: '',
      invoiceNumber: '',
      paymentDate: '2025-11-01', // Excluded from 2026
      paymentMethod: 'CASH',
      paymentReference: 'CSH-1',
      amountPaidCents: 30000,
      subtotalCents: 30000,
      discountCents: 0,
      taxRateBps: 0,
      taxCents: 0,
      totalCents: 30000,
      lineItemCount: 1,
      lineItems: [],
      notes: '',
      ownerId: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const report = computeYearlyBookkeepingReport(quotes, invoices, receipts, '2026', '2026-12-03');

  assert.equal(report.year, '2026');
  assert.equal(report.quotes.totalCount, 1);
  assert.equal(report.quotes.acceptedValueCents, 97650);

  // Accrual
  assert.equal(report.accrual.invoiceCount, 2);
  assert.equal(report.accrual.subtotalCents, 150000);
  assert.equal(report.accrual.discountCents, 10000);
  assert.equal(report.accrual.netTaxableSalesCents, 140000);
  assert.equal(report.accrual.taxBilledCents, 12650);
  assert.equal(report.accrual.totalBilledCents, 152650);
  assert.equal(report.accrual.outstandingYearEndReceivablesCents, 35000);

  // Cash basis
  assert.equal(report.cashBasis.receiptCount, 2);
  assert.equal(report.cashBasis.grossCollectedCents, 117650);
  assert.equal(report.cashBasis.taxIncludedOnReceiptsCents, 7650);
  assert.equal(report.cashBasis.netReceiptsExcludingReportedTaxCents, 110000);
  assert.equal(report.cashBasis.byPaymentMethod.length, 2);

  // Quarters
  assert.equal(report.quarters[0].quarter, 'Q1');
  assert.equal(report.quarters[0].invoicedTotalCents, 97650);
  assert.equal(report.quarters[0].cashCollectedCents, 97650);
  assert.equal(report.quarters[3].quarter, 'Q4');
  assert.equal(report.quarters[3].invoicedTotalCents, 55000);
  assert.equal(report.quarters[3].cashCollectedCents, 20000);

  // Categories
  assert.equal(report.categories.length, 3);
  assert.equal(report.categories[0].category, 'Infrastructure Setup');
  assert.equal(report.categories[0].billedPreTaxCents, 60000);
  assert.equal(report.categories[0].sharePct, 40);

  // Clients
  assert.equal(report.clients.length, 2);
  assert.equal(report.clients[0].clientName, 'Alpha Corp');
  assert.equal(report.clients[0].outstandingBalanceCents, 0);
  assert.equal(report.clients[1].clientName, 'Beta LLC');
  assert.equal(report.clients[1].outstandingBalanceCents, 35000);
});
