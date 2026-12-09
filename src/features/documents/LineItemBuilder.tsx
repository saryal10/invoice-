import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { companyConfig } from '../../config/company.config';
import { LineItem } from '../../types/operations';
import {
  centsToDollarsInput,
  computeDocumentTotals,
  computeLineTotalCents,
  createEntityId,
  dollarsToCents,
  formatCents,
} from './money';

interface LineItemBuilderProps {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
  discountCents: number;
  onDiscountChange: (cents: number) => void;
  taxRateBps: number;
  onTaxRateBpsChange: (bps: number) => void;
  readOnly?: boolean;
}

export function LineItemBuilder({
  items,
  onChange,
  discountCents,
  onDiscountChange,
  taxRateBps,
  onTaxRateBpsChange,
  readOnly = false,
}: LineItemBuilderProps) {
  const totals = computeDocumentTotals(items, discountCents, taxRateBps);

  const handleAddRow = () => {
    const defaultCategory = companyConfig.serviceCategories[0];
    const nextItem: LineItem = {
      id: createEntityId('li'),
      sortOrder: items.length,
      description: '',
      category: defaultCategory.label,
      quantity: 1,
      unitPriceCents: defaultCategory.defaultUnitRateCents,
      lineTotalCents: defaultCategory.defaultUnitRateCents,
    };
    onChange([...items, nextItem]);
  };

  const updateRow = (index: number, patch: Partial<LineItem>) => {
    const next = items.map((item, i) => {
      if (i !== index) return item;
      const merged = { ...item, ...patch };
      merged.lineTotalCents = computeLineTotalCents(merged.quantity, merged.unitPriceCents);
      return merged;
    });
    onChange(next);
  };

  const removeRow = (index: number) => {
    if (items.length <= 1) return;
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">Line Items</h3>
        {!readOnly && (
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Line Item
          </button>
        )}
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-2.5 px-3 w-[38%]">Description</th>
              <th className="py-2.5 px-3 w-[22%]">Category</th>
              <th className="py-2.5 px-3 w-[11%] text-right">Qty</th>
              <th className="py-2.5 px-3 w-[15%] text-right">Unit Price ($)</th>
              <th className="py-2.5 px-3 w-[14%] text-right">Line Total</th>
              {!readOnly && <th className="py-2.5 px-2 w-10 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((item, idx) => (
              <tr key={item.id} className="align-top">
                <td className="p-2">
                  <input
                    type="text"
                    aria-label={`Line item ${idx + 1} description`}
                    value={item.description}
                    disabled={readOnly}
                    onChange={(e) => updateRow(idx, { description: e.target.value })}
                    placeholder="e.g., Kubernetes production cluster setup"
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                    required
                  />
                </td>
                <td className="p-2">
                  <select
                    aria-label={`Line item ${idx + 1} category`}
                    value={item.category}
                    disabled={readOnly}
                    onChange={(e) => {
                      const cat = companyConfig.serviceCategories.find(
                        (c) => c.label === e.target.value
                      );
                      updateRow(idx, {
                        category: e.target.value,
                        unitPriceCents:
                          item.unitPriceCents === 0 && cat
                            ? cat.defaultUnitRateCents
                            : item.unitPriceCents,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                  >
                    {companyConfig.serviceCategories.map((cat) => (
                      <option key={cat.id} value={cat.label}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    aria-label={`Line item ${idx + 1} quantity`}
                    min="0.25"
                    step="0.25"
                    value={item.quantity}
                    disabled={readOnly}
                    onChange={(e) => {
                      const qty = Number(e.target.value);
                      updateRow(idx, { quantity: Number.isFinite(qty) && qty > 0 ? qty : 1 });
                    }}
                    className="w-full px-2 py-1.5 text-sm text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    aria-label={`Line item ${idx + 1} unit price`}
                    min="0"
                    step="0.01"
                    value={(item.unitPriceCents / 100).toFixed(2)}
                    disabled={readOnly}
                    onChange={(e) =>
                      updateRow(idx, { unitPriceCents: dollarsToCents(e.target.value) })
                    }
                    className="w-full px-2 py-1.5 text-sm text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                  />
                </td>
                <td className="p-2 text-right font-mono tabular-nums text-slate-900 font-medium pt-3.5">
                  {formatCents(item.lineTotalCents, companyConfig.defaults.currencySymbol)}
                </td>
                {!readOnly && (
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      disabled={items.length <= 1}
                      aria-label={`Remove line item ${idx + 1}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Discount, Tax, and Totals */}
      <div className="flex flex-col sm:flex-row sm:justify-end">
        <div className="w-full sm:w-80 bg-white border border-slate-200 rounded-lg p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatCents(totals.subtotalCents, companyConfig.defaults.currencySymbol)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label htmlFor="doc-discount" className="text-slate-600">
              Discount ($)
            </label>
            <input
              id="doc-discount"
              type="number"
              min="0"
              step="0.01"
              disabled={readOnly}
              value={centsToDollarsInput(discountCents)}
              onChange={(e) => onDiscountChange(dollarsToCents(e.target.value))}
              className="w-28 px-2 py-1 text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <label htmlFor="doc-tax-pct" className="text-slate-600">
              Tax Rate (%)
            </label>
            <input
              id="doc-tax-pct"
              type="number"
              min="0"
              max="100"
              step="0.05"
              disabled={readOnly}
              value={(taxRateBps / 100).toFixed(2)}
              onChange={(e) => {
                const pct = Number(e.target.value);
                onTaxRateBpsChange(
                  Number.isFinite(pct) ? Math.max(0, Math.min(10000, Math.round(pct * 100))) : 0
                );
              }}
              className="w-28 px-2 py-1 text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span>Tax Amount</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatCents(totals.taxCents, companyConfig.defaults.currencySymbol)}
            </span>
          </div>

          <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-900 text-base">
            <span>Total</span>
            <span className="font-mono tabular-nums">
              {formatCents(totals.totalCents, companyConfig.defaults.currencySymbol)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
