import { z } from 'zod';
import { LineItem, InvoiceStatus } from '../../types/operations';

export const lineItemInputSchema = z.object({
  id: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  description: z.string().trim().min(1, 'Description is required').max(300),
  category: z.string().trim().min(1, 'Category is required').max(80),
  quantity: z.number().positive('Quantity must be > 0').max(100000),
  unitPriceCents: z.number().int('Unit price must be integer cents').min(0).max(1_000_000_000),
});

export function computeLineTotalCents(quantity: number, unitPriceCents: number): number {
  return Math.round(quantity * unitPriceCents);
}

export interface TotalsSummary {
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
}

export function computeDocumentTotals(
  items: Array<Pick<LineItem, 'quantity' | 'unitPriceCents'>>,
  discountCents: number,
  taxRateBps: number
): TotalsSummary {
  const safeDiscount = Math.max(0, Math.round(discountCents));
  const safeTaxBps = Math.max(0, Math.min(10000, Math.round(taxRateBps)));
  const subtotalCents = items.reduce(
    (sum, item) => sum + computeLineTotalCents(item.quantity, item.unitPriceCents),
    0
  );
  const clampedDiscount = Math.min(safeDiscount, subtotalCents);
  const taxableCents = Math.max(0, subtotalCents - clampedDiscount);
  const taxCents = Math.round((taxableCents * safeTaxBps) / 10000);
  const totalCents = taxableCents + taxCents;

  return {
    subtotalCents,
    discountCents: clampedDiscount,
    taxRateBps: safeTaxBps,
    taxCents,
    totalCents,
  };
}

export function deriveInvoiceStatus(totalCents: number, amountPaidCents: number): InvoiceStatus {
  if (amountPaidCents <= 0) return 'UNPAID';
  if (amountPaidCents >= totalCents) return 'PAID';
  return 'PARTIAL';
}

export function formatCents(cents: number, symbol = '$'): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = (abs / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${negative ? '-' : ''}${symbol}${dollars}`;
}

export function dollarsToCents(input: string | number): number {
  const num = typeof input === 'number' ? input : Number(String(input).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function centsToDollarsInput(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

export function generateDocumentNumber(prefix: string, existingNumbers: string[], year?: number): string {
  const y = year ?? new Date().getFullYear();
  const base = `${prefix}-${y}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(base)) {
      const suffix = parseInt(num.slice(base.length), 10);
      if (Number.isFinite(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }
  return `${base}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createEntityId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}
