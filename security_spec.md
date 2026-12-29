# Security Specification — Best Laptop BD Admin & Storefront

## 1. Data Invariants

1. **Product Integrity (`/products/{productId}`)**:
   - Only verified Admins (`isAdmin()`) can create, update, or delete products.
   - Public storefront visitors can `get` and `list` products.
   - Every product document must have valid `id` (`^[a-zA-Z0-9_-]+$`, `<= 128`), non-negative numeric prices (`buyingPrice >= 0`, `sellingPrice >= 0`), non-negative `stock >= 0`, bounded strings on all fields, bounded `galleryImages` list (`<= 10`), and server-enforced timestamps (`createdAt == request.time`, `updatedAt == request.time`).

2. **Customer Order Isolation & State Integrity (`/orders/{orderId}`)**:
   - Customers (including guest shoppers on the storefront) may `create` an order ONLY with `status == 'Pending'` and without admin-processed fields (`saleId`, `invoiceNumber`, `processedAt`, `deliveredAt`).
   - If `customerUid` is supplied on `create`, the user must be authenticated and `customerUid == request.auth.uid`.
   - Orders contain PII (`customerName`, `customerPhone`, `address`); therefore `get` and `list` are strictly restricted to verified Admins (`isAdmin()`) OR the owning authenticated customer (`isSignedIn() && existing().customerUid == request.auth.uid`). Customers can NEVER read or query another customer's orders. `update` and `delete` remain Admin-only.
   - Order line items (`items`) are bounded (`1 <= items.size() <= 50`) and numeric totals must be `>= 0`.

3. **Private Customer Profile & Username Isolation (`/customerProfiles/{userId}`, `/usernames/{username}`)**:
   - `/customerProfiles/{userId}` contains private PII (`name`, `phone`, `email`, `address`). `get`, `create`, and `update` are strictly limited to `request.auth.uid == userId` with `role == 'customer'` immutable on update; `list` and `delete` are strictly restricted to `isAdmin()`.
   - `/usernames/{username}` contains ONLY PII-free fields (`username`, `uid`, `createdAt`, `updatedAt`). `list` is explicitly denied (`allow list: if false;`), exact-key `get` supports uniqueness checks, and `create`/`delete` are strictly bound to `request.auth.uid`.

4. **Coupon Integrity (`/coupons/{couponId}`)**:
   - Individual coupon validation by code (`get`) is permitted by exact document ID (`isValidId(couponId)`), while `list` (enumerating all coupons) and all writes (`create`, `update`, `delete`) are restricted to verified Admins (`isAdmin()`).
   - `discountType` must be `'fixed'` or `'percent'`, with `discountValue > 0` (and `<= 100` when `'percent'`).

5. **Storefront & Admin Configuration Split (`/storeConfig/{docId}`, `/adminConfig/{docId}`)**:
   - Public storefront layout (`homePage`), SEO settings (`siteSeo`), and public shop info (`publicShop`) live in `/storeConfig/{docId}` (public `get`/`list`, admin-only write).
   - Sensitive admin configuration (`allowedAdminEmails`, `lowStockLimit`, `warrantyNote`) lives in `/adminConfig/{docId}` (admin-only `read`/`write`).

6. **Private Ledger & PII Collections (`/sales`, `/customers`, `/duePayments`, `/purchases`, `/suppliers`, `/supplierPayments`, `/admins`)**:
   - Strictly restricted to verified Admins (`isAdmin()`) for all reads and writes, with schema validation (`isValid[Entity]`), `isValidId`, and `request.time` timestamp enforcement.

7. **Brands (`/brands/{brandId}`) & Moderated Customer Reviews (`/reviews/{reviewId}`)**:
   - `/brands`: Public `get`/`list` for storefront filtering; verified Admin-only write with schema validation (`isValidBrand`).
   - `/reviews`: Public/guest customers may `create` a review ONLY with `status == 'pending'`, valid `productId`/`rating` (`1..5`), and `serverTimestamp()`; non-admins may ONLY `get` or query `list` reviews where `status == 'approved'`. Admins can `get`/`list`/`update`/`delete` all reviews for moderation (`'approved'` / `'rejected'`).

8. **Moderated Product Questions & Answers (`/questions/{questionId}`)**:
   - Storefront visitors may `create` a question ONLY with `status == 'pending'`, no admin `answer`/`answeredAt`, valid `author` (`2..120`), valid `question` (`10..1000`) containing no external URLs (`http://`, `https://`, `www.`), and `serverTimestamp()`.
   - Non-admins may ONLY `get` or query `list` questions where `status == 'approved'`; `pending` and `hidden` questions are strictly inaccessible to non-admins.
   - Only verified Admins (`isAdmin()`) may `update` (`answer`, `answeredAt`, `status`, `updatedAt`) or `delete` questions.

9. **Per-Unit Serial Number Inventory (`/serialUnits/{unitId}`)**:
   - Individual unit serial numbers, supplier names, purchase costs, and customer invoice bindings are strictly **Admin-only** (`isAdmin()`) for `get`, `list`, `create`, `update`, and `delete`.
   - Public storefront visitors and non-admin customers must never read or query `/serialUnits`.
   - Each `SerialUnit` document enforces valid `status` in `['In Stock', 'Sold', 'Returned', 'Under Warranty']`, non-empty `serialNumber` (`1..120`), non-negative `purchasePrice >= 0`, `isValidId`, and server timestamps.

---

## 2. Adversarial Payloads & Access Matrix

| # | Attack Name | Target Collection | Malicious Payload / Operation | Expected Result |
|---|---|---|---|---|
| 1 | **Shadow Field Injection on Order** | `/orders/ord_bad1` (`create`) | Valid order + `"isPaid": true, "adminApproved": true` | `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`) |
| 2 | **Order Status Skipping on Create** | `/orders/ord_bad2` (`create`) | Valid order with `"status": "Delivered"` | `PERMISSION_DENIED` (`incoming().status == 'Pending'` gate) |
| 3 | **Unauthenticated Order Status Update** | `/orders/ord_1` (`update`) | Guest/non-admin updates `{ "status": "Delivered" }` | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 4 | **Unauthenticated Product Price Tampering** | `/products/prod_1` (`update`) | Non-admin updates `{ "sellingPrice": 1 }` | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 5 | **Email Spoofing (Unverified Admin Email)** | `/products/prod_bad5` (`create`) | Auth token `email: "hasankhan052005@gmail.com"`, `email_verified: false` | `PERMISSION_DENIED` (`email_verified == true` gate) |
| 6 | **PII Blanket List on Orders** | `/orders` (`list`) | Non-admin queries `collection(db, 'orders')` without own UID filter | `PERMISSION_DENIED` (`existing().customerUid == request.auth.uid` gate) |
| 7 | **PII Get on Customers Ledger** | `/customers/cust_1` (`get`) | Non-admin calls `getDoc(doc(db, 'customers', 'cust_1'))` | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 8 | **ID Poisoning (Oversized/Illegal ID)** | `/orders/a..1500chars..` (`create`) | Document ID length > 128 or containing `/` / `$` | `PERMISSION_DENIED` (`isValidId()` gate) |
| 9 | **Client-Forged Timestamp** | `/orders/ord_bad9` (`create`) | `createdAt: Timestamp(2099-01-01)` instead of `serverTimestamp()` | `PERMISSION_DENIED` (`incoming().createdAt == request.time`) |
| 10 | **Value Poisoning on Coupon** | `/coupons/BAD100` (`create`) | Admin sets `discountType: "percent", discountValue: 500` | `PERMISSION_DENIED` (`discountValue <= 100` for percent) |
| 11 | **Privilege Escalation on Admins** | `/admins/attacker_uid` (`create`) | Signed-in non-admin writes `{ uid: "attacker_uid", role: "admin" }` | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 12 | **Coupon Enumeration** | `/coupons` (`list`) | Non-admin queries `collection(db, 'coupons')` | `PERMISSION_DENIED` (`isAdmin()` gate on `list`) |
| 13 | **Cross-Customer Profile Read** | `/customerProfiles/victim_uid` (`get`) | Customer `attacker_uid` reads `victim_uid` profile | `PERMISSION_DENIED` (`request.auth.uid == userId` gate) |
| 14 | **Customer Profile Directory Scraping** | `/customerProfiles` (`list`) | Signed-in customer lists `/customerProfiles` | `PERMISSION_DENIED` (`isAdmin()` gate on `list`) |
| 15 | **Cross-Customer Order UID Spoof** | `/orders/ord_spoof` (`create`) | Customer `attacker_uid` sets `customerUid: "victim_uid"` | `PERMISSION_DENIED` (`incoming().customerUid == request.auth.uid` gate) |
| 16 | **Username Enumeration / Hijack** | `/usernames` (`list`) / `/usernames/taken` (`delete`) | Customer lists `/usernames` or deletes another UID's handle | `PERMISSION_DENIED` (`allow list: if false` & owner UID check) |
| 17 | **Self-Approved / URL-Spam Question** | `/questions/q_bad1` (`create`) | Visitor creates question with `status: "approved"` or `https://spam.com` link | `PERMISSION_DENIED` (`status == 'pending'` & URL spam regex gate) |
| 18 | **Pending Question Enumeration** | `/questions` (`list`) | Non-admin lists all `/questions` without `status == 'approved'` constraint | `PERMISSION_DENIED` (`existing().status == 'approved'` gate) |
| 19 | **Non-Admin Supplier PII Read** | `/suppliers/sup_1` (`get`) / `/supplierPayments` (`list`) | Non-admin reads supplier contacts, payables, or payment ledger | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 20 | **Public/Non-Admin Serial Lookup** | `/serialUnits/su_1` (`get`) / `/serialUnits` (`list`) | Non-admin queries serial inventory, purchase price, or buyer phone | `PERMISSION_DENIED` (`isAdmin()` gate) |
| 21 | **Invalid Serial Unit Status Injection** | `/serialUnits/su_bad` (`create`) | Admin creates unit with `"status": "Scrapped"` | `PERMISSION_DENIED` (`status in ['In Stock', 'Sold', 'Returned', 'Under Warranty']` gate) |
