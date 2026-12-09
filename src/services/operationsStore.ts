import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Client,
  DocumentType,
  EmailLog,
  Invoice,
  LineItem,
  PaymentMethod,
  Quote,
  QuoteAuditLog,
  QuoteStatus,
  Receipt,
  UserRole,
} from '../types/operations';
import { buildSeedDataset } from '../lib/seedData';
import {
  createEntityId,
  deriveInvoiceStatus,
  generateDocumentNumber,
  todayIsoDate,
} from '../features/documents/money';
import {
  evaluateQuoteEditAccess,
  planQuoteStatusTransition,
  QuoteActor,
} from '../features/quotes/quoteLock';
import { getPaymentProvider } from '../features/payments/paymentProvider';
import { companyConfig } from '../config/company.config';

export interface WorkspaceSnapshot {
  clients: Client[];
  quotes: Quote[];
  quoteAuditLogs: QuoteAuditLog[];
  invoices: Invoice[];
  receipts: Receipt[];
  emailLogs: EmailLog[];
}

export interface SaveQuoteInput {
  id?: string;
  quoteNumber: string;
  clientId: string;
  clientName: string;
  issueDate: string;
  expirationDate: string;
  status: QuoteStatus;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  lineItems: LineItem[];
  notes: string;
}

export interface SaveInvoiceInput {
  id?: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  quoteId: string;
  quoteNumber: string;
  issueDate: string;
  dueDate: string;
  status: Invoice['status'];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
  lineItems: LineItem[];
  notes: string;
}

export interface SaveReceiptInput {
  id?: string;
  receiptNumber: string;
  clientId: string;
  clientName: string;
  invoiceId: string;
  invoiceNumber: string;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  amountPaidCents: number;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  lineItems: LineItem[];
  notes: string;
}

export interface RecordInvoicePaymentInput {
  invoice: Invoice;
  amountPaidCents: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  notes?: string;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function buildReceiptBreakdownFromInvoice(
  invoice: Invoice,
  amountPaidCents: number,
  nextStatus: Invoice['status'],
  uid: string
): {
  lineItems: LineItem[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
} {
  const isFullSingleSettlement =
    invoice.amountPaidCents === 0 &&
    amountPaidCents === invoice.totalCents &&
    invoice.lineItems.length > 0;

  if (isFullSingleSettlement) {
    return {
      lineItems: invoice.lineItems.map((li, idx) => ({
        ...li,
        id: createEntityId('rli') + '_' + idx,
        sortOrder: idx,
        ownerId: uid,
      })),
      subtotalCents: invoice.subtotalCents,
      discountCents: invoice.discountCents,
      taxRateBps: invoice.taxRateBps,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
    };
  }

  return {
    lineItems: [
      {
        id: createEntityId('rli'),
        sortOrder: 0,
        description: `${
          nextStatus === 'PAID' ? 'Final balance settlement' : 'Partial payment'
        } applied to ${invoice.invoiceNumber}`,
        category: invoice.lineItems[0]?.category || companyConfig.serviceCategories[0].label,
        quantity: 1,
        unitPriceCents: amountPaidCents,
        lineTotalCents: amountPaidCents,
        ownerId: uid,
      },
    ],
    subtotalCents: amountPaidCents,
    discountCents: 0,
    taxRateBps: 0,
    taxCents: 0,
    totalCents: amountPaidCents,
  };
}

export interface OperationsRepository {
  loadAll(uid: string, role: UserRole, email: string): Promise<WorkspaceSnapshot>;
  seedInitialData(uid: string): Promise<void>;
  saveClient(input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }, uid: string): Promise<Client>;
  saveQuote(input: SaveQuoteInput, actor: QuoteActor, existingQuote: Quote | null): Promise<Quote>;
  changeQuoteStatus(
    quote: Quote,
    targetStatus: QuoteStatus,
    actor: QuoteActor,
    reason?: string
  ): Promise<{ quote: Quote; auditLog?: QuoteAuditLog }>;
  saveInvoice(input: SaveInvoiceInput, uid: string, existingInvoice: Invoice | null): Promise<Invoice>;
  saveReceipt(input: SaveReceiptInput, uid: string): Promise<Receipt>;
  recordInvoicePayment(
    input: RecordInvoicePaymentInput,
    existingReceipts: Receipt[],
    uid: string
  ): Promise<{ invoice: Invoice; receipt: Receipt }>;
  logEmailDispatch(
    input: {
      documentType: DocumentType;
      documentId: string;
      documentNumber: string;
      recipientEmail: string;
      subject: string;
      message: string;
      provider: string;
      status: 'SENT' | 'LOGGED';
    },
    uid: string
  ): Promise<EmailLog>;
}

/**
 * Firestore-backed atomic repository using writeBatch and subcollections for LineItems.
 */
export class FirestoreOperationsRepository implements OperationsRepository {
  private isBootstrappedAdminEmail(email: string): boolean {
    return email.toLowerCase() === companyConfig.bootstrappedAdminEmail.toLowerCase();
  }

  private async fetchLineItems(
    parentCollection: 'quotes' | 'invoices' | 'receipts',
    parentId: string,
    uid: string,
    canQueryAll: boolean
  ): Promise<LineItem[]> {
    const path = `${parentCollection}/${parentId}/lineItems`;
    try {
      const colRef = collection(db, parentCollection, parentId, 'lineItems');
      const q = canQueryAll ? colRef : query(colRef, where('ownerId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as LineItem)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async loadAll(uid: string, _role: UserRole, email: string): Promise<WorkspaceSnapshot> {
    const canQueryAll = this.isBootstrappedAdminEmail(email);

    const loadCollection = async <T>(name: string): Promise<T[]> => {
      try {
        const ref = collection(db, name);
        const q = canQueryAll ? ref : query(ref, where('ownerId', '==', uid));
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as T);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, name);
      }
    };

    const [rawClients, rawQuotes, rawLogs, rawInvoices, rawReceipts, rawEmails] = await Promise.all([
      loadCollection<Record<string, unknown>>('clients'),
      loadCollection<Record<string, unknown>>('quotes'),
      loadCollection<Record<string, unknown>>('quoteAuditLogs'),
      loadCollection<Record<string, unknown>>('invoices'),
      loadCollection<Record<string, unknown>>('receipts'),
      loadCollection<Record<string, unknown>>('emailLogs'),
    ]);

    const clients: Client[] = rawClients.map((c) => ({
      ...(c as unknown as Client),
      createdAt: toIsoString(c.createdAt),
      updatedAt: toIsoString(c.updatedAt),
    }));

    const quotes: Quote[] = await Promise.all(
      rawQuotes.map(async (q) => ({
        ...(q as unknown as Quote),
        createdAt: toIsoString(q.createdAt),
        updatedAt: toIsoString(q.updatedAt),
        lineItems: await this.fetchLineItems('quotes', String(q.id), uid, canQueryAll),
      }))
    );

    const invoices: Invoice[] = await Promise.all(
      rawInvoices.map(async (inv) => ({
        ...(inv as unknown as Invoice),
        createdAt: toIsoString(inv.createdAt),
        updatedAt: toIsoString(inv.updatedAt),
        lineItems: await this.fetchLineItems('invoices', String(inv.id), uid, canQueryAll),
      }))
    );

    const receipts: Receipt[] = await Promise.all(
      rawReceipts.map(async (r) => ({
        ...(r as unknown as Receipt),
        createdAt: toIsoString(r.createdAt),
        updatedAt: toIsoString(r.updatedAt),
        lineItems: await this.fetchLineItems('receipts', String(r.id), uid, canQueryAll),
      }))
    );

    const quoteAuditLogs: QuoteAuditLog[] = rawLogs
      .map((l) => ({
        ...(l as unknown as QuoteAuditLog),
        timestamp: toIsoString(l.timestamp),
      }))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    const emailLogs: EmailLog[] = rawEmails
      .map((e) => ({
        ...(e as unknown as EmailLog),
        sentAt: toIsoString(e.sentAt),
      }))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

    return { clients, quotes, quoteAuditLogs, invoices, receipts, emailLogs };
  }

  async seedInitialData(uid: string): Promise<void> {
    const seed = buildSeedDataset(uid);
    const batch = writeBatch(db);

    for (const c of seed.clients) {
      batch.set(doc(db, 'clients', c.id), {
        ...c,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const q of seed.quotes) {
      const { lineItems, ...quoteDoc } = q;
      batch.set(doc(db, 'quotes', q.id), {
        ...quoteDoc,
        ownerId: uid,
        acceptedByUserId: quoteDoc.acceptedByUserId ? uid : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      lineItems.forEach((li, idx) => {
        batch.set(doc(db, 'quotes', q.id, 'lineItems', li.id), {
          ...li,
          sortOrder: idx,
          ownerId: uid,
        });
      });
    }

    for (const inv of seed.invoices) {
      const { lineItems, ...invDoc } = inv;
      batch.set(doc(db, 'invoices', inv.id), {
        ...invDoc,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      lineItems.forEach((li, idx) => {
        batch.set(doc(db, 'invoices', inv.id, 'lineItems', li.id), {
          ...li,
          sortOrder: idx,
          ownerId: uid,
        });
      });
    }

    for (const rcpt of seed.receipts) {
      const { lineItems, ...rcptDoc } = rcpt;
      batch.set(doc(db, 'receipts', rcpt.id), {
        ...rcptDoc,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      lineItems.forEach((li, idx) => {
        batch.set(doc(db, 'receipts', rcpt.id, 'lineItems', li.id), {
          ...li,
          sortOrder: idx,
          ownerId: uid,
        });
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_batch');
    }
  }

  async saveClient(
    input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
    uid: string
  ): Promise<Client> {
    const id = input.id || createEntityId('cli');
    const isNew = !input.id;
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    const ref = doc(db, 'clients', id);

    if (isNew) {
      batch.set(ref, {
        id,
        name: input.name,
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        billingAddress: input.billingAddress,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(ref, {
        name: input.name,
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        billingAddress: input.billingAddress,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `clients/${id}`);
    }

    return {
      id,
      name: input.name,
      companyName: input.companyName,
      email: input.email,
      phone: input.phone,
      billingAddress: input.billingAddress,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  async saveQuote(
    input: SaveQuoteInput,
    actor: QuoteActor,
    existingQuote: Quote | null
  ): Promise<Quote> {
    evaluateQuoteEditAccess(existingQuote, actor);

    const id = existingQuote?.id || input.id || createEntityId('qt');
    const isNew = !existingQuote;
    const nowIso = new Date().toISOString();
    const ownerId = existingQuote?.ownerId || actor.uid;

    const acceptedAt =
      input.status === 'ACCEPTED'
        ? existingQuote?.acceptedAt || nowIso
        : '';
    const acceptedByUserId =
      input.status === 'ACCEPTED'
        ? existingQuote?.acceptedByUserId || actor.uid
        : '';

    const batch = writeBatch(db);
    const quoteRef = doc(db, 'quotes', id);

    const payload = {
      id,
      quoteNumber: input.quoteNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      issueDate: input.issueDate,
      expirationDate: input.expirationDate,
      status: input.status,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      lineItemCount: input.lineItems.length,
      notes: input.notes,
      acceptedAt,
      acceptedByUserId,
    };

    if (isNew) {
      batch.set(quoteRef, {
        ...payload,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(quoteRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });

      for (const oldItem of existingQuote.lineItems) {
        if (!input.lineItems.some((li) => li.id === oldItem.id)) {
          batch.delete(doc(db, 'quotes', id, 'lineItems', oldItem.id));
        }
      }
    }

    const normalizedItems: LineItem[] = input.lineItems.map((item, idx) => {
      const li: LineItem = { ...item, sortOrder: idx, ownerId };
      batch.set(doc(db, 'quotes', id, 'lineItems', li.id), li);
      return li;
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `quotes/${id}`);
    }

    return {
      ...payload,
      lineItems: normalizedItems,
      ownerId,
      createdAt: existingQuote?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  }

  async changeQuoteStatus(
    quote: Quote,
    targetStatus: QuoteStatus,
    actor: QuoteActor,
    reason = ''
  ): Promise<{ quote: Quote; auditLog?: QuoteAuditLog }> {
    const plan = planQuoteStatusTransition(quote, targetStatus, actor, reason);
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);

    batch.update(doc(db, 'quotes', quote.id), {
      status: plan.nextStatus,
      acceptedAt: plan.acceptedAt,
      acceptedByUserId: plan.acceptedByUserId,
      updatedAt: serverTimestamp(),
    });

    if (plan.requiresAuditLog && plan.auditLogEntry) {
      batch.set(doc(db, 'quoteAuditLogs', plan.auditLogEntry.id), {
        ...plan.auditLogEntry,
        timestamp: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `quotes/${quote.id}`);
    }

    return {
      quote: {
        ...quote,
        status: plan.nextStatus,
        acceptedAt: plan.acceptedAt,
        acceptedByUserId: plan.acceptedByUserId,
        updatedAt: nowIso,
      },
      auditLog: plan.auditLogEntry,
    };
  }

  async saveInvoice(
    input: SaveInvoiceInput,
    uid: string,
    existingInvoice: Invoice | null
  ): Promise<Invoice> {
    const id = existingInvoice?.id || input.id || createEntityId('inv');
    const isNew = !existingInvoice;
    const nowIso = new Date().toISOString();
    const ownerId = existingInvoice?.ownerId || uid;
    const batch = writeBatch(db);
    const invRef = doc(db, 'invoices', id);

    const payload = {
      id,
      invoiceNumber: input.invoiceNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      quoteId: input.quoteId || '',
      quoteNumber: input.quoteNumber || '',
      issueDate: input.issueDate,
      dueDate: input.dueDate,
      status: input.status,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      amountPaidCents: input.amountPaidCents,
      lineItemCount: input.lineItems.length,
      notes: input.notes,
    };

    if (isNew) {
      batch.set(invRef, {
        ...payload,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(invRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      for (const oldItem of existingInvoice.lineItems) {
        if (!input.lineItems.some((li) => li.id === oldItem.id)) {
          batch.delete(doc(db, 'invoices', id, 'lineItems', oldItem.id));
        }
      }
    }

    const normalizedItems: LineItem[] = input.lineItems.map((item, idx) => {
      const li: LineItem = { ...item, sortOrder: idx, ownerId };
      batch.set(doc(db, 'invoices', id, 'lineItems', li.id), li);
      return li;
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `invoices/${id}`);
    }

    return {
      ...payload,
      lineItems: normalizedItems,
      ownerId,
      createdAt: existingInvoice?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  }

  async saveReceipt(input: SaveReceiptInput, uid: string): Promise<Receipt> {
    const id = input.id || createEntityId('rcpt');
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    const rcptRef = doc(db, 'receipts', id);

    const payload = {
      id,
      receiptNumber: input.receiptNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      invoiceId: input.invoiceId || '',
      invoiceNumber: input.invoiceNumber || '',
      paymentDate: input.paymentDate,
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference || '',
      amountPaidCents: input.amountPaidCents,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      lineItemCount: input.lineItems.length,
      notes: input.notes,
      ownerId: uid,
    };

    batch.set(rcptRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const normalizedItems: LineItem[] = input.lineItems.map((item, idx) => {
      const li: LineItem = { ...item, sortOrder: idx, ownerId: uid };
      batch.set(doc(db, 'receipts', id, 'lineItems', li.id), li);
      return li;
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `receipts/${id}`);
    }

    return {
      ...payload,
      lineItems: normalizedItems,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  async recordInvoicePayment(
    input: RecordInvoicePaymentInput,
    existingReceipts: Receipt[],
    uid: string
  ): Promise<{ invoice: Invoice; receipt: Receipt }> {
    const provider = getPaymentProvider();
    const session = await provider.createCheckoutSession({
      invoiceId: input.invoice.id,
      invoiceNumber: input.invoice.invoiceNumber,
      clientId: input.invoice.clientId,
      amountCents: input.amountPaidCents,
      currency: companyConfig.defaults.currency,
      paymentMethod: input.paymentMethod,
      reference: input.paymentReference,
    });
    const verification = await provider.verifyPayment({
      sessionId: session.sessionId,
      invoiceId: input.invoice.id,
      amountCents: input.amountPaidCents,
      paymentMethod: input.paymentMethod,
      paymentReference: session.paymentReference,
    });

    const newAmountPaid = input.invoice.amountPaidCents + verification.amountPaidCents;
    const nextStatus = deriveInvoiceStatus(input.invoice.totalCents, newAmountPaid);
    const receiptNumber = generateDocumentNumber(
      companyConfig.defaults.receiptPrefix,
      existingReceipts.map((r) => r.receiptNumber)
    );
    const receiptId = createEntityId('rcpt');
    const nowIso = new Date().toISOString();

    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', input.invoice.id), {
      amountPaidCents: newAmountPaid,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    const receiptBreakdown = buildReceiptBreakdownFromInvoice(
      input.invoice,
      verification.amountPaidCents,
      nextStatus,
      uid
    );
    const receiptLineItems = receiptBreakdown.lineItems;

    const receiptPayload = {
      id: receiptId,
      receiptNumber,
      clientId: input.invoice.clientId,
      clientName: input.invoice.clientName,
      invoiceId: input.invoice.id,
      invoiceNumber: input.invoice.invoiceNumber,
      paymentDate: input.paymentDate || todayIsoDate(),
      paymentMethod: input.paymentMethod,
      paymentReference: verification.transactionId,
      amountPaidCents: verification.amountPaidCents,
      subtotalCents: receiptBreakdown.subtotalCents,
      discountCents: receiptBreakdown.discountCents,
      taxRateBps: receiptBreakdown.taxRateBps,
      taxCents: receiptBreakdown.taxCents,
      totalCents: receiptBreakdown.totalCents,
      lineItemCount: receiptLineItems.length,
      notes: input.notes?.trim() || companyConfig.defaults.receiptNotes,
      ownerId: uid,
    };

    batch.set(doc(db, 'receipts', receiptId), {
      ...receiptPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const li of receiptLineItems) {
      batch.set(doc(db, 'receipts', receiptId, 'lineItems', li.id), li);
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `invoices/${input.invoice.id}/payment`);
    }

    return {
      invoice: {
        ...input.invoice,
        amountPaidCents: newAmountPaid,
        status: nextStatus,
        updatedAt: nowIso,
      },
      receipt: {
        ...receiptPayload,
        lineItems: receiptLineItems,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
  }

  async logEmailDispatch(
    input: {
      documentType: DocumentType;
      documentId: string;
      documentNumber: string;
      recipientEmail: string;
      subject: string;
      message: string;
      provider: string;
      status: 'SENT' | 'LOGGED';
    },
    uid: string
  ): Promise<EmailLog> {
    const id = createEntityId('eml');
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(doc(db, 'emailLogs', id), {
      id,
      ...input,
      sentByUserId: uid,
      ownerId: uid,
      sentAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `emailLogs/${id}`);
    }

    return {
      id,
      ...input,
      sentByUserId: uid,
      ownerId: uid,
      sentAt: nowIso,
    };
  }
}

/**
 * Local in-memory sandbox repository for role-switching & local verification
 * without making unauthenticated Firestore network requests.
 */
export class LocalOperationsRepository implements OperationsRepository {
  private snapshot: WorkspaceSnapshot | null = null;

  private ensureSeed(uid: string): WorkspaceSnapshot {
    if (!this.snapshot) {
      this.snapshot = buildSeedDataset(uid);
    }
    return this.snapshot;
  }

  async loadAll(uid: string): Promise<WorkspaceSnapshot> {
    return structuredClone(this.ensureSeed(uid));
  }

  async seedInitialData(uid: string): Promise<void> {
    this.snapshot = buildSeedDataset(uid);
  }

  async saveClient(
    input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
    uid: string
  ): Promise<Client> {
    const store = this.ensureSeed(uid);
    const nowIso = new Date().toISOString();
    if (input.id) {
      const idx = store.clients.findIndex((c) => c.id === input.id);
      if (idx >= 0) {
        store.clients[idx] = { ...store.clients[idx], ...input, updatedAt: nowIso };
        return structuredClone(store.clients[idx]);
      }
    }
    const created: Client = {
      id: createEntityId('cli'),
      name: input.name,
      companyName: input.companyName,
      email: input.email,
      phone: input.phone,
      billingAddress: input.billingAddress,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.clients.unshift(created);
    return structuredClone(created);
  }

  async saveQuote(
    input: SaveQuoteInput,
    actor: QuoteActor,
    existingQuote: Quote | null
  ): Promise<Quote> {
    evaluateQuoteEditAccess(existingQuote, actor);
    const store = this.ensureSeed(actor.uid);
    const nowIso = new Date().toISOString();
    const id = existingQuote?.id || input.id || createEntityId('qt');
    const saved: Quote = {
      id,
      quoteNumber: input.quoteNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      issueDate: input.issueDate,
      expirationDate: input.expirationDate,
      status: input.status,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      lineItemCount: input.lineItems.length,
      lineItems: input.lineItems.map((li, idx) => ({ ...li, sortOrder: idx, ownerId: actor.uid })),
      notes: input.notes,
      acceptedAt: input.status === 'ACCEPTED' ? existingQuote?.acceptedAt || nowIso : '',
      acceptedByUserId: input.status === 'ACCEPTED' ? existingQuote?.acceptedByUserId || actor.uid : '',
      ownerId: existingQuote?.ownerId || actor.uid,
      createdAt: existingQuote?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    const idx = store.quotes.findIndex((q) => q.id === id);
    if (idx >= 0) store.quotes[idx] = saved;
    else store.quotes.unshift(saved);
    return structuredClone(saved);
  }

  async changeQuoteStatus(
    quote: Quote,
    targetStatus: QuoteStatus,
    actor: QuoteActor,
    reason = ''
  ): Promise<{ quote: Quote; auditLog?: QuoteAuditLog }> {
    const store = this.ensureSeed(actor.uid);
    const plan = planQuoteStatusTransition(quote, targetStatus, actor, reason);
    const nowIso = new Date().toISOString();
    const updated: Quote = {
      ...quote,
      status: plan.nextStatus,
      acceptedAt: plan.acceptedAt,
      acceptedByUserId: plan.acceptedByUserId,
      updatedAt: nowIso,
    };
    const idx = store.quotes.findIndex((q) => q.id === quote.id);
    if (idx >= 0) store.quotes[idx] = updated;
    if (plan.requiresAuditLog && plan.auditLogEntry) {
      store.quoteAuditLogs.unshift(plan.auditLogEntry);
    }
    return { quote: structuredClone(updated), auditLog: plan.auditLogEntry };
  }

  async saveInvoice(
    input: SaveInvoiceInput,
    uid: string,
    existingInvoice: Invoice | null
  ): Promise<Invoice> {
    const store = this.ensureSeed(uid);
    const nowIso = new Date().toISOString();
    const id = existingInvoice?.id || input.id || createEntityId('inv');
    const saved: Invoice = {
      id,
      invoiceNumber: input.invoiceNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      quoteId: input.quoteId || '',
      quoteNumber: input.quoteNumber || '',
      issueDate: input.issueDate,
      dueDate: input.dueDate,
      status: input.status,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      amountPaidCents: input.amountPaidCents,
      lineItemCount: input.lineItems.length,
      lineItems: input.lineItems.map((li, idx) => ({ ...li, sortOrder: idx, ownerId: uid })),
      notes: input.notes,
      ownerId: existingInvoice?.ownerId || uid,
      createdAt: existingInvoice?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    const idx = store.invoices.findIndex((i) => i.id === id);
    if (idx >= 0) store.invoices[idx] = saved;
    else store.invoices.unshift(saved);
    return structuredClone(saved);
  }

  async saveReceipt(input: SaveReceiptInput, uid: string): Promise<Receipt> {
    const store = this.ensureSeed(uid);
    const nowIso = new Date().toISOString();
    const id = input.id || createEntityId('rcpt');
    const saved: Receipt = {
      id,
      receiptNumber: input.receiptNumber,
      clientId: input.clientId,
      clientName: input.clientName,
      invoiceId: input.invoiceId || '',
      invoiceNumber: input.invoiceNumber || '',
      paymentDate: input.paymentDate,
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference || '',
      amountPaidCents: input.amountPaidCents,
      subtotalCents: input.subtotalCents,
      discountCents: input.discountCents,
      taxRateBps: input.taxRateBps,
      taxCents: input.taxCents,
      totalCents: input.totalCents,
      lineItemCount: input.lineItems.length,
      lineItems: input.lineItems.map((li, idx) => ({ ...li, sortOrder: idx, ownerId: uid })),
      notes: input.notes,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.receipts.unshift(saved);
    return structuredClone(saved);
  }

  async recordInvoicePayment(
    input: RecordInvoicePaymentInput,
    existingReceipts: Receipt[],
    uid: string
  ): Promise<{ invoice: Invoice; receipt: Receipt }> {
    const store = this.ensureSeed(uid);
    const provider = getPaymentProvider();
    const session = await provider.createCheckoutSession({
      invoiceId: input.invoice.id,
      invoiceNumber: input.invoice.invoiceNumber,
      clientId: input.invoice.clientId,
      amountCents: input.amountPaidCents,
      currency: companyConfig.defaults.currency,
      paymentMethod: input.paymentMethod,
      reference: input.paymentReference,
    });
    const verification = await provider.verifyPayment({
      sessionId: session.sessionId,
      invoiceId: input.invoice.id,
      amountCents: input.amountPaidCents,
      paymentMethod: input.paymentMethod,
      paymentReference: session.paymentReference,
    });

    const newAmountPaid = input.invoice.amountPaidCents + verification.amountPaidCents;
    const nextStatus = deriveInvoiceStatus(input.invoice.totalCents, newAmountPaid);
    const nowIso = new Date().toISOString();

    const updatedInvoice: Invoice = {
      ...input.invoice,
      amountPaidCents: newAmountPaid,
      status: nextStatus,
      updatedAt: nowIso,
    };
    const invIdx = store.invoices.findIndex((i) => i.id === input.invoice.id);
    if (invIdx >= 0) store.invoices[invIdx] = updatedInvoice;

    const receiptNumber = generateDocumentNumber(
      companyConfig.defaults.receiptPrefix,
      existingReceipts.map((r) => r.receiptNumber)
    );
    const receiptBreakdown = buildReceiptBreakdownFromInvoice(
      input.invoice,
      verification.amountPaidCents,
      nextStatus,
      uid
    );
    const receiptLineItems = receiptBreakdown.lineItems;

    const createdReceipt: Receipt = {
      id: createEntityId('rcpt'),
      receiptNumber,
      clientId: input.invoice.clientId,
      clientName: input.invoice.clientName,
      invoiceId: input.invoice.id,
      invoiceNumber: input.invoice.invoiceNumber,
      paymentDate: input.paymentDate || todayIsoDate(),
      paymentMethod: input.paymentMethod,
      paymentReference: verification.transactionId,
      amountPaidCents: verification.amountPaidCents,
      subtotalCents: receiptBreakdown.subtotalCents,
      discountCents: receiptBreakdown.discountCents,
      taxRateBps: receiptBreakdown.taxRateBps,
      taxCents: receiptBreakdown.taxCents,
      totalCents: receiptBreakdown.totalCents,
      lineItemCount: receiptLineItems.length,
      lineItems: receiptLineItems,
      notes: input.notes?.trim() || companyConfig.defaults.receiptNotes,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.receipts.unshift(createdReceipt);

    return {
      invoice: structuredClone(updatedInvoice),
      receipt: structuredClone(createdReceipt),
    };
  }

  async logEmailDispatch(
    input: {
      documentType: DocumentType;
      documentId: string;
      documentNumber: string;
      recipientEmail: string;
      subject: string;
      message: string;
      provider: string;
      status: 'SENT' | 'LOGGED';
    },
    uid: string
  ): Promise<EmailLog> {
    const store = this.ensureSeed(uid);
    const log: EmailLog = {
      id: createEntityId('eml'),
      ...input,
      sentByUserId: uid,
      ownerId: uid,
      sentAt: new Date().toISOString(),
    };
    store.emailLogs.unshift(log);
    return structuredClone(log);
  }
}
