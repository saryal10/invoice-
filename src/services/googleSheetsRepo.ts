import { companyConfig } from '../config/company.config';
import {
  Client,
  EmailLog,
  Invoice,
  LineItem,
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
import { WorkspaceSnapshot, OperationsRepository, SaveQuoteInput, SaveInvoiceInput, SaveReceiptInput, RecordInvoicePaymentInput } from './operationsStore';
import { getCachedGoogleAccessToken } from '../lib/googleAuth';

const SPREADSHEET_TITLE = 'Northbridge Systems Operations Data';
const SHEETS = ['Clients', 'Quotes', 'Invoices', 'Receipts', 'QuoteAuditLogs', 'EmailLogs'] as const;

export class GoogleSheetsOperationsRepository implements OperationsRepository {
  private spreadsheetId: string | null = null;

  private async getAccessToken(): Promise<string> {
    const token = getCachedGoogleAccessToken();
    if (!token) {
      throw new Error('Google Sheets session expired. Please sign in with Google again.');
    }
    return token;
  }

  private async fetchApi(path: string, options: RequestInit = {}): Promise<any> {
    const token = await this.getAccessToken();
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google Sheets API Error (${res.status}): ${errText}`);
    }
    return res.json();
  }

  private async fetchDriveApi(path: string, options: RequestInit = {}): Promise<any> {
    const token = await this.getAccessToken();
    const res = await fetch(`https://www.googleapis.com/drive/v3/${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google Drive API Error (${res.status}): ${errText}`);
    }
    return res.json();
  }

  private async getOrCreateSpreadsheet(): Promise<string> {
    if (this.spreadsheetId) return this.spreadsheetId;

    let files: any[] = [];
    try {
      const query = encodeURIComponent(`name='${SPREADSHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`);
      const searchRes = await this.fetchDriveApi(`files?q=${query}`);
      files = searchRes.files || [];
    } catch {
      // If drive.file scope cannot list files without root access, fallback to creating a new spreadsheet
      files = [];
    }

    if (files.length > 0) {
      this.spreadsheetId = files[0].id;
      return this.spreadsheetId!;
    }

    // Create new spreadsheet with required sheets
    const createRes = await this.fetchApi('', {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: SPREADSHEET_TITLE },
        sheets: SHEETS.map((title) => ({ properties: { title } })),
      }),
    });

    this.spreadsheetId = createRes.spreadsheetId;

    // Populate header rows for each sheet
    const headerUpdates = SHEETS.map((sheetName) => ({
      range: `${sheetName}!A1:Z1`,
      values: [this.getHeaderForSheet(sheetName)],
    }));

    await this.fetchApi(`${this.spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: headerUpdates,
      }),
    });

    return this.spreadsheetId!;
  }

  private getHeaderForSheet(sheetName: typeof SHEETS[number]): string[] {
    switch (sheetName) {
      case 'Clients':
        return ['id', 'name', 'companyName', 'email', 'phone', 'billingAddress', 'ownerId', 'createdAt', 'updatedAt'];
      case 'Quotes':
        return ['id', 'quoteNumber', 'clientId', 'clientName', 'issueDate', 'expirationDate', 'status', 'subtotalCents', 'discountCents', 'taxRateBps', 'taxCents', 'totalCents', 'lineItemsJson', 'notes', 'acceptedAt', 'acceptedByUserId', 'ownerId', 'createdAt', 'updatedAt'];
      case 'Invoices':
        return ['id', 'invoiceNumber', 'clientId', 'clientName', 'quoteId', 'quoteNumber', 'issueDate', 'dueDate', 'status', 'subtotalCents', 'discountCents', 'taxRateBps', 'taxCents', 'totalCents', 'amountPaidCents', 'lineItemsJson', 'notes', 'ownerId', 'createdAt', 'updatedAt'];
      case 'Receipts':
        return ['id', 'receiptNumber', 'clientId', 'clientName', 'invoiceId', 'invoiceNumber', 'paymentDate', 'paymentMethod', 'paymentReference', 'amountPaidCents', 'subtotalCents', 'discountCents', 'taxRateBps', 'taxCents', 'totalCents', 'lineItemsJson', 'notes', 'ownerId', 'createdAt', 'updatedAt'];
      case 'QuoteAuditLogs':
        return ['id', 'quoteId', 'quoteNumber', 'previousStatus', 'newStatus', 'changedByUserId', 'changedByEmail', 'reason', 'ownerId', 'timestamp'];
      case 'EmailLogs':
        return ['id', 'documentType', 'documentId', 'documentNumber', 'recipientEmail', 'subject', 'message', 'provider', 'status', 'sentByUserId', 'ownerId', 'sentAt'];
    }
  }

  private async readSheetRows(sheetName: typeof SHEETS[number]): Promise<Record<string, any>[]> {
    const ssId = await this.getOrCreateSpreadsheet();
    try {
      const res = await this.fetchApi(`${ssId}/values/${sheetName}!A1:Z1000`);
      const rows: string[][] = res.values || [];
      if (rows.length <= 1) return [];
      const headers = rows[0];
      return rows.slice(1).map((row) => {
        const obj: Record<string, any> = {};
        headers.forEach((h, idx) => {
          obj[h] = row[idx] !== undefined ? String(row[idx]) : '';
        });
        return obj;
      });
    } catch {
      return [];
    }
  }

  private async writeSheetRows(sheetName: typeof SHEETS[number], rowsObj: Record<string, any>[]): Promise<void> {
    const ssId = await this.getOrCreateSpreadsheet();
    const headers = this.getHeaderForSheet(sheetName);
    const values = [
      headers,
      ...rowsObj.map((r) => headers.map((h) => (r[h] !== undefined && r[h] !== null ? r[h] : ''))),
    ];

    await this.fetchApi(`${ssId}/values/${sheetName}!A1:Z1000`, {
      method: 'PUT',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        range: `${sheetName}!A1`,
        values,
      }),
    });
  }

  async loadAll(uid: string, _role: UserRole, _email: string): Promise<WorkspaceSnapshot> {
    const [cRows, qRows, iRows, rRows, aRows, eRows] = await Promise.all([
      this.readSheetRows('Clients'),
      this.readSheetRows('Quotes'),
      this.readSheetRows('Invoices'),
      this.readSheetRows('Receipts'),
      this.readSheetRows('QuoteAuditLogs'),
      this.readSheetRows('EmailLogs'),
    ]);

    const clients: Client[] = cRows.map((r) => ({
      id: r.id,
      name: r.name,
      companyName: r.companyName,
      email: r.email,
      phone: r.phone,
      billingAddress: r.billingAddress,
      ownerId: r.ownerId || uid,
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.updatedAt || new Date().toISOString(),
    }));

    const quotes: Quote[] = qRows.map((r) => {
      let lineItems: LineItem[] = [];
      try {
        lineItems = JSON.parse(r.lineItemsJson || '[]');
      } catch {
        lineItems = [];
      }
      return {
        id: r.id,
        quoteNumber: r.quoteNumber,
        clientId: r.clientId,
        clientName: r.clientName,
        issueDate: r.issueDate,
        expirationDate: r.expirationDate,
        status: (r.status as QuoteStatus) || 'UNACCEPTED',
        subtotalCents: Number(r.subtotalCents || 0),
        discountCents: Number(r.discountCents || 0),
        taxRateBps: Number(r.taxRateBps || 0),
        taxCents: Number(r.taxCents || 0),
        totalCents: Number(r.totalCents || 0),
        lineItemCount: lineItems.length,
        lineItems,
        notes: r.notes || '',
        acceptedAt: r.acceptedAt || '',
        acceptedByUserId: r.acceptedByUserId || '',
        ownerId: r.ownerId || uid,
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString(),
      };
    });

    const invoices: Invoice[] = iRows.map((r) => {
      let lineItems: LineItem[] = [];
      try {
        lineItems = JSON.parse(r.lineItemsJson || '[]');
      } catch {
        lineItems = [];
      }
      return {
        id: r.id,
        invoiceNumber: r.invoiceNumber,
        clientId: r.clientId,
        clientName: r.clientName,
        quoteId: r.quoteId || '',
        quoteNumber: r.quoteNumber || '',
        issueDate: r.issueDate,
        dueDate: r.dueDate,
        status: (r.status as Invoice['status']) || 'UNPAID',
        subtotalCents: Number(r.subtotalCents || 0),
        discountCents: Number(r.discountCents || 0),
        taxRateBps: Number(r.taxRateBps || 0),
        taxCents: Number(r.taxCents || 0),
        totalCents: Number(r.totalCents || 0),
        amountPaidCents: Number(r.amountPaidCents || 0),
        lineItemCount: lineItems.length,
        lineItems,
        notes: r.notes || '',
        ownerId: r.ownerId || uid,
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString(),
      };
    });

    const receipts: Receipt[] = rRows.map((r) => {
      let lineItems: LineItem[] = [];
      try {
        lineItems = JSON.parse(r.lineItemsJson || '[]');
      } catch {
        lineItems = [];
      }
      return {
        id: r.id,
        receiptNumber: r.receiptNumber,
        clientId: r.clientId,
        clientName: r.clientName,
        invoiceId: r.invoiceId || '',
        invoiceNumber: r.invoiceNumber || '',
        paymentDate: r.paymentDate,
        paymentMethod: (r.paymentMethod as any) || 'BANK_TRANSFER',
        paymentReference: r.paymentReference || '',
        amountPaidCents: Number(r.amountPaidCents || 0),
        subtotalCents: Number(r.subtotalCents || 0),
        discountCents: Number(r.discountCents || 0),
        taxRateBps: Number(r.taxRateBps || 0),
        taxCents: Number(r.taxCents || 0),
        totalCents: Number(r.totalCents || 0),
        lineItemCount: lineItems.length,
        lineItems,
        notes: r.notes || '',
        ownerId: r.ownerId || uid,
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString(),
      };
    });

    const quoteAuditLogs: QuoteAuditLog[] = aRows.map((r) => ({
      id: r.id,
      quoteId: r.quoteId,
      quoteNumber: r.quoteNumber,
      previousStatus: (r.previousStatus as QuoteStatus) || 'UNACCEPTED',
      newStatus: (r.newStatus as QuoteStatus) || 'ACCEPTED',
      changedByUserId: r.changedByUserId,
      changedByEmail: r.changedByEmail,
      reason: r.reason || '',
      ownerId: r.ownerId || uid,
      timestamp: r.timestamp || new Date().toISOString(),
    }));

    const emailLogs: EmailLog[] = eRows.map((r) => ({
      id: r.id,
      documentType: (r.documentType as any) || 'QUOTE',
      documentId: r.documentId,
      documentNumber: r.documentNumber,
      recipientEmail: r.recipientEmail,
      subject: r.subject,
      message: r.message,
      provider: r.provider,
      status: (r.status as any) || 'LOGGED',
      sentByUserId: r.sentByUserId,
      ownerId: r.ownerId || uid,
      sentAt: r.sentAt || new Date().toISOString(),
    }));

    // If all sheets are completely empty on first load, auto-seed sample data!
    if (clients.length === 0 && quotes.length === 0 && invoices.length === 0) {
      await this.seedInitialData(uid);
      return this.loadAll(uid, _role, _email);
    }

    return { clients, quotes, quoteAuditLogs, invoices, receipts, emailLogs };
  }

  async seedInitialData(uid: string): Promise<void> {
    const seed = buildSeedDataset(uid);
    await Promise.all([
      this.writeSheetRows(
        'Clients',
        seed.clients.map((c) => ({ ...c, ownerId: uid }))
      ),
      this.writeSheetRows(
        'Quotes',
        seed.quotes.map((q) => ({
          ...q,
          lineItemsJson: JSON.stringify(q.lineItems),
          ownerId: uid,
        }))
      ),
      this.writeSheetRows(
        'Invoices',
        seed.invoices.map((inv) => ({
          ...inv,
          lineItemsJson: JSON.stringify(inv.lineItems),
          ownerId: uid,
        }))
      ),
      this.writeSheetRows(
        'Receipts',
        seed.receipts.map((r) => ({
          ...r,
          lineItemsJson: JSON.stringify(r.lineItems),
          ownerId: uid,
        }))
      ),
      this.writeSheetRows(
        'QuoteAuditLogs',
        seed.quoteAuditLogs.map((l) => ({ ...l, ownerId: uid }))
      ),
      this.writeSheetRows('EmailLogs', []),
    ]);
  }

  async saveClient(
    input: Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
    uid: string
  ): Promise<Client> {
    const rows = await this.readSheetRows('Clients');
    const id = input.id || createEntityId('cli');
    const nowIso = new Date().toISOString();
    const existingIdx = rows.findIndex((r) => r.id === id);

    const clientRecord: Client = {
      id,
      name: input.name,
      companyName: input.companyName,
      email: input.email,
      phone: input.phone,
      billingAddress: input.billingAddress,
      ownerId: uid,
      createdAt: existingIdx >= 0 ? rows[existingIdx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      rows[existingIdx] = { ...rows[existingIdx], ...clientRecord };
    } else {
      rows.unshift(clientRecord);
    }

    await this.writeSheetRows('Clients', rows);
    return clientRecord;
  }

  async saveQuote(
    input: SaveQuoteInput,
    actor: QuoteActor,
    existingQuote: Quote | null
  ): Promise<Quote> {
    evaluateQuoteEditAccess(existingQuote, actor);
    const rows = await this.readSheetRows('Quotes');
    const id = existingQuote?.id || input.id || createEntityId('qt');
    const nowIso = new Date().toISOString();
    const existingIdx = rows.findIndex((r) => r.id === id);

    const acceptedAt =
      input.status === 'ACCEPTED'
        ? existingQuote?.acceptedAt || nowIso
        : '';
    const acceptedByUserId =
      input.status === 'ACCEPTED'
        ? existingQuote?.acceptedByUserId || actor.uid
        : '';

    const normalizedLineItems = input.lineItems.map((li, idx) => ({
      ...li,
      sortOrder: idx,
      ownerId: actor.uid,
    }));

    const quoteRecord = {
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
      lineItemsJson: JSON.stringify(normalizedLineItems),
      notes: input.notes,
      acceptedAt,
      acceptedByUserId,
      ownerId: existingQuote?.ownerId || actor.uid,
      createdAt: existingQuote?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      rows[existingIdx] = quoteRecord;
    } else {
      rows.unshift(quoteRecord);
    }

    await this.writeSheetRows('Quotes', rows);
    return {
      ...input,
      id,
      lineItemCount: normalizedLineItems.length,
      lineItems: normalizedLineItems,
      acceptedAt,
      acceptedByUserId,
      ownerId: quoteRecord.ownerId,
      createdAt: quoteRecord.createdAt,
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

    const rows = await this.readSheetRows('Quotes');
    const idx = rows.findIndex((r) => r.id === quote.id);
    if (idx >= 0) {
      rows[idx].status = plan.nextStatus;
      rows[idx].acceptedAt = plan.acceptedAt;
      rows[idx].acceptedByUserId = plan.acceptedByUserId;
      rows[idx].updatedAt = nowIso;
      await this.writeSheetRows('Quotes', rows);
    }

    if (plan.requiresAuditLog && plan.auditLogEntry) {
      const logRows = await this.readSheetRows('QuoteAuditLogs');
      logRows.unshift(plan.auditLogEntry as any);
      await this.writeSheetRows('QuoteAuditLogs', logRows);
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
    const rows = await this.readSheetRows('Invoices');
    const id = existingInvoice?.id || input.id || createEntityId('inv');
    const nowIso = new Date().toISOString();
    const existingIdx = rows.findIndex((r) => r.id === id);

    const normalizedLineItems = input.lineItems.map((li, idx) => ({
      ...li,
      sortOrder: idx,
      ownerId: uid,
    }));

    const invoiceRecord = {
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
      lineItemsJson: JSON.stringify(normalizedLineItems),
      notes: input.notes,
      ownerId: existingInvoice?.ownerId || uid,
      createdAt: existingInvoice?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      rows[existingIdx] = invoiceRecord;
    } else {
      rows.unshift(invoiceRecord);
    }

    await this.writeSheetRows('Invoices', rows);
    return {
      ...input,
      id,
      lineItemCount: normalizedLineItems.length,
      lineItems: normalizedLineItems,
      ownerId: invoiceRecord.ownerId,
      createdAt: invoiceRecord.createdAt,
      updatedAt: nowIso,
    };
  }

  async saveReceipt(input: SaveReceiptInput, uid: string): Promise<Receipt> {
    const rows = await this.readSheetRows('Receipts');
    const id = input.id || createEntityId('rcpt');
    const nowIso = new Date().toISOString();

    const normalizedLineItems = input.lineItems.map((li, idx) => ({
      ...li,
      sortOrder: idx,
      ownerId: uid,
    }));

    const receiptRecord = {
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
      lineItemsJson: JSON.stringify(normalizedLineItems),
      notes: input.notes,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    rows.unshift(receiptRecord);
    await this.writeSheetRows('Receipts', rows);

    return {
      ...input,
      id,
      lineItemCount: normalizedLineItems.length,
      lineItems: normalizedLineItems,
      ownerId: uid,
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
    const nowIso = new Date().toISOString();

    const updatedInvoice: Invoice = {
      ...input.invoice,
      amountPaidCents: newAmountPaid,
      status: nextStatus,
      updatedAt: nowIso,
    };

    // Update invoice row in sheets
    const invRows = await this.readSheetRows('Invoices');
    const invIdx = invRows.findIndex((r) => r.id === updatedInvoice.id);
    if (invIdx >= 0) {
      invRows[invIdx].amountPaidCents = String(newAmountPaid);
      invRows[invIdx].status = nextStatus;
      invRows[invIdx].updatedAt = nowIso;
      await this.writeSheetRows('Invoices', invRows);
    }

    const receiptNumber = generateDocumentNumber(
      companyConfig.defaults.receiptPrefix,
      existingReceipts.map((r) => r.receiptNumber)
    );

    const isFullSingleSettlement =
      input.invoice.amountPaidCents === 0 &&
      verification.amountPaidCents === input.invoice.totalCents &&
      input.invoice.lineItems.length > 0;

    const receiptLineItems: LineItem[] = isFullSingleSettlement
      ? input.invoice.lineItems.map((li, idx) => ({
          ...li,
          id: createEntityId('rli') + '_' + idx,
          sortOrder: idx,
          ownerId: uid,
        }))
      : [
          {
            id: createEntityId('rli'),
            sortOrder: 0,
            description: `${
              nextStatus === 'PAID' ? 'Final balance settlement' : 'Partial payment'
            } applied to ${input.invoice.invoiceNumber}`,
            category: input.invoice.lineItems[0]?.category || companyConfig.serviceCategories[0].label,
            quantity: 1,
            unitPriceCents: verification.amountPaidCents,
            lineTotalCents: verification.amountPaidCents,
            ownerId: uid,
          },
        ];

    const receiptSubtotal = isFullSingleSettlement ? input.invoice.subtotalCents : verification.amountPaidCents;
    const receiptDiscount = isFullSingleSettlement ? input.invoice.discountCents : 0;
    const receiptTaxRate = isFullSingleSettlement ? input.invoice.taxRateBps : 0;
    const receiptTax = isFullSingleSettlement ? input.invoice.taxCents : 0;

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
      subtotalCents: receiptSubtotal,
      discountCents: receiptDiscount,
      taxRateBps: receiptTaxRate,
      taxCents: receiptTax,
      totalCents: verification.amountPaidCents,
      lineItemCount: receiptLineItems.length,
      lineItems: receiptLineItems,
      notes: input.notes?.trim() || companyConfig.defaults.receiptNotes,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const rcptRows = await this.readSheetRows('Receipts');
    rcptRows.unshift({
      ...createdReceipt,
      lineItemsJson: JSON.stringify(receiptLineItems),
    } as any);
    await this.writeSheetRows('Receipts', rcptRows);

    return {
      invoice: structuredClone(updatedInvoice),
      receipt: structuredClone(createdReceipt),
    };
  }

  async logEmailDispatch(
    input: {
      documentType: any;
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
    const rows = await this.readSheetRows('EmailLogs');
    const id = createEntityId('eml');
    const sentAt = new Date().toISOString();
    const log: EmailLog = {
      id,
      ...input,
      sentByUserId: uid,
      ownerId: uid,
      sentAt,
    };
    rows.unshift(log as any);
    await this.writeSheetRows('EmailLogs', rows);
    return log;
  }
}
