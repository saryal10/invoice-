import { PaymentMethod } from '../../types/operations';

export interface CreateCheckoutSessionInput {
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  amountCents: number;
  currency: string;
  paymentMethod: PaymentMethod;
  reference?: string;
}

export interface CheckoutSessionResult {
  sessionId: string;
  providerName: string;
  status: 'COMPLETED_MANUAL' | 'PENDING_REDIRECT';
  checkoutUrl?: string;
  paymentReference: string;
}

export interface VerifyPaymentInput {
  sessionId: string;
  invoiceId: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
}

export interface VerifyPaymentResult {
  verified: boolean;
  transactionId: string;
  paidAtIso: string;
  amountPaidCents: number;
  providerName: string;
}

export interface WebhookEventResult {
  handled: boolean;
  eventType: string;
  invoiceId?: string;
  amountPaidCents?: number;
}

/**
 * Deferred Payment Processor Adapter Interface.
 * Swap ManualPaymentProvider for StripePaymentProvider or SquarePaymentProvider
 * without altering invoice or receipt workflows.
 */
export interface PaymentProvider {
  readonly name: string;
  createCheckoutSession(input: CreateCheckoutSessionInput): Promise<CheckoutSessionResult>;
  verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult>;
  handleWebhook(payload: unknown, signature?: string): Promise<WebhookEventResult>;
}

export class ManualPaymentProvider implements PaymentProvider {
  public readonly name = 'ManualPaymentProvider';

  async createCheckoutSession(input: CreateCheckoutSessionInput): Promise<CheckoutSessionResult> {
    if (input.amountCents <= 0) {
      throw new Error('Payment amount must be greater than zero cents.');
    }
    const cleanRef =
      input.reference?.trim() ||
      `MAN-${input.invoiceNumber}-${Date.now().toString(36).toUpperCase()}`;

    return {
      sessionId: `manual_sess_${Date.now()}`,
      providerName: this.name,
      status: 'COMPLETED_MANUAL',
      paymentReference: cleanRef,
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    if (input.amountCents <= 0) {
      throw new Error('Verified payment amount must be positive.');
    }
    return {
      verified: true,
      transactionId: input.paymentReference?.trim() || input.sessionId,
      paidAtIso: new Date().toISOString(),
      amountPaidCents: input.amountCents,
      providerName: this.name,
    };
  }

  async handleWebhook(payload: unknown): Promise<WebhookEventResult> {
    const event = payload as Record<string, unknown> | null;
    return {
      handled: true,
      eventType: typeof event?.type === 'string' ? event.type : 'manual.payment.recorded',
      invoiceId: typeof event?.invoiceId === 'string' ? event.invoiceId : undefined,
      amountPaidCents: typeof event?.amountPaidCents === 'number' ? event.amountPaidCents : undefined,
    };
  }
}

let activeProvider: PaymentProvider = new ManualPaymentProvider();

export function getPaymentProvider(): PaymentProvider {
  return activeProvider;
}

export function setPaymentProvider(provider: PaymentProvider): void {
  activeProvider = provider;
}
