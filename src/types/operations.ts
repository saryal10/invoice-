export type UserRole = 'ADMIN' | 'STANDARD_USER';

export type QuoteStatus = 'UNACCEPTED' | 'ACCEPTED';
export type InvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CHECK' | 'OTHER' | 'ONLINE_GATEWAY';
export type DocumentType = 'QUOTE' | 'INVOICE' | 'RECEIPT';

export interface UserSession {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  authMode: 'firebase' | 'local-sandbox';
  effectiveRole: UserRole;
}

export interface Client {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  billingAddress: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface LineItem {
  id: string;
  sortOrder: number;
  description: string;
  category: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  ownerId?: string;
}

export interface Quote {
  id: string;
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
  lineItemCount: number;
  lineItems: LineItem[];
  notes: string;
  acceptedAt: string;
  acceptedByUserId: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteAuditLog {
  id: string;
  quoteId: string;
  quoteNumber: string;
  previousStatus: QuoteStatus;
  newStatus: QuoteStatus;
  changedByUserId: string;
  changedByEmail: string;
  reason: string;
  ownerId: string;
  timestamp: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  quoteId: string;
  quoteNumber: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
  lineItemCount: number;
  lineItems: LineItem[];
  notes: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  id: string;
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
  lineItemCount: number;
  lineItems: LineItem[];
  notes: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailLog {
  id: string;
  documentType: DocumentType;
  documentId: string;
  documentNumber: string;
  recipientEmail: string;
  subject: string;
  message: string;
  provider: string;
  status: 'SENT' | 'LOGGED';
  sentByUserId: string;
  ownerId: string;
  sentAt: string;
}
