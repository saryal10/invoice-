import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Verifies that firestore.rules encodes all critical security invariants
 * from security_spec.md and the Dirty Dozen threat checks.
 */
const rules = fs.readFileSync('firestore.rules', 'utf8');

test('Global default-deny safety net is present', () => {
  assert.match(rules, /match \/{document=\*\*}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Email verification and ID poisoning guards are enforced', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidId\(id\)/);
});

test('Quote acceptance lock prohibits STANDARD_USER updates on ACCEPTED quotes', () => {
  assert.match(rules, /existing\(\)\.status == 'UNACCEPTED'/);
  assert.match(rules, /existing\(\)\.status == 'ACCEPTED'\s*&&\s*isAdmin\(\)/);
});

test('QuoteAuditLog and EmailLog are strictly immutable', () => {
  assert.match(rules, /match \/quoteAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rules, /match \/emailLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('No blanket isSignedIn() list queries exist', () => {
  assert.equal(/allow\s+list:\s*if\s*isSignedIn\(\)\s*;/.test(rules), false);
});
