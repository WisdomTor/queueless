# QueueLess Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: All undefined paths under `/databases/{database}/documents` are denied.
2. **Role Separation (Zero Self-Escalation)**:
   - `isAdmin()` is restricted to the bootstrapped project owner (`torwisdom006@gmail.com` with `email_verified == true`).
   - `isStaff()` is true only if `isAdmin()` OR `exists(/databases/$(database)/documents/staff_members/$(request.auth.token.email))` with `email_verified == true`.
   - Students cannot read, create, update, or delete `/staff_members/{staffEmail}`.
3. **Centre Creation & Deletion**:
   - Only `isStaff()` can create new `/centres/{centreId}` locations.
   - Only `isAdmin()` can delete `/centres/{centreId}`.
4. **Ticket Ownership & PII Isolation**:
   - Every `/tickets/{ticketId}` document must have `ownerUid == request.auth.uid` on creation (unless created as a demo seed ticket by `isStaff()`).
   - `allow list` on `/tickets` enforces `existing().ownerUid == request.auth.uid` with zero `get()` or `exists()` lookups.
   - `allow get` on `/tickets/{ticketId}` is restricted to `existing().ownerUid == request.auth.uid || isStaff()`.
   - Students cannot update a ticket that is already in a terminal state (`served` or `cancelled`), and can only transition their own `waiting` or `called` ticket to `cancelled`.
5. **Atomic Queue Integrity (`existsAfter` / `getAfter`)**:
   - When a student joins a queue (`/centres/{centreId}` update with `lastActionType == 'join'`), the rules verify atomically that `nextSequence` increments by 1, `waitingOrder` grows by 1, the appended slot references `lastActionTicketId`, and `getAfter(/databases/$(database)/documents/tickets/$(lastActionTicketId))` exists with `ownerUid == request.auth.uid` and `status == 'waiting'`.
   - When a student cancels their ticket (`lastActionType == 'cancel'`), the rules verify that `lastActionTicketId` belongs to `request.auth.uid` and transitions to `status == 'cancelled'`.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Ticket Creation**: Create `/tickets/t1` with `request.auth == null`.
2. **Identity Spoofing on Ticket Create**: Signed-in student `uidA` attempts to create `/tickets/t2` with `ownerUid: "uidB"`.
3. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts to create `/tickets/t3`.
4. **Shadow Field Injection on Ticket**: Signed-in student adds `"isStaff": true` to `/tickets/t4`.
5. **Privilege Escalation on Staff Roster**: Student attempts to write `/staff_members/student@futminna.edu.ng`.
6. **Unauthorized Location Creation**: Student attempts to create `/centres/secret-room`.
7. **Unauthorized Call Next / Serve**: Student attempts to update `/centres/cafeteria` with `lastActionType: "call_next"` or `"serve"`.
8. **Cancelling Another Student's Ticket**: Student `uidA` attempts to update `/tickets/ticketOfUidB` to `status: "cancelled"`.
9. **Terminal State Resurrection**: Student `uidA` attempts to update their `served` or `cancelled` ticket back to `status: "waiting"`.
10. **PII Scraping via List Query**: Student `uidA` runs `getDocs(collection(db, 'tickets'))` without `where('ownerUid', '==', 'uidA')`.
11. **Timestamp Forgery**: Student attempts to create `/tickets/t5` with `createdAt` set to a past timestamp instead of `request.time`.
12. **ID Poisoning / Oversized String**: Student attempts to create `/tickets/` with a 200-char ID or 500-char `studentName`.
