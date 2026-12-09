import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateQuoteEditAccess,
  planQuoteStatusTransition,
  QuoteLockViolationError,
} from './quoteLock';
import { Quote } from '../../types/operations';

function makeQuote(status: 'UNACCEPTED' | 'ACCEPTED'): Quote {
  return {
    id: 'qt_1',
    quoteNumber: 'QT-2026-0001',
    clientId: 'cli_1',
    clientName: 'Acme Corp',
    issueDate: '2026-12-01',
    expirationDate: '2026-12-31',
    status,
    subtotalCents: 100000,
    discountCents: 0,
    taxRateBps: 850,
    taxCents: 8500,
    totalCents: 108500,
    lineItemCount: 1,
    lineItems: [],
    notes: '',
    acceptedAt: status === 'ACCEPTED' ? '2026-12-02T00:00:00Z' : '',
    acceptedByUserId: status === 'ACCEPTED' ? 'u_std' : '',
    ownerId: 'u_std',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

test('STANDARD_USER can mark UNACCEPTED quote as ACCEPTED without audit log', () => {
  const quote = makeQuote('UNACCEPTED');
  const plan = planQuoteStatusTransition(quote, 'ACCEPTED', {
    uid: 'u_std',
    email: 'dev@northbridgesystems.io',
    role: 'STANDARD_USER',
  });

  assert.equal(plan.allowed, true);
  assert.equal(plan.nextStatus, 'ACCEPTED');
  assert.equal(plan.requiresAuditLog, false);
  assert.ok(plan.acceptedAt.length > 0);
});

test('STANDARD_USER is blocked from modifying or unlocking an ACCEPTED quote', () => {
  const lockedQuote = makeQuote('ACCEPTED');
  const actor = {
    uid: 'u_std',
    email: 'dev@northbridgesystems.io',
    role: 'STANDARD_USER' as const,
  };

  assert.throws(
    () => planQuoteStatusTransition(lockedQuote, 'UNACCEPTED', actor, 'Trying to unlock'),
    QuoteLockViolationError
  );

  assert.throws(() => evaluateQuoteEditAccess(lockedQuote, actor), QuoteLockViolationError);
});

test('ADMIN can unlock an ACCEPTED quote and generates an immutable QuoteAuditLog entry', () => {
  const lockedQuote = makeQuote('ACCEPTED');
  const plan = planQuoteStatusTransition(
    lockedQuote,
    'UNACCEPTED',
    {
      uid: 'u_admin',
      email: 'saradaryal65@gmail.com',
      role: 'ADMIN',
    },
    'Client requested Kubernetes node count adjustment'
  );

  assert.equal(plan.allowed, true);
  assert.equal(plan.nextStatus, 'UNACCEPTED');
  assert.equal(plan.requiresAuditLog, true);
  assert.ok(plan.auditLogEntry);
  assert.equal(plan.auditLogEntry.quoteId, 'qt_1');
  assert.equal(plan.auditLogEntry.previousStatus, 'ACCEPTED');
  assert.equal(plan.auditLogEntry.newStatus, 'UNACCEPTED');
  assert.equal(plan.auditLogEntry.reason, 'Client requested Kubernetes node count adjustment');
});
