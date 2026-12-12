# Wrrap Wear Catalog, Storefront and Checkout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff create and publish products in the admin; customers browse Flipkart-style product cards, sign in with mobile + password, add to cart and order with cash on delivery or Cashfree (sandbox).

**Architecture:** Same patterns as the admin build: pure rules in `lib/**` with unit tests, server-only `…Core(ctx, input)` functions with DB tests, thin `'use server'` actions via `runAction`, server components for pages. The storefront lives in route group `app/(store)` with its own layout and theme; customer-only server code authorizes through a new `requireCustomer()`/`authorizeCustomer()` in `lib/customer-auth.ts`.

**Tech Stack:** Next.js 16 App Router, React 19, Drizzle/Postgres, Better Auth (phoneNumber plugin sign-in), zod 4, shadcn/ui, Vitest, Playwright, `@cashfreepayments/cashfree-js` (new dependency).

**Spec:** `docs/superpowers/specs/2026-12-12-storefront-checkout-design.md` (with `docs/superpowers/specs/2026-12-12-wrrap-wear-design.md`)

## Global Constraints

- Money in paise everywhere in code and DB; inputs in rupees are converted with `rupeesToPaise` (`lib/money.ts`).
- Mobile numbers stored as `+91` + 10 digits starting 6–9.
- Order numbers via `formatOrderNumber(year, nextval('order_number_seq'))`; every status change through `transitionOrder()` (use its `inTransaction` hook for side writes).
- Publish requires: ≥1 photo, price > 0 and ≤ MRP, non-empty description, ≥1 active size with stock > 0.
- Delivery PIN prefixes: 530 → Visakhapatnam zone A; 531 → Visakhapatnam zone B; 535 → Vizianagaram B; 532 → Srikakulam B; 533 → East Godavari B; 534 → West Godavari B. Anything else: "We don't deliver to this PIN code yet."
- COD: allowed only when Store setting `store.cod.enabled` and order total ≤ `maxOrderPaise`; adds `extraFeePaise`. Online: allowed only when Cashfree credentials are available (`getIntegrationCredentials('cashfree')`); applies `store.prepaid_discount` percent (rounded down to whole rupees) when enabled. Delivery free.
- Unpaid online orders auto-cancel after 30 minutes (stock released).
- Cart quantity per line 1–10 and never above stock.
- Uploads: JPEG/PNG/WebP by magic bytes, ≤ 5 MB, stored in `UPLOAD_DIR` (default `<cwd>/uploads`), served at `/media/<file>`.
- Storefront colours: ink `#1B1F2A`, brand `#0E5E6F`, discount green `#1E8E3E`, buy-now saffron `#F2A900`; fonts Figtree (UI) and Fraunces (wordmark only).
- Customer copy is plain and sentence case; errors say what to do next.

## Review Focus

1. **Two customers buy the last unit at the same moment** — exactly one order succeeds; the other is told "<name> (size M) is sold out."; stock never negative. → DB test in Task 9.
2. **Price changed, size sold out or product hidden between cart and checkout** — checkout charges today's price and refuses unavailable lines with a message naming the product. → DB test in Task 9.
3. **Another customer's address or order id sent to an action** — refused with "That address isn't yours" / not found; nothing created or cancelled. → DB tests in Tasks 8 and 12.
4. **Cashfree confirms twice (return page and webhook, or a replayed webhook)** — order confirmed once, one history row, payment row updated once. → DB test in Task 10.
5. **Upload a renamed non-image, or request `/media/../.env.local`** — upload refused; media route returns 404. → unit tests in Task 2.

---

### Task 1: Store rules (pure)

**Files:** Create `lib/phone.ts`, `lib/pricing.ts`, `lib/delivery/areas.ts`, `lib/catalog/rules.ts` with tests next to each.

**Interfaces — Produces:**
- `normalizeIndianMobile(input: string): string | null` — accepts `9848012345`, `+91 98480 12345`, `09848012345`, `919848012345`; returns `+919848012345`; first digit must be 6–9.
- `discountPercent(mrpPaise: number, pricePaise: number): number` — `Math.round((mrp - price) / mrp * 100)`, 0 when mrp ≤ price or mrp 0.
- `type PricedLine = { unitPricePaise: number; quantity: number }`; `computeTotals(input: { lines: PricedLine[]; paymentMethod: 'prepaid' | 'cod'; cod: { enabled: boolean; maxOrderPaise: number; extraFeePaise: number }; prepaidDiscount: { enabled: boolean; percent: number } }): { subtotalPaise; discountPaise; shippingPaise: 0; codFeePaise; totalPaise; codAllowed: boolean; codBlockedReason: string | null }` — discount = floor(subtotal × percent / 100 / 100) × 100 for prepaid when enabled; `codAllowed` false with reason "Cash on delivery isn't available right now." when disabled, or "Cash on delivery is available for orders up to ₹X." when subtotal + fee > max.
- `lookupPincode(pin: string): { district: string; zone: 'A' | 'B' } | null` (prefix table in Global Constraints; must match `^[1-9][0-9]{5}$`).
- `slugify(text: string): string` — lowercase, non-alphanumerics → `-`, trimmed, max 80.
- `publishProblems(p: { imageCount: number; pricePaise: number; mrpPaise: number; description: string; variants: { isActive: boolean; stockQty: number }[] }): string[]` — messages: "Add at least one photo.", "Set a selling price.", "The selling price can't be more than the MRP.", "Write a description.", "Add stock for at least one size."

- [ ] Step 1: Tests: each example above; `normalizeIndianMobile('5848012345') === null`, `('98480')=== null`; `discountPercent(199900,149900)===25`; totals: COD fee added and `codAllowed` false above limit with the exact message, prepaid 5% of ₹1,499 → discount ₹74 (7400 paise); `lookupPincode('530017')` → Visakhapatnam A, `('534201')` → West Godavari B, `('500001')` null, `('053001')` null; `slugify('Coastal Linen Shirt — Blue!')==='coastal-linen-shirt-blue'`; `publishProblems` returns all five for an empty product and `[]` for a complete one.
- [ ] Step 2: Run `pnpm test lib/phone.test.ts lib/pricing.test.ts lib/delivery lib/catalog` → FAIL.
- [ ] Step 3: Implement. Step 4: PASS. Step 5: Commit `feat: add store pricing, phone, delivery area and publish rules`.

### Task 2: Photo uploads and media route

**Files:** Create `lib/media/storage.ts`, `lib/media/storage.test.ts`, `app/media/[...path]/route.ts`; Modify `lib/env.ts` (optional `UPLOAD_DIR`), `.gitignore` (`/uploads/`), `next.config.ts` (`images.localPatterns` for `/media/**`).

**Interfaces — Produces:**
- `sniffImageType(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | null` (magic bytes).
- `saveUpload(file: File): Promise<{ url: string; bytes: number }>` — throws `GuardError` "Upload a JPEG, PNG or WebP photo." / "Photos must be 5 MB or smaller."; filename `<uuid>.<ext>`; url `/media/<file>`.
- `resolveMediaPath(name: string): string | null` — only `^[0-9a-f-]{36}\.(jpg|png|webp)$`, else null.
- Route `GET /media/<file>` → file with `content-type` and `cache-control: public, max-age=31536000, immutable`; 404 otherwise.

- [ ] Step 1: Tests: PNG/JPEG/WebP headers detected; text bytes renamed `.jpg` → null; `resolveMediaPath('../.env.local')`, `('a/b.jpg')`, `('x.gif')` → null; a valid uuid name → path inside upload dir.
- [ ] Step 2–4: FAIL → implement → PASS. Step 5: Commit `feat: add photo uploads and media route`.

### Task 3: Catalog management core

**Files:** Create `lib/catalog/manage.ts`, `lib/catalog/admin-queries.ts`, `lib/catalog/manage.db.test.ts`.

**Interfaces — Produces:**
- `type ProductInput = { name; categoryId: string | null; sizeChartId: string | null; description; fabricDetails; washCare; mrpRupees: string; priceRupees: string; isNewArrival: boolean; isBestSeller: boolean; hsnCode: string; gstRate: number; weightGrams: number; variants: { id?: string; size: string; color?: string | null; stockQty: number; priceOverrideRupees?: string; isActive: boolean }[] }`.
- `createProductCore(ctx, input): Promise<{ id: string }>` (status draft; slug from name, `-2`, `-3`… on clash; SKU `WW-<6 upper chars of slug hash>-<SIZE>` when missing); `updateProductCore(ctx, { id, ...input })` (variants upserted by id; removed sizes deactivated, never deleted); `setProductStatusCore(ctx, { id, status: 'active' | 'draft' | 'archived' })` (to `active` throws `GuardError(problems.join(' '))` when `publishProblems` non-empty); `addProductImageCore(ctx, { productId, url, alt })`, `removeProductImageCore(ctx, { imageId })`, `moveProductImageCore(ctx, { imageId, direction: 'up' | 'down' })`; `saveCategoryCore(ctx, { id?, name, isActive, sortOrder })`; `saveSizeChartCore(ctx, { id?, name, unit, columns: string[], rows: Record<string,string>[], howToMeasure })`. ctx = `{ staff: { id; role }; actor: AuditActor }`; audit actions `product.created|updated|published|hidden|unpublished`, `category.saved`, `size_chart.saved`.
- `listAdminProducts({ status?, categoryId?, q?, page })` → `{ rows: { id, name, slug, status, pricePaise, mrpPaise, stock, imageUrl, categoryName, updatedAt }[]; total }`; `getProductForEdit(id)`; `listCategoriesAdmin()`; `listSizeCharts()`.

- [ ] Step 1: DB tests: create → draft with unique slug on second same-name product; publishing an incomplete product throws with all problem messages; after adding image + stock it publishes and audits `product.published`; update with a removed size deactivates that variant (row kept); hidden (`archived`) product audits `product.hidden`; moving the first image down swaps sort order.
- [ ] Step 2–4: FAIL → implement → PASS (`pnpm test:db lib/catalog`). Step 5: Commit `feat: add catalog management core`.

### Task 4: Admin catalog pages

**Files:** Create `app/(admin)/admin/(shell)/products/{page.tsx,new/page.tsx,[id]/page.tsx,actions.ts}`, `…/products/categories/page.tsx`, `…/products/size-charts/page.tsx`, `components/admin/products/{product-form.tsx,image-manager.tsx,variant-editor.tsx,publish-panel.tsx,category-editor.tsx,size-chart-editor.tsx}`; Modify `components/admin/nav.ts` (+ `Products` `/admin/products` `catalog:manage`, icon `Shirt`), `components/admin/nav.test.ts`, overview page (catalog manager card links to Products).

**Interfaces — Consumes:** Task 2 `saveUpload`, Task 3 cores/queries. Actions (all `runAction('catalog:manage', …)`): `createProduct`, `updateProduct`, `setProductStatus`, `uploadProductImage(formData)` (calls `saveUpload` then `addProductImageCore`), `removeProductImage`, `moveProductImage`, `saveCategory`, `saveSizeChart`.

- [ ] Step 1: Update `nav.test.ts`: `navFor('catalog_manager')` → `['/admin', '/admin/products']`; super admin has 7 items. Run → FAIL. Step 2: Implement nav + pages: list with status tabs (Draft / Live / Hidden), search, thumbnail, price with struck MRP, total stock, "Add product"; form sections Basics, Price, Sizes and stock (S, M, L, XL, XXL rows prefilled; add custom size), Details (fabric, wash/care, description), Photos (upload, reorder, remove), Visibility (publish panel lists problems; Publish / Hide / Back to draft). Categories page: inline rows (name, order, active). Size charts page: editable grid.
- [ ] Step 3: `pnpm check` PASS; browser: create a product, upload a photo, publish, see it in Live tab. Commit `feat: add admin product catalog pages`.

### Task 5: Customer sign-in with mobile number

**Files:** Create `lib/customer-auth.ts`, `lib/customers/register.ts`, `lib/customers/register.db.test.ts`, `components/store/auth/{sign-in-form.tsx,sign-up-form.tsx}`, `app/(store)/login/page.tsx`, `app/(store)/sign-up/page.tsx`, actions; Delete `app/(auth)/*` and `components/auth/auth-form.tsx` (replaced); Modify `app/(app)/dashboard/page.tsx` (redirect staff → `/admin`, customers → `/account`), `proxy.ts` (protect `/account`, `/checkout`, `/wishlist`; signed-in visitors on `/login` and `/sign-up` go to `/account`), `e2e/auth.spec.ts`.

**Interfaces — Produces:**
- `registerCustomerCore(input: { name: string; mobile: string; password: string; email?: string }): Promise<{ phoneNumber: string }>` — errors "Enter a 10-digit mobile number.", "This mobile number already has an account. Sign in instead.", "Use at least 8 characters for your password.", "Enter your name."; email optional, else placeholder `m<digits>@customers.wrrapwear.local`.
- `requireCustomer(next: string): Promise<CustomerUser>` (redirects to `/login?next=`), `getCustomer(): Promise<CustomerUser | null>`, `authorizeCustomer(): Promise<CustomerUser>` (throws `ForbiddenError('Sign in to continue.')`); `CustomerUser = { id; name; phoneNumber: string | null; email; role }`. Staff may also shop (they are signed-in users).
- Sign-in uses `signIn.phoneNumber({ phoneNumber, password })` after `normalizeIndianMobile`; after success the client calls `mergeGuestCart` (Task 7) and goes to `next` or `/`.

- [ ] Step 1: DB tests: register then duplicate mobile in another format fails with the exact message; placeholder email used when none; created user role `customer`, `phoneNumber` `+91…`. FAIL → implement → PASS.
- [ ] Step 2: Update `e2e/auth.spec.ts` to the mobile flow (sign up → lands on `/account`, sign out, sign in with mobile). Run e2e auth → PASS. Commit `feat: add mobile number sign-in for customers`.

### Task 6: Storefront shell, browsing and product page

**Files:** Create `app/(store)/layout.tsx`, `app/(store)/page.tsx` (replaces `app/page.tsx`), `app/(store)/products/page.tsx`, `app/(store)/p/[slug]/page.tsx`, `app/(store)/pages/[slug]/page.tsx`, `components/store/{header.tsx,footer.tsx,profile-menu.tsx,splash.tsx,product-card.tsx,price.tsx,product-gallery.tsx,size-picker.tsx,size-chart-dialog.tsx,share-buttons.tsx,filters.tsx,markdown.tsx,brand.tsx}`, `lib/catalog/store-queries.ts`, `lib/catalog/store-queries.db.test.ts`, `lib/markdown.ts`, `lib/markdown.test.ts`; Modify `app/globals.css` (`.store-theme` tokens), delete `app/page.tsx`.

**Interfaces — Produces:**
- `listStoreProducts({ category?: string; q?: string; size?: string; sort?: 'new' | 'price_asc' | 'price_desc' | 'discount'; flag?: 'new' | 'best'; page: number }): Promise<{ rows: StoreCard[]; total }>` — only `status='active'` products with an active category or none; `StoreCard = { id; slug; name; imageUrl: string | null; pricePaise; mrpPaise; inStock: boolean; isNewArrival; isBestSeller }`; page size 24.
- `getStoreProduct(slug)` → product with images (sorted), active variants `{ id; size; stockQty; pricePaise }` (override applied), size chart, category; null if not active.
- `listStoreCategories()` (active, sorted), `getCmsPage(slug)`.
- `renderMarkdown(md: string): Block[]` — `#`/`##` headings, paragraphs, `- ` lists; no HTML passthrough.
- Splash: shown once per browser session (`sessionStorage['ww-splash']`), 900 ms, skipped with `prefers-reduced-motion`.

- [ ] Step 1: Tests: markdown blocks for headings/lists/paragraphs and `<script>` rendered as text; DB: draft and archived products never listed or returned by slug; size filter returns only products with stock in that size; `price_asc` order; variant price override used.
- [ ] Step 2–4: FAIL → implement → PASS. Header: wordmark, search (→ `/products?q=`), wishlist, cart with count (Task 7 provider), account/profile menu with New Arrivals, Best Sellers, About, Contact, FAQ, Track order, Shipping, Return/Refund, Privacy, Terms. Product page: gallery, price block, size picker (sold-out sizes disabled), size chart dialog, Add to cart / Buy now (sticky bar on mobile), wishlist heart, share (WhatsApp, Facebook, copy link; native share when available), fabric, wash/care, description.
- [ ] Step 5: Browser check on phone and desktop widths. Commit `feat: add storefront home, listing and product pages`.

### Task 7: Cart and wishlist

**Files:** Create `lib/cart/core.ts`, `lib/cart/core.db.test.ts`, `lib/wishlist/core.ts`, `lib/wishlist/core.db.test.ts`, `components/store/cart/{cart-provider.tsx,add-to-cart.tsx,cart-lines.tsx}`, `components/store/wishlist-button.tsx`, `app/(store)/cart/page.tsx`, `app/(store)/wishlist/page.tsx`, `app/(store)/cart/actions.ts`.

**Interfaces — Produces:**
- `type CartLine = { variantId; productId; slug; name; size; imageUrl; unitPricePaise; mrpPaise; quantity; stockQty; available: boolean; problem: string | null }`.
- `getCart(userId): Promise<CartLine[]>`; `describeLines(items: { variantId: string; quantity: number }[]): Promise<CartLine[]>` (for guest carts); `addToCartCore(userId, { variantId, quantity })` (adds to existing, caps at min(10, stock), errors "This size is sold out." / "This product isn't available any more."); `setCartQuantityCore(userId, { variantId, quantity })` (0 removes); `mergeGuestCartCore(userId, items)`; `clearCartCore(tx, userId)`.
- Wishlist: `toggleWishlistCore(userId, productId): Promise<{ saved: boolean }>`, `listWishlist(userId)`, `wishlistProductIds(userId)`.
- Client `CartProvider` exposes `{ count, add(variantId, qty), setQuantity, refresh }`; guest cart in `localStorage['ww-cart']`.

- [ ] Step 1: DB tests: adding beyond stock caps and reports; hidden product refused; merge sums quantities and caps; sold-out line shows `available:false` with problem "Sold out"; wishlist toggles on/off.
- [ ] Step 2–4: FAIL → implement → PASS; cart page with steppers, remove, price summary, "Place order" → `/checkout` (sign-in first when signed out). Commit `feat: add cart and wishlist`.

### Task 8: Addresses

**Files:** Create `lib/addresses/core.ts`, `lib/addresses/core.db.test.ts`, `components/store/address-form.tsx`, `app/(store)/account/addresses/page.tsx`, actions.

**Interfaces — Produces:** `type AddressInput = { fullName; phone; line1; line2?; landmark?; city; pincode; isDefault?: boolean }`; `saveAddressCore(userId, input & { id? }): Promise<{ id; district; zone }>` (district from `lookupPincode`, errors "We don't deliver to this PIN code yet." / "Enter a 10-digit mobile number." / "That address isn't yours."); `deleteAddressCore(userId, id)`; `listAddresses(userId)`; first address becomes default; setting a default unsets others.

- [ ] Step 1: DB tests incl. another user's address id → "That address isn't yours."; unserviceable PIN refused. FAIL → implement → PASS. Commit `feat: add customer addresses`.

### Task 9: Placing orders

**Files:** Create `lib/checkout/place-order.ts`, `lib/checkout/place-order.db.test.ts`.

**Interfaces — Consumes:** Tasks 1, 7, 8; `transitionOrder` not used for creation (insert history `from null`).
**Produces:** `placeOrderCore(userId, input: { addressId: string; paymentMethod: 'cod' | 'prepaid'; source: { kind: 'cart' } | { kind: 'buy_now'; variantId: string; quantity: number } }): Promise<{ orderId; orderNumber; status: OrderStatus; totalPaise }>` — one transaction: load lines, lock variants `FOR UPDATE`, refuse unavailable lines ("<name> (size M) is sold out." / "Only 2 left of <name> (size M)." / "<name> isn't available any more."), compute totals with today's prices, enforce COD rules and online availability ("Online payment isn't available right now."), decrement stock, insert order (COD → `confirmed` + `cod_pending`; online → `pending_payment` + `pending`), items, history (`source: 'customer'`), clear cart for `cart` source.

- [ ] Step 1: DB tests: COD order confirmed, stock decremented, cart emptied; two concurrent orders for the last unit → one succeeds, the other rejects with "<name> (size M) is sold out." and stock ends at 0 (Review Focus 1); price changed after add-to-cart → order uses new price (Focus 2); hidden product line → error, nothing written; COD above limit → exact limit message; another user's address → "That address isn't yours." (Focus 3); online with Cashfree off → refused.
- [ ] Step 2–4: FAIL → implement → PASS. Commit `feat: add order placement with stock reservation`.

### Task 10: Cashfree payments and unpaid-order clean-up

**Files:** Create `lib/payments/cashfree-pg.ts`, `lib/payments/cashfree-pg.test.ts`, `lib/payments/confirm.ts`, `lib/payments/confirm.db.test.ts`, `app/api/webhooks/cashfree/route.ts`, `app/api/cron/release-unpaid/route.ts`, `lib/checkout/release.ts`, `lib/checkout/release.db.test.ts`; add dependency `@cashfreepayments/cashfree-js`.

**Interfaces — Produces:**
- `createCashfreeOrder(creds, input: { orderNumber; amountPaise; customer: { id; name; phone }; returnUrl; notifyUrl }, fetchImpl?): Promise<{ paymentSessionId: string }>` — `POST {base}/orders`, body `{ order_id, order_amount (rupees, 2 dp), order_currency: 'INR', customer_details: { customer_id, customer_name, customer_phone (10 digits) }, order_meta: { return_url, notify_url } }`.
- `fetchCashfreeOrderStatus(creds, orderNumber, fetchImpl?): Promise<'PAID' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED' | 'UNKNOWN'>`.
- `verifyCashfreeSignature({ rawBody, timestamp, signature, secretKey }): boolean` — base64 HMAC-SHA256 of `timestamp + rawBody`, constant-time compare.
- `startOnlinePaymentCore(userId, orderNumber)` → `{ paymentSessionId; mode }` (creates/updates `payment` row `created`, provider_order_id = order number).
- `confirmPaidOrderCore(orderNumber, info: { providerPaymentId?: string; method?: string; via: 'return' | 'webhook' })`: idempotent — `pending_payment → confirmed` via `transitionOrder({ source: 'cashfree' })` only if still pending; sets `payment_status='paid'`, payment row `success`; no-op when already confirmed.
- Webhook: verifies signature with Cashfree secret key, stores `webhook_event` (unique provider+event id = `type:order_id:payment_id`), handles `PAYMENT_SUCCESS_WEBHOOK` → confirm; `PAYMENT_FAILED_WEBHOOK` → payment row `failed`; 401 on bad signature; 200 on duplicates.
- `releaseUnpaidOrdersCore(now = new Date()): Promise<{ cancelled: number }>` — `pending_payment` older than 30 minutes → `transitionOrder({ to: 'cancelled', source: 'system', note: 'Not paid within 30 minutes' })`. Route `POST /api/cron/release-unpaid` requires `Authorization: Bearer <CRON_SECRET>`.

- [ ] Step 1: Tests: signature valid/invalid/tampered body; create-order request body/headers with stubbed fetch; confirm twice (return + webhook) → one history row (Focus 4); release cancels a 31-minute-old unpaid order and restocks, leaves a 10-minute-old one.
- [ ] Step 2–4: FAIL → implement → PASS. Commit `feat: add Cashfree payment flow and unpaid order clean-up`.

### Task 11: Checkout pages

**Files:** Create `app/(store)/checkout/{page.tsx,actions.ts}`, `app/(store)/checkout/pay/[orderNumber]/page.tsx`, `app/(store)/checkout/return/page.tsx`, `components/store/checkout/{checkout-form.tsx,pay-button.tsx}`.

**Interfaces — Consumes:** Tasks 7–10. Actions: `placeOrder(input)` → COD: redirect `/account/orders/<number>?placed=1`; online: redirect `/checkout/pay/<number>`. Pay page loads Cashfree JS (`load({ mode: 'sandbox' | 'production' })`, `checkout({ paymentSessionId, redirectTarget: '_self' })`). Return page reads `order` query, calls `fetchCashfreeOrderStatus` + `confirmPaidOrderCore`, shows paid / not yet paid with "Try again" and "Pay on delivery instead" (switches an unpaid order to COD when COD is allowed: `pending_payment → confirmed`, payment_method cod).
- [ ] Step 1: `pnpm check` + browser: COD checkout from cart and via Buy now; online button hidden when Cashfree off. Commit `feat: add checkout`.

### Task 12: My account, orders and tracking

**Files:** Create `app/(store)/account/{page.tsx,orders/page.tsx,orders/[number]/page.tsx}`, `app/(store)/track/page.tsx`, `lib/customers/orders.ts`, `lib/customers/orders.db.test.ts`, `components/store/order-progress.tsx`.

**Interfaces — Produces:** `listCustomerOrders(userId)`, `getCustomerOrder(userId, orderNumber)` (null for other users' orders), `trackOrder(orderNumber, mobile)` (match on normalised mobile; null otherwise), `cancelOwnOrderCore(userId, { orderNumber, reason })` — only `pending_payment`/`confirmed`, via `transitionOrder({ source: 'customer' })`, errors "This order is already packed, so it can't be cancelled here. Contact us." / not found for others. Customer-facing step labels: Ordered → Packed → Shipped → Out for delivery → Delivered (plus Cancelled / Returned states).

- [ ] Step 1: DB tests: another user's order → null / not found (Focus 3); cancel confirmed order restocks; cancel packed refused; track with wrong mobile → null. FAIL → implement → PASS. Commit `feat: add customer orders and tracking`.

### Task 13: End-to-end and wrap-up

**Files:** Create `e2e/shop.spec.ts`; Modify `README.md`, `scripts/seed.ts` (seeded products get real placeholder images from `public/seed/*.svg`), `.github/workflows/ci.yml` if env needed.

- [ ] Step 1: e2e: Super Admin creates a product with sizes and stock, uploads a photo, publishes → product card visible on `/products` → new customer signs up with a mobile number, opens the product, picks size M, adds to cart, checks out with COD at a 530017 address → confirmation shows the order number → admin Orders "To pack" tab lists it → stock decreased by 1.
- [ ] Step 2: `pnpm check && pnpm test:db && pnpm build && pnpm test:e2e` all PASS. Commit `test: add shop end-to-end flow`.
