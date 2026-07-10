# Security Specification

## Data Invariants
1. A shop cannot be created or accessed without a valid authenticated user who is the owner.
2. A shop's subcollections (products, orders, customers, settings, transactions) can only be accessed by authorized shop staff or the owner.
3. Access rights to a shop's resources are immediately revoked if the user is removed from the shop's authorized lists.

## The "Dirty Dozen" Payloads
1. **Identity Spoofing (Create Shop as Someone Else)**: Creating a shop document where `ownerEmail` is `victim@gmail.com` but signed in as `attacker@gmail.com`.
2. **Identity Spoofing (Update Shop Owner)**: Modifying `ownerEmail` of an existing shop to hijack ownership.
3. **Privilege Escalation (Self-Authorization)**: An unauthorized user adding themselves directly to a shop's `authorizedEmails`.
4. **Data Leak (Read Other Shop's Settings)**: An authenticated user trying to read `settings/shop_settings` from a shop they don't own or work at.
5. **Unauthorized Creation (Add Product to Sibling Shop)**: Staff member of Shop A attempting to create/update a product in Shop B.
6. **Unauthorized Access (List Sibling Shop Orders)**: Staff member of Shop A attempting to view/list orders of Shop B.
7. **Unauthorized State Mutation (Modify Sibling Shop Customers)**: Modifying customer records in another shop's subcollection.
8. **Malicious Injection (Junk ID Poisoning)**: Creating a product with a 1MB string or invalid characters as the document ID.
9. **Timestamp Spoofing**: Creating a shop or order with a client-side timestamp instead of server time or custom epoch constraints.
10. **Malicious Transaction (Add Expense to Other Shop)**: Adding a ledger entry/transaction to another shop's finance records.
11. **Bypassing Verification (Unverified Google Account)**: Accessing database resources with `email_verified: false` on the auth token.
12. **Blanket Query Scraping**: Attempting a blanket getDocs query on the root `/shops` collection without filtering by ownership or membership.

## The Test Runner (firestore.rules.test.ts)
```typescript
// Complete firestore.rules.test.ts verification suite mockup
// This file describes the unit test structures to verify the rules against the Dirty Dozen.
```
