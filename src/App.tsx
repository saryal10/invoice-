import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt as ReceiptIcon,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OperationsProvider, useOperations } from './context/OperationsContext';
import { companyConfig } from './config/company.config';
import { AppRoute, DashboardView } from './features/dashboard/DashboardView';
import { QuotesView } from './features/quotes/QuotesView';
import { QuoteFormView } from './features/quotes/QuoteFormView';
import { QuoteDetailView } from './features/quotes/QuoteDetailView';
import { InvoicesView } from './features/invoices/InvoicesView';
import { InvoiceFormView } from './features/invoices/InvoiceFormView';
import { InvoiceDetailView } from './features/invoices/InvoiceDetailView';
import { ReceiptsView } from './features/receipts/ReceiptsView';
import { ReceiptFormView } from './features/receipts/ReceiptFormView';
import { ReceiptDetailView } from './features/receipts/ReceiptDetailView';
import { ClientsView } from './features/clients/ClientsView';
import { YearlyReportView } from './features/reports/YearlyReportView';
import { UserRole } from './types/operations';

function AuthGate() {
  const { signInWithGoogle, enterLocalSandbox, errorMessage } = useOperations();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-900 text-white rounded-md flex items-center justify-center font-semibold text-sm shrink-0">
            {companyConfig.branding.monogram}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{companyConfig.companyName}</h1>
            <p className="text-xs text-slate-500">{companyConfig.tagline}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold text-slate-900">Internal Operations Portal</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Manage client proposals, quotes with acceptance locking, milestone invoices, and
            payment receipts.
          </p>
        </div>

        {errorMessage && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {errorMessage}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
          >
            Sign in with Google
          </button>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs text-slate-400">or local testing</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            onClick={() => enterLocalSandbox('ADMIN')}
            className="w-full py-2.5 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            Launch Local Sandbox (Test Roles)
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Google Sign-In connects directly to Firestore with role-based security rules. Local
          Sandbox runs in-memory with pre-seeded IT consulting records and an instant ADMIN /
          STANDARD_USER role switcher.
        </p>
      </div>
    </div>
  );
}

function WorkspaceShell() {
  const {
    session,
    authLoading,
    dataLoading,
    errorMessage,
    clearError,
    signOut,
    switchEffectiveRole,
  } = useOperations();

  const [route, setRoute] = useState<AppRoute>({ view: 'dashboard' });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!session) {
    return <AuthGate />;
  }

  const navItems: Array<{
    id: 'dashboard' | 'quotes' | 'invoices' | 'receipts' | 'clients' | 'annual-report';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'quotes', label: 'Quotes', icon: FileCheck2 },
    { id: 'invoices', label: 'Invoices', icon: FileSpreadsheet },
    { id: 'receipts', label: 'Receipts', icon: ReceiptIcon },
    { id: 'clients', label: 'Clients', icon: Users },
    ...(session.effectiveRole === 'ADMIN'
      ? [{ id: 'annual-report' as const, label: 'Yearly Tax & Stats', icon: BarChart3 }]
      : []),
  ];

  const activeSection = route.view.startsWith('quote')
    ? 'quotes'
    : route.view.startsWith('invoice')
      ? 'invoices'
      : route.view.startsWith('receipt')
        ? 'receipts'
        : route.view === 'clients'
          ? 'clients'
          : route.view === 'annual-report'
            ? 'annual-report'
            : 'dashboard';

  const breadcrumbLabel =
    activeSection === 'annual-report'
      ? 'Yearly Tax & Stats'
      : activeSection.charAt(0).toUpperCase() + activeSection.slice(1);

  const navigateAndClose = (next: AppRoute) => {
    setRoute(next);
    setMobileNavOpen(false);
  };

  const canSwitchRoles = session.authMode === 'local-sandbox' || session.role === 'ADMIN';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 shrink-0 overflow-y-auto no-print ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigateAndClose({ view: 'dashboard' })}
              className="flex items-center gap-2.5 text-left"
            >
              <span className="w-7 h-7 bg-slate-900 text-white rounded flex items-center justify-center text-xs font-semibold shrink-0">
                {companyConfig.branding.monogram}
              </span>
              <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                {companyConfig.companyName}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="p-1 text-slate-500 lg:hidden"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="Primary Navigation" className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateAndClose({ view: item.id })}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Role Switcher & Session Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Role</span>
              <span className="font-mono font-medium text-slate-800">
                {session.effectiveRole}
              </span>
            </div>

            {canSwitchRoles && (
              <div>
                <label htmlFor="role-switcher" className="sr-only">
                  Switch active testing role
                </label>
                <select
                  id="role-switcher"
                  value={session.effectiveRole}
                  onChange={(e) => switchEffectiveRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="ADMIN">ADMIN (Full Override)</option>
                  <option value="STANDARD_USER">STANDARD_USER (Locked Quotes)</option>
                </select>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 truncate">
                {session.displayName}
              </div>
              <div className="text-xs text-slate-500 truncate">{session.email}</div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md lg:hidden"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <Building2 className="w-4 h-4 text-slate-400 hidden sm:block shrink-0" aria-hidden="true" />
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {companyConfig.companyName}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setRoute({ view: 'quote-new' })}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              New Quote
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4 no-print">
              <p className="text-xs text-red-700">{errorMessage}</p>
              <button
                type="button"
                onClick={clearError}
                className="text-xs font-medium text-red-800 underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
              <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {route.view === 'dashboard' && <DashboardView onNavigate={setRoute} />}
              {route.view === 'quotes' && <QuotesView onNavigate={setRoute} />}
              {route.view === 'quote-new' && <QuoteFormView onNavigate={setRoute} />}
              {route.view === 'quote-edit' && (
                <QuoteFormView quoteId={route.id} onNavigate={setRoute} />
              )}
              {route.view === 'quote-detail' && (
                <QuoteDetailView quoteId={route.id} onNavigate={setRoute} />
              )}
              {route.view === 'invoices' && <InvoicesView onNavigate={setRoute} />}
              {route.view === 'invoice-new' && (
                <InvoiceFormView fromQuoteId={route.fromQuoteId} onNavigate={setRoute} />
              )}
              {route.view === 'invoice-edit' && (
                <InvoiceFormView invoiceId={route.id} onNavigate={setRoute} />
              )}
              {route.view === 'invoice-detail' && (
                <InvoiceDetailView invoiceId={route.id} onNavigate={setRoute} />
              )}
              {route.view === 'receipts' && <ReceiptsView onNavigate={setRoute} />}
              {route.view === 'receipt-new' && (
                <ReceiptFormView fromInvoiceId={route.fromInvoiceId} onNavigate={setRoute} />
              )}
              {route.view === 'receipt-detail' && (
                <ReceiptDetailView receiptId={route.id} onNavigate={setRoute} />
              )}
              {route.view === 'clients' && <ClientsView />}
              {route.view === 'annual-report' && <YearlyReportView onNavigate={setRoute} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OperationsProvider>
        <WorkspaceShell />
      </OperationsProvider>
    </ErrorBoundary>
  );
}
