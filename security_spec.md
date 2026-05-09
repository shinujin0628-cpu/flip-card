# Security Specification for Memory Flip Master

## Data Invariants
1. A ranking entry must have a valid `userId` matching the authenticated user.
2. The `score` must be a positive integer and should not exceed a reasonable maximum (e.g., 10,000 for this game).
3. `createdAt` must be set to the server time.
4. Users cannot modify or delete theirs or others' ranking entries once created (immutable logs for fairness).

## The "Dirty Dozen" Payloads (Denial Tests)

1. **Identity Spoofing**: Attempt to create a ranking with a `userId` that doesn't match `request.auth.uid`.
2. **Unauthenticated Write**: Attempt to create a ranking without being signed in.
3. **Score Poisoning (Type)**: Attempt to set `score` as a string.
4. **Score Poisoning (Size)**: Attempt to set a massive score (e.g., 999,999,999).
5. **Malicious ID**: Attempt to use an ID with junk characters.
6. **Shadow Update**: Attempt to update an existing ranking entry (should be forbidden).
7. **Deletion Attack**: Attempt to delete a ranking entry (should be forbidden).
8. **PII Leak**: Attempt to read the entire rankings collection without a query (though rankings are public, we should enforce list query boundaries if PII was involved, but here we want to ensure basic list query safety).
9. **Timestamp Spoofing**: Attempt to provide a client-side `createdAt` that isn't `request.time`.
10. **Ghost Field**: Attempt to add a field like `isAdmin: true` to the ranking entry.
11. **Empty Fields**: Attempt to create an entry with missing required fields.
12. **Theme Poisoning**: Attempt to use an invalid theme name.

## Test Runner
(See `firestore.rules.test.ts` for implementation)
