import { Quote, QuoteAuditLog, QuoteStatus, UserRole } from '../../types/operations';
import { createEntityId } from '../documents/money';

export class QuoteLockViolationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'QUOTE_LOCKED_ADMIN_REQUIRED';

  constructor(message = 'This quote is ACCEPTED and locked. Only an ADMIN can modify or change its status.') {
    super(message);
    this.name = 'QuoteLockViolationError';
  }
}

export interface QuoteActor {
  uid: string;
  email: string;
  role: UserRole;
}

export interface QuoteTransitionPlan {
  allowed: boolean;
  nextStatus: QuoteStatus;
  requiresAuditLog: boolean;
  auditLogEntry?: QuoteAuditLog;
  acceptedAt: string;
  acceptedByUserId: string;
}

/**
 * Enforces the critical Quote Acceptance & Admin Authorization Lock rule:
 * - Any user can mark an UNACCEPTED quote as ACCEPTED or UNACCEPTED.
 * - Once a quote is ACCEPTED, its status and line items are LOCKED.
 * - A STANDARD_USER cannot modify or change the status of an ACCEPTED quote.
 * - Only an ADMIN can modify or change the status of an already-ACCEPTED quote,
 *   recording an immutable QuoteAuditLog entry.
 */
export function evaluateQuoteEditAccess(existingQuote: Quote | null, actor: QuoteActor): void {
  if (!existingQuote) return;
  if (existingQuote.status === 'ACCEPTED' && actor.role !== 'ADMIN') {
    throw new QuoteLockViolationError();
  }
}

export function planQuoteStatusTransition(
  existingQuote: Quote,
  targetStatus: QuoteStatus,
  actor: QuoteActor,
  reason = ''
): QuoteTransitionPlan {
  const prevStatus = existingQuote.status;

  if (prevStatus === 'ACCEPTED' && actor.role !== 'ADMIN') {
    throw new QuoteLockViolationError(
      `Standard users cannot modify locked quote ${existingQuote.quoteNumber}. Administrator override required.`
    );
  }

  if (prevStatus === 'ACCEPTED' && targetStatus !== prevStatus) {
    const trimmedReason = reason.trim() || 'Administrative status override';
    const auditLogEntry: QuoteAuditLog = {
      id: createEntityId('qlog'),
      quoteId: existingQuote.id,
      quoteNumber: existingQuote.quoteNumber,
      previousStatus: prevStatus,
      newStatus: targetStatus,
      changedByUserId: actor.uid,
      changedByEmail: actor.email,
      reason: trimmedReason,
      ownerId: existingQuote.ownerId,
      timestamp: new Date().toISOString(),
    };

    return {
      allowed: true,
      nextStatus: targetStatus,
      requiresAuditLog: true,
      auditLogEntry,
      acceptedAt: '',
      acceptedByUserId: '',
    };
  }

  // Transitioning UNACCEPTED -> ACCEPTED or keeping same status
  const becomingAccepted = prevStatus === 'UNACCEPTED' && targetStatus === 'ACCEPTED';
  return {
    allowed: true,
    nextStatus: targetStatus,
    requiresAuditLog: false,
    acceptedAt: becomingAccepted ? new Date().toISOString() : existingQuote.acceptedAt,
    acceptedByUserId: becomingAccepted ? actor.uid : existingQuote.acceptedByUserId,
  };
}
