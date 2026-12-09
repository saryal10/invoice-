import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDocumentTotals,
  computeLineTotalCents,
  deriveInvoiceStatus,
  dollarsToCents,
  formatCents,
  generateDocumentNumber,
} from './money';

test('integer cents math avoids floating point drift', () => {
  assert.equal(dollarsToCents('19.99'), 1999);
  assert.equal(dollarsToCents(145.5), 14550);
  assert.equal(computeLineTotalCents(3, 1999), 5997);
});

test('document totals calculate discount and tax in basis points accurately', () => {
  const summary = computeDocumentTotals(
    [
      { quantity: 10, unitPriceCents: 20000 }, // $2,000.00
      { quantity: 5, unitPriceCents: 15000 },  // $750.00
    ],
    25000, // $250.00 discount
    850    // 8.50% tax
  );

  assert.equal(summary.subtotalCents, 275000);
  assert.equal(summary.discountCents, 25000);
  assert.equal(summary.taxCents, 21250); // 250000 * 0.085 = 21250
  assert.equal(summary.totalCents, 271250);
  assert.equal(formatCents(summary.totalCents), '$2,712.50');
});

test('invoice payment status derives UNPAID, PARTIAL, and PAID correctly', () => {
  assert.equal(deriveInvoiceStatus(10000, 0), 'UNPAID');
  assert.equal(deriveInvoiceStatus(10000, 4500), 'PARTIAL');
  assert.equal(deriveInvoiceStatus(10000, 10000), 'PAID');
  assert.equal(deriveInvoiceStatus(10000, 12000), 'PAID');
});

test('sequential document numbering increments cleanly', () => {
  const next = generateDocumentNumber('QT', ['QT-2026-0001', 'QT-2026-0004'], 2026);
  assert.equal(next, 'QT-2026-0005');
});
