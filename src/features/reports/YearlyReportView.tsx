import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileSpreadsheet, Lock, Printer } from 'lucide-react';
import { useOperations } from '../../context/OperationsContext';
import { companyConfig } from '../../config/company.config';
import { formatCents, todayIsoDate } from '../documents/money';
import { AppRoute } from '../dashboard/DashboardView';
import {
  computeYearlyBookkeepingReport,
  getAvailableReportYears,
} from './yearlyStats';
import { downloadYearlyReportPdf, exportYearlyLedgerCsv } from './yearlyReportPdf';

interface YearlyReportViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function YearlyReportView({ onNavigate }: YearlyReportViewProps) {
  const { session, quotes, invoices, receipts } = useOperations();
  const today = todayIsoDate();
  const currentYear = today.slice(0, 4);
  const sym = companyConfig.defaults.currencySymbol;

  const availableYears = useMemo(
    () => getAvailableReportYears(quotes, invoices, receipts, currentYear),
    [quotes, invoices, receipts, currentYear]
  );

  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0] || currentYear;

  const report = useMemo(
    () => computeYearlyBookkeepingReport(quotes, invoices, receipts, activeYear, today),
    [quotes, invoices, receipts, activeYear, today]
  );

  // Strict RBAC guard in UI (in addition to sidebar gating)
  if (session?.effectiveRole !== 'ADMIN') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-xl mx-auto text-center space-y-4">
        <div className="w-10 h-10 rounded-md bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-slate-900">Admin Access Required</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Annual bookkeeping, sales tax summaries, and year-end financial statements are
            restricted to <span className="font-mono font-semibold">ADMIN</span> operators.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Return to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Screen Toolbar (Hidden when printing) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'dashboard' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Dashboard
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Yearly Bookkeeping &amp; Tax Summary
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Admin-only fiscal reconciliation covering cash receipts, accrual invoicing, sales tax,
              and client totals.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 mr-1">
            <label htmlFor="fiscal-year-select" className="text-xs font-medium text-slate-600">
              Fiscal Year
            </label>
            <select
              id="fiscal-year-select"
              value={activeYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono font-medium border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => exportYearlyLedgerCsv(report)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => downloadYearlyReportPdf(report, session.email)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download PDF
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Print Report
          </button>
        </div>
      </div>

      {/* Printable Bookkeeping & Tax Dossier */}
      <article className="print-sheet bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-8">
        {/* Official Statement Header */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 bg-slate-900 text-white rounded-md flex items-center justify-center font-semibold text-sm shrink-0">
              {companyConfig.branding.monogram}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{companyConfig.legalName}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {companyConfig.address.line1} · {companyConfig.address.city},{' '}
                {companyConfig.address.state} {companyConfig.address.postalCode}
              </p>
              <p className="text-xs text-slate-500">
                {companyConfig.taxId} · {companyConfig.email} · {companyConfig.phone}
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Annual Tax &amp; Bookkeeping Statement
            </div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              FY {report.year}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Generated {report.generatedDate} · Prepared by {session.email}
            </div>
          </div>
        </header>

        {/* Cash Basis vs Accrual Basis vs Pipeline Overview */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 print-avoid-break">
          <div className="border border-slate-200 rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Cash Basis (Receipts)
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {report.cashBasis.receiptCount} receipts
              </span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatCents(report.cashBasis.grossCollectedCents, sym)}
            </div>
            <div className="text-xs text-slate-500">Gross Cash Collected in {report.year}</div>
            <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Itemized Tax on Receipts</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatCents(report.cashBasis.taxIncludedOnReceiptsCents, sym)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Net Excl. Receipt Tax</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatCents(report.cashBasis.netReceiptsExcludingReportedTaxCents, sym)}
                </span>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Accrual Basis (Invoiced)
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {report.accrual.invoiceCount} invoices
              </span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatCents(report.accrual.netTaxableSalesCents, sym)}
            </div>
            <div className="text-xs text-slate-500">
              Net Pre-Tax Billed (Subtotal {formatCents(report.accrual.subtotalCents, sym)} −
              Discounts {formatCents(report.accrual.discountCents, sym)})
            </div>
            <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Sales Tax Billed</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatCents(report.accrual.taxBilledCents, sym)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Billed (Incl. Tax)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatCents(report.accrual.totalBilledCents, sym)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Year-End Unpaid A/R</span>
                <span className="font-mono tabular-nums font-medium text-red-700">
                  {formatCents(report.accrual.outstandingYearEndReceivablesCents, sym)}
                </span>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quotes &amp; Conversion
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {report.quotes.totalCount} quotes
              </span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatCents(report.quotes.acceptedValueCents, sym)}
            </div>
            <div className="text-xs text-slate-500">
              Accepted Quotes ({report.quotes.acceptedCount} of {report.quotes.totalCount} ·{' '}
              {report.quotes.acceptanceRatePct.toFixed(1)}%)
            </div>
            <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Proposed Value</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatCents(report.quotes.totalValueCents, sym)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Unaccepted Pipeline</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatCents(report.quotes.unacceptedValueCents, sym)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Quarterly Tax & Revenue Breakdown */}
        <section className="space-y-3 print-avoid-break">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Quarterly Tax &amp; Revenue Breakdown
            </h3>
            <span className="text-xs text-slate-500">
              Estimated income &amp; sales tax filing periods
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Quarter</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Accepted Quotes</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Inv #</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Pre-Tax Billed</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Tax Billed</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Billed</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Rcpt #</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cash Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.quarters.map((q) => {
                  const preTax = Math.max(0, q.invoicedSubtotalCents - q.invoicedDiscountCents);
                  return (
                    <tr key={q.quarter}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {q.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatCents(q.quotesAcceptedCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {q.invoicesCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCents(preTax, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatCents(q.invoicedTaxCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCents(q.invoicedTotalCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {q.receiptsCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                        {formatCents(q.cashCollectedCents, sym)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="py-2.5 px-3 whitespace-nowrap">FY {report.year} Total</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCents(report.quotes.acceptedValueCents, sym)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {report.accrual.invoiceCount}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCents(report.accrual.netTaxableSalesCents, sym)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCents(report.accrual.taxBilledCents, sym)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCents(report.accrual.totalBilledCents, sym)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {report.cashBasis.receiptCount}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    {formatCents(report.cashBasis.grossCollectedCents, sym)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment Method & Service Category Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-avoid-break">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Cash Receipts by Payment Method
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2 px-3 whitespace-nowrap">Method</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Receipts</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {report.cashBasis.byPaymentMethod.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-4 px-3 text-center text-slate-500">
                        No receipts recorded in {report.year}.
                      </td>
                    </tr>
                  ) : (
                    report.cashBasis.byPaymentMethod.map((pm) => (
                      <tr key={pm.method}>
                        <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                          {pm.label}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {pm.count}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {formatCents(pm.totalCents, sym)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Invoiced Revenue by Service Category
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2 px-3 whitespace-nowrap">Service Category</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Line Items</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Share</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Gross Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {report.categories.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 px-3 text-center text-slate-500">
                        No invoice line items recorded in {report.year}.
                      </td>
                    </tr>
                  ) : (
                    report.categories.map((cat) => (
                      <tr key={cat.category}>
                        <td className="py-2 px-3 font-medium text-slate-900">{cat.category}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {cat.lineItemCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {cat.sharePct.toFixed(1)}%
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {formatCents(cat.billedPreTaxCents, sym)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Monthly Bookkeeping Ledger */}
        <section className="space-y-3 print-avoid-break">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Monthly Bookkeeping Ledger ({report.year})
            </h3>
            <span className="text-xs text-slate-500">
              Monthly accrual billing vs. cash collections
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2 px-3 whitespace-nowrap">Month</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Quotes</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Invoices</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Pre-Tax Billed</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Discounts</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Tax Billed</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Total Billed</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Receipts</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Cash Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.months.map((m) => {
                  const preTax = Math.max(0, m.invoicedSubtotalCents - m.invoicedDiscountCents);
                  const hasActivity =
                    m.quotesCount > 0 || m.invoicesCount > 0 || m.receiptsCount > 0;
                  return (
                    <tr
                      key={m.monthKey}
                      className={hasActivity ? 'bg-white' : 'text-slate-400'}
                    >
                      <td className="py-2 px-3 font-medium whitespace-nowrap">
                        {m.monthLabel}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.quotesCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.invoicesCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCents(preTax, sym)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCents(m.invoicedDiscountCents, sym)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCents(m.invoicedTaxCents, sym)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCents(m.invoicedTotalCents, sym)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.receiptsCount}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          m.cashCollectedCents > 0 ? 'font-medium text-emerald-700' : ''
                        }`}
                      >
                        {formatCents(m.cashCollectedCents, sym)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Client Annual Reconciliation */}
        <section className="space-y-3 print-avoid-break">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Client Annual Billing Reconciliation ({report.year})
            </h3>
            <span className="text-xs text-slate-500">
              {report.clients.length} active client{report.clients.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Client</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Inv #</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Pre-Tax Billed</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Sales Tax</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Invoiced</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cash Paid</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.clients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 px-3 text-center text-slate-500">
                      No client transactions recorded in {report.year}.
                    </td>
                  </tr>
                ) : (
                  report.clients.map((c) => (
                    <tr key={c.clientId}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{c.clientName}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {c.invoicesCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCents(c.invoicedPreTaxCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatCents(c.invoicedTaxCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCents(c.invoicedTotalCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                        {formatCents(c.cashCollectedCents, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCents(c.outstandingBalanceCents, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="pt-4 border-t border-slate-200 text-xs text-slate-500 flex flex-col sm:flex-row sm:justify-between gap-2">
          <span>
            {companyConfig.legalName} · {companyConfig.taxId}
          </span>
          <span>
            Internal bookkeeping and tax preparation summary — verify final filings with CPA.
          </span>
        </footer>
      </article>
    </div>
  );
}
