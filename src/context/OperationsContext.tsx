import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { companyConfig } from '../config/company.config';
import {
  Client,
  DocumentType,
  EmailLog,
  Invoice,
  Quote,
  QuoteAuditLog,
  QuoteStatus,
  Receipt,
  UserRole,
  UserSession,
} from '../types/operations';
import {
  GoogleSheetsOperationsRepository,
} from '../services/googleSheetsRepo';
import {
  LocalOperationsRepository,
  OperationsRepository,
  RecordInvoicePaymentInput,
  SaveInvoiceInput,
  SaveQuoteInput,
  SaveReceiptInput,
} from '../services/operationsStore';
import { QuoteActor } from '../features/quotes/quoteLock';
import {
  auth,
  initGoogleAuth,
  signInWithGoogleSheets,
  signOutGoogle,
} from '../lib/googleAuth';

interface OperationsContextValue {
  session: UserSession | null;
  authLoading: boolean;
  dataLoading: boolean;
  errorMessage: string | null;
  clearError: () => void;
  signInWithGoogle: () => Promise<void>;
  enterLocalSandbox: (initialRole?: UserRole) => void;
  signOut: () => Promise<void>;
  switchEffectiveRole: (role: UserRole) => void;
  clients: Client[];
  quotes: Quote[];
  quoteAuditLogs: QuoteAuditLog[];
  invoices: Invoice[];
  receipts: Receipt[];
  emailLogs: EmailLog[];
  refreshData: () => Promise<void>;
  seedFirestoreSampleData: () => Promise<void>;
  saveClient: (
    input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<Client>;
  saveQuote: (input: SaveQuoteInput, existingQuote: Quote | null) => Promise<Quote>;
  changeQuoteStatus: (
    quote: Quote,
    targetStatus: QuoteStatus,
    reason?: string
  ) => Promise<{ quote: Quote; auditLog?: QuoteAuditLog }>;
  saveInvoice: (input: SaveInvoiceInput, existingInvoice: Invoice | null) => Promise<Invoice>;
  saveReceipt: (input: SaveReceiptInput) => Promise<Receipt>;
  recordInvoicePayment: (
    input: RecordInvoicePaymentInput
  ) => Promise<{ invoice: Invoice; receipt: Receipt }>;
  logEmailDispatch: (input: {
    documentType: DocumentType;
    documentId: string;
    documentNumber: string;
    recipientEmail: string;
    subject: string;
    message: string;
    provider: string;
    status: 'SENT' | 'LOGGED';
  }) => Promise<EmailLog>;
}

const OperationsContext = createContext<OperationsContextValue | null>(null);

const sheetsRepo = new GoogleSheetsOperationsRepository();
const localRepo = new LocalOperationsRepository();

export function OperationsProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<UserSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteAuditLogs, setQuoteAuditLogs] = useState<QuoteAuditLog[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);

  const activeRepo: OperationsRepository =
    session?.authMode === 'firebase' ? sheetsRepo : localRepo;

  const loadWorkspace = useCallback(
    async (activeSession: UserSession) => {
      setDataLoading(true);
      setErrorMessage(null);
      try {
        const repo = activeSession.authMode === 'firebase' ? sheetsRepo : localRepo;
        const data = await repo.loadAll(
          activeSession.uid,
          activeSession.role,
          activeSession.email
        );
        setClients(data.clients);
        setQuotes(data.quotes);
        setQuoteAuditLogs(data.quoteAuditLogs);
        setInvoices(data.invoices);
        setReceipts(data.receipts);
        setEmailLogs(data.emailLogs);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load workspace records.');
      } finally {
        setDataLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const unsub = initGoogleAuth(
      async (user: User) => {
        const sandboxSession: UserSession = {
          uid: user.uid || 'local_admin_01',
          email: user.email || companyConfig.bootstrappedAdminEmail,
          displayName: user.displayName || 'Northbridge Systems Operator',
          role: 'ADMIN',
          effectiveRole: 'ADMIN',
          authMode: 'local-sandbox',
        };
        setSession(sandboxSession);
        setAuthLoading(false);
        await loadWorkspace(sandboxSession);
      },
      async () => {
        if (autostart || true) {
          const sandboxSession: UserSession = {
            uid: 'local_admin_01',
            email: companyConfig.bootstrappedAdminEmail,
            displayName: 'Northbridge Systems Operator',
            role: 'ADMIN',
            effectiveRole: 'ADMIN',
            authMode: 'local-sandbox',
          };
          setSession(sandboxSession);
          setAuthLoading(false);
          await loadWorkspace(sandboxSession);
        } else {
          setSession(null);
          setAuthLoading(false);
        }
      }
    );

    return () => unsub();
  }, [loadWorkspace]);

  const signInWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    try {
      const res = await signInWithGoogleSheets();
      const isBootstrapAdmin =
        (res.user.email || '').toLowerCase() === companyConfig.bootstrappedAdminEmail.toLowerCase();
      const role: UserRole = isBootstrapAdmin ? 'ADMIN' : 'STANDARD_USER';
      const nextSession: UserSession = {
        uid: res.user.uid,
        email: res.user.email || '',
        displayName: res.user.displayName || res.user.email || 'Google Sheets Operator',
        role,
        effectiveRole: role,
        authMode: 'firebase',
      };
      setSession(nextSession);
      await loadWorkspace(nextSession);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google Sheets Sign-In failed.');
    }
  }, [loadWorkspace]);

  const enterLocalSandbox = useCallback(
    (initialRole: UserRole = 'ADMIN') => {
      const sandboxSession: UserSession = {
        uid: 'local_admin_01',
        email:
          initialRole === 'ADMIN'
            ? companyConfig.bootstrappedAdminEmail
            : 'consultant@northbridgesystems.io',
        displayName: initialRole === 'ADMIN' ? 'Admin Operator' : 'Standard Consultant',
        role: 'ADMIN',
        effectiveRole: initialRole,
        authMode: 'local-sandbox',
      };
      setSession(sandboxSession);
      void loadWorkspace(sandboxSession);
    },
    [loadWorkspace]
  );

  const signOut = useCallback(async () => {
    if (session?.authMode === 'firebase') {
      await signOutGoogle();
    }
    setSession(null);
    setClients([]);
    setQuotes([]);
    setQuoteAuditLogs([]);
    setInvoices([]);
    setReceipts([]);
    setEmailLogs([]);
  }, [session?.authMode]);

  const switchEffectiveRole = useCallback(
    (nextRole: UserRole) => {
      setSession((prev) => {
        if (!prev) return prev;
        // Real non-admin Firebase users cannot elevate to ADMIN
        if (prev.authMode === 'firebase' && prev.role !== 'ADMIN' && nextRole === 'ADMIN') {
          setErrorMessage('Standard accounts cannot elevate privileges to ADMIN.');
          return prev;
        }
        return {
          ...prev,
          effectiveRole: nextRole,
          displayName:
            prev.authMode === 'local-sandbox'
              ? nextRole === 'ADMIN'
                ? 'Admin Operator'
                : 'Standard Consultant'
              : prev.displayName,
        };
      });
    },
    []
  );

  const refreshData = useCallback(async () => {
    if (!session) return;
    await loadWorkspace(session);
  }, [loadWorkspace, session]);

  const seedFirestoreSampleData = useCallback(async () => {
    if (!session) return;
    setDataLoading(true);
    setErrorMessage(null);
    try {
      await activeRepo.seedInitialData(session.uid);
      await loadWorkspace(session);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to seed starter records.');
      setDataLoading(false);
    }
  }, [activeRepo, loadWorkspace, session]);

  const saveClient = useCallback(
    async (
      input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
    ) => {
      if (!session) throw new Error('Not authenticated');
      const saved = await activeRepo.saveClient(input, session.uid);
      setClients((prev) => {
        const idx = prev.findIndex((c) => c.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
      return saved;
    },
    [activeRepo, session]
  );

  const getActor = useCallback((): QuoteActor => {
    if (!session) throw new Error('Not authenticated');
    return {
      uid: session.uid,
      email: session.email,
      role: session.effectiveRole,
    };
  }, [session]);

  const saveQuote = useCallback(
    async (input: SaveQuoteInput, existingQuote: Quote | null) => {
      const actor = getActor();
      const saved = await activeRepo.saveQuote(input, actor, existingQuote);
      setQuotes((prev) => {
        const idx = prev.findIndex((q) => q.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
      return saved;
    },
    [activeRepo, getActor]
  );

  const changeQuoteStatus = useCallback(
    async (quote: Quote, targetStatus: QuoteStatus, reason = '') => {
      const actor = getActor();
      const result = await activeRepo.changeQuoteStatus(quote, targetStatus, actor, reason);
      setQuotes((prev) => prev.map((q) => (q.id === result.quote.id ? result.quote : q)));
      if (result.auditLog) {
        setQuoteAuditLogs((prev) => [result.auditLog!, ...prev]);
      }
      return result;
    },
    [activeRepo, getActor]
  );

  const saveInvoice = useCallback(
    async (input: SaveInvoiceInput, existingInvoice: Invoice | null) => {
      if (!session) throw new Error('Not authenticated');
      const saved = await activeRepo.saveInvoice(input, session.uid, existingInvoice);
      setInvoices((prev) => {
        const idx = prev.findIndex((i) => i.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
      return saved;
    },
    [activeRepo, session]
  );

  const saveReceipt = useCallback(
    async (input: SaveReceiptInput) => {
      if (!session) throw new Error('Not authenticated');
      const saved = await activeRepo.saveReceipt(input, session.uid);
      setReceipts((prev) => [saved, ...prev]);
      return saved;
    },
    [activeRepo, session]
  );

  const recordInvoicePayment = useCallback(
    async (input: RecordInvoicePaymentInput) => {
      if (!session) throw new Error('Not authenticated');
      const result = await activeRepo.recordInvoicePayment(input, receipts, session.uid);
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === result.invoice.id ? result.invoice : inv))
      );
      setReceipts((prev) => [result.receipt, ...prev]);
      return result;
    },
    [activeRepo, receipts, session]
  );

  const logEmailDispatch = useCallback(
    async (input: {
      documentType: DocumentType;
      documentId: string;
      documentNumber: string;
      recipientEmail: string;
      subject: string;
      message: string;
      provider: string;
      status: 'SENT' | 'LOGGED';
    }) => {
      if (!session) throw new Error('Not authenticated');
      const logged = await activeRepo.logEmailDispatch(input, session.uid);
      setEmailLogs((prev) => [logged, ...prev]);
      return logged;
    },
    [activeRepo, session]
  );

  const value = useMemo<OperationsContextValue>(
    () => ({
      session,
      authLoading,
      dataLoading,
      errorMessage,
      clearError: () => setErrorMessage(null),
      signInWithGoogle,
      enterLocalSandbox,
      signOut,
      switchEffectiveRole,
      clients,
      quotes,
      quoteAuditLogs,
      invoices,
      receipts,
      emailLogs,
      refreshData,
      seedFirestoreSampleData,
      saveClient,
      saveQuote,
      changeQuoteStatus,
      saveInvoice,
      saveReceipt,
      recordInvoicePayment,
      logEmailDispatch,
    }),
    [
      session,
      authLoading,
      dataLoading,
      errorMessage,
      signInWithGoogle,
      enterLocalSandbox,
      signOut,
      switchEffectiveRole,
      clients,
      quotes,
      quoteAuditLogs,
      invoices,
      receipts,
      emailLogs,
      refreshData,
      seedFirestoreSampleData,
      saveClient,
      saveQuote,
      changeQuoteStatus,
      saveInvoice,
      saveReceipt,
      recordInvoicePayment,
      logEmailDispatch,
    ]
  );

  return <OperationsContext.Provider value={value}>{children}</OperationsContext.Provider>;
}

export function useOperations(): OperationsContextValue {
  const ctx = useContext(OperationsContext);
  if (!ctx) throw new Error('useOperations must be used inside OperationsProvider');
  return ctx;
}
