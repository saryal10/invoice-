# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity & Verification**: Every read and write operation requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. **Ownership & PII Isolation**: Client PII (`email`, `phone`, `billingAddress`) and user profiles are readable only by their `ownerId` or an `ADMIN`. No blanket `isSignedIn()` reads or list queries exist.
3. **Role Integrity**: Standard users cannot self-assign `role: "ADMIN"` on `/users/{userId}` creation or elevate their own role on update.
4. **Quote Acceptance Lock (Critical)**:
   - A `STANDARD_USER` can create or update an `UNACCEPTED` quote (including marking it `ACCEPTED`).
   - Once `existing().status == "ACCEPTED"`, the quote is **LOCKED**. Any update by a `STANDARD_USER` is rejected with `PERMISSION_DENIED`.
   - Only an `ADMIN` can update or unlock an already-`ACCEPTED` quote, and unlocking (`ACCEPTED` -> `UNACCEPTED`) requires writing an immutable `QuoteAuditLog` entry.
5. **Immutable Audit & Email Logs**: `quoteAuditLogs` and `emailLogs` forbid all updates and deletes (`allow update, delete: if false;`).
6. **Subcollection Master Gate**: Line items under `/quotes/{quoteId}/lineItems/{itemId}`, `/invoices/{invoiceId}/lineItems/{itemId}`, and `/receipts/{receiptId}/lineItems/{itemId}` validate parent ownership/existence via `existsAfter`/`getAfter` or `exists`/`get` and prohibit unbounded arrays on parent documents.
7. **Temporal Integrity**: `createdAt`, `updatedAt`, `timestamp`, and `sentAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` attempting to read `/clients/c1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` attempting to create `/quotes/q1` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role**: `STANDARD_USER` creating `/users/{uid}` with `role: "ADMIN"` -> `PERMISSION_DENIED`.
4. **Role Escalation Update**: `STANDARD_USER` updating `/users/{uid}` `affectedKeys: ["role"]` -> `PERMISSION_DENIED`.
5. **Standard User Modifying Locked Quote**: `STANDARD_USER` updating `/quotes/{quoteId}` where `existing().status == "ACCEPTED"` to `status: "UNACCEPTED"` -> `PERMISSION_DENIED`.
6. **Standard User Editing Locked Quote Price**: `STANDARD_USER` updating `/quotes/{quoteId}` where `existing().status == "ACCEPTED"` to alter `totalCents` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Sending extra unexpected key `{ ...validQuote, isApprovedBypass: true }` on create -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/clients/bad$id..1500chars` -> `PERMISSION_DENIED` by `isValidId()`.
9. **Spoofed OwnerId**: Creating `/quotes/q2` with `ownerId: "victim_uid"` when `request.auth.uid == "attacker_uid"` -> `PERMISSION_DENIED`.
10. **Forged Audit Log by Standard User**: `STANDARD_USER` creating `/quoteAuditLogs/log1` -> `PERMISSION_DENIED`.
11. **Audit Log Tampering**: Even an `ADMIN` attempting `update` or `delete` on `/quoteAuditLogs/log1` -> `PERMISSION_DENIED`.
12. **Client-Spoofed Timestamp**: Creating `/quotes/q3` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
